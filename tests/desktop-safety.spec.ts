import { test, expect, type Page } from "@playwright/test";
import PptxGenJS from "pptxgenjs";
import JSZip from "jszip";

const base = process.env.SLIDE_STUDIO_TEST_ORIGIN || "http://127.0.0.1:5190";

async function open(page: Page) {
  await page.addInitScript(() => {
    const probe = (window as any).__probe = {
      writes: [] as Uint8Array[],
      action: (_key: string) => {},
    };
    window.desktop = {
      platform: "win32",
      getUpdateState: async () => ({
        platform: "win32", phase: "idle", revision: 1, currentVersion: "1.0.0", automatic: false,
        version: null, percent: 0, receivedBytes: 0, totalBytes: 0, manualOnly: true, downloaded: false,
        filename: null, checkedAt: null, error: null, lastInstall: null,
      }),
      onMenu: callback => { probe.action = callback; return () => {}; },
      saveFile: async ({ data }) => { probe.writes.push(data); return "saved.pptx"; },
      openFile: async () => null, exportPDF: async () => null, print: async () => false,
    };
  });
  await page.goto(base);
  await expect(page.locator(".save-indicator")).toHaveText("저장됨");
}

const home = (page: Page, name: string) =>
  page.locator(".classic-home").getByRole("button", { name, exact: true });

test("layout changes retain locked, linked and rich text even with reordered layers and a spare text box", async ({ page }) => {
  await open(page);
  const before = await page.evaluate(async () => {
    const { blankDeck, element } = await import("/src/model.ts");
    const { saveAutosave } = await import("/src/storage.ts");
    const deck = blankDeck("office"), slide = deck.slides[0];
    const [title, subtitle] = slide.elements;
    Object.assign(title, {
      name: "원본 제목", locked: true, x: 121, text: "잠긴 제목", bold: true,
      color: "#335577", hyperlink: { url: "https://example.com/title" },
    });
    Object.assign(subtitle, {
      name: "링크 유지", text: "원본 링크", fontSize: 33, italic: true,
      paragraphs: [{ runs: [{ text: "원본 " }, { text: "링크", underline: true }] }],
      hyperlink: { url: "https://example.com/keep" },
    });
    slide.notes = "메모\n\n다음 줄";
    slide.elements = [
      element("text", { name: "별도 내용", text: "이동 금지", x: 17, y: 20 }),
      subtitle, element("shape", { fill: "#335577" }), title,
    ];
    await saveAutosave(deck);
    return slide;
  });
  await page.reload();
  const slide = page.locator(".editable-slide");
  await expect(slide).toContainText("잠긴 제목");
  const layout = async (name: string) => {
    await home(page, "레이아웃").click();
    await page.locator(".layout-popover").getByRole("button", { name, exact: true }).click();
    await expect(page.locator(".save-indicator")).toHaveText("저장됨");
  };
  const current = () => page.evaluate(async () =>
    (await (await import("/src/storage.ts")).loadAutosave())!.slides[0]);
  await layout("두 개의 내용");
  const after = await current();
  expect(after.notes).toEqual(before.notes);
  expect(after.elements).toHaveLength(5);
  expect(after.elements[0]).toMatchObject({ prompt: "body", text: "" });
  for (const i of [0, 2, 3]) expect(after.elements[i + 1]).toEqual(before.elements[i]);
  expect(after.elements[2]).toEqual({
    ...before.elements[1], prompt: "body", x: 64, y: 166, width: 564, height: 495,
  });
  await page.keyboard.press("Control+z");
  await expect(page.locator(".save-indicator")).toHaveText("저장됨");
  expect(await current()).toEqual(before);
  await page.keyboard.press("Control+y");
  await expect(page.locator(".save-indicator")).toHaveText("저장됨");
  expect(await current()).toEqual(after);
  await layout("두 개의 내용");
  expect(await current()).toEqual(after);
  await layout("빈 슬라이드");
  expect((await current()).elements).toEqual(after.elements.slice(1));
  await page.keyboard.press("Control+s");
  await expect.poll(() => page.evaluate(() => (window as any).__probe.writes.length)).toBe(1);
  const reopened = await page.evaluate(async () => {
    const { importPptx } = await import("/src/io.ts");
    return (await importPptx((window as any).__probe.writes[0])).deck.slides[0];
  });
  expect(reopened.notes).toBe(before.notes);
  for (const i of [1, 3]) {
    const old = before.elements[i];
    const saved = reopened.elements.find(e => e.text === old.text);
    expect(saved?.hyperlink).toEqual(old.hyperlink);
    expect(!!saved?.locked).toBe(!!old.locked);
  }
});

