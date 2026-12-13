"use strict";
const fs = require("node:fs");
const path = require("node:path");
const net = require("node:net");
const { randomUUID, randomBytes } = require("node:crypto");

// Rendezvous lives under the current profile. No TCP listener, no persistent
// authorization. Knowing the endpoint alone never grants access to a deck.
function createOfficeBridge() {
  const { version, buildRevision } = require("../package.json");
  const peers = new Map();
  const windows = new Set();
  const secret = randomBytes(32).toString("hex");
  let server;
  function send(win, event) {
    if (!win.isDestroyed() && !win.webContents.isDestroyed())
      win.webContents.send("slide-studio:office", event);
  }
  function broadcast() {
    for (const win of windows) {
      const active = [...peers.values()].find((p) => p.win === win);
      send(win, {
        type: "state",
        active: active?.code,
        edit: active?.edit,
        pending: [...peers.values()].filter((p) => !p.win).map((p) => p.code),
      });
    }
  }
  function revoke(peer) {
    if (!peer || !peers.delete(peer.code)) return;
    clearTimeout(peer.timer);
    peer.socket.destroy();
    broadcast();
  }
  function start(dir) {
    if (process.platform !== "win32") return;
    const pipe = "\\\\.\\pipe\\slide-studio-" + randomUUID();
    const descriptor = path.join(dir, "office-mcp.json");
    server = net.createServer((socket) => {
      let buffer = "",
        peer;
      socket.setEncoding("utf8");
      socket.setTimeout(10000, () => socket.destroy());
      socket.on("error", () => socket.destroy());
      socket.on("close", () => revoke(peer));
      socket.on("data", (chunk) => {
        buffer += chunk;
        if (buffer.length > 512 * 1024) return socket.destroy();
        let end;
        while ((end = buffer.indexOf("\n")) >= 0) {
          let message;
          try {
            message = JSON.parse(buffer.slice(0, end));
          } catch {
            return socket.destroy();
          }
          buffer = buffer.slice(end + 1);
          if (!message || typeof message !== "object") return socket.destroy();
          if (!peer) {
            if (message.secret !== secret || peers.size >= 8)
              return socket.destroy();
            const code = randomBytes(5).toString("hex").toUpperCase();
            peer = { socket, code };
            peers.set(code, peer);
            socket.setTimeout(0);
            peer.timer = setTimeout(() => revoke(peer), 120000);
            broadcast();
            continue;
          }
          if (
            !Number.isSafeInteger(message.id) ||
            typeof message.name !== "string" ||
            peer.request !== undefined
          )
            return socket.destroy();
          if (!peer.win) {
            socket.write(
              JSON.stringify({
                id: message.id,
                result: {
                  error: "APPROVAL_REQUIRED",
                  pairingCode: peer.code,
                  message:
                    "Slide Studio 하단 MCP에서 이 코드와 일치하는 연결을 허용하세요.",
                },
              }) + "\n",
            );
            continue;
          }
          peer.request = message.id;
          peer.includeBuild =
            message.name === "office_get_context" ||
            message.name === "office_get_capabilities";
          send(peer.win, {
            type: "call",
            code: peer.code,
            id: message.id,
            name: message.name,
            args: message.args,
          });
        }
      });
    });
    server.maxConnections = 12;
    server.on("error", (error) =>
      console.error("Office MCP unavailable", error.code),
    );
    server.listen(pipe, () => {
      try {
        fs.writeFileSync(descriptor, JSON.stringify({ pipe, secret }), {
          mode: 0o600,
        });
      } catch (error) {
        server.close();
        console.error("Office MCP unavailable", error.code);
      }
    });
    server.unref();
    process.once("exit", () => {
      try {
        if (JSON.parse(fs.readFileSync(descriptor, "utf8")).pipe === pipe)
          fs.unlinkSync(descriptor);
      } catch {}
    });
  }
  function attach(win, listen) {
    if (!server) return;
    windows.add(win);
    const active = () => [...peers.values()].find((p) => p.win === win);
    listen("office-state", broadcast);
    listen("office-grant", (code, edit) => {
      const peer = peers.get(code);
      if (!peer || peer.win || active() || typeof edit !== "boolean") return;
      clearTimeout(peer.timer);
      peer.win = win;
      peer.edit = edit;
      broadcast();
    });
    listen("office-revoke", () => revoke(active()));
    listen("office-reply", (code, id, result) => {
      const peer = active();
      if (
        !peer ||
        code !== peer.code ||
        id !== peer.request ||
        !Number.isSafeInteger(id)
      )
        return;
      peer.request = undefined;
      if (peer.includeBuild && result && !result.error) {
        result = { ...result, appVersion: version, buildRevision };
      }
      peer.socket.write(JSON.stringify({ id, result }) + "\n");
    });
    win.webContents.on(
      "did-start-navigation",
      (_event, _url, inPlace, mainFrame) => {
        if (mainFrame && !inPlace) revoke(active());
      },
    );
    win.webContents.on("render-process-gone", () => revoke(active()));
    win.on("closed", () => {
      windows.delete(win);
      revoke(active());
    });
  }
  return { start, attach };
}
module.exports = { createOfficeBridge };
