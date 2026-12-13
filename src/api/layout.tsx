import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Deck, SlideElement } from "../types";
import { TextContent } from "../TextContent";
import { textStyle, automaticTextHeight } from "../text-geometry";
import { artworkBounds } from "../object-arrange";
import { pixelsToPoints as pt } from "../font-units";

export function describe(e: SlideElement) {
  return {
    shapeId: e.id,
    type: e.type,
    shape: e.shape,
    locked: !!e.locked,
    grouped: !!e.groups?.length,
    xPt: pt(e.x),
    yPt: pt(e.y),
    widthPt: pt(e.width),
    heightPt: pt(e.height),
    rotation: e.rotation,
    fontSizePt: e.fontSize === undefined ? undefined : pt(e.fontSize),
    color: e.color,
    fill: e.fill,
    fontFamily: e.fontFamily,
    text: e.text?.slice(0, 4096),
    truncated: (e.text?.length ?? 0) > 4096,
    field: e.field,
  };
}

// Render only local text markup in the same CSS/font environment as the editor.
// Unsupported text flows get an explicit unknown, not an inferred pass.
export function measure(deck: Deck, e: SlideElement) {
  let height = e.height;
  let textOverflow: "pass" | "warning" | "unknown" | "n/a" = e.text
    ? "unknown"
    : "n/a";
  if (
    e.type === "text" &&
    (e.text?.length ?? 0) <= 4096 &&
    !e.textRotation &&
    (!e.writingMode || e.writingMode === "horizontal") &&
    (e.textColumns ?? 1) === 1 &&
    typeof document !== "undefined" &&
    document.fonts.status === "loaded"
  ) {
    const box = document.createElement("div");
    const auto = automaticTextHeight(e);
    box.setAttribute("aria-hidden", "true");
    box.inert = true;
    box.innerHTML = renderToStaticMarkup(
      <div
        className="element-text"
        style={{
          ...textStyle(e),
          width: e.width,
          height: auto ? "auto" : e.height,
          justifyContent: "flex-start",
        }}
      >
        <TextContent element={e} />
      </div>,
    );
    box.style.cssText =
      "position:fixed;visibility:hidden;pointer-events:none;top:0;left:0;contain:layout";
    document.body.appendChild(box);
    try {
      const node = box.firstElementChild as HTMLElement;
      if (auto && Math.abs(node.offsetHeight - e.height) >= 1)
        height = Math.min(100000, Math.max(8, node.offsetHeight));
      if (document.fonts.status === "loaded")
        textOverflow =
          node.scrollHeight > node.clientHeight + 1 ||
          node.scrollWidth > node.clientWidth + 1
            ? "warning"
            : "pass";
    } finally {
      box.remove();
    }
  }
  const b = artworkBounds({ ...e, height });
  return {
    shapeId: e.id,
    heightPt: pt(height),
    textOverflow,
    outOfBounds:
      b.x < -0.01 ||
      b.y < -0.01 ||
      b.x + b.width > deck.width + 0.01 ||
      b.y + b.height > deck.height + 0.01,
  };
}
