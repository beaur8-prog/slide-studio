import type { Deck, Slide, SlideElement } from "../types";
import type { DraftBlock } from "./contract";
import { element, newSlide } from "../model";
import { isElementHidden } from "../layers";
import { heading } from "./reading";
import { measure, describe } from "./layout";
import { check } from "./common";
import { documentCapacityError } from "../document-limits";
import { createTable } from "../table";
import { createChart } from "../insert-content";

export function validateBlock(deck: Deck, b: DraftBlock) {
  const s = b.sourceOrdinal && deck.slides[b.sourceOrdinal - 1];
  if (b.sourceOrdinal) check(s && !s.hidden, "TARGET_NOT_FOUND");
  check(!b.right || b.layout === "two-column", "INVALID_ARGUMENT");
  check(b.title.trim() && !(b.chart && b.table), "INVALID_ARGUMENT");
  if (b.chart || b.table)
    check(
      (!b.layout || b.layout === "content") && !b.right,
      "INVALID_ARGUMENT",
    );
  if (b.table)
    check(
      b.table.every((row) => row.length === b.table![0].length),
      "INVALID_ARGUMENT",
    );
  if (b.chart) {
    const { kind, data } = b.chart;
    check(
      data.every((x) => x.label.trim()),
      "INVALID_ARGUMENT",
    );
    if (kind === "pie")
      check(
        data.every((x) => x.value >= 0) && data.some((x) => x.value > 0),
        "INVALID_ARGUMENT",
      );
  }
}
export function composeSlide(deck: Deck, b: DraftBlock) {
  validateBlock(deck, b);
  const { width: w, height: h } = deck;
  const slide = newSlide("blank", deck.theme, w, h);
  const source = b.sourceOrdinal ? deck.slides[b.sourceOrdinal - 1] : undefined;
  const visible =
    source?.elements.filter(
      (e) => !isElementHidden(e) && !!e.text && !e.field,
    ) ?? [];
  const title = heading(visible),
    body = visible.find((e) => e !== title);
  slide.background = source?.background ?? "#ffffff";
  const dark =
    /^#[0-9a-f]{6}$/i.test(slide.background) &&
    [1, 3, 5].reduce(
      (a, i) => a + parseInt(slide.background.slice(i, i + 2), 16),
      0,
    ) < 370;
  const readable = (value: string | undefined, fallback: string) => {
    if (!value || !/^#[0-9a-f]{6}$/i.test(value)) return fallback;
    const luma = (s: string) =>
      [1, 3, 5].reduce(
        (total, i, n) =>
          total + parseInt(s.slice(i, i + 2), 16) * [0.299, 0.587, 0.114][n],
        0,
      );
    return Math.abs(luma(value) - luma(slide.background)) < 80
      ? fallback
      : value;
  };
  const accent =
    b.accent ?? readable(title?.color, dark ? "#99E3D3" : "#164F69");
  const ink = readable(body?.color, dark ? "#FFFFFF" : "#203447");
  const cover = b.layout === "title";
  const columns = b.layout === "two-column";
  const top = cover ? 0.29 : 0.08;
  const scale = Math.min(w / 1280, h / 720);
  function text(
    value: string,
    x: number,
    y: number,
    width: number,
    height: number,
    sample: SlideElement | undefined,
    head = false,
  ) {
    if (!value) return;
    const item = element("text", {
      text: value,
      x: w * x,
      y: h * y,
      width: w * width,
      height: h * height,
      wrap: true,
      bold: sample?.bold ?? head,
      fontFamily: sample?.fontFamily ?? "Arial",
      fontFamilyEastAsian: sample?.fontFamilyEastAsian,
      fontSize: Math.max(
        1,
        Math.min(
          sample?.fontSize ?? (head ? (cover ? 60 : 44) : 28) * scale,
          h * (head ? 0.105 : 0.075),
        ),
      ),
      color: head ? accent : ink,
    });
    // Fit in the intended slot when fonts are measurable. Never hide content.
    for (
      let i = 0;
      i < 8 &&
      item.fontSize! > 16 * scale &&
      measure(deck, item).textOverflow === "warning";
      i++
    )
      item.fontSize = item.fontSize! * 0.9;
    slide.elements.push(item);
  }
  text(b.title, 0.075, top, 0.85, 0.2, title, true);
  text(
    b.body,
    0.075,
    top + 0.24,
    columns ? 0.402 : 0.85,
    b.table || b.chart?.data ? 0.105 : cover ? 0.38 : 0.59,
    body,
  );
  if (columns) text(b.right ?? "", 0.525, top + 0.24, 0.4, 0.59, body);
  if (b.table) {
    const cells = b.table,
      table = createTable(cells.length, cells[0].length);
    const height = h * (b.body?.length ? 0.46 : 0.6);
    slide.elements.push(
      element("table", {
        x: w * 0.075,
        y: h * (b.body?.length ? 0.45 : 0.31),
        width: w * 0.85,
        height,
        table: {
          ...table,
          cells,
          headerFill: accent,
          headerColor: dark ? "#132030" : "#FFFFFF",
          padding: 4 * scale,
          fontSize: Math.min(24 * scale, (height / cells.length) * 0.58),
        },
      }),
    );
  }
  if (b.chart) {
    const parts = createChart(b.chart.kind, b.chart.data, "", {
      width: w,
      height: h,
      color: accent,
      textColor: ink,
    });
    const scaleY = b.body?.length ? 0.63 : 0.78;
    for (const e of parts) {
      slide.elements.push({
        ...e,
        y: e.y * scaleY + h * (1 - scaleY),
        height: e.height * scaleY,
        fontSize: e.fontSize ? e.fontSize * scaleY : undefined,
      });
    }
  }
  return {
    slide,
    checks: slide.elements.map((e) => ({
      ...measure(deck, e),
      newOverlap: false,
    })),
    layout: b.layout ?? "content",
  };
}
export type Draft = ReturnType<typeof composeSlide>;
export type Preview = {
  jobId: string;
  version: number;
  state: string;
  total: number;
  slides: Slide[];
  width: number;
  height: number;
  follow: boolean;
};
export function draftPlan(deck: Deck, anchor: string, items: readonly Draft[]) {
  const at = deck.slides.findIndex((s) => s.id === anchor);
  check(at >= 0 && !deck.slides[at].hidden, "TARGET_NOT_FOUND");
  const slides = deck.slides.slice();
  slides.splice(at + 1, 0, ...items.map((x) => x.slide));
  const next = { ...deck, slides };
  check(!documentCapacityError(next), "LIMIT_EXCEEDED");
  const checks = items.flatMap((x) => x.checks);
  check(!checks.some((x) => x.outOfBounds), "OUT_OF_BOUNDS");
  return {
    next,
    inserted: items.map((x) => ({
      slideId: x.slide.id,
      layout: x.layout,
      position: "after" as const,
    })),
    changes: items.flatMap((x) =>
      x.slide.elements.map((e) => ({
        shapeId: e.id,
        before: null,
        after: describe(e),
      })),
    ),
    checks,
  };
}
