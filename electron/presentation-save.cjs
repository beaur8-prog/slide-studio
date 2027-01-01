"use strict";
const fs = require("node:fs/promises");
const { constants } = require("node:fs");
const path = require("node:path");

const { chooseOutput, protectOutput } = require("./output-destination.cjs");

function saveContext(value) {
  if (value === undefined) return undefined; // Older internal callers keep Save As semantics.
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    (value.saveAs !== undefined && typeof value.saveAs !== "boolean") ||
    Object.keys(value).some((key) => !["token", "saveAs"].includes(key))
  )
    throw new TypeError("Invalid presentation save context.");
  return value;
}

/** The main process alone resolves previously opened/saved destinations. */
function createPresentationSaver({
  contexts,
  dialog,
  getWindow,
  defaultPath,
  atomicWrite,
  onSaved,
}) {
  return async (file, rawContext) => {
    const context = saveContext(rawContext);
    const known = context && contexts.get(context.token);
    let useChooser = !known || context.saveAs === true;
    let expected;
    if (!useChooser) {
      try {
        expected = await contexts.inspect(known);
        if (expected.status === "missing") useChooser = true;
        else {
          await fs.access(known.path, constants.W_OK);
          if (expected.status === "changed") {
            const result = await dialog.showMessageBox(getWindow(), {
              type: "question",
              title: "원본 파일 변경 확인",
              message: "이 파일이 다른 프로그램에서 변경되었습니다.",
              detail:
                known.path +
                "\n현재 편집 내용을 다른 이름으로 저장하거나, 변경된 원본을 덮어쓸 수 있습니다.",
              buttons: ["다른 이름으로 저장", "덮어쓰기", "취소"],
              defaultId: 0,
              cancelId: 2,
              noLink: true,
            });
            if (result.response === 0) useChooser = true;
            else if (result.response !== 1) return null;
          }
        }
      } catch (error) {
        if (["EACCES", "EPERM", "EROFS"].includes(error.code))
          useChooser = true;
        else throw error;
      }
    }
    let filename = known?.path;
    if (useChooser) {
      let suggestion = await defaultPath(file.name);
      if (known) {
        const directory = await fs
          .stat(path.dirname(known.path))
          .catch(() => null);
        if (directory?.isDirectory()) suggestion = known.path;
      }
      const result = await dialog.showSaveDialog(getWindow(), {
        title:
          context?.saveAs || known ? "Save PowerPoint As" : "Save PowerPoint",
        defaultPath: suggestion,
        filters: [{ name: "PowerPoint Presentation", extensions: ["pptx"] }],
        properties: ["createDirectory", "showOverwriteConfirmation"],
      });
      if (result.canceled || !result.filePath) return null;
      const output = await chooseOutput({
        filePath: result.filePath, extension: "pptx", label: "PPTX", contexts, dialog, window: getWindow(),
      });
      if (!output) return null;
      ({ filename, expected } = output);
    }
    await atomicWrite(filename, file.data, await protectOutput(contexts, filename, expected));
    await onSaved(filename);
    return context ? contexts.issue(filename, file.data) : filename;
  };
}
module.exports = { createPresentationSaver };