test("layouts leave standalone text in place and never insert example text into an existing slide", async ({ page }) => {
  await open(page);
  for (const theme of ["office", "studio"]) {
    const { original, after, blank } = await page.evaluate(async theme => {
      const { element, newSlide } = await import("/src/model.ts");
      const { reflowSlideLayout } = await import("/src/home-ribbon.ts");
      const slide = newSlide("blank", theme);
      slide.elements = [
        element("text", { text: "직접 배치한 본문", x: 190, y: 410, rotation: 25 }),
        element("text", { text: "왼쪽 설명", x: 170, y: 180, fontFamily: "Tahoma" }),
      ];
      const original = structuredClone(slide.elements);
      const after = reflowSlideLayout(slide, "two-column", theme, 1280, 720);
      const blank = reflowSlideLayout({ ...slide, elements: after }, "blank", theme, 1280, 720);
      return { original, after, blank };
    }, theme);
    expect(after.slice(3)).toEqual(original);
    expect(after.slice(0, 3).map(e => [e.prompt, e.text])).toEqual([["title", ""], ["body", ""], ["body", ""]]);
    expect(blank).toEqual(original);
  }
});

test("open menus isolate keyboard, native history and clipboard commands from the slide", async ({ page }) => {
  await open(page);
  await home(page, "사각형 삽입").click();
  const shape = page.locator('.editable-slide [data-type="shape"].selected');
  await expect(shape).toHaveCount(1);
  const original = await shape.boundingBox();
  for (const label of ["도형 윤곽선", "레이아웃", "도형", "파일"]) {
    if (label === "파일") await page.keyboard.press("Alt+f");
    else await home(page, label).click();
    const flyout = page.locator(".ribbon .popover, .backstage[open]");
    await expect(flyout).toBeVisible();
    for (const key of ["Delete", "Control+m", "ArrowRight", "Control+x", "Control+d"])
      await page.keyboard.press(key);
    await page.evaluate(() => {
      (window as any).__probe.action("undo");
      const data = new DataTransfer();
      data.setData("text/plain", "들어오면 안 되는 글자");
      for (const type of ["paste", "cut"])
        document.activeElement!.dispatchEvent(new ClipboardEvent(type, { bubbles: true, cancelable: true, clipboardData: data }));
    });
    await expect(flyout).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(flyout).toHaveCount(0);
    await expect(page.locator(".thumbnail-row")).toHaveCount(1);
    await expect(page.locator(".editable-slide [data-element-id]")).toHaveCount(3);
    await expect(shape).toHaveCount(1);
    expect(await shape.boundingBox()).toEqual(original);
  }
  await page.keyboard.press("Delete");
  await expect(page.locator('.editable-slide [data-type="shape"]')).toHaveCount(0);
});

test("undo and redo of a slide insertion keep later speaker notes on the right slide", async ({ page }) => {
  await open(page);
  const rows = page.locator(".thumbnail-button");
  const current = page.locator('.thumbnail-button[aria-current="true"]');
  for (let i = 0; i < 2; i++) await page.keyboard.press("Control+m");
  await expect(rows).toHaveCount(3);
  const ids = await rows.evaluateAll(buttons => buttons.map(b => b.getAttribute("data-slide-id")));
  await page.keyboard.press("Control+z");
  await expect(rows).toHaveCount(2);
  await expect(current).toHaveAttribute("data-slide-id", ids[1]!);
  await page.keyboard.press("Control+y");
  await expect(rows).toHaveCount(3);
  await expect(current).toHaveAttribute("data-slide-id", ids[2]!);
  await page.getByRole("textbox", { name: "발표자 노트", exact: true }).fill("세 번째 노트");
  await expect(page.locator(".save-indicator")).toHaveText("저장됨");
  expect(await page.evaluate(async () =>
    (await (await import("/src/storage.ts")).loadAutosave())!.slides.map(s => s.notes),
  )).toEqual(["", "", "세 번째 노트"]);
});

