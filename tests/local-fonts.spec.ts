import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const bytes = fs.readFileSync(
  path.resolve("public/fonts/NanumBarunGothic.ttf"),
);
// Test-only fixture: use a bundled OFL font with a Calibri family name to prove
// that an added face really replaces Carlito; this is NOT a Calibri reference.
function namedFixture(family: string, weight = 400, italic = false) {
  let data = Buffer.from(bytes);
  for (let i = 0; i < data.readUInt16BE(4); i++) {
    const at = 12 + i * 16,
      tag = data.toString("ascii", at, at + 4),
      start = data.readUInt32BE(at + 8);
    if (tag === "OS/2") {
      data.writeUInt16BE(weight, start + 4);
      data.writeUInt16BE(italic ? 1 : 0x40, start + 62);
    }
    if (tag !== "name") continue;
    // Family, full name and PostScript name share storage in Nanum.
    // Append a separate family string so the glyph identity stays intact.
    const text = Buffer.from(family, "utf16le").swap16();
    const size = data.readUInt32BE(at + 12);
    const table = Buffer.concat([data.subarray(start, start + size), text]);
    const offset = (data.length + 3) & ~3;
    data.writeUInt32BE(offset, at + 8);
    data.writeUInt32BE(table.length, at + 12);
    for (let j = 0; j < table.readUInt16BE(2); j++) {
      const record = 6 + j * 12;
      if (
        table.readUInt16BE(record) !== 3 ||
        table.readUInt16BE(record + 4) !== 0x409 ||
        ![1, 16].includes(table.readUInt16BE(record + 6))
      )
        continue;
      table.writeUInt16BE(size - table.readUInt16BE(4), record + 10);
      table.writeUInt16BE(text.length, record + 8);
    }
    data = Buffer.concat([data, Buffer.alloc(offset - data.length), table]);
  }
  return data;
}

test("font metadata keeps Light/italic separate and rejects malformed or oversized fonts", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:5190");
  const result = await page.evaluate(
    async ({ normal: normal64, light: light64 }) => {
      const normal = Uint8Array.from(atob(normal64), (c) => c.charCodeAt(0));
      const light = Uint8Array.from(atob(light64), (c) => c.charCodeAt(0));
      const { fontMetadata, addLocalFont, listLocalFonts } = await import(
        "/src/local-fonts.ts"
      );
      const errors = [];
      for (const data of [
        new Uint8Array(12),
        new Uint8Array(16 * 1024 * 1024 + 1),
        new Uint8Array(normal.slice(0, 100)),
      ]) {
        try {
          await addLocalFont(data);
          errors.push(false);
        } catch {
          errors.push(true);
        }
      }
      return {
        normal: fontMetadata(new Uint8Array(normal)),
        light: fontMetadata(new Uint8Array(light)),
        errors,
        fonts: listLocalFonts(),
      };
    },
    {
      normal: namedFixture("Calibri").toString("base64"),
      light: namedFixture("Calibri Light", 300, true).toString("base64"),
    },
  );
  expect(result.normal).toMatchObject({
    family: "Calibri",
    weight: 400,
    style: "normal",
  });
  expect(result.light).toMatchObject({
    family: "Calibri Light",
    weight: 300,
    style: "italic",
  });
  expect(result.normal.aliases).toEqual(
    expect.arrayContaining(["Calibri", "나눔바른고딕"]),
  );
  expect(result.errors).toEqual([true, true, true]);
  expect(result.fonts).toEqual([]);
});

