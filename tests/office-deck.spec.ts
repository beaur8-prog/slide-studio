import { test, expect } from "@playwright/test";
import { DraftQueue, guardVersion } from "../src/api/common";

test.beforeEach(async ({ page }) => {
  await page.goto("http://127.0.0.1:5190");
  await expect(page.locator(".save-indicator")).toHaveText("저장됨");
});
test("visible deck pagination, chart/table evidence, styles, revision and presenter isolation", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const { createSlideApi } = await import("/src/api/index.ts");
    const { newSlide, blankDeck, element } = await import("/src/model.ts");
    const { createTable } = await import("/src/table.ts");
    const { createEditableChart } = await import("/src/chart-editing.ts");
    const a = newSlide(),
      b = newSlide(),
      c = newSlide(),
      deck = { ...blankDeck(), slides: [a, b, c] };
    b.hidden = true;
    b.elements = [element("text", { text: "secret slide" })];
    a.notes = "secret notes";
    const table = element("table", {
      table: {
        ...createTable(2, 2),
        cells: [
          ["단위", "EUR"],
          ['1,"2"', "=A4"],
        ],
      },
    });
    const chart = await createEditableChart(
      {
        kind: "column",
        title: "Sales",
        seriesName: "Q2",
        data: [
          { label: "May", value: 720 },
          { label: "June", value: 310 },
        ],
        color: "#123456",
        textColor: "#122233",
        fontFamily: "Arial",
      },
      deck,
    );
    a.elements = [
      element("text", { text: "Hello World", fontFamily: "Arial" }),
      element("text", { text: "secret field", hidden: true }),
      table,
      chart,
    ];
    c.elements = [element("text", { text: "한국어".repeat(12000) + "🎯끝" })];
    let revision = 7;
    const api = createSlideApi(
      {
        read: () => ({
          deck,
          revision,
          activeId: a.id,
          presentingId: c.id,
          viewEpoch: 2,
          selected: [],
          busy: false,
        }),
        commit() {
          throw Error();
        },
        undo() {
          throw Error();
        },
        review() {},
      },
      false,
    );
    const { documentId } = api;
    const call = (name, args = {}) =>
      api.call("office_" + name, { documentId, ...args });
    let offset = 0,
      charOffset = 0,
      md = "",
      pages = 0;
    do {
      const v = call("extract_markdown", {
        offset,
        charOffset,
        baseRevision: 7,
      });
      if (v.error) throw Error(v.error);
      md += v.markdown;
      offset = v.nextOffset;
      charOffset = v.nextCharOffset;
      pages++;
    } while (offset !== null && pages < 6);
    const read = call("read_document", { scope: "range", from: 2, to: 3 });
    const data = {
      hiddenImage: (
        await api.request("office_render_slide", { documentId, ordinal: 2 })
      ).error,
      context: call("get_context"),
      titles: call("get_outline").slides.map((x) => x.ordinal),
      pages,
      secret: md.includes("secret"),
      long: md.includes(c.elements[0].text),
      table: call("extract_table", { ordinal: 1, shapeId: table.id }).csv,
      chart: call("extract_table", { ordinal: 1, shapeId: chart.id }).csv,
      find: call("search", { query: "jUNE" }).hits[0]?.ordinal,
      read: read.slides.map((x) => x.ordinal),
      style: call("get_style_profile").fonts,
      quality: call("check_quality", { limit: 1 }).nextOffset,
    };
    revision++;
    return {
      ...data,
      stale: call("extract_markdown", { baseRevision: 7 }).error,
    };
  });
  expect(result).toMatchObject({
    hiddenImage: "TARGET_NOT_FOUND",
    context: { ambiguousView: true, presentingOrdinal: 3 },
    titles: [1, 3],
    secret: false,
    long: true,
    find: 1,
    read: [3],
    quality: 1,
    stale: "REVISION_CONFLICT",
  });
  expect(result.pages).toBeGreaterThan(1);
  expect(result.table).toContain('"1,""2""","\'=A4"');
  expect(result.chart).toContain("720");
  expect(result.style[0].value).toBe("Arial");
});

