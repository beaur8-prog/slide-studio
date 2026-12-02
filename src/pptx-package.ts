import JSZip from "jszip";
import { fail } from "./validation";
import { MAX_VIDEO_BYTES, videoMime } from "./video";
export const MAX_ARCHIVE = 256 * 1024 * 1024;
export const MAX_EXPANDED = 200 * 1024 * 1024;
export const MAX_PART = 24 * 1024 * 1024;
export const MAX_EMBEDDED_MP4 = 192 * 1024 * 1024;
export const MAX_XML = 8 * 1024 * 1024;
const MAX_ZIP_FILES = 5000;
export const REL_NS =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const STRICT_PREFIX = "http://purl.oclc.org/ooxml/";
const strictNamespaces = new Map([
  ["presentationml/main", "presentationml/2006/main"],
  ["drawingml/main", "drawingml/2006/main"],
  ["drawingml/chart", "drawingml/2006/chart"],
  ["drawingml/chartDrawing", "drawingml/2006/chartDrawing"],
  ["drawingml/diagram", "drawingml/2006/diagram"],
  ["drawingml/picture", "drawingml/2006/picture"],
  ["drawingml/spreadsheetDrawing", "drawingml/2006/spreadsheetDrawing"],
  ["drawingml/wordprocessingDrawing", "drawingml/2006/wordprocessingDrawing"],
  ["officeDocument/relationships", "officeDocument/2006/relationships"],
  ["officeDocument/math", "officeDocument/2006/math"],
  ["officeDocument/docPropsVTypes", "officeDocument/2006/docPropsVTypes"],
  ["officeDocument/extendedProperties", "officeDocument/2006/extendedProperties"],
  ["spreadsheetml/main", "spreadsheetml/2006/main"],
  ["wordprocessingml/main", "wordprocessingml/2006/main"],
].map(([from, to]) => [STRICT_PREFIX + from, "http://schemas.openxmlformats.org/" + to]));
export const relsPath = (path: string) => {
  const bits = path.split("/"),
    name = bits.pop()!;
  return [...bits, "_rels", name + ".rels"].join("/");
};
/** Reject oversized/ambiguous ZIPs before JSZip allocates decompressed data. */
function scanZip(bytes: Uint8Array, allowMp4Candidates = false): Map<string, number> {
  if (bytes.length > MAX_ARCHIVE) fail("PPTX 파일은 256 MiB 이하여야 합니다.");
  if (bytes.length < 22) fail("올바른 PPTX ZIP 파일이 아닙니다.");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // Some Office/POI documents have one text-transfer line ending after EOCD.
  // Accept only LF or CRLF, retaining the complete ZIP comment and all bounds
  // checks. Arbitrary trailing payloads and multiple lines remain invalid.
  const lineEnding = bytes[bytes.length - 1] === 10
    ? bytes[bytes.length - 2] === 13 ? 2 : 1
    : 0;
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557 - lineEnding); i--) {
    if (
      view.getUint32(i, true) === 0x06054b50 &&
      (i + 22 + view.getUint16(i + 20, true) === bytes.length ||
        (lineEnding > 0 && i + 22 + view.getUint16(i + 20, true) === bytes.length - lineEnding))
    ) {
      end = i;
      break;
    }
  }
  if (end < 0) fail("PPTX ZIP 디렉터리를 찾을 수 없습니다.");
  const count = view.getUint16(end + 10, true);
  const centralSize = view.getUint32(end + 12, true);
  const start = view.getUint32(end + 16, true);
  if (
    view.getUint16(end + 4, true) !== 0 ||
    view.getUint16(end + 6, true) !== 0 ||
    view.getUint16(end + 8, true) !== count
  )
    fail("분할 ZIP은 지원하지 않습니다.");
  if (count === 65535 || start === 0xffffffff || centralSize === 0xffffffff)
    fail("ZIP64 PPTX는 지원하지 않습니다.");
  if (count > MAX_ZIP_FILES || start + centralSize > end)
    fail("PPTX 파일 수 또는 디렉터리 크기가 제한을 초과합니다.");
  const names = new Set<string>();
  const sizes = new Map<string, number>();
  const decoder = new TextDecoder();
  let at = start;
  let expanded = 0;
  for (let i = 0; i < count; i++) {
    if (at + 46 > end || view.getUint32(at, true) !== 0x02014b50)
      fail("손상된 PPTX ZIP 디렉터리입니다.");
    const flags = view.getUint16(at + 8, true);
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    if (flags & 1 || (method !== 0 && method !== 8))
      fail("암호화되었거나 지원하지 않는 압축 형식의 PPTX입니다.");
    if (
      at + 46 + nameLength + extraLength + commentLength >
      start + centralSize
    )
      fail("손상된 PPTX ZIP 항목입니다.");
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    if (
      !name ||
      name.includes("\\") ||
      name.startsWith("/") ||
      name.includes("\0") ||
      name.split("/").some((p) => p === ".." || p === ".") ||
      names.has(name)
    )
      fail("PPTX에 잘못되거나 중복된 파일 경로가 있습니다.");
    names.add(name);
    sizes.set(name, size);
    expanded += size;
    const limit = allowMp4Candidates && /\.mp4$/i.test(name) ? MAX_EMBEDDED_MP4 : MAX_PART;
    if (size > limit || expanded > MAX_EXPANDED)
      fail("PPTX 압축 해제 크기가 제한을 초과합니다.");
    if ((name.endsWith(".xml") || name.endsWith(".rels")) && size > MAX_XML)
      fail("PPTX XML 항목이 너무 큽니다.");
    at += 46 + nameLength + extraLength + commentLength;
  }
  if (at !== start + centralSize)
    fail("PPTX ZIP 디렉터리 길이가 일치하지 않습니다.");
  return sizes;
}

