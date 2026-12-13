"use strict";
const fs = require("node:fs");
const path = require("node:path");
const net = require("node:net");
const { randomUUID, randomBytes } = require("node:crypto");

const { verifyIdentity, trustStore } = require("./office-trust.cjs");
// Ordinary pairing is window-scoped. A remembered client must prove key
// possession on every new pipe, independently of the profile descriptor.
function createOfficeBridge() {
  const { version, buildRevision } = require("../package.json");
  const peers = new Map();
  const windows = new Set();
  const secret = randomBytes(32).toString("hex");
  let server,
    trust,
    serial = 0;
  const focusTimes = new WeakMap();
  const automatic = new Map(),
    calls = new Map(),
    ready = new Set();
  const activeFor = (win) =>
    automatic.get(win) ?? [...peers.values()].find((p) => p.win === win);
  function release(win) {
    automatic.delete(win);
    for (const [id, c] of calls)
      if (c.win === win) {
        calls.delete(id);
        c.resolve({ error: "DOCUMENT_GONE" });
      }
  }
  function invoke(grant, name, args) {
    if (!grant || !ready.has(grant.win))
      return Promise.resolve({ error: "DOCUMENT_GONE" });
    const id = ++serial;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        calls.delete(id);
        resolve({ error: "EDITOR_BUSY" });
      }, 12000);
      calls.set(id, {
        win: grant.win,
        code: grant.code,
        resolve: (result) => {
          clearTimeout(timer);
          resolve(result);
        },
      });
      send(grant.win, { type: "call", code: grant.code, id, name, args });
    });
  }
  async function dispatch(peer, { name, args }) {
    if (!peer.auto) return invoke(peer, name, args);
    // A trusted host has one transport for the whole editor. Keep document
    // IDs and plans scoped to live renderer sessions, never a filename.
    if (!automatic.size || windows.size !== ready.size) {
      const deadline = Date.now() + 4000;
      while (
        (!automatic.size || windows.size !== ready.size) &&
        peers.has(peer.code) &&
        Date.now() < deadline
      )
        await new Promise((resolve) => setTimeout(resolve, 50));
      if (!peers.has(peer.code) || windows.size !== ready.size)
        return { error: "EDITOR_NOT_READY" };
    }
    const grants = [...automatic.values()];
    if (!grants.length) return { error: "EDITOR_NOT_READY" };
    if (
      name === "office_list_documents" ||
      name === "office_connect_document" ||
      (!args?.documentId &&
        (name === "office_get_context" || name === "office_get_capabilities"))
    ) {
      const rows = await Promise.all(
        grants.map(async (g) => {
          const data = await invoke(g, "office_list_documents", {});
          const doc = data.documents?.[0];
          if (doc && automatic.get(g.win) === g) {
            g.documentId = doc.documentId;
            return {
              ...doc,
              focused: g.win.isFocused(),
              lastFocus: focusTimes.get(g.win) ?? 0,
            };
          }
        }),
      );
      if (rows.some((x) => !x)) return { error: "WINDOWS_CHANGED" };
      const documents = rows.sort(
        (a, b) => (b.lastFocus || 0) - (a.lastFocus || 0),
      );
      // Chat usually owns the foreground when the command arrives. Keep a
      // short-lived, unambiguous record of the last native editor focus.
      const latest = documents[0];
      if (
        latest.lastFocus &&
        Date.now() - latest.lastFocus < 300000 &&
        latest.lastFocus > (documents[1]?.lastFocus ?? 0) &&
        !latest.ambiguousView
      )
        latest.recentEditor = true;
      if (name === "office_list_documents") return { documents };
      const matches = args?.nameHint
        ? documents.filter((d) =>
            d.name.toLowerCase().includes(args.nameHint.toLowerCase()),
          )
        : documents;
      const focused = matches.filter((d) => d.focused);
      const candidate =
        matches.length === 1
          ? matches[0]
          : !args?.nameHint && focused.length === 1
            ? focused[0]
            : !args?.nameHint && !focused.length && latest.recentEditor
              ? latest
              : undefined;
      if (!candidate || (matches.length > 1 && candidate.ambiguousView))
        return { requiresSelection: true, documents };
      if (name === "office_connect_document") return candidate;
      const grant = grants.find((g) => g.documentId === candidate.documentId);
      if (!grant || automatic.get(grant.win) !== grant)
        return { error: "DOCUMENT_GONE" };
      return invoke(grant, name, { ...args, documentId: candidate.documentId });
    }
    let grant;
    if (args?.planId) grant = peer.plans.get(args.planId);
    else
      grant = grants.find(
        (g) => g.documentId && g.documentId === args?.documentId,
      );
    if (!grant || automatic.get(grant.win) !== grant)
      return { error: args?.planId ? "PLAN_NOT_FOUND" : "DOCUMENT_GONE" };
    const result = await invoke(grant, name, args);
    if (result?.planId) {
      peer.plans.set(result.planId, grant);
      if (peer.plans.size > 2000)
        peer.plans.delete(peer.plans.keys().next().value);
    }
    return result;
  }
  function respond(peer, message) {
    peer.request = message.id;
    const task =
      peer.auto || peer.win
        ? dispatch(peer, message)
        : Promise.resolve({
            error: "APPROVAL_REQUIRED",
            pairingCode: peer.code,
            message:
              "Slide Studio 연결 창에서 코드를 확인하세요. 창을 닫았다면 왼쪽 아래 MCP 연결 요청을 누르세요.",
          });
    task
      .catch(() => ({ error: "EDITOR_ERROR" }))
      .then((result) => {
        if (!peers.has(peer.code)) return;
        peer.request = undefined;
        if (
          ["office_get_context", "office_get_capabilities"].includes(
            message.name,
          ) &&
          !result.error
        )
          result = { ...result, appVersion: version, buildRevision };
        peer.socket.write(
          JSON.stringify({ id: message.id, result, automatic: !!peer.auto }) +
            "\n",
        );
      });
  }
  function send(win, event) {
    if (!win.isDestroyed() && !win.webContents.isDestroyed())
      win.webContents.send("slide-studio:office", event);
  }
  function broadcast() {
    for (const win of windows) {
      const online = [...peers.values()].some((p) => p.auto);
      if (!online && automatic.has(win)) release(win);
      if (online && ready.has(win) && !activeFor(win)) {
        automatic.set(win, {
          win,
          code: randomUUID(),
          edit: trust.current.edit,
          auto: true,
        });
      }
      const active = activeFor(win);
      send(win, {
        type: "state",
        active: active?.code,
        edit: active?.edit,
        automatic: !!active?.auto,
        remembered:
          trust.current?.edit === undefined
            ? undefined
            : trust.current.edit
              ? "edit"
              : "read",
        pending: [...peers.values()]
          .filter((p) => !p.win && !p.auto)
          .map(({ code, expiresAt, key }) => ({
            code,
            expiresAt,
            canRemember: !!key && !trust.current,
          })),
      });
    }
  }
  function revoke(peer) {
    if (!peer || !peers.delete(peer.code)) return;
    clearTimeout(peer.timer);
    if (peer.win) release(peer.win);
    peer.socket.destroy();
    broadcast();
  }
  function start(dir) {
    if (process.platform !== "win32") return;
    const pipe = "\\\\.\\pipe\\slide-studio-" + randomUUID();
    const descriptor = path.join(dir, "office-mcp.json");
    trust = trustStore(dir);
    server = net.createServer((socket) => {
      let buffer = "",
        challenge,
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
            if (peers.size >= 8) return socket.destroy();
            let key;
            if (challenge) {
              key = verifyIdentity(challenge, message);
              if (!key) return socket.destroy();
            } else {
              if (message.secret !== secret) return socket.destroy();
              if (message.identify === true) {
                challenge = randomBytes(32).toString("hex");
                socket.write(JSON.stringify({ challenge }) + "\n");
                continue;
              }
            }
            const code = randomBytes(5).toString("hex").toUpperCase();
            const timeout = 5 * 60_000;
            peer = {
              socket,
              code,
              key,
              auto: !!key && key === trust.current?.key,
              plans: new Map(),
              expiresAt: Date.now() + timeout,
            };
            peers.set(code, peer);
            socket.setTimeout(0);
            if (!peer.auto)
              peer.timer = setTimeout(() => revoke(peer), timeout);
            broadcast();
            continue;
          }
          if (
            !Number.isSafeInteger(message.id) ||
            typeof message.name !== "string" ||
            peer.request !== undefined
          )
            return socket.destroy();
          respond(peer, message);
        }
      });
    });
    server.maxConnections = 12;
    server.on("error", (error) =>
      console.error("Office MCP unavailable", error.code),
    );
    server.listen(pipe, () => {
      try {
        fs.writeFileSync(
          descriptor,
          JSON.stringify({ pipe, secret, protocol: 2 }),
          {
            mode: 0o600,
          },
        );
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
    if (win.isFocused()) focusTimes.set(win, Date.now());
    win.on("focus", () => focusTimes.set(win, Date.now()));
    const active = () => activeFor(win);
    listen("office-state", () => {
      ready.add(win);
      broadcast();
    });
    listen("office-grant", (code, edit, remember) => {
      const peer = peers.get(code);
      if (
        !peer ||
        peer.win ||
        peer.auto ||
        active() ||
        typeof edit !== "boolean"
      )
        return;
      if (Date.now() >= peer.expiresAt) return revoke(peer);
      if (remember === true) {
        if (!trust.allow(peer.key, edit)) {
          send(win, { type: "trustError" });
          return;
        }
        // Concurrent Codex chats using the same key can already be
        // waiting on a code. Only include peers that proved this exact key.
        for (const candidate of peers.values())
          if (!candidate.win && candidate.key === peer.key) {
            clearTimeout(candidate.timer);
            candidate.auto = true;
          }
      } else {
        peer.win = win;
        peer.edit = edit;
      }
      clearTimeout(peer.timer);
      broadcast();
    });
    function detach() {
      ready.delete(win);
      const grant = active();
      if (grant?.auto) release(win);
      else revoke(grant);
    }
    listen("office-revoke", () => {
      const grant = active();
      if (!grant?.auto) revoke(grant);
    });
    listen("office-reset", detach);
    listen("office-forget", () => {
      if (!trust.forget()) {
        send(win, { type: "trustError" });
        return;
      }
      for (const p of [...peers.values()])
        if (p.auto) {
          peers.delete(p.code);
          p.socket.destroy();
        }
      broadcast();
    });
    listen("office-reply", (code, id, result) => {
      const call = calls.get(id);
      if (
        !call ||
        call.win !== win ||
        code !== call.code ||
        code !== active()?.code
      )
        return;
      calls.delete(id);
      call.resolve(result);
    });
    win.webContents.on(
      "did-start-navigation",
      (_event, _url, inPlace, mainFrame) => {
        if (mainFrame && !inPlace) detach();
      },
    );
    win.webContents.on("render-process-gone", detach);
    win.on("closed", () => {
      windows.delete(win);
      detach();
    });
  }
  return { start, attach };
}
module.exports = { createOfficeBridge };
