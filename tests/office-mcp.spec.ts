import { test, expect, _electron, type Page } from "@playwright/test";
import path from "node:path";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { randomUUID } from "node:crypto";
import { startCodexHost } from "./helpers/codex-slide-host";

test("MCP paired editor: review, edit, user input, undo and real PPTX roundtrip", async ({}, info) => {
  test.skip(process.platform !== "win32", "Windows named pipe");
  test.setTimeout(process.env.SLIDE_TEST_SAMPLES ? 320000 : 150000);
  const profile = info.outputPath("isolated-profile");
  const filename = info.outputPath("office-demo.pptx");
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.SLIDE_STUDIO_DEV;
  const executablePath =
    process.env.SLIDE_TEST_EXE ||
    (createRequire(path.resolve("package.json"))("electron") as string);
  const launch = (file?: string) =>
    _electron.launch({
      executablePath,
      env,
      args: [
        ...(process.env.SLIDE_TEST_EXE ? [] : [path.resolve(".")]),
        "--user-data-dir=" + profile,
        ...(file ? [file] : []),
      ],
    });
  let app = await launch();
  async function stop() {
    const child = app.process();
    if (child.exitCode === null) {
      const exited = new Promise<void>((resolve) =>
        child.once("exit", () => resolve()),
      );
      await app.evaluate(({ app }) => {
        setTimeout(() => app.exit(0), 80);
        return true;
      });
      await exited;
    }
  }
  const client = new Client({ name: "slide-studio-qa", version: "1.0.0" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.resolve("mcp/server.mjs")],
    env: { SLIDE_STUDIO_PROFILE: profile },
  });
  let alternate: Awaited<ReturnType<typeof startCodexHost>> | undefined;
  let page: Page | undefined;
  const call = async (
    tool: string,
    args: Record<string, unknown> = {},
    error?: string,
  ) => {
    const name = "office_" + tool;
    const reply = alternate
      ? await alternate.call(name, args)
      : await client.callTool({ name, arguments: args });
    const value = reply.structuredContent ?? JSON.parse(reply.content[0].text);
    if (tool === "render_slide" && !error && !value.error) {
      const image = reply.content.find((x: any) => x.type === "image");
      expect(image.mimeType).toBe("image/jpeg");
      expect(image.data.length).toBeGreaterThan(2000);
      await fs.writeFile(
        info.outputPath("slide.jpg"),
        Buffer.from(image.data, "base64"),
      );
    }
    if (value.status === "approval_required") expect(reply.isError).toBeFalsy();
    expect(
      value.error,
      name + " " + JSON.stringify(value).slice(0, 260),
    ).toEqual(error);
    return value;
  };
  try {
    if (process.env.SLIDE_TEST_HOST === "codex") {
      alternate = await startCodexHost(profile);
    } else {
      await client.connect(transport);
      expect((await client.listTools()).tools).toHaveLength(29);
    }
    const first = await app.firstWindow();
    await expect(first.locator(".save-indicator")).toHaveText("저장됨", {
      timeout: 20000,
    });
    const fresh = app.waitForEvent("window");
    await first.evaluate(() => window.desktop!.newWindow!("blank"));
    page = await fresh;
    await expect(page.locator(".office-mcp-trigger")).toBeVisible({
      timeout: 20000,
    });
    const pair = async (edit = true) => {
      const challenge = await call("read_deck");
      expect((await call("get_context")).pairingCode).toEqual(
        challenge.pairingCode,
      );
      expect((await call("inspect_slide")).pairingCode).toEqual(
        challenge.pairingCode,
      );
      expect(challenge.status).toBe("approval_required");
      expect(challenge.pairingCode).toMatch(/^[A-F0-9]{10}$/);
      expect(challenge.documentId).toBeUndefined();
      const list = await call("list_documents");
      expect(list.pairingCode).toBe(challenge.pairingCode);
      expect(list.documents).toBeUndefined();
      expect((await call("get_capabilities")).status).toBe("approval_required");
      const trigger = page!.locator(".office-mcp-trigger");
      const panel = page!.locator(".office-mcp-panel");
      await expect(panel).toBeVisible();
      await expect(panel.locator("code")).toHaveText(challenge.pairingCode);
      await expect(trigger).toHaveAttribute("aria-expanded", "true");
      await expect(trigger.locator(".office-mcp-time")).toHaveText(
        /^(5:00|4:\d\d)$/,
      );
      expect((await trigger.boundingBox())!.height).toBeGreaterThanOrEqual(32);
      expect(
        (await panel.getByText("읽기 허용").boundingBox())!.height,
      ).toBeGreaterThanOrEqual(40);
      if (edit)
        await page!.screenshot({ path: info.outputPath("pairing.png") });
      await panel.getByRole("button", { name: "MCP 패널 닫기" }).click();
      await expect(panel).toBeHidden();
      expect((await call("get_context")).pairingCode).toBe(
        challenge.pairingCode,
      );
      await expect(panel).toBeHidden();
      await trigger.click();
      await page!
        .locator(".office-pair")
        .filter({ hasText: challenge.pairingCode })
        .getByText(edit ? "편집 허용" : "읽기 허용")
        .click();
      await expect(page!.locator(".office-mcp-trigger")).toContainText(
        edit ? "편집 연결" : "읽기 연결",
      );
      expect((await call("list_documents")).documents).toHaveLength(1);
    };
    await pair();
    const initial = await call("get_context");
    const { slideId, documentId } = initial;
    expect(initial.ordinal).toBe(1);
    expect(initial.appVersion).toMatch(/^\d+\.\d+\.\d+$/);
    if (process.env.SLIDE_TEST_REVISION) {
      expect(initial.buildRevision).toBe(process.env.SLIDE_TEST_REVISION);
    }
    expect(initial.selectedShapeIds).toEqual([]);
    expect((await call("get_capabilities")).operations).toHaveLength(8);
    await call("get_view", { documentId: "other" }, "DOCUMENT_GONE");
    const bind = async (role = "target") => {
      const v = await call("get_view", { documentId });
      const t = await call("resolve_target", {
        documentId,
        slideId,
        viewId: v.viewId,
        role,
      });
      return {
        documentId,
        viewId: t.viewId,
        baseRevision: t.baseRevision,
        targetId: t.targetId,
      };
    };
    const read = async () =>
      (await call("read_document", await bind())).elements;
    const plan = async (...operations: any[]) =>
      call("plan_edits", { ...(await bind()), operations });
    async function apply(...ops: any[]) {
      const review = await plan(...ops);
      const args = {
        planId: review.planId,
        hunkIds: [review.hunks[0].hunkId],
        requestId: randomUUID(),
      };
      await call("commit_plan", args, "REVIEW_REQUIRED");
      if (ops[0].op === "slides.formatRuns") {
        await expect(page!.locator(".office-mcp-panel")).toContainText("32pt");
        await page!.screenshot({ path: info.outputPath("review.png") });
      }
      await page!.getByText("변경 승인", { exact: true }).click();
      expect((await call("get_diff", { planId: review.planId })).approved).toBe(
        true,
      );
      const result = await call("commit_plan", args);
      expect(result.applied).toBe(true);
      expect(await call("commit_plan", args)).toEqual(result);
      await call(
        "commit_plan",
        { ...args, planId: "other" },
        "REQUEST_ID_REUSED",
      );
      return result;
    }
    const title = "분기별 실적";
    const add = {
      op: "slides.addText",
      slideId,
      text: title,
      fontSizePt: 24,
      xPt: 45,
      yPt: 45,
      widthPt: 440,
      heightPt: 70,
    };
    expect(await read()).toEqual([]);
    await call(
      "plan_edits",
      { ...(await bind()), operations: [add, { ...add, xPt: 3000 }] },
      "OUT_OF_BOUNDS",
    );
    expect(await read()).toEqual([]);
    const canceled = await plan(add);
    await call(
      "plan_edits",
      { ...(await bind()), operations: [{ ...add, text: "다른 요청" }] },
      "REVIEW_PENDING",
    );
    await page.getByText("변경 거절", { exact: true }).click();
    await call("get_diff", { planId: canceled.planId }, "PLAN_NOT_FOUND");
    expect(await read()).toEqual([]);
    await apply(add);
    const [text] = await read();
    expect(text.text).toBe(title);
    const select = (id: string) =>
      page!
        .getByTestId("slide-canvas")
        .locator('[data-element-id="' + id + '"]')
        .click();
    await select(text.shapeId);
    expect((await call("get_context")).selectedShapeIds).toEqual([
      text.shapeId,
    ]);
    const inspected = await call("inspect_slide");
    expect(inspected.selected).toMatchObject([
      { text: title, shapeId: text.shapeId },
    ]);
    expect(inspected.width).toBe(900);
    const edit = {
      ...inspected.editContext,
      shapeId: text.shapeId,
      expectedText: title,
      replacement: "분기별 매출",
    };
    await call(
      "edit_selection",
      { ...edit, shapeId: "other" },
      "SELECTION_MISMATCH",
    );
    await call(
      "edit_selection",
      { ...edit, expectedText: "오래된 제목" },
      "TEXT_MISMATCH",
    );
    const proposal = await call("edit_selection", edit);
    expect((await call("read_deck")).markdown).toContain(title);
    const request = {
      planId: proposal.planId,
      hunkIds: [proposal.hunks[0].hunkId],
      requestId: randomUUID(),
    };
    await call("commit_plan", request, "REVIEW_REQUIRED");
    await page.getByText("변경 승인", { exact: true }).click();
    const change = await call("commit_plan", request);
    expect((await call("read_deck")).markdown).toContain("분기별 매출");
    await call("edit_selection", edit, "REVISION_CONFLICT");
    await call("undo_change", {
      documentId,
      changeId: change.changeId,
      requestId: randomUUID(),
    });
    expect((await call("read_deck")).markdown).toContain(title);
    const format = {
      op: "slides.formatRuns",
      slideId,
      shapeId: text.shapeId,
      expectedText: title,
      range: "all",
      fontSizePt: 32,
    };
    await apply(format);
    expect((await read())[0].fontSizePt).toBe(32);
    expect(
      (await call("measure_layout", await bind())).checks[0].textOverflow,
    ).toBe("pass");
    const boxes = [100, 200, 300].map((yPt) => ({
      op: "slides.addShape",
      slideId,
      xPt: 640,
      yPt,
      widthPt: 180,
      heightPt: 54,
      fill: "#1166CC",
      shape: "rect",
    }));
    const created = await apply(...boxes);
    const shapes = (await read()).slice(1);
    expect(shapes).toHaveLength(3);
    const shapeIds = shapes.map((s: any) => s.shapeId);
    const distribute = {
      op: "slides.distribute",
      slideId,
      shapeIds,
      axis: "vertical",
    };
    await select(text.shapeId);
    const originalSelection = await call("inspect_slide", {
      includeImage: false,
    });
    await select(shapeIds[1]);
    await call(
      "edit_selection",
      { ...edit, ...originalSelection.editContext },
      "VIEW_STALE",
    );
    await page.keyboard.press("ArrowDown");
    const moved = await read();
    expect(moved[2].yPt).toBeGreaterThan(200);
    await call(
      "undo_change",
      { documentId, changeId: created.changeId, requestId: randomUUID() },
      "UNDO_BLOCKED",
    );
    const obsolete = await plan(distribute);
    await select(shapeIds[0]);
    await call("get_diff", { planId: obsolete.planId }, "VIEW_STALE");
    const aligned = await apply(distribute);
    expect((await read())[2].yPt).toBe(200);
    await call("undo_change", {
      documentId,
      changeId: aligned.changeId,
      requestId: randomUUID(),
    });
    expect(await read()).toEqual(moved);
    await expect(first.getByTestId("slide-canvas")).not.toContainText(title);
    await page.screenshot({ path: info.outputPath("editor.png") });
    const ctxForDraft = await call("inspect_slide", { includeImage: false });
    const start = await call("prepare_draft", {
      mode: "step",
      ...ctxForDraft.editContext,
      slides: [
        { title: "첫 장", body: "내용" },
        { title: "다음 장", body: "검토" },
      ],
    });
    expect(start.state).toBe("paused");
    expect(start.applied).toBe(false);
    const job = { documentId, jobId: start.jobId };
    await expect(page.locator(".office-draft")).toContainText("첫 장");
    await page.getByText("한 장 더", { exact: true }).click();
    await expect(page.locator(".office-draft")).toContainText("다음 장");
    await page.screenshot({ path: info.outputPath("draft.png") });
    const done = await call("get_job", job);
    expect(done.completed).toBe(2);
    expect(done.viewing).toBe(2);
    await call("render_slide", {
      ...job,
      ordinal: 1,
      version: done.version,
      width: 480,
    });
    await call(
      "render_slide",
      { ...job, ordinal: 1, version: start.version },
      "STALE_PREVIEW",
    );
    expect((await call("get_outline", { documentId })).totalSlides).toBe(
      initial.totalSlides,
    );
    const review = await call("control_job", {
      ...job,
      version: done.version,
      action: "review",
    });
    await page.getByText("변경 승인", { exact: true }).click();
    const applied = await call("commit_plan", {
      planId: review.planId,
      hunkIds: [review.hunks[0].hunkId],
      requestId: randomUUID(),
    });
    expect((await call("extract_markdown", { documentId })).markdown).toContain(
      "다음 장",
    );
    expect(
      (await call("search", { documentId, query: "다음 장" })).hits[0].ordinal,
    ).toBe(3);
    await call("render_slide", { documentId, ordinal: 2, width: 640 });
    expect((await call("get_context")).ordinal).toBe(1);
    await call("undo_change", {
      documentId,
      changeId: applied.changeId,
      requestId: randomUUID(),
    });
    expect((await call("get_outline", { documentId })).totalSlides).toBe(
      initial.totalSlides,
    );
    const deckRequest = {
      requestId: randomUUID(),
      name: "연속 작성 검증",
      slides: Array.from({ length: 15 }, (_, i) =>
        i === 1
          ? {
              layout: "blank",
              background: "#10A588",
              elements: [
                {
                  type: "shape",
                  shape: "ellipse",
                  fill: "#FFFFFF",
                  xPt: 100,
                  yPt: 100,
                  widthPt: 120,
                  heightPt: 120,
                },
                {
                  type: "text",
                  text: "그림 2",
                  xPt: 300,
                  yPt: 100,
                  widthPt: 200,
                  heightPt: 80,
                  fontSizePt: 30,
                },
              ],
            }
          : {
              title: "테스트 " + (i + 1),
              body: "자동 작성 확인",
              layout: i === 0 ? "title" : "content",
            },
      ),
    };
    const beforeNew = await call("read_deck", { documentId });
    const openWindow = app.waitForEvent("window", { timeout: 12000 });
    const drawing = call("create_presentation", deckRequest);
    const generated = await openWindow;
    await expect(generated.locator(".office-creating")).toBeVisible({
      timeout: 8000,
    });
    await generated.screenshot({ path: info.outputPath("drawing.png") });
    const newPresentation = await drawing;
    expect(newPresentation).toMatchObject({
      totalSlides: 15,
      applied: true,
      fileSaved: false,
    });
    expect(newPresentation.documentId).not.toBe(documentId);
    await expect(generated.locator(".office-creating")).toBeHidden();
    await expect(generated.locator(".office-mcp-panel")).toBeHidden();
    await expect(generated.getByTestId("slide-canvas")).toContainText(
      "테스트 1",
    );
    const newDoc = { documentId: newPresentation.documentId };
    expect((await call("read_deck", newDoc)).markdown).toContain("테스트 15");
    expect(
      (
        await call("inspect_slide", {
          ...newDoc,
          ordinal: 2,
          includeImage: false,
        })
      ).markdown,
    ).toContain("그림 2");
    expect((await call("read_deck", { documentId })).markdown).toBe(
      beforeNew.markdown,
    );
    expect(await call("create_presentation", deckRequest)).toEqual(
      newPresentation,
    );
    await call(
      "create_presentation",
      { ...deckRequest, name: "다른 문서" },
      "REQUEST_ID_REUSED",
    );
    expect(app.windows()).toHaveLength(3);
    await generated.screenshot({ path: info.outputPath("complete.png") });
    const saveNew = info.outputPath("generated.pptx");
    await app.evaluate(({ dialog }, file) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: file });
    }, saveNew);
    await generated.keyboard.press("Control+s");
    await expect
      .poll(
        () =>
          fs.stat(saveNew).then(
            (f) => f.size,
            () => 0,
          ),
        { timeout: 15000 },
      )
      .toBeGreaterThan(100);
    await expect(generated.locator(".save-indicator")).toHaveText("저장됨");
    const { default: JSZip } = await import("jszip");
    const zip = await JSZip.loadAsync(await fs.readFile(saveNew));
    expect(
      Object.keys(zip.files).filter((k) =>
        /^ppt\/slides\/slide\d+\.xml$/.test(k),
      ),
    ).toHaveLength(15);
    expect(await zip.file("ppt/slides/slide2.xml")!.async("string")).toContain(
      "그림 2",
    );
    expect(await zip.file("ppt/slides/slide15.xml")!.async("string")).toContain(
      "테스트 15",
    );
    await generated.close();
    await page.bringToFront();
    const extra = await call("connect_document");
    expect(extra.status).toBe("approval_required");
    await first
      .locator(".office-pair")
      .filter({ hasText: extra.pairingCode })
      .getByText("읽기 허용")
      .click();
    await expect(first.locator(".office-mcp-trigger")).toContainText(
      "읽기 연결",
    );
    expect((await call("list_documents")).documents).toHaveLength(2);
    const other = await call("connect_document");
    expect(other.documentId).not.toBe(documentId);
    if (other.name === initial.name)
      expect(
        (await call("get_context", { nameHint: other.name })).requiresSelection,
      ).toBe(true);
    expect((await call("list_documents")).documents).toHaveLength(2);
    expect((await call("get_capabilities")).requiresSelection).toBe(true);
    expect(
      (await call("read_deck", { nameHint: "missing-filename" }))
        .requiresSelection,
    ).toBe(true);
    if (other.name === initial.name)
      expect(
        (await call("read_deck", { nameHint: other.name })).requiresSelection,
      ).toBe(true);
    expect(
      (await call("read_deck", { documentId: other.documentId })).markdown,
    ).not.toContain(title);
    expect((await call("read_deck", { documentId })).markdown).toContain(title);
    expect((await call("get_context", { documentId })).documentId).toBe(
      documentId,
    );
    expect(
      (await call("extract_markdown", { documentId: other.documentId }))
        .markdown,
    ).not.toContain(title);
    await first.locator(".office-mcp-trigger").click();
    await first.getByText("연결 해제", { exact: true }).click();
    await expect
      .poll(async () => (await call("list_documents")).documents?.length)
      .toBe(1);
    await page.bringToFront();
    // Revoke a real outstanding proposal. Local save must work offline.
    const revoked = await plan(distribute);
    await page.getByText("변경 승인", { exact: true }).click();
    await page.getByText("연결 해제", { exact: true }).click();
    await expect(page.locator(".office-mcp-trigger")).toHaveText("MCP");
    await app.evaluate(({ dialog }, file) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: file });
    }, filename);
    await page.keyboard.press("Control+s");
    await expect
      .poll(
        async () =>
          fs.stat(filename).then(
            (f) => f.size,
            () => 0,
          ),
        { timeout: 15000 },
      )
      .toBeGreaterThan(100);
    await stop();
    app = await launch(filename);
    page = await app.firstWindow();
    await expect(page.getByTestId("slide-canvas")).toContainText(title, {
      timeout: 20000,
    });
    await pair(false);
    await call(
      "commit_plan",
      {
        planId: revoked.planId,
        hunkIds: [revoked.hunks[0].hunkId],
        requestId: randomUUID(),
      },
      "ACCESS_DENIED",
    );
    const reopened = await call("get_context");
    expect(reopened.documentId).not.toBe(documentId);
    const scope = {
      documentId: reopened.documentId,
      slideId: reopened.slideId,
      viewId: reopened.viewId,
    };
    await call("resolve_target", { ...scope, role: "target" }, "ACCESS_DENIED");
    const { targetId, baseRevision } = await call("resolve_target", {
      ...scope,
      role: "reference",
    });
    const readOnly = await call("inspect_slide", { includeImage: false });
    await call(
      "prepare_draft",
      { ...readOnly.editContext, slides: [{ title: "미승인", body: "제외" }] },
      "ACCESS_DENIED",
    );
    const saved = await call("read_document", {
      documentId: scope.documentId,
      viewId: scope.viewId,
      targetId,
      baseRevision,
    });
    expect(saved.elements).toHaveLength(4);
    expect(saved.elements[0]).toMatchObject({ text: title, fontSizePt: 32 });
    for (let i = 1; i <= 3; i++) {
      expect(saved.elements[i].fill.toUpperCase()).toBe("#1166CC");
      expect(saved.elements[i].yPt).toBeCloseTo(moved[i].yPt, 1);
    }
    await select(saved.elements[2].shapeId);
    await page.keyboard.press("ArrowDown");
    await expect
      .poll(async () => (await call("get_context")).revision)
      .toBeGreaterThan(reopened.revision);
    const samples = process.env.SLIDE_TEST_SAMPLES;
    if (samples) {
      let n = 0;
      for (const file of (await fs.readdir(samples)).filter((x) =>
        x.endsWith(".pptx"),
      )) {
        await stop();
        const copy = info.outputPath("example-" + ++n + ".pptx");
        await fs.copyFile(path.join(samples, file), copy);
        app = await launch(copy);
        page = await app.firstWindow();
        await expect
          .poll(
            async () => {
              for (const candidate of app.windows()) {
                if (
                  (await candidate.title()).includes("example-" + n + ".pptx")
                ) {
                  page = candidate;
                  return true;
                }
              }
              return false;
            },
            { timeout: 25000 },
          )
          .toBe(true);
        await page.bringToFront();
        await expect(page.locator(".office-mcp-trigger")).toBeVisible();
        await pair(false);
        const ctx = await call("get_context");
        const ref = { documentId: ctx.documentId, baseRevision: ctx.revision };
        const outline = await call("get_outline", { ...ref, limit: 100 });
        if (file.includes("노르비텍")) expect(outline.totalSlides).toBe(28);
        expect(outline.totalSlides).toBeGreaterThan(1);
        const started = Date.now();
        let offset = 0,
          charOffset = 0,
          md = "",
          pages = 0;
        do {
          const part = await call("extract_markdown", {
            ...ref,
            offset,
            charOffset,
          });
          md += part.markdown;
          offset = part.nextOffset;
          charOffset = part.nextCharOffset;
          expect(++pages).toBeLessThan(1000);
        } while (offset !== null);
        expect(md.match(/^## \d+\. /gm)?.length).toBe(outline.visibleInRange);
        const readStart = Date.now();
        const compact = await call("read_deck");
        console.log(
          "read_deck ms",
          Date.now() - readStart,
          "visual pages",
          compact.visualPages.length,
        );
        expect(compact.completedOnPage).toBe(outline.visibleInRange);
        expect(
          (await call("read_deck", { nameHint: ctx.name, from: 1, to: 1 }))
            .visibleInRange,
        ).toBe(1);
        expect(compact.continueWith).toBeNull();
        expect(compact.markdown).toEqual(md);
        const t = Date.now();
        const review = await call("review_deck");
        expect(review.checked).toBe(outline.visibleInRange);
        expect(review.style.fonts).toBeDefined();
        const last = await call("inspect_slide", {
          ordinal: outline.slides.at(-1).ordinal,
          width: 480,
        });
        expect(last.current).toBe(false);
        expect(last.editContext).toBeUndefined();
        expect(last.width).toBe(480);
        console.log(
          "review and inspect last slide ms",
          Date.now() - t,
          "warnings on slides",
          review.findings.length,
        );
        console.log(
          "sample",
          n,
          "slides",
          outline.totalSlides,
          "read",
          outline.visibleInRange,
          "chars",
          md.length,
          "pages",
          pages,
          "combined ms",
          Date.now() - started,
        );
        const end = outline.slides.at(-1).ordinal;
        expect(
          (
            await call("read_document", {
              ...ref,
              scope: "range",
              from: end,
              to: end,
            })
          ).slides[0].ordinal,
        ).toBe(end);
        await call("get_style_profile", ref);
        await call("check_quality", { ...ref, limit: 2 });
        await call("render_slide", { ...ref, ordinal: 1, width: 680 });
        await fs.rename(
          info.outputPath("slide.jpg"),
          info.outputPath("sample-" + n + ".jpg"),
        );
        expect((await call("get_context")).viewId).toBe(ctx.viewId);
      }
    }
  } catch (error) {
    if (page && !page.isClosed())
      await page
        .screenshot({ path: info.outputPath("failure.png"), timeout: 3000 })
        .catch(() => {});
    throw error;
  } finally {
    if (alternate) await alternate.close();
    else await client.close();
    await stop();
  }
});
