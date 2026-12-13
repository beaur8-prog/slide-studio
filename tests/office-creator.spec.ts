import { test, expect, _electron } from "@playwright/test";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { createRequire } from "node:module";
import { startCodexHost } from "./helpers/codex-slide-host";

test("Codex creates privately without pairing an existing editor", async ({}, info) => {
  test.skip(process.platform !== "win32", "Windows");
  test.setTimeout(90000);
  const profile = info.outputPath("isolated-profile"),
    identity = info.outputPath("creator.pem");
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.SLIDE_STUDIO_DEV;
  execFileSync(process.execPath, ["mcp/register-creator.mjs", "--register"], {
    env: {
      ...env,
      SLIDE_STUDIO_PROFILE: profile,
      SLIDE_STUDIO_CODEX_KEY: identity,
    },
    windowsHide: true,
  });
  const app = await _electron.launch({
    executablePath:
      process.env.SLIDE_TEST_EXE ||
      createRequire(path.resolve("package.json"))("electron"),
    args: [
      ...(process.env.SLIDE_TEST_EXE ? [] : [path.resolve(".")]),
      "--user-data-dir=" + profile,
    ],
    env,
  });
  try {
    const original = await app.firstWindow();
    await expect(original.locator(".office-mcp-trigger")).toBeVisible();
    const host = await startCodexHost(profile, identity);
    try {
      const call = async (tool: string, args: Record<string, unknown> = {}) => {
        const r = await host.call("office_" + tool, args);
        return r.structuredContent ?? JSON.parse(r.content[0].text);
      };
      expect(await call("list_documents")).toMatchObject({
        documents: [],
        scope: "new_presentations",
      });
      const line = {
        type: "shape",
        shape: "rect",
        xPt: 10,
        yPt: 12,
        widthPt: 80,
        heightPt: 1,
        fill: "#234567",
      };
      const req = {
        name: "New deck",
        requestId: "one",
        slides: [
          {
            layout: "blank",
            elements: Array.from({ length: 139 }, (_, i) => ({
              ...line,
              yPt: 12 + i * 3,
            })),
          },
          { title: "End" },
        ],
      };
      const invalid = await call("create_presentation", {
        ...req,
        slides: [{ layout: "blank", elements: [{ ...line, heightPt: 0 }] }],
      });
      expect(invalid.issues[0].path).toEqual([
        "slides",
        0,
        "elements",
        0,
        "heightPt",
      ]);
      expect(app.windows()).toHaveLength(1);
      const fresh = app.waitForEvent("window");
      const made = await call("create_presentation", req);
      expect(made).toMatchObject({
        totalSlides: 2,
        applied: true,
        fileSaved: false,
      });
      expect((await call("create_presentation", req)).documentId).toBe(
        made.documentId,
      );
      expect(app.windows()).toHaveLength(2);
      await expect(original.locator(".office-mcp-trigger")).toHaveText("MCP");
      await expect(original.locator(".office-mcp-panel")).toBeHidden();
      await expect((await fresh).locator(".office-mcp-panel")).toBeHidden();
      const docs = (await call("list_documents")).documents;
      expect(docs).toHaveLength(1);
      expect(docs[0].documentId).toBe(made.documentId);
      expect(
        (await call("review_deck", { documentId: made.documentId }))
          .uncheckedObjects,
      ).toBe(0);
      expect((await call("get_view", { documentId: "unknown" })).error).toBe(
        "DOCUMENT_GONE",
      );
    } finally {
      await host.close();
    }
  } finally {
    await app.evaluate(({ app }) => {
      setTimeout(() => app.exit(0), 50);
      return true;
    });
  }
});