export function checkZip(bytes: Uint8Array): Map<string, number> {
  return scanZip(bytes);
}

const PACKAGE_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships";
const VIDEO_REL_TYPES = new Set([
  REL_NS + "/video",
  REL_NS + "/media",
  "http://schemas.microsoft.com/office/2007/relationships/media",
]);

export function isInternalVideoRelationship(type: string): boolean {
  return VIDEO_REL_TYPES.has(type);
}

function relationshipOwner(path: string): string | undefined {
  const match = /^(?:(.*)\/)?_rels\/([^/]+)\.rels$/.exec(path);
  if (match) return (match[1] ? match[1] + "/" : "") + match[2];
}

function readPart<T>(
  file: JSZip.JSZipObject,
  size: number,
  collect: (chunk: Uint8Array) => void,
  complete: () => T,
  signal?: AbortSignal,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const stream = (file as JSZip.JSZipObject & {
      internalStream(type: "uint8array"): JSZip.JSZipStreamHelper<Uint8Array>;
    }).internalStream("uint8array");
    let total = 0;
    let done = false;
    const finish = (error?: unknown) => {
      if (done) return;
      done = true;
      signal?.removeEventListener("abort", abort);
      if (error) {
        stream.pause();
        reject(error);
      } else {
        try { resolve(complete()); } catch (error) { reject(error); }
      }
    };
    const abort = () => finish(signal?.reason ?? new DOMException("Aborted", "AbortError"));
    if (signal?.aborted) { abort(); return; }
    signal?.addEventListener("abort", abort, { once: true });
    stream.on("data", (chunk) => {
      if (done) return;
      total += chunk.length;
      // Every output is bounded by its directory size. The directory sum was
      // already checked, so visiting the same slide again uses the same budget.
      if (total > size) finish(Error("PPTX 압축 해제 데이터가 허용 크기를 초과합니다."));
      else collect(chunk);
    });
    stream.on("error", finish);
    stream.on("end", () => finish(total === size ? undefined : Error("PPTX ZIP 항목 크기가 일치하지 않습니다.")));
    stream.resume();
  });
}

