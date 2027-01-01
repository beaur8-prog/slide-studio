import { applyTextFormatRanges } from "./text-formatting";
import { newSlide } from "./model";
import type { Slide, SlideElement, TextParagraph, TextRun } from "./types";

export type HomeTextCommand =
  | { indent: -1 | 1 }
  | { spacing: number }
  | { style: Pick<TextRun, "caps" | "letterSpacing" | "bold" | "italic" | "underline" | "fontFamily" | "fontSize" | "color"> };

export const HOME_TEXT_EVENT = "slide-studio:home-text";

export function formatHomeText(
  element: SlideElement,
  command: HomeTextCommand,
  range?: { start: number; end: number; indices: number[] },
): SlideElement {
  if (element.locked || (element.type !== "text" && element.type !== "shape")) return element;
  if ("style" in command) {
    if (range && range.start === range.end) return element;
    const formatted = applyTextFormatRanges(element, [{
      start: range?.start ?? 0, end: range?.end ?? Infinity, style: command.style,
    }]);
    if (range) return formatted;
    const { caps, ...base } = command.style;
    return { ...formatted, ...base };
  }
  const paragraphs: TextParagraph[] = element.paragraphs ??
    (element.text ?? "").split("\n").map(text => ({ runs: [{ text }] }));
  return {
    ...element,
    paragraphs: paragraphs.map((p, index) => {
      if (range && !range.indices.includes(index)) return p;
      if ("spacing" in command) return { ...p, lineHeight: command.spacing, lineSpacing: undefined };
      const margin = (p.marginLeft ?? 0) + command.indent * 24;
      const max = Math.max(0, element.width - (p.marginRight ?? 0) - 24);
      return { ...p, marginLeft: Math.max(0, -(p.indent ?? 0), Math.min(max, margin)) };
    }),
  };
}

// A layout supplies positions, not replacement objects. Keep authored properties,
// source references, stacking order and identity even when the slot changes role.
export function reflowSlideLayout(
  slide: Slide, layout: string, theme: string, width: number, height: number,
): SlideElement[] {
  const slots = newSlide(layout, theme, width, height).elements.filter(e => e.type === "text");
  const remaining = new Set(slide.elements.filter(e => e.type === "text" && e.prompt)
    .sort((a, b) => a.x - b.x));
  const moved = new Map<SlideElement, SlideElement>();
  const added: SlideElement[] = [];
  for (const slot of slots) {
    // A missing title should not consume a body or a separate text box.
    const old = Array.from(remaining).find(e =>
      (slot.prompt === "title") === (e.prompt === "title"));
    if (!old) {
      // Template examples are starting content, never the user's own text.
      added.push({ ...slot, text: "" });
      continue;
    }
    remaining.delete(old);
    if (old.locked || old.groups?.length || old.hidden || old.field) continue;
    moved.set(old, {
      ...old, prompt: slot.prompt,
      x: slot.x, y: slot.y, width: slot.width, height: slot.height,
    });
  }
  // Spare, empty prompts can go away. An apparently empty box can still
  // contain a link, a field, styled runs or other user data.
  const elements = slide.elements.filter(e =>
    !remaining.has(e) || e.text || e.paragraphs?.length || e.field ||
    e.hyperlink || e.locked || e.hidden || e.name || e.groups?.length || e.pptxRef ||
    e.fill || e.stroke || e.imageFill || e.gradient || e.shadow,
  ).map(e => moved.get(e) ?? e);
  // Keep standalone text boxes and artwork clickable above new placeholders.
  return [...added, ...elements];
}

// Only reposition the layout's own placeholders. User drawings, text, links,
// IDs and locked elements must survive a reset, even after layers are reordered.
export function resetPlaceholderPositions(slide: Slide, width: number, height: number): Slide {
  const slots = slide.elements.filter(e => e.type === "text" && e.prompt);
  const layout = slots.some(e => e.prompt === "subtitle") ? "title" :
    slots.filter(e => e.prompt === "body").length > 1 ? "two-column" : "content";
  const defaults = newSlide(layout, "office", width, height).elements;
  const byPosition = [...slots].sort((a, b) => a.x - b.x);
  const elements = slide.elements.map(e => {
    if (e.type !== "text" || !e.prompt || e.locked || e.hidden || e.groups?.length || e.field) return e;
    const index = byPosition.filter(other => other.prompt === e.prompt).indexOf(e);
    const slot = defaults.filter(other => other.prompt === e.prompt)[index];
    if (!slot) return e;
    return { ...e, x: slot.x, y: slot.y, width: slot.width, height: slot.height, rotation: 0, autoHeight: false };
  });
  return { ...slide, elements };
}
