import PptxGenJS from "pptxgenjs";
import JSZip from "jszip";
import type { ChartData, SlideElement } from "./types";
import { cells, parseChartData, type ChartDatum, type ChartKind, type InsertCanvas } from "./insert-content";
import { element } from "./model";
import {
  chartPartText,
  chartXml,
  child,
  readChartModel,
  CHART_NS,
} from "./chart";
import { readChartPackage } from "./pptx-chart";

const EDITOR_NS = "https://slide-studio.local/chart-editor/1";
const EXTENSION = "{16AB29E1-5EE2-4CBC-8344-76AFDA2E574A}";

export interface EditableChart {
  kind: ChartKind;
  title: string;
  color: string;
  textColor: string;
  fontFamily: string;
  data: ChartDatum[];
  seriesName?: string;
  more?: { name: string; values: number[] }[];
  imported?: boolean;
}

export function validateEditableChart(draft: EditableChart) {
  if (
    !["column", "bar", "line", "pie"].includes(draft.kind) ||
    !/^#[\da-f]{6}$/i.test(draft.color) ||
    !/^#[\da-f]{6}$/i.test(draft.textColor) ||
    draft.title.length > 80 ||
    !draft.fontFamily ||
    draft.fontFamily.length > 200 ||
    !draft.data.length ||
    draft.data.length > 500 ||
    (draft.more?.length ?? 0) > 15 ||
    !validName(draft.seriesName ?? "값") ||
    draft.more?.some(s => !validName(s.name) || s.values.length !== draft.data.length ||
      s.values.some(v => !Number.isFinite(v) || Math.abs(v) > 1e9)) ||
    draft.data.some(
      (d) =>
        !d.label.trim() ||
        d.label.length > 200 ||
        /[\r\n]/.test(d.label) ||
        !Number.isFinite(d.value) ||
        Math.abs(d.value) > 1e9,
    )
  )
    throw Error(
      "차트의 제목·색상·데이터를 확인하세요. 최대 500개 항목과 16개 값 열을 지원합니다.",
    );
  if (draft.kind === "pie" && draft.more?.length) throw Error("원형 차트는 값 열 한 개만 사용할 수 있습니다.");
  if (
    draft.kind === "pie" &&
    (draft.data.some((d) => d.value < 0) ||
      draft.data.reduce((sum, d) => sum + d.value, 0) <= 0)
  )
    throw Error("원형 차트는 음수 없이, 합계가 0보다 커야 합니다.");
}

const validName = (name:string) => !!name.trim() && name.length <= 200 && !/[\r\n]/.test(name);

// Rebuild only on explicit Apply. Reject ambiguous, linked or mixed charts
// so a preview or no-op cannot discard their original workbook or series.
export function readEditableChart(chart?: ChartData): EditableChart | null {
  if (!chart) return null;
  try {
    const root = chartXml(
      chartPartText(chart.parts.find((p) => p.path === chart.root)!.data),
    );
    const imported = !root.getElementsByTagNameNS(EDITOR_NS, "editableChart").length;
    const indices = Array.from(root.getElementsByTagNameNS(CHART_NS, "ser"),
      node => child(node, "idx")?.getAttribute("val"));
    if (new Set(indices).size !== indices.length) return null;
    const model = readChartModel(chart),
      plot = model.plots[0];
    if (
      model.approximate ||
      model.plots.length !== 1 ||
      !plot?.series.length || plot.series.length > 16 ||
      !["bar", "line", "pie"].includes(plot.kind) ||
      chart.parts.some((p) => p.relationships.some((r) => r.external))
    )
      return null;
    const series = plot.series[0];
    if (
      plot.series.some(s => s.values.length !== series.labels.length ||
        s.labels.length !== series.labels.length || s.labels.some((v,i) => v !== series.labels[i]) ||
        s.values.some(v => v === null))
    )
      return null;
    const draft: EditableChart = {
      kind:
        plot.kind === "bar"
          ? plot.horizontal
            ? "bar"
            : "column"
          : (plot.kind as "line" | "pie"),
      title: model.title,
      imported,
      seriesName: series.name,
      more: plot.series.slice(1).map(s => ({ name: s.name, values: s.values.map(v => v!) })),
      color:
        plot.kind === "pie"
          ? (series.pointColors[0] ?? series.color)
          : series.color,
      textColor: model.textColor,
      fontFamily: model.fontFamily,
      data: series.values.map((value, i) => ({
        label: series.labels[i],
        value: value!,
      })),
    };
    validateEditableChart(draft);
    return draft;
  } catch {
    return null;
  }
}

