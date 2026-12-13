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
  test.setTimeout(150000);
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
      expect((await client.listTools()).tools).toHaveLength(11);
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
      const challenge = await call("get_context");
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
    await select(shapeIds[1]);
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
