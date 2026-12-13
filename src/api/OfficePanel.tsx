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

type Connection = {
  type: "state";
  active?: string;
  edit?: boolean;
  pending: { code: string; expiresAt: number }[];
};
export type OfficeBridge = {
  subscribe: (
    fn: (
      event:
        | Connection
        | { type: "call"; name: Tool; code: string; id: number; args: unknown },
    ) => void,
  ) => () => void;
  grant: (code: string, edit: boolean) => void;
  revoke: () => void;
  reply: (code: string, id: number, result: Answer) => void;
};
type Props = {
  bridge: OfficeBridge;
  read: () => EditorSnapshot;
  commit: (base: Deck, next: Deck) => void;
  undo: () => void;
  disabled: boolean;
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
  const [notice, setNotice] = useState("");
  const [review, setReview] = useState<Review>();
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
      if (event.type === "state") {
        const released = code && !event.active;
        if (code !== event.active) {
          code = event.active;
          setReview(undefined);
          setOpen(false);
          setNotice("");
          session.current = code
            ? createSlideApi(
                {
                  read: () => host.current.read(),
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
        const result = session.current.call(event.name, event.args);
        bridge.reply(code, event.id, result);
      }
    });
    return () => {
      unsubscribe();
      session.current = null;
    };
  }, [bridge]);
  const status = review
    ? "변경 검토"
    : state.active
      ? state.edit
        ? "편집 연결"
        : "읽기 연결"
      : state.pending.length
        ? "연결 요청"
        : "";
  return (
    <>
      <button
        className={
          "office-mcp-trigger" +
          (status ? " active" : "") +
          (waiting || review ? " attention" : "")
        }
        aria-expanded={open && !props.disabled}
        title="이 창의 Office MCP 연결 관리"
        onClick={() => setOpen(!open)}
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
              if (e.key === "Escape") setOpen(false);
              e.stopPropagation();
            }}
          >
            <header>
              <strong aria-live="polite">
                {waiting ? "MCP 연결 요청" : "Office MCP"}
              </strong>
              <button aria-label="MCP 패널 닫기" onClick={() => setOpen(false)}>
                닫기
              </button>
            </header>
            {!state.active ? (
              <>
                {waiting ? (
                  <>
                    <p className="office-mcp-document">
                      {document.title.replace(/ — Slide Studio$/, "")}
                    </p>
                    <p>
                      Codex에 표시된 코드와 일치할 때만 이 창의 연결을
                      허용하세요.
                    </p>
                  </>
                ) : (
                  <p role="status">
                    {notice ||
                      "대기 중인 연결이 없습니다. Codex에 현재 슬라이드를 읽어 달라고 요청하세요."}
                  </p>
                )}
                {state.pending.map(({ code, expiresAt }) => (
                  <div className="office-pair" key={code}>
                    <div className="office-mcp-code">
                      <code>{code}</code>
                      <span>남은 시간 {remaining(expiresAt, now)}</span>
                    </div>
                    <button
                      disabled={expiresAt <= now}
                      onClick={() => bridge.grant(code, false)}
                    >
                      읽기 허용
                    </button>
                    <button
                      className="grant"
                      disabled={expiresAt <= now}
                      onClick={() => bridge.grant(code, true)}
                    >
                      편집 허용
                    </button>
                  </div>
                ))}
                {waiting && (
                  <p className="office-mcp-hint">
                    읽기를 허용하면 현재 장의 내용이 전달됩니다. 편집을 허용해도
                    변경안은 따로 승인해야 합니다.
                  </p>
                )}
              </>
            ) : (
              <>
                <p>
                  {status} · <code>{state.active}</code>
                </p>
                {state.pending.length > 0 && (
                  <p>
                    다른 연결 요청이 있습니다. 이 창에 새로 연결하려면 기존
                    연결을 먼저 해제하세요.
                  </p>
                )}
                {notice && <p>{notice}</p>}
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
                <button
                  onClick={() => {
                    session.current = null;
                    bridge.revoke();
                  }}
                >
                  연결 해제
                </button>
              </>
            )}
          </section>,
          document.body,
        )}
    </>
  );
}
