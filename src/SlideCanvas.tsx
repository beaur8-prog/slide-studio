import { GradientDefs, gradientCss } from "./gradient";
import { CustomShape } from "./CustomShape";
import { ShapeImageFill } from "./ShapeImageFill";
import type { DeferredVideo, DeferredVideos } from "./video";
import { VideoVisual } from "./VideoVisual";
import { ImageVisual } from "./ImageVisual";
import { ChartVisual } from "./ChartVisual";
import { SlideBackground } from "./SlideBackground";
import { SlideLinks } from "./slide-links";
import { alphaColor } from "./colors";
import EditableText from "./EditableText";
import {
  useTextHeight,
  textStyle,
  shapeTextElement,
  shapeTextFrame,
} from "./text-geometry";
export { textStyle } from "./text-geometry";
import {
  memo,
  useId,
  useRef,
  useLayoutEffect,
  useEffect,
  useState,
  useMemo,
} from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";
import type {
  Deck,
  Slide,
  SlideElement,
  TableData,
  TextParagraph,
  TextRun,
} from "./types";
import {
  fontStack,
  editableText,
  paragraphBullet,
  paragraphLines,
  scriptRuns,
  type TextEdit,
} from "./text-layout";
import {
  editableTextFormatRanges,
  trackTextFormat,
  applyPendingFontSize,
  type TextFormatRange,
} from "./text-formatting";
import {
  textPointOffset,
  restoreTextOffsets,
  type TextMenuSelection,
} from "./text-selection";
import {
  continueTextBullet,
  toggleTextBullets,
  textParagraphSelection,
  remapBulletOffset,
  hasTextBullets,
} from "./text-bullets";
import { LineShape } from "./LineShape";
import { trianglePoints, moveTrianglePoint } from "./shape-points";
import {
  selectionBounds,
  resizeElements,
  rotateElements,
} from "./canvas-resize";
import { expandGroups } from "./object-groups";
import { snapMovement } from "./object-arrange";
import { TableVisual } from "./TableEditor";
import { isElementHidden } from "./layers";
import { TableResizer } from "./TableResizer";
import {
  tableMerge,
  visibleTableCells,
  MAX_TABLE_ROWS,
  type TableCellRange,
} from "./table";
import { selectionRange, type TableCellSelection } from "./table-selection";

import { TextContent } from "./TextContent";
import { AudioVisual } from "./AudioVisual";
export { TextContent } from "./TextContent";

function StaticText({
  element,
  onHeight,
}: {
  element: SlideElement;
  onHeight?: (id: string, height: number) => void;
}) {
  const ref = useTextHeight(element, onHeight);
  return (
    <>
      <div ref={ref} className="element-text" style={textStyle(element)}>
        <TextContent element={element} />
      </div>
      <TextBorders element={element} />
    </>
  );
}

function TextBorders({ element: e }: { element: SlideElement }) {
  if (!e.borders) return null;
  const [top, right, bottom, left] = e.borders;
  return (
    <svg
      className="text-borders"
      viewBox={`0 0 ${e.width} ${e.height}`}
      preserveAspectRatio="none"
    >
      {[
        [0, 0, e.width, 0, top],
        [e.width, 0, e.width, e.height, right],
        [0, e.height, e.width, e.height, bottom],
        [0, 0, 0, e.height, left],
      ].map((edge, i) => {
        const b = edge[4] as typeof top;
        return (
          <line
            key={i}
            x1={edge[0] as number}
            y1={edge[1] as number}
            x2={edge[2] as number}
            y2={edge[3] as number}
            stroke={b.color}
            strokeOpacity={b.opacity}
            strokeWidth={b.width}
          />
        );
      })}
    </svg>
  );
}

export const ElementVisual = memo(function ElementVisual({
  element,
  onTextHeight,
  playMedia = false,
  deferredVideo,
}: {
  element: SlideElement;
  deferredVideo?: DeferredVideo;
  onTextHeight?: (id: string, height: number) => void;
  playMedia?: boolean;
}) {
  if (playMedia && element.type === "image" && deferredVideo && element.src === deferredVideo.poster)
    return <VideoVisual element={element} playing deferredVideo={deferredVideo} />;
  if (element.type === "video")
    return <VideoVisual element={element} playing={playMedia} />;
  if (element.type === "audio")
    return <AudioVisual element={element} playing={playMedia} />;
  if (element.type === "image")
    return <ImageVisual element={element} playing={playMedia} />;
  if (element.type === "chart") return <ChartVisual element={element} playing={playMedia} />;
  if (element.type !== "shape")
    return <ArtworkVisual element={element} onTextHeight={onTextHeight} />;
  return (
    <>
      <ArtworkVisual element={element} playing={playMedia} />
      {element.text !== undefined && (
        <div className="shape-text-frame" style={shapeTextFrame(element)}>
          <StaticText element={shapeTextElement(element)} />
        </div>
      )}
    </>
  );
});