test("a numeric draft protects a clean document and native Save commits the last digit", async ({ page }) => {
  await open(page);
  await home(page, "사각형 삽입").click();
  const save = async (count: number) => {
    await page.evaluate(() => (window as any).__probe.action("save"));
    await expect.poll(() => page.evaluate(() => (window as any).__probe.writes.length)).toBe(count);
    await expect(page.locator(".save-indicator")).not.toHaveClass(/file-dirty/);
  };
  await save(1);
  await page.getByRole("button", { name: "서식", exact: true }).click();
  const width = page.locator(".inspector").getByRole("spinbutton", { name: "너비", exact: true });
  const canClose = () => page.evaluate(() => window.dispatchEvent(new Event("beforeunload", { cancelable: true })));
  expect(await canClose()).toBe(true);
  await width.fill("452");
  expect(await canClose()).toBe(false);
  await width.press("Escape");
  expect(await canClose()).toBe(true);
  await width.fill("453");
  await save(2);
  expect(await canClose()).toBe(true);
  const savedWidth = await page.evaluate(async () => {
    const { importPptx } = await import("/src/io.ts");
    const { deck } = await importPptx((window as any).__probe.writes[1]);
    return deck.slides[0].elements.find(e => e.type === "shape")?.width;
  });
  expect(savedWidth).toBeCloseTo(453, 1);
});

test("IME candidate dismissal keeps focus and the final Korean syllable is saved exactly once", async ({ page }) => {
  await open(page);
  await page.locator(".slide-prompt").first().click();
  const editor = page.locator(".editing-text");
  await expect(editor).toBeFocused();
  const ime = await page.context().newCDPSession(page);
  for (const syllables of [["ㅎ", "하", "한"], ["ㄱ", "그", "글"]]) {
    for (const text of syllables) {
      await ime.send("Input.imeSetComposition", { text, selectionStart: text.length, selectionEnd: text.length });
    }
    // Escape can dismiss an IME candidate without ending composition.
    await editor.dispatchEvent("keydown", { key: "Escape", isComposing: true });
    await expect(editor).toBeFocused();
    await ime.send("Input.insertText", { text: syllables[2] });
  }
  await expect(editor).toHaveText("한글");
  await page.evaluate(() => (window as any).__probe.action("save"));
  await expect.poll(() => page.evaluate(() => (window as any).__probe.writes.length)).toBe(1);
  await page.keyboard.insertText(" 입력");
  await expect(editor).toHaveText("한글 입력");
  await expect(page.locator(".save-indicator")).toHaveText("저장됨");
  await expect(page.locator(".save-indicator")).toHaveClass(/file-dirty/);
  const texts = await page.evaluate(async () => {
    const { importPptx } = await import("/src/io.ts");
    const { loadAutosave } = await import("/src/storage.ts");
    const { deck } = await importPptx((window as any).__probe.writes[0]);
    return [deck, await loadAutosave()].map(d => d!.slides[0].elements.find(e => e.prompt === "title")?.text);
  });
  expect(texts).toEqual(["한글", "한글 입력"]);
});

test("format menus protect the live text selection against typing, deletion and paste", async ({ page }) => {
  await open(page);
  await page.locator(".slide-prompt").first().click({ position: { x: 28, y: 20 } });
  const original = "보존할 문장 123";
  await page.keyboard.insertText(original);
  await page.keyboard.press(process.platform === "darwin" ? "Meta+a" : "Control+a");
  for (const label of ["문자 간격", "줄 간격", "대문자 표시"]) {
    await home(page, label).click();
    await expect(page.locator(".office-options")).toBeVisible();
    for (const key of ["Delete", "Backspace", "Enter", "z", "Control+z"])
      await page.keyboard.press(key);
    await page.evaluate(() => {
      const data = new DataTransfer();
      data.setData("text/plain", "붙여넣기");
      document.activeElement!.dispatchEvent(new ClipboardEvent("paste",
        { bubbles: true, cancelable: true, clipboardData: data }));
    });
    await page.keyboard.press("Escape");
    await expect(page.locator(".editing-text")).toHaveText(original);
    expect(await page.evaluate(() => getSelection()?.toString())).toBe(original);
  }
  await page.keyboard.insertText("메뉴를 닫고 직접 편집");
  await expect(page.locator(".editing-text")).toHaveText("메뉴를 닫고 직접 편집");
});

