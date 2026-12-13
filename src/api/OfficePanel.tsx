import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Plug, Link2, Bell } from "lucide-react";
import { createPortal } from "react-dom";
import {
  createSlideApi,
  type EditorSnapshot,
  type Review,
  type Answer,
} from "./index";
import type { Tool } from "./contract";
import type { Deck } from "../types";
import "./office.css";
import SlidePreview from "../SlidePreview";
import type { Preview } from "./draft";
import type { CreationFrame } from "./create";

type Connection = {
  type: "state";
  active?: string;
  edit?: boolean;
  automatic?: boolean;
  remembered?: "read" | "edit";
  pending: { code: string; expiresAt: number; canRemember?: boolean }[];
};
export type OfficeBridge = {
  subscribe: (
    fn: (
      event:
        | Connection
        | { type: "trustError" }
        | {
            type: "call" | "create";
            name: Tool;
            code: string;
            id: number;
            args: unknown;
          },
    ) => void,
  ) => () => void;
  grant: (code: string, edit: boolean, remember: boolean) => void;
  forget: () => void;
  reset: () => void;
  revoke: () => void;
  drawing: (code: string, phase: "page" | "live" | "done" | "single") => void;
  reply: (code: string, id: number, result: Answer) => void;
};
type Props = {
  bridge: OfficeBridge;
  read: () => EditorSnapshot;
  commit: (base: Deck, next: Deck) => void;
  undo: () => void;
  disabled: boolean;
  pristineWindow: boolean;
};