function videoLoader(file: JSZip.JSZipObject, size: number) {
  return async (signal: AbortSignal): Promise<Blob> => {
    const chunks: Blob[] = [];
    const blob = await readPart(file, size, (chunk) => {
      chunks.push(new Blob([chunk as Uint8Array<ArrayBuffer>]));
    }, () => new Blob(chunks, { type: "video/mp4" }), signal);
    const header = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
    if (signal.aborted) throw signal.reason;
    if (videoMime(header) !== "video/mp4") throw Error("올바른 MP4 영상이 아닙니다.");
    return blob;
  };
}

export function xmlDocument(text: string, path: string): Document {
  if (/<!DOCTYPE|<!ENTITY/i.test(text))
    fail(`${path}: DTD/ENTITY XML은 지원하지 않습니다.`);
  const xml = new DOMParser().parseFromString(text, "application/xml");
  if (
    xml.getElementsByTagName("parsererror").length ||
    xml.documentElement.localName === "parsererror"
  )
    fail(`${path}: XML이 손상되었습니다.`);
  if (text.includes(STRICT_PREFIX)) {
    // The writer emits Transitional OOXML. Normalize actual namespaces and
    // relationship Type attributes before copying native parts; treating Strict
    // r:embed as an unrelated attribute silently drops its media dependency.
    // Walk a snapshot iteratively so deeply nested XML does not recurse here.
    for (const node of Array.from(xml.getElementsByTagName("*"))) {
      const converted = xml.createElementNS(
        strictNamespaces.get(node.namespaceURI ?? "") ?? node.namespaceURI,
        node.nodeName,
      );
      for (const attribute of Array.from(node.attributes)) {
        let value = attribute.value;
        if (attribute.namespaceURI === "http://www.w3.org/2000/xmlns/")
          value = strictNamespaces.get(value) ?? value;
        if (node.localName === "Relationship" &&
            node.namespaceURI === "http://schemas.openxmlformats.org/package/2006/relationships" &&
            attribute.name === "Type" && value.startsWith(STRICT_PREFIX + "officeDocument/relationships/"))
          value = REL_NS + value.slice((STRICT_PREFIX + "officeDocument/relationships").length);
        converted.setAttributeNS(
          strictNamespaces.get(attribute.namespaceURI ?? "") ?? attribute.namespaceURI,
          attribute.name,
          value,
        );
      }
      while (node.firstChild) converted.appendChild(node.firstChild);
      node.parentNode!.replaceChild(converted, node);
    }
  }
  return xml;
}
export function resolvePart(from: string, target: string): string | undefined {
  if (
    !target ||
    /^[a-z][a-z0-9+.-]*:/i.test(target) ||
    target.includes("\\") ||
    target.startsWith("//")
  )
    return undefined;
  let decoded: string;
  try {
    decoded = decodeURIComponent(target.split("#")[0]);
  } catch {
    return undefined;
  }
  if (decoded.includes("\0") || decoded.includes("\\")) return undefined;
  const stack = decoded.startsWith("/") ? [] : from.split("/").slice(0, -1);
  for (const item of decoded.split("/")) {
    if (item === "..") {
      if (!stack.length) return undefined;
      stack.pop();
    } else if (item && item !== ".") stack.push(item);
  }
  return stack.join("/");
}