test("the Insert gallery toggles and accepts keyboard focus even with a shape selected", async ({ page }) => {
  await open(page);
  await home(page, "사각형 삽입").click();
  await page.locator(".tabs").getByRole("button", { name: "삽입", exact: true }).click();
  const toggle = page.locator(".ribbon").getByRole("button", { name: "도형", exact: true });
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await toggle.click();
  await expect(page.locator(".shape-popover")).toHaveCount(0);
  await toggle.press("Enter");
  await expect(page.locator(".shape-popover")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await expect(page.locator(".editing-text")).toHaveCount(0);
});

test("the narrow Windows ribbon pages in both directions and an open palette survives a resize", async ({ page }) => {
  await open(page);
  await home(page, "사각형 삽입").click();
  await home(page, "도형 채우기").click();
  await page.setViewportSize({ width: 760, height: 480 });
  const swatch = page.locator(".office-options button").first();
  await expect(swatch).toBeInViewport({ ratio: 1 });
  await swatch.click();
  await expect(page.locator(".office-options")).toHaveCount(0);
  const next = page.getByRole("button", { name: "다음 도구 그룹" });
  const prev = page.getByRole("button", { name: "이전 도구 그룹" });
  await expect(next).toBeEnabled();
  for (let i = 0; i < 5 && await next.isEnabled(); i++) await next.click();
  await expect(next).toBeDisabled();
  await expect(home(page, "선택")).toBeInViewport({ ratio: 1 });
  await home(page, "선택").click();
  await expect(page.locator(".office-options button").first()).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Escape");
  for (let i = 0; i < 5 && await prev.isEnabled(); i++) await prev.click();
  await expect(prev).toBeDisabled();
  await expect(home(page, "붙여넣기")).toBeInViewport({ ratio: 1 });
});

test("small Windows work areas keep File, recovery, update and dialog actions accessible", async ({ page }) => {
  await open(page);
  const title = "공동 편집 문서".repeat(15);
  await page.evaluate(async name => {
    const { blankDeck, newSlide } = await import("/src/model.ts");
    const { saveAutosave, backupAutosave } = await import("/src/storage.ts");
    const deck = blankDeck("office");
    deck.name = name;
    deck.slides.push({ ...newSlide("content", "office"), hidden: true });
    await saveAutosave(deck);
    await backupAutosave("이전 복구본");
    await saveAutosave(deck);
  }, title);
  await page.reload();
  await expect(page.locator(".thumbnail-button")).toHaveCount(2);
  for (const [width, height] of [[760, 480], [956, 506]]) {
    await page.setViewportSize({ width, height });
    await page.keyboard.press("Alt+f");
    const rail = page.locator(".file-rail");
    await expect(rail.getByText("보관된 복구 데이터")).toBeVisible();
    await expect(rail.getByText("수동 업데이트…")).toBeInViewport({ ratio: 1 });
    await expect(page.locator(".file-overview h2")).toHaveAttribute("title", title + ".pptx");
    for (const button of await rail.locator("button, .file-current, .hidden-output").all())
      await expect(button).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Escape");
    await page.locator(".tabs").getByRole("button", { name: "삽입", exact: true }).click();
    for (const [name, selector] of [["표", ".table-editor-dialog .dialog-actions"], ["차트", ".insert-content-actions"]]) {
      await page.locator(".ribbon").getByRole("button", { name, exact: true }).click();
      const actions = page.locator(selector);
      await expect(actions).toBeInViewport({ ratio: 1 });
      for (const button of await actions.getByRole("button").all()) {
        await expect(button).toBeInViewport({ ratio: 1 });
        await button.click({ trial: true });
      }
      await page.keyboard.press("Escape");
      await expect(actions).toHaveCount(0);
    }
  }
});

test("Find and Replace, Format, notes and warnings share a small Windows workspace without overlap", async ({ page }) => {
  test.setTimeout(90000);
  await open(page);
  await page.evaluate(async () => {
    const { backupAutosave } = await import("/src/storage.ts");
    await backupAutosave("기존 복구본");
  });
  await page.reload();
  await expect(page.locator(".recovery-notice")).toBeVisible();
  const deck = new PptxGenJS();
  for (let i = 1; i <= 4; i++)
    deck.addSlide().addText("검색어 " + i, { x: 1, y: 1, w: 6, h: 1 });
  // An unsupported transition puts the extra import-warning action in the status bar.
  const zip = await JSZip.loadAsync(await deck.write({ outputType: "nodebuffer" }) as Buffer);
  const first = zip.file("ppt/slides/slide1.xml")!;
  zip.file(first.name, (await first.async("string")).replace("</p:sld>", "<p:transition><p:push/></p:transition></p:sld>"));
  await page.locator('input[accept*=".pptx"]').first().setInputFiles({
    name: "검색어 확인.pptx", mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    buffer: await zip.generateAsync({ type: "nodebuffer" }),
  });
  await expect(page.locator(".statusbar")).toContainText("가져오기 안내");
  await page.getByRole("button", { name: "서식", exact: true }).click();
  await page.keyboard.press("Control+h");
  const find = page.getByRole("textbox", { name: "찾을 내용", exact: true });
  await find.fill("검색어");
  const list = page.locator(".find-results");
  await expect(list.getByRole("option")).toHaveCount(4);
  for (const [width, height] of [[640, 360], [683, 350], [760, 480], [956, 506], [970, 720]]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator(".canvas-frame")).toBeInViewport({ ratio: 0.99 });
    await expect.poll(() => page.evaluate(() => {
      const frame = document.querySelector(".canvas-frame")!.getBoundingClientRect();
      const left = document.querySelector(".find-replace-panel")!.getBoundingClientRect();
      const right = document.querySelector(".inspector")!.getBoundingClientRect();
      return frame.left >= left.right && frame.right <= right.left && frame.height > 30;
    })).toBe(true);
    expect(await list.evaluate(el => el.clientHeight)).toBeGreaterThan(45);
    for (const selector of [".statusbar > button", ".statusbar > span:first-child", ".notes-pane button",
                            ".canvas-scrollbar button", ".find-heading button", ".inspector-heading button"])
      for (const el of await page.locator(selector).all()) {
        await expect(el).toBeInViewport({ ratio: 1 });
        if (await el.isEnabled()) await el.click({ trial: true });
      }
    await list.getByRole("option").last().click();
    await expect(page.locator(".statusbar > span").first()).toHaveText("슬라이드 4 / 4");
    await list.getByRole("option").first().click();
    await expect(page.locator(".statusbar > span").first()).toHaveText("슬라이드 1 / 4");
    await find.click();
    await expect(find).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  }
  await page.getByRole("textbox", { name: "바꿀 내용" }).fill("교체 확인");
  await page.locator(".find-actions").getByRole("button", { name: "바꾸기", exact: true }).click();
  await expect(list.getByRole("option")).toHaveCount(3);
  await page.getByRole("button", { name: "찾기 닫기" }).click();
  await page.keyboard.press("Control+z");
  await expect(page.locator(".save-indicator")).not.toHaveClass(/file-dirty/);
});

