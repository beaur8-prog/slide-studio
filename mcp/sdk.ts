import type { DraftBlock, Tool } from "../src/api/contract.ts";
// Host code receives only this narrow tool callback. The renderer never runs host code.
export type Invoke = (
  tool: Tool,
  args: Record<string, unknown>,
) => Promise<Record<string, unknown>>;
export class SlideDraft {
  private readonly blocks: DraftBlock[] = [];
  add(block: DraftBlock) {
    if (this.blocks.length >= 30) throw Error("LIMIT_EXCEEDED");
    this.blocks.push(structuredClone(block));
    return this;
  }
  async preview(
    call: Invoke,
    target: {
      documentId: string;
      targetId: string;
      viewId: string;
      baseRevision: number;
    },
    mode: "step" | "live" | "background" = "live",
  ) {
    if (!this.blocks.length) throw Error("EMPTY_DRAFT");
    return call("office_start_job", {
      ...target,
      mode,
      slides: structuredClone(this.blocks),
    });
  }
}

export async function* readMarkdown(
  call: Invoke,
  documentId: string,
  baseRevision: number,
  range: { from?: number; to?: number } = {},
) {
  let offset = 0,
    charOffset = 0;
  for (;;) {
    const part = await call("office_extract_markdown", {
      documentId,
      baseRevision,
      ...range,
      offset,
      charOffset,
    });
    if (part.error) throw Error(String(part.error));
    if (
      part.revision !== baseRevision ||
      part.documentId !== documentId ||
      typeof part.markdown !== "string"
    )
      throw Error("REVISION_CONFLICT");
    yield part.markdown;
    if (part.nextOffset === null) break;
    const next = Number(part.nextOffset),
      chars = Number(part.nextCharOffset);
    if (
      !Number.isSafeInteger(next) ||
      !Number.isSafeInteger(chars) ||
      chars < 0 ||
      next < offset ||
      (next === offset && chars <= charOffset)
    )
      throw Error("INVALID_CURSOR");
    offset = next;
    charOffset = chars;
  }
}