export async function openPptxPackage(bytes: Uint8Array) {
  const partSizes = scanZip(bytes, true);
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(bytes, { createFolders: false });
  } catch {
    throw Error(
      "PPTX 압축 파일을 읽을 수 없습니다. 암호화 또는 파일 손상을 확인하세요.",
    );
  }
  const data = new Map<string, Promise<Uint8Array | undefined>>();
  const xml = new Map<string, Promise<Document | undefined>>();
  const deferredVideos = new Map<string, ReturnType<typeof videoLoader>>();
  const readBytes = async (path: string, limit = MAX_PART): Promise<Uint8Array | undefined> => {
    const size = partSizes.get(path), file = zip.file(path);
    if (size === undefined || !file) return undefined;
    if (size > Math.min(limit, MAX_PART) || deferredVideos.has(path))
      throw Error("PPTX 압축 해제 데이터가 허용 크기를 초과합니다.");
    if (!data.has(path)) {
      // Allocate only what was declared, and stop as soon as the stream exceeds it.
      const pieces: Uint8Array[] = [];
      data.set(path, readPart(file, size, chunk => pieces.push(chunk), () => {
        const result = new Uint8Array(size);
        let offset = 0;
        for (const piece of pieces) {
          result.set(piece, offset);
          offset += piece.length;
        }
        return result;
      }));
    }
    return data.get(path)!;
  };
  const readXml = async (
    path: string | undefined,
  ): Promise<Document | undefined> => {
    if (!path) return undefined;
    if (!xml.has(path))
      xml.set(
        path,
        readBytes(path, MAX_XML).then((raw) =>
          raw ? xmlDocument(new TextDecoder().decode(raw), path) : undefined,
        ),
      );
    return xml.get(path)!;
  };
  const candidates = new Set([...partSizes].filter(([path, size]) =>
    size > MAX_VIDEO_BYTES && /\.mp4$/i.test(path)).map(([path]) => path));
  if (candidates.size) {
    for (const path of partSizes.keys()) {
      const owner = relationshipOwner(path);
      if (!owner || !zip.file(owner)) continue;
      const rels = await readXml(path);
      if (rels?.documentElement.namespaceURI !== PACKAGE_REL_NS ||
          rels.documentElement.localName !== "Relationships") continue;
      for (const rel of Array.from(rels.documentElement.children)) {
        const mode = rel.getAttribute("TargetMode");
        if (rel.namespaceURI !== PACKAGE_REL_NS || rel.localName !== "Relationship" ||
            !rel.getAttribute("Id") || (mode !== null && mode !== "Internal") ||
            !isInternalVideoRelationship(rel.getAttribute("Type") ?? "")) continue;
        const target = resolvePart(owner, rel.getAttribute("Target") ?? "");
        if (!target || !candidates.has(target) || deferredVideos.has(target)) continue;
        const file = zip.file(target);
        if (file) deferredVideos.set(target, videoLoader(file, partSizes.get(target)!));
      }
    }
    for (const target of candidates)
      if (partSizes.get(target)! > MAX_PART && !deferredVideos.has(target))
        fail("PPTX 압축 해제 크기가 제한을 초과합니다.");
  }

  // Native preservation normally stores the source package wholesale. Create
  // a separate copy without deferred MP4 entries or relationships to them.
  const sourceWithoutDeferredVideos = async () => {
    if (!deferredVideos.size) return bytes;
    const source = new JSZip();
    for (const path of partSizes.keys()) {
      if (deferredVideos.has(path)) continue;
      const owner = relationshipOwner(path);
      if (owner !== undefined) {
        const rels = await readXml(path);
        if (rels) {
          const copy = rels.cloneNode(true) as Document;
          for (const rel of Array.from(copy.documentElement.children)) {
            const target = resolvePart(owner, rel.getAttribute("Target") ?? "");
            if (rel.getAttribute("TargetMode") !== "External" &&
                target && deferredVideos.has(target)) rel.remove();
          }
          source.file(path, new XMLSerializer().serializeToString(copy));
          continue;
        }
      }
      const raw = await readBytes(path);
      if (raw) source.file(path, raw);
    }
    const archive = await source.generateAsync({ type: "uint8array", compression: "DEFLATE", streamFiles: true });
    checkZip(archive);
    return archive;
  };

  return { zip, partSizes, readBytes, readXml, deferredVideos, sourceWithoutDeferredVideos };
}
export type PptxPackage = Awaited<ReturnType<typeof openPptxPackage>>;
