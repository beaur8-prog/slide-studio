import { test, expect, type Page } from "@playwright/test";

const base = process.env.SLIDE_STUDIO_TEST_ORIGIN || "http://127.0.0.1:5190";

async function open(page: Page) {
  await page.addInitScript(() => {
    const probe = (window as any).__io = {
      choose: (_value: unknown) => {}, finish: (_value: unknown) => {},
      attempts: [] as Uint8Array[], menu: (_key: string) => {},
    };
    window.desktop = {
      platform: "win32", onMenu: f => { probe.menu = f; return () => {}; },
      saveFile: ({ data }) => new Promise(resolve => {
        probe.attempts.push(data);
        probe.finish = resolve;
      }),
      openFile: () => new Promise(resolve => { probe.choose = resolve; }),
      exportPDF: async () => null, print: async () => false,
    };
  });
  await page.goto(base);
  await expect(page.locator(".save-indicator")).toHaveText("저장됨");
  return page.getByRole("textbox", { name: "발표자 노트", exact: true });
}

test("continuous edits checkpoint before input stops, and a window blur flushes the latest notes", async ({ page }) => {
  const notes = await open(page);
  await notes.fill("먼저 작성한 내용");
  await expect(page.locator(".save-indicator")).toHaveText("저장됨");
  // A steady stream has no idle interval long enough for a trailing debounce.
  const during = await notes.evaluate(async node => {
    const { loadAutosave } = await import("/src/storage.ts");
    const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
    for (let i = 1; i <= 32; i++) {
      set.call(node, "입력 " + i);
      node.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }));
      await new Promise(resolve => setTimeout(resolve, 65));
    }
    return (await loadAutosave())!.slides[0].notes;
  });
  expect(during).toMatch(/^입력 \d+$/);
  expect(Number(during.split(" ")[1])).toBeGreaterThan(1);
  await notes.fill("마지막 수정");
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect(page.locator(".save-indicator")).toHaveText("저장됨");
  expect(await page.evaluate(async () => (await (await import("/src/storage.ts")).loadAutosave())!.slides[0].notes)).toBe("마지막 수정");
  await expect(page.locator(".save-indicator")).toHaveClass(/file-dirty/);
});

test("a slow recovery write coalesces newer snapshots and never reports stale success", async ({ page }) => {
  await page.goto(base);
  const result = await page.evaluate(async () => {
    const { createRecoveryWriter } = await import("/src/recovery-writer.ts");
    const { blankDeck } = await import("/src/model.ts");
    const deck = blankDeck("office");
    let finish!: () => void;
    const events: string[] = [];
    let failOnce = true;
    const writer = createRecoveryWriter(async d => {
      events.push(d.name);
      if (d.name === "처음") await new Promise<void>(resolve => { finish = resolve; });
      if (d.name === "수정50") await new Promise(resolve => setTimeout(resolve, 10));
      if (d.name === "실패" && failOnce) { failOnce = false; throw Error("할당량 초과"); }
    }, () => events.push("저장"), () => events.push("오류"));
    writer.schedule({ ...deck, name: "처음" }, true);
    const first = writer.flush();
    for (let i = 1; i <= 50; i++) writer.schedule({ ...deck, name: "수정" + i }, true);
    // Blur, document hiding and leaving edit mode may each request a flush.
    // No caller may return while another is persisting the queued edit.
    const drains = Array.from({ length: 3 }, () => writer.flush().then(() => {
      if (events.at(-1) !== "저장" || !events.includes("수정50")) throw Error("latest edit still pending");
    }));
    finish();
    await Promise.all(drains);
    await first;
    writer.schedule({ ...deck, name: "실패" }, true);
    if (await writer.flush()) throw Error("failed write reported as saved");
    if (!await writer.flush()) throw Error("explicit retry did not succeed");
    writer.schedule({ ...deck, name: "복구" }, true);
    await writer.flush();
    writer.dispose();
    return events;
  });
  expect(result).toEqual(["처음", "수정50", "저장", "실패", "오류", "실패", "저장", "복구", "저장"]);
});

