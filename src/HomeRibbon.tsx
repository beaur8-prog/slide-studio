import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowDownToLine, ArrowUpToLine, ArrowUp, ArrowDown, Check, ChevronDown, ChevronUp,
  Columns2, IndentDecrease, IndentIncrease, MoveVertical,
  PaintBucket, Pencil, Rows3, SquareDashed, Type, X, Image as ImageIcon,
  PanelRight, MousePointer2, Layers, Square, Circle, Triangle, Minus, MoveRight,
} from "lucide-react";
import { EXTRA_SHAPES } from "./shape-presets";
import type { ShapeKind, SlideElement } from "./types";
import type { HomeTextCommand } from "./home-ribbon";

const blue = "#3975a5", navy = "#345b79", amber = "#e3a443", paper = "#fff";
const art = {
  paste: <>
    <rect x="4" y="5" width="19" height="23" rx="1.5" fill="#ffe2a7" stroke="#b17d34"/>
    <path fill="#fff8e7" stroke="none" d="M7 9h13v16H7z"/>
    <path d="M10 5V3h2a2 2 0 0 1 4 0h2v4h-8z" fill="#eceff2" stroke="#6d747b"/>
    <path d="M14 13h10l5 5v12H14z" fill={paper} stroke={blue}/>
    <path d="M24 13v5h5M17 21h9m-9 3h9m-9 3h6" stroke={blue}/>
  </>,
  newSlide: <>
    <rect x="4" y="8" width="26" height="20" rx="1.3" fill={paper} stroke="#52616a"/>
    <path d="M7 12h20v3H7z" stroke={blue} fill="#c9e7f9"/>
    <path d="M7 18h20v7H7z" stroke="#969da3" strokeDasharray="2 2"/>
    <path d="m6 1 1.5 4 4-2-2 4 4 1-4 1 2 4-4-2-1.5 4-1-4-4 2 2-4-3-1 3-1-2-4 4 2z" fill="#ffdc75" stroke="#b7791f"/>
  </>,
  arrange: <>
    <rect x="3" y="4" width="16" height="14" fill="#c7e2f5" stroke={blue}/>
    <rect x="13" y="13" width="16" height="14" fill="#ffdea1" stroke="#b67d31"/>
    <path d="M22 4h6v6m-6 0 6-6M10 27H4v-6m6 0-6 6" stroke="currentColor"/>
  </>,
  styles: <>
    <rect x="3" y="5" width="22" height="21" rx="3" fill="#9cc6e6" stroke={blue}/>
    <rect x="6" y="8" width="16" height="15" rx="1" fill={paper} stroke={blue}/>
    <path d="M15 22 27 9l3 3-12 13-5 2z" stroke="#8a6133" fill="#ffcd75"/>
    <path d="M15 22l3 3m7-13 3 3" stroke="#815c39"/>
    <path d="M5 28h17" stroke={blue} strokeWidth="2"/>
  </>,
  layout: <>
    <rect x="1" y="2" width="16" height="13" rx=".7" fill={paper} stroke="#6a747b"/>
    <path fill="#8dc2ed" stroke={blue} d="M3 4h12v3H3z"/>
    <path stroke="#8f9ba2" d="M3 9h5v4H3zm7 0h5v4h-5z"/>
  </>,
  reset: <>
    <path d="M5 4h12v11H5z" fill={paper} stroke="#7a848b"/>
    <path d="M8 7h7m-7 3h7" stroke={blue}/>
    <path d="M1 7a6 6 0 0 1 10-4M1 3v4h4" stroke={blue} strokeWidth="1.65"/>
  </>,
  copy: <>
    <path d="M2 2h7l3 3v8H2z" stroke={navy} fill={paper}/>
    <path d="M6 5h7l3 3v9H6z" fill="#e0f0fc" stroke={blue}/>
    <path d="M13 5v3h3M8 11h6m-6 3h6" stroke={blue}/>
  </>,
  paint: <>
    <path d="m8 9 6-7q3-2 2 2l-6 7" fill={amber} stroke="#986629"/>
    <path d="m6 7 6 5-2 2-6-5z" fill="#cad3dc" stroke={navy}/>
    <path d="m4 9 6 5-3 3-6-3z" fill="#f6bd56" stroke="#9e6d26"/>
  </>,
  effects: <>
    <rect x="5" y="5" width="12" height="12" fill="#80929f" stroke="none"/>
    <rect x="1.5" y="1.5" width="12" height="12" fill="#bcdefb" stroke={blue}/>
  </>,
  clear: <>
    <path d="M1 14 6 2l4 10M3 9h6" stroke="currentColor" strokeWidth="1.6"/>
    <path d="m8 13 6-7 3 3-6 7H9z" stroke="#b05b76" fill="#f7afbe"/>
    <path d="m11 10 3 3M7 16h9" stroke="#7b5861"/>
  </>,
};
export function RibbonIcon({ name }: { name: keyof typeof art }) {
  const size = ["paste","newSlide","arrange","styles"].includes(name) ? 32 : 18;
  return <svg aria-hidden="true" className="office-icon" viewBox={`0 0 ${size} ${size}`} width={size} height={size}
    fill="none" strokeWidth="1.25" strokeLinejoin="round" strokeLinecap="round">{art[name]}</svg>;
}

