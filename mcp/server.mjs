import { readFile } from "node:fs/promises";
import net from "node:net";
import path from "node:path";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { schemas, descriptions } from "../src/api/contract.ts";

const profile =
  process.env.SLIDE_STUDIO_PROFILE ||
  path.join(process.env.APPDATA || "", "Slide Studio");
const server = new Server(
  { name: "slide-studio", version: "1.0.0" },
  { capabilities: { tools: {} } },
);
server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: Object.entries(schemas).map(([name, schema]) => {
    const { $schema, ...inputSchema } = z.toJSONSchema(schema);
    return { name, description: descriptions[name], inputSchema };
  }),
}));

let pipe,
  sequence = 0,
  queue = Promise.resolve();
async function connect() {
  const info = JSON.parse(
    await readFile(path.join(profile, "office-mcp.json"), "utf8"),
  );
  if (!/^\\\\\.\\pipe\\slide-studio-[a-f0-9-]{36}$/.test(info.pipe))
    throw Error("invalid profile");
  const socket = net.createConnection(info.pipe);
  socket.setEncoding("utf8");
  socket.on("error", () => socket.destroy());
  socket.write(JSON.stringify({ secret: info.secret }) + "\n");
  return socket;
}
async function call(name, args) {
  if (!pipe || pipe.destroyed) pipe = await connect();
  const socket = pipe,
    id = ++sequence;
  const line = JSON.stringify({ id, name, args }) + "\n";
  if (line.length > 500000) return { error: "LIMIT_EXCEEDED" };
  return new Promise((resolve) => {
    let buffer = "";
    const timer = setTimeout(() => socket.destroy(), 15000);
    function done(result) {
      clearTimeout(timer);
      socket.off("close", lost);
      socket.off("data", onData);
      resolve(result);
    }
    function lost() {
      done({
        error: "DISCONNECTED",
        message: "Check the editor before retrying a write.",
      });
    }
    function onData(chunk) {
      buffer += chunk;
      if (buffer.length > 2_000_000) return socket.destroy();
      if (buffer.includes("\n")) {
        try {
          const reply = JSON.parse(buffer);
          if (reply.id === id) return done(reply.result);
        } catch {}
        socket.destroy();
      }
    }
    socket.once("close", lost);
    socket.on("data", onData);
    socket.write(line);
  });
}
server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
  const { name } = params;
  const input =
    Object.hasOwn(schemas, name) &&
    schemas[name].safeParse(params.arguments ?? {});
  let result;
  if (!input || !input.success) result = { error: "INVALID_ARGUMENT" };
  else {
    queue = queue
      .then(() => call(name, input.data))
      .catch(() => ({
        error: "APP_UNAVAILABLE",
        message: "Open Slide Studio on Windows first.",
      }));
    result = await queue;
  }
  return {
    content: [{ type: "text", text: JSON.stringify(result) }],
    structuredContent: result,
    isError: !!result.error,
  };
});
server.onclose = () => pipe?.destroy();
process.stdin.once("end", () => pipe?.destroy());
await server.connect(new StdioServerTransport());
