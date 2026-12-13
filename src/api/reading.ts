import type { Deck, Slide, SlideElement } from "../types";
import { isElementHidden } from "../layers";
import { readChartPreview } from "../chart";
import { describe, measure } from "./layout";
import { check } from "./edit";
import { pixelsToPoints as pt } from "../font-units";
import { artworkBounds } from "../object-arrange";

export function grid(e: SlideElement): string[][] | undefined {
  if (e.table) return e.table.cells;
  if (!e.chart) return;
  try {
    const model = readChartPreview(e.chart);
    return [
      ["Chart", "Plot", "Series", "Category", "X", "Value", "Format"],
      ...model.plots.flatMap((p) =>
        p.series.flatMap((s) =>
          s.values.map((value, i) => [
            model.title,
            p.kind,
            s.name,
            s.labels[i] ?? "",
            String(s.xValues?.[i] ?? ""),
            String(value ?? ""),
            s.pointFormats[i] ?? s.numberFormat,
          ]),
        ),
      ),
    ];
  } catch {
    return;
  }
}
function inOrder(slide: Slide) {
  return slide.elements
    .filter((e) => !isElementHidden(e))
    .sort((a, b) => a.y - b.y || a.x - b.x);
}
export function heading(items: SlideElement[]) {
  return items
    .filter((e) => e.text?.trim() && !e.field)
    .sort((a, b) => (b.fontSize ?? 0) - (a.fontSize ?? 0) || a.y - b.y)[0];
}
function section(slide: Slide) {
  const items = inOrder(slide);
  const title = heading(items);
  const objects = items.map((e) => {
    const rows = grid(e);
    return {
      ...describe(e),
      text: e.text ?? e.alt,
      truncated: false,
      rows,
      dataUnavailable: (!!e.chart && !rows) || undefined,
    };
  });
  const lines = objects.map((o) => ({
    shapeId: o.shapeId,
    text: [o.text, ...(o.rows ?? []).map((row) => row.join("\t"))]
      .filter(Boolean)
      .join("\n"),
  }));
  const md = objects
    .map((o, i) => {
      if (o.rows) {
        const row = (r: string[]) =>
          "| " +
          r
            .map((c) =>
              c
                .replaceAll("\\", "\\\\")
                .replaceAll("|", "\\|")
                .replace(/\r?\n/g, "<br>"),
            )
            .join(" | ") +
          " |";
        return [
          o.text,
          "[" + o.type + " " + o.shapeId + "]",
          ...o.rows.flatMap((r, j) =>
            j ? [row(r)] : [row(r), row(r.map(() => "---"))],
          ),
        ]
          .filter(Boolean)
          .join("\n");
      }
      if (o.shapeId === title?.id) return "";
      return (
        lines[i].text ||
        (["image", "chart", "video", "audio"].includes(o.type)
          ? "[" + o.type + " " + o.shapeId + "]"
          : "")
      );
    })
    .filter(Boolean)
    .join("\n\n");
  return {
    objects,
    lines,
    md,
    title: title?.text?.trim() ?? "",
    visuals:
      items.filter((e) => e.type === "image").length +
      Number(!!slide.backgroundImage),
    tables: items.filter((e) => e.table).length,
    charts: items.filter((e) => e.chart).length,
  };
}
// Slides are immutable in editor history. Changed slides automatically miss the cache.
const cache = new WeakMap<Slide, ReturnType<typeof section>>();
function index(s: Slide) {
  let r = cache.get(s);
  if (!r) {
    r = section(s);
    cache.set(s, r);
  }
  return r;
}
function rank(values: string[]) {
  const counts = new Map<string, number>();
  for (const v of values) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([value, count]) => ({ value, count }));
}
function csvCell(s: string) {
  const safe =
    /^[\s\uFEFF]*[=+@-]/.test(s) && !/^[-+]?\d+(\.\d+)?$/.test(s) ? "'" + s : s;
  return '"' + safe.replaceAll('"', '""') + '"';
}
function quality(deck: Deck, s: Slide) {
  const all = inOrder(s),
    items = all.slice(0, 200);
  const issues = items.flatMap((e, i) => {
    const m = measure(deck, e);
    const a = artworkBounds(e);
    const overlaps = e.text
      ? items
          .slice(i + 1)
          .filter((f) => {
            if (!f.text) return false;
            const b = artworkBounds(f);
            return (
              Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 2 &&
              Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 2
            );
          })
          .map((f) => f.id)
          .slice(0, 5)
      : [];
    return m.outOfBounds ||
      m.textOverflow === "warning" ||
      m.textOverflow === "unknown" ||
      overlaps.length
      ? [{ ...m, possibleTextOverlap: overlaps }]
      : [];
  });
  return { issues, unchecked: all.length - items.length };
}
type Query = {
  from?: number;
  to?: number;
  offset?: number;
  limit?: number;
  charOffset?: number;
  ordinal?: number;
  shapeId?: string;
  query?: string;
  rowLimit?: number;
  rowOffset?: number;
};
export function readDeck(deck: Deck, name: string, q: Query) {
  const from = q.from ?? 1,
    to = q.to ?? deck.slides.length,
    offset = q.offset ?? 0;
  check(from <= to && to <= deck.slides.length, "INVALID_RANGE");
  const slides = deck.slides
    .map((s, i) => ({ s, ordinal: i + 1 }))
    .filter(({ s, ordinal }) => !s.hidden && ordinal >= from && ordinal <= to);
  const meta = {
    totalSlides: deck.slides.length,
    visibleInRange: slides.length,
    from,
    to,
  };
  if (name === "office_extract_table") {
    const s = deck.slides[(q.ordinal ?? 0) - 1];
    const e = s && !s.hidden && inOrder(s).find((e) => e.id === q.shapeId);
    check(e, "TARGET_NOT_FOUND");
    const rows = grid(e);
    check(rows, "DATA_UNAVAILABLE");
    const start = q.rowOffset ?? 0;
    check(start <= rows.length, "INVALID_RANGE");
    const chunk = rows
      .slice(start, start + (q.rowLimit ?? 200))
      .map((r) => r.map(csvCell).join(","))
      .join("\r\n");
    check(chunk.length < 400000, "REDUCE_ROW_LIMIT");
    return {
      ordinal: q.ordinal,
      shapeId: q.shapeId,
      csv: chunk,
      totalRows: rows.length,
      nextRowOffset:
        start + (q.rowLimit ?? 200) < rows.length
          ? start + (q.rowLimit ?? 200)
          : null,
    };
  }
  if (name === "office_get_style_profile") {
    const items = slides.flatMap(({ s }) => inOrder(s));
    const texts = items.filter((e) => e.text?.trim() && !e.field);
    const samples = slides.slice(0, 12).map(({ s, ordinal }) => ({
      ordinal,
      title: index(s).title.slice(0, 140),
      body: inOrder(s)
        .find((e) => e.text && !e.field && e.text.trim() !== index(s).title)
        ?.text?.slice(0, 180),
    }));
    return {
      ...meta,
      theme: deck.theme,
      fonts: rank(
        texts.map((e) => e.fontFamilyEastAsian || e.fontFamily || ""),
      ),
      fontSizesPt: rank(
        texts.map((e) => (e.fontSize ? String(pt(e.fontSize)) : "")),
      ),
      textColors: rank(texts.map((e) => e.color ?? "")),
      fills: rank(items.map((e) => e.fill ?? "")),
      backgrounds: rank(slides.map(({ s }) => s.background)),
      leftMarginsPt: rank(texts.map((e) => String(Math.round(pt(e.x))))),
      meanTextLength: texts.length
        ? Math.round(
            texts.reduce((a, e) => a + e.text!.length, 0) / texts.length,
          )
        : 0,
      endings: rank(texts.map((e) => e.text!.trim().slice(-3))),
      samples,
    };
  }
  if (name === "office_search") {
    const needle = q.query!.toLowerCase(),
      hits = [];
    let count = 0;
    const limit = q.limit ?? 40;
    for (const { s, ordinal } of slides)
      for (const line of index(s).lines) {
        const i = line.text.toLowerCase().indexOf(needle);
        if (i < 0) continue;
        if (count++ < offset) continue;
        if (hits.length === limit)
          return { ...meta, hits, nextOffset: offset + hits.length };
        hits.push({
          ordinal,
          slideId: s.id,
          shapeId: line.shapeId,
          excerpt: line.text.slice(
            Math.max(0, i - 80),
            i + needle.length + 100,
          ),
        });
      }
    return { ...meta, hits, nextOffset: null };
  }
  check(offset <= slides.length, "INVALID_RANGE");
  let cursor = offset,
    chars = q.charOffset ?? 0,
    markdown = "",
    size = 0;
  const result = [];
  const limit =
    name === "office_check_quality"
      ? Math.min(5, q.limit ?? 5)
      : (q.limit ?? 50);
  while (cursor < slides.length && cursor < offset + limit) {
    const { s, ordinal } = slides[cursor];
    const { title, objects, md, visuals, tables, charts } = index(s);
    if (name === "office_extract_markdown") {
      const part =
        "## " +
        ordinal +
        ". " +
        (title || "(제목 없음)") +
        "\n\n" +
        (s.backgroundImage ? "[background image]\n" : "") +
        md +
        "\n\n";
      check(chars <= part.length, "INVALID_RANGE");
      let end = Math.min(part.length, chars + 24000 - markdown.length);
      if (end < part.length && /[\uD800-\uDBFF]/.test(part[end - 1])) end--;
      markdown += part.slice(chars, end);
      if (end < part.length) {
        chars = end;
        break;
      }
      chars = 0;
    } else {
      const entry = {
        ordinal,
        slideId: s.id,
        title: title.slice(0, 240),
        visuals,
        tables,
        charts,
        objectCount: objects.length,
        ...(name === "office_read_document"
          ? { elements: objects }
          : name === "office_check_quality"
            ? {
                ...quality(deck, s),
                duplicateTitle:
                  !!title &&
                  slides.some((x) => x.s !== s && index(x.s).title === title),
              }
            : {}),
      };
      const bytes = JSON.stringify(entry).length;
      if (size + bytes > 120000) {
        check(cursor > offset, "USE_PAGED_MARKDOWN");
        break;
      }
      size += bytes;
      result.push(entry);
    }
    cursor++;
  }
  return {
    ...meta,
    nextOffset: cursor < slides.length ? cursor : null,
    ...(name === "office_extract_markdown"
      ? { markdown, nextCharOffset: chars }
      : { slides: result }),
  };
}
