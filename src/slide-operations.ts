import { scaleElement } from "./text-layout";
import type { Slide, SlideElement, ElementLink } from "./types";
import { duplicateSlide } from "./model";
export function visitSlideLinks(elements: SlideElement[], visit: (link: ElementLink, owner: { hyperlink?: ElementLink }, element: SlideElement) => void) {
  for (const e of elements) {
    if (e.hyperlink?.slideId) visit(e.hyperlink, e, e);
    const paragraphs = [e.paragraphs, ...(e.table?.cellStyles?.flat().map(c => c?.paragraphs) ?? [])];
    for (const group of paragraphs)
      for (const p of group ?? [])
        for (const r of p.runs)
          if (r.hyperlink?.slideId) visit(r.hyperlink, r, e);
  }
}

export function dropMissingLinks(elements: SlideElement[], missing: Set<string>) {
  if (!missing.size) return;
  visitSlideLinks(elements, (link, owner) => {
    if (missing.has(link.slideId!)) delete owner.hyperlink;
  });
}

export function fitPastedElements(elements: SlideElement[], from: {width:number; height:number}, to: {width:number; height:number}) {
  if (from.width === to.width && from.height === to.height) return elements;
  const factor = Math.min(to.width / from.width, to.height / from.height);
  const dx = (to.width - from.width * factor) / 2, dy = (to.height - from.height * factor) / 2;
  return elements.map(e => {
    const copy = scaleElement(e, factor, factor);
    return { ...copy, x: copy.x + dx, y: copy.y + dy };
  });
}

export function duplicateSlides(slides: Slide[]): Slide[] {
  const copies = slides.map(duplicateSlide),
    ids = new Map(slides.map((s, i) => [s.id, copies[i].id]));
  for (const s of copies) visitSlideLinks(s.elements, link => {
    const target = ids.get(link.slideId!);
    if (target) link.slideId = target;
  });
  return copies;
}
/** Insert the selected block before the drop marker, preserving source order. */
export function moveSlides(
  slides: Slide[],
  ids: string[],
  before: string | null,
): Slide[] {
  if (before && ids.includes(before)) return slides;
  const selected = new Set(ids),
    moving = slides.filter((s) => selected.has(s.id)),
    rest = slides.filter((s) => !selected.has(s.id));
  if (!moving.length) return slides;
  const index = before ? rest.findIndex((s) => s.id === before) : rest.length;
  if (index < 0) return slides;
  return [...rest.slice(0, index), ...moving, ...rest.slice(index)];
}

/** Keyboard ordering moves selected slides without changing their identity or
 * relative order. At an edge it is a no-op, rather than wrapping the deck. */
export function stepSlides(
  slides: Slide[],
  ids: string[],
  direction: -1 | 1,
  edge = false,
): Slide[] {
  const selected = new Set(ids),
    moving = slides.filter((slide) => selected.has(slide.id));
  if (!moving.length) return slides;
  let next: Slide[];
  if (edge) {
    const rest = slides.filter((slide) => !selected.has(slide.id));
    next = direction === -1 ? [...moving, ...rest] : [...rest, ...moving];
  } else {
    next = [...slides];
    const indices = slides.flatMap((slide, index) =>
      selected.has(slide.id) ? [index] : [],
    );
    if (direction === 1) indices.reverse();
    for (const index of indices) {
      const neighbor = index + direction;
      if (
        neighbor >= 0 &&
        neighbor < next.length &&
        !selected.has(next[neighbor].id)
      )
        [next[index], next[neighbor]] = [next[neighbor], next[index]];
    }
  }
  return next.every((slide, index) => slide === slides[index]) ? slides : next;
}
