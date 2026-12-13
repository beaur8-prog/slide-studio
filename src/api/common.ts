export class OfficeError extends Error {}
export function check(ok: unknown, code: string): asserts ok {
  if (!ok) throw new OfficeError(code);
}

// Shared contract for adapters with immutable versioned document snapshots.
export function guardVersion(
  documentId: string,
  revision: number,
  request: { documentId: string; baseRevision?: number },
) {
  check(documentId === request.documentId, "DOCUMENT_GONE");
  if (request.baseRevision !== undefined)
    check(request.baseRevision === revision, "REVISION_CONFLICT");
}

// Never replay a response for the same request identifier with other arguments.
export class RequestHistory<T> {
  private replies = new Map<string, { signature: string; result: T }>();
  lookup(id: string, signature: string) {
    const prior = this.replies.get(id);
    if (prior) {
      check(prior.signature === signature, "REQUEST_ID_REUSED");
      return prior.result;
    }
    check(this.replies.size < 1000, "LIMIT_EXCEEDED");
  }
  remember(id: string, signature: string, result: T) {
    this.replies.set(id, { signature, result });
  }
}

export function validateReview<Model>(
  pending:
    | {
        review: { planId: string; baseRevision: number };
        until: number;
        base: Model;
        viewId: string;
      }
    | undefined,
  planId: string,
  now: { document: Model; viewId: string; revision: number; busy: boolean },
) {
  check(pending && pending.review.planId === planId, "PLAN_NOT_FOUND");
  check(Date.now() < pending.until, "PLAN_EXPIRED");
  check(
    now.revision === pending.review.baseRevision &&
      now.document === pending.base,
    "REVISION_CONFLICT",
  );
  check(now.viewId === pending.viewId, "VIEW_STALE");
  check(!now.busy, "EDITOR_BUSY");
}

export class DraftQueue<Input, Output> {
  private values: Output[] = [];
  private timer?: ReturnType<typeof setTimeout>;
  version = 0;
  state: "running" | "paused" | "ready" | "review" | "cancelled" = "paused";
  constructor(
    readonly id: string,
    private inputs: Input[],
    private build: (block: Input) => Output,
    private notify: () => void,
  ) {}
  get completed(): readonly Output[] {
    return this.values;
  }
  get total() {
    return this.inputs.length;
  }
  private publish() {
    this.version++;
    this.notify();
  }
  private stop() {
    clearTimeout(this.timer);
    this.timer = undefined;
  }
  pause() {
    check(this.state === "running", "JOB_STATE");
    this.stop();
    this.state = "paused";
    this.publish();
  }
  run(single = false) {
    check(this.state === "paused", "JOB_STATE");
    // Execute bounded declarative work only. One unit per turn keeps editing responsive.
    const advance = () => {
      const next = this.build(this.inputs[this.values.length]);
      this.values.push(next);
      this.state =
        this.values.length === this.total
          ? "ready"
          : single
            ? "paused"
            : "running";
      if (this.state === "running") this.timer = setTimeout(advance, 300);
      this.publish();
    };
    advance();
  }
  replace(index: number, input: Input) {
    check(this.state === "paused" || this.state === "ready", "JOB_STATE");
    check(index >= 1 && index <= this.values.length, "INVALID_RANGE");
    const value = this.build(input);
    this.values[index - 1] = value;
    this.inputs[index - 1] = input;
    this.publish();
  }
  review() {
    check(
      (this.state === "paused" || this.state === "ready") &&
        this.values.length > 0,
      "JOB_STATE",
    );
    this.state = "review";
    this.publish();
  }
  cancel() {
    this.stop();
    this.state = "cancelled";
    this.inputs = [];
    this.values = [];
    this.publish();
  }
}
