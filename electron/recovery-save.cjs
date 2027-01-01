'use strict';
const { chooseOutput, protectOutput } = require('./output-destination.cjs');
const { FileContexts } = require('./file-contexts.cjs');
const EXTENSIONS = new Set(['json', 'zip', 'bin']);
const MAX_BYTES = 256 * 1024 * 1024;
function decodeRecoveryPayload(payload, safeFilename) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) ||
      Object.keys(payload).some(key => !['name', 'data', 'extension'].includes(key)) ||
      typeof payload.name !== 'string' || !EXTENSIONS.has(payload.extension) ||
      !(payload.data instanceof Uint8Array) || payload.data.byteLength > MAX_BYTES) {
    throw new TypeError('Choose JSON, ZIP or binary recovery data no larger than 256 MiB.');
  }
  return { name: safeFilename(payload.name, payload.extension), extension: payload.extension,
    data: Buffer.from(payload.data.buffer, payload.data.byteOffset, payload.data.byteLength) };
}
function createRecoverySaver({ dialog, getWindow, defaultPath, atomicWrite, safeFilename }) {
  // This inspector never issues a presentation capability or changes its recent
  // files. The renderer cannot supply a path or a previous-file token.
  const inspector = new FileContexts({ maxBytes: MAX_BYTES });
  return async payload => {
    const file = decodeRecoveryPayload(payload, safeFilename);
    const result = await dialog.showSaveDialog(getWindow(), {
      title: '복구 원문 저장 (PPTX 파일 아님)',
      defaultPath: await defaultPath(file.name),
      filters: [{ name: 'Recovery data', extensions: [file.extension] }],
      properties: ['createDirectory', 'showOverwriteConfirmation'],
    });
    if (result.canceled || !result.filePath) return false;
    const output = await chooseOutput({
      filePath: result.filePath, extension: file.extension, label: '복구',
      contexts: inspector, dialog, window: getWindow(),
    });
    if (!output) return false;
    const { filename, expected } = output;
    await atomicWrite(filename, file.data, await protectOutput(inspector, filename, expected));
    return true;
  };
}
module.exports = { createRecoverySaver, decodeRecoveryPayload };
