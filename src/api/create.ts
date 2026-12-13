import type { Deck, Slide } from "../types";
import { newSlide, element } from "../model";
import { pointsToPixels as px } from "../font-units";
import { documentCapacityError } from "../document-limits";
import { schemas } from "./contract";
import { composeSlide } from "./draft";
import { measure } from "./layout";
import { check } from "./common";

export type CreationFrame = {
  slide: Slide;
  width: number;
  height: number;
  index: number;
  total: number;
  name: string;
};

// Build outside editor history and autosave. Only the dedicated blank editor
// receives this one-shot command. No partially built slide survives a cancel.
export async function createDeck(
  base: Deck,
  input: unknown,
  signal: AbortSignal,
  paint: (v: CreationFrame) => void,
) {
  const parsed = schemas.office_create_presentation.safeParse(input);
  check(parsed.success, "INVALID_ARGUMENT");
  const data = parsed.data;
  const name = data.name
    .replace(/[\\/:*?"<>|\r\n\t]/g, " ")
    .trim()
    .replace(/\.pptx$/i, "")
    .trim();
  check(name, "INVALID_ARGUMENT");
  const deck = { ...base, name, slides: [] as Slide[] };
  const warnings: number[] = [];
  for (const spec of data.slides) {
    check(!signal.aborted, "CANCELLED");
    let slide: Slide;
    if (spec.layout === "blank") {
      slide = newSlide("blank", base.theme, base.width, base.height);
      slide.background = spec.background ?? "#ffffff";
      slide.elements = spec.elements.map((item) => {
        const position = {
          x: px(item.xPt),
          y: px(item.yPt),
          width: px(item.widthPt),
          height: px(item.heightPt),
        };
        return item.type === "text"
          ? element("text", {
              ...position,
              text: item.text,
              fontSize: px(item.fontSizePt),
              align: item.align ?? "left",
              color: item.color ?? "#203447",
              bold: item.bold ?? false,
              wrap: true,
            })
          : element("shape", {
              ...position,
              shape: item.shape,
              fill: item.fill,
              stroke: item.stroke ?? "transparent",
              strokeWidth: item.stroke ? 1 : 0,
            });
      });
    } else {
      slide = composeSlide(base, { ...spec, body: spec.body ?? "" }).slide;
    }
    if (!deck.slides.length) slide.id = base.slides[0].id;
    const checks = slide.elements.map((e) => measure(deck, e));
    check(!checks.some((c) => c.outOfBounds), "OUT_OF_BOUNDS");
    deck.slides.push(slide);
    if (checks.some((c) => c.textOverflow === "warning"))
      warnings.push(deck.slides.length);
    paint({
      name,
      slide,
      width: base.width,
      height: base.height,
      index: deck.slides.length,
      total: data.slides.length,
    });
    // Give the window time to appear before advancing past the cover.
    const dwellMs = deck.slides.length === 1 ? 850 : 350;
    await new Promise((resolve) => setTimeout(resolve, dwellMs));
  }
  check(!signal.aborted, "CANCELLED");
  check(!documentCapacityError(deck), "LIMIT_EXCEEDED");
  return { deck, warnings };
}
