import { renderToStaticMarkup } from "react-dom/server";
import { SlideVisual } from "../SlideCanvas";
import type { Deck, Slide } from "../types";

// Rasterize only the slide's static visual tree. Never capture a desktop,
// an editor overlay, speaker notes or thumbnails from another window.
export async function renderSlide(deck: Deck, slide: Slide, width: number) {
  const height = Math.round((width * deck.height) / deck.width);
  if (height < 1 || height > 2400) throw Error("size");
  const root = document.createElement("div");
  root.className = "office-shell";
  root.style.cssText =
    "position:relative;overflow:hidden;width:100%;height:100%";
  root.innerHTML = renderToStaticMarkup(
    <SlideVisual slide={slide} width={deck.width} height={deck.height} />,
  );
  root
    .querySelectorAll("link,script,video,audio,iframe,object")
    .forEach((n) => n.remove());
  const style = document.createElement("style");
  style.textContent = Array.from(document.styleSheets, (s) =>
    Array.from(s.cssRules, (r) => r.cssText).join("\n"),
  ).join("\n");
  root.prepend(style);
  const content = new XMLSerializer().serializeToString(root);
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    width +
    '" height="' +
    height +
    '" viewBox="0 0 ' +
    deck.width +
    " " +
    deck.height +
    '"><foreignObject width="100%" height="100%">' +
    content +
    "</foreignObject></svg>";
  const img = new Image();
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0);
  const data = canvas.toDataURL("image/jpeg", 0.9).split(",")[1];
  if (!data || data.length > 1600000) throw Error("size");
  return { width, height, data, mimeType: "image/jpeg" };
}
