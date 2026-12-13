import {
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  sign,
} from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

// Enabled only in the explicitly configured Codex server. A generic MCP
// launch without this setting retains single-use pairing.
export async function clientKey(file) {
  try {
    return createPrivateKey(await readFile(file));
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  const { privateKey } = generateKeyPairSync("ed25519");
  try {
    await writeFile(file, privateKey.export({ type: "pkcs8", format: "pem" }), {
      flag: "wx",
      mode: 0o600,
    });
    return privateKey;
  } catch (e) {
    if (e.code !== "EEXIST") throw e;
    return createPrivateKey(await readFile(file));
  }
}
export async function identify(socket, info) {
  const file = process.env.SLIDE_STUDIO_CODEX_KEY;
  if (!file || info.protocol !== 2) {
    socket.write(JSON.stringify({ secret: info.secret }) + "\n");
    return;
  }
  const privateKey = await clientKey(file);
  const key = createPublicKey(privateKey)
    .export({ type: "spki", format: "der" })
    .toString("base64");
  await new Promise((resolve, reject) => {
    let buffer = "";
    const timer = setTimeout(() => socket.destroy(), 5000);
    const lost = (err) => {
      clearTimeout(timer);
      reject(err instanceof Error ? err : Error("identity handshake failed"));
    };
    socket.once("error", lost);
    const data = (chunk) => {
      buffer += chunk;
      if (buffer.length > 256) return socket.destroy();
      if (!buffer.includes("\n")) return;
      try {
        const { challenge } = JSON.parse(buffer);
        if (!/^[a-f0-9]{64}$/.test(challenge)) return socket.destroy();
        const proof = sign(
          null,
          Buffer.from("Slide Studio MCP v2\n" + challenge),
          privateKey,
        ).toString("base64");
        clearTimeout(timer);
        socket.off("data", data);
        socket.off("close", lost);
        socket.off("error", lost);
        socket.write(JSON.stringify({ key, proof }) + "\n");
        resolve();
      } catch {
        socket.destroy();
      }
    };
    if (socket.destroyed) return lost();
    socket.once("close", lost);
    socket.on("data", data);
    socket.write(
      JSON.stringify({ secret: info.secret, identify: true }) + "\n",
    );
  });
}
