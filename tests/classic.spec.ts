import { expect, test } from "@playwright/test";
import JSZip from "jszip";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.desktop = {
      platform: "win32", onMenu: () => () => {},
      openFile: async () => null, exportPDF: async () => null, print: async () => false,
      saveFile: async payload => {
        (window as any).saved = { ...payload, data: Array.from(payload.data) };
        return "demo.pptx";
      },
    };
  });
  await page.goto("http://127.0.0.1:5190");
  await expect(page.locator(".slide-prompt")).toHaveCount(2);
});

test("Windows title prompts are editor-only and survive an editable PPTX round trip", async ({ page }) => {
  await expect(page.locator(".topbar .button")).toHaveCount(0);
  await expect(page.locator(".tabs .command-trigger")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-chrome", "light");
  await page.getByLabel("프레젠테이션 이름").fill("발표.pptx");
  await page.locator(".slide-prompt").first().click();
  const editor = page.locator(".editing-text");
  await expect(editor).toBeFocused();
  await page.keyboard.insertText("새로운 시작");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+s");
  await page.waitForFunction(() => !!(window as any).saved);
  const saved = await page.evaluate(() => (window as any).saved);
  expect(saved.name).toBe("발표.pptx");
  expect(saved.extensions).toEqual(["pptx"]);
  const zip = await JSZip.loadAsync(Uint8Array.from(saved.data));
  const xml = await zip.file("ppt/slides/slide1.xml")!.async("string");
  expect(xml).toContain("새로운 시작");
  expect(xml).not.toContain("입력하십시오");
  const fields = await page.evaluate(async () => {
    const { importPptx } = await import("/src/io.ts");
    const { deck } = await importPptx(Uint8Array.from((window as any).saved.data));
    return deck.slides[0].elements.map(el => [el.prompt, el.text]);
  });
  expect(fields).toEqual([["title", "새로운 시작"], ["subtitle", ""]]);
});

test("PowerPoint access keys, layout gallery, contextual tab and File return", async ({ page }) => {
  await page.setViewportSize({width:970,height:720});
  for (const key of ["n","g","k","s","r","w","h"]) {
    await page.keyboard.press("Alt+" + key);
    await expect(page.locator(".tabs .selected-tab")).toHaveAttribute("aria-keyshortcuts", "Alt+" + key.toUpperCase());
    expect(await page.locator(".ribbon").evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  }
  await page.getByRole("button", {name:"레이아웃",exact:true}).click();
  await page.getByRole("button", {name:"두 개의 내용",exact:true}).click();
  await expect(page.locator(".thumbnail-row")).toHaveCount(1);
  await expect(page.locator(".slide-prompt")).toHaveCount(3);
  await page.locator(".slide-prompt").first().click();
  await page.locator(".context-tab").click();
  await expect(page.getByRole("button",{name:"크기 및 위치"})).toBeVisible();
  await page.keyboard.press("Alt+f");
  await expect(page.locator(".backstage")).toContainText("PowerPoint 프레젠테이션 (*.pptx)");
  await page.keyboard.press("Escape");
  await expect(page.locator(".backstage")).toHaveCount(0);
  await page.keyboard.press("Alt+q");
  await expect(page.getByRole("combobox",{name:"명령 검색어"})).toBeFocused();
});
