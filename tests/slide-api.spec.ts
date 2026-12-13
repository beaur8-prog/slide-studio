import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("http://127.0.0.1:5190");
  await expect(page.locator(".save-indicator")).toHaveText("저장됨");
});

test("direct API, ribbon, undo and PPTX agree on text and distribution", async ({
  page,
}, info) => {
  const data = await page.evaluate(async () => {
    const { createSlideApi } = await import("/src/api/index.ts");
    const { blankDeck, newSlide } = await import("/src/model.ts");
    const { saveAutosave } = await import("/src/storage.ts");
    const { exportPptx, importPptx } = await import("/src/io.ts");
    const { describe } = await import("/src/api/layout.tsx");
    const slide = newSlide();
    const slideId = slide.id;
    let deck = { ...blankDeck(), slides: [slide] },
      previous,
      revision = 0;
    const api = createSlideApi(
      {
        read: () => ({
          deck,
          previous,
          activeId: slideId,
          selected: [],
          viewEpoch: revision,
          revision,
          busy: false,
        }),
        commit: (base, next) => {
          previous = base;
          deck = next;
          revision++;
        },
        undo: () => {
          deck = previous;
          revision++;
        },
        review: () => {},
      },
      true,
    );
    const { documentId } = api.call("office_get_context", {});
    const apply = (...operations: any[]) => {
      const { viewId } = api.call("office_get_view", { documentId });
      const { targetId, baseRevision } = api.call("office_resolve_target", {
        documentId,
        slideId,
        viewId,
        role: "target",
      });
      const review = api.call("office_plan_edits", {
        documentId,
        viewId,
        targetId,
        baseRevision,
        operations,
      });
      if (review.error || !api.approve(review.planId))
        throw Error(JSON.stringify(review));
      const result = api.call("office_commit_plan", {
        requestId: crypto.randomUUID(),
        planId: review.planId,
        hunkIds: [review.hunks[0].hunkId],
      });
      if (!result.applied) throw Error(JSON.stringify(result));
      return result;
    };
    const text = "분기별 실적";
    apply(
      {
        op: "slides.addText",
        slideId,
        text,
        fontSizePt: 24,
        xPt: 45,
        yPt: 45,
        widthPt: 440,
        heightPt: 70,
      },
      ...[100, 200, 300].map((yPt) => ({
        op: "slides.addShape",
        slideId,
        shape: "rect",
        fill: "#1166CC",
        xPt: 640,
        yPt,
        widthPt: 180,
        heightPt: 54,
      })),
    );
    const [shapeId, ...shapeIds] = deck.slides[0].elements.map((e) => e.id);
    await saveAutosave(deck);
    apply({
      op: "slides.formatRuns",
      slideId,
      shapeId,
      expectedText: text,
      range: "all",
      fontSizePt: 32,
    });
    apply({
      op: "slides.setBounds",
      slideId,
      shapeId: shapeIds[1],
      xPt: 640,
      yPt: 215,
      widthPt: 180,
      heightPt: 54,
    });
    const inspect = (d: any) =>
      d.slides[0].elements.map((e: any) => {
        const { text, fontSizePt, xPt, yPt, widthPt, heightPt, fill } =
          describe(e);
        return {
          text,
          xPt,
          yPt,
          widthPt,
          heightPt,
          fontSizePt: e.type === "text" ? fontSizePt : undefined,
          fill: e.type === "shape" ? fill.toUpperCase() : undefined,
        };
      });
    const moved = inspect(deck);
    const { changeId } = apply({
      op: "slides.distribute",
      slideId,
      shapeIds,
      axis: "vertical",
    });
    const aligned = inspect(deck);
    const undo = api.call("office_undo_change", {
      documentId,
      changeId,
      requestId: "undo",
    });
    const reopened = inspect((await importPptx(await exportPptx(deck))).deck);
    return {
      shapeId,
      shapeIds,
      moved,
      aligned,
      undo,
      afterUndo: inspect(deck),
      reopened,
    };
  });
  expect(data.undo.applied).toBeTruthy();
  expect(data.afterUndo).toEqual(data.moved);
  expect(data.aligned.map((e) => e.yPt)).toEqual([45, 100, 200, 300]);
  expect(data.reopened).toEqual(data.moved);
  await page.reload();
  const item = (id: string) => page.locator('[data-element-id="' + id + '"]');
  const [a, b, c] = data.shapeIds;
  await item(data.shapeId).click();
  const size = page.getByLabel("글자 크기", { exact: true });
  await size.fill("32");
  await size.press("Enter");
  await item(b).click();
  for (let i = 0; i < 20; i++) await page.keyboard.press("ArrowDown");
  const read = async () =>
    page.evaluate(async () => {
      const { loadAutosave } = await import("/src/storage.ts");
      const { describe } = await import("/src/api/layout.tsx");
      return (await loadAutosave()).slides[0].elements.map((e: any) => {
        const { text, fontSizePt, xPt, yPt, widthPt, heightPt, fill } =
          describe(e);
        return {
          text,
          xPt,
          yPt,
          widthPt,
          heightPt,
          fontSizePt: e.type === "text" ? fontSizePt : undefined,
          fill: e.type === "shape" ? fill.toUpperCase() : undefined,
        };
      });
    });
  await expect.poll(read).toEqual(data.moved);
  await item(a).click({ modifiers: ["ControlOrMeta"] });
  await item(c).click({ modifiers: ["ControlOrMeta"] });
  await page.locator("#object-align-trigger").click();
  await page.getByText("세로 간격 동일하게", { exact: true }).click();
  await expect.poll(read).toEqual(data.aligned);
  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(read).toEqual(data.afterUndo);
  const canvas = page.getByTestId("slide-canvas");
  const box = (await canvas.boundingBox())!;
  for (const [i, id] of [data.shapeId, a, b, c].entries()) {
    const rect = (await item(id).boundingBox())!;
    const expected = data.afterUndo[i];
    expect(
      Math.abs(rect.y - box.y - (expected.yPt * box.width) / 960),
    ).toBeLessThan(2);
  }
  await canvas.screenshot({ path: info.outputPath("ribbon.png") });
});

