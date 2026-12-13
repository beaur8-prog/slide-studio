import {
  test,
  expect,
  _electron,
  type Page,
  type ElectronApplication,
} from "@playwright/test";
import path from "node:path";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { startCodexHost } from "./helpers/codex-slide-host";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import fs from "node:fs/promises";

test("Codex opt-in remembers the chosen permission, isolates documents and forgets on demand", async ({}, info) => {
  test.skip(process.platform !== "win32", "Windows");
  test.setTimeout(150000);
  const profile = info.outputPath("isolated-profile"),
    identity = info.outputPath("codex-key.pem");
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.SLIDE_STUDIO_DEV;
  let app: ElectronApplication | undefined, page: Page;
  const host = await startCodexHost(profile, identity);
  const call = async (tool: string, args: Record<string, unknown> = {}) => {
    const r = await host.call("office_" + tool, args);
    return r.structuredContent ?? JSON.parse(r.content[0].text);
  };
  const boot = async () => {
    app = await _electron.launch({
      executablePath:
        process.env.SLIDE_TEST_EXE ||
        (createRequire(path.resolve("package.json"))("electron") as string),
      env,
      args: [
        ...(process.env.SLIDE_TEST_EXE ? [] : [path.resolve(".")]),
        "--user-data-dir=" + profile,
      ],
    });
    page = await app.firstWindow();
    await expect(page.locator(".office-mcp-trigger")).toBeVisible({
      timeout: 20000,
    });
    await expect(page.locator(".save-indicator")).toHaveText("저장됨", {
      timeout: 20000,
    });
  };
  const stop = async () => {
    if (!app) return;
    const running = app;
    app = undefined;
    const child = running.process();
    if (child.exitCode !== null) return;
    const done = new Promise<void>((resolve) =>
      child.once("exit", () => resolve()),
    );
    await running.evaluate(({ app }) => {
      setTimeout(() => app.exit(0), 50);
      return true;
    });
    await done;
  };
  const allow = async (edit: boolean, remember: boolean) => {
    const ask = await call("read_deck");
    expect(ask.status).toBe("approval_required");
    const panel = page.locator(".office-mcp-panel");
    await expect(panel.locator("code")).toHaveText(ask.pairingCode);
    const checkbox = panel.getByRole("checkbox");
    await expect(checkbox).not.toBeChecked();
    if (remember) {
      await checkbox.check();
      if (edit)
        await page.screenshot({ path: info.outputPath("remember.png") });
    }
    await panel
      .getByText(edit ? "편집 허용" : "읽기 허용", { exact: true })
      .click();
    await expect(page.locator(".office-mcp-trigger")).toContainText(
      edit ? "편집 연결" : "읽기 연결",
    );
  };
  const forget = async () => {
    const trigger = page.locator(".office-mcp-trigger");
    if ((await trigger.getAttribute("aria-expanded")) !== "true")
      await trigger.click();
    await page
      .getByRole("button", { name: "자동 연결 해제", exact: true })
      .click();
    await expect(trigger).toHaveText("MCP");
    await expect
      .poll(async () =>
        fs.stat(path.join(profile, "office-trusted-client.json")).then(
          () => true,
          () => false,
        ),
      )
      .toBe(false);
  };
  try {
    await boot();
    await allow(false, false);
    await stop();
    await boot();
    await allow(false, true);
    const first = await call("get_context");
    expect(first.documentId).toBeTruthy();
    await stop();
    await boot();
    const next = await call("inspect_slide", { includeImage: false });
    expect(next.documentId).toBeTruthy();
    expect(next.documentId).not.toBe(first.documentId);
    expect(next.current).toBe(true);
    const newDeck = {
      requestId: randomUUID(),
      name: "자동 생성",
      slides: Array.from({ length: 10 }, (_, i) => ({
        title: "제목 " + i,
        body: "본문",
      })),
    };
    expect((await call("create_presentation", newDeck)).error).toBe(
      "ACCESS_DENIED",
    );
    expect(app!.windows()).toHaveLength(1);
    await expect(page.locator(".office-mcp-panel")).toBeHidden();
    expect(
      (
        await call("prepare_draft", {
          ...next.editContext,
          slides: [{ title: "draft", body: "body" }],
        })
      ).error,
    ).toBe("ACCESS_DENIED");
    const newWin = app!.waitForEvent("window");
    await page.evaluate(() => window.desktop!.newWindow!("blank"));
    const second = await newWin;
    await expect(second.locator(".office-mcp-trigger")).toContainText(
      "읽기 연결",
    );
    await expect(second.locator(".office-mcp-panel")).toBeHidden();
    const docs = (await call("list_documents")).documents;
    expect(docs).toHaveLength(2);
    const other = docs.find((d: any) => d.documentId !== next.documentId);
    expect(
      (await call("read_deck", { documentId: other.documentId })).documentId,
    ).toBe(other.documentId);
    expect(
      (await call("read_deck", { nameHint: other.name })).requiresSelection,
    ).toBe(true);
    const editor = await app!.browserWindow(page);
    await editor.evaluate((win) => {
      win.show();
      win.focus();
    });
    await page.bringToFront();
    await expect
      .poll(async () => (await call("get_context")).documentId)
      .toBe(next.documentId);
    // On Windows blur() may activate the other slide editor. Switch to
    // a non-editor window to reproduce the user returning to chat.
    const chat = await app!.evaluate(({ BrowserWindow }) => {
      const w = new BrowserWindow({
        show: true,
        width: 260,
        height: 140,
        title: "MCP test",
        skipTaskbar: true,
        webPreferences: { sandbox: true },
      });
      w.focus();
      return w.id;
    });
    await expect
      .poll(
        async () =>
          (await call("list_documents")).documents.filter((d: any) => d.focused)
            .length,
      )
      .toBe(0);
    await expect
      .poll(async () => (await call("read_deck")).documentId)
      .toBe(next.documentId);
    await app!.evaluate(
      ({ BrowserWindow }, id) => BrowserWindow.fromId(id)?.destroy(),
      chat,
    );
    await second.close();
    await expect
      .poll(async () => (await call("list_documents")).documents?.length)
      .toBe(1);
    expect(
      (await call("get_view", { documentId: other.documentId })).error,
    ).toBe("DOCUMENT_GONE");
    await forget();
    await allow(true, true);
    await stop();
    await boot();
    const opened = app!.waitForEvent("window");
    const drawing = call("create_presentation", newDeck);
    const fresh = await opened;
    await fresh
      .getByRole("button", { name: "작성 중단" })
      .click({ timeout: 8000 });
    expect((await drawing).error).toBe("CANCELLED");
    await expect(fresh.locator(".office-creating")).toBeHidden();
    const cancelledWindow = await app!.browserWindow(fresh);
    expect(await cancelledWindow.evaluate((win) => win.isAlwaysOnTop())).toBe(
      false,
    );
    const canceledDoc = (await call("list_documents")).documents.find(
      (d: any) => d.focused,
    );
    expect(canceledDoc.totalSlides).toBe(1);
    await fresh.close();
    const generatedWindow = app!.waitForEvent("window");
    const full = await call("create_presentation", {
      ...newDeck,
      requestId: randomUUID(),
    });
    expect(full.totalSlides).toBe(10);
    const generated = await generatedWindow;
    expect(
      (
        await call("undo_change", {
          documentId: full.documentId,
          changeId: full.changeId,
          requestId: randomUUID(),
        })
      ).applied,
    ).toBe(true);
    expect(
      (await call("get_outline", { documentId: full.documentId })).totalSlides,
    ).toBe(1);
    await generated.close();
    await page.bringToFront();
    const current = await call("inspect_slide", { includeImage: false });
    const targetWindow = await app!.browserWindow(page);
    await targetWindow.evaluate((win) => win.minimize());
    await expect
      .poll(() => targetWindow.evaluate((win) => win.isMinimized()))
      .toBe(true);
    const job = await call("prepare_draft", {
      ...current.editContext,
      slides: [
        { title: "초안", body: "편집 승인 확인" },
        { title: "자동 진행", body: "2장" },
        { title: "마무리", body: "3장" },
      ],
    });
    expect(job.state).toBe("running");
    await expect
      .poll(() =>
        targetWindow.evaluate(
          (win) => win.isVisible() && !win.isMinimized() && win.isAlwaysOnTop(),
        ),
      )
      .toBe(true);
    const progress = () =>
      call("get_job", { documentId: current.documentId, jobId: job.jobId });
    await expect.poll(async () => (await progress()).state).toBe("ready");
    const done = await progress();
    expect(done.completed).toBe(3);
    await expect
      .poll(() => targetWindow.evaluate((win) => win.isAlwaysOnTop()))
      .toBe(false);
    const review = await call("control_job", {
      documentId: current.documentId,
      jobId: job.jobId,
      version: done.version,
      action: "review",
    });
    const request = {
      planId: review.planId,
      hunkIds: [review.hunks[0].hunkId],
      requestId: randomUUID(),
    };
    expect((await call("commit_plan", request)).error).toBe("REVIEW_REQUIRED");
    await page.getByText("변경 승인", { exact: true }).click();
    const applied = await call("commit_plan", request);
    expect(applied.applied).toBe(true);
    expect((await call("read_deck")).markdown).toContain("편집 승인 확인");
    expect(
      (
        await call("undo_change", {
          documentId: current.documentId,
          changeId: applied.changeId,
          requestId: randomUUID(),
        })
      ).applied,
    ).toBe(true);
    // Another installation knowing the profile and its own signing key still needs consent.
    const otherClient = new Client({
      name: "independent-test",
      version: "1.0",
    });
    try {
      await otherClient.connect(
        new StdioClientTransport({
          command: process.env.SLIDE_TEST_NODE || process.execPath,
          args: [
            process.env.SLIDE_TEST_SERVER || path.resolve("mcp/server.mjs"),
          ],
          env: {
            SLIDE_STUDIO_PROFILE: profile,
            SLIDE_STUDIO_CODEX_KEY: info.outputPath("other-key.pem"),
          },
        }),
      );
      const result = await otherClient.callTool({
        name: "office_read_deck",
        arguments: {},
      });
      expect(result.structuredContent?.status).toBe("approval_required");
      expect(result.structuredContent?.markdown).toBeUndefined();
    } finally {
      await otherClient.close();
    }
    await forget();
    await stop();
    await boot();
    expect((await call("get_context")).status).toBe("approval_required");
  } finally {
    await host.close();
    await stop();
  }
});
