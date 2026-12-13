"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

// Only the pinned public key and the chosen permission live in the editor.
// The discovery descriptor is rotated on every launch and never grants trust.
function verifyIdentity(challenge, message) {
  try {
    if (
      typeof message.key !== "string" ||
      message.key.length > 128 ||
      typeof message.proof !== "string" ||
      message.proof.length > 128
    )
      return;
    const key = crypto.createPublicKey({
      type: "spki",
      format: "der",
      key: Buffer.from(message.key, "base64"),
    });
    if (
      key.asymmetricKeyType !== "ed25519" ||
      !crypto.verify(
        null,
        Buffer.from("Slide Studio MCP v2\n" + challenge),
        key,
        Buffer.from(message.proof, "base64"),
      )
    )
      return;
    return key.export({ type: "spki", format: "der" }).toString("base64");
  } catch {
    return;
  }
}

function trustStore(dir) {
  const file = path.join(dir, "office-trusted-client.json");
  let record;
  try {
    const value = JSON.parse(fs.readFileSync(file, "utf8"));
    if (
      value.version === 1 &&
      typeof value.key === "string" &&
      typeof value.edit === "boolean"
    )
      record = value;
  } catch {}
  return {
    canCreate(key) {
      try {
        const value = JSON.parse(
          fs.readFileSync(path.join(dir, "office-creator.json"), "utf8"),
        );
        return value.version === 1 && value.key === key;
      } catch {
        return false;
      }
    },
    get current() {
      return record;
    },
    allow(key, edit) {
      if (!key || record) return false;
      const next = { version: 1, key, edit };
      const temp = file + "." + crypto.randomUUID();
      try {
        fs.writeFileSync(temp, JSON.stringify(next), {
          flag: "wx",
          mode: 0o600,
        });
        fs.renameSync(temp, file);
        record = next;
        return true;
      } catch {
        try {
          fs.unlinkSync(temp);
        } catch {}
        return false;
      }
    },
    forget() {
      try {
        fs.rmSync(file, { force: true });
      } catch {
        return false;
      }
      record = undefined;
      return true;
    },
  };
}
module.exports = { verifyIdentity, trustStore };