test("a late Save response never marks later edits as saved to the chosen PPTX", async ({ page }) => {
  const notes = await open(page);
  await notes.fill("저장 시점");
  const save = async (index: number) => {
    await page.evaluate(() => (window as any).__io.menu("save"));
    await expect.poll(() => page.evaluate(() => (window as any).__io.attempts.length)).toBe(index);
  };
  const complete = () => page.evaluate(() => (window as any).__io.finish("file.pptx"));
  await save(1);
  await notes.fill("저장 도중 입력한 메모");
  await complete();
  await expect(page.locator(".busy-backdrop")).toHaveCount(0);
  await expect(page.locator(".save-indicator")).toHaveClass(/file-dirty/);
  await save(2);
  await complete();
  await expect(page.locator(".save-indicator")).not.toHaveClass(/file-dirty/);
  expect(await page.evaluate(async () => {
    const { importPptx } = await import("/src/io.ts");
    return Promise.all((window as any).__io.attempts.map(async (bytes: Uint8Array) =>
      (await importPptx(bytes)).deck.slides[0].notes));
  })).toEqual(["저장 시점", "저장 도중 입력한 메모"]);
});

test("an in-flight file read blocks a second Open and Save, then a failed read releases both", async ({ page }) => {
  const notes = await open(page);
  await notes.fill("기존 편집");
  await page.evaluate(() => {
    const read = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = function () {
      if (this.name !== "slow.pptx") return read.call(this);
      return new Promise<ArrayBuffer>((_, reject) => { (window as any).__io.fail = () => reject(Error("read")); });
    };
  });
  const input = page.locator('input[accept*=".pptx"]');
  const read = (name: string) => input.setInputFiles({ name, mimeType: "application/octet-stream", buffer: Buffer.from("x") });
  await read("slow.pptx");
  await expect(page.locator(".busy-backdrop")).toContainText("파일 데이터를 읽고 있습니다");
  await page.evaluate(() => (window as any).__io.menu("save"));
  await read("second.pptx");
  await expect(page.locator(".busy-backdrop")).toContainText("파일 데이터를 읽고 있습니다");
  expect(await page.evaluate(() => (window as any).__io.attempts.length)).toBe(0);
  await page.evaluate(() => (window as any).__io.fail());
  await expect(page.locator(".busy-backdrop")).toHaveCount(0);
  await expect(page.locator(".toast")).toContainText("파일 데이터를 읽지 못했습니다");
  await expect(notes).toHaveValue("기존 편집");
  await page.evaluate(() => (window as any).__io.menu("save"));
  await expect.poll(() => page.evaluate(() => (window as any).__io.attempts.length)).toBe(1);
  await page.evaluate(() => (window as any).__io.finish("file.pptx"));
  await expect(page.locator(".busy-backdrop")).toHaveCount(0);
  await read("broken.pptx");
  await expect(page.locator(".toast")).toContainText("파일 열기 실패");
  await expect(notes).toHaveValue("기존 편집");
});

test("edits arriving during an open dialog cannot be replaced by its stale response", async ({ page }) => {
  const notes = await open(page);
  await page.evaluate(() => (window as any).__io.menu("open"));
  await expect(page.locator(".busy-backdrop")).toHaveCount(1);
  await notes.fill("사용자가 계속 쓰던 메모");
  page.on("dialog", dialog => dialog.dismiss());
  await page.evaluate(async () => {
    const { blankDeck } = await import("/src/model.ts");
    const deck = blankDeck("office");
    deck.name = "수신한 문서";
    (window as any).__io.choose({ name: "new.slide", data: new TextEncoder().encode(JSON.stringify(deck)) });
  });
  await expect(page.locator(".busy-backdrop")).toHaveCount(0);
  await expect(notes).toHaveValue("사용자가 계속 쓰던 메모");
  await expect(page.locator(".save-indicator")).toHaveClass(/file-dirty/);
});
