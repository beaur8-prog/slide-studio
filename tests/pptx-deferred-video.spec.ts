import { expect, test } from "@playwright/test";
import fs from "node:fs/promises";

test("a large internal MP4 stays a poster until its slide plays and saves without the video", async ({ page }) => {
  test.setTimeout(90000);
  const limitRun = process.env.SLIDE_QA_FULL_MP4 === "1";
  const clip = (await fs.readFile("tests/fixtures/media/animated.mp4")).toString("base64");
  await page.goto("http://127.0.0.1:5190");
  const result = await page.evaluate(async ({ clip, limitRun }) => {
    const { blankDeck, element, newSlide } = await import("/src/model.ts");
    const { exportPptx, importPptx, serializeDeck } = await import("/src/io.ts");
    const { MAX_EMBEDDED_MP4 } = await import("/src/pptx-package.ts");
    const { EMPTY_POSTER, MAX_VIDEO_BYTES } = await import("/src/video.ts");
    const { default: Zip } = await import("/node_modules/.vite/deps/jszip.js");
    const deck = blankDeck();
    const second = newSlide("blank");
    second.elements = [element("video", {
      alt: "QA large movie", src: "data:video/mp4;base64," + clip,
      poster: EMPTY_POSTER, autoPlay: true, muted: true, loop: true,
    })];
    deck.slides.push(second);
    const zip = await Zip.loadAsync(await exportPptx(deck));
    const media = Object.keys(zip.files).find(name => name.endsWith(".mp4"))!;
    const small = await zip.file(media)!.async("uint8array");
    const large = new Uint8Array(limitRun ? MAX_EMBEDDED_MP4 : MAX_VIDEO_BYTES + 5 * 1024 * 1024);
    large.set(small);
    // A valid free-space atom keeps the playable movie intact.
    new DataView(large.buffer).setUint32(small.length, large.length - small.length);
    large.set([102, 114, 101, 101], small.length + 4);
    zip.file(media, large, { compression: "DEFLATE" });
    const first = "ppt/slides/slide1.xml";
    zip.file(first, (await zip.file(first)!.async("string"))
      .replace("</p:sld>", "<p:transition><p:push/></p:transition></p:sld>"));
    const input = await zip.generateAsync({ type: "uint8array" });
    const sample = new Zip().file("sample", "test").file("sample")!;
    const proto = Object.getPrototypeOf(sample);
    const internalStream = proto.internalStream;
    const state = window as unknown as { movieReads: number; revokedMovies: string[] };
    state.movieReads = 0;
    state.revokedMovies = [];
    proto.internalStream = function (...args: unknown[]) {
      if (this.name === media) state.movieReads++;
      return internalStream.apply(this, args);
    };
    const revoke = URL.revokeObjectURL;
    URL.revokeObjectURL = url => { state.revokedMovies.push(url); revoke.call(URL, url); };
    const imported = await importPptx(input);
    const json = serializeDeck(imported.deck);
    const losses: string[] = [];
    const saved = await Zip.loadAsync(await exportPptx(imported.deck, { onWarning: message => losses.push(message) }));
    const reopened = await importPptx(await saved.generateAsync({ type: "uint8array" }));
    const transfer = new DataTransfer();
    transfer.items.add(new File([input], "deferred-movie.pptx"));
    const picker = document.querySelector<HTMLInputElement>('input[accept*=".pptx"]')!;
    picker.files = transfer.files;
    picker.dispatchEvent(new Event("change", { bubbles: true }));
    return {
      reads: state.movieReads,
      defers: imported.deferredVideos?.size,
      warnsOnSave: losses.some(message => message.includes("MP4") && message.includes("정지 미리보기")),
      preservedOtherContent: !!imported.deck.pptxSources?.length,
      poster: imported.deck.slides[1].elements[0].type,
      savedPoster: reopened.deck.slides[1].elements[0]?.type,
      savedMP4: Object.keys(saved.files).some(name => name.endsWith(".mp4")),
      renderedDataStored: /blob:|data:video\//.test(json),
    };
  }, { clip, limitRun });
  expect(result).toEqual({
    reads: 0, defers: 1, warnsOnSave: true, preservedOtherContent: true, poster: "image",
    savedPoster: "image", savedMP4: false, renderedDataStored: false,
  });
  await page.locator(".slide-sidebar [data-slide-id]").last().click();
  await expect(page.locator(".editable-slide img.element-image")).toBeVisible();
  const downloads: string[] = [];
  page.on("download", file => downloads.push(file.suggestedFilename()));
  const cancelLossySave = async () => {
    const dialog = page.waitForEvent("dialog", { timeout: 15000 });
    const save = page.keyboard.press(process.platform === "darwin" ? "Meta+s" : "Control+s");
    const warning = await dialog;
    const message = warning.message();
    await warning.dismiss();
    await save;
    expect(message).toContain("정지 미리보기");
    await expect(page.locator(".busy-backdrop")).toHaveCount(0);
    expect(downloads).toEqual([]);
  };
  await cancelLossySave();
  await expect(page.locator("video")).toHaveCount(0);
  const reads = () => page.evaluate(() => (window as any).movieReads);
  expect(await reads()).toBe(0);
  await page.locator(".slide-sidebar [data-slide-id]").first().click();
  await page.getByRole("button", { name: "발표 모드", exact: true }).click();
  await expect(page.locator(".present-slide")).toBeVisible();
  expect(await reads()).toBe(0);
  await page.keyboard.press("ArrowRight");
  const video = page.locator(".present-slide video");
  await expect(video).toHaveAttribute("src", /^blob:/);
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => !v.paused && v.currentTime > 0)).toBe(true);
  const url = await video.getAttribute("src");
  expect(await reads()).toBe(1);
  await page.keyboard.press("ArrowLeft");
  await expect(video).toHaveCount(0);
  expect(await page.evaluate(url => (window as any).revokedMovies.includes(url), url)).toBe(true);
  await page.keyboard.press("ArrowRight");
  await expect(video).toHaveAttribute("src", /^blob:/);
  expect(await video.getAttribute("src")).not.toBe(url);
  expect(await reads()).toBe(2);
  const currentUrl = await video.getAttribute("src");
  await page.keyboard.press("Escape");
  await expect(video).toHaveCount(0);
  expect(await page.evaluate(url => (window as any).revokedMovies.includes(url), currentUrl)).toBe(true);
  await expect(page.locator(".save-indicator")).toHaveText("저장됨");
  await page.reload();
  await expect(page.locator(".thumbnail-row")).toHaveCount(2);
  await cancelLossySave();
});