function ArtworkVisual({
  element: e,
  onTextHeight,
  playing = false,
}: {
  element: SlideElement;
  onTextHeight?: (id: string, height: number) => void;
  playing?: boolean;
}) {
  const gradientId = "fill-" + useId().replace(/[^a-z0-9]/gi, "");
  if (e.type === "table") return <TableVisual element={e} />;
  if (e.type === "text")
    return <StaticText element={e} onHeight={onTextHeight} />;
  if ((!e.width || !e.height) && e.shape !== "line" && e.shape !== "arrow") {
    // Keep zero-area artwork in the model. SVG viewBoxes / custom-path scale
    // factors cannot be zero; only its outline can be visible at this size.
    const vertical = !e.width && e.height > 0;
    const outline = e.shape !== "custom" || e.paths?.some((path) => path.stroke);
    const open = e.paths?.some((path) => path.stroke && !/Z\s*$/i.test(path.d));
    const reverse = vertical ? e.flipV : e.flipH;
    return (
      <div
        style={{
          width: e.width || e.height,
          height: 0,
          transformOrigin: "0 0",
          transform: vertical ? "rotate(90deg)" : undefined,
        }}
      >
        <LineShape element={{
          ...e,
          width: e.width || e.height,
          height: 0,
          fill: "transparent",
          stroke: outline ? e.stroke : "transparent",
          lineStart: open ? (reverse ? e.lineEnd : e.lineStart) : undefined,
          lineEnd: open ? (reverse ? e.lineStart : e.lineEnd) : undefined,
        }} />
      </div>
    );
  }
  if (e.shape === "custom" && e.paths) return <CustomShape element={e} playing={playing} />;
  if ((e.shape === "line" || e.shape === "arrow") && (e.lineStart || e.lineEnd))
    return <LineShape element={e} />;
  if (e.shape === "line" || e.shape === "arrow")
    return (
      <svg
        className="element-svg"
        width="100%"
        height={Math.max(1, e.height)}
        viewBox={`0 0 ${Math.max(1, e.width)} ${Math.max(1, e.height)}`}
        preserveAspectRatio="none"
      >
        <line
          x1="0"
          y1={e.height / 2}
          x2={e.shape === "arrow" ? Math.max(0, e.width - 12) : e.width}
          y2={e.height / 2}
          stroke={e.stroke && e.stroke !== "transparent" ? e.stroke : e.fill}
          strokeWidth={e.strokeWidth || 3}
        />
        {e.shape === "arrow" && (
          <polygon
            points={`${e.width},${e.height / 2} ${e.width - 16},${e.height / 2 - 8} ${e.width - 16},${e.height / 2 + 8}`}
            fill={e.stroke && e.stroke !== "transparent" ? e.stroke : e.fill}
          />
        )}
      </svg>
    );
  return (
    <svg
      className="element-svg"
      width="100%"
      height="100%"
      viewBox={`0 0 ${e.width} ${e.height}`}
      preserveAspectRatio="none"
      style={{ transform: `scale(${e.flipH ? -1 : 1},${e.flipV ? -1 : 1})` }}
    >
      <GradientDefs gradient={e.gradient} id={gradientId} />
      <ShapeImageFill element={e} id={`${gradientId}-image`} playing={playing} />
      <g
        fill={e.imageFill ? `url(#${gradientId}-image)` : e.gradient ? `url(#${gradientId})` : (e.fill ?? "none")}
        fillOpacity={e.fillOpacity}
        stroke={e.stroke ?? "none"}
        strokeOpacity={e.strokeOpacity}
        strokeWidth={e.strokeWidth ?? 0}
        strokeDasharray={e.strokeDash?.join(" ")}
        strokeLinecap={e.strokeCap}
      >
        {e.shape === "ellipse" ? (
          <ellipse
            cx={e.width / 2}
            cy={e.height / 2}
            rx={e.width / 2}
            ry={e.height / 2}
          />
        ) : e.shape === "triangle" ? (
          <polygon
            points={`${e.width / 2},0 ${e.width},${e.height} 0,${e.height}`}
          />
        ) : (
          <rect
            width={e.width}
            height={e.height}
            rx={e.shape === "roundRect" ? (e.cornerRadius ?? 22) : 0}
          />
        )}
      </g>
    </svg>
  );
}
export function elementStyle(e: SlideElement): CSSProperties {
  return {
    left: e.x,
    top: e.y,
    width: e.width,
    height: e.height,
    transform: `rotate(${e.rotation}deg)`,
    // A picture's alphaModFix affects its bitmap, independently of its outline.
    opacity: e.type === "image" ? 1 : e.opacity,
    filter: e.shadow
      ? `drop-shadow(${e.shadow.dx}px ${e.shadow.dy}px ${e.shadow.blur / 2}px ${alphaColor(e.shadow.color, e.shadow.opacity)})`
      : undefined,
  };
}
export const SlideVisual = memo(function SlideVisual({
  slide,
  width,
  height,
  scale = 1,
  interactive = false,
  playMedia = false,
  deferredVideos,
  onSlideLink,
}: {
  slide: Slide;
  width: number;
  height: number;
  scale?: number;
  interactive?: boolean;
  playMedia?: boolean;
  deferredVideos?: DeferredVideos;
  onSlideLink?: (slideId: string) => void;
}) {
  const links = useMemo(() => ({interactive,onSlideLink}),[interactive,onSlideLink]);
  return (
    <SlideLinks.Provider value={links}>
      <div
        className="slide-visual"
        style={{
          width,
          height,
          background: slide.background,
          backgroundImage: gradientCss(slide.backgroundGradient),
          transform: `scale(${scale})`,
        }}
      >
        <SlideBackground slide={slide} width={width} height={height} playMedia={playMedia} />
        {slide.elements.filter(e => !isElementHidden(e)).map((e) => (
          <div
            key={e.id}
            className="slide-element static"
            style={elementStyle(e)}
          >
            <ElementVisual element={e} playMedia={playMedia} deferredVideo={deferredVideos?.get(e.id)} />
            {interactive && e.hyperlink?.url && (
              <a
                className="presentation-link"
                href={e.hyperlink.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={e.text || e.alt || "웹 링크 열기"}
                onClick={(event) => event.stopPropagation()}
              />
            )}
            {interactive && e.hyperlink?.slideId && (
              <button
                className="presentation-link"
                aria-label={e.text || "연결한 슬라이드로 이동"}
                onClick={(event) => {
                  event.stopPropagation();
                  onSlideLink?.(e.hyperlink!.slideId!);
                }}
              />
            )}
          </div>
        ))}
      </div>
    </SlideLinks.Provider>
  );
});
type Drag = {
  pointer: number;
  host: HTMLElement;
  startX: number;
  startY: number;
  elements: SlideElement[];
  ids: string[];
  handle?: string;
  moved: boolean;
};
type CellDrag = {
  pointer: number;
  host: HTMLElement;
  viewport: HTMLElement | null;
  selection: TableCellSelection;
  clientX: number;
  clientY: number;
  frame: number;
};

function cellAtPoint(host: HTMLElement, x: number, y: number) {
  const cell = document
    .elementFromPoint(x, y)
    ?.closest<HTMLElement>("[data-row][data-column]");
  const coordinates = (node: HTMLElement) => ({
    row: Number(node.dataset.row),
    column: Number(node.dataset.column),
  });
  if (cell && host.contains(cell)) return coordinates(cell);
  // Pointer capture retargets events to the initial cell. Actual DOM rectangles
  // also account for scrolling, custom row/column sizes, zoom and rotation.
  let nearest: HTMLElement | null = null,
    distance = Infinity;
  for (const candidate of host.querySelectorAll<HTMLElement>(
    "[data-row][data-column]",
  )) {
    const rect = candidate.getBoundingClientRect();
    const dx = Math.max(rect.left - x, 0, x - rect.right);
    const dy = Math.max(rect.top - y, 0, y - rect.bottom);
    const next = dx * dx + dy * dy;
    if (next < distance) {
      nearest = candidate;
      distance = next;
    }
  }
  return nearest ? coordinates(nearest) : null;
}
interface Props {
  deck: Deck;
  slide: Slide;
  sourceElements: SlideElement[];
  contextMenu: (
    id: string,
    x: number,
    y: number,
    selection?: TextMenuSelection,
  ) => void;
  scale: number;
  selected: string[];
  tableSelection: TableCellSelection | null;
  selectTableCells: (selection: TableCellSelection | null) => void;
  editing: string | null;
  select: (ids: string[]) => void;
  edit: (id: string | null) => void;
  editTable?: (id: string, range?: TableCellRange) => void;
  editChart?: (id: string) => void;
  resizeTable: (id: string, before: TableData, after: TableData) => void;
  appendTableRow: (id: string) => boolean;
  tableResizeEnabled: boolean;
  begin: () => void;
  preview: (elements: SlideElement[]) => void;
  finish: () => void;
  cancel: () => void;
  changeText: (
    id: string,
    text: string,
    formats?: TextFormatRange[],
    edit?: TextEdit,
  ) => void;
  changeCell: (
    id: string,
    row: number,
    column: number,
    text: string,
    formats?: TextFormatRange[],
    edit?: TextEdit,
  ) => void;
  resizeText: (id: string, height: number) => void;
  showGuides: boolean;
  grid: boolean;
  gridVisible: boolean;
  smartGuides: boolean;
}
export default function SlideCanvas({
  contextMenu,
  deck,
  slide,
  sourceElements,
  scale,
  selected,
  tableSelection,
  selectTableCells,
  editing,
  select,
  edit,
  editTable,
  editChart,
  resizeTable,
  appendTableRow,
  tableResizeEnabled,
  begin,
  preview,
  finish,
  cancel,
  changeText,
  changeCell,
  resizeText,
  showGuides,
  grid,
  gridVisible,
  smartGuides,
}: Props) {
  const editPoint = useRef<{ id: string; x: number; y: number } | null>(null);
  const pointerSelecting = useRef(false);
  const openContextMenu = (
    element: SlideElement,
    host: HTMLElement,
    x: number,
    y: number,
  ) => {
    const input =
      editing === element.id
        ? host.querySelector<HTMLElement>(".editing-text")
        : null;
    const selection = getSelection();
    if (
      input &&
      selection?.rangeCount &&
      input.contains(selection.anchorNode) &&
      input.contains(selection.focusNode)
    ) {
      const range = selection.getRangeAt(0).cloneRange();
      contextMenu(element.id, x, y, {
        host: input,
        range,
        backward:
          !range.collapsed &&
          selection.anchorNode === range.endContainer &&
          selection.anchorOffset === range.endOffset,
      });
    } else {
      host.focus({ preventScroll: true });
      contextMenu(element.id, x, y);
    }
  };
  const marqueeRef = useRef<{
    pointer: number;
    x: number;
    y: number;
    initial: string[];
  } | null>(null);
  const [marquee, setMarquee] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const [snapLines, setSnapLines] = useState<{ axis: "x" | "y"; at: number }[]>(
    [],
  );
  const [inlineCell, setInlineCell] = useState<{
    id: string;
    row: number;
    column: number;
  } | null>(null);
  const startCell = (
    element: SlideElement,
    row: number,
    column: number,
    seed?: string,
  ) => {
    if (!element.table || element.locked) return;
    const merge = tableMerge(element.table, row, column),
      r = merge?.row ?? row,
      c = merge?.column ?? column;
    stopCellDrag();
    select([element.id]);
    begin();
    edit(element.id);
    selectTableCells({
      elementId: element.id,
      anchor: { row: r, column: c },
      focus: { row: r, column: c },
    });
    if (seed !== undefined) changeCell(element.id, r, c, seed);
    setInlineCell({ id: element.id, row: r, column: c });
  };
  const drag = useRef<Drag | null>(null);
  const cellDrag = useRef<CellDrag | null>(null);
  const tableSelectionRef = useRef(tableSelection);
  tableSelectionRef.current = tableSelection;
  const selectCellsRef = useRef(selectTableCells);
  selectCellsRef.current = selectTableCells;
  const finishRef = useRef(finish);
  finishRef.current = finish;
  const cancelRef = useRef(cancel);
  cancelRef.current = cancel;
  const stopObjectDrag = (commit = false) => {
    const current = drag.current;
    drag.current = null;
    if (!current) return;
    if (commit) finishRef.current();
    else cancelRef.current();
    if (current.host.hasPointerCapture(current.pointer))
      current.host.releasePointerCapture(current.pointer);
    setSnapLines([]);
  };
  const stopCellDrag = () => {
    const current = cellDrag.current;
    cellDrag.current = null;
    if (!current) return;
    cancelAnimationFrame(current.frame);
    if (current.host.hasPointerCapture(current.pointer))
      current.host.releasePointerCapture(current.pointer);
  };
  const updateCellDrag = () => {
    const current = cellDrag.current;
    if (!current) return;
    const focus = cellAtPoint(current.host, current.clientX, current.clientY);
    if (
      !focus ||
      (focus.row === current.selection.focus.row &&
        focus.column === current.selection.focus.column)
    )
      return;
    current.selection = { ...current.selection, focus };
    tableSelectionRef.current = current.selection;
    selectCellsRef.current(current.selection);
  };
  const scrollCellDrag = () => {
    const current = cellDrag.current;
    if (!current) return;
    if (!current.host.isConnected) {
      stopCellDrag();
      return;
    }
    const viewport = current.viewport;
    if (viewport) {
      const bounds = viewport.getBoundingClientRect();
      const speed = (position: number, start: number, end: number) =>
        position < start + 24
          ? -Math.min(18, (start + 24 - position) / 2)
          : position > end - 24
            ? Math.min(18, (position - end + 24) / 2)
            : 0;
      const left = viewport.scrollLeft,
        top = viewport.scrollTop;
      viewport.scrollLeft += speed(current.clientX, bounds.left, bounds.right);
      viewport.scrollTop += speed(current.clientY, bounds.top, bounds.bottom);
      if (left !== viewport.scrollLeft || top !== viewport.scrollTop)
        updateCellDrag();
    }
    current.frame = requestAnimationFrame(scrollCellDrag);
  };
  useEffect(() => {
    const pointerEnded = (event: PointerEvent) => {
      if (cellDrag.current?.pointer === event.pointerId) stopCellDrag();
      if (drag.current?.pointer === event.pointerId)
        stopObjectDrag(event.type === "pointerup");
    };
    const blur = () => {
      marqueeRef.current = null;
      setMarquee(null);
      setSnapLines([]);
      stopCellDrag();
      stopObjectDrag();
    };
    const key = (event: KeyboardEvent) => {
      if (!drag.current) return;
      // Keep other document commands out of an in-progress gesture. Escape
      // restores the original geometry and leaves the redo branch untouched.
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.key === "Escape") stopObjectDrag();
    };
    const wheel = (event: WheelEvent) => {
      if (!drag.current) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    window.addEventListener("pointerup", pointerEnded);
    window.addEventListener("pointercancel", pointerEnded);
    window.addEventListener("blur", blur);
    window.addEventListener("keydown", key, true);
    window.addEventListener("wheel", wheel, { capture: true, passive: false });
    document.addEventListener("scroll", updateCellDrag, true);
    return () => {
      stopCellDrag();
      window.removeEventListener("pointerup", pointerEnded);
      window.removeEventListener("pointercancel", pointerEnded);
      window.removeEventListener("blur", blur);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("wheel", wheel, true);
      document.removeEventListener("scroll", updateCellDrag, true);
    };
  }, []);
  useEffect(() => {
    stopCellDrag();
    stopObjectDrag();
  }, [slide.id]);
  useEffect(() => {
    if (
      cellDrag.current &&
      tableSelection?.elementId !== cellDrag.current.selection.elementId
    )
      stopCellDrag();
  }, [tableSelection]);
  const down = (ev: ReactPointerEvent, el: SlideElement, handle?: string) => {
    if (ev.button !== 0 || editing === el.id) return;
    ev.stopPropagation();
    if (
      !handle &&
      el.type === "table" &&
      el.table &&
      !el.locked &&
      !(el.groups?.length && !ev.altKey)
    ) {
      const host = ev.currentTarget as HTMLElement;
      const cell =
        ev.target instanceof Element
          ? ev.target.closest<HTMLElement>("[data-row][data-column]")
          : null;
      if (cell && host.contains(cell)) {
        const rect = host.getBoundingClientRect(),
          angle = (el.rotation * Math.PI) / 180;
        const dx = ev.clientX - (rect.left + rect.width / 2),
          dy = ev.clientY - (rect.top + rect.height / 2);
        const x =
          (dx * Math.cos(angle) + dy * Math.sin(angle)) / scale + el.width / 2;
        const y =
          (-dx * Math.sin(angle) + dy * Math.cos(angle)) / scale +
          el.height / 2;
        const onEdge =
          x < 4 / scale ||
          y < 4 / scale ||
          el.width - x < 4 / scale ||
          el.height - y < 4 / scale;
        if (!onEdge) {
          ev.preventDefault();
          stopCellDrag();
          host.focus({ preventScroll: true });
          const focus = {
            row: Number(cell.dataset.row),
            column: Number(cell.dataset.column),
          };
          const previous = tableSelectionRef.current;
          const anchor =
            ev.shiftKey && previous?.elementId === el.id
              ? {
                  row: Math.max(
                    0,
                    Math.min(el.table.cells.length - 1, previous.anchor.row),
                  ),
                  column: Math.max(
                    0,
                    Math.min(
                      el.table.cells[0].length - 1,
                      previous.anchor.column,
                    ),
                  ),
                }
              : focus;
          const selection = { elementId: el.id, anchor, focus };
          select([el.id]);
          edit(null);
          tableSelectionRef.current = selection;
          selectTableCells(selection);
          host.setPointerCapture(ev.pointerId);
          cellDrag.current = {
            pointer: ev.pointerId,
            host,
            viewport: host.closest<HTMLElement>(".canvas-area"),
            selection,
            clientX: ev.clientX,
            clientY: ev.clientY,
            frame: requestAnimationFrame(scrollCellDrag),
          };
          return;
        }
      }
    }
    stopCellDrag();
    tableSelectionRef.current = null;
    selectTableCells(null);
    const pointEdit = handle?.startsWith("triangle-point-");
    const members =
      ev.altKey || pointEdit ? [el.id] : expandGroups(slide.elements, [el.id]);
    let ids = selected.includes(el.id) ? selected : members;
    if (!ev.altKey && !pointEdit) ids = expandGroups(slide.elements, ids);
    if ((ev.shiftKey || ev.ctrlKey || ev.metaKey) && !handle) {
      ids = members.every((id) => selected.includes(id))
        ? selected.filter((id) => !members.includes(id))
        : [...new Set([...selected, ...members])];
      select(ids);
      return;
    }
    select(ids);
    if (el.locked) return;
    begin();
    ev.currentTarget.setPointerCapture(ev.pointerId);
    drag.current = {
      pointer: ev.pointerId,
      host: ev.currentTarget as HTMLElement,
      startX: ev.clientX,
      startY: ev.clientY,
      // Geometry helpers are immutable, so retain shared media and chart data.
      elements: sourceElements,
      ids,
      handle,
      moved: false,
    };
  };
  const move = (ev: ReactPointerEvent) => {
    const rectangle = marqueeRef.current;
    if (rectangle?.pointer === ev.pointerId) {
      const canvas = ev.currentTarget.getBoundingClientRect();
      const x = (ev.clientX - canvas.left) / scale,
        y = (ev.clientY - canvas.top) / scale;
      const box = {
        x: Math.min(x, rectangle.x),
        y: Math.min(y, rectangle.y),
        width: Math.abs(x - rectangle.x),
        height: Math.abs(y - rectangle.y),
      };
      setMarquee(box);
      const contained = slide.elements.filter((e) => {
        if (isElementHidden(e)) return false;
        const angle = (e.rotation * Math.PI) / 180;
        const w =
          Math.abs(e.width * Math.cos(angle)) +
          Math.abs(e.height * Math.sin(angle));
        const h =
          Math.abs(e.width * Math.sin(angle)) +
          Math.abs(e.height * Math.cos(angle));
        return (
          e.x + e.width / 2 - w / 2 >= box.x &&
          e.y + e.height / 2 - h / 2 >= box.y &&
          e.x + e.width / 2 + w / 2 <= box.x + box.width &&
          e.y + e.height / 2 + h / 2 <= box.y + box.height
        );
      });
      const ids = contained
        .filter(
          (e) =>
            !e.groups?.length ||
            expandGroups(slide.elements, [e.id]).every((id) =>
              contained.some((item) => item.id === id),
            ),
        )
        .map((e) => e.id);
      select([...new Set([...rectangle.initial, ...ids])]);
      return;
    }
    if (cellDrag.current?.pointer === ev.pointerId) {
      cellDrag.current.clientX = ev.clientX;
      cellDrag.current.clientY = ev.clientY;
      updateCellDrag();
      return;
    }
    const d = drag.current;
    if (!d || ev.pointerId !== d.pointer) return;
    let dx = (ev.clientX - d.startX) / scale,
      dy = (ev.clientY - d.startY) / scale;
    if (Math.abs(dx) + Math.abs(dy) < 2 && !d.moved) return;
    d.moved = true;
    if (!dx && !dy) {
      setSnapLines([]);
      preview(d.elements);
      return;
    }
    if (d.handle?.startsWith("triangle-point-")) {
      const index = Number(d.handle.slice("triangle-point-".length));
      preview(
        d.elements.map((e) =>
          e.id === d.ids[0] ? moveTrianglePoint(e, index, dx, dy) : e,
        ),
      );
      return;
    }
    if (d.handle === "rotate") {
      const canvas = ev.currentTarget.getBoundingClientRect();
      const bounds = selectionBounds(
        d.elements.filter((e) => d.ids.includes(e.id) && !e.locked),
      );
      const cx = canvas.left + (bounds.x + bounds.width / 2) * scale;
      const cy = canvas.top + (bounds.y + bounds.height / 2) * scale;
      let angle =
        ((Math.atan2(ev.clientY - cy, ev.clientX - cx) -
          Math.atan2(d.startY - cy, d.startX - cx)) *
          180) /
        Math.PI;
      if (ev.shiftKey) angle = Math.round(angle / 15) * 15;
      preview(rotateElements(d.elements, d.ids, angle));
      return;
    }
    const constrainedAxis = ev.shiftKey && !d.handle ? (Math.abs(dx) > Math.abs(dy) ? "x" : "y") : undefined;
    if (constrainedAxis) {
      if (constrainedAxis === "x") dy = 0;
      else dx = 0;
    }
    if (!d.handle) {
      const moving = d.elements.filter(
        (e) => d.ids.includes(e.id) && !e.locked,
      );
      const left = Math.min(...moving.map((e) => e.x)),
        top = Math.min(...moving.map((e) => e.y));
      const right = Math.max(...moving.map((e) => e.x + e.width)),
        bottom = Math.max(...moving.map((e) => e.y + e.height));
      // Snap the shared translation, preserving every relative position.
      if (grid && !ev.altKey) {
        if (constrainedAxis !== "y") dx = Math.round((left + dx) / 10) * 10 - left;
        if (constrainedAxis !== "x") dy = Math.round((top + dy) / 10) * 10 - top;
      }
      if (smartGuides && !ev.altKey) {
        const snap = snapMovement(
          d.elements,
          moving.map(e => e.id),
          dx,
          dy,
          deck.width,
          deck.height,
          7 / scale,
          constrainedAxis,
        );
        dx = snap.dx;
        dy = snap.dy;
        setSnapLines(snap.guides);
      } else setSnapLines([]);
    }
    if (d.handle) {
      preview(resizeElements(d.elements, d.ids, d.handle, dx, dy, ev.shiftKey));
      return;
    }
    preview(
      d.elements.map((e) => {
        if (!d.ids.includes(e.id) || e.locked) return e;
        if (!d.handle) {
          let x = e.x + dx,
            y = e.y + dy;
          return { ...e, x, y };
        }
        return e;
      }),
    );
  };
  const up = (ev: ReactPointerEvent) => {
    if (snapLines.length) setSnapLines([]);
    if (marqueeRef.current?.pointer === ev.pointerId) {
      marqueeRef.current = null;
      setMarquee(null);
    }
    if (cellDrag.current?.pointer === ev.pointerId) stopCellDrag();
    if (drag.current?.pointer === ev.pointerId) {
      const { moved, handle, ids } = drag.current;
      const item = !moved && !handle && ids.length === 1 && slide.elements.find(el => el.id === ids[0]);
      stopObjectDrag(true);
      if (item && item.type === "text" && item.prompt && !item.text && !item.locked) {
        begin();
        edit(item.id);
      }
    }
  };
  const cancelPointer = (ev: ReactPointerEvent) => {
    if (marqueeRef.current?.pointer === ev.pointerId) {
      marqueeRef.current = null;
      setMarquee(null);
    }
    if (cellDrag.current?.pointer === ev.pointerId) stopCellDrag();
    if (drag.current?.pointer === ev.pointerId) stopObjectDrag();
  };
  return (
    <div
      className="canvas-frame"
      data-testid="canvas-frame"
      style={{ width: deck.width * scale, height: deck.height * scale }}
    >
      <div
        className={`editable-slide ${gridVisible ? "grid-visible" : ""}`}
        data-testid="slide-canvas"
        style={{
          width: deck.width,
          height: deck.height,
          backgroundColor: slide.background,
          backgroundImage: gradientCss(slide.backgroundGradient),
          transform: `scale(${scale})`,
        }}
        onPointerDownCapture={() => { pointerSelecting.current = true; }}
        onPointerUpCapture={() => { pointerSelecting.current = false; }}
        onPointerCancelCapture={() => { pointerSelecting.current = false; }}
        onPointerDown={(e) => {
          if (
            e.target === e.currentTarget ||
            (e.target instanceof Element &&
              e.target.classList.contains("slide-artwork"))
          ) {
            if (e.button !== 0) return;
            e.preventDefault();
            stopCellDrag();
            tableSelectionRef.current = null;
            selectTableCells(null);
            const initial =
              e.shiftKey || e.ctrlKey || e.metaKey ? selected : [];
            select(initial);
            edit(null);
            const rect = e.currentTarget.getBoundingClientRect();
            marqueeRef.current = {
              pointer: e.pointerId,
              x: (e.clientX - rect.left) / scale,
              y: (e.clientY - rect.top) / scale,
              initial,
            };
            e.currentTarget.setPointerCapture(e.pointerId);
          }
        }}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={cancelPointer}
        onLostPointerCapture={cancelPointer}
        onWheelCapture={(event) => {
          if (cellDrag.current) event.stopPropagation();
        }}
      >
        <div className="slide-artwork">
          <SlideBackground slide={slide} width={deck.width} height={deck.height} />
          {snapLines.map((line, i) => (
            <div
              key={i}
              className={`guide ${line.axis === "x" ? "vertical" : "horizontal"}`}
              data-testid="object-snap-guide"
              style={line.axis === "x" ? { left: line.at } : { top: line.at }}
            />
          ))}
          {showGuides && (
            <>
              <div
                className="guide vertical"
                style={{ left: deck.width / 2 }}
              />
              <div
                className="guide horizontal"
                style={{ top: deck.height / 2 }}
              />
            </>
          )}
          {slide.elements.filter(e => !isElementHidden(e)).map((e) => (
            <div
              key={e.id}
              data-testid="slide-element"
              data-element-id={e.id}
              data-type={e.type}
              tabIndex={0}
              onFocus={(event) => {
                // Keyboard focus must identify the object that subsequent
                // Delete/nudge commands act on. Pointer selection handles its
                // own modifier/group semantics before the browser moves focus.
                if (event.target !== event.currentTarget || pointerSelecting.current) return;
                if (!selected.includes(e.id)) {
                  select(expandGroups(slide.elements, [e.id]));
                  selectTableCells(null);
                }
              }}
              className={`slide-element ${selected.includes(e.id) ? "selected" : ""} ${e.locked ? "locked" : ""} ${editing === e.id ? "editing" : ""}`}
              style={
                {
                  ...elementStyle(e),
                  "--inverse-scale": 1 / scale,
                } as CSSProperties
              }
              onContextMenu={(ev) => {
                ev.preventDefault();
                ev.stopPropagation();
                openContextMenu(e, ev.currentTarget, ev.clientX, ev.clientY);
              }}
              onKeyDown={(ev) => {
                if (
                  e.type === "table" &&
                  editing !== e.id &&
                  tableSelection?.elementId === e.id &&
                  !e.locked &&
                  !ev.ctrlKey &&
                  !ev.metaKey &&
                  !ev.altKey &&
                  (ev.key === "F2" ||
                    ev.key === "Enter" ||
                    ev.key.length === 1 ||
                    ev.nativeEvent.keyCode === 229)
                ) {
                  ev.stopPropagation();
                  const composing =
                    ev.nativeEvent.isComposing ||
                    ev.nativeEvent.keyCode === 229;
                  if (!composing) ev.preventDefault();
                  startCell(
                    e,
                    tableSelection.focus.row,
                    tableSelection.focus.column,
                    !composing && ev.key.length === 1 ? ev.key : undefined,
                  );
                  return;
                }
                if (
                  ev.key !== "ContextMenu" &&
                  !(ev.shiftKey && ev.key === "F10")
                )
                  return;
                ev.preventDefault();
                ev.stopPropagation();
                const bounds = ev.currentTarget.getBoundingClientRect();
                openContextMenu(
                  e,
                  ev.currentTarget,
                  bounds.left + bounds.width / 2,
                  bounds.top + bounds.height / 2,
                );
              }}
              onPointerDown={(ev) => down(ev, e)}
              onDoubleClick={(ev) => {
                ev.stopPropagation();
                if (e.type === "chart" && !e.locked) {
                  select([e.id]);
                  editChart?.(e.id);
                }
                if (e.type === "table" && !e.locked) {
                  select([e.id]);
                  const selection = tableSelectionRef.current;
                  editTable?.(
                    e.id,
                    selection?.elementId === e.id
                      ? selectionRange(selection)
                      : undefined,
                  );
                }
                if ((e.type === "text" || e.type === "shape") && !e.locked) {
                  select([e.id]);
                  editPoint.current = {
                    id: e.id,
                    x: ev.clientX,
                    y: ev.clientY,
                  };
                  begin();
                  edit(e.id);
                }
              }}
            >
              {editing === e.id && e.type !== "table" ? (
                <>
                  {e.type === "shape" && <ArtworkVisual element={e} />}
                  <div
                    style={
                      e.type === "shape"
                        ? shapeTextFrame(e)
                        : { width: "100%", height: "100%" }
                    }
                  >
                    <EditableText
                      element={e.type === "shape" ? shapeTextElement(e) : e}
                      initialPoint={
                        editPoint.current?.id === e.id
                          ? editPoint.current
                          : undefined
                      }
                      onHeight={e.type === "shape" ? undefined : resizeText}
                      onInput={(text, formats, edit) =>
                        changeText(e.id, text, formats, edit)
                      }
                      onDone={() => {
                        finish();
                        edit(null);
                        editPoint.current = null;
                      }}
                    />
                  </div>
                </>
              ) : e.type === "table" ? (
                <TableResizer
                  element={e}
                  scale={scale}
                  selected={selected.includes(e.id)}
                  enabled={tableResizeEnabled && !editing}
                  onStart={() => {
                    stopCellDrag();
                    if (tableSelectionRef.current?.elementId !== e.id) {
                      tableSelectionRef.current = null;
                      selectTableCells(null);
                    }
                    select([e.id]);
                    edit(null);
                  }}
                  onCommit={(before, after) => resizeTable(e.id, before, after)}
                  inlineEditing={
                    editing === e.id && inlineCell?.id === e.id
                      ? {
                          row: inlineCell.row,
                          column: inlineCell.column,
                          onInput: (text, formats, edit) =>
                            changeCell(
                              e.id,
                              inlineCell.row,
                              inlineCell.column,
                              text,
                              formats,
                              edit,
                            ),
                          onDone: () => {
                            finish();
                            edit(null);
                            setInlineCell(null);
                          },
                          onNavigate: (backward) => {
                            finish();
                            const cells = visibleTableCells(e.table!),
                              index = cells.findIndex(
                                (c) =>
                                  c.row === inlineCell.row &&
                                  c.column === inlineCell.column,
                              ),
                              next = cells[index + (backward ? -1 : 1)];
                            if (next) startCell(e, next.row, next.column);
                            else {
                              if (
                                !backward &&
                                e.table!.cells.length < MAX_TABLE_ROWS
                              ) {
                                const row = e.table!.cells.length;
                                if (!appendTableRow(e.id)) return;
                                edit(null);
                                setInlineCell(null);
                                selectTableCells({
                                  elementId: e.id,
                                  anchor: { row, column: 0 },
                                  focus: { row, column: 0 },
                                });
                                requestAnimationFrame(() =>
                                  document
                                    .querySelector<HTMLElement>(
                                      ".editable-slide .slide-element.selected",
                                    )
                                    ?.focus(),
                                );
                              } else {
                                edit(null);
                                setInlineCell(null);
                              }
                            }
                          },
                        }
                      : undefined
                  }
                  selection={
                    tableSelection?.elementId === e.id
                      ? selectionRange(tableSelection)
                      : undefined
                  }
                />
              ) : (
                e.type === "text" && e.prompt && !e.text ? (
                  <div className="slide-prompt" style={{
                    fontFamily: e.fontFamily, fontSize: e.fontSize, color: e.color,
                    textAlign: e.align === "center" ? "center" : "left",
                    justifyContent: e.verticalAlign === "middle" ? "center" : "flex-start",
                  }}>
                    {e.prompt === "title" ? "제목을 입력하십시오" :
                      e.prompt === "subtitle" ? "부제목을 입력하십시오" : "내용을 입력하십시오"}
                  </div>
                ) : <ElementVisual element={e} onTextHeight={resizeText} />
              )}
            </div>
          ))}
        </div>
        {marquee && (
          <div
            className="canvas-marquee"
            data-testid="canvas-marquee"
            style={{
              left: marquee.x,
              top: marquee.y,
              width: marquee.width,
              height: marquee.height,
            }}
          />
        )}
        {slide.elements
          .filter((e) => selected.includes(e.id) && !isElementHidden(e))
          .map((e) => (
            <div
              key={e.id}
              className={`slide-selection ${e.locked ? "locked" : ""} ${editing === e.id ? "editing" : ""} ${trianglePoints(e) ? "has-shape-points" : ""}`}
              style={
                {
                  ...elementStyle(e),
                  "--inverse-scale": 1 / scale,
                } as CSSProperties
              }
            >
              {e.type === "table" && !e.locked && !editing && (
                <>
                  <div
                    className="table-canvas-toolbar"
                    style={{ pointerEvents: "auto" }}
                  >
                    <button
                      type="button"
                      className="table-move-handle"
                      data-testid="table-move-handle"
                      aria-label="표 이동"
                      title="드래그하여 표 전체 이동"
                      onPointerDown={(event) => {
                        event.preventDefault();
                        down(event, e);
                      }}
                      onClick={(event) => {
                        event.stopPropagation();
                        selectTableCells(null);
                        select([e.id]);
                      }}
                    >
                      표 이동
                    </button>
                    {tableSelection?.elementId === e.id && (
                      <button
                        type="button"
                        data-testid="table-edit-selection"
                        onPointerDown={(event) => event.stopPropagation()}
                        onClick={(event) => {
                          event.stopPropagation();
                          editTable?.(e.id, selectionRange(tableSelection));
                        }}
                      >
                        선택 셀 편집
                      </button>
                    )}
                  </div>
                  {(["n", "e", "s", "w"] as const).map((side) => (
                    <div
                      key={side}
                      className={`table-move-edge ${side}`}
                      data-testid={`table-move-edge-${side}`}
                      style={{ pointerEvents: "auto" }}
                      onPointerDown={(event) => down(event, e)}
                    />
                  ))}
                </>
              )}
              {!e.locked &&
                selected.length === 1 &&
                !editing &&
                ["nw", "n", "ne", "e", "se", "s", "sw", "w"].map((h) => (
                  <span
                    key={h}
                    className={`resize-handle ${h}`}
                    data-testid={`resize-${h}`}
                    onPointerDown={(ev) => down(ev, e, h)}
                  />
                ))}
              {!e.locked && selected.length === 1 && !editing && (
                <button
                  type="button"
                  className="rotation-handle"
                  data-testid="rotate-handle"
                  aria-label="개체 회전"
                  title="회전 (Shift: 15° 단위)"
                  onPointerDown={(ev) => down(ev, e, "rotate")}
                >
                  ↻
                </button>
              )}
              {!e.locked &&
                selected.length === 1 &&
                !editing &&
                trianglePoints(e)?.map((point, index) => (
                  <button
                    key={index}
                    type="button"
                    className="shape-point-handle"
                    data-testid={`triangle-point-${index}`}
                    aria-label={`삼각형 꼭짓점 ${index + 1} 이동`}
                    title="꼭짓점 이동 · 방향키: 1px · Shift: 10px"
                    style={{
                      left: `${(e.flipH ? 1 - point.x : point.x) * 100}%`,
                      top: `${(e.flipV ? 1 - point.y : point.y) * 100}%`,
                    }}
                    onPointerDown={(event) => {
                      event.preventDefault();
                      event.currentTarget.focus({ preventScroll: true });
                      down(event, e, `triangle-point-${index}`);
                    }}
                    onKeyDown={(event) => {
                      const delta = {
                        ArrowLeft: [-1, 0],
                        ArrowRight: [1, 0],
                        ArrowUp: [0, -1],
                        ArrowDown: [0, 1],
                      }[event.key];
                      if (
                        !delta ||
                        event.ctrlKey ||
                        event.metaKey ||
                        event.altKey
                      )
                        return;
                      event.preventDefault();
                      event.stopPropagation();
                      const step = event.shiftKey ? 10 : 1;
                      begin();
                      preview(
                        sourceElements.map((item) =>
                          item.id === e.id
                            ? moveTrianglePoint(
                                item,
                                index,
                                delta[0] * step,
                                delta[1] * step,
                              )
                            : item,
                        ),
                      );
                      finish();
                    }}
                  />
                ))}
              {selected.includes(e.id) && (
                <span className="element-label">
                  {e.locked
                    ? "잠김"
                    : e.type === "text"
                      ? "텍스트"
                      : e.type === "image"
                        ? "이미지"
                        : e.type === "chart" ? "차트"
                        : e.type === "video"
                          ? "동영상"
                          : e.type === "audio" ? "오디오"
                          : e.type === "table"
                            ? "표 · 셀을 드래그하여 선택"
                            : "도형"}
                </span>
              )}
            </div>
          ))}
        {selected.length > 1 &&
          !editing &&
          (() => {
            const items = slide.elements.filter(
              (e) => selected.includes(e.id) && !e.locked,
            );
            if (items.length < 2 || items.every(isElementHidden)) return null;
            const box = selectionBounds(items);
            return (
              <div
                className="slide-selection"
                data-testid="selection-group"
                style={
                  {
                    ...elementStyle({ ...items[0], ...box, rotation: 0 }),
                    "--inverse-scale": 1 / scale,
                  } as CSSProperties
                }
              >
                {["nw", "n", "ne", "e", "se", "s", "sw", "w"].map((h) => (
                  <span
                    key={h}
                    className={`resize-handle ${h}`}
                    data-testid={`resize-${h}`}
                    onPointerDown={(ev) => down(ev, items[0], h)}
                  />
                ))}
                <button
                  type="button"
                  className="rotation-handle"
                  data-testid="rotate-handle"
                  aria-label="선택 개체 함께 회전"
                  title="함께 회전 (Shift: 15° 단위)"
                  onPointerDown={(ev) => down(ev, items[0], "rotate")}
                >
                  ↻
                </button>
              </div>
            );
          })()}
      </div>
    </div>
  );
}