for (const length of [1, 10, 30]) {
  test(
    "draft SDK " + length + " slides, revise, cancel, approve, reopen and undo",
    async ({ page }) => {
      const result = await page.evaluate(async (length) => {
        const { createSlideApi } = await import("/src/api/index.ts");
        const { newSlide, blankDeck, element } = await import("/src/model.ts");
        const { importPptx, exportPptx } = await import("/src/io.ts");
        const a = newSlide();
        a.elements = [
          element("text", {
            text: "do not copy",
            color: "#112266",
            fontFamily: "Georgia",
          }),
        ];
        let deck = { ...blankDeck(), slides: [a] },
          previous,
          revision = 0;
        const api = createSlideApi(
          {
            read: () => ({
              deck,
              previous,
              activeId: a.id,
              revision,
              viewEpoch: 0,
              selected: [],
              busy: false,
            }),
            commit(base, next) {
              previous = base;
              deck = next;
              revision++;
            },
            undo() {
              deck = previous;
              revision++;
            },
            review() {},
          },
          true,
        );
        const { documentId } = api;
        const call = (name, args = {}) => api.call("office_" + name, args);
        function start(mode = "step") {
          const { viewId } = call("get_context");
          const { targetId, baseRevision } = call("resolve_target", {
            documentId,
            viewId,
            slideId: a.id,
            role: "target",
          });
          return call("start_job", {
            documentId,
            viewId,
            targetId,
            baseRevision,
            mode,
            slides: Array.from({ length }, (_, i) => ({
              title: "Test " + i,
              body: "EUR 750",
              sourceOrdinal: 1,
              ...(i === 1
                ? {
                    chart: {
                      kind: "column",
                      data: [
                        { label: "Q1", value: 700 },
                        { label: "Q2", value: 750 },
                      ],
                    },
                  }
                : i === 2
                  ? {
                      table: [
                        ["Unit", "Amount"],
                        ["EUR", "750"],
                      ],
                    }
                  : {}),
            })),
          });
        }
        const ctl = (v, action, extra = {}) =>
          call("control_job", {
            documentId,
            jobId: v.jobId,
            version: v.version,
            action,
            ...extra,
          });
        const temp = start("live");
        if (length > 1) {
          const paused = ctl(temp, "pause");
          if (paused.completed !== 1) throw Error("pause");
          const resumed = ctl(paused, "resume");
          if (resumed.completed !== 2) throw Error("resume");
        }
        call("cancel_job", { documentId, jobId: temp.jobId });
        await new Promise((r) => setTimeout(r, 330));
        const cancelled = call("get_job", {
          documentId,
          jobId: temp.jobId,
        }).error;
        const partial = start();
        const short = ctl(partial, "review");
        api.approve(short.planId);
        call("cancel_job", { documentId, jobId: partial.jobId });
        const expired = call("get_diff", { planId: short.planId }).error;
        const t = performance.now();
        let job = start();
        const before = job;
        job = ctl(job, "revise", {
          index: 1,
          slide: { title: "Revised", body: "EUR 750", sourceOrdinal: 1 },
        });
        const stale = ctl(before, "step").error;
        while (job.state === "paused") job = ctl(job, "step");
        if (job.state !== "ready") throw Error(JSON.stringify(job));
        const elapsed = performance.now() - t;
        const review = ctl(job, "review");
        if (!api.approve(review.planId))
          throw Error(JSON.stringify(review).slice(0, 120));
        const result = call("commit_plan", {
          planId: review.planId,
          hunkIds: [review.hunks[0].hunkId],
          requestId: "one",
        });
        const reopened = (await importPptx(await exportPptx(deck))).deck;
        const content = reopened.slides[1].elements
          .map((e) => e.text)
          .join(" ");
        const font = deck.slides[1].elements[0].fontFamily;
        const table =
          length > 2
            ? reopened.slides[3].elements.some(
                (e) => e.table?.cells[1][1] === "750",
              )
            : true;
        call("undo_change", {
          documentId,
          changeId: result.changeId,
          requestId: "two",
        });
        const conflict = start();
        revision++;
        return {
          elapsed,
          content,
          font,
          table,
          count: reopened.slides.length,
          undo: deck.slides.length,
          expired,
          cancelled,
          stale,
          conflict: ctl(conflict, "review").error,
        };
      }, length);
      console.log(length, "drafts ms", Math.round(result.elapsed));
      expect(result).toMatchObject({
        font: "Georgia",
        table: true,
        count: length + 1,
        undo: 1,
        expired: "PLAN_NOT_FOUND",
        cancelled: "JOB_NOT_FOUND",
        stale: "STALE_PREVIEW",
        conflict: "REVISION_CONFLICT",
      });
      expect(result.content).toContain("Revised");
      expect(result.content).not.toContain("do not copy");
    },
  );
}
test("host SDK pagination and direct API preserve matching editable PPTX text", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const { SlideDraft, readMarkdown } = await import("/mcp/sdk.ts");
    const { createSlideApi } = await import("/src/api/index.ts");
    const { newSlide, blankDeck, element } = await import("/src/model.ts");
    const { importPptx, exportPptx } = await import("/src/io.ts");
    const { default: PptxGenJS } = await import(
      "/node_modules/.vite/deps/pptxgenjs.js"
    );
    const first = newSlide();
    first.elements = [
      element("text", { text: "Sample", fontFamily: "Georgia", fontSize: 38 }),
    ];
    const base = { ...blankDeck(), slides: [first] };
    let deck = base,
      previous,
      revision = 0;
    const api = createSlideApi(
      {
        read: () => ({
          deck,
          previous,
          activeId: first.id,
          revision,
          viewEpoch: 0,
          busy: false,
          selected: [],
        }),
        commit(a, b) {
          previous = a;
          deck = b;
          revision++;
        },
        review() {},
        undo() {},
      },
      true,
    );
    const call = async (name, args) => api.call(name, args);
    const { documentId } = api;
    const { viewId } = await call("office_get_context", {});
    const bind = await call("office_resolve_target", {
      documentId,
      viewId,
      slideId: first.id,
      role: "target",
    });
    const { targetId, baseRevision } = bind;
    const content = { title: "분기 매출", body: "EUR 750" };
    const job = await new SlideDraft()
      .add(content)
      .add({ ...content, sourceOrdinal: 1 })
      .preview(call, { documentId, viewId, targetId, baseRevision }, "step");
    const ref = { documentId, jobId: job.jobId };
    const ready = await call("office_control_job", {
      ...ref,
      version: job.version,
      action: "step",
    });
    const review = await call("office_control_job", {
      ...ref,
      version: ready.version,
      action: "review",
    });
    if (!api.approve(review.planId)) throw Error("approval failed");
    await call("office_commit_plan", {
      planId: review.planId,
      hunkIds: [review.hunks[0].hunkId],
      requestId: "commit",
    });
    let md = "";
    for await (const chunk of readMarkdown(call, documentId, revision))
      md += chunk;
    const checks = await call("office_check_quality", { documentId });
    const pptx = new PptxGenJS();
    pptx.layout = "LAYOUT_WIDE";
    const slide = pptx.addSlide();
    slide.addText(content.title, { x: 1, y: 0.6, w: 11, h: 1.5, fontSize: 33 });
    slide.addText(content.body, { x: 1, y: 2.4, w: 11, h: 4, fontSize: 21 });
    const generated = await importPptx(
      await pptx.write({ outputType: "arraybuffer" }),
    );
    const { planEdits } = await import("/src/api/edit.ts");
    const blank = newSlide();
    const direct = planEdits(
      { ...base, slides: [blank] },
      blank.id,
      [content.title, content.body].map((text, i) => ({
        op: "slides.addText",
        slideId: blank.id,
        text,
        fontSizePt: i ? 21 : 33,
        xPt: 72,
        yPt: i ? 172 : 43,
        widthPt: 800,
        heightPt: 100,
      })),
    );
    const texts = (s) => s.elements.map((e) => e.text).filter(Boolean);
    const saved = await importPptx(await exportPptx(deck));
    return {
      md,
      pptx: texts(generated.deck.slides[0]),
      direct: texts(direct.next.slides[0]),
      draft: texts(saved.deck.slides[1]),
      styled: texts(saved.deck.slides[2]),
      font: deck.slides[2].elements[0].fontFamily,
      duplicate: checks.slides[2].duplicateTitle,
    };
  });
  for (const k of ["pptx", "direct", "draft", "styled"])
    expect(result[k]).toEqual(["분기 매출", "EUR 750"]);
  expect(result.font).toBe("Georgia");
  expect(result.duplicate).toBe(true);
  expect(result.md).toContain("EUR 750");
});
test("shared contract rejects changed paragraph and recalculated cell generations", () => {
  for (const id of ["paragraph:1", "sheet-A!B5"]) {
    const queue = new DraftQueue(
      "id",
      [id],
      (value) => ({ source: value }),
      () => {},
    );
    queue.run();
    expect(queue.completed[0].source).toBe(id);
    expect(() =>
      guardVersion(id, 2, { documentId: id, baseRevision: 1 }),
    ).toThrow("REVISION_CONFLICT");
    expect(() => guardVersion(id, 2, { documentId: "other" })).toThrow(
      "DOCUMENT_GONE",
    );
    queue.cancel();
    expect(queue.completed).toHaveLength(0);
  }
});