test("all Windows tabs and expanded galleries stay reachable after resizing a selected slide", async ({ page }) => {
  test.setTimeout(90000);
  await open(page);
  await home(page, "사각형 삽입").click();
  const controls = async (selector: string) => {
    const blocked = await page.locator(selector).evaluateAll(elements => elements.flatMap(element => {
      if (innerWidth < 970) element.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
      const { left, top, right, bottom, width, height } = element.getBoundingClientRect();
      if (!width || !height || getComputedStyle(element).visibility === "hidden") return [];
      const hit = document.elementFromPoint(left + width / 2, top + height / 2);
      if (left < -1 || top < -1 || right > innerWidth + 1 || bottom > innerHeight + 1 ||
          (!element.matches(":disabled") && !element.contains(hit)))
        return [element.getAttribute("aria-label") || element.textContent || element.className];
      return [];
    }));
    expect(blocked).toEqual([]);
  };
  const tabs = page.locator(".tabs > button[aria-keyshortcuts], .tabs > .context-tab");
  await expect(tabs).toHaveCount(9);
  for (const [width, height] of [[760, 480], [956, 506], [970, 720], [1101, 720], [1231, 720], [1366, 720], [1536, 816]]) {
    await page.setViewportSize({ width, height });
    for (const tab of await tabs.all()) {
      await tab.click();
      await controls(".tabs button, .topbar button, .ribbon :is(button, input, select), .statusbar button");
      const section = await tab.textContent();
      if (section !== "홈" && section !== "삽입") continue;
      const gallery = page.locator(".ribbon").getByRole("button", { name: "도형", exact: true });
      await gallery.click();
      await expect(page.locator(".shape-options > button")).toHaveCount(22);
      await controls(".shape-options > button");
      await page.keyboard.press("Escape");
      await expect(page.locator(".shape-options")).toHaveCount(0);
    }
  }
});
