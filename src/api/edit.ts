import type { Deck, Slide, SlideElement } from "../types";
import { element, newSlide } from "../model";
import { isElementHidden } from "../layers";
import { arrangeElements, artworkBounds } from "../object-arrange";
import { pointsToPixels as px } from "../font-units";
import { patchText } from "../text-layout";
import { automaticTextHeight } from "../text-geometry";
import { documentCapacityError } from "../document-limits";
import { sameDocument, sameValue } from "../document-changes";
import { describe, measure } from "./layout";
import type { Operation } from "./contract";

export class OfficeError extends Error {}
export function check(ok: unknown, code: string): asserts ok {
  if (!ok) throw new OfficeError(code);
}
function editable(s: Slide, id: string) {
  const e = s.elements.find((e) => e.id === id);
  check(e && !isElementHidden(e), "TARGET_NOT_FOUND");
  check(!e.locked && !e.groups?.length, "LOCKED_OR_GROUPED");
  check(!e.field, "UNSUPPORTED_OPERATION");
  return e;
}
function position(o: {
  xPt: number;
  yPt: number;
  widthPt: number;
  heightPt: number;
}) {
  return {
    x: px(o.xPt),
    y: px(o.yPt),
    width: px(o.widthPt),
    height: px(o.heightPt),
  };
}
function edit(
  s: Slide,
  op: Exclude<Operation, { op: "slides.insertSlide" }>,
  deck: Deck,
): SlideElement[] {
  switch (op.op) {
    case "slides.addText":
      return [
        ...s.elements,
        element("text", {
          ...position(op),
          text: op.text,
          fontSize: px(op.fontSizePt),
          wrap: true,
          ...(op.color ? { color: op.color } : {}),
        }),
      ];
    case "slides.addShape":
      return [
        ...s.elements,
        element("shape", { ...position(op), shape: op.shape, fill: op.fill }),
      ];
    case "slides.distribute":
    case "slides.align": {
      const ids = op.shapeIds;
      check(new Set(ids).size === ids.length, "DUPLICATE_TARGET");
      const items = ids.map((id) => editable(s, id));
      if (op.op === "slides.distribute")
        return arrangeElements(
          s.elements,
          ids,
          op.axis,
          deck.width,
          deck.height,
          op.keepEndpoints === false ? "slide" : "selection",
        );
      check(!ids.includes(op.referenceShapeId), "INVALID_REFERENCE");
      const ref = artworkBounds(editable(s, op.referenceShapeId));
      const horizontal = ["left", "center", "right"].includes(op.edge);
      const fraction = ["left", "top"].includes(op.edge)
        ? 0
        : ["center", "middle"].includes(op.edge)
          ? 0.5
          : 1;
      return s.elements.map((e) => {
        if (!items.includes(e)) return e;
        const box = artworkBounds(e);
        return horizontal
          ? {
              ...e,
              x: e.x + ref.x - box.x + fraction * (ref.width - box.width),
            }
          : {
              ...e,
              y: e.y + ref.y - box.y + fraction * (ref.height - box.height),
            };
      });
    }
    default: {
      const e = editable(s, op.shapeId);
      let next: SlideElement;
      if (op.op === "slides.setBounds") {
        check(e.type === "shape" || e.type === "text", "UNSUPPORTED_OPERATION");
        next = {
          ...e,
          ...position(op),
          ...(e.autoHeight ? { autoHeight: false } : {}),
        };
      } else {
        check(e.type === "text", "UNSUPPORTED_OPERATION");
        check(e.text === op.expectedText, "TEXT_MISMATCH");
        if (op.op === "slides.replaceText") {
          check(
            !e.paragraphs ||
              (e.paragraphs.length === 1 &&
                e.paragraphs[0].runs.length === 1 &&
                !e.paragraphs[0].runs[0].hyperlink),
            "RICH_TEXT_UNSUPPORTED",
          );
          next = patchText(e, { text: op.text });
        } else next = patchText(e, { fontSize: px(op.fontSizePt) });
        if (automaticTextHeight(next)) {
          // Resolve the new height before any following alignment in the batch.
          const result = measure(deck, next);
          check(result.textOverflow !== "unknown", "LAYOUT_UNAVAILABLE");
          const height = px(result.heightPt);
          if (Math.abs(height - next.height) >= 1) next = { ...next, height };
        }
      }
      return s.elements.map((item) => (item === e ? next : item));
    }
  }
}

function overlap(a: SlideElement, b: SlideElement) {
  const x = artworkBounds(a),
    y = artworkBounds(b);
  return (
    Math.min(x.x + x.width, y.x + y.width) - Math.max(x.x, y.x) > 0.01 &&
    Math.min(x.y + x.height, y.y + y.height) - Math.max(x.y, y.y) > 0.01
  );
}

export function planEdits(deck: Deck, slideId: string, ops: Operation[]) {
  const index = deck.slides.findIndex((s) => s.id === slideId);
  const source = deck.slides[index];
  check(source && !source.hidden, "TARGET_NOT_FOUND");
  const before: Slide[] = [],
    after: Slide[] = [];
  const inserted: {
    slideId: string;
    layout: string;
    position: "before" | "after";
  }[] = [];
  let slide = source;
  for (const op of ops) {
    check(op.slideId === slideId, "WRONG_SLIDE");
    if (op.op === "slides.insertSlide") {
      const added = newSlide(op.layout, deck.theme, deck.width, deck.height);
      const position = op.position ?? "after";
      (position === "before" ? before : after).push(added);
      inserted.push({ slideId: added.id, layout: op.layout, position });
    } else slide = { ...slide, elements: edit(slide, op, deck) };
  }
  const slides = deck.slides.slice();
  slides.splice(index, 1, ...before, slide, ...after);
  const next = { ...deck, slides };
  check(!documentCapacityError(next), "LIMIT_EXCEEDED");
  check(!sameDocument(deck, next), "NO_CHANGES");
  const changed = slide.elements.filter(
    (e, i) => !sameValue(e, source.elements[i]),
  );
  check(changed.length <= 100, "LIMIT_EXCEEDED");
  const original = new Map(source.elements.map((e) => [e.id, e]));
  const changes = changed.map((e) => {
    const before = original.get(e.id);
    return {
      shapeId: e.id,
      before: before ? describe(before) : null,
      after: describe(e),
    };
  });
  const checks = changed.map((e) => {
    const before = original.get(e.id);
    // Conservative warning using rotated bounding boxes, never hidden objects.
    const newOverlap = slide.elements.some((other) => {
      if (e.id === other.id || isElementHidden(other) || !overlap(e, other))
        return false;
      const old = original.get(other.id);
      return !before || !old || !overlap(before, old);
    });
    return { ...measure(next, e), newOverlap };
  });
  for (const added of [...before, ...after]) {
    for (const e of added.elements)
      checks.push({ ...measure(next, e), newOverlap: false });
  }
  check(!checks.some((c) => c.outOfBounds), "OUT_OF_BOUNDS");
  return {
    next,
    changes,
    inserted,
    checks,
  };
}