type MenuProps = {
  label: string; caption?: string; icon: ReactNode; children: ReactNode;
  disabled?: boolean; preserve?: boolean; large?: boolean; title?: string;
};
export function RibbonMenu({label, caption, icon, children, disabled, preserve, large, title}: MenuProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    // Formatting menus preserve the editor's range by leaving focus in the
    // contenteditable. Don't let native input or a clipboard command replace
    // that range behind the menu. The chosen formatting action still uses it.
    const guardEdit = (event: Event) => {
      if (!preserve || !(event.target instanceof Element) || !event.target.closest(".editing-text")) return;
      if (event instanceof KeyboardEvent) {
        if (event.altKey || event.key === "Tab") return;
        if (event.ctrlKey || event.metaKey) {
          if (!["a", "x", "v", "z", "y", "b", "i", "u"].includes(event.key.toLowerCase())) return;
        } else if (event.key.length !== 1 && !["Backspace", "Delete", "Enter", "Home", "End"].includes(event.key)
          && !event.key.startsWith("Arrow")) return;
      }
      event.preventDefault();
      event.stopPropagation();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      if (!preserve || root.current?.contains(document.activeElement)) trigger.current?.focus();
    };
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("focusin", outside, true);
    window.addEventListener("keydown", escape, true);
    const guarded = ["keydown", "beforeinput", "cut", "paste"];
    if (preserve) for (const name of guarded) window.addEventListener(name, guardEdit, true);
    return () => {
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("focusin", outside, true);
      window.removeEventListener("keydown", escape, true);
      if (preserve) for (const name of guarded) window.removeEventListener(name, guardEdit, true);
    };
  }, [open, preserve]);
  return <div className="office-menu" ref={root} data-text-selection-control={preserve || undefined}
    onMouseDown={event => { if (preserve) event.preventDefault(); }}
    onKeyDown={event => {
      if (!["ArrowDown", "ArrowUp"].includes(event.key)) return;
      event.preventDefault(); event.stopPropagation();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setOpen(true);
      requestAnimationFrame(() => {
        const items = Array.from(root.current?.querySelectorAll<HTMLButtonElement>(".office-options button:enabled") ?? []);
        const i = items.indexOf(document.activeElement as HTMLButtonElement);
        items[i < 0 ? step > 0 ? 0 : items.length - 1 : (i + step + items.length) % items.length]?.focus();
      });
    }}>
    <button ref={trigger} className={large ? "office-large" : "office-trigger"} disabled={disabled}
      aria-label={label} title={title || label} aria-expanded={open && !disabled}
      onClick={() => setOpen(!open)}>
      {icon}{caption && <span>{caption}</span>}<i className="office-caret"/>
    </button>
    {open && !disabled && <div className="popover office-options" role="group" aria-label={label}
      onPointerDown={event => event.stopPropagation()}
      onClick={event => { if ((event.target as Element).closest("button")) setOpen(false); }}>
      {children}
    </div>}
  </div>;
}

export function TextExtras({disabled, run}: {disabled: boolean; run: (command: HomeTextCommand) => void}) {
  return <>
    <RibbonMenu label="문자 간격" icon={<b className="spacing-mark">AV</b>} disabled={disabled} preserve>
      {(["좁게","표준","넓게","아주 넓게"]).map((name, i) =>
        <button key={name} onClick={() => run({style:{letterSpacing: [-1,0,2,4][i]}})}>{name}</button>)}
    </RibbonMenu>
    <RibbonMenu label="대문자 표시" icon={<b className="case-mark">Aa</b>} disabled={disabled} preserve>
      {([["none","원래대로"],["all","모두 대문자"],["small","작은 대문자"]] as const).map(([caps, name]) =>
        <button key={caps} onClick={() => run({style:{caps}})}>{name}</button>)}
    </RibbonMenu>
  </>;
}

