import { test, expect, type Page } from "@playwright/test";

const tablet = { width: 1280, height: 800 };
const phone = { width: 390, height: 844 };
test.use({
  userAgent: "Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 Chrome/133.0.0.0 Mobile Safari/537.36",
  hasTouch: true, isMobile: true,
});

async function edit(page: Page, screen: typeof tablet) {
  // A split window changes the viewport, not the physical device class.
  await page.addInitScript(({ width, height }) => {
    Object.defineProperties(window.screen, { width: { get: () => width }, height: { get: () => height } });
  }, screen);
  await page.setViewportSize(screen);
  await page.goto("http://127.0.0.1:5190");
  await page.getByRole("button", { name: "새 프레젠테이션", exact: true }).click();
  await expect(page.locator(".editable-slide")).toBeVisible();
}

async function fits(page: Page, selector: string) {
  await expect.poll(() => page.locator(selector).evaluateAll(nodes =>
    nodes.map(node => node.scrollWidth - node.clientWidth)
  )).toEqual(selector.split(",").map(() => 0));
  await expect.poll(() => page.evaluate(() => {
    const area = document.querySelector(".canvas-area")!.getBoundingClientRect();
    const slide = document.querySelector(".editable-slide")!.getBoundingClientRect();
    return slide.height > 0 && slide.left >= area.left - 1 && slide.top >= area.top - 1 &&
      slide.right <= area.right + 1 && slide.bottom <= area.bottom + 1;
  })).toBe(true);
}

test("tablet split windows fit the menus and page through all tool groups", async ({ page }) => {
  await edit(page, tablet);
  for (const width of [600, 420, 320]) {
    await page.setViewportSize({ width, height: 720 });
    await fits(page, ".topbar,.tabs");
    const next = page.getByRole("button", { name: "다음 도구 그룹" });
    await expect(next).toBeEnabled();
    for (let i = 0; i < 15 && await next.isEnabled(); i++) await next.click({ timeout: 1500 });
    await expect(next).toBeDisabled();
    const previous = page.getByRole("button", { name: "이전 도구 그룹" });
    await expect(previous).toBeEnabled();
    for (let i = 0; i < 15 && await previous.isEnabled(); i++) await previous.click({ timeout: 1500 });
    await expect(previous).toBeDisabled();
    await page.locator(".tabs").getByRole("button", { name: "삽입", exact: true }).click();
    await page.getByRole("button", { name: "도형", exact: true }).click();
    await page.locator(".shape-options button").last().scrollIntoViewIfNeeded();
    await expect(page.locator(".shape-options button").last()).toBeInViewport();
    await page.keyboard.press("Escape");
    await page.locator(".tabs").getByRole("button", { name: "홈", exact: true }).click();
  }
});

test("short tablet windows restore tools and preserve slide geometry", async ({ page }) => {
  await edit(page, tablet);
  const slide = page.locator(".editable-slide");
  const size = await slide.evaluate(e => [e.clientWidth, e.clientHeight]);
  await page.setViewportSize({ width: 600, height: 340 });
  await expect(page.locator(".ribbon")).toBeHidden();
  await expect.poll(() => page.locator(".canvas-area").evaluate(e => e.clientHeight)).toBeGreaterThanOrEqual(220);
  await fits(page, ".topbar,.tabs");
  await page.getByRole("button", { name: "리본 메뉴 펼치기" }).click();
  await expect(page.locator(".ribbon")).toBeVisible();
  await page.setViewportSize(tablet);
  await expect(page.locator(".notes-pane")).toBeVisible();
  expect(await slide.evaluate(e => [e.clientWidth, e.clientHeight])).toEqual(size);
});

test("phone menus fit and can reopen after rotation and keyboard resize", async ({ page }) => {
  await edit(page, phone);
  for (const width of [390, 360, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await fits(page, ".android-topbar,.android-ribbon-tabs,.android-edit-actions");
  }
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator(".android-ribbon-content")).toBeHidden();
  await expect.poll(() => page.locator(".canvas-area").evaluate(e => e.clientHeight)).toBeGreaterThanOrEqual(257);
  await page.getByRole("tab", { name: "삽입", exact: true }).click();
  await expect(page.locator(".android-insert-actions")).toBeVisible();
  await page.setViewportSize(phone);
  await page.getByRole("tab", { name: "홈", exact: true }).click();
  await page.evaluate(() => {
    Object.defineProperty(window.visualViewport!, "height", { configurable: true, value: 360 });
    window.visualViewport!.dispatchEvent(new Event("resize"));
  });
  await expect(page.locator(".android-ribbon-content")).toBeHidden();
  await expect(page.locator(".android-editor")).toHaveCSS("height", "360px");
  await page.getByRole("button", { name: "리본 메뉴 펼치기" }).click();
  await expect(page.locator(".android-edit-actions")).toBeVisible();
  await page.evaluate(() => {
    Reflect.deleteProperty(window.visualViewport!, "height");
    window.visualViewport!.dispatchEvent(new Event("resize"));
  });
  await expect(page.locator(".android-editor")).toHaveCSS("height", "844px");
});
