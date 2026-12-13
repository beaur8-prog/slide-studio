import type { Deck } from "../types";
import type { z } from "zod";
import { uid } from "../model";
import { sameDocument } from "../document-changes";
import { pixelsToPoints as pt } from "../font-units";
import { isElementHidden } from "../layers";
import { schemas, operations, type Tool } from "./contract";
import { planEdits, OfficeError, check } from "./edit";
import { describe, measure } from "./layout";
import { readDeck } from "./reading";
import { renderSlide } from "./render";
import {
  guardVersion,
  DraftQueue,
  RequestHistory,
  validateReview,
} from "./common";
import {
  composeSlide,
  validateBlock,
  draftPlan,
  type Draft,
  type Preview,
} from "./draft";
import type { DraftBlock } from "./contract";
import { createDeck, type CreationFrame } from "./create";

type Command = {
  [K in Tool]: { name: K; args: z.infer<(typeof schemas)[K]> };
}[Tool];
export type EditorSnapshot = {
  deck: Deck;
  display?: Deck;
  activeId: string;
  presentingId?: string;
  focused?: boolean;
  lastFocus?: number;
  lastSelection?: number;
  previewIndex?: number;
  selected: string[];
  viewEpoch: number;
  busy: boolean;
  previous?: Deck;
  revision: number;
};
type Editor = {
  read: () => EditorSnapshot;
  commit: (base: Deck, next: Deck) => void;
  undo: () => void;
  review: (value?: Review) => void;
  preview?: (value?: Preview) => void;
};
type Plan = ReturnType<typeof planEdits>;
export type Review = {
  planId: string;
  hunks: {
    hunkId: string;
    changes: Plan["changes"];
    inserted: Plan["inserted"];
  }[];
  checks: Plan["checks"];
  approved: boolean;
  applied: false;
  baseRevision: number;
};
export type Answer = Record<string, unknown>;
const lifetime = 5 * 60_000;

