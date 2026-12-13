import { useLayoutEffect, useRef, useState } from "react";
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
  pending: string[];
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
  useLayoutEffect(() => {
    host.current = props;
  });
  useLayoutEffect(() => {
    let code: string | undefined;
    const unsubscribe = bridge.subscribe((event) => {
      if (event.type === "state") {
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
        className={"office-mcp-trigger" + (status ? " active" : "")}
        aria-expanded={open}
        title="이 창의 Office MCP 연결 관리"
        onClick={() => setOpen(!open)}
      >
        MCP {status}
      </button>
      {open &&
        !props.disabled &&
        createPortal(
          <section
            aria-label="Office MCP"
            className="office-mcp-panel"
            onKeyDown={(e) => {
              if (e.key === "Escape") setOpen(false);
              e.stopPropagation();
            }}
          >
            <header>
              <strong>Office MCP</strong>
              <button aria-label="MCP 패널 닫기" onClick={() => setOpen(false)}>
                닫기
              </button>
            </header>
            {!state.active ? (
              <>
                <p>
                  AI 도구에서 문서 목록을 요청한 뒤, 표시된 코드가 일치할 때만
                  이 창을 연결하세요.
                </p>
                <p>
                  현재 장의 내용이 연결한 AI에 전달될 수 있습니다. 편집은
                  변경안별 승인 후 적용됩니다.
                </p>
                {state.pending.map((code) => (
                  <div className="office-pair" key={code}>
                    <code>{code}</code>
                    <button onClick={() => bridge.grant(code, false)}>
                      읽기 허용
                    </button>
                    <button
                      className="grant"
                      onClick={() => bridge.grant(code, true)}
                    >
                      편집 허용
                    </button>
                  </div>
                ))}
              </>
            ) : (
              <>
                <p>
                  {status} · <code>{state.active}</code>
                </p>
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