function details(e: Review["hunks"][number]["changes"][number]["after"]) {
  return [
    e.text === undefined
      ? e.type === "shape"
        ? "도형"
        : e.type
      : "“" + e.text + (e.truncated ? "…" : "") + "”",
    e.fontSizePt && e.fontSizePt + "pt",
    e.fill,
    e.color,
    "위치 (" + e.xPt + ", " + e.yPt + ")",
    e.widthPt + " × " + e.heightPt + "pt",
  ]
    .filter(Boolean)
    .join(" · ");
}
function remaining(expiresAt: number, now: number) {
  const seconds = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

export default function OfficePanel(props: Props) {
  const { bridge } = props;
  const host = useRef(props);
  const session = useRef<ReturnType<typeof createSlideApi> | null>(null);
  const [state, setState] = useState<Connection>({
    type: "state",
    pending: [],
  });
  const [open, setOpen] = useState(false);
  const [frame, setFrame] = useState<CreationFrame>();
  useLayoutEffect(() => {
    if (frame && state.active) bridge.drawing(state.active, "page");
  }, [bridge, frame, state.active]);
  const [notice, setNotice] = useState("");
  const [remember, setRemember] = useState<string>();
  const [trustError, setTrustError] = useState(false);
  const [review, setReview] = useState<Review>();
  const [preview, setPreview] = useState<Preview>();
  const [cursor, setCursor] = useState(0);
  const viewed = useRef<number | undefined>(undefined);
  useLayoutEffect(() => {
    viewed.current =
      open && !props.disabled && preview ? cursor + 1 : undefined;
  }, [open, props.disabled, preview, cursor]);
  const lastFocus = useRef(document.hasFocus() ? Date.now() : 0);
  useEffect(() => {
    const focus = () => {
      lastFocus.current = Date.now();
    };
    const detach = () => session.current?.detachPreview();
    window.addEventListener("focus", focus);
    window.addEventListener("blur", detach);
    window.addEventListener("wheel", detach, true);
    return () => {
      window.removeEventListener("focus", focus);
      window.removeEventListener("blur", detach);
      window.removeEventListener("wheel", detach, true);
    };
  }, []);
  function control(action: "pause" | "resume" | "step" | "cancel" | "review") {
    if (!preview || !session.current) return;
    const api = session.current;
    const { documentId } = api;
    const job = { jobId: preview.jobId, documentId };
    const res =
      action === "cancel"
        ? api.call("office_cancel_job", job)
        : api.call("office_control_job", {
            ...job,
            version: preview.version,
            action,
          });
    if (res.error)
      setNotice(
        "초안을 적용할 수 없습니다. 문서와 선택을 다시 확인하세요. (" +
          res.error +
          ")",
      );
  }
  const [now, setNow] = useState(Date.now);
  const waiting = !state.active && state.pending.length > 0;
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [waiting]);
  useLayoutEffect(() => {
    host.current = props;
  });
  useLayoutEffect(() => {
    let code: string | undefined;
    let pending: Connection["pending"] = [];
    const unsubscribe = bridge.subscribe((event) => {
      if (event.type === "trustError") {
        setTrustError(true);
        setOpen(true);
        return;
      }
      if (event.type === "state") {
        setTrustError(false);
        setRemember((prev) =>
          event.pending.some((p) => p.code === prev && p.canRemember)
            ? prev
            : undefined,
        );
        const released = code && !event.active;
        if (code !== event.active) {
          session.current?.dispose();
          code = event.active;
          setPreview(undefined);
          setReview(undefined);
          setOpen(false);
          setNotice("");
          session.current = code
            ? createSlideApi(
                {
                  read: () => ({
                    ...host.current.read(),
                    focused: document.hasFocus(),
                    previewIndex: viewed.current,
                    lastFocus: lastFocus.current,
                  }),
                  preview: (value) => {
                    if (code) {
                      const phase = !value?.follow
                        ? "done"
                        : value.state === "running"
                          ? "live"
                          : value.slides.length === 1 &&
                              (value.state === "ready" ||
                                value.state === "paused")
                            ? "single"
                            : "done";
                      bridge.drawing(code, phase);
                    }
                    setPreview(value);
                    if (value?.follow) {
                      setOpen(true);
                      setCursor(value.slides.length - 1);
                    }
                    if (!value) setCursor(0);
                  },
                  commit: (base, next) => host.current.commit(base, next),
                  undo: () => host.current.undo(),
                  review: (value) => {
                    setReview(value);
                    setNotice("");
                    setOpen(!!value);
                  },
                },
                !!event.edit,
              )
            : null;
        }
        // Only a new request opens the panel. Repeated calls and state
        // broadcasts must respect the user's decision to close it.
        if (!event.active) {
          if (
            (released && event.pending.length) ||
            event.pending.some(
              (p) => !pending.some((old) => old.code === p.code),
            )
          ) {
            setNow(Date.now());
            setNotice("");
            setOpen(true);
          } else if (pending.length && !event.pending.length) {
            setNotice(
              pending.some((p) => Date.now() >= p.expiresAt)
                ? "연결 코드가 만료되었습니다. Codex에서 다시 요청해 주세요."
                : "이 창의 연결 요청이 종료되었습니다. 필요한 경우 Codex에서 다시 요청해 주세요.",
            );
          }
        }
        pending = event.pending;
        setState(event);
      } else if (code && event.code === code && session.current) {
        const api = session.current;
        const creating = event.type === "create";
        const work = creating
          ? host.current.pristineWindow
            ? api.create(event.args, setFrame)
            : Promise.resolve<Answer>({ error: "FRESH_WINDOW_REQUIRED" })
          : api.request(event.name, event.args);
        void work.then((result) => {
          if (session.current !== api) return;
          if (creating && result.error) {
            setNotice(
              result.error === "CANCELLED"
                ? "작성을 중단했습니다. 빈 문서는 그대로입니다."
                : "새 문서를 완성하지 못했습니다. (" + result.error + ")",
            );
            setOpen(true);
          }
          bridge.reply(event.code, event.id, result);
        });
      }
    });
    return () => {
      unsubscribe();
      session.current?.dispose();
      session.current = null;
    };
  }, [bridge]);
  const status = review
    ? "변경 검토"
    : preview
      ? "초안 " + preview.slides.length + "/" + preview.total
      : state.active
        ? state.edit
          ? "편집 연결"
          : "읽기 연결"
        : state.pending.length
          ? "연결 요청"
          : state.remembered
            ? "자동 연결 대기"
            : "";
  return (
    <>
      {frame &&
        createPortal(
          <section
            role="dialog"
            aria-label="새 프레젠테이션 작성 중"
            className="office-creating"
          >
            <div className="office-creating-header">
              <strong>{frame.name}</strong>
              <span role="status">
                작성 중 · {frame.index} / {frame.total}
              </span>
              <button onClick={() => session.current?.cancelCreation()}>
                작성 중단
              </button>
            </div>
            <progress value={frame.index} max={frame.total} />
            <SlidePreview
              slide={frame.slide}
              width={frame.width}
              height={frame.height}
              size={Math.max(
                240,
                Math.min(
                  window.innerWidth - 100,
                  ((window.innerHeight - 215) * frame.width) / frame.height,
                ),
              )}
              active
            />
          </section>,
          document.body,
        )}
      <button
        className={
          "office-mcp-trigger" +
          (status ? " active" : "") +
          (waiting || review ? " attention" : "")
        }
        aria-expanded={open && !props.disabled}
        title="이 창의 Office MCP 연결 관리"
        onClick={() => {
          if (open) session.current?.detachPreview();
          setOpen(!open);
        }}
      >
        {waiting || review ? (
          <Bell size={17} aria-hidden />
        ) : state.active ? (
          <Link2 size={18} aria-hidden />
        ) : (
          <Plug size={18} aria-hidden />
        )}
        MCP {status}
        {waiting && (
          <span className="office-mcp-time">
            {remaining(state.pending[0].expiresAt, now)}
          </span>
        )}
      </button>
      {open &&
        !props.disabled &&
        createPortal(
          <section
            role="dialog"
            aria-label="Office MCP"
            className={"office-mcp-panel" + (waiting ? " pairing" : "")}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                session.current?.detachPreview();
                setOpen(false);
              }
              e.stopPropagation();
            }}
          >
            <header>
              <strong aria-live="polite">
                {waiting ? "MCP 연결 요청" : "Office MCP"}
              </strong>
              <button
                aria-label="MCP 패널 닫기"
                onClick={() => {
                  session.current?.detachPreview();
                  setOpen(false);
                }}
              >
                닫기
              </button>
            </header>
            {trustError && (
              <p role="alert">
                자동 연결 설정을 저장하지 못했습니다. 다시 시도해 주세요.
              </p>
            )}
            {state.remembered && (
              <div className="office-trust">
                <strong>
                  Codex 자동 연결 ·{" "}
                  {state.remembered === "edit" ? "편집" : "읽기"}
                </strong>
                <div>
                  {state.remembered === "edit"
                    ? "새 창에서는 자동으로 작성합니다. 기존 문서 수정은 승인 후 반영합니다."
                    : "모든 Slide Studio 문서에 읽기 권한이 적용됩니다."}
                </div>
                <button onClick={() => bridge.forget()}>자동 연결 해제</button>
              </div>
            )}
            {!state.active ? (
              <>
                {waiting ? (
                  <>
                    <p className="office-mcp-document">
                      {document.title.replace(/ — Slide Studio$/, "")}
                    </p>
                    <p>Codex에 표시된 코드와 일치할 때만 허용하세요.</p>
                  </>
                ) : (
                  <p role="status">
                    {notice ||
                      "대기 중인 연결이 없습니다. Codex에 현재 슬라이드를 읽어 달라고 요청하세요."}
                  </p>
                )}
                {state.pending.map(({ code, expiresAt, canRemember }) => (
                  <div className="office-pair" key={code}>
                    <div className="office-mcp-code">
                      <code>{code}</code>
                      <span>남은 시간 {remaining(expiresAt, now)}</span>
                    </div>
                    {canRemember && (
                      <label className="office-trust">
                        <input
                          type="checkbox"
                          checked={remember === code}
                          onChange={(e) =>
                            setRemember(e.target.checked ? code : undefined)
                          }
                        />
                        <strong>이 PC의 Codex 기억</strong>
                        <span>
                          지금 열려 있거나 앞으로 열 모든 문서에 같은 권한으로
                          자동 연결합니다. 재시작 후에도 유지됩니다.
                        </span>
                      </label>
                    )}
                    <button
                      disabled={expiresAt <= now}
                      onClick={() =>
                        bridge.grant(code, false, remember === code)
                      }
                    >
                      읽기 허용
                    </button>
                    <button
                      className="grant"
                      disabled={expiresAt <= now}
                      onClick={() =>
                        bridge.grant(code, true, remember === code)
                      }
                    >
                      편집 허용
                    </button>
                  </div>
                ))}
                {waiting && (
                  <p className="office-mcp-hint">
                    슬라이드 내용과 이미지를 읽습니다. 숨긴 장·개체와 발표자
                    노트는 제외합니다. 편집을 허용하면 새 문서는 자동으로
                    작성하고 기존 문서 수정은 승인 후 반영합니다.
                  </p>
                )}
              </>
            ) : (
              <>
                <p>
                  {status} ·{" "}
                  {state.automatic ? (
                    "자동 연결됨"
                  ) : (
                    <code>{state.active}</code>
                  )}
                </p>
                {state.pending.length > 0 && (
                  <p>
                    다른 연결 요청이 있습니다. 이 창에 새로 연결하려면 기존
                    연결을 먼저 해제하세요.
                  </p>
                )}
                {notice && <p>{notice}</p>}
                {preview && preview.slides[cursor] && (
                  <div className="office-draft">
                    <strong>미리보기 · 원본에 반영되지 않은 초안</strong>
                    <SlidePreview
                      slide={preview.slides[cursor]}
                      width={preview.width}
                      height={preview.height}
                      size={Math.min(378, window.innerWidth - 70)}
                      active
                    />
                    <button
                      disabled={cursor === 0}
                      onClick={() => {
                        session.current?.detachPreview();
                        setCursor(cursor - 1);
                      }}
                    >
                      이전
                    </button>
                    {cursor + 1} / {preview.slides.length}
                    <button
                      disabled={cursor + 1 >= preview.slides.length}
                      onClick={() => {
                        session.current?.detachPreview();
                        setCursor(cursor + 1);
                      }}
                    >
                      다음
                    </button>
                    {!review && (
                      <div>
                        {preview.state === "running" ? (
                          <button onClick={() => control("pause")}>
                            일시정지
                          </button>
                        ) : (
                          <>
                            {preview.state === "paused" && (
                              <>
                                <button onClick={() => control("resume")}>
                                  끝까지 자동 작성
                                </button>
                                <button onClick={() => control("step")}>
                                  한 장 더
                                </button>
                              </>
                            )}
                            <button
                              className="grant"
                              onClick={() => control("review")}
                            >
                              여기까지 검토
                            </button>
                          </>
                        )}
                        <button onClick={() => control("cancel")}>
                          초안 폐기
                        </button>
                      </div>
                    )}
                  </div>
                )}
                {review && (
                  <>
                    <strong>변경안 · 단위 pt</strong>
                    <ol>
                      {review.hunks[0].changes.map((c) => (
                        <li key={c.shapeId}>
                          {c.before &&
                          c.before.text === c.after.text &&
                          c.before.fontSizePt !== c.after.fontSizePt &&
                          c.before.widthPt === c.after.widthPt &&
                          c.before.heightPt === c.after.heightPt &&
                          c.before.xPt === c.after.xPt &&
                          c.before.yPt === c.after.yPt ? (
                            <>
                              “{c.after.text}” · {c.before.fontSizePt}pt →{" "}
                              <strong>{c.after.fontSizePt}pt</strong>
                            </>
                          ) : (
                            <>
                              {c.before && <del>{details(c.before)}</del>}
                              <div>{details(c.after)}</div>
                            </>
                          )}
                        </li>
                      ))}
                      {review.hunks[0].inserted.map((c) => (
                        <li key={c.slideId}>
                          {c.position === "before" ? "앞" : "뒤"}에 장 추가 ·{" "}
                          {c.layout}
                        </li>
                      ))}
                    </ol>
                    {review.checks.some(
                      (c) =>
                        c.textOverflow === "warning" ||
                        c.textOverflow === "unknown",
                    ) && (
                      <p>
                        글자가 넘치거나 배치를 확인할 수 없는 항목이 있습니다.
                      </p>
                    )}
                    {review.checks.some((c) => c.newOverlap) && (
                      <p>다른 개체와 새로 겹치는 영역이 있습니다.</p>
                    )}
                    {review.approved ? (
                      <p>승인됨 · AI가 적용을 요청하면 반영됩니다.</p>
                    ) : (
                      <button
                        className="grant"
                        onClick={() => {
                          if (!session.current?.approve(review.planId)) {
                            setNotice(
                              "편집 상태가 바뀌었습니다. 변경안을 다시 요청하세요.",
                            );
                            setOpen(true);
                          }
                        }}
                      >
                        변경 승인
                      </button>
                    )}
                    <button onClick={() => session.current?.reject()}>
                      변경 거절
                    </button>
                  </>
                )}
                {!state.automatic && (
                  <button
                    onClick={() => {
                      session.current?.dispose();
                      session.current = null;
                      bridge.revoke();
                    }}
                  >
                    연결 해제
                  </button>
                )}
              </>
            )}
          </section>,
          document.body,
        )}
    </>
  );
}