test("parser, visibility, grouped and locked objects, stale review and atomic edits", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const { createSlideApi } = await import("/src/api/index.ts");
    const { blankDeck, newSlide, element } = await import("/src/model.ts");
    const slide = newSlide(),
      slideId = slide.id;
    const create = (id: string, props = {}) =>
      element("text", { id, text: "A", ...props });
    slide.elements = [
      create("a"),
      create("b", { x: 600 }),
      create("locked", { locked: true }),
      create("group", { groups: ["g"] }),
      create("invisible", { hidden: true }),
      create("rich", {
        text: "AB",
        paragraphs: [{ runs: [{ text: "A" }, { text: "B", bold: true }] }],
      }),
    ];
    const initial = { ...blankDeck(), slides: [slide] };
    let deck = initial,
      revision = 1,
      viewEpoch = 1,
      busy = false,
      previous;
    const api = createSlideApi(
      {
        read: () => ({
          deck,
          previous,
          revision,
          activeId: slideId,
          selected: ["a"],
          viewEpoch,
          busy,
        }),
        commit: (base, next) => {
          previous = base;
          deck = next;
          revision++;
        },
        undo: () => {},
        review: () => {},
      },
      true,
    );
    const { viewId, documentId } = api.call("office_get_context", {});
    const bind = (role: string) => {
      const { targetId, baseRevision } = api.call("office_resolve_target", {
        documentId,
        viewId,
        slideId,
        role,
      });
      return { documentId, viewId, targetId, baseRevision };
    };
    const replace = {
      op: "slides.replaceText",
      slideId,
      shapeId: "a",
      expectedText: "A",
      text: "참조 Example",
    };
    const denied = api.call("office_plan_edits", {
      ...bind("reference"),
      operations: [replace],
    });
    const scope = bind("target");
    const visible = api
      .call("office_read_document", scope)
      .elements.map((e) => e.shapeId);
    const plan = (...operations: any[]) =>
      api.call("office_plan_edits", { ...scope, operations });
    const failures = [
      denied,
      plan({ ...replace, extra: 1 }),
      plan({ ...replace, expectedText: "B" }),
      plan({ ...replace, text: "A" }),
      plan({ ...replace, slideId: "other" }),
      plan(replace, { ...replace, shapeId: "locked" }),
      plan({ ...replace, shapeId: "group" }),
      plan({ ...replace, shapeId: "rich", expectedText: "AB" }),
      plan({ ...replace, shapeId: "invisible" }),
      plan(...Array(51).fill(replace)),
    ].map((r) => r.error);
    const rejected = plan(replace);
    api.reject();
    failures.push(
      api.call("office_get_diff", { planId: rejected.planId }).error,
    );
    const review = plan(
      replace,
      {
        op: "slides.align",
        slideId,
        shapeIds: ["b"],
        referenceShapeId: "a",
        edge: "left",
      },
      { op: "slides.insertSlide", slideId, layout: "blank" },
    );
    if (!api.approve(review.planId)) throw Error(JSON.stringify(review));
    const args = {
      planId: review.planId,
      requestId: "r",
      hunkIds: [review.hunks[0].hunkId],
    };
    const commit = (a = args) => api.call("office_commit_plan", a);
    busy = true;
    failures.push(commit().error);
    busy = false;
    failures.push(commit({ ...args, hunkIds: ["bad"] }).error);
    const untouched =
      revision === 1 && deck === initial && slide.elements[0].text === "A";
    const applied = commit();
    const later = { ...replace, expectedText: replace.text, text: "no" };
    const p = api.call("office_plan_edits", {
      ...bind("target"),
      operations: [later],
    });
    api.approve(p.planId);
    revision++;
    failures.push(
      commit({
        requestId: "late",
        planId: p.planId,
        hunkIds: [p.hunks[0].hunkId],
      }).error,
    );
    return {
      untouched,
      visible,
      applied,
      failures,
      slides: deck.slides.length,
      text: deck.slides[0].elements[0].text,
      x: deck.slides[0].elements[1].x,
    };
  });
  expect(result).toMatchObject({
    untouched: true,
    visible: ["a", "b", "locked", "group", "rich"],
    applied: { applied: true, revision: 2 },
    slides: 2,
    text: "참조 Example",
    x: 100,
    failures: [
      "ACCESS_DENIED",
      "INVALID_ARGUMENT",
      "TEXT_MISMATCH",
      "NO_CHANGES",
      "WRONG_SLIDE",
      "LOCKED_OR_GROUPED",
      "LOCKED_OR_GROUPED",
      "RICH_TEXT_UNSUPPORTED",
      "TARGET_NOT_FOUND",
      "INVALID_ARGUMENT",
      "PLAN_NOT_FOUND",
      "EDITOR_BUSY",
      "INVALID_HUNKS",
      "REVISION_CONFLICT",
    ],
  });
});

