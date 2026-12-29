import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) =>
  page.locator(".classic-home").getByRole("button", { name, exact: true });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.desktop = {
      platform: "win32", onMenu: () => () => {},
      openFile: async () => null, exportPDF: async () => null, print: async () => false,
      saveFile: async payload => {
        (window as any).savedHome = Array.from(payload.data);
        return "home.pptx";
      },
    };
  });
  await page.goto("http://127.0.0.1:5190");
  await expect(page.locator(".classic-home")).toBeVisible();
});

test("Home fits the window and uses the classic group order", async ({ page }) => {
  await expect(page.locator(".classic-home > .ribbon-group > .group-label"))
    .toHaveText(["클립보드","슬라이드","글꼴","단락","그리기","편집"]);
  for (const width of [970, 1024, 1101, 1231, 1280, 1351, 1366, 1440, 1471, 1540, 1920]) {
    await page.setViewportSize({width, height:760});
    const overflow = await page.locator(".classic-home").evaluate(el => el.scrollWidth - el.clientWidth);
    expect(overflow, String(width)).toBeLessThanOrEqual(1);
  }
  await button(page, "새 슬라이드").click();
  await expect(page.locator(".thumbnail-row")).toHaveCount(2);
  await button(page, "슬라이드 관리").click();
  await button(page, "슬라이드 복제").click();
  await expect(page.locator(".thumbnail-row")).toHaveCount(3);
  await button(page, "슬라이드 관리").click();
  await button(page, "슬라이드 삭제").click();
  await expect(page.locator(".thumbnail-row")).toHaveCount(2);
});

test("Drawing gallery, styles, outline, effects and selection actions are connected", async ({page}) => {
  await page.setViewportSize({ width: 970, height: 720 });
  await button(page,"도형").click();
  await expect(page.locator(".shape-options button")).toHaveCount(22);
  await page.keyboard.press("Escape");
  await button(page,"사각형 삽입").click();
  await button(page,"빠른 스타일").click();
  await button(page,"스타일 #4472C4").click();
  await button(page,"도형 채우기").click();
  await button(page,"도형 채우기 #70AD47").click();
  await button(page,"도형 윤곽선").click();
  await button(page,"4px").click();
  await button(page,"도형 효과").click();
  await button(page,"오른쪽 아래 그림자").click();
  await button(page,"정렬").click();
  await button(page,"개체 맞춤").click();
  await expect(page.getByRole("menu", {name:"개체 맞춤"})).toBeVisible();
  await page.keyboard.press("Escape");
  await button(page,"선택").click();
  await button(page,"선택 창").click();
  await expect(page.locator(".inspector")).toBeVisible();
  await page.locator(".quick-save").click();
  await page.waitForFunction(() => !!(window as any).savedHome);
  const shape = await page.evaluate(async () => {
    const { importPptx } = await import("/src/io.ts");
    return (await importPptx(Uint8Array.from((window as any).savedHome))).deck.slides[0].elements.find(el => el.type==="shape");
  });
  expect(shape?.fill?.toUpperCase()).toBe("#70AD47");
  expect(shape?.strokeWidth).toBeCloseTo(4,1);
  expect(shape?.shadow).toBeDefined();
});

test("Selected text and paragraphs stay editable after Home commands", async ({page}) => {
  await page.locator(".slide-prompt").first().click();
  await page.keyboard.insertText("Hello World");
  // Native text selection follows the browser host even with the Windows ribbon.
  const wordModifier = process.platform === "darwin" ? "Alt" : "Control";
  await page.keyboard.press(`Shift+${wordModifier}+ArrowLeft`);
  await button(page,"굵게").click();
  await button(page,"문자 간격").click();
  await button(page,"넓게").click();
  await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toBe("World");
  await button(page,"들여쓰기 늘리기").click();
  await button(page,"줄 간격").click();
  await button(page,"1.5줄").click();
  await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toBe("World");
  await page.keyboard.press("Escape");
  await page.locator(".quick-save").click();
  await page.waitForFunction(() => !!(window as any).savedHome);
  const p = await page.evaluate(async () => {
    const {importPptx} = await import("/src/io.ts");
    const {deck} = await importPptx(Uint8Array.from((window as any).savedHome));
    return deck.slides[0].elements[0].paragraphs![0];
  });
  expect(p.marginLeft).toBeCloseTo(24,1);
  expect(p.lineHeight).toBeCloseTo(1.5,1);
  expect(p.runs.at(-1)).toMatchObject({bold:true, text:"World"});
  expect(p.runs.at(-1)?.letterSpacing).toBeCloseTo(2,1);
});