test("only an internal media relationship can raise the MP4 part limit and the ZIP total stays at 200 MiB", async ({ page }) => {
  await page.goto("http://127.0.0.1:5190");
  const results = await page.evaluate(async () => {
    const { openPptxPackage, MAX_EMBEDDED_MP4, MAX_EXPANDED, MAX_PART } = await import("/src/pptx-package.ts");
    const { default: Zip } = await import("/node_modules/.vite/deps/jszip.js");
    async function accepted(size: number, file: string, relation = "", padding?: number, owner = true) {
      const zip = new Zip();
      const part = "ppt/media/" + file;
      if (owner) zip.file("ppt/slides/slide1.xml", "<slide/>");
      const relPath = "ppt/slides/_rels/slide1.xml.rels";
      const xml = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + relation + "</Relationships>";
      if (relation) zip.file(relPath, xml);
      zip.file(part, "sample");
      if (padding !== undefined) zip.file("padding.bin", "padding");
      const bytes = await zip.generateAsync({ type: "uint8array" });
      // Model exact directory thresholds cheaply. The integration case above
      // uses a real playable 25 MiB MP4 and actually inflates the media entry.
      const view = new DataView(bytes.buffer);
      const end = bytes.length - 22;
      let at = view.getUint32(end + 16, true);
      const decoder = new TextDecoder();
      for (let i = 0; i < view.getUint16(end + 10, true); i++) {
        const n = view.getUint16(at + 28, true);
        const name = decoder.decode(bytes.subarray(at + 46, at + 46 + n));
        if (name === part || name === "padding.bin") view.setUint32(at + 24, name === part ? size : padding!, true);
        at += 46 + n + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
      }
      try {
        const pkg = await openPptxPackage(bytes);
        return size <= MAX_PART || pkg.deferredVideos.has(part);
      } catch { return false; }
    }
    const rel = '<Relationship Id="rId1" Type="http://schemas.microsoft.com/office/2007/relationships/media" Target="../media/movie.mp4"/>';
    const padding = MAX_EXPANDED - MAX_EMBEDDED_MP4 - "<slide/>".length -
      ('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + rel + "</Relationships>").length;
    return [
      await accepted(MAX_EMBEDDED_MP4, "movie.mp4", rel, padding),
      await accepted(MAX_EMBEDDED_MP4, "movie.mp4", rel, padding + 1),
      await accepted(MAX_EMBEDDED_MP4 + 1, "movie.mp4", rel),
      await accepted(MAX_PART + 1, "movie.mp4"),
      await accepted(MAX_PART + 1, "movie.mp4", rel.replace(' Target=', ' TargetMode="External" Target=')),
      await accepted(MAX_PART + 1, "movie.mp4", rel.replace("/media\"", "/image\"")),
      await accepted(MAX_PART + 1, "movie.mp4", rel, undefined, false),
      await accepted(MAX_PART + 1, "movie.webm", rel.replace("movie.mp4", "movie.webm")),
      await accepted(MAX_PART, "ordinary.bin"),
    ];
  });
  expect(results).toEqual([true, false, false, false, false, false, false, false, true]);
});
