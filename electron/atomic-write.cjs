"use strict";
const fs = require("node:fs/promises");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

function createAtomicWriter(filesystem = fs) {
  return async function atomicWrite(
    filename,
    buffer,
    { mode = 0o600, beforeReplace } = {},
  ) {
    // The destination itself may already be near the filesystem's component
    // length limit. Keep the temporary file short and on the same volume.
    const temporary = path.join(path.dirname(filename), `.slide-${randomUUID()}.tmp`);
    let cleanup = true;
    try {
      try {
        await filesystem.writeFile(temporary, buffer, { flag: "wx", mode, flush: true });
      } catch (error) {
        // An exclusive-create collision belongs to someone else.
        if (error.code === "EEXIST") cleanup = false;
        throw error;
      }
      // Validate immediately before replacing the destination, after potentially
      // expensive serialization and disk I/O have completed.
      await beforeReplace?.();
      await filesystem.rename(temporary, filename);
      cleanup = false;
    } finally {
      if (cleanup) await filesystem.rm(temporary, { force: true }).catch(() => {});
    }
  };
}
module.exports = { atomicWrite: createAtomicWriter(), createAtomicWriter };
