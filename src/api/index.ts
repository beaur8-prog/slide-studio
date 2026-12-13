import type { Deck } from "../types";
import type { z } from "zod";
import { uid } from "../model";
import { sameDocument } from "../document-changes";
import { pixelsToPoints as pt } from "../font-units";
import { isElementHidden } from "../layers";
import { schemas, operations, type Tool } from "./contract";
import { planEdits, OfficeError, check } from "./edit";
import { describe, measure } from "./layout";

type Command = {
  [K in Tool]: { name: K; args: z.infer<(typeof schemas)[K]> };
}[Tool];
export type EditorSnapshot = {
  deck: Deck;
  display?: Deck;
  activeId: string;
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
  const replies = new Map<string, { signature: string; result: Answer }>();
  const invalidate = () => {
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
    check(p && p.review.planId === planId, "PLAN_NOT_FOUND");
    check(Date.now() < p.until, "PLAN_EXPIRED");
    check(
      s.revision === p.review.baseRevision && s.deck === p.base,
      "REVISION_CONFLICT",
    );
    check(s.viewId === p.viewId, "VIEW_STALE");
    check(!s.busy, "EDITOR_BUSY");
    return p;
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
  function execute(tool: Tool, raw: unknown): Answer {
    check(Object.hasOwn(schemas, tool), "UNSUPPORTED_OPERATION");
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
    };
    if (name === "office_list_documents") return { documents: [summary] };
    if (name === "office_get_capabilities")
      return {
        apiVersion: "1.0",
        ...summary,
        permissions: edit
          ? ["read", "view", "layout", "edit"]
          : ["read", "view", "layout"],
        operations: edit ? operations : [],
        scope: "currentSlide",
        units: "pt",
        maxOperations: 50,
        reviewMode: "required",
      };
    if ("documentId" in args)
      check(args.documentId === documentId, "DOCUMENT_GONE");
    if (name === "office_commit_plan" || name === "office_undo_change") {
      check(edit, "ACCESS_DENIED");
      const prior = replies.get(args.requestId);
      const signature = JSON.stringify([name, args]);
      if (prior) {
        check(prior.signature === signature, "REQUEST_ID_REUSED");
        return prior.result;
      }
      check(replies.size < 1000, "LIMIT_EXCEEDED");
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
      replies.set(args.requestId, { signature, result });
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
    if (name === "office_plan_edits") {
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
      const review: Review = {
        planId: uid(),
        baseRevision: revision,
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
        until: target.until,
      };
      editor.review(review);
      return review;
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
