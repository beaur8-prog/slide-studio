import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import path from "node:path";
import fs from "node:fs/promises";

// Opt-in real host roundtrip. No user config, sign-in, model turn or writes to the project.
export async function startCodexHost(profile: string, identity?: string) {
  const home = path.join(path.dirname(profile), "codex-home");
  await fs.mkdir(home, { recursive: true });
  await fs.writeFile(
    path.join(home, "config.toml"),
    [
      "[mcp_servers.slide_qa]",
      "command = " +
        JSON.stringify(process.env.SLIDE_TEST_NODE || process.execPath),
      "args = [" +
        JSON.stringify(
          process.env.SLIDE_TEST_SERVER || path.resolve("mcp/server.mjs"),
        ) +
        "]",
      "env = { SLIDE_STUDIO_PROFILE = " +
        JSON.stringify(profile) +
        (identity
          ? ", SLIDE_STUDIO_CODEX_KEY = " + JSON.stringify(identity)
          : "") +
        " }",
    ].join("\n"),
  );
  const child = spawn("codex", ["app-server"], {
    env: { ...process.env, CODEX_HOME: home },
    windowsHide: true,
    stdio: ["pipe", "pipe", "ignore"],
  });
  let seq = 0;
  const callbacks = new Map<number, (packet: any) => void>();
  const close = async () => {
    child.stdin.end();
    if (child.exitCode === null) child.kill();
  };
  const fail = (error: Error) => {
    for (const callback of callbacks.values())
      callback({ error: { message: error.message } });
  };
  child.on("error", fail);
  child.stdin.on("error", fail);
  child.on("exit", () => fail(Error("Codex app-server exited")));
  createInterface({ input: child.stdout }).on("line", (line) => {
    const msg = JSON.parse(line);
    callbacks.get(msg.id)?.(msg);
  });
  function rpc(method: string, params: Record<string, unknown>) {
    const id = ++seq;
    return new Promise<any>((resolve, reject) => {
      const timer = setTimeout(() => {
        callbacks.delete(id);
        reject(Error("No reply for " + method));
      }, 20000);
      callbacks.set(id, (msg) => {
        clearTimeout(timer);
        callbacks.delete(id);
        if (msg.error) reject(Error(method + " " + msg.error.message));
        else resolve(msg.result);
      });
      child.stdin.write(JSON.stringify({ method, params, id }) + "\n");
    });
  }
  try {
    await rpc("initialize", {
      clientInfo: { name: "slide_qa", version: "1.0.0" },
      capabilities: { experimentalApi: true },
    });
    child.stdin.write(JSON.stringify({ method: "initialized" }) + "\n");
    const { thread } = await rpc("thread/start", {
      cwd: process.cwd(),
      ephemeral: true,
    });
    const status = await rpc("mcpServerStatus/list", {});
    const registered = status.data.find((s: any) => s.name === "slide_qa");
    if (!registered || Object.keys(registered.tools).length !== 29)
      throw Error("MCP tools unavailable in Codex");
    return {
      close,
      call: (tool: string, args: Record<string, unknown>) =>
        rpc("mcpServer/tool/call", {
          threadId: thread.id,
          server: "slide_qa",
          tool,
          arguments: args,
        }),
    };
  } catch (error) {
    await close();
    throw error;
  }
}
