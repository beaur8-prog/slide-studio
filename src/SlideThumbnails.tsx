import { memo, useLayoutEffect, useRef, type DragEvent, type MouseEvent, type RefObject } from "react";
import { slideTitle } from "./model";
import SlidePreview from "./SlidePreview";
import type { Slide } from "./types";

type Actions = {
  select(id: string, event: MouseEvent): void;
  context(id: string, x: number, y: number): void;
  insertBefore(id: string | null, menu?: { x: number; y: number }): void;
  startDrag(id: string, index: number, event: DragEvent): void;
  dragOver(index: number, event: DragEvent): void;
  endDrag(): void;
  drop(index: number): void;
};

type RowProps = {
  slide?: Slide;
  width: number;
  height: number;
  index: number;
  active: boolean;
  selected: boolean;
  dropTarget: boolean;
  insertion: boolean;
  events: RefObject<Actions>;
};

// A text edit invalidates only its own slide. Leave other rows mounted with
// their buttons, focus and insertion targets, without rebuilding their JSX.
const ThumbnailRow = memo(function ThumbnailRow({
  slide, width, height, index, active, selected, dropTarget, insertion, events,
}: RowProps) {
  const before = slide?.id ?? null;
  const label = index === 0 ? "첫 슬라이드 앞에 삽입" : `슬라이드 ${index} 뒤에 삽입`;
  const gap = (
    <button
      type="button"
      className={`slide-insertion-gap ${dropTarget ? "drop-target" : ""}`}
      aria-label={label}
      title={`${label} · 붙여넣기 또는 새 슬라이드`}
      aria-pressed={insertion}
      onFocus={() => events.current.insertBefore(before)}
      onClick={() => events.current.insertBefore(before)}
      onContextMenu={event => {
        event.preventDefault();
        events.current.insertBefore(before, { x: event.clientX, y: event.clientY });
      }}
      onDragOver={event => events.current.dragOver(index, event)}
      onDrop={event => { event.preventDefault(); events.current.drop(index); }}
    />
  );
  if (!slide) return gap;
  const title = slideTitle(slide);
  const dropIndex = (event: DragEvent) => {
    const box = event.currentTarget.getBoundingClientRect();
    return index + (event.clientY >= box.top + box.height / 2 ? 1 : 0);
  };
  return <>
    {gap}
    <div
      className={`thumbnail-row ${selected ? "active" : ""} ${slide.hidden ? "hidden-slide" : ""}`}
      draggable
      onContextMenu={event => {
        event.preventDefault();
        events.current.context(slide.id, event.clientX, event.clientY);
      }}
      onDragStart={event => events.current.startDrag(slide.id, index, event)}
      onDragOver={event => events.current.dragOver(dropIndex(event), event)}
      onDragEnd={() => events.current.endDrag()}
      onDrop={event => { event.preventDefault(); events.current.drop(dropIndex(event)); }}
    >
      <span className="slide-number" title={slide.hidden ? "발표에서 숨김" : undefined}>{index + 1}</span>
      <button
        className="thumbnail-button"
        data-slide-id={slide.id}
        aria-label={`슬라이드 ${index + 1}: ${title}${slide.hidden ? " (숨김)" : ""}`}
        aria-current={active ? "true" : undefined}
        aria-pressed={selected}
        onClick={event => events.current.select(slide.id, event)}
      >
        <div className="thumbnail-preview" style={{ height: (176 * height) / width }}>
          <SlidePreview slide={slide} width={width} height={height} size={176} active={active} />
        </div>
      </button>
      <span className="thumbnail-caption">{title}</span>
    </div>
  </>;
});

export default function SlideThumbnails({
  slides, width, height, activeId, selectedIds, dropIndex, insertBefore, actions,
}: {
  slides: Slide[]; width: number; height: number; activeId: string; selectedIds: string[];
  dropIndex: number | null; insertBefore?: string | null; actions: Actions;
}) {
  // Event handlers must see the latest committed selection and slide order,
  // including when a previously unmodified row becomes the drag target.
  const events = useRef(actions);
  useLayoutEffect(() => { events.current = actions; });
  const selected = new Set(selectedIds);
  return <>
    {slides.map((slide, index) =>
      <ThumbnailRow key={slide.id} slide={slide} index={index} width={width} height={height}
        active={activeId === slide.id} selected={selected.has(slide.id)} events={events}
        dropTarget={dropIndex === index} insertion={insertBefore === slide.id} />
    )}
    <ThumbnailRow index={slides.length} width={width} height={height} active={false}
      selected={false} events={events} dropTarget={dropIndex === slides.length} insertion={insertBefore === null} />
  </>;
}