export function ParagraphTools({ lists, alignment, disabled, box, run, setBox }: {
  lists: ReactNode; alignment: ReactNode; disabled: boolean; box?: SlideElement;
  run: (command: HomeTextCommand) => void; setBox: (patch: Partial<SlideElement>) => void;
}) {
  return <div className="paragraph-controls">
    <div className="paragraph-row">
      {lists}
      <span className="tool-rule"/>
      <button disabled={disabled} title="들여쓰기 줄이기" aria-label="들여쓰기 줄이기"
        data-text-selection-control onMouseDown={e => e.preventDefault()} onClick={() => run({indent: -1})}><IndentDecrease size={17}/></button>
      <button disabled={disabled} title="들여쓰기 늘리기" aria-label="들여쓰기 늘리기"
        data-text-selection-control onMouseDown={e => e.preventDefault()} onClick={() => run({indent: 1})}><IndentIncrease size={17}/></button>
      <RibbonMenu label="줄 간격" icon={<><MoveVertical size={14}/><Rows3 size={14}/></>} disabled={disabled} preserve>
        {[1,1.15,1.5,2,2.5,3].map(spacing =>
          <button key={spacing} onClick={() => run({spacing})}>{spacing.toFixed(spacing === 1.15 ? 2 : 1)}줄</button>)}
      </RibbonMenu>
    </div>
    <div className="paragraph-row">
      {alignment}
      <span className="tool-rule"/>
      <RibbonMenu label="단" icon={<Columns2 size={16}/>} disabled={!box || !!box.writingMode && box.writingMode !== "horizontal"}>
        {[1,2,3].map(textColumns => <button key={textColumns}
          onClick={() => setBox({textColumns, autoHeight:false})}>{textColumns === 1 ? "한 단" : textColumns === 2 ? "두 단" : "세 단"}</button>)}
      </RibbonMenu>
    </div>
    <div className="paragraph-side">
      <RibbonMenu label="텍스트 방향" caption="텍스트 방향" icon={<Type size={15}/>} disabled={!box || (box.textColumns ?? 1) > 1}>
        {([["horizontal","가로"],["vertical","세로"],["vertical270","270° 회전"],["stacked","세로로 쌓기"]] as const).map(([writingMode,label]) =>
          <button key={label} onClick={() => setBox({writingMode,autoHeight:false})}>{label}</button>)}
      </RibbonMenu>
      <RibbonMenu label="텍스트 맞춤" caption="텍스트 맞춤" icon={<Rows3 size={15}/>} disabled={!box}>
        {([["top","위쪽"],["middle","가운데"],["bottom","아래쪽"]] as const).map(([verticalAlign,label]) =>
          <button key={label} onClick={() => setBox({verticalAlign})}>{label}</button>)}
      </RibbonMenu>
    </div>
  </div>;
}

const primaryShapes = [
  ["line","선",Minus], ["arrow","화살표",MoveRight], ["rect","사각형",Square],
  ["ellipse","타원",Circle], ["roundRect","둥근 사각형",Square], ["triangle","삼각형",Triangle],
] as const;
const colors = ["#FFFFFF","#232323","#4472C4","#ED7D31","#A5A5A5","#FFC000","#5B9BD5","#70AD47","#C00000","#7030A0"];

function PaintChoices({set, value, label}: {set:(color:string)=>void; value?:string; label:string}) {
  return <>
    <h4>테마 색</h4>
    <div className="office-colors">
      {colors.map(color => <button key={color} aria-label={label + " " + color} title={color}
        style={{background:color}} onClick={() => set(color)}>{value === color && <Check size={13}/>}</button>)}
    </div>
    <button onClick={() => set("transparent")}><X size={15}/>{label} 없음</button>
    <label className="office-custom-color">다른 색
      <input type="color" aria-label={label+" 색"} value={value && value !== "transparent" ? value : "#4472C4"}
        onChange={event => set(event.target.value)}/>
    </label>
  </>;
}

