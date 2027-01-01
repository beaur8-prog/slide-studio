"use strict";
const fs = require("node:fs/promises");
const { constants } = require("node:fs");

// A native overwrite prompt covers only the literal path it returns. If we
// append the extension, take the fingerprint BEFORE asking about that file.
async function chooseOutput({ filePath, extension, label, contexts, dialog, window }) {
  const suffix = "." + extension;
  const filename = filePath.toLowerCase().endsWith(suffix) ? filePath : filePath + suffix;
  const expected = await contexts.inspect({ path: filename });
  if (filename !== filePath && expected.status !== "missing") {
    const answer = await dialog.showMessageBox(window, {
      type: "question",
      message: `같은 이름의 ${label} 파일이 있습니다. 바꾸시겠습니까?`,
      detail: filename,
      buttons: ["바꾸기", "취소"],
      defaultId: 1,
      cancelId: 1,
      noLink: true,
    });
    if (answer.response !== 0) return null;
  }
  return { filename, expected };
}

// Covers PowerPoint, PDF and recovery exports. Recheck after both the dialog
// and the potentially expensive render/write, just before atomic replacement.
async function protectOutput(contexts, filename, expected) {
  if (expected.status !== "missing") {
    if (!expected.digest)
      throw new Error("이 위치에는 저장할 수 없습니다. 다른 파일 이름을 선택하세요.");
    await fs.access(filename, constants.W_OK);
  }
  return {
    mode: expected.mode,
    beforeReplace: async () => {
      const now = await contexts.inspect({ path: filename, digest: expected.digest });
      if (now.status !== (expected.status === "missing" ? "missing" : "unchanged")) {
        const error = new Error("저장하는 동안 파일이 변경되어 덮어쓰지 않았습니다. 다시 저장하거나 다른 이름으로 저장하세요.");
        error.code = "SLIDE_FILE_CHANGED";
        throw error;
      }
      if (now.status !== "missing") await fs.access(filename, constants.W_OK);
    },
  };
}

module.exports = { chooseOutput, protectOutput };