export const sameChartDraft = (a: EditableChart, b: EditableChart) =>
  a.kind === b.kind &&
  a.title.trim() === b.title.trim() &&
  a.color.toLowerCase() === b.color.toLowerCase() &&
  a.textColor.toLowerCase() === b.textColor.toLowerCase() &&
  a.fontFamily === b.fontFamily &&
  (a.seriesName ?? "값") === (b.seriesName ?? "값") &&
  JSON.stringify(a.more ?? []) === JSON.stringify(b.more ?? []) &&
  a.data.length === b.data.length &&
  a.data.every(
    (d, i) => d.label === b.data[i].label && d.value === b.data[i].value,
  );

const quoted = (s:string) => '"' + s.replaceAll('"','""') + '"';

export function chartDataText(data: ChartDatum[], source?: EditableChart) {
  const more = source?.more ?? [];
  return [
    ["항목", quoted(source?.seriesName ?? "값"), ...more.map(s => quoted(s.name))].join(","),
    ...data.map((d,i) => [quoted(d.label), d.value, ...more.map(s => s.values[i])].join(",")),
  ].join("\n");
}

export function parseChartGrid(text: string): Pick<EditableChart, "data" | "seriesName" | "more"> {
  if (text.length > 300000) throw Error("차트 입력은 30만 자까지 가능합니다.");
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter(l => l.trim());
  if (!lines.length) throw Error("차트 데이터를 입력하세요.");
  const sep = lines[0].includes("\t") && !lines[0].startsWith("항목,") ? "\t" : ",";
  if (!lines[0].includes(sep)) return {
    data: lines.map((line,i) => {
      const row = parseChartData(line)[0];
      return { ...row, label: row.label === "항목 1" ? "항목 " + (i + 1) : row.label };
    })
  };
  const rows = lines.map(line => cells(line,sep));
  const n = rows[0].length - 1;
  if (n < 1 || n > 16) throw Error("값 열은 1~16개로 입력하세요.");
  // The editor quotes series names, including numeric names such as years.
  const header = lines[0].startsWith('항목,"') || rows[0][0] === "" ||
    (rows.length > 1 && rows[0].slice(1).every(v => v && isNaN(Number(v))));
  const names = header ? rows.shift()!.slice(1) : Array.from({length:n},(_,i) => n===1 ? "값" : "계열 " + (i+1));
  const more = names.slice(1).map(name => ({ name, values: [] as number[] }));
  const data = rows.map((row,i) => {
    const index = i + (header ? 2 : 1);
    if (row.length !== n + 1) throw Error(index + "행의 열 수가 맞지 않습니다.");
    const values = row.slice(1).map(v => {
      if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(v)) throw Error(index + "행의 숫자를 확인하세요.");
      return Number(v);
    });
    more.forEach((s,j) => s.values.push(values[j+1]));
    return {label:row[0], value:values[0]};
  });
  return {data, seriesName:names[0], more};
}