export function DrawingTools({ shape, insert, extra, shapeMenu, expand, expanded, image, pictures, selected,
  layer, alignMenu, align, setFill, setStroke, setWeight, style, inspector }: {
  shape?: SlideElement; insert:(shape?:ShapeKind)=>void; extra:(preset:typeof EXTRA_SHAPES[number])=>void;
  shapeMenu:ReactNode; expand:()=>void; expanded:boolean; image:()=>void; pictures?:ReactNode; selected:boolean;
  layer:(where:"front"|"up"|"down"|"back")=>void; alignMenu:ReactNode; align:()=>void;
  setFill:(value:string)=>void; setStroke:(value:string)=>void; setWeight:(value:number)=>void;
  style:(patch:Partial<SlideElement>)=>void; inspector:()=>void;
}) {
  const [page, setPage] = useState(0);
  const items = [
    <button key="text" aria-label="텍스트" title="텍스트 상자" onClick={() => insert()}><Type size={15}/></button>,
    ...primaryShapes.map(([kind,name,Icon]) =>
      <button key={kind} aria-label={name+" 삽입"} title={name} onClick={() => insert(kind)}>
        <Icon size={16} rx={kind==="rect"?0:undefined} style={kind === "line" ? {transform:"rotate(-40deg)"} : undefined}/>
      </button>),
    ...EXTRA_SHAPES.map(preset => <button key={preset.id} aria-label={preset.name+" 삽입"} title={preset.name} onClick={() => extra(preset)}>
      <svg width="15" height="15" viewBox="-6 -6 112 112" aria-hidden="true">
        <path d={preset.d} fill="none" stroke="currentColor" strokeWidth={7}/>
      </svg>
    </button>),
    <button key="image" aria-label="이미지" title="그림 삽입" onClick={image}><ImageIcon size={16}/></button>,
  ];
  return <div className="ribbon-group drawing-group">
    <div className="drawing-controls">
      <div className="shape-strip">
        <div className="shape-strip-items">{items.slice(page * 6, page * 6 + 18)}</div>
        <div className="gallery-controls">
          <button title="이전 도형" aria-label="이전 도형" disabled={!page} onClick={() => setPage(0)}><ChevronUp size={12}/></button>
          <button title="다음 도형" aria-label="다음 도형" disabled={!!page} onClick={() => setPage(1)}><ChevronDown size={12}/></button>
          <button title="도형 더 보기" aria-label="도형" aria-expanded={expanded}
            onPointerDown={e=>e.stopPropagation()} onClick={expand}><i className="office-caret"/></button>
        </div>
        {expanded && shapeMenu}
      </div>
      <RibbonMenu large label="정렬" caption="정렬" icon={<RibbonIcon name="arrange"/>} disabled={!selected}>
        <button onClick={() => layer("front")}><ArrowUpToLine size={16}/>맨 앞으로 가져오기</button>
        <button onClick={() => layer("up")}><ArrowUp size={16}/>앞으로 가져오기</button>
        <button onClick={() => layer("down")}><ArrowDown size={16}/>뒤로 보내기</button>
        <button onClick={() => layer("back")}><ArrowDownToLine size={16}/>맨 뒤로 보내기</button>
        <hr/>
        <button onClick={align}><Rows3 size={16}/>개체 맞춤</button>
        <button onClick={inspector}><PanelRight size={16}/>크기 및 위치</button>
      </RibbonMenu>
      {alignMenu}
      {pictures ?? <>
      <RibbonMenu large label="빠른 스타일" caption="빠른 스타일" icon={<RibbonIcon name="styles"/>} disabled={!shape}>
        <h4>도형 스타일</h4>
        <div className="office-styles">
          {colors.slice(1).map(fill => <button key={fill} title={fill} aria-label={"스타일 " + fill}
            style={{background:fill, color:fill === "#FFC000" ? "#222" : "#fff"}}
            onClick={() => style({fill,stroke:fill,strokeWidth:2,fillOpacity:1,strokeOpacity:1,gradient:undefined,imageFill:undefined})}>Aa</button>)}
        </div>
      </RibbonMenu>
      <div className="drawing-stack">
        <RibbonMenu label="도형 채우기" caption="도형 채우기" disabled={!shape}
          icon={<PaintBucket size={16} style={{borderBottom:"3px solid "+(shape?.fill || "#f0b321")}}/>}>
          <PaintChoices label="도형 채우기" value={shape?.fill} set={setFill}/>
        </RibbonMenu>
        <RibbonMenu label="도형 윤곽선" caption="도형 윤곽선" disabled={!shape}
          icon={<Pencil size={16} style={{borderBottom:"3px solid "+(shape?.stroke || "#4472c4")}}/>}>
          <PaintChoices label="도형 선" value={shape?.stroke} set={setStroke}/>
          <hr/>
          <h4>두께</h4>
          {[1,2,3,4,6].map(width => <button key={width} onClick={() => setWeight(width)}>{width}px
            <span style={{width:96,borderTop:width+"px solid currentColor"}}/></button>)}
        </RibbonMenu>
        <RibbonMenu label="도형 효과" caption="도형 효과" icon={<RibbonIcon name="effects"/>} disabled={!shape}>
          <button onClick={() => style({shadow:undefined})}>그림자 없음</button>
          {([["오른쪽 아래",5,5],["아래쪽",0,6],["오른쪽",6,0]] as const).map(([title,dx,dy]) =>
            <button key={title} onClick={() => style({shadow:{dx,dy,blur:5,opacity:.35,color:"#000000"}})}>{title} 그림자</button>)}
        </RibbonMenu>
      </div>
      </>}
    </div>
    <span className="group-label">그리기</span>
  </div>;
}

export function SelectTools({all,pane}:{all:()=>void;pane:()=>void}) {
  return <RibbonMenu label="선택" caption="선택" icon={<MousePointer2 size={16}/>}>
    <button onClick={all}><SquareDashed size={16}/>모두 선택</button>
    <button onClick={pane}><Layers size={16}/>선택 창</button>
  </RibbonMenu>;
}
