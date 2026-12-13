import { createPublicKey } from "node:crypto";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { clientKey } from "./identity.mjs";

// Local installation step, deliberately not an MCP tool.
const profile =
  process.env.SLIDE_STUDIO_PROFILE ||
  path.join(process.env.APPDATA, "Slide Studio");
const file = path.join(profile, "office-creator.json");
const identity = process.env.SLIDE_STUDIO_CODEX_KEY;
if (process.argv[2] === "--remove") {
  await unlink(file);
} else if (
  process.argv[2] === "--register" &&
  identity &&
  path.isAbsolute(identity)
) {
  const key = createPublicKey(await clientKey(identity))
    .export({ type: "spki", format: "der" })
    .toString("base64");
  await mkdir(profile, { recursive: true });
  await writeFile(file, JSON.stringify({ version: 1, key }), {
    flag: "wx",
    mode: 0o600,
  });
} else {
  throw new Error("Specify --register with SLIDE_STUDIO_CODEX_KEY or --remove");
}