export async function createEditableChart(
  draft: EditableChart,
  canvas: Pick<InsertCanvas, "width" | "height">,
): Promise<SlideElement> {
  validateEditableChart(draft);
  const pptx = new PptxGenJS();
  pptx.defineLayout({
    name: "STUDIO_CHART",
    width: canvas.width / 96,
    height: canvas.height / 96,
  });
  pptx.layout = "STUDIO_CHART";
  pptx.theme = {
    headFontFace: draft.fontFamily,
    bodyFontFace: draft.fontFamily,
  };
  const frame = {
    x: canvas.width * 0.1,
    y: canvas.height * 0.12,
    width: canvas.width * 0.8,
    height: canvas.height * 0.76,
  };
  const palette = [
    draft.color.slice(1),
    "ED7D31",
    "70AD47",
    "8064A2",
    "5B9BD5",
    "FFC000",
  ];
  pptx.addSlide().addChart(
    draft.kind === "column" || draft.kind === "bar"
      ? pptx.ChartType.bar
      : pptx.ChartType[draft.kind],
    [
      {
        name: draft.seriesName ?? "값",
        labels: draft.data.map((d) => d.label),
        values: draft.data.map((d) => d.value),
      },
      ...(draft.more ?? []).map(s => ({name:s.name,labels:draft.data.map(d=>d.label),values:[...s.values]})),
    ],
    {
      x: frame.x / 96,
      y: frame.y / 96,
      w: frame.width / 96,
      h: frame.height / 96,
      barDir: draft.kind === "bar" ? "bar" : "col",
      barGrouping: "clustered",
      chartColors: draft.kind === "pie" || draft.more?.length ? palette : [palette[0]],
      showTitle: !!draft.title.trim(),
      title: draft.title.trim(),
      titleFontFace: draft.fontFamily,
      titleFontSize: 24,
      titleColor: draft.textColor.slice(1),
      showLegend: draft.kind === "pie" || !!draft.more?.length,
      legendPos: "b",
      legendFontFace: draft.fontFamily,
      legendFontSize: 14,
      legendColor: draft.textColor.slice(1),
      catAxisLabelFontFace: draft.fontFamily,
      valAxisLabelFontFace: draft.fontFamily,
      catAxisLabelFontSize: 14,
      valAxisLabelFontSize: 14,
      catAxisLabelColor: draft.textColor.slice(1),
      valAxisLabelColor: draft.textColor.slice(1),
      catGridLine: { style: "none" },
      valGridLine: { color: "D7DCE2", size: 0.5 },
      lineSize: 2.5,
      lineDataSymbol: "circle",
      lineDataSymbolSize: 5,
      showValue: false,
    },
  );
  const zip = await JSZip.loadAsync(
    await pptx.write({ outputType: "uint8array", compression: true }),
  );
  const rootPath = Object.keys(zip.files).find((p) =>
    /^ppt\/charts\/chart\d+\.xml$/.test(p),
  );
  if (!rootPath) throw Error("차트를 생성하지 못했습니다.");
  const colors = Object.fromEntries(
    palette.map((c, i) => [`accent${i + 1}`, "#" + c]),
  );
  const chart = await readChartPackage(
    rootPath,
    colors,
    draft.fontFamily,
    async (p) => zip.file(p)?.async("uint8array"),
    async (p) => {
      const bits = p.split("/"),
        name = bits.pop()!;
      const xml = await zip
        .file([...bits, "_rels", name + ".rels"].join("/"))
        ?.async("string");
      if (!xml) return [];
      return Array.from(chartXml(xml).documentElement.children).map((r) => {
        const external = r.getAttribute("TargetMode") === "External",
          target = r.getAttribute("Target")!;
        const resolved = target.startsWith("/")
          ? target.slice(1)
          : new URL(target, "https://opc.invalid/" + p).pathname.slice(1);
        return {
          id: r.getAttribute("Id")!,
          type: r.getAttribute("Type")!,
          external,
          ...(external ? { target } : { path: resolved }),
        };
      });
    },
  );
  const part = chart.parts.find((p) => p.path === chart.root)!;
  const doc = chartXml(chartPartText(part.data));
  // Store only an editor/version marker. The native chart and workbook remain
  // the single source of data and can be edited by PowerPoint without us.
  const extensions =
    child(doc.documentElement, "extLst") ??
    doc.createElementNS(CHART_NS, "c:extLst");
  const extension = doc.createElementNS(CHART_NS, "c:ext");
  extension.setAttribute("uri", EXTENSION);
  extension.append(doc.createElementNS(EDITOR_NS, "ss:editableChart"));
  extensions.append(extension);
  if (!extensions.parentNode) doc.documentElement.append(extensions);
  const bytes = new TextEncoder().encode(
    new XMLSerializer().serializeToString(doc),
  );
  part.data = btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
  return element("chart", {
    ...frame,
    name: draft.title.trim() || "차트",
    chart,
  });
}