test("automatic height, overlap, overflow, dynamic fields and expiry use a read-only preview", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const { element, blankDeck, newSlide } = await import("/src/model.ts");
    const { createSlideApi } = await import("/src/api/index.ts");
    const { resolveDeckFields } = await import("/src/insert-fields.ts");
    const slide = newSlide();
    const slideId = slide.id;
    const title = element("text", {
      x: 60,
      y: 50,
      width: 230,
      height: 24,
      fontSize: 16,
      wrap: true,
      autoHeight: true,
      text: "A",
    });
    const box = element("shape", { x: 60, y: 99, width: 140, height: 14 });
    const field = element("text", {
      field: "slideNumber",
      text: "untouched",
      x: 700,
    });
    slide.elements = [title, box, field];
    const deck = {
      ...blankDeck(),
      slides: [{ ...newSlide(), hidden: true }, slide],
    };
    const api = createSlideApi(
      {
        read: () => ({
          deck,
          display: resolveDeckFields(deck),
          selected: [],
          activeId: slideId,
          revision: 1,
          viewEpoch: 1,
          busy: false,
        }),
        commit: () => {
          throw Error("unexpected commit");
        },
        undo: () => {},
        review: () => {},
      },
      true,
    );
    const { documentId, viewId, ordinal, visibleOrdinal } = api.call(
      "office_get_context",
      {},
    );
    const { targetId, baseRevision } = api.call("office_resolve_target", {
      documentId,
      viewId,
      slideId,
      role: "target",
    });
    const scope = { documentId, viewId, targetId, baseRevision };
    const read = api.call("office_read_document", scope);
    const format = {
      op: "slides.formatRuns",
      slideId,
      shapeId: title.id,
      expectedText: "A",
      range: "all",
      fontSizePt: 48,
    };
    await document.fonts.ready;
    const invalid = api.call("office_plan_edits", {
      ...scope,
      operations: [{ ...format, shapeId: field.id, expectedText: "untouched" }],
    });
    const review = api.call("office_plan_edits", {
      ...scope,
      operations: [
        format,
        {
          op: "slides.addText",
          slideId,
          xPt: 360,
          yPt: 225,
          widthPt: 120,
          heightPt: 15,
          fontSizePt: 48,
          text: "텍스트 넘침 확인",
        },
      ],
    });
    if (review.error) throw Error(review.error);
    const { planId, checks, hunks } = review;
    const now = Date.now;
    try {
      Date.now = () => now() + 301000;
      return {
        ordinal,
        visibleOrdinal,
        field: read.elements[2],
        original: field.text,
        invalid: invalid.error,
        checks,
        before: title.height,
        height: hunks[0].changes[0].after.heightPt,
        expired: api.call("office_get_diff", { planId }).error,
        target: api.call("office_read_document", scope).error,
        approve: api.approve(planId),
      };
    } finally {
      Date.now = now;
    }
  });
  expect(result).toMatchObject({
    ordinal: 2,
    visibleOrdinal: 1,
    field: { field: "slideNumber", text: "2" },
    original: "untouched",
    invalid: "UNSUPPORTED_OPERATION",
    before: 24,
    expired: "PLAN_EXPIRED",
    target: "TARGET_EXPIRED",
    approve: false,
  });
  expect(result.height).toBeGreaterThan(36);
  expect(result.checks[0]).toMatchObject({
    newOverlap: true,
    heightPt: result.height,
  });
  expect(result.checks[1].textOverflow).toBe("warning");
});