// One session is one explicit user grant for one editor document. No dynamic
// dispatch to the foreground window. Handles never survive a reconnect.
export function createSlideApi(editor: Editor, edit: boolean) {
  const documentId = uid(),
    windowId = uid();
  let creation: AbortController | undefined;
  let consumed = false;
  let target:
    | {
        targetId: string;
        viewId: string;
        revision: number;
        slideId: string;
        writable: boolean;
        until: number;
      }
    | undefined;
  let pending:
    | { review: Review; plan: Plan; base: Deck; viewId: string; until: number }
    | undefined;
  let change: { id: string; before: Deck; revision: number } | undefined;
  const replies = new RequestHistory<Answer>();
  let job:
    | {
        queue: DraftQueue<DraftBlock, Draft>;
        base: Deck;
        revision: number;
        viewId: string;
        anchor: string;
        follow: boolean;
      }
    | undefined;
  function clearJob() {
    const prev = job;
    job = undefined;
    if (prev) {
      prev.queue.cancel();
      editor.preview?.();
    }
  }
  function publish() {
    if (!job) return;
    const { queue: q, base, follow } = job;
    editor.preview?.({
      jobId: q.id,
      state: q.state,
      version: q.version,
      total: q.total,
      slides: q.completed.map((x) => x.slide),
      width: base.width,
      height: base.height,
      follow,
    });
  }
  const invalidate = () => {
    if (job?.queue.state === "review") clearJob();
    pending = undefined;
    editor.review();
  };
  function current() {
    const s = editor.read();
    return { ...s, viewId: windowId + "-" + s.viewEpoch };
  }
  function validate(planId: string) {
    const s = current(),
      p = pending;
    validateReview(p, planId, { ...s, document: s.deck });
    return p!;
  }
  function approve(planId: string) {
    try {
      const p = validate(planId);
      p.review = { ...p.review, approved: true };
      editor.review(p.review);
      return true;
    } catch {
      invalidate();
      return false;
    }
  }
  function reviewPlan(plan: Plan, s: ReturnType<typeof current>) {
    const review: Review = {
      planId: uid(),
      baseRevision: s.revision,
      hunks: [
        { hunkId: uid(), changes: plan.changes, inserted: plan.inserted },
      ],
      checks: plan.checks,
      approved: false,
      applied: false,
    };
    check(JSON.stringify(review).length <= 250000, "LIMIT_EXCEEDED");
    pending = {
      review,
      plan,
      base: s.deck,
      viewId: s.viewId,
      until: Date.now() + lifetime,
    };
    editor.review(review);
    return review;
  }
  function execute(tool: Tool, raw: unknown): Answer {
    check(
      Object.hasOwn(schemas, tool) && tool !== "office_create_presentation",
      "UNSUPPORTED_OPERATION",
    );
    check(!creation, "EDITOR_BUSY");
    const parsed = schemas[tool].safeParse(raw);
    check(parsed.success, "INVALID_ARGUMENT");
    // The schema for the same discriminant validated the payload above.
    const { name, args } = { name: tool, args: parsed.data } as Command;
    const s = current();
    const { revision } = s;
    const summary = {
      documentId,
      windowId,
      name: s.deck.name,
      revision,
      appKind: "slides",
      totalSlides: s.deck.slides.length,
      focused: s.focused,
      lastFocus: s.lastFocus,
      lastSelection: s.lastSelection,
      editorSlideId: s.activeId,
      editorOrdinal: s.deck.slides.findIndex((x) => x.id === s.activeId) + 1,
      selectedCount: s.selected.length,
      draft: job
        ? {
            jobId: job.queue.id,
            version: job.queue.version,
            viewing: s.previewIndex,
          }
        : undefined,
      presentingSlideId: s.presentingId,
      presentingOrdinal: s.presentingId
        ? s.deck.slides.findIndex((x) => x.id === s.presentingId) + 1
        : undefined,
      ambiguousView: !!s.presentingId && s.presentingId !== s.activeId,
    };
    if (name === "office_list_documents") return { documents: [summary] };
    if (name === "office_connect_document") return summary;
    if (name === "office_get_context" && args.nameHint)
      check(
        s.deck.name.toLowerCase().includes(args.nameHint.toLowerCase()),
        "DOCUMENT_GONE",
      );
    if ("documentId" in args && args.documentId !== undefined)
      guardVersion(documentId, revision, {
        documentId: args.documentId,
        baseRevision: "baseRevision" in args ? args.baseRevision : undefined,
      });
    if (name === "office_get_capabilities")
      return {
        apiVersion: "1.1",
        ...summary,
        permissions: edit
          ? ["read", "view", "layout", "edit"]
          : ["read", "view", "layout"],
        operations: edit ? operations : [],
        scope: "visibleDeck",
        editScope: "currentSlide",
        readFormats: ["structured", "markdown", "csv", "jpeg"],
        maxDraftSlides: 30,
        units: "pt",
        maxOperations: 50,
        reviewMode: "required",
        newPresentation: edit
          ? {
              tool: "office_create_presentation",
              reviewMode: "none",
              scope: "newBlankWindow",
              maxSlides: 30,
              autoSaveFile: false,
            }
          : false,
      };
    if (
      name === "office_get_outline" ||
      name === "office_search" ||
      name === "office_extract_markdown" ||
      name === "office_extract_table" ||
      name === "office_get_style_profile" ||
      name === "office_check_quality" ||
      (name === "office_read_document" && args.scope)
    ) {
      return { ...summary, ...readDeck(s.display ?? s.deck, name, args) };
    }
    if (name === "office_render_slide") throw new OfficeError("ASYNC_REQUIRED");
    if (
      name === "office_get_job" ||
      name === "office_control_job" ||
      name === "office_cancel_job"
    ) {
      check(edit, "ACCESS_DENIED");
      check(job && job.queue.id === args.jobId, "JOB_NOT_FOUND");
      const q = job.queue;
      if (name === "office_cancel_job") {
        if (q.state === "review") invalidate();
        else clearJob();
        return { jobId: q.id, state: "cancelled" };
      }
      if (name === "office_control_job") {
        check(q.version === args.version, "STALE_PREVIEW");
        switch (args.action) {
          case "pause":
            q.pause();
            break;
          case "resume":
            q.run();
            break;
          case "step":
            q.run(true);
            break;
          case "revise":
            check(args.slide && args.index, "INVALID_ARGUMENT");
            q.replace(args.index, args.slide);
            break;
          case "review": {
            check(!s.busy, "EDITOR_BUSY");
            check(
              job.base === s.deck && job.revision === revision,
              "REVISION_CONFLICT",
            );
            check(
              job.viewId === s.viewId && s.activeId === job.anchor,
              "VIEW_STALE",
            );
            check(q.state === "paused" || q.state === "ready", "JOB_STATE");
            const review = reviewPlan(
              draftPlan(job.base, job.anchor, q.completed),
              s,
            );
            q.review();
            return review;
          }
        }
      }
      return {
        jobId: q.id,
        version: q.version,
        state: q.state,
        completed: q.completed.length,
        viewing: s.previewIndex,
        total: q.total,
        conflict: job.base !== s.deck || job.viewId !== s.viewId,
        slides: q.completed.map((d, i) => ({
          index: i + 1,
          title: d.slide.elements[0]?.text,
          checks: d.checks,
        })),
      };
    }
    if (name === "office_commit_plan" || name === "office_undo_change") {
      check(edit, "ACCESS_DENIED");
      const signature = JSON.stringify([name, args]);
      const prior = replies.lookup(args.requestId, signature);
      if (prior) return prior;
      check(!s.busy, "EDITOR_BUSY");
      let result: Answer;
      if (name === "office_commit_plan") {
        const p = validate(args.planId);
        check(p.review.approved, "REVIEW_REQUIRED");
        check(
          args.hunkIds.length === 1 &&
            p.review.hunks[0].hunkId === args.hunkIds[0],
          "INVALID_HUNKS",
        );
        editor.commit(s.deck, p.plan.next);
        const applied = current();
        check(
          sameDocument(applied.deck, p.plan.next) &&
            applied.previous === s.deck,
          "COMMIT_FAILED",
        );
        change = { id: uid(), before: s.deck, revision: applied.revision };
        result = {
          documentId,
          changeId: change.id,
          revision: applied.revision,
          applied: true,
          fileSaved: false,
          recoverySaved: false,
        };
      } else {
        check(
          change &&
            change.id === args.changeId &&
            change.revision === revision &&
            change.before === s.previous,
          "UNDO_BLOCKED",
        );
        editor.undo();
        const restored = current();
        check(sameDocument(restored.deck, change.before), "UNDO_BLOCKED");
        result = {
          documentId,
          undone: change.id,
          revision: restored.revision,
          applied: true,
          fileSaved: false,
        };
        change = undefined;
      }
      invalidate();
      replies.remember(args.requestId, signature, result);
      return result;
    }
    if (name === "office_get_diff") return validate(args.planId).review;
    // Display values (e.g. automatic date and page number) are for reading only.
    const shown = s.display ?? s.deck;
    const slide = shown.slides.find((sl) => sl.id === s.activeId);
    check(slide && !slide.hidden, "VIEW_UNAVAILABLE");
    const visible = slide.elements.filter((e) => !isElementHidden(e));
    const info = {
      ...summary,
      viewId: s.viewId,
      slideId: slide.id,
      ordinal: shown.slides.indexOf(slide) + 1,
      visibleOrdinal:
        shown.slides.filter((sl) => !sl.hidden).indexOf(slide) + 1,
      widthPt: pt(s.deck.width),
      heightPt: pt(s.deck.height),
      selectedShapeIds: s.selected.filter((id) =>
        visible.some((e) => e.id === id),
      ),
      busy: s.busy,
    };
    if (name === "office_get_context" || name === "office_get_view")
      return info;
    check("viewId" in args && args.viewId === s.viewId, "VIEW_STALE");
    if (name === "office_resolve_target") {
      check(args.slideId === slide.id, "WRONG_SLIDE");
      check(args.role !== "target" || edit, "ACCESS_DENIED");
      target = {
        targetId: uid(),
        slideId: slide.id,
        viewId: s.viewId,
        revision,
        writable: args.role === "target",
        until: Date.now() + lifetime,
      };
      return {
        targetId: target.targetId,
        documentId,
        baseRevision: revision,
        viewId: s.viewId,
        slideId: slide.id,
        role: args.role,
      };
    }
    check(
      "targetId" in args &&
        target &&
        target.targetId === args.targetId &&
        Date.now() < target.until,
      "TARGET_EXPIRED",
    );
    check(
      target.revision === revision && args.baseRevision === revision,
      "REVISION_CONFLICT",
    );
    check(
      target.viewId === s.viewId && target.slideId === slide.id,
      "VIEW_STALE",
    );
    if (name === "office_start_job") {
      check(edit && target.writable, "ACCESS_DENIED");
      check(!s.busy, "EDITOR_BUSY");
      check(!job && !pending, "REVIEW_PENDING");
      args.slides.forEach((b) => validateBlock(s.deck, b));
      const q = new DraftQueue(
        uid(),
        args.slides,
        (b) => composeSlide(s.deck, b),
        publish,
      );
      job = {
        queue: q,
        base: s.deck,
        revision,
        viewId: s.viewId,
        anchor: slide.id,
        follow: args.mode !== "background",
      };
      q.run(args.mode === "step");
      return {
        jobId: q.id,
        state: q.state,
        completed: q.completed.length,
        version: q.version,
        total: q.total,
      };
    }
    if (name === "office_plan_edits") {
      check(!job, "REVIEW_PENDING");
      check(edit && target.writable, "ACCESS_DENIED");
      check(!s.busy, "EDITOR_BUSY");
      // Never swap the proposal behind a user's approval button.
      check(
        !pending ||
          pending.viewId !== s.viewId ||
          pending.base !== s.deck ||
          pending.until <= Date.now(),
        "REVIEW_PENDING",
      );
      const plan = planEdits(s.deck, slide.id, args.operations);
      return reviewPlan(plan, s);
    }
    if (name === "office_measure_layout") {
      const ids = args.shapeIds;
      const items = ids ? visible.filter((e) => ids.includes(e.id)) : visible;
      check(!ids || items.length === ids.length, "TARGET_NOT_FOUND");
      check(items.length <= 100, "LIMIT_EXCEEDED");
      return { ...info, checks: items.map((e) => measure(s.deck, e)) };
    }
    check(name === "office_read_document", "UNSUPPORTED_OPERATION");
    const offset = args.offset ?? 0;
    const items = visible.slice(offset, offset + (args.limit ?? 20));
    return {
      ...info,
      elements: items.map(describe),
      nextOffset:
        offset + items.length < visible.length ? offset + items.length : null,
    };
  }
  return {
    approve,
    reject: invalidate,
    documentId,
    dispose() {
      creation?.abort();
      clearJob();
    },
    cancelCreation() {
      creation?.abort();
    },
    async create(
      input: unknown,
      paint: (frame?: CreationFrame) => void,
    ): Promise<Answer> {
      if (!edit || consumed) return { error: "ACCESS_DENIED" };
      consumed = true;
      const controller = new AbortController();
      creation = controller;
      try {
        const start = current(),
          base = start.deck;
        check(
          !start.busy &&
            !start.previous &&
            !job &&
            !pending &&
            base.slides.length === 1 &&
            !base.slides[0].elements.length &&
            !base.slides[0].notes,
          "FRESH_WINDOW_REQUIRED",
        );
        const { deck, warnings } = await createDeck(
          base,
          input,
          controller.signal,
          paint,
        );
        const s = current();
        check(!controller.signal.aborted, "CANCELLED");
        check(
          s.deck === base && s.revision === start.revision && !s.busy,
          "REVISION_CONFLICT",
        );
        editor.commit(base, deck);
        const after = current();
        check(
          after.previous === base && sameDocument(after.deck, deck),
          "COMMIT_FAILED",
        );
        change = { id: uid(), before: base, revision: after.revision };
        return {
          documentId,
          windowId,
          name: deck.name,
          totalSlides: deck.slides.length,
          revision: after.revision,
          changeId: change.id,
          applied: true,
          fileSaved: false,
          possibleOverflow: warnings,
        };
      } catch (e) {
        return {
          error: e instanceof OfficeError ? e.message : "CREATION_FAILED",
        };
      } finally {
        creation = undefined;
        paint();
      }
    },
    detachPreview() {
      if (job) job.follow = false;
    },
    async request(tool: Tool, raw: unknown): Promise<Answer> {
      if (tool !== "office_render_slide") return this.call(tool, raw);
      try {
        const parsed = schemas.office_render_slide.safeParse(raw);
        check(parsed.success, "INVALID_ARGUMENT");
        const args = parsed.data,
          s = current();
        guardVersion(documentId, s.revision, args);
        const deck = s.display ?? s.deck;
        let slide = deck.slides[args.ordinal - 1];
        if (args.jobId) {
          check(job && job.queue.id === args.jobId, "JOB_NOT_FOUND");
          check(args.version === job.queue.version, "STALE_PREVIEW");
          slide = job.queue.completed[args.ordinal - 1]?.slide;
        }
        check(slide && !slide.hidden, "TARGET_NOT_FOUND");
        const image = await renderSlide(deck, slide, args.width ?? 960);
        check(current().revision === s.revision, "REVISION_CONFLICT");
        if (args.jobId)
          check(
            job &&
              job.queue.id === args.jobId &&
              job.queue.version === args.version,
            "STALE_PREVIEW",
          );
        return {
          documentId,
          revision: s.revision,
          slideId: slide.id,
          ordinal: args.ordinal,
          jobId: args.jobId,
          version: args.jobId ? args.version : undefined,
          image,
        };
      } catch (e) {
        return {
          error: e instanceof OfficeError ? e.message : "RENDER_FAILED",
        };
      }
    },
    call(name: Tool, args: unknown): Answer {
      try {
        return execute(name, args);
      } catch (error) {
        return {
          error: error instanceof OfficeError ? error.message : "EDITOR_ERROR",
        };
      }
    },
  };
}