test("added original face replaces Carlito, persists after restart, and removal restores fallback", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:5190");
  const fixture = namedFixture("Calibri");
  const render = async () =>
    page.evaluate(async () => {
      const { fontStack } = await import("/src/text-layout.ts");
      document.querySelector("#original-font-proof")?.remove();
      const host = document.createElement("div");
      host.id = "original-font-proof";
      // Model a machine without system Calibri. Keep the application's
      // registered local face and its real fallback chain in priority order.
      const stack = fontStack("Calibri");
      if (!stack.startsWith('"Calibri", ')) throw Error("System face must have priority");
      const fallback = stack.slice('"Calibri", '.length);
      host.style.cssText = `font-family:${fallback};font-size:32px;font-kerning:none;line-height:1.2;width:350px;position:fixed;right:0;bottom:0;pointer-events:none;z-index:99999;background:white;color:black`;
      host.textContent = "until min resolution reached";
      document.body.append(host);
      await document.fonts.load(`32px ${fallback}`, host.textContent);
      await document.fonts.ready;
      const range = document.createRange();
      range.selectNodeContents(host);
      return {
        lines: range.getClientRects().length,
        width: range.getBoundingClientRect().width,
      };
    });
  const selectedFaces = async () => {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("DOM.enable");
    await cdp.send("CSS.enable");
    const { root } = await cdp.send("DOM.getDocument");
    const { nodeId } = await cdp.send("DOM.querySelector", {
      nodeId: root.nodeId,
      selector: "#original-font-proof",
    });
    const { fonts } = await cdp.send("CSS.getPlatformFontsForNode", { nodeId });
    await cdp.detach();
    return fonts.map((f: { postScriptName: string }) => f.postScriptName);
  };
  const before = await render();
  expect((await selectedFaces()).join()).toMatch(/Carlito/);
  await page.getByRole("button", { name: "파일", exact: true }).click();
  await page
    .getByRole("button", { name: "원본 글꼴 추가", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "원본 글꼴 추가" });
  await dialog.getByLabel("원본 글꼴 파일").setInputFiles({
    name: "calibri-fixture.ttf",
    mimeType: "font/ttf",
    buffer: fixture,
  });
  await expect(dialog.getByRole("status")).toContainText(
    "Calibri (400, normal) 적용됨",
  );
  await dialog.getByRole("button", { name: "글꼴 관리 닫기" }).click();
  expect(
    await page.evaluate(() =>
      Array.from(document.fonts).some(
        (face) =>
          face.family === "Slide Studio Local 나눔바른고딕" &&
          face.status === "loaded",
      ),
    ),
  ).toBe(true);
  const after = await render();
  expect((await selectedFaces()).join()).toMatch(/NanumBarunGothic/);
  expect(after.width).not.toBe(before.width);
  await page.reload();
  await expect(page.locator(".save-indicator")).toHaveText("저장됨");
  expect(await render()).toEqual(after);
  expect((await selectedFaces()).join()).toMatch(/NanumBarunGothic/);
  await page.getByRole("button", { name: "파일", exact: true }).click();
  await page
    .getByRole("button", { name: "원본 글꼴 추가", exact: true })
    .click();
  await dialog.getByRole("button", { name: "Calibri 400 normal 제거" }).click();
  await expect(dialog.getByRole("status")).toContainText("제거했습니다");
  await dialog.getByRole("button", { name: "글꼴 관리 닫기" }).click();
  expect(await render()).toEqual(before);
  expect((await selectedFaces()).join()).toMatch(/Carlito/);
  await page.reload();
  await expect(page.locator(".save-indicator")).toHaveText("저장됨");
  expect(
    await page.evaluate(async () =>
      (await import("/src/local-fonts.ts")).listLocalFonts(),
    ),
  ).toEqual([]);
});

test("fallback metrics cover extended Latin, Greek and Cyrillic consistently", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:5190");
  const result = await page.evaluate(async () => {
    const { fontStack } = await import("/src/text-layout.ts");
    const samples = [
      "until min resolution reached",
      "Łódź Červená",
      "Ελληνικά",
      "Презентация",
      "Tiếng Việt",
    ];
    const out = [];
    for (const text of samples) {
      const widths = [];
      for (const font of ["Calibri", "Calibri Light"]) {
        const el = document.createElement("span");
        el.textContent = text;
        // Only the bundled Carlito aliases have the calibrated 98.8% ratio.
        const alias = `"Slide Studio ${font}"`;
        if (!fontStack(font).includes(alias)) throw Error("Missing Carlito fallback");
        await document.fonts.load(`40px ${alias}`, text);
        el.style.cssText = `font-family:${alias};font-size:40px;font-weight:400;white-space:pre;display:inline-block;`;
        document.body.append(el);
        await document.fonts.ready;
        widths.push(el.getBoundingClientRect().width);
        el.remove();
      }
      out.push(widths[1] / widths[0]);
    }
    return out;
  });
  for (const ratio of result) expect(ratio).toBeCloseTo(0.988, 3);
});

test("TTC collection registers every face locally with valid standalone checksums and survives restart", async ({
  page,
}) => {
  const normal = namedFixture("Col Regular", 400),
    light = namedFixture("Col Light", 300),
    offsets = [20, 20 + ((normal.length + 3) & ~3)],
    collection = Buffer.alloc(offsets[1] + light.length);
  collection.write("ttcf", 0, "ascii");
  collection.writeUInt32BE(0x10000, 4);
  collection.writeUInt32BE(2, 8);
  for (const [i, font] of [normal, light].entries()) {
    collection.writeUInt32BE(offsets[i], 12 + i * 4);
    font.copy(collection, offsets[i]);
    for (let t = 0; t < font.readUInt16BE(4); t++) {
      const at = offsets[i] + 12 + t * 16;
      collection.writeUInt32BE(
        collection.readUInt32BE(at + 8) + offsets[i],
        at + 8,
      );
    }
  }
  await page.goto("http://127.0.0.1:5190");
  const r = await page.evaluate(async (encoded) => {
    const { collectionFaces } = await import("/src/font-collection.ts"),
      { addLocalFonts, listLocalFonts, MAX_LOCAL_FONT_BYTES } = await import(
        "/src/local-fonts.ts"
      );
    const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)),
      faces = collectionFaces(bytes, MAX_LOCAL_FONT_BYTES);
    const sums = faces.map((face) => {
      const v = new DataView(face.buffer);
      let sum = 0;
      for (let i = 0; i < face.length; i += 4)
        sum = (sum + v.getUint32(i)) >>> 0;
      return sum;
    });
    await addLocalFonts(bytes);
    return { fonts: listLocalFonts(), sums };
  }, collection.toString("base64"));
  expect(r.sums).toEqual([0xb1b0afba, 0xb1b0afba]);
  expect(r.fonts.map((f) => [f.family, f.weight])).toEqual([
    ["Col Regular", 400],
    ["Col Light", 300],
  ]);
  await page.reload();
  await expect(page.locator(".save-indicator")).toHaveText("저장됨");
  expect(
    await page.evaluate(async () =>
      (await import("/src/local-fonts.ts")).listLocalFonts(),
    ),
  ).toHaveLength(2);
});