test("insertion positions and distribution scope mirror the editor", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const { blankDeck, newSlide, element } = await import("/src/model.ts");
    const { planEdits } = await import("/src/api/edit.ts");
    const { arrangeElements } = await import("/src/object-arrange.ts");
    const slide = newSlide();
    const slideId = slide.id;
    slide.elements = [100, 260, 500].map((x) =>
      element("shape", { x, width: 80, height: 40 }),
    );
    const shapeIds = slide.elements.map((e) => e.id);
    const deck = { ...blankDeck(), slides: [slide] };
    const { inserted, next } = planEdits(deck, slideId, [
      {
        op: "slides.insertSlide",
        position: "before",
        slideId,
        layout: "blank",
      },
      {
        op: "slides.insertSlide",
        position: "after",
        slideId,
        layout: "content",
      },
      {
        op: "slides.distribute",
        slideId,
        shapeIds,
        axis: "horizontal",
        keepEndpoints: false,
      },
    ]);
    const expected = arrangeElements(
      slide.elements,
      shapeIds,
      "horizontal",
      deck.width,
      deck.height,
      "slide",
    );
    return {
      order: next.slides.map((s) => s.id),
      ids: [inserted[0].slideId, slideId, inserted[1].slideId],
      actual: next.slides[1].elements,
      expected,
      original: slide.elements.map((e) => e.x),
    };
  });
  expect(result.order).toEqual(result.ids);
  expect(result.actual).toEqual(result.expected);
  expect(result.original).toEqual([100, 260, 500]);
});
