import "./android-native";
import { List, ListOrdered } from "lucide-react";
import { DrawingTools, ParagraphTools, RibbonIcon, RibbonMenu, SelectTools, TextExtras } from "./HomeRibbon";
import { formatHomeText, HOME_TEXT_EVENT, reflowSlideLayout, resetPlaceholderPositions, type HomeTextCommand } from "./home-ribbon";
import {
  recordTextUndo,
  textUndoCheckpoints,
  type TextUndoSession,
} from "./text-undo";
import { version as desktopVersion } from "../package.json";
import UpdateDialog from "./UpdateDialog";
import { useAppUpdates, updateLabels } from "./updates";
import { isVideoFile, readVideo, VIDEO_ACCEPT, type DeferredVideos } from "./video";
import { isAudioFile, readAudio, AUDIO_ACCEPT } from "./audio";
import { AUDIO_ICON } from "./audio-icon";
import { PresentationAudio } from "./PresentationAudio";
import { AudioPreview } from "./AudioPreview";
import { usePresenterView } from "./PresenterView";
import { duplicateSlides, moveSlides, stepSlides, visitSlideLinks, dropMissingLinks, fitPastedElements } from "./slide-operations";
import { rotateElements } from "./canvas-resize";
import { documentCapacityError, type DocumentAddition } from "./document-limits";
import type { InkStroke } from "./presentation-ink";
import { fitTableRows } from "./table-layout";
import { sameDocument, sameValue } from "./document-changes";
import { arrangeElements, selectionUnits } from "./object-arrange";
import ObjectAlignMenu from "./ObjectAlignMenu";
import { pixelsToPoints, pointsToPixels, FONT_POINT_MIN, FONT_POINT_MAX } from "./font-units";
import { stepFontPixels, stepTextFontSizes } from "./text-font-size";
import { isElementHidden, moveLayers } from "./layers";
import { LayerPanel } from "./LayerPanel";
import { applyObjectFormat, captureInlineFormat, captureObjectFormat, PAINT_TEXT_EVENT, type FormatSample, type PaintTextDetail } from "./format-painter";
import "./format-painter.css";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { CSSProperties, ReactNode } from "react";
import { flushSync } from "react-dom";
import {
  ArrowLeft, FilePenLine, MonitorPlay, ClipboardCheck, BookOpen,
  AArrowUp,
  AArrowDown,
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  ArrowUpToLine,
  ArrowDownToLine,
  Bold,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Copy,
  Crop,
  EyeOff,
  File,
  FolderOpen,
  Grid2X2,
  Image as ImageIcon,
  Italic,
  Layers,
  LayoutTemplate,
  LockKeyhole,
  Maximize,
  Minus,
  MoreHorizontal,
  MousePointer2,
  PanelLeft,
  Play,
  Plus,
  Redo2,
  Save,
  Search,
  Replace,
  Settings2,
  Shapes,
  Square,
  StickyNote,
  Trash2,
  Type,
  Underline,
  Undo2,
  UnlockKeyhole,
  X,
  ZoomIn,
  Keyboard,
  Triangle,
  MoveUpRight,
  ArrowRight,
  LoaderCircle,
  AlertCircle,
  Presentation,
  FileDown,
  Printer,
  ClipboardPaste,
  Scissors,
  ChevronUp,
  Sun,
  Moon,
  PanelRight,
  Table2,
  BarChart3,
  Network,
  Smile,
  Images,
  Link as LinkIcon,
  CalendarDays,
  Hash,
  Sigma,
  Omega,
  Camera,
  Paintbrush,
  Volume2,
} from "lucide-react";
import FontManager from "./FontManager";
import CommandSearch from "./CommandSearch";
import FindReplacePanel from "./FindReplacePanel";
import ImageCropDialog from "./ImageCropDialog";
import { readEditableChart } from "./chart-editing";
import SlidePreview from "./SlidePreview";
import SlideThumbnails from "./SlideThumbnails";
import { usePrintRendering } from "./print-rendering";
import { androidPrintDocument, androidPrintHost } from "./android-print";
import { IMAGE_ACCEPT, assertImageCapacity, remainingAssetBytes, frameImageCrop, imageSize, readImageFile, type ImageCrop } from "./image-editing";
import { DEFAULT_SEARCH_OPTIONS, findDocumentText, replaceDocumentMatches, slideSearchText } from "./document-search";
import TextColorPalette from "./TextColorPalette";
import NumberInput from "./NumberInput";
import NotesPane from "./NotesPane";
import {
  copyElements,
  expandGroups,
  groupElements,
  ungroupElements,
} from "./object-groups";
import {
  applyTextFormatRanges,
  cssColorHex,
  trackTextFormat,
  setSelectedFontSize,
  pendingFontPixels,
  type InlineFormat,
} from "./text-formatting";
import { captureTextSelection, restoreTextSelection, selectedTextElement, textRangeAtOffsets } from "./text-selection";
import { TEXT_ALIGN_EVENT, uniformTextAlignment, type TextAlignmentDetail } from "./text-alignment";
import TextContextMenu from "./TextContextMenu";
import type { TextMenuSelection } from "./text-selection";
import ObjectContextMenu, { type ObjectMenuAction } from "./ObjectContextMenu";
import CanvasScrollbar from "./CanvasScrollbar";
import type {
  Deck,
  ShapeKind,
  Slide,
  SlideElement,
  TableCellFormat,
  PresentationFileContext,
  OpenPresentationFile,
} from "./types";
import { editText, patchText, scaleElement } from "./text-layout";
import {
  hasTextBullets,
  toggleTextBullets,
  toggleTextNumbering,
} from "./text-bullets";
import {
  blankDeck,
  duplicateSlide,
  element,
  newSlide,
  sampleDeck,
  slideTitle,
  THEMES,
  uid,
} from "./model";
import SlideCanvas, { SlideVisual } from "./SlideCanvas";
import { exportPptx, importPptx, parseDeckJson, validateDeck } from "./io";
import { mergePptxSources, replaceSlideTransition } from "./pptx-preservation";
import { clearClosedWindows, loadAutosave, saveAutosave, listRecoveryBackups, backupAutosave, AutosaveRecoveryError } from "./storage";
import { createRecoveryWriter } from "./recovery-writer";
import { useCloseGuard } from "./draft-guard";
import RecoveryBackups, { RecoveryNotice } from "./RecoveryBackups";
import { restoreWindowBuffer } from "./startup";
import type { RecentPresentationFile } from "./types";
import TableEditor from "./TableEditor";
import {
  createTableElement,
  tableCellStyle,
  validateTable,
  applyTableCellFormat,
} from "./table";
import { changeTableAxis, visibleTableCells, MAX_TABLE_ROWS } from "./table";
import {copyStudioTable,readStudioTable,pasteStudioTable} from './table-exchange';
import { parseTableClipboard, pasteTableClipboard } from "./table-clipboard";
import type { TableCellRange } from "./table";
import { selectionRange, type TableCellSelection } from "./table-selection";
import { InsertContentDialog } from "./InsertContentDialog";
import type { InsertContentKind } from "./insert-content";
import {
  FooterDialog,
  LinkDialog,
  PhotoAlbumDialog,
  imageElementFromData,
} from "./InsertExtras";
import { applyFooters, resolveDeckFields } from "./insert-fields";
import ScreenshotDialog from "./ScreenshotDialog";
import PresentationInk, { type PresentationInkHandle } from "./PresentationInk";
import { DEFAULT_SHAPE_FILL, EXTRA_SHAPES, shapeInsertionStyle } from "./shape-presets";
import { androidRuntime, useAndroidBack } from "./android-platform";
import { RibbonPager } from "./RibbonPager";
import { useShortAndroidWindow, useAndroidTabletEditor } from "./android-editor-layout";
import { useAndroidPresentation, usesAndroidPresentationWindow } from "./android-presentation";
import { ANDROID_FIT_VIEW, type AndroidZoomView } from "./android-zoom";
import AndroidReader, { type AndroidReaderHandle } from "./AndroidReader";
import AndroidEditorBar, { type AndroidEditorHandle } from "./AndroidEditorBar";
import AndroidPresentationControls from "./AndroidPresentationControls";
import "./android.css";

const androidConfig = window.__studioHostConfig;
const appVersion = androidRuntime && androidConfig?.studio === "slide"
  ? androidConfig.version ?? desktopVersion
  : desktopVersion;
const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
const shortcut = (key: string) => (isMac ? `⌘${key}` : `Ctrl+${key}`);

type History = {
  past: Deck[];
  present: Deck;
  future: Deck[];
  textUndo?: TextUndoSession;
};
type Tab = "home" | "insert" | "design" | "transitions" | "slideshow" | "review" | "view" | "help" | "format";
const ribbonTabs: [Tab, string, string][] = [
  ["home", "홈", "H"], ["insert", "삽입", "N"], ["design", "디자인", "G"],
  ["transitions", "전환", "K"], ["slideshow", "슬라이드 쇼", "S"],
  ["review", "검토", "R"], ["view", "보기", "W"], ["help", "도움말", "Y"],
];
const pptxName = (name: string) => (name.trim().replace(/(?:\.(?:pptx|slide))+$/i, "") || "프레젠테이션1") + ".pptx";
const contextualLabels = {
  text: "도형 서식", shape: "도형 서식", image: "그림 서식", table: "표 디자인",
  chart: "차트 디자인", video: "비디오 서식", audio: "오디오 서식",
};
type Modal =
  | "updates"
  | "recovery"
  | "image-crop"
  | "fonts"
  | "new"
  | "library"
  | "shortcuts"
  | "import"
  | "table"
  | "album"
  | "link"
  | "footer"
  | "screenshot"
  | InsertContentKind
  | null;
const contentDialogs: InsertContentKind[] = [
  "chart",
  "diagram",
  "icons",
  "wordart",
  "equation",
  "symbol",
];
type ImageTarget = { deckId: string; slideId: string; elementId: string; src: string };
const LIMIT = 60;
const clone = <T,>(value: T): T => structuredClone(value);
const round = (n: number) => Math.round(n * 10) / 10;
const tableClipboardText = (cells: string[][]) =>
  cells
    .map((row) =>
      row
        .map((value) =>
          /[\t\n\r"]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value,
        )
        .join("\t"),
    )
    .join("\n");
const editingTarget = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) ||
    target.isContentEditable);
// These flyouts own their open state inside ribbon components. Check the
// mounted controls at dispatch time, including native menu/clipboard events.
const ribbonFlyoutOpen = () => !!document.querySelector(".ribbon:not([hidden]) .office-options, .command-popover");
function Tool({
  icon,
  children,
  onClick,
  active,
  disabled,
  title,
  small = false,
  expanded,
  preserveTextSelection = false,
}: {
  icon: ReactNode;
  children?: ReactNode;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
  title?: string;
  small?: boolean;
  expanded?: boolean;
  preserveTextSelection?: boolean;
}) {
  return (
    <button
      className={`tool ${small ? "small" : ""} ${active ? "active" : ""}`}
      onClick={onClick}
      aria-expanded={expanded}
      onPointerDown={expanded === undefined ? undefined : event => event.stopPropagation()}
      data-text-selection-control={preserveTextSelection || undefined}
      onMouseDown={
        preserveTextSelection ? (event) => event.preventDefault() : undefined
      }
      disabled={disabled}
      title={title}
      aria-label={typeof children === "string" ? children : title}
      aria-pressed={active === undefined ? undefined : active}
    >
      {icon}
      {children && <span>{children}</span>}
    </button>
  );
}
function NumberField({
  label,
  value,
  onChange,
  min = -10000,
  max = 10000,
  step = 1,
  disabled,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
}) {
  return (
    <label className="number-field">
      <span>{label}</span>
      <NumberInput
        aria-label={label}
        value={round(value)}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onChange={onChange}
      />
    </label>
  );
}
function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (c: string) => void;
}) {
  return (
    <label className="color-field">
      <span>{label}</span>
      <span className="color-input">
        <input
          type="color"
          value={value === "transparent" ? "#FFFFFF" : value}
          aria-label={label}
          onChange={(e) => onChange(e.target.value)}
        />
        <code>{value === "transparent" ? "없음" : value.toUpperCase()}</code>
      </span>
    </label>
  );
}

function LibraryContents({
  compact = false,
  onOpen,
  onNew,
  notify,
}: {
  compact?: boolean;
  onOpen: (id: string) => Promise<void>;
  onNew: () => void;
  notify: (message: string) => void;
}) {
  const [documents, setDocuments] = useState<RecentPresentationFile[] | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  useEffect(() => {
    let disposed = false;
    const load = async () => {
      try {
        const saved = await window.desktop?.recentFiles?.() ?? [];
        if (!disposed) setDocuments(saved);
      } catch {
        if (!disposed) {
          setDocuments([]);
          notify("최근 파일 목록을 불러오지 못했습니다.");
        }
      }
    };
    void load();
    return () => {
      disposed = true;
    };
  }, [notify]);
  const open = async (id: string) => {
    setOpening(id);
    try {
      await onOpen(id);
    } catch {
      notify("원본 파일을 열 수 없습니다. 파일이 이동되거나 삭제되었는지 확인하세요.");
      try { setDocuments(await window.desktop?.recentFiles?.() ?? []); } catch {}
    } finally {
      setOpening(null);
    }
  };
  return (
    <>
      {compact ? <h2>최근 항목</h2> : <>
      <div className="dialog-eyebrow">YOUR WORKSPACE</div>
      <h2>내 프레젠테이션</h2>
      <p>최근에 열거나 저장한 실제 파일입니다. 삭제되거나 이동한 파일은 제외합니다.</p>
      </>}
      {documents === null && (
        <p role="status">최근 파일을 확인하고 있습니다.</p>
      )}
      {documents?.length === 0 && <p>최근 파일이 없습니다. 파일을 열거나 PPTX로 저장하면 여기에 표시됩니다.</p>}
      <div className="library-grid">
        {!compact && <button className="library-new" onClick={onNew}>
          <Plus size={27} />
          <strong>새 프레젠테이션</strong>
        </button>}
        {documents?.map((file) => (
          <button key={file.id} className="library-file" title={file.path}
            aria-label={`파일 열기: ${file.name}`}
            disabled={!file.available || opening !== null}
            onClick={() => void open(file.id)}>
            <Presentation size={36} aria-hidden="true" />
            <strong>{file.name}</strong>
            <small>{file.path}</small>
            {!file.available && <small>파일에 접근할 수 없습니다.</small>}
            {opening === file.id && <small role="status">열고 있습니다.</small>}
          </button>
        ))}
      </div>
    </>
  );
}

export default function App() {
  const androidTablet = useAndroidTabletEditor();
  const androidPhoneEditor = androidRuntime && !androidTablet;
  const [androidMode, setAndroidMode] = useState<"view" | "edit">("view");
  const [androidHome, setAndroidHome] = useState(true);
  const [androidHasDocument, setAndroidHasDocument] = useState(false);
  const [androidRecovery, setAndroidRecovery] = useState<Deck | null>(null);
  const androidReadOnly = androidRuntime && androidMode === "view";
  useEffect(() => {
    if (!androidRuntime) return;
    const root = document.documentElement;
    if (androidTablet && !androidReadOnly) root.dataset.studioEditorLayout = "tablet";
    else delete root.dataset.studioEditorLayout;
    return () => { delete root.dataset.studioEditorLayout; };
  }, [androidTablet, androidReadOnly]);
  const mutationAllowed = useRef(!androidReadOnly);
  mutationAllowed.current = !androidReadOnly;
  const androidReader = useRef<AndroidReaderHandle>(null);
  const androidEditor = useRef<AndroidEditorHandle>(null);
  const androidOriginal = useRef<File | null>(null);
  const [androidHasOriginal, setAndroidHasOriginal] = useState(false);
  const updates = useAppUpdates();
  const printRendering = usePrintRendering();
  const [includeHidden, setIncludeHidden] = useState(false);
  const windowsEditor = window.desktop?.platform === "win32";
  const newDeckTheme = windowsEditor ? "office" : "studio";
  const [history, setHistory] = useState<History>(() => ({
    past: [],
    present: (() => {
      const initial = window.desktop?.initialLayout;
      if (initial === "sample") return sampleDeck();
      const next = blankDeck(newDeckTheme);
      if (initial && initial !== "title") next.slides = [newSlide(initial, next.theme)];
      return next;
    })(),
    future: [],
  }));
  const deck = useMemo(
    () => resolveDeckFields(history.present),
    [history.present],
  );
  const visibleCount = deck.slides.reduce((n, slide) => n + Number(!slide.hidden), 0);
  const outputCount = includeHidden ? deck.slides.length : visibleCount;
  const deckRef = useRef(deck);
  deckRef.current = deck;
  // Generated date/slide-number fields belong to the view. Transactions must
  // begin with the authored document, not that lazily resolved view.
  const documentRef = useRef(history.present);
  documentRef.current = history.present;
  const [activeId, setActiveId] = useState(deck.slides[0].id);
  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;
  const activeIndex = Math.max(
    0,
    deck.slides.findIndex((s) => s.id === activeId),
  );
  const slide = deck.slides[activeIndex];
  const [selected, setSelected] = useState<string[]>([]);
  const [slideSelection, setSlideSelection] = useState<string[]>([]);
  const selectedSlideIds = slideSelection.includes(activeId)
    ? slideSelection.filter((id) => deck.slides.some((s) => s.id === id))
    : [activeId];
  const slideAnchor = useRef<string | null>(null);
  // undefined follows the active slide; null is the gap after the final slide.
  const [slideInsertBefore, setSlideInsertBefore] = useState<string | null>();
  const insertIndex = slideInsertBefore === undefined ? activeIndex + 1
    : slideInsertBefore === null ? deck.slides.length
      : deck.slides.findIndex((s) => s.id === slideInsertBefore);
  const slideInsertIndex = insertIndex < 0 ? activeIndex + 1 : insertIndex;
  const [slideMenu, setSlideMenu] = useState<{ x: number; y: number; insertion?: boolean } | null>(
    null,
  );
  const dragSlideIds = useRef<string[]>([]);
  const [alignScope, setAlignScope] = useState<"slide" | "selection">(
    "selection",
  );
  const [editing, setEditing] = useState<string | null>(null);
  const [formatSample, setFormatSample] = useState<FormatSample | null>(null);
  const [painterMode, setPainterMode] = useState<"once" | "repeat" | null>(null);
  const nudgeKey = useRef<string | null>(null);
  const [inlineFormat, setInlineFormat] = useState<
    Record<InlineFormat, boolean>
  >({ bold: false, italic: false, underline: false });
  const ribbonTextSelection = useRef<TextMenuSelection | undefined>(undefined);
  const [inlineTextStyle, setInlineTextStyle] = useState({
    fontFamily: "Arial",
    fontSize: 32,
    color: "#233D35",
    align: "left",
  });
  useEffect(() => {
    if (!editing) return;
    const read = () => {
      const host = document.querySelector<HTMLElement>(".editing-text");
      if (!host || !captureTextSelection(host)) return;
      let parent = selectedTextElement(host);
      if (parent) {
        // Imported list separators use a zero-size span for a logical space.
        // Show the surrounding marker's font rather than a meaningless 0.
        while (parent !== host && getComputedStyle(parent).fontSize === "0px")
          parent = parent.parentElement ?? host;
        const css = getComputedStyle(parent);
        setInlineTextStyle({
          fontFamily: css.fontFamily
            .split(",")[0]
            .replace(/^["']|["']$/g, "")
            .trim(),
          fontSize: pendingFontPixels(host) ?? parseFloat(css.fontSize),
          color: cssColorHex(css.color) ?? "#233D35",
          align: css.textAlign,
        });
      }
      setInlineFormat({
        bold: document.queryCommandState("bold"),
        italic: document.queryCommandState("italic"),
        underline: document.queryCommandState("underline"),
      });
    };
    read();
    document.addEventListener("selectionchange", read);
    document.addEventListener("input", read);
    return () => {
      document.removeEventListener("selectionchange", read);
      document.removeEventListener("input", read);
    };
  }, [editing]);
  const selectedElement = slide.elements.find((e) => e.id === selected[0]);
  useEffect(() => {
    // Undoing an alignment/format change should leave the surviving objects
    // selected so the user can immediately adjust them again. Drop only IDs
    // removed by the restored document; hidden layers remain selectable.
    setSelected(current => {
      const ids = new Set(slide.elements.map(element => element.id));
      const next = current.filter(id => ids.has(id));
      return next.length === current.length ? current : next;
    });
  }, [slide.id, slide.elements]);
  const selectedShapes = slide.elements.filter(
    (element) => element.type === "shape" && selected.includes(element.id),
  );
  const shapeStyleTarget =
    selectedShapes.find((element) => !element.locked) ?? selectedShapes[0];
  const shapeStylesDisabled = !selectedShapes.some((element) => !element.locked);
  const [tableSelection, setTableSelection] =
    useState<TableCellSelection | null>(null);
  const activeTableSelection =
    selected.length === 1 &&
    selectedElement?.type === "table" &&
    !selectedElement.locked &&
    tableSelection?.elementId === selectedElement.id
      ? tableSelection
      : null;
  const tableRange = activeTableSelection
    ? selectionRange(activeTableSelection)
    : undefined;
  const textCapable =
    !!selectedElement &&
    ["text", "shape", "table"].includes(selectedElement.type);
  const selectedTextStyle = selectedElement?.table
    ? tableCellStyle(
        selectedElement.table,
        activeTableSelection?.focus.row ?? 0,
        activeTableSelection?.focus.column ?? 0,
      )
    : selectedElement;
  const patchSelectedText = (patch: Partial<SlideElement>) =>
    changeSlide((s) => ({
      ...s,
      elements: s.elements.map((el) => {
        if (!selected.includes(el.id) || el.locked) return el;
        if (!el.table) return patchText(el, patch);
        const range =
          el.id === activeTableSelection?.elementId && tableRange
            ? tableRange
            : {
                startRow: 0,
                endRow: el.table.cells.length - 1,
                startColumn: 0,
                endColumn: el.table.cells[0].length - 1,
              };
        return fitTableRows({
          ...el,
          table: applyTableCellFormat(
            el.table,
            range,
            patch as TableCellFormat,
          ),
        });
      }),
    }));
  useEffect(() => {
    if (!activeTableSelection || !selectedElement?.table) {
      if (tableSelection) setTableSelection(null);
      return;
    }
    const clamp = (cell: { row: number; column: number }) => ({
      row: Math.min(cell.row, selectedElement.table!.cells.length - 1),
      column: Math.min(cell.column, selectedElement.table!.cells[0].length - 1),
    });
    const anchor = clamp(activeTableSelection.anchor),
      focus = clamp(activeTableSelection.focus);
    if (
      anchor.row !== activeTableSelection.anchor.row ||
      anchor.column !== activeTableSelection.anchor.column ||
      focus.row !== activeTableSelection.focus.row ||
      focus.column !== activeTableSelection.focus.column
    )
      setTableSelection({ ...activeTableSelection, anchor, focus });
  }, [selected, selectedElement, activeId, tableSelection]);
  const [tab, setTab] = useState<Tab>("home");
  const contextLabel = selectedElement ? contextualLabels[selectedElement.type] : undefined;
  useEffect(() => {
    if (tab === "format" && !contextLabel) setTab("home");
  }, [tab, contextLabel]);
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState("");
  const [findReplacement, setFindReplacement] = useState("");
  const [findOptions, setFindOptions] = useState(DEFAULT_SEARCH_OPTIONS);
  const [findIndex, setFindIndex] = useState(0);
  const [findNavigationVersion, setFindNavigationVersion] = useState(0);
  const [findReplaceMode, setFindReplaceMode] = useState(false);
  const [findFocusVersion, setFindFocusVersion] = useState(0);
  const findResults = useMemo(() => findOpen
    ? findDocumentText(deck, findQuery, findOptions)
    : { matches: [], truncated: false }, [deck, findQuery, findOptions, findOpen]);
  const activeFindIndex = Math.min(findIndex, Math.max(0, findResults.matches.length - 1));
  const activeFindMatch = findResults.matches[activeFindIndex];
  const [ready, setReady] = useState(false);
  const [androidIncomingFile, setAndroidIncomingFile] = useState<File | null>(null);
  const [hasRecoveryBackups, setHasRecoveryBackups] = useState(false);
  const [autosaveBlocked, setAutosaveBlocked] = useState(false);
  const autosaveBlockedRef = useRef(false);
  const recoveryWriter = useRef<ReturnType<typeof createRecoveryWriter> | null>(null);
  const [saveStatus, setSaveStatus] = useState<"saving" | "saved" | "error">(
    "saving",
  );
  // The window's recovery buffer is not a saved PPTX. Keep the last file
  // snapshot so autosave cannot silently authorize discarding a user's work.
  const [fileSnapshot, setFileSnapshot] = useState<Deck | null>(history.present);
  const [fileContext, setFileContext] = useState<PresentationFileContext>();
  const hasFileChanges = useMemo(
    () => !sameDocument(history.present, fileSnapshot),
    [history.present, fileSnapshot],
  );
  const restoredFileChanges = useRef((() => {
    try { return restoreWindowBuffer && sessionStorage.getItem("slide-studio-file-dirty") === "true"; }
    catch { return false; }
  })());
  const [toast, setToast] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const [busy, setBusy] = useState("");
  const printing = useRef(false);
  const savingPptx = useRef(false);
  const openingFile = useRef(false);
  const [openRequestVersion, setOpenRequestVersion] = useState(0);
  const [requestedFile, setRequestedFile] = useState<OpenPresentationFile | null>(null);
  const takingRequestedFile = useRef(false);
  const openingRequestedFile = useRef(false);
  const [modal, setModal] = useState<Modal>(null);
  const modalRef = useRef<Modal>(modal);
  modalRef.current = modal;
  const modalInstance = useRef(0);
  useLayoutEffect(() => {
    modalInstance.current++;
  }, [modal]);
  const [tableEditId, setTableEditId] = useState<string | null>(null);
  const [chartEditId, setChartEditId] = useState<string | null>(null);
  const selectedEditableChart = useMemo(() => readEditableChart(selectedElement?.chart), [selectedElement?.chart]);
  const [tableEditRange, setTableEditRange] = useState<TableCellRange>();
  const [footerInitial, setFooterInitial] = useState<
    "footer" | "date" | "number"
  >("footer");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [menu, setMenu] = useState<"file" | "layout" | "relayout" | "shape" | "align" | null>(null);
  const [objectMenu, setObjectMenu] = useState<{ x: number; y: number } | null>(
    null,
  );
  const [textMenu, setTextMenu] = useState<{
    x: number;
    y: number;
    selection: TextMenuSelection;
  } | null>(null);
  const [colorPalette, setColorPalette] = useState<{
    x: number;
    y: number;
    color: string;
    selection?: TextMenuSelection;
    partial: boolean;
    ids: string[];
    slideId: string;
  } | null>(null);
  const colorSelection = useRef<TextMenuSelection | undefined>(undefined);
  const closeObjectMenu = useCallback(() => setObjectMenu(null), []);
  const [layout, setLayout] = useState(window.desktop?.initialLayout === "sample" ? "title" : window.desktop?.initialLayout || "title");
  const [zoom, setZoom] = useState<number | null>(null);
  const [fitScale, setFitScale] = useState(0.6);
  const scale = zoom === null ? fitScale : zoom;
  const minimumZoom = Math.min(0.2, fitScale, scale);
  const shortWindow = useShortAndroidWindow();
  const [regularNotes, setRegularNotes] = useState(!androidPhoneEditor);
  const [shortNotes, setShortNotes] = useState(false);
  const notesVisible = shortWindow ? shortNotes : regularNotes;
  const setNotesVisible = shortWindow ? setShortNotes : setRegularNotes;
  const [grid, setGrid] = useState(false);
  const [gridVisible, setGridVisible] = useState(false);
  const [smartGuides, setSmartGuides] = useState(true);
  const [guides, setGuides] = useState(false);
  const [sorter, setSorter] = useState(false);
  useEffect(() => { if (sorter && tab === "format") setTab("home"); }, [sorter, tab]);
  const [inspectorVisible, setInspectorVisible] = useState(false);
  const [inspectorMode, setInspectorMode] = useState<"format" | "layers">("format");
  const openInspector = (mode: "format" | "layers" = "format") => {
    setInspectorMode(mode);
    setInspectorVisible(true);
  };
  const [regularCollapsed, setRegularCollapsed] = useState(false);
  const [shortCollapsed, setShortCollapsed] = useState(true);
  const ribbonCollapsed = shortWindow ? shortCollapsed : regularCollapsed;
  const setRibbonCollapsed = shortWindow ? setShortCollapsed : setRegularCollapsed;
  const ribbonRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!androidRuntime) return;
    setShortCollapsed(true);
    setShortNotes(false);
  }, [shortWindow]);
  const [rulerVisible, setRulerVisible] = useState(false);
  const themePreference = window.desktop?.platform === "win32" ? "slide-studio-windows-theme" : "slide-studio-chrome";
  const [chromeTheme, setChromeTheme] = useState<"dark" | "light">(() => {
    const fallback = window.desktop?.platform === "win32" ? "light" : "dark";
    try {
      const saved = localStorage.getItem(themePreference);
      return saved === "light" || saved === "dark" ? saved : fallback;
    } catch { return fallback; }
  });
  const [presenting, setPresenting] = useState(false);
  const [androidPresentationZoom, setAndroidPresentationZoom] = useState<AndroidZoomView>(ANDROID_FIT_VIEW);
  const [androidPresentationTool, setAndroidPresentationTool] = useState("arrow");
  useAndroidPresentation(presenting, deck.width >= deck.height, () => stopPresent());
  const [androidBackgrounded, setAndroidBackgrounded] = useState(androidRuntime && document.hidden);
  useEffect(() => {
    if (!androidRuntime) return;
    const visibility = () => setAndroidBackgrounded(document.hidden);
    document.addEventListener("visibilitychange", visibility);
    return () => document.removeEventListener("visibilitychange", visibility);
  }, []);
  useEffect(() => {
    setObjectMenu(null);
    setTextMenu(null);
    setColorPalette(null);
  }, [activeId, deck.id, modal, presenting, sorter]);
  const presentationActive = useRef(false);
  const presentationView = useRef<HTMLDivElement>(null);
  const [deferredVideos, setDeferredVideos] = useState<DeferredVideos>();
  const presentationInk = useRef<PresentationInkHandle>(null);
  const browserPresentationFullscreen = useRef(false);
  const browserFullscreenExitPending = useRef(false);
  const [presentIndex, setPresentIndex] = useState(0);
  const [presentEnded, setPresentEnded] = useState(false);
  const presentationPosition = useRef({ index: 0, ended: false });
  const presentationOrigin = useRef(activeId);
  const presentationNumber = useRef("");
  const presentationWheel = useRef({
    previousMagnitude: 0,
    delta: 0,
    lastEvent: -Infinity,
    navigated: false,
    direction: 0,
  });
  const [presentNotes, setPresentNotes] = useState(false);
  const [blackout, setBlackout] = useState(false);
  const [whiteout, setWhiteout] = useState(false);
  const [pendingInk, setPendingInk] = useState<Record<
    string,
    InkStroke[]
  > | null>(null);
  const [windowSize, setWindowSize] = useState({
    w: window.innerWidth,
    h: window.innerHeight,
  });
  const [androidPresentationSize, setAndroidPresentationSize] = useState({ w: innerWidth, h: innerHeight });
  useLayoutEffect(() => {
    if (!androidRuntime || !presenting || !presentationView.current) return;
    const observer = new ResizeObserver(([entry]) => {
      setAndroidPresentationSize({ w: Math.max(1, entry.contentRect.width), h: Math.max(1, entry.contentRect.height) });
    });
    observer.observe(presentationView.current);
    return () => observer.disconnect();
  }, [presenting]);
  const [dragSlide, setDragSlide] = useState<number | null>(null);
  const [dropSlide, setDropSlide] = useState<number | null>(null);
  const canvasArea = useRef<HTMLDivElement>(null);
  const thumbnailList = useRef<HTMLDivElement>(null);
  const wheelGesture = useRef({
    delta: 0,
    lastEvent: -Infinity,
    navigated: false,
    direction: 0,
  });
  const imageInput = useRef<HTMLInputElement>(null);
  const imageReplaceInput = useRef<HTMLInputElement>(null);
  const imageOperationVersion = useRef(0);
  const imageReplaceTarget = useRef<{ target: ImageTarget; version: number } | null>(null);
  const [cropImage, setCropImage] = useState<{ target: ImageTarget; element: SlideElement } | null>(null);
  const videoInput = useRef<HTMLInputElement>(null);
  const audioInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const transaction = useRef<Deck | null>(null);
  const clipboard = useRef<{
    pptxSources?: Deck["pptxSources"];
    elements?: SlideElement[];
    slide?: Slide;
    slides?: Slide[];
    cutDeckId?: string;
    origin?: { id:string; width:number; height:number; order:string[] };
    cells?: string[][];
    cellStyles?: TableCellFormat[][];
  }>({});
  const clipboardToken = useRef("");
  const clipboardRequest = useRef(0);
  const clipboardContext = useRef(0);
  // A permission prompt/read may outlive the selection that requested paste.
  // An epoch also catches changing away and back to the original location.
  useLayoutEffect(() => {
    clipboardContext.current++;
  }, [history.present, activeId, selected, slideSelection, tableSelection,
    editing, modal, presenting, sorter, ready, busy, slideInsertBefore]);
  const loadedRef = useRef(false);

  useEffect(() => {
    document.documentElement.dataset.chrome = chromeTheme;
    try {
      localStorage.setItem(themePreference, chromeTheme);
    } catch {
      /* Optional preference storage. */
    }
    void window.desktop?.setChromeTheme?.(chromeTheme).catch(() => {});
  }, [chromeTheme]);
  useEffect(() => {
    const filename = fileContext?.path.split(/[\\/]/).pop();
    document.title = (hasFileChanges || pendingInk ? "* " : "") + (filename || deck.name) + " — Slide Studio";
  }, [deck.name, fileContext, hasFileChanges, pendingInk]);

  const notify = useCallback((message: string) => {
    setToast(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 4200);
  }, []);
  const capacityNotice = useRef<string | null>(null);
  const commit = useCallback((update: (d: Deck) => Deck) => {
    if (!mutationAllowed.current) return;
    setHistory((h) => {
      if (!mutationAllowed.current) return h;
      const next = update(h.present);
      if (sameDocument(next, h.present)) return h;
      const error = documentCapacityError(next);
      if (error) {
        if (!capacityNotice.current) {
          capacityNotice.current = error;
          // React may replay an updater. Report once after it has completed,
          // without changing history, dirty state or the recovery document.
          queueMicrotask(() => {
            const message = capacityNotice.current;
            capacityNotice.current = null;
            if (message) notify(message);
          });
        }
        return h;
      }
      return {
        past: [...h.past, h.present].slice(-LIMIT),
        present: next,
        future: [],
      };
    });
  }, [notify]);
  const begin = useCallback(() => {
    if (!mutationAllowed.current) return;
    // All document updates are immutable. Reuse the snapshot, including large
    // embedded images, instead of cloning the entire deck on each edit.
    if (!transaction.current) transaction.current = documentRef.current;
  }, []);
  const preview = useCallback((update: (d: Deck) => Deck) => {
    if (!mutationAllowed.current) return;
    setHistory((h) => {
      if (!mutationAllowed.current) return h;
      const next = update(h.present);
      return sameValue(next, h.present) ? h : { ...h, present: next };
    });
  }, []);
  // Keep unchanged artwork memoizable while typing. A different active slide
  // gets its own callback so a late measurement cannot resize another slide.
  const resizeText = useCallback((id: string, height: number) => {
    preview(d => {
      const target = d.slides.find(s => s.id === slide.id);
      const element = target?.elements.find(e => e.id === id);
      if (!element?.autoHeight || element.locked || Math.abs(element.height-height) < 1) return d;
      return {...d,slides:d.slides.map(s => s !== target ? s : {
        ...s,elements:s.elements.map(e => e.id === id ? {...e,height} : e),
      })};
    });
  },[preview,slide.id]);
  const previewText = useCallback(
    (
      update: (d: Deck) => Deck,
      id: string,
      inputType: string,
      row?: number,
      column?: number,
    ) => {
      if (!mutationAllowed.current) return;
      // Native Save can finish a transaction without blurring the text editor.
      // Further typing must start a new transaction for document-level undo.
      if (!transaction.current) transaction.current = documentRef.current;
      setHistory((h) => {
        const next = update(h.present);
        if (sameValue(next, h.present)) return h;
        return {
          ...h,
          present: next,
          textUndo: recordTextUndo(
            h.textUndo,
            h.present,
            next,
            id,
            inputType,
            row,
            column,
          ),
        };
      });
    },
    [],
  );
  const finish = useCallback(() => {
    const before = transaction.current;
    transaction.current = null;
    if (before)
      setHistory((h) =>
        sameDocument(before, h.present) || (h.textUndo?.cursor === 0 && !h.textUndo.atomic)
          ? { ...h, textUndo: undefined }
          : {
              past: [
                ...h.past,
                ...(h.textUndo ? textUndoCheckpoints(h.textUndo) : [before]),
              ].slice(-LIMIT),
              present: h.present,
              future: [],
            },
      );
  }, []);
  const cancel = useCallback(() => {
    const before = transaction.current;
    transaction.current = null;
    if (before)
      setHistory((h) => ({ ...h, present: before, textUndo: undefined }));
  }, []);
  const closeTextMenu = useCallback(
    (endEditing = false) => {
      if (endEditing) {
        finish();
        setEditing(null);
      }
      setTextMenu(null);
    },
    [finish],
  );
  const undo = useCallback(() => {
    if (!mutationAllowed.current) return;
    setSlideInsertBefore(undefined);
    setEditing(null);
    transaction.current = null;
    setHistory((h) =>
      h.past.length
        ? {
            past: h.past.slice(0, -1),
            present: h.past[h.past.length - 1],
            future: [h.present, ...h.future],
          }
        : h,
    );
  }, []);
  const redo = useCallback(() => {
    if (!mutationAllowed.current) return;
    setSlideInsertBefore(undefined);
    setEditing(null);
    transaction.current = null;
    setHistory((h) =>
      h.future.length
        ? {
            past: [...h.past, h.present],
            present: h.future[0],
            future: h.future.slice(1),
          }
        : h,
    );
  }, []);
  const inlineUndoAvailable = !!editing && !!history.textUndo && history.textUndo.cursor > 0;
  const inlineRedoAvailable = !!editing && !!history.textUndo &&
    history.textUndo.cursor < history.textUndo.entries.length - 1;
  const pendingPreview = !editing && !!transaction.current &&
    !sameDocument(transaction.current, history.present);
  const runToolbarHistory = (direction: "undo" | "redo") => {
    if (!mutationAllowed.current) return;
    const host = document.querySelector<HTMLElement>(".editing-text");
    const inlineAvailable = direction === "undo" ? inlineUndoAvailable : inlineRedoAvailable;
    if (host && inlineAvailable) {
      // Keep Chromium's text edit grouping and selection, just like the keyboard
      // shortcut. Blurring first would discard the inline redo branch.
      host.focus();
      document.execCommand(direction);
      return;
    }
    finish();
    if (direction === "undo") undo();
    else redo();
  };
  const changeSlide = (update: (s: Slide) => Slide) =>
    commit((d) => ({
      ...d,
      slides: d.slides.map((s) => (s.id === slide.id ? update(s) : s)),
    }));
  const updateSelected = (patch: Partial<SlideElement>) =>
    changeSlide((s) => ({
      ...s,
      elements: s.elements.map((e) =>
        selected.includes(e.id) && !e.locked ? patchText(e, patch) : e,
      ),
    }));
  const updateSelectedShapes = (update: (element: SlideElement) => SlideElement) => {
    if (shapeStylesDisabled) return;
    changeSlide((s) => ({
      ...s,
      elements: s.elements.map((element) =>
        element.type === "shape" && selected.includes(element.id) && !element.locked
          ? update(element)
          : element,
      ),
    }));
  };
  const setShapeFill = (fill: string) =>
    updateSelectedShapes((element) => ({ ...element, fill, gradient: undefined, imageFill: undefined }));
  const setShapeStroke = (stroke: string) =>
    updateSelectedShapes((element) => ({
      ...element,
      stroke,
      strokeWidth: element.strokeWidth || 2,
      strokeOpacity: element.strokeOpacity === 0 ? undefined : element.strokeOpacity,
    }));
  const setShapeStrokeWidth = (strokeWidth: number) =>
    updateSelectedShapes((element) => ({
      ...element,
      strokeWidth,
      stroke: element.stroke && element.stroke !== "transparent" ? element.stroke : "#233D35",
      strokeOpacity: element.strokeOpacity === 0 ? undefined : element.strokeOpacity,
    }));
  const selectSlide = (
    id: string,
    modifiers?: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean },
  ) => {
    setSlideInsertBefore(undefined);
    if (modifiers?.shiftKey) {
      const anchor = deck.slides.findIndex(
          (s) => s.id === (slideAnchor.current ?? activeId),
        ),
        index = deck.slides.findIndex((s) => s.id === id);
      setSlideSelection(
        deck.slides
          .slice(Math.min(anchor, index), Math.max(anchor, index) + 1)
          .map((s) => s.id),
      );
    } else if (modifiers?.ctrlKey || modifiers?.metaKey) {
      setSlideSelection(
        selectedSlideIds.includes(id)
          ? selectedSlideIds.length > 1
            ? selectedSlideIds.filter((v) => v !== id)
            : [id]
          : [...selectedSlideIds, id],
      );
    } else {
      setSlideSelection([id]);
      slideAnchor.current = id;
    }
    setSlideMenu(null);
    finish();
    setActiveId(
      (modifiers?.ctrlKey || modifiers?.metaKey) &&
        selectedSlideIds.includes(id) &&
        selectedSlideIds.length > 1
        ? selectedSlideIds.find((v) => v !== id)!
        : id,
    );
    setSelected([]);
    setEditing(null);
    setMenu(null);
  };
  const replaceDeck = (next: Deck, videos?: DeferredVideos) => {
    setIncludeHidden(false);
    setDeferredVideos(videos);
    // A file dialog/import started in the editor can finish after a show starts.
    // Leave the old deck's presentation before its slide indexes become invalid.
    if (presentationActive.current) stopPresent();
    setHistory({ past: [], present: next, future: [] });
    setFileContext(undefined);
    setFileSnapshot(next);
    transaction.current = null;
    setActiveId(next.slides[0].id);
    setSlideInsertBefore(undefined);
    setSelected([]);
    setEditing(null);
    setModal(null);
    setMenu(null);
    setZoom(null);
    setSorter(false);
    setWarnings([]);
    setToast("");
    setFindOpen(false);
    setFindIndex(0);
    imageOperationVersion.current++;
    imageReplaceTarget.current = null;
    setCropImage(null);
    if (androidRuntime) {
      setAndroidMode("view"); setAndroidHome(false); setAndroidHasDocument(true);
      androidOriginal.current = null; setAndroidHasOriginal(false);
      setNotesVisible(false); setInspectorVisible(false);
    }
  };

  const openFind = (replace = false) => {
    const host = document.querySelector<HTMLElement>(".editing-text");
    const text = host ? captureTextSelection(host)?.range.toString() : undefined;
    if (text && text.length <= 2000 && !/[\r\n]/.test(text)) { setFindQuery(text); setFindIndex(0); }
    finish();
    setEditing(null);
    setFindOpen(true);
    setFindReplaceMode(replace);
    setFindFocusVersion(value => value + 1);
    setMenu(null);
    setObjectMenu(null);
    setTextMenu(null);
    setColorPalette(null);
  };
  const closeFind = () => {
    setFindOpen(false);
    requestAnimationFrame(() => {
      const target = selected[0]
        ? `.editable-slide [data-element-id="${CSS.escape(selected[0])}"]`
        : '.thumbnail-button[aria-current="true"]';
      document.querySelector<HTMLElement>(target)?.focus({ preventScroll: true });
    });
  };
  const replaceFoundText = (all: boolean) => {
    if (findResults.truncated) return;
    const matches = all ? findResults.matches : activeFindMatch ? [activeFindMatch] : [];
    try {
      const result = replaceDocumentMatches(history.present, matches, findReplacement);
      if (result.count) commit(() => result.deck);
      notify(result.count
        ? `${result.count}곳을 바꿨습니다.${result.skipped ? ` 잠긴 개체·자동 필드 ${result.skipped}곳은 유지했습니다.` : ""}`
        : result.skipped ? "잠긴 개체와 자동 필드는 바꿀 수 없습니다." : "바꿀 내용이 기존 내용과 같습니다.");
    } catch (error) { notify(error instanceof Error ? error.message : "텍스트를 바꾸지 못했습니다."); }
  };
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || presenting || busy || modal || pendingInk || menu ||
          objectMenu || colorPalette || textMenu || slideMenu || ribbonFlyoutOpen()) return;
      if (event.altKey && event.key === "F10") {
        event.preventDefault(); event.stopPropagation();
        finish(); setEditing(null); openInspector("layers");
        return;
      }
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const value = event.key.toLowerCase();
      if (value === "k" && !event.shiftKey && !androidReadOnly) {
        event.preventDefault();
        event.stopPropagation();
        if (selectedElement?.locked) { notify("잠긴 개체에는 링크를 추가할 수 없습니다."); return; }
        finish(); setEditing(null); setModal("link");
        return;
      }
      if (value !== "f" && !(value === "h" && (!isMac || event.shiftKey))) return;
      event.preventDefault(); event.stopPropagation();
      openFind(value === "h");
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  });
  useEffect(() => {
    if (!findOpen || !activeFindMatch) return;
    finish();
    setEditing(null);
    setSorter(false);
    if (activeId !== activeFindMatch.slideId) selectSlide(activeFindMatch.slideId);
    setSelected(activeFindMatch.elementId ? [activeFindMatch.elementId] : []);
    if (activeFindMatch.elementId && activeFindMatch.row !== undefined) {
      const cell = { row: activeFindMatch.row, column: activeFindMatch.column! };
      setTableSelection({ elementId: activeFindMatch.elementId, anchor: cell, focus: cell });
    } else setTableSelection(null);
    if (!activeFindMatch.elementId) setNotesVisible(true);
    // A result change is navigation. Unrelated selection changes must not be
    // overwritten merely because a sidebar remains open.
  }, [findOpen, activeFindMatch?.id, findNavigationVersion]);
  useLayoutEffect(() => {
    const registry = (CSS as unknown as { highlights?: { set: (name: string, value: unknown) => void; delete: (name: string) => void } }).highlights;
    const HighlightType = (window as unknown as { Highlight?: new (...ranges: Range[]) => unknown }).Highlight;
    registry?.delete("studio-search-match");
    if (!findOpen || !activeFindMatch?.elementId || editing || !HighlightType || !registry) return;
    const root = document.querySelector<HTMLElement>(`.editable-slide [data-element-id="${CSS.escape(activeFindMatch.elementId)}"]`);
    const host = activeFindMatch.row === undefined ? root?.querySelector<HTMLElement>(".element-text")
      : root?.querySelector<HTMLElement>(`[data-row="${activeFindMatch.row}"][data-column="${activeFindMatch.column}"] .table-cell-text`);
    if (host) {
      try {
        const range = textRangeAtOffsets(host, activeFindMatch.start, activeFindMatch.end);
        registry.set("studio-search-match", new HighlightType(range));
        host.scrollIntoView({ block: "nearest", inline: "nearest" });
      } catch { /* Object selection still identifies nonstandard imported text. */ }
    }
    return () => { registry.delete("studio-search-match"); };
  }, [findOpen, activeFindMatch?.id, deck, editing, activeId]);

  useEffect(() => {
    const list = thumbnailList.current;
    const active = list?.querySelector<HTMLElement>(".thumbnail-row.active");
    if (!list || !active) return;
    const frame = list.getBoundingClientRect(),
      item = active.getBoundingClientRect();
    if (item.top < frame.top) list.scrollTop -= frame.top - item.top + 6;
    else if (item.bottom > frame.bottom)
      list.scrollTop += item.bottom - frame.bottom + 6;
  }, [activeId, ready]);

  // A wheel gesture over the slide changes pages. At larger zoom levels the
  // canvas scrolls normally until its edge; side panels keep their own scrolling.
  useEffect(() => {
    const area = canvasArea.current;
    if (!area || presenting || modal || busy) return;
    const workspace = area.parentElement!;
    const wheel = (event: WheelEvent) => {
      if (event.buttons || editing || editingTarget(event.target)) return;
      const dy =
        event.deltaY *
        (event.deltaMode === 1
          ? 40
          : event.deltaMode === 2
            ? area.clientHeight
            : 1);
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        setZoom((previous) =>
          Math.max(
            minimumZoom,
            Math.min(1.5, (previous ?? scale) * Math.exp(-dy / 600)),
          ),
        );
        return;
      }
      if (
        event.shiftKey ||
        !dy ||
        Math.abs(event.deltaX) > Math.abs(event.deltaY)
      )
        return;
      const direction = Math.sign(dy),
        now = performance.now(),
        gesture = wheelGesture.current;
      // Small mouse-wheel notches should work on their own. A quiet gap or
      // reversal starts the next gesture; continuous trackpad momentum remains
      // part of the current gesture instead of advancing again on a timer.
      if (now - gesture.lastEvent > 80 || direction !== gesture.direction) {
        gesture.delta = 0;
        gesture.navigated = false;
      }
      gesture.lastEvent = now;
      gesture.direction = direction;
      const canScroll =
        direction > 0
          ? area.scrollTop + area.clientHeight < area.scrollHeight - 2
          : area.scrollTop > 2;
      if (canScroll) {
        gesture.delta = 0;
        if (event.target instanceof Node && !area.contains(event.target)) {
          event.preventDefault();
          area.scrollTop += dy;
        }
        return;
      }
      event.preventDefault();
      if (gesture.navigated) return;
      gesture.delta += dy;
      if (Math.abs(gesture.delta) < 12) return;
      gesture.delta = 0;
      const next = activeIndex + direction;
      if (next < 0 || next >= deck.slides.length) return;
      gesture.navigated = true;
      selectSlide(deck.slides[next].id);
      area.scrollTop = direction > 0 ? 0 : area.scrollHeight;
    };
    workspace.addEventListener("wheel", wheel, { passive: false });
    return () => workspace.removeEventListener("wheel", wheel);
  });

  useEffect(() => {
    let disposed = false;
    void clearClosedWindows().catch(() => {});
    loadAutosave(validateDeck)
      .then((saved) => {
        if (disposed) return;
        if (saved && androidRuntime) setAndroidRecovery(saved);
        if (saved && (restoreWindowBuffer || window.desktop?.recovering) && !androidRuntime) {
          setHistory({ past: [], present: saved, future: [] });
          setFileSnapshot(window.desktop?.recovering || restoredFileChanges.current ? null : saved);
          if (window.desktop?.recovering) notify("저장하지 않은 문서를 복구했습니다. 다른 이름으로 저장해 주세요.");
          setActiveId(saved.slides[0].id);
        }
        loadedRef.current = true;
        setReady(true);
      })
      .catch((error) => {
        if (disposed) return;
        if (error instanceof AutosaveRecoveryError) {
          autosaveBlockedRef.current = !error.backup;
          setAutosaveBlocked(!error.backup);
          loadedRef.current = !!error.backup;
          setHasRecoveryBackups(!!error.backup);
          if (!error.backup) setSaveStatus("error");
          notify(error.message);
        } else {
          setSaveStatus("error");
          notify("자동 저장소를 열지 못했습니다. 파일로 저장해 주세요.");
        }
        setReady(true);
      })
      .finally(() => {
        if (!disposed) void listRecoveryBackups().then(records => {
          if (!disposed) setHasRecoveryBackups(records.length > 0);
        }).catch(() => {});
      });
    return () => { disposed = true; };
  }, [notify]);
  useLayoutEffect(() => {
    if (androidReadOnly || !ready || !loadedRef.current || autosaveBlockedRef.current) return;
    const writer = createRecoveryWriter(saveAutosave, () => setSaveStatus("saved"), error => {
      setSaveStatus("error");
      if (error instanceof AutosaveRecoveryError) {
        autosaveBlockedRef.current = true;
        setAutosaveBlocked(true);
        notify(error.message);
      } else notify("자동 저장에 실패했습니다. 파일로 저장해 주세요.");
    });
    recoveryWriter.current = writer;
    const hidden = () => { if (document.hidden) void writer.flush(); };
    window.addEventListener("blur", writer.flush);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("blur", writer.flush);
      document.removeEventListener("visibilitychange", hidden);
      writer.dispose();
      recoveryWriter.current = null;
    };
  }, [ready, notify, autosaveBlocked, androidReadOnly]);
  useLayoutEffect(() => {
    if (!recoveryWriter.current) return;
    setSaveStatus("saving");
    recoveryWriter.current.schedule(deck, hasFileChanges);
  }, [deck, hasFileChanges, ready, notify, autosaveBlocked, androidReadOnly]);
  const retryRecovery = async () => {
    try {
      await loadAutosave(validateDeck);
      const records = await listRecoveryBackups();
      setHasRecoveryBackups(records.length > 0);
      autosaveBlockedRef.current = false;
      setAutosaveBlocked(false);
      loadedRef.current = true;
    } catch (error) {
      if (error instanceof AutosaveRecoveryError && error.backup) {
        autosaveBlockedRef.current = false;
        setAutosaveBlocked(false);
        loadedRef.current = true;
        setHasRecoveryBackups(true);
        notify("기존 복구 데이터를 별도로 보관했습니다. 자동 저장을 다시 시작합니다.");
      } else notify("기존 복구 데이터를 아직 보관하지 못했습니다. 원문을 내려받고 저장 공간을 확인해 주세요.");
    }
  };
  useLayoutEffect(() => {
    if (!ready) return;
    if (loadedRef.current || hasFileChanges) window.desktop?.markDirty?.(hasFileChanges);
    try { sessionStorage.setItem("slide-studio-file-dirty", String(hasFileChanges)); }
    catch { /* File protection still works when session storage is unavailable. */ }
  }, [ready, hasFileChanges]);
  // Recovery writes also run for derived layout changes. Protect authored
  // changes independently of the recovery status, even when a write failed.
  useCloseGuard(hasFileChanges || !!pendingInk);
  useEffect(() => {
    if (slideInsertBefore !== undefined && slideInsertBefore !== null &&
        !deck.slides.some((s) => s.id === slideInsertBefore))
      setSlideInsertBefore(undefined);
  }, [deck.slides, slideInsertBefore]);
  useEffect(() => {
    if (selected.length || editing) setSlideInsertBefore(undefined);
  }, [selected, editing]);
  // Restore the editing location when undo/redo removes or brings back
  // slides. In particular, notes typed after Redo belong on the pasted slide.
  const slideLocations = useRef(new WeakMap<Deck, string>());
  const previousCount = useRef(deck.slides.length);
  useLayoutEffect(() => {
    const locations = slideLocations.current;
    const restored = previousCount.current !== deck.slides.length ? locations.get(history.present) : undefined;
    previousCount.current = deck.slides.length;
    const target = restored ?? slide.id;
    locations.set(history.present, target);
    if (target === activeId) return;
    slideAnchor.current = target;
    setActiveId(target);
    setSlideSelection([target]);
    setSelected([]);
    setTableSelection(null);
  }, [history.present, deck.slides.length, activeId, slide.id]);
  useLayoutEffect(() => {
    if (!canvasArea.current) return;
    const measure = () => {
      if (canvasArea.current) {
        const { clientWidth: width, clientHeight: height } = canvasArea.current;
        const compact = androidRuntime || (windowsEditor && window.innerHeight <= 640);
        setFitScale(
          Math.min(
            Math.max(1, width - (compact ? 24 : 64)) / deck.width,
            Math.max(1, height - (compact ? 24 : 60)) / deck.height,
            1.25,
          ),
        );
      }
    };
    const ro = new ResizeObserver(measure);
    ro.observe(canvasArea.current);
    measure();
    return () => ro.disconnect();
  }, [deck.width, deck.height, ready, sorter, notesVisible, androidMode, androidPhoneEditor]);
  useEffect(() => {
    const resize = () =>
      setWindowSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  // Ribbon access keys also work while typing into a text box.
  useEffect(() => {
    if (androidRuntime || presenting || busy || modal || pendingInk || objectMenu || textMenu || colorPalette || slideMenu) return;
    const access = (event: KeyboardEvent) => {
      if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing || event.defaultPrevented) return;
      const key = event.code.replace(/^Key/, "");
      const match = ribbonTabs.find(([, , letter]) => letter === key);
      if (key !== "F" && !match) return;
      event.preventDefault();
      event.stopPropagation();
      setMenu(key === "F" ? "file" : null);
      if (match) { setTab(match[0]); setRibbonCollapsed(false); }
    };
    window.addEventListener("keydown", access, true);
    return () => window.removeEventListener("keydown", access, true);
  }, [presenting, busy, modal, pendingInk, objectMenu, textMenu, colorPalette, slideMenu]);
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [menu]);

  const withinCapacity = (addition: DocumentAddition = {}, current = deckRef.current) => {
    const error = documentCapacityError(current, addition);
    if (error) notify(error);
    return !error;
  };
  const canAddElements = (count: number | readonly SlideElement[]) => {
    // A file read may complete after the document was replaced.
    if (deckRef.current.id !== deck.id || !deckRef.current.slides.some((s) => s.id === slide.id))
      return false;
    return withinCapacity({ elements: { [slide.id]: count } });
  };
  const addSlide = (chosen = "content") => {
    const next = newSlide(chosen, deck.theme === "imported" ? newDeckTheme : deck.theme, deck.width, deck.height);
    if (!withinCapacity({ slides: [next] })) return;
    commit((d) => {
      const slides = [...d.slides];
      slides.splice(slideInsertIndex, 0, next);
      return { ...d, slides };
    });
    selectSlide(next.id);
    setSorter(false);
  };
  const duplicateCurrentSlide = () => {
    const source = deck.slides.filter((s) => selectedSlideIds.includes(s.id));
    if (!withinCapacity({ slides: source })) return;
    const copies = duplicateSlides(source);
    commit((d) => ({
      ...d,
      slides: [
        ...d.slides.slice(0, activeIndex + 1),
        ...copies,
        ...d.slides.slice(activeIndex + 1),
      ],
    }));
    selectSlide(copies[0].id);
    setSlideSelection(copies.map((s) => s.id));
    notify(`${copies.length}개 슬라이드를 복제했습니다.`);
  };
  const removeSlide = (id?: string) => {
    const ids = id ? [id] : selectedSlideIds,
      remaining = deck.slides.filter((s) => !ids.includes(s.id));
    if (!remaining.length) {
      notify("프레젠테이션에는 슬라이드가 하나 이상 필요합니다.");
      return;
    }
    commit((d) => ({
      ...d,
      slides: d.slides.filter((s) => !ids.includes(s.id)),
    }));
    selectSlide(remaining[Math.min(activeIndex, remaining.length - 1)].id);
  };
  const applySlideLayout = (layout: string) => {
    const elements = reflowSlideLayout(slide, layout, deck.theme === "imported" ? newDeckTheme : deck.theme, deck.width, deck.height);
    if (!canAddElements(elements.length - slide.elements.length)) return;
    finish();
    setEditing(null);
    setSelected([]);
    changeSlide((s) => ({ ...s, elements }));
    setMenu(null);
  };
  const slideContext = (id: string, x: number, y: number) => {
    setSlideInsertBefore(undefined);
    if (!selectedSlideIds.includes(id)) selectSlide(id);
    finish();
    setEditing(null);
    setSelected([]);
    setObjectMenu(null);
    setTextMenu(null);
    setSlideMenu({ x, y });
  };
  const selectSlideInsertion = (before: string | null) => {
    finish();
    setEditing(null);
    setSelected([]);
    setTableSelection(null);
    setObjectMenu(null);
    setTextMenu(null);
    setSlideMenu(null);
    setSlideInsertBefore(before);
  };
  const startSlideDrag = (
    id: string,
    index: number,
    event: React.DragEvent,
  ) => {
    setSlideInsertBefore(undefined);
    dragSlideIds.current = selectedSlideIds.includes(id)
      ? selectedSlideIds
      : [id];
    setDragSlide(index);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", id);
  };
  const dropSlides = (id: string | null) => {
    const ids = [...dragSlideIds.current];
    if (!ids.length) return;
    commit((d) => ({
      ...d,
      slides: moveSlides(d.slides, ids, id),
    }));
    setDragSlide(null);
    setDropSlide(null);
    dragSlideIds.current = [];
  };
  const addElement = (type: SlideElement["type"], shape?: ShapeKind) => {
    if (!canAddElements(1)) return;
    const theme = THEMES.find((t) => t.id === deck.theme) || THEMES[0];
    const next = element(type, {
      x: deck.width * 0.28,
      y: deck.height * 0.35,
      ...(type === "text"
        ? { color: theme.text, wrap: true, autoHeight: true }
        : {}),
      ...(type === "shape"
        ? {
            shape: shape ?? "rect",
            ...shapeInsertionStyle(shape ?? "rect"),
            width: shape === "line" || shape === "arrow" ? 360 : 260,
            height: shape === "line" || shape === "arrow" ? 24 : 180,
          }
        : {}),
    });
    changeSlide((s) => ({ ...s, elements: [...s.elements, next] }));
    setSelected([next.id]);
    setMenu(null);
  };
  const insertElements = (elements: SlideElement[]): boolean => {
    if (!elements.length) return false;
    try {
      // Validate new objects against the same limits as saved projects before
      // adding them to the undo history. Existing image strings remain shared.
      const checked = validateDeck({ ...deck, slides: [{ ...slide, elements }] }).slides[0].elements;
      if (!canAddElements(checked)) return false;
      changeSlide((s) => ({ ...s, elements: [...s.elements, ...checked] }));
      setSelected(checked.map((el) => el.id));
      setEditing(null);
      setModal(null);
      setMenu(null);
      setSorter(false);
      return true;
    } catch (err) {
      notify((err as Error).message);
      return false;
    }
  };
  const openChart = (id: string | null = null) => {
    if (id) {
      const target = slide.elements.find(e => e.id === id);
      if (!target || target.locked) return;
      if (!readEditableChart(target.chart)) {
        notify("원본 데이터를 보존하기 위해 이 차트는 읽기 전용입니다. 연결된 데이터, 복합 차트 또는 지원 범위를 벗어난 값은 PowerPoint에서 편집하세요.");
        return;
      }
    }
    finish();
    setEditing(null);
    setChartEditId(id);
    setModal("chart");
    setMenu(null);
  };
  const openTable = (id: string | null = null, range?: TableCellRange) => {
    if (editing) {
      finish();
      setEditing(null);
    }
    setTableEditId(id);
    setTableEditRange(
      id
        ? (range ??
            (activeTableSelection?.elementId === id ? tableRange : undefined))
        : undefined,
    );
    setModal("table");
    setMenu(null);
  };
  const appendTableRow = (id: string): boolean => {
    const current = deckRef.current;
    const target = current.slides.find((s) => s.id === slide.id);
    const original = target?.elements.find((e) => e.id === id);
    if (!original?.table || original.locked || original.table.cells.length >= MAX_TABLE_ROWS)
      return false;
    const replacement = {
      ...original,
      table: changeTableAxis(original.table, "row", original.table.cells.length),
      height: Math.min(100000, original.height * (original.table.cells.length + 1) / original.table.cells.length),
    };
    const next = { ...current, slides: current.slides.map((s) => s === target
      ? { ...s, elements: s.elements.map((e) => e === original ? replacement : e) } : s) };
    if (!withinCapacity({}, next)) return false;
    commit(() => next);
    return true;
  };
  const openFooter = (initial: "footer" | "date" | "number") => {
    setFooterInitial(initial);
    setModal("footer");
    setMenu(null);
  };
  const removeSelected = () => {
    if (activeTableSelection) {
      clearSelectedTableCells();
      return;
    }
    if (selected.length) {
      changeSlide((s) => ({
        ...s,
        elements: s.elements.filter(
          (e) => !selected.includes(e.id) || e.locked,
        ),
      }));
      setSelected([]);
    }
  };
  const clearSelectedTableCells = () => {
    if (!activeTableSelection || !tableRange) return;
    const { startRow, endRow, startColumn, endColumn } = tableRange;
    commit((deck) => {
      let changed = false;
      const slides = deck.slides.map((current) => {
        if (current.id !== activeId) return current;
        const elements = current.elements.map((element) => {
          if (
            element.id !== activeTableSelection.elementId ||
            !element.table ||
            element.locked
          )
            return element;
          let cleared = false;
          const cells = element.table.cells.map((row, r) =>
            row.map((text, c) => {
              if (
                text &&
                r >= startRow &&
                r <= endRow &&
                c >= startColumn &&
                c <= endColumn
              ) {
                cleared = true;
                return "";
              }
              return text;
            }),
          );
          if (!cleared) return element;
          changed = true;
          return { ...element, table: { ...element.table, cells } };
        });
        return changed ? { ...current, elements } : current;
      });
      return changed ? { ...deck, slides } : deck;
    });
  };
  const duplicateSelected = () => {
    if (!selected.length) {
      duplicateCurrentSlide();
      return;
    }
    const source = slide.elements.filter((e) => selected.includes(e.id));
    if (!canAddElements(source)) return;
    const copies = copyElements(source, 24, 24).map((e) => ({ ...e, locked: false }));
    changeSlide((s) => ({ ...s, elements: [...s.elements, ...copies] }));
    setSelected(copies.map((e) => e.id));
  };
  const writeInternalClipboard = (
    text: string,
    nativeClipboard?: DataTransfer | null,
    html?: string,
  ) => {
    clipboardToken.current = uid();
    window.desktop?.shareCopy?.(clipboardToken.current, clipboard.current);
    const fill = (data: DataTransfer) => {
      data.setData("text/plain", text);
      data.setData("text/html",`<span data-slide-studio-copy="${clipboardToken.current}"></span>`+(html||""));
      data.setData("application/x-slide-studio", clipboardToken.current);
    };
    if (nativeClipboard) {
      fill(nativeClipboard);
      return;
    }
    // A native copy carries an identity marker. A later copy in another app
    // replaces it, so stale in-memory objects never override external data.
    const copy = (event: ClipboardEvent) => {
      if (!event.clipboardData) return;
      event.preventDefault();
      fill(event.clipboardData);
    };
    document.addEventListener("copy", copy, true);
    try {
      document.execCommand("copy");
    } finally {
      document.removeEventListener("copy", copy, true);
    }
  };
  const copySelectedTableCells = (nativeClipboard?: DataTransfer | null) => {
    if (!activeTableSelection || !tableRange || !selectedElement?.table)
      return false;
    const table = selectedElement.table;
    const cells = table.cells
      .slice(tableRange.startRow, tableRange.endRow + 1)
      .map((row) =>
        row.slice(tableRange.startColumn, tableRange.endColumn + 1),
      );
    const cellStyles = cells.map((row, r) =>
      row.map((_, c) =>
        tableCellStyle(
          table,
          tableRange.startRow + r,
          tableRange.startColumn + c,
        ),
      ),
    );
    // Keep the app copy even when the OS clipboard is unavailable or denied.
    clipboard.current = { cells, cellStyles };
    const text = tableClipboardText(cells);
    try {
      writeInternalClipboard(text, nativeClipboard, copyStudioTable(table,tableRange,{width:selectedElement.width,height:selectedElement.height}).html);
    } catch {
      /* The explicit internal paste remains available. */
    }
    notify(`${cells.length * cells[0].length}개 셀을 복사했습니다.`);
    return true;
  };
  const copySelection = (nativeClipboard?: DataTransfer | null, forceSlides = false) => {
    if (!forceSlides && copySelectedTableCells(nativeClipboard)) return;
    clipboard.current = !forceSlides && selected.length
      ? {
          elements: clone(
            slide.elements.filter((e) => selected.includes(e.id)),
          ),
        }
      : {
          slides: clone(
            deck.slides.filter((s) => selectedSlideIds.includes(s.id)),
          ),
        };
    clipboard.current.pptxSources = deck.pptxSources;
    clipboard.current.origin = { id: deck.id, width: deck.width, height: deck.height, order: deck.slides.map(s => s.id) };
    const elements =
      clipboard.current.elements ??
      clipboard.current.slides?.flatMap((s) => s.elements) ??
      clipboard.current.slide?.elements ??
      [];
    try {
      const rich=elements.length===1&&elements[0].table?copyStudioTable(elements[0].table,undefined,{width:elements[0].width,height:elements[0].height}):undefined;
      writeInternalClipboard(
        rich?.text ?? elements
          .map((e) => e.text ?? "")
          .filter(Boolean)
          .join("\n"),
        nativeClipboard,
        rich?.html,
      );
    } catch {
      /* Keep the internal copy if native clipboard access fails. */
    }
    notify(
      !forceSlides && selected.length ? "개체를 복사했습니다." : "슬라이드를 복사했습니다.",
    );
  };
  const cutSelection = (nativeClipboard?: DataTransfer | null) => {
    if (!selected.length && selectedSlideIds.length === deck.slides.length) {
      notify("프레젠테이션에는 슬라이드가 하나 이상 필요합니다.");
      return;
    }
    copySelection(nativeClipboard);
    if (selected.length) removeSelected();
    else {
      // A cut/paste move keeps slide IDs so links from the remaining slides
      // still point to the moved slide. A later paste duplicates normally.
      clipboard.current.cutDeckId = deck.id;
      removeSlide();
    }
  };
  const pasteSelection = () => {
    const { origin, slides, elements } = clipboard.current;
    const across = origin && origin.id !== deck.id;
    const resize = origin && (origin.width !== deck.width || origin.height !== deck.height);
    const missingTargets = new Set<string>();
    if (across) {
      const missing = new Set<string>();
      const check = (items: SlideElement[], label: string) => visitSlideLinks(items, (link, _owner, item) => {
        const id = link.slideId!;
        if (slides?.some(s => s.id === id) || deck.slides.some(s => s.id === id)) return;
        const n = origin.order.indexOf(id);
        missingTargets.add(id);
        const text = item.text?.trim().replace(/\s+/g, " ").slice(0, 32);
        const object = text ? " ‘" + text + "’" : " (개체 " + (items.indexOf(item) + 1) + ")";
        missing.add(label + object + " → " + (n < 0 ? "없는 슬라이드" : (n+1) + "번 슬라이드"));
      });
      if (elements) check(elements, "선택 개체");
      for (const s of slides ?? []) check(s.elements, (origin.order.indexOf(s.id)+1) + "번 슬라이드");
      if (missing.size && !window.confirm("다음 링크의 대상이 복사되지 않았습니다.\n" +
          [...missing].slice(0,8).join("\n") + "\n링크를 유지하려면 취소하고 대상 슬라이드도 함께 복사하세요. 링크 없이 계속할까요?")) return;
    }
    if (clipboard.current.cells) {
      if (
        !activeTableSelection ||
        !tableRange ||
        !selectedElement?.table ||
        selectedElement.locked
      ) {
        notify("붙여넣을 표의 시작 셀을 선택해 주세요.");
        return;
      }
      const source = clipboard.current.cells;
      const sourceStyles = clipboard.current.cellStyles;
      const target = selectedElement;
      const table = target.table!;
      const rowStart = tableRange.startRow,
        columnStart = tableRange.startColumn;
      const rows = Math.min(source.length, table.cells.length - rowStart);
      const columns = Math.min(
        source[0].length,
        table.cells[0].length - columnStart,
      );
      if (rows < 1 || columns < 1) return;
      try {
        const next = validateTable({
          ...table,
          cells: table.cells.map((row, r) =>
            row.map((text, c) =>
              r >= rowStart &&
              r < rowStart + rows &&
              c >= columnStart &&
              c < columnStart + columns
                ? source[r - rowStart][c - columnStart]
                : text,
            ),
          ),
          ...(sourceStyles
            ? {
                cellStyles: table.cells.map((row, r) =>
                  row.map((_, c) =>
                    r >= rowStart &&
                    r < rowStart + rows &&
                    c >= columnStart &&
                    c < columnStart + columns
                      ? { ...sourceStyles[r - rowStart][c - columnStart] }
                      : (table.cellStyles?.[r]?.[c] ?? null),
                  ),
                ),
              }
            : {}),
        });
        changeSlide((slide) => ({
          ...slide,
          elements: slide.elements.map((element) =>
            element.id === target.id && !element.locked
              ? { ...element, table: next }
              : element,
          ),
        }));
        setTableSelection({
          elementId: target.id,
          anchor: { row: rowStart, column: columnStart },
          focus: {
            row: rowStart + rows - 1,
            column: columnStart + columns - 1,
          },
        });
        const omitted = source.length * source[0].length - rows * columns;
        notify(
          omitted
            ? `${rows * columns}개 셀을 붙여넣었습니다. 표 경계를 벗어난 ${omitted}개 셀은 제외했습니다.`
            : `${rows * columns}개 셀을 붙여넣었습니다.`,
        );
      } catch (error) {
        notify(
          error instanceof Error ? error.message : "셀을 붙여넣지 못했습니다.",
        );
      }
    } else if (clipboard.current.elements) {
      if (!canAddElements(clipboard.current.elements)) return;
      const offset = across || resize ? 0 : 24;
      const copies = copyElements(resize ? fitPastedElements(clipboard.current.elements, origin, deck) :
        clipboard.current.elements, offset, offset).map(
        (e) => ({ ...e, locked: false }),
      );
      dropMissingLinks(copies, missingTargets);
      try {
        const next = validateDeck(mergePptxSources({
          ...deck,
          slides: deck.slides.map(s => s.id === slide.id
            ? {...s, elements: [...s.elements, ...copies]} : s),
        }, clipboard.current.pptxSources));
        commit(() => next);
      } catch (error) {
        notify(error instanceof Error ? error.message : "원본 데이터를 보존하며 붙여넣지 못했습니다.");
        return;
      }
      setSelected(copies.map((e) => e.id));
    } else if (clipboard.current.slides || clipboard.current.slide) {
      const source = clipboard.current.slides ?? [clipboard.current.slide!];
      if (!withinCapacity({ slides: source })) return;
      const moving = clipboard.current.cutDeckId === deck.id &&
        source.every((slide) => !deck.slides.some((current) => current.id === slide.id));
      const copies = moving ? clone(source) : duplicateSlides(source);
      for (const copy of copies) dropMissingLinks(copy.elements, missingTargets);
      if (resize) for (const copy of copies) copy.elements = fitPastedElements(copy.elements, origin, deck);
      const next = copies[0];
      try {
        const checked = validateDeck(mergePptxSources({
          ...deck,
          slides: [...deck.slides.slice(0, slideInsertIndex), ...copies,
            ...deck.slides.slice(slideInsertIndex)],
        }, clipboard.current.pptxSources));
        commit(() => checked);
      } catch (error) {
        notify(error instanceof Error ? error.message : "원본 데이터를 보존하며 붙여넣지 못했습니다.");
        return;
      }
      selectSlide(next.id);
      setSlideSelection(copies.map((s) => s.id));
      if (resize) notify("대상 슬라이드에 맞춰 비율을 유지하고 가운데에 배치했습니다.");
    }
  };
  const layerSelected = (where: "front" | "back" | "up" | "down") => {
    try {
      const elements = moveLayers(documentRef.current.slides[activeIndex].elements, selected, where);
      changeSlide(s => ({...s, elements}));
    } catch(error) {
      notify(error instanceof Error ? error.message : "개체 순서를 바꾸지 못했습니다.");
    }
  };
  const alignElements = (action: Parameters<typeof arrangeElements>[2]) =>
    changeSlide((s) => ({
      ...s,
      elements: arrangeElements(
        s.elements,
        selected,
        action,
        deck.width,
        deck.height,
        alignScope,
      ),
    }));

  const addVideo = async (file: File) => {
    if (!canAddElements(1)) return;
    try {
      const media = await readVideo(file);
      if (activeIdRef.current !== slide.id) { notify("동영상을 읽는 동안 슬라이드가 바뀌어 삽입을 취소했습니다."); return; }
      if (!canAddElements(1)) return;
      assertImageCapacity(documentRef.current, media.src + media.poster);
      const ratio = Math.min(1, deck.width * 0.7 / media.width, deck.height * 0.7 / media.height);
      const width = media.width * ratio, height = media.height * ratio;
      const next = element("video", { ...media, width, height, x: (deck.width - width) / 2, y: (deck.height - height) / 2,
        alt: file.name, autoPlay: true, loop: true, muted: true });
      changeSlide(s => ({ ...s, elements: [...s.elements, next] }));
      setSelected([next.id]);
      openInspector();
      notify("동영상을 추가했습니다. 서식에서 자동 시작·반복·음소거를 설정하세요.");
    } catch (error) { notify(error instanceof Error ? error.message : "동영상을 열 수 없습니다."); }
  };
  const addAudio = async (file: File) => {
    if (!canAddElements(1)) return;
    try {
      const media = await readAudio(file);
      if (activeIdRef.current !== slide.id) { notify("오디오를 읽는 동안 슬라이드가 바뀌어 삽입을 취소했습니다."); return; }
      if (!canAddElements(1)) return;
      assertImageCapacity(documentRef.current, media.src + AUDIO_ICON);
      const next = element("audio", {...media, poster:AUDIO_ICON, width:96, height:96,
        x:(deck.width-96)/2,y:(deck.height-96)/2, alt:file.name, autoPlay:true,loop:false,muted:false,volume:1,playAcrossSlides:false,hideDuringShow:false});
      changeSlide(s=>({...s,elements:[...s.elements,next]}));
      setSelected([next.id]); openInspector();
      notify("오디오를 추가했습니다. 서식에서 시작 방식·반복·볼륨을 설정하세요.");
    } catch(error) { notify(error instanceof Error ? error.message : "오디오를 열 수 없습니다."); }
  };
  const addImage = async (file: File) => {
    if (!canAddElements(1)) return;
    try {
      const image = await readImageFile(file);
      if (activeIdRef.current !== slide.id) { notify("그림을 읽는 동안 슬라이드가 바뀌어 삽입을 취소했습니다."); return; }
      if (!canAddElements(1)) return;
      assertImageCapacity(documentRef.current, image.src);
      const ratio = Math.min(
        1,
        (deckRef.current.width * 0.65) / image.width,
        (deckRef.current.height * 0.7) / image.height,
      );
      const width = image.width * ratio,
        height = image.height * ratio;
      const next = element("image", {
        src: image.src,
        alt: file.name,
        x: (deckRef.current.width - width) / 2,
        y: (deckRef.current.height - height) / 2,
        width,
        height,
      });
      changeSlide((s) => ({ ...s, elements: [...s.elements, next] }));
      setSelected([next.id]);
    } catch (error) {
      notify(error instanceof Error ? error.message : "이 이미지를 열 수 없습니다. 다른 파일을 선택해 주세요.");
    }
  };
  const selectedImageTarget = (): ImageTarget | undefined => {
    if (selected.length !== 1 || selectedElement?.type !== "image" || selectedElement.locked || !selectedElement.src) return;
    return { deckId: deck.id, slideId: slide.id, elementId: selectedElement.id, src: selectedElement.src };
  };
  const currentTargetImage = (target: ImageTarget): SlideElement | undefined => {
    const current = documentRef.current;
    if (current.id !== target.deckId) return;
    const image = current.slides.find(slide => slide.id === target.slideId)?.elements.find(element => element.id === target.elementId);
    return image?.type === "image" && image.src === target.src && !image.locked ? image : undefined;
  };
  const updateImage = (target: ImageTarget, patch: (current: SlideElement) => Partial<SlideElement>) => {
    const image = currentTargetImage(target);
    if (!image) { notify("그림이나 문서가 바뀌어 작업을 취소했습니다."); return; }
    const changes = patch(image);
    if ("crop" in changes && (image.crop ?? [0, 0, 0, 0]).every((value, index) =>
      Math.abs(value - (changes.crop?.[index] ?? 0)) < 0.00000001)) changes.crop = image.crop;
    commit(current => ({ ...current, slides: current.slides.map(slide => slide.id !== target.slideId ? slide : {
      ...slide, elements: slide.elements.map(element => element.id === target.elementId ? { ...element, ...changes } : element),
    }) }));
  };
  const openImageCrop = () => {
    const target = selectedImageTarget();
    if (!target || !selectedElement?.width || !selectedElement.height) return;
    imageOperationVersion.current++;
    finish(); setEditing(null);
    setCropImage({ target, element: selectedElement });
    setModal("image-crop");
  };
  const fitImage = async (mode: "fit" | "fill") => {
    const target = selectedImageTarget();
    if (!target) return;
    const version = ++imageOperationVersion.current;
    try {
      const size = await imageSize(target.src);
      if (version !== imageOperationVersion.current) return;
      updateImage(target, image => ({ crop: frameImageCrop(image, size, mode) }));
    } catch (error) { notify(error instanceof Error ? error.message : "그림을 조절하지 못했습니다."); }
  };
  const chooseReplacementImage = () => {
    const target = selectedImageTarget();
    if (!target) return;
    imageReplaceTarget.current = { target, version: ++imageOperationVersion.current };
    imageReplaceInput.current?.click();
  };
  const replaceImageFile = async (file: File, request: { target: ImageTarget; version: number }) => {
    try {
      const image = await readImageFile(file);
      if (request.version !== imageOperationVersion.current) return;
      if (!currentTargetImage(request.target)) { notify("그림이나 문서가 바뀌어 교체를 취소했습니다."); return; }
      assertImageCapacity(documentRef.current, image.src, request.target);
      updateImage(request.target, current => ({ src: image.src, alt: file.name,
        crop: frameImageCrop(current, image, current.crop?.some(value => value < 0) ? "fit" : "fill",
          current.crop ? { x: (current.crop[3] + 1 - current.crop[1]) / 2, y: (current.crop[0] + 1 - current.crop[2]) / 2 } : undefined),
      }));
    } catch (error) { notify(error instanceof Error ? error.message : "그림을 교체하지 못했습니다."); }
  };
  const saveBytes = async (
    name: string,
    data: Uint8Array,
    saveAs: boolean,
    documentId: string,
  ) => {
    if (window.desktop) {
      setBusy(saveAs || !fileContext ? "파일 저장 위치 선택창을 기다리고 있습니다" : "PowerPoint 파일을 저장하고 있습니다");
      const result = await window.desktop.saveFile({
        name,
        data,
        extensions: ["pptx"],
        context: { ...(fileContext ? {token:fileContext.token} : {}), saveAs },
      });
      if (result && documentRef.current.id === documentId)
        setFileContext(typeof result === "string" ? undefined : result);
      return !!result;
    }
    if (androidRuntime && window.slideStudioAndroid?.saveFile) {
      return window.slideStudioAndroid.saveFile({ name, data, type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" });
    }
    const url = URL.createObjectURL(new Blob([new Uint8Array(data)], { type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return true;
  };
  const commitPendingInputs = () => {
    // Native shortcuts do not blur numeric inputs. Commit their complete draft
    // and finish text history before taking the exact snapshot to serialize.
    // Keep contenteditable focus so typing/inline undo can continue after Save.
    flushSync(() => {
      const active = document.activeElement;
      if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement || active instanceof HTMLSelectElement) active.blur();
      finish();
    });
  };
  const savePptx = async (saveAs = false) => {
    if (openingFile.current || savingPptx.current || printing.current || busy || modal) return;
    savingPptx.current = true;
    setMenu(null);
    commitPendingInputs();
    const snapshot = documentRef.current;
    setBusy("PowerPoint 파일을 만들고 있습니다");
    try {
      const losses = new Set<string>();
      const bytes = await exportPptx(resolveDeckFields(snapshot), {
        onWarning: message => losses.add(message),
      });
      if (losses.size && !window.confirm(
        "다음 원본 요소를 완전히 보존하지 못합니다.\n\n" +
        [...losses].map(message => "• " + message).join("\n") +
        "\n\n원본을 유지하려면 취소하세요. 이 내용을 제외한 PPTX를 저장하시겠습니까?",
      )) return;
      if (await saveBytes(pptxName(snapshot.name), bytes, saveAs, snapshot.id)) {
        if (documentRef.current.id === snapshot.id) setFileSnapshot(snapshot);
        notify("PPTX 파일을 저장했습니다.");
      }
    } catch (error) {
      notify(
        `PPTX 저장 실패: ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      savingPptx.current = false;
      setBusy("");
    }
  };
  useEffect(() => {
    if (menu !== "file" && !printing.current) setIncludeHidden(false);
  }, [menu]);
  const allowOutput = () => {
    if (outputCount) return true;
    notify("모든 슬라이드가 숨겨져 있습니다. 파일 메뉴에서 숨긴 슬라이드 포함을 선택하세요.");
    return false;
  };
  const exportPdf = async () => {
    if (!allowOutput()) return;
    // Browser PDF output uses its print dialog. Let printDeck own that
    // operation's guard so it does not reject the request as already printing.
    if (!window.desktop) {
      await printDeck();
      return;
    }
    if (openingFile.current || printing.current || savingPptx.current || busy || modal) return;
    printing.current = true;
    setMenu(null);
    commitPendingInputs();
    try {
      setBusy("PDF를 만들고 있습니다");
      const result = await window.desktop.exportPDF(deck.name);
      if (result) notify("PDF 파일을 저장했습니다.");
    } catch (error) {
      notify(
        `PDF 내보내기 실패: ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      printing.current = false;
      setIncludeHidden(false);
      setBusy("");
    }
  };
  const printDeck = async () => {
    if (!allowOutput()) return;
    if (openingFile.current || printing.current || savingPptx.current || busy || modal) return;
    printing.current = true;
    commitPendingInputs();
    setEditing(null);
    setMenu(null);
    setBusy("인쇄 창을 열고 있습니다");
    try {
      if (window.desktop) {
        const submitted = await window.desktop.print();
        notify(submitted ? "인쇄 작업을 보냈습니다." : "인쇄를 취소했습니다.");
      } else {
        window.dispatchEvent(new Event("beforeprint"));
        await document.fonts.ready;
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        );
        await Promise.all(
          Array.from(
            document.querySelectorAll<HTMLImageElement>(".print-deck img"),
            (image) => image.decode().catch(() => {}),
          ),
        );
        const host = androidRuntime ? androidPrintHost() : undefined;
        if (host) {
          if (!host.printDocument) throw new Error("인쇄를 지원하는 최신 Android 앱으로 업데이트해 주세요.");
          setBusy("인쇄용 슬라이드를 준비하고 있습니다");
          const document = await androidPrintDocument(deck.name, deck.width, deck.height);
          setBusy("시스템 인쇄 창에서 인쇄 또는 PDF 저장을 완료해 주세요");
          const status = await host.printDocument(document);
          if (status === "submitted") notify("인쇄 작업을 보냈습니다.");
          else if (status === "cancelled") notify("인쇄를 취소했습니다.");
        } else window.print();
      }
    } catch (error) {
      notify(
        `인쇄 실패: ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      printing.current = false;
      setIncludeHidden(false);
      window.dispatchEvent(new Event("afterprint"));
      setBusy("");
    }
  };
  const canReplaceDocument = () => !hasFileChanges || window.confirm(
    "PPTX 파일에 저장하지 않은 변경 사항이 있습니다. 저장하지 않고 계속하시겠습니까?\n\n내용을 보관하려면 취소를 누른 뒤 PPTX로 저장해 주세요.",
  );
  // A chooser, IndexedDB write or PPTX import may finish after another
  // edit. Permission to discard the old snapshot doesn't cover later edits.
  const stillCurrent = () => {
    if (sameDocument(history.present, documentRef.current)) return true;
    notify("문서를 준비하는 동안 편집 내용이 바뀌어 현재 문서를 유지했습니다. 다시 시도해 주세요.");
    return false;
  };
  const readFile = async (name: string, data: ArrayBuffer | Uint8Array, context?: PresentationFileContext) => {
    if (!stillCurrent() || !canReplaceDocument()) return false;
    setBusy("프레젠테이션을 열고 있습니다");
    try {
      if (!androidReadOnly) await saveAutosave(deck);
      if (/\.pptx$/i.test(name)) {
        const result = await importPptx(data);
        if (!stillCurrent()) return false;
        replaceDeck(result.deck, result.deferredVideos);
        setFileContext(context);
        setWarnings(result.warnings);
      } else {
        const imported = parseDeckJson(new TextDecoder().decode(data));
        if (!stillCurrent()) return false;
        replaceDeck(imported);
      }
      if (androidRuntime) {
        androidOriginal.current = new window.File([new Uint8Array(data)], name, {
          type: /\.pptx$/i.test(name) ? "application/vnd.openxmlformats-officedocument.presentationml.presentation" : "application/json",
        });
        setAndroidHasOriginal(true);
      }
      return true;
    } catch (error) {
      notify(
        `파일 열기 실패: ${error instanceof Error ? error.message : String(error)}`,
      );
      return false;
    } finally {
      setBusy("");
    }
  };
  const openProject = async () => {
    if (openingFile.current || savingPptx.current || printing.current || busy || modal || presentationActive.current) return;
    openingFile.current = true;
    setMenu(null);
    try {
      if (window.desktop) {
        setBusy("파일 열기 선택창을 기다리고 있습니다");
        const file = await window.desktop.openFile();
        if (file) await readFile(file.name, file.data, file.context);
      } else if (androidRuntime && window.slideStudioAndroid?.openFile) {
        setBusy("파일 열기 선택창을 기다리고 있습니다");
        const file = await window.slideStudioAndroid.openFile();
        if (file) await readFile(file.name, file.data);
      } else fileInput.current?.click();
    } catch (error) {
      notify(
        `파일 열기 실패: ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      openingFile.current = false;
      setBusy("");
    }
  };
  useEffect(() => window.desktop?.onOpenRequested?.(() => {
    setOpenRequestVersion(version => version + 1);
  }), []);
  useEffect(() => {
    if (!ready || busy || modal || presenting || pendingInk || requestedFile || takingRequestedFile.current ||
        !window.desktop?.takeRequestedFile) return;
    takingRequestedFile.current = true;
    void window.desktop.takeRequestedFile().then(setRequestedFile).catch(error => {
      notify(`파일 열기 실패: ${error instanceof Error ? error.message : String(error)}`);
      // A failed IPC/read must wait for a new OS request or explicit user action.
      // Incrementing this effect's dependency here retries a permanent error forever.
    }).finally(() => { takingRequestedFile.current = false; });
  }, [ready, busy, modal, presenting, pendingInk, requestedFile, openRequestVersion]);
  useEffect(() => {
    if (!requestedFile || !ready || busy || modal || presenting || pendingInk || openingRequestedFile.current) return;
    openingRequestedFile.current = true;
    // Use the normal import path and its unsaved-document confirmation. Waiting
    // for a render here also checks edits made while the file bytes were read.
    void readFile(requestedFile.name, requestedFile.data, requestedFile.context).then(opened => {
      // Only an OS-routed file reserved a path in this window. A cancelled
      // .slide has no PPTX token but must also release that reservation.
      if (!opened) window.desktop?.importFailed?.();
    }).finally(() => {
      openingRequestedFile.current = false;
      setRequestedFile(null);
      setOpenRequestVersion(version => version + 1);
    });
  }, [requestedFile, ready, busy, modal, presenting, pendingInk]);
  const openRecent = async (id: string) => {
    const file = await window.desktop?.openRecentFile?.(id);
    setMenu(null);
    if (file) await readFile(file.name, file.data, file.context);
    else setModal(null);
  };
  const showLibrary = () => {
    setModal("library");
    setMenu(null);
  };
  const preserveAndroidRecovery = async () => {
    if (!androidRuntime || !androidRecovery) return;
    const backup = await backupAutosave("다른 문서 편집 전에 보관한 Android 이전 편집 자료");
    if (backup) setHasRecoveryBackups(true);
    setAndroidRecovery(null);
  };
  const createDocument = async (isSample = false) => {
    if (window.desktop?.newWindow) {
      setModal(null);
      try { await window.desktop.newWindow(isSample ? "sample" : layout); }
      catch { notify("새 창을 열지 못했습니다."); }
      return;
    }
    if (!canReplaceDocument()) return;
    if (androidRuntime && (busy || openingFile.current || savingPptx.current)) return;
    if (androidRuntime) setBusy("새 문서를 준비하고 있습니다");
    try {
      if (androidRuntime) await preserveAndroidRecovery();
      if (!androidReadOnly) await saveAutosave(deck);
      if (!stillCurrent()) return;
      const next = isSample ? sampleDeck() : blankDeck(newDeckTheme);
      if (!isSample) next.slides = [newSlide(layout, next.theme)];
      replaceDeck(next);
      if (androidRuntime) { mutationAllowed.current = true; setAndroidMode("edit"); setNotesVisible(androidTablet && !shortWindow); }
      notify("새 프레젠테이션을 만들었습니다.");
    } catch {
      notify(
        "현재 문서의 자동 저장에 실패했습니다. 파일로 저장한 후 다시 시도해 주세요.",
      );
    } finally { if (androidRuntime) setBusy(""); }
  };
  const enterPresentationFullscreen = () => {
    if (window.desktop?.setPresentationMode) {
      void window.desktop
        .setPresentationMode(true)
        .catch(() => notify("전체 화면을 사용할 수 없습니다."));
    } else if (usesAndroidPresentationWindow()) {
      // Native SystemBars/ScreenOrientation and the fixed presentation surface
      // fill the APK window without creating a separate WebView custom view.
      return;
    } else if (browserFullscreenExitPending.current) {
      // A previous show may still be exiting. Its fullscreenchange event will
      // enter fullscreen for the new show instead of closing that new session.
      return;
    } else if (!document.fullscreenElement) {
      browserPresentationFullscreen.current = true;
      void document.documentElement
        .requestFullscreen(androidRuntime ? { navigationUI: "hide" } : undefined)
        .then(() => {
          // Esc may be pressed before an asynchronous fullscreen request finishes.
          if (!presentationActive.current && document.fullscreenElement) {
            browserPresentationFullscreen.current = false;
            void document.exitFullscreen().catch(() => {});
          }
        })
        .catch(() => {
          browserPresentationFullscreen.current = false;
          notify("전체 화면을 사용할 수 없습니다.");
        });
    }
  };
  const showPresentationSlide = (index: number, ended = false) => {
    presentationPosition.current = { index, ended };
    setPresentIndex(index);
    setPresentEnded(ended);
    setBlackout(false);
    setWhiteout(false);
    presentationNumber.current = "";
  };
  const startPresent = (fromBeginning = false) => {
    if (!ready || presentationActive.current || modal || pendingInk || busy || openingFile.current || printing.current || savingPptx.current) return;
    commitPendingInputs();
    const current = deckRef.current;
    if (androidRuntime) { setAndroidPresentationZoom(ANDROID_FIT_VIEW); setAndroidPresentationTool("arrow"); }
    setEditing(null);
    presentationWheel.current = {
      previousMagnitude: 0,
      delta: 0,
      lastEvent: -Infinity,
      navigated: false,
      direction: 0,
    };
    presentationOrigin.current = activeId;
    // Starting from the selected slide is an explicit request, including a
    // hidden slide. A normal show starts at the first visible slide.
    const first = fromBeginning
      ? current.slides.findIndex((s) => !s.hidden)
      : Math.max(0,current.slides.findIndex(s=>s.id===activeId));
    showPresentationSlide(Math.max(0, first), first < 0);
    setPresenting(true);
    setMenu(null);
    setObjectMenu(null);
    setTextMenu(null);
    setColorPalette(null);
    setSlideMenu(null);
    presentationActive.current = true;
    enterPresentationFullscreen();
  };
  const leavePresentation = useCallback(() => {
    if (!presentationActive.current) return;
    const ink = presentationInk.current?.snapshot();
    if (ink && Object.keys(ink).length) setPendingInk(ink);
    presentationActive.current = false;
    const position = presentationPosition.current;
    // Completing the show restores the starting selection; interrupting it
    // selects the slide being presented. Native/browser exits use this too.
    const id = position.ended
      ? presentationOrigin.current
      : deckRef.current.slides[position.index]?.id;
    if (id) setActiveId(id);
    setSelected([]);
    setEditing(null);
    setPresenting(false);
    setBlackout(false);
    setWhiteout(false);
    setPresentEnded(false);
    presentationNumber.current = "";
  }, []);
  const stopPresent = () => {
    leavePresentation();
    if (window.desktop?.setPresentationMode) {
      void window.desktop
        .setPresentationMode(false)
        .catch(() => notify("전체 화면을 종료할 수 없습니다."));
    } else if (
      browserPresentationFullscreen.current &&
      document.fullscreenElement
    ) {
      browserPresentationFullscreen.current = false;
      browserFullscreenExitPending.current = true;
      void document.exitFullscreen().catch(() => {
        browserFullscreenExitPending.current = false;
      });
    }
  };
  useEffect(() => {
    if (presenting) presentationView.current?.focus({ preventScroll: true });
  }, [presenting]);
  useEffect(() => {
    const fullscreenChanged = () => {
      if (usesAndroidPresentationWindow()) return;
      // Observe exits even if the editor was fullscreen before the show began.
      // Ownership only controls whether stopping the show exits fullscreen.
      if (!document.fullscreenElement) {
        if (browserFullscreenExitPending.current) {
          browserFullscreenExitPending.current = false;
          if (presentationActive.current) enterPresentationFullscreen();
          return;
        }
        browserPresentationFullscreen.current = false;
        leavePresentation();
      }
    };
    const unsubscribe =
      window.desktop?.onPresentationEnded?.(leavePresentation);
    document.addEventListener("fullscreenchange", fullscreenChanged);
    return () => {
      unsubscribe?.();
      document.removeEventListener("fullscreenchange", fullscreenChanged);
    };
  }, [leavePresentation]);
  const restorePresentation = () => {
    presentationNumber.current = "";
    if (!blackout && !whiteout) return false;
    setBlackout(false);
    setWhiteout(false);
    return true;
  };
  const movePresent = (direction: number) => {
    if (restorePresentation()) return true;
    const position = presentationPosition.current;
    if (position.ended && direction > 0) {
      stopPresent();
      return true;
    }
    let next = position.ended
      ? deck.slides.length - 1
      : position.index + direction;
    while (next >= 0 && next < deck.slides.length && deck.slides[next].hidden)
      next += direction;
    if (next >= deck.slides.length) showPresentationSlide(position.index, true);
    else if (next >= 0) showPresentationSlide(next);
    else return false;
    return true;
  };
  useEffect(() => {
    const view = presentationView.current;
    if (!presenting || !view) return;
    const wheel = (event: WheelEvent) => {
      if (
        event.buttons ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey ||
        !event.deltaY ||
        Math.abs(event.deltaX) > Math.abs(event.deltaY) ||
        (event.target instanceof Element &&
          event.target.closest(".present-notes, .presentation-tools"))
      )
        return;
      event.preventDefault();
      const dy =
        event.deltaY *
        (event.deltaMode === 1
          ? 40
          : event.deltaMode === 2
            ? view.clientHeight
            : 1);
      const now = performance.now(),
        direction = Math.sign(dy),
        gesture = presentationWheel.current;
      // A delayed momentum tail (or coalesced high-delta burst) must not
      // count as a fresh notch. Equal small mouse notches remain responsive.
      const gap = now - gesture.lastEvent, magnitude = Math.abs(dy);
      const tail = gesture.navigated && gap < 320 &&
        (magnitude < gesture.previousMagnitude || magnitude < 12 || magnitude >= 100);
      if (direction !== gesture.direction || (gap > 80 && !tail)) {
        gesture.delta = 0;
        gesture.navigated = false;
      }
      gesture.previousMagnitude = magnitude;
      gesture.lastEvent = now;
      gesture.direction = direction;
      if (gesture.navigated) return;
      gesture.delta += dy;
      if (Math.abs(gesture.delta) < 12) return;
      gesture.delta = 0;
      if (movePresent(direction)) gesture.navigated = true;
    };
    view.addEventListener("wheel", wheel, { passive: false });
    return () => view.removeEventListener("wheel", wheel);
  });
  const jumpPresentationEdge = (last: boolean) => {
    if (restorePresentation()) return;
    let next = last ? deck.slides.length - 1 : 0;
    while (next >= 0 && next < deck.slides.length && deck.slides[next].hidden)
      next += last ? -1 : 1;
    const ended = next < 0 || next >= deck.slides.length;
    showPresentationSlide(ended ? 0 : next, ended);
  };
  const applyTheme = (id: string) => {
    const from = THEMES.find((t) => t.id === deck.theme) || THEMES[0],
      to = THEMES.find((t) => t.id === id)!;
    const map = (color: string | undefined) =>
      color === from.background
        ? to.background
        : color === from.text
          ? to.text
          : color === from.accent
            ? to.accent
            : color === from.secondary
              ? to.secondary
              : color;
    commit((d) => ({
      ...d,
      theme: id,
      slides: d.slides.map((s) => ({
        ...s,
        background: map(s.background)!,
        elements: s.elements.map((e) => ({
          ...e,
          color: map(e.color),
          fill: map(e.fill),
          stroke: map(e.stroke),
          ...(e.paragraphs
            ? {
                paragraphs: e.paragraphs.map((p) => ({
                  ...p,
                  runs: p.runs.map((r) => ({ ...r, color: map(r.color) })),
                })),
              }
            : {}),
          ...(e.borders
            ? {
                borders: e.borders.map((b) => ({
                  ...b,
                  color: map(b.color)!,
                })) as NonNullable<SlideElement["borders"]>,
              }
            : {}),
        })),
      })),
    }));
  };
  const openPresenter = usePresenterView(
    {
      slide: deck.slides[presentIndex] ?? slide,
      next: deck.slides.slice(presentIndex + 1).find((s) => !s.hidden),
      width: deck.width,
      height: deck.height,
      index: presentIndex,
      total: deck.slides.length,
      ended: !presenting || presentEnded,
      blackout,
      whiteout,
    },
    (command) => {
      if (command === "end") stopPresent();
      else if (command === "next") movePresent(1);
      else if (command === "previous") movePresent(-1);
      else if (command === "black") {
        setWhiteout(false);
        setBlackout((b) => !b);
      } else {
        setBlackout(false);
        setWhiteout((b) => !b);
      }
    },
  );
  const resizeDeck = (width: number, height: number) => {
    commit((d) => ({
      ...d,
      width,
      height,
      slides: d.slides.map((s) => ({
        ...s,
        elements: s.elements.map((e) =>
          scaleElement(e, width / d.width, height / d.height),
        ),
      })),
    }));
    setZoom(null);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (presenting) {
        if (androidRuntime && e.target instanceof Element && e.target.closest(".android-presentation-controls")) return;
        if (e.key !== "Escape" && e.target instanceof Element && e.target.closest(".video-visual, .audio-visual")) return;
        if (presentationInk.current?.handleKey(e)) return;
        if (
          e.target instanceof Element &&
          e.target.closest(".presentation-tools")
        )
          return;
        // Modifier shortcuts must not become slide numbers or navigation.
        if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
        if (
          e.target instanceof Element &&
          e.target.closest(".presentation-link, .presentation-run-link") &&
          (e.key === "Enter" || e.key === " ")
        ) {
          presentationNumber.current = "";
          // Let links/buttons perform their native keyboard activation.
          if (e.key === " " && e.target.closest("a")) e.preventDefault();
          return;
        }
        if (e.key === "Escape") {
          e.preventDefault();
          stopPresent();
        } else if (
          ["ArrowRight", "ArrowDown", " ", "PageDown", "n", "N"].includes(e.key)
        ) {
          e.preventDefault();
          movePresent(1);
        } else if (
          ["ArrowLeft", "ArrowUp", "PageUp", "p", "P"].includes(e.key)
        ) {
          e.preventDefault();
          movePresent(-1);
        } else if (e.key === "Home") {
          e.preventDefault();
          jumpPresentationEdge(false);
        } else if (e.key === "End") {
          e.preventDefault();
          jumpPresentationEdge(true);
        } else if (/^[0-9]$/.test(e.key)) {
          e.preventDefault();
          // Decks contain at most 500 slides. Keep oversized input invalid.
          if (presentationNumber.current.length < 6)
            presentationNumber.current += e.key;
        } else if (e.key === "Backspace") {
          e.preventDefault();
          if (presentationNumber.current)
            presentationNumber.current = presentationNumber.current.slice(
              0,
              -1,
            );
          else movePresent(-1);
        } else if (e.key === "Enter") {
          e.preventDefault();
          const digits = presentationNumber.current;
          presentationNumber.current = "";
          if (!digits) movePresent(1);
          else {
            const index = Number(digits) - 1;
            // A direct number jump may intentionally show a hidden slide.
            if (index >= 0 && index < deck.slides.length)
              showPresentationSlide(index);
          }
        } else if (e.key.toLowerCase() === "b" && !presentEnded) {
          e.preventDefault();
          presentationNumber.current = "";
          setWhiteout(false);
          setBlackout((b) => !b);
        } else if (e.key.toLowerCase() === "w" && !presentEnded) {
          e.preventDefault();
          setBlackout(false);
          setWhiteout((b) => !b);
        } else if (e.key.toLowerCase() === "o" && !presentEnded && !androidRuntime) {
          e.preventDefault();
          setPresentNotes((v) => !v);
        }
        return;
      }
      if (e.defaultPrevented || e.isComposing || busy) return;
      if (objectMenu || textMenu || colorPalette || slideMenu || pendingInk)
        return;
      const cmd = e.metaKey || e.ctrlKey;
      if (androidReadOnly) {
        if (editingTarget(e.target) || modal || androidHome) return;
        if (cmd && e.key.toLowerCase() === "o") { e.preventDefault(); void openProject(); }
        else if (!cmd && !e.altKey && ["ArrowLeft", "ArrowRight", "PageUp", "PageDown"].includes(e.key)) {
          e.preventDefault(); selectSlide(deck.slides[Math.max(0, Math.min(deck.slides.length - 1,
            activeIndex + (["ArrowLeft", "PageUp"].includes(e.key) ? -1 : 1)))].id);
        }
        return;
      }
      if (pendingInk || (modal && (e.key !== "Escape" || modal === "chart" || modal === "table"))) return;
      if (menu === "file" && e.key === "Escape") {
        e.preventDefault();
        setMenu(null);
        document.querySelector<HTMLButtonElement>(".file-tab")?.focus();
        return;
      }
      if (e.key === "F12" && !cmd && !e.altKey && !e.shiftKey) {
        e.preventDefault();
        void savePptx(true);
        return;
      }
      if (cmd && e.key === "F1") {
        e.preventDefault();
        setMenu(null);
        setRibbonCollapsed((value) => !value);
        return;
      }
      if (cmd && !e.altKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void savePptx(e.shiftKey);
        return;
      }
      if (cmd && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "w" && window.desktop?.newWindow) {
        e.preventDefault();
        if (!e.repeat && !busy) window.close();
        return;
      }
      if (cmd && !e.altKey && e.key.toLowerCase() === "n" && window.desktop?.newWindow) {
        e.preventDefault();
        if (!modal && !busy) { setMenu(null); setModal("new"); }
        return;
      }
      if (cmd && !e.altKey && e.key.toLowerCase() === "o") {
        e.preventDefault();
        void openProject();
        return;
      }
      if (menu || ribbonFlyoutOpen()) {
        // Don't turn a menu keystroke into a slide edit (Delete, Ctrl+X,
        // Ctrl+M, arrow nudge, etc.). Keep the existing selection on Escape.
        if (e.key === "Escape" && menu) {
          e.preventDefault();
          setMenu(null);
          document.querySelector<HTMLButtonElement>(".ribbon button[aria-expanded=true]")?.focus({ preventScroll: true });
        }
        return;
      }
      if (e.key === "Escape") {
        setSlideInsertBefore(undefined);
        if (activeTableSelection && !modal) {
          e.preventDefault();
          setTableSelection(null);
          return;
        }
        setMenu(null);
        setModal(null);
        setSelected([]);
        setEditing(null);
        return;
      }
      if (editingTarget(e.target) || modal) return;
      // Enter belongs to the focused command, even with a selected table,
      // chart or text box. The browser dispatches the button's click.
      if (e.key === "Enter" && e.target instanceof Element &&
          e.target.closest(".ribbon button, .tabs button, .topbar button, .statusbar button")) return;
      if (!cmd && !e.altKey && !e.shiftKey &&
          (["PageUp","PageDown"].includes(e.key) ||
           (["Home","End"].includes(e.key) && e.target instanceof Element && e.target.closest(".thumbnail-list,.slide-sorter")))) {
        e.preventDefault();
        const index = e.key === "Home" ? 0 : e.key === "End" ? deck.slides.length - 1 :
          Math.min(deck.slides.length - 1, Math.max(0, activeIndex + (e.key === "PageUp" ? -1 : 1)));
        const target = deck.slides[index].id;
        selectSlide(target);
        if (e.target instanceof Element && e.target.closest(".thumbnail-list"))
          requestAnimationFrame(() => thumbnailList.current?.querySelectorAll<HTMLButtonElement>(".thumbnail-button")[index]?.focus());
        return;
      }
      if (cmd && !e.altKey && ["ArrowUp", "ArrowDown"].includes(e.key) &&
          e.target instanceof Element && e.target.closest(".thumbnail-list,.slide-sorter")) {
        e.preventDefault();
        const pane = e.target.closest(".thumbnail-list,.slide-sorter");
        commit(d => ({...d, slides:stepSlides(d.slides,selectedSlideIds,e.key==="ArrowUp"?-1:1,e.shiftKey)}));
        requestAnimationFrame(() => {
          const target = pane?.querySelector<HTMLElement>(`[data-slide-id="${CSS.escape(activeId)}"]`);
          target?.focus({preventScroll:true});target?.scrollIntoView({block:"nearest",inline:"nearest"});
        });
        return;
      }
      if (e.altKey && !cmd && !e.shiftKey && !activeTableSelection &&
          ["ArrowLeft", "ArrowRight"].includes(e.key) && selected.length) {
        e.preventDefault();
        const direction = e.key === "ArrowRight" ? 15 : -15;
        const update = (d: Deck) => ({...d, slides:d.slides.map(s=>s.id===slide.id
          ? {...s,elements:rotateElements(s.elements,selected,direction)} : s)});
        const key = `rotate:${slide.id}:${selected.join(",")}:${e.key}`;
        if (e.repeat && nudgeKey.current === key) preview(update); else commit(update);
        nudgeKey.current = key;
        return;
      }
      if (e.altKey && !cmd) return;
      if (cmd && !e.altKey && !e.shiftKey && textCapable &&
          ["b", "i", "u"].includes(e.key.toLowerCase())) {
        e.preventDefault();
        if (!e.repeat) toggleTextFormat(
          ({ b: "bold", i: "italic", u: "underline" } as const)[e.key.toLowerCase() as "b" | "i" | "u"],
        );
        return;
      }
      if (e.target instanceof Element && e.target.closest(".slide-insertion-gap") &&
          ["Delete", "Backspace"].includes(e.key)) {
        e.preventDefault();
        return;
      }
      if (activeTableSelection && selectedElement?.table) {
        const table = selectedElement.table;
        if (e.key === "Tab" && !cmd && !e.altKey) {
          e.preventDefault();
          const cells = visibleTableCells(table),
            index = cells.findIndex(
              (c) =>
                c.row === activeTableSelection.focus.row &&
                c.column === activeTableSelection.focus.column,
            );
          let focus = cells[index + (e.shiftKey ? -1 : 1)];
          if (!focus && !e.shiftKey && table.cells.length < MAX_TABLE_ROWS) {
            focus = { row: table.cells.length, column: 0 };
            const next = changeTableAxis(table, "row", table.cells.length);
            changeSlide((s) => ({
              ...s,
              elements: s.elements.map((el) =>
                el.id === selectedElement.id
                  ? {
                      ...el,
                      table: next,
                      height: Math.min(
                        100000,
                        el.height * (next.cells.length / table.cells.length),
                      ),
                    }
                  : el,
              ),
            }));
          }
          if (focus)
            setTableSelection({
              ...activeTableSelection,
              anchor: focus,
              focus,
            });
          return;
        }
        if (cmd && ["c", "x"].includes(e.key.toLowerCase())) {
          e.preventDefault();
          copySelection();
          if (e.key.toLowerCase() === "x") removeSelected();
          return;
        }
        if (e.key === "Delete" || e.key === "Backspace") {
          e.preventDefault();
          clearSelectedTableCells();
          return;
        }
        if (cmd && e.key.toLowerCase() === "a") {
          e.preventDefault();
          setTableSelection({
            elementId: selectedElement.id,
            anchor: { row: 0, column: 0 },
            focus: {
              row: table.cells.length - 1,
              column: table.cells[0].length - 1,
            },
          });
          return;
        }
        if (
          ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)
        ) {
          e.preventDefault();
          const focus = {
            row: Math.max(
              0,
              Math.min(
                table.cells.length - 1,
                activeTableSelection.focus.row +
                  (e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0),
              ),
            ),
            column: Math.max(
              0,
              Math.min(
                table.cells[0].length - 1,
                activeTableSelection.focus.column +
                  (e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0),
              ),
            ),
          };
          setTableSelection({
            ...activeTableSelection,
            anchor: e.shiftKey ? activeTableSelection.anchor : focus,
            focus,
          });
          return;
        }
      }
      if (e.key === "Tab" && !cmd && !e.altKey &&
          e.target instanceof Element && e.target.closest(".editable-slide [data-element-id]")) {
        const units = selectionUnits(slide.elements, slide.elements.map(element => element.id)).filter(unit => unit.members.some(element => !isElementHidden(element)));
        if (!units.length) return;
        e.preventDefault();
        const focused = e.target.closest<HTMLElement>("[data-element-id]")?.dataset.elementId;
        const index = units.findIndex(unit => unit.members.some(element => element.id === focused));
        const next = units[(index + (e.shiftKey ? -1 : 1) + units.length) % units.length];
        finish();
        setEditing(null);
        setTableSelection(null);
        setSelected(next.members.map(element => element.id));
        requestAnimationFrame(() => document.querySelector<HTMLElement>(
          `.editable-slide [data-element-id="${CSS.escape(next.members.find(element => !isElementHidden(element))!.id)}"]`,
        )?.focus({ preventScroll: true }));
        return;
      }
      if (
        e.key === "Enter" &&
        selectedElement?.type === "chart" && selected.length === 1 &&
        !selectedElement.locked
      ) {
        e.preventDefault();
        openChart(selectedElement.id);
      } else if (
        e.key === "Enter" &&
        selectedElement?.type === "table" &&
        !selectedElement.locked
      ) {
        e.preventDefault();
        openTable(selectedElement.id);
      } else if (cmd && e.key.toLowerCase() === "z") {
        e.preventDefault();
        e.shiftKey ? redo() : undo();
      } else if (cmd && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      } else if (cmd && e.key.toLowerCase() === "g") {
        e.preventDefault();
        changeSlide((s) => ({
          ...s,
          elements: e.shiftKey
            ? ungroupElements(s.elements, selected)
            : groupElements(s.elements, selected),
        }));
      } else if (cmd && e.key.toLowerCase() === "d") {
        e.preventDefault();
        if (e.shiftKey) duplicateCurrentSlide(); else duplicateSelected();
      } else if (cmd && e.key.toLowerCase() === "a") {
        e.preventDefault();
        if (
          e.target instanceof Element &&
          e.target.closest(".thumbnail-list,.slide-sorter")
        )
          setSlideSelection(deck.slides.map((s) => s.id));
        else setSelected(expandGroups(slide.elements, slide.elements.filter(el => !isElementHidden(el)).map(el => el.id)));
      } else if (cmd && e.key.toLowerCase() === "c") {
        e.preventDefault();
        copySelection();
      } else if (cmd && e.key.toLowerCase() === "x") {
        e.preventDefault();
        cutSelection();
      } else if (cmd && e.key.toLowerCase() === "m") {
        e.preventDefault();
        addSlide();
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        if (
          !selected.length &&
          e.target instanceof Element &&
          e.target.closest(".thumbnail-list, .slide-sorter")
        )
          removeSlide();
        else removeSelected();
      } else if (
        e.key === "Enter" &&
        (selectedElement?.type === "text" ||
          selectedElement?.type === "shape") &&
        !selectedElement.locked
      ) {
        e.preventDefault();
        begin();
        setEditing(selectedElement.id);
      } else if (
        ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)
      ) {
        e.preventDefault();
        if (selected.length) {
          if (
            !slide.elements.some((el) => selected.includes(el.id) && !el.locked)
          )
            return;
          const amount = e.shiftKey ? 10 : 1;
          const move = (s: Slide) => ({
            ...s,
            elements: s.elements.map((el) =>
              selected.includes(el.id) && !el.locked
                ? {
                    ...el,
                    x:
                      el.x +
                      (e.key === "ArrowLeft"
                        ? -amount
                        : e.key === "ArrowRight"
                          ? amount
                          : 0),
                    y:
                      el.y +
                      (e.key === "ArrowUp"
                        ? -amount
                        : e.key === "ArrowDown"
                          ? amount
                          : 0),
                  }
                : el,
            ),
          });
          const update = (d: Deck) => ({
            ...d,
            slides: d.slides.map((s) => (s.id === slide.id ? move(s) : s)),
          });
          const key = `${slide.id}:${selected.join(",")}:${e.key}:${amount}`;
          if (e.repeat && nudgeKey.current === key) preview(update);
          else commit(update);
          nudgeKey.current = key;
        } else {
          const idx = Math.max(
            0,
            Math.min(
              deck.slides.length - 1,
              activeIndex + (["ArrowLeft", "ArrowUp"].includes(e.key) ? -1 : 1),
            ),
          );
          selectSlide(deck.slides[idx].id);
        }
      }
    };
    const stopNudge = () => {
      nudgeKey.current = null;
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", stopNudge);
    window.addEventListener("blur", stopNudge);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", stopNudge);
      window.removeEventListener("blur", stopNudge);
    };
  });
  useEffect(() => {
    const copyCells = (event: ClipboardEvent) => {
      if (androidReadOnly) return;
      if (
        modal || busy || menu || pendingInk || ribbonFlyoutOpen() ||
        presentationActive.current ||
        editingTarget(event.target) ||
        event.defaultPrevented
      )
        return;
      event.preventDefault();
      if (event.type === "cut") cutSelection(event.clipboardData);
      else copySelection(event.clipboardData);
    };
    window.addEventListener("copy", copyCells);
    window.addEventListener("cut", copyCells);
    return () => {
      window.removeEventListener("copy", copyCells);
      window.removeEventListener("cut", copyCells);
    };
  });
  const pasteFromClipboard = async () => {
    if (androidReadOnly) return;
    if (!ready || busy || modalRef.current || presentationActive.current || editing)
      return;
    const shortcut = /Mac/i.test(navigator.platform) ? "⌘V" : "Ctrl+V";
    if (window.desktop?.pasteTableClipboard) {
      try { await window.desktop.pasteTableClipboard(); }
      catch { notify(`슬라이드에서 ${shortcut}로 붙여넣으세요.`); }
      return;
    }
    const request = ++clipboardRequest.current;
    const context = clipboardContext.current;
    let cancelled = false;
    const cancel = () => { cancelled = true; };
    const current = () => !cancelled && request === clipboardRequest.current &&
      context === clipboardContext.current && !modalRef.current &&
      !presentationActive.current;
    const changed = () => notify("삽입 위치나 편집 상태가 바뀌었습니다. 다시 붙여넣으세요.");
    document.addEventListener("focusin", cancel);
    document.addEventListener("pointerdown", cancel, true);
    document.addEventListener("keydown", cancel, true);
    window.addEventListener("blur", cancel);
    try {
      const data = new DataTransfer();
      if (navigator.clipboard.read) {
        const items = await navigator.clipboard.read();
        // HTML and TSV must come from the same clipboard snapshot/item.
        const item = items.find(item => item.types.includes("text/html")) ??
          items.find(item => item.types.includes("text/plain"));
        for (const type of ["text/html", "text/plain"])
          if (item?.types.includes(type))
            data.setData(type, await (await item.getType(type)).text());
      } else data.setData("text/plain", await navigator.clipboard.readText());
      if (!current()) { changed(); return; }
      if (!data.types.length) { notify("클립보드에 붙여넣을 글이나 표가 없습니다."); return; }
      window.dispatchEvent(new ClipboardEvent("paste", {
        bubbles: true, cancelable: true, clipboardData: data,
      }));
    } catch {
      if (!current()) { changed(); return; }
      if (clipboardToken.current) {
        pasteSelection();
        notify(`앱에서 복사한 항목을 붙였습니다. 외부 내용은 ${shortcut}로 붙여넣으세요.`);
      } else notify(`슬라이드에서 ${shortcut}로 붙여넣으세요.`);
    } finally {
      document.removeEventListener("focusin", cancel);
      document.removeEventListener("pointerdown", cancel, true);
      document.removeEventListener("keydown", cancel, true);
      window.removeEventListener("blur", cancel);
    }
  };
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      if (androidReadOnly) return;
      if (presentationActive.current) {
        e.preventDefault();
        return;
      }
      if (e.defaultPrevented || editingTarget(e.target) || editing || modal || busy || menu || pendingInk || ribbonFlyoutOpen())
        return;
      if (
        clipboardToken.current &&
        (e.clipboardData?.getData("application/x-slide-studio") ===
          clipboardToken.current || e.clipboardData?.getData("text/html").includes(`data-slide-studio-copy="${clipboardToken.current}"`))
      ) {
        e.preventDefault();
        pasteSelection();
        return;
      }
      const html=e.clipboardData?.getData('text/html');
      const token = e.clipboardData?.getData("application/x-slide-studio") ||
        html?.match(/data-slide-studio-copy="([a-f0-9-]{36})"/i)?.[1];
      if (token && window.desktop?.readCopy) {
        e.preventDefault();
        const context = clipboardContext.current;
        void window.desktop.readCopy(token).then(data => {
          if (context !== clipboardContext.current) return;
          if (!data) { notify("원본에서 다시 복사해 주세요."); return; }
          clipboard.current = data as typeof clipboard.current;
          clipboardToken.current = token;
          pasteSelection();
        }).catch(() => notify("붙여넣지 못했습니다."));
        return;
      }
      if(html){
        try{
          const source=readStudioTable(html);
          if(source){
            e.preventDefault();
            if(activeTableSelection&&selectedElement?.table){
              if(selectedElement.locked){notify('잠긴 표에는 붙여넣을 수 없습니다.');return;}
              const next=pasteStudioTable(selectedElement.table,activeTableSelection.focus.row,activeTableSelection.focus.column,source);
              const candidate = {...deck,slides:deck.slides.map(s=>s.id===slide.id?{...s,elements:s.elements.map(el=>el.id===selectedElement.id?{...el,table:next}:el)}:s)};
              if (!withinCapacity({}, candidate)) return;
              changeSlide(s=>({...s,elements:s.elements.map(el=>el.id===selectedElement.id?{...el,table:next}:el)}));
            }else if (!insertElements([createTableElement(source,deck.width,deck.height)])) return;
            notify('표를 붙여넣었습니다.');return;
          }
        }catch(error){e.preventDefault();notify(error instanceof Error?error.message:'표를 붙여넣지 못했습니다.');return;}
      }
      // Office/Studio may include a bitmap preview alongside editable HTML.
      // Prefer the native table, while ordinary image paste remains unchanged.
      const file = Array.from(e.clipboardData?.items || [])
        .find((i) => i.type.startsWith("image/"))
        ?.getAsFile();
      if (file) {
        e.preventDefault();
        void addImage(file);
        return;
      }
      const text = e.clipboardData?.getData("text/plain");
      if (text) {
        e.preventDefault();
        if (
          activeTableSelection &&
          selectedElement?.table &&
          !selectedElement.locked
        ) {
          try {
            const data = parseTableClipboard(text),
              next = pasteTableClipboard(
                selectedElement.table,
                activeTableSelection.focus.row,
                activeTableSelection.focus.column,
                data,
              );
            changeSlide((s) => ({
              ...s,
              elements: s.elements.map((el) =>
                el.id === selectedElement.id
                  ? {
                      ...el,
                      table: next,
                      height: Math.min(
                        100000,
                        (el.height * next.cells.length) /
                          selectedElement.table!.cells.length,
                      ),
                    }
                  : el,
              ),
            }));
          } catch (error) {
            notify(
              error instanceof Error
                ? error.message
                : "표 데이터를 붙여넣지 못했습니다.",
            );
          }
          return;
        }
        insertElements([
          element("text", {
            text,
            x: 80,
            y: 80,
            width: Math.max(160, deck.width - 160),
            height: 80,
            autoHeight: true,
            wrap: true,
          }),
        ]);
      }
    };
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  });
  const openUpdates = (check = false) => {
    if (busy || openingFile.current || savingPptx.current || printing.current || presentationActive.current || modal && modal !== "updates") return;
    finish(); setEditing(null); setMenu(null); setModal("updates");
    if (check) void updates.run("check");
  };
  useEffect(() =>
    window.desktop?.onMenu((action) => {
      if (androidReadOnly && !["open", "present"].includes(action)) return;
      if (presentationActive.current) {
        if (action === "undo" || action === "redo") presentationInk.current?.command(action);
        if (action === "present") movePresent(1);
        if (action === "print") presentationInk.current?.command("pen");
        if (action.startsWith("presentation-"))
          presentationInk.current?.command(action.slice(13));
        return;
      }
      if ((modal === "table" || modal === "chart") && (action === "save" || action === "save-as")) {
        window.dispatchEvent(new Event("studio-draft-save"));
        return;
      }
      if (openingFile.current || modal || pendingInk) return;
      if (action === "undo" || action === "redo") {
        if (busy || savingPptx.current || printing.current) return;
        const focused = document.activeElement;
        if (focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement) {
          document.execCommand(action);
          return;
        }
        if (menu || ribbonFlyoutOpen()) return;
        runToolbarHistory(action);
        return;
      }
      if (action === "new") { setMenu(null); setModal("new"); }
      if (action === "open") void openProject();
      if (action === "save") void savePptx();
      if (action === "save-as") void savePptx(true);
      if (action === "export-pdf") void exportPdf();
      if (action === "print") void printDeck();
      if (action === "present") startPresent();
      if (action === "updates-check") openUpdates(true);
      if (action === "updates-manual") openUpdates();
    }),
  );

  useEffect(() => {
    // F5 belongs to the presentation even while a text/numeric editor has
    // focus. Capture it before those editors stop propagation (and before a
    // browser can reload the document). Dialogs/composition keep their state.
    const key = (event: KeyboardEvent) => {
      if (event.key !== "F5" || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.defaultPrevented) return;
      event.preventDefault();event.stopPropagation();
      if (event.isComposing || event.repeat || !ready || presentationActive.current || modal || busy ||
          pendingInk || menu || objectMenu || colorPalette || textMenu || slideMenu || ribbonFlyoutOpen()) return;
      startPresent(!event.shiftKey);
    };
    window.addEventListener("keydown",key,true);
    return ()=>window.removeEventListener("keydown",key,true);
  });

  useEffect(() => {
    // Desktop shortcuts are handled by the native menu. Capture the browser
    // shortcut before a text editor stops bubbling the key event.
    if (window.desktop) return;
    const onPrintKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === "s") {
        event.preventDefault(); event.stopPropagation();
        if (!event.repeat && !presentationActive.current) void savePptx(event.shiftKey);
        return;
      }
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === "p") {
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) {
          if (presentationActive.current)
            presentationInk.current?.command("pen");
          else void printDeck();
        }
      }
    };
    window.addEventListener("keydown", onPrintKey, true);
    return () => window.removeEventListener("keydown", onPrintKey, true);
  });

  const toggleTextFormat = (format: InlineFormat) => {
    if (!textCapable || selectedElement?.locked) return;
    if (!editing) {
      patchSelectedText({ [format]: !selectedTextStyle?.[format] });
      return;
    }
    const host = document.querySelector<HTMLElement>(".editing-text");
    const selection = host ? captureTextSelection(host) : undefined;
    // A missing DOM selection while editing must never format the whole box.
    if (!selection) return;
    restoreTextSelection(selection);
    const inputType = `format${format[0].toUpperCase()}${format.slice(1)}`;
    trackTextFormat(selection.host, inputType);
    document.execCommand("styleWithCSS", false, "true");
    document.execCommand(format);
    selection.host.dispatchEvent(
      new InputEvent("input", { bubbles: true, inputType }),
    );
  };

  const openTextColor = (
    selection?: TextMenuSelection,
    point?: { x: number; y: number },
  ) => {
    if (!textCapable || selectedElement?.locked) return;
    const host = document.querySelector<HTMLElement>(".editing-text");
    const retained =
      selection ??
      (host ? captureTextSelection(host) : undefined) ??
      (colorSelection.current?.host.isConnected
        ? colorSelection.current
        : undefined);
    colorSelection.current = undefined;
    const trigger = document
      .querySelector("[data-text-format-trigger]")
      ?.getBoundingClientRect();
    let anchor = retained?.range.startContainer;
    if (retained && !retained.range.collapsed) {
      const walker = document.createTreeWalker(
        retained.host,
        NodeFilter.SHOW_TEXT,
      );
      let node: Node | null;
      while ((node = walker.nextNode())) {
        if (!node.textContent || !retained.range.intersectsNode(node)) continue;
        if (
          node === retained.range.startContainer &&
          retained.range.startOffset >= node.textContent.length
        )
          continue;
        if (
          node === retained.range.endContainer &&
          retained.range.endOffset === 0
        )
          continue;
        anchor = node;
        break;
      }
    }
    const parent = anchor instanceof Element ? anchor : anchor?.parentElement;
    setColorPalette({
      x:
        point?.x ??
        trigger?.left ??
        retained?.range.getBoundingClientRect().left ??
        300,
      y:
        point?.y ??
        (trigger ? trigger.bottom + 7 : undefined) ??
        retained?.range.getBoundingClientRect().bottom ??
        180,
      color:
        (parent ? cssColorHex(getComputedStyle(parent).color) : undefined) ??
        selectedTextStyle?.color ??
        "#233D35",
      selection: retained,
      partial: !!host || !!selection,
      ids: [...selected],
      slideId: activeId,
    });
  };
  const closeTextColor = (restore: boolean) => {
    const selection = colorPalette?.selection;
    if (restore && selection) restoreTextSelection(selection);
    else if (!restore && colorPalette?.partial) {
      finish();
      setEditing(null);
    }
    setColorPalette(null);
  };
  const applyTextColor = (color: string) => {
    if (!colorPalette || colorPalette.slideId !== activeId) return;
    if (colorPalette.partial) {
      const selection = colorPalette.selection;
      if (!selection?.host.isConnected || selection.range.collapsed) return;
      restoreTextSelection(selection);
      trackTextFormat(selection.host, "formatFontColor");
      document.execCommand("styleWithCSS", false, "true");
      document.execCommand("foreColor", false, color);
      selection.host.dispatchEvent(
        new InputEvent("input", {
          bubbles: true,
          inputType: "formatFontColor",
        }),
      );
      const next = captureTextSelection(selection.host);
      setColorPalette(null);
      if (next) restoreTextSelection(next);
    } else {
      changeSlide((s) => ({
        ...s,
        elements: s.elements.map((el) =>
          colorPalette.ids.includes(el.id) && !el.locked
            ? el.table
              ? {
                  ...el,
                  table: applyTableCellFormat(
                    el.table,
                    el.id === activeTableSelection?.elementId && tableRange
                      ? tableRange
                      : {
                          startRow: 0,
                          endRow: el.table.cells.length - 1,
                          startColumn: 0,
                          endColumn: el.table.cells[0].length - 1,
                        },
                    { color },
                  ),
                }
              : patchText(el, { color })
            : el,
        ),
      }));
      setColorPalette(null);
    }
  };

  const rememberTextRange = () => {
    const host = document.querySelector<HTMLElement>(".editing-text");
    if (host) {
      const selection = captureTextSelection(host);
      if (selection) ribbonTextSelection.current = selection;
    }
  };
  const copyFormat = (repeat = false) => {
    if (!selectedElement) return;
    let sample = captureObjectFormat(selectedElement, activeTableSelection?.focus);
    const host = document.querySelector<HTMLElement>(".editing-text");
    const selection = host && captureTextSelection(host);
    if (selection) sample = captureInlineFormat(selection, sample);
    setFormatSample(sample);
    setPainterMode(repeat ? "repeat" : "once");
  };
  const pasteFormat = (ids = selected, pointer = false) => {
    if (!formatSample) return;
    const host = document.querySelector<HTMLElement>(".editing-text");
    if (host && !pointer) {
      const detail: PaintTextDetail = { sample: formatSample, applied: false };
      host.dispatchEvent(new CustomEvent(PAINT_TEXT_EVENT, { detail }));
      if (!detail.applied) { notify("서식을 적용할 글자를 먼저 선택하세요."); return; }
    } else {
      if (!ids.length) return;
      finish(); setEditing(null);
      changeSlide(s => ({ ...s, elements: s.elements.map(element => ids.includes(element.id)
        ? applyObjectFormat(element, formatSample, activeTableSelection?.elementId === element.id ? tableRange : undefined) : element) }));
      setSelected(ids);
    }
    if (painterMode !== "repeat") setPainterMode(null);
  };
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || presenting || busy || modal || pendingInk || menu || objectMenu || ribbonFlyoutOpen()) return;
      if (event.key === "Escape" && painterMode) {
        event.preventDefault(); event.stopPropagation(); setPainterMode(null); return;
      }
      if (!(event.ctrlKey || event.metaKey) || !event.shiftKey || event.altKey || event.repeat) return;
      const value = event.key.toLowerCase();
      if (!["c", "v"].includes(value)) return;
      const target = event.target instanceof Element ? event.target : null;
      if (editingTarget(target) && !target?.closest(".editing-text")) return;
      event.preventDefault(); event.stopPropagation();
      if (value === "c") copyFormat(); else pasteFormat();
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  });
  useEffect(() => { if (presenting || busy || modal) setPainterMode(null); }, [presenting, busy, modal]);
  const setTextStyle = (
    key: "fontFamily" | "fontSize" | "align",
    value: string | number,
  ) => {
    if (!textCapable || selectedElement?.locked) return;
    if (!editing) {
      patchSelectedText({ [key]: value });
      return;
    }
    const host = document.querySelector<HTMLElement>(".editing-text");
    const selection =
      host && (captureTextSelection(host) ?? ribbonTextSelection.current);
    if (!selection || selection.host !== host || !host.isConnected) return;
    restoreTextSelection(selection);
    if (key === "align") {
      host.dispatchEvent(new CustomEvent<TextAlignmentDetail>(TEXT_ALIGN_EVENT, {
        detail: { align: value as NonNullable<SlideElement["align"]> },
      }));
      ribbonTextSelection.current = captureTextSelection(host);
      return;
    }
    const command =
      key === "fontFamily"
          ? "fontName"
          : "fontSize";
    const type = `format${command[0].toUpperCase()}${command.slice(1)}`;
    trackTextFormat(host, type);
    if (key === "fontSize") setSelectedFontSize(host, Number(value));
    else {
      document.execCommand("styleWithCSS", false, "true");
      document.execCommand(
        command,
        false,
        key === "fontFamily" ? String(value) : undefined,
      );
    }
    host.dispatchEvent(
      new InputEvent("input", { bubbles: true, inputType: type }),
    );
    ribbonTextSelection.current = captureTextSelection(host);
  };
  const adjustFontSize = (direction: 1 | -1) => {
    if (!textCapable || selectedElement?.locked) return;
    if (!editing) {
      changeSlide(s => ({ ...s, elements: s.elements.map(element =>
        selected.includes(element.id)
          ? stepTextFontSizes(element, direction, activeTableSelection?.elementId === element.id ? tableRange : undefined)
          : element) }));
      return;
    }
    const host = document.querySelector<HTMLElement>(".editing-text");
    const selection = host && (captureTextSelection(host) ?? ribbonTextSelection.current);
    if (!selection || selection.host !== host || !host.isConnected) return;
    restoreTextSelection(selection);
    trackTextFormat(host, "formatFontSize");
    setSelectedFontSize(host, size => stepFontPixels(size, direction));
    host.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "formatFontSize" }));
    ribbonTextSelection.current = captureTextSelection(host);
  };
  useEffect(() => {
    const alignKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || presenting || busy || modal ||
          pendingInk || menu || objectMenu || colorPalette || textMenu || event.repeat || ribbonFlyoutOpen()) return;
      if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || !textCapable) return;
      const align = ({l:"left",e:"center",r:"right",j:"justify"} as const)[event.key.toLowerCase() as "l"|"e"|"r"|"j"];
      if (!align) return;
      const target = event.target instanceof Element ? event.target : null;
      if (editingTarget(target) && !target?.closest(".editing-text")) return;
      event.preventDefault();event.stopPropagation();setTextStyle("align",align);
    };
    window.addEventListener("keydown",alignKey,true);
    return ()=>window.removeEventListener("keydown",alignKey,true);
  });
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || presenting || busy || modal || pendingInk || menu || objectMenu || colorPalette || textMenu || ribbonFlyoutOpen()) return;
      if (!(event.ctrlKey || event.metaKey) || !event.shiftKey || event.altKey) return;
      const direction = [">", "."].includes(event.key) ? 1 : ["<", ","].includes(event.key) ? -1 : undefined;
      if (!direction) return;
      const target = event.target instanceof Element ? event.target : null;
      if (editingTarget(target) && !target?.closest(".editing-text")) return;
      event.preventDefault(); event.stopPropagation();
      adjustFontSize(direction);
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  });
  const imageToolsDisabled = selected.length !== 1 || selectedElement?.type !== "image" || !!selectedElement.locked;
  const imageTools = <div className="image-format-tools" role="group" aria-label="그림 서식">
    <button aria-label="그림 자르기" disabled={imageToolsDisabled || !selectedElement?.width || !selectedElement.height} onClick={openImageCrop}><Crop size={15} />자르기</button>
    <button aria-label="그림 교체" title="위치와 크기를 유지하여 그림 교체" disabled={imageToolsDisabled} onClick={chooseReplacementImage}><ImageIcon size={15} />그림 교체</button>
    <button aria-label="그림 맞춤" title="전체 그림을 틀 안에 표시" disabled={imageToolsDisabled} onClick={() => void fitImage("fit")}><Maximize size={15} />맞춤</button>
    <button aria-label="그림 채우기" title="그림의 비율을 유지하며 틀을 가득 채우기" disabled={imageToolsDisabled} onClick={() => void fitImage("fill")}><Crop size={15} />채우기</button>
  </div>;
  const classicHome = windowsEditor && tab === "home";
  const homeTextDisabled = !textCapable || !!selectedElement?.locked || selectedElement?.type === "table";
  const runHomeText = (command: HomeTextCommand) => {
    if (homeTextDisabled) return;
    if (editing) {
      const host = document.querySelector<HTMLElement>(".editing-text");
      if (!host) return;
      const range = captureTextSelection(host) ?? ribbonTextSelection.current;
      if (!range || range.host !== host) return;
      if ("style" in command && range.range.collapsed) {
        notify("서식을 적용할 글자를 먼저 선택하세요.");
        return;
      }
      restoreTextSelection(range);
      host.dispatchEvent(new CustomEvent(HOME_TEXT_EVENT, { detail: command }));
      ribbonTextSelection.current = captureTextSelection(host);
      return;
    }
    changeSlide(s => ({ ...s, elements: s.elements.map(el =>
      selected.includes(el.id) ? formatHomeText(el, command) : el) }));
  };
  const fontTools = (
    <>
      <div className="font-row">
        <select
          aria-label="글꼴"
          data-text-selection-control
          onPointerDown={rememberTextRange}
          onFocus={rememberTextRange}
          value={
            editing
              ? inlineTextStyle.fontFamily
              : selectedTextStyle?.fontFamily || (classicHome ? "맑은 고딕" : "Arial")
          }
          disabled={!textCapable || selectedElement?.locked}
          onChange={(e) => setTextStyle("fontFamily", e.target.value)}
        >
          {[
            ...new Set([
              selectedTextStyle?.fontFamily || "Arial",
              ...(editing ? [inlineTextStyle.fontFamily] : []),
              "Arial",
              "Calibri",
              "Calibri Light",
              "맑은 고딕",
              "Segoe UI",
              "Aptos",
              "나눔바른고딕",
              "Apple SD Gothic Neo",
              "Helvetica Neue",
              "Georgia",
              "Times New Roman",
              "Courier New",
            ]),
          ].map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
        <NumberInput
          key={selected.join(",")}
          aria-label="글자 크기"
          data-text-selection-control
          onPointerDown={rememberTextRange}
          onFocus={rememberTextRange}
          min={FONT_POINT_MIN}
          max={FONT_POINT_MAX}
          step={0.1}
          title="글자 크기 (pt · 포인트)"
          value={
            pixelsToPoints(editing
              ? inlineTextStyle.fontSize
              : selectedTextStyle?.fontSize || 32)
          }
          disabled={!textCapable || selectedElement?.locked}
          onChange={(fontSize) => setTextStyle("fontSize", pointsToPixels(fontSize))}
        />
        {classicHome ? <>
        <Tool small icon={<AArrowUp size={17} />} title="글자 크게" preserveTextSelection
          disabled={!textCapable || selectedElement?.locked} onClick={() => adjustFontSize(1)} />
        <Tool small icon={<AArrowDown size={17} />} title="글자 작게" preserveTextSelection
          disabled={!textCapable || selectedElement?.locked} onClick={() => adjustFontSize(-1)} />
          <Tool small icon={<RibbonIcon name="clear"/>} title="글꼴 서식 지우기" preserveTextSelection
            disabled={homeTextDisabled} onClick={() => runHomeText({style: {
              fontFamily: "Malgun Gothic", fontSize: 32, bold: false, italic: false,
              underline: false, caps: "none", letterSpacing: 0, color: THEMES.find(t => t.id === deck.theme)?.text ?? "#171717",
            }})}/>
        </> : <span className="font-unit" aria-hidden="true">pt</span>}
      </div>
      <div className="format-row">
        {!classicHome && <>
        <Tool small icon={<AArrowUp size={17} />} title="글자 크게" preserveTextSelection
          disabled={!textCapable || selectedElement?.locked} onClick={() => adjustFontSize(1)} />
        <Tool small icon={<AArrowDown size={17} />} title="글자 작게" preserveTextSelection
          disabled={!textCapable || selectedElement?.locked} onClick={() => adjustFontSize(-1)} />
        </>}
        <Tool
          small
          icon={<Bold size={17} />}
          title="굵게"
          preserveTextSelection
          active={
            editing ? inlineFormat.bold : selectedTextStyle?.bold || false
          }
          disabled={!textCapable || selectedElement?.locked}
          onClick={() => toggleTextFormat("bold")}
        />
        <Tool
          small
          icon={<Italic size={17} />}
          title="기울임"
          preserveTextSelection
          active={
            editing ? inlineFormat.italic : selectedTextStyle?.italic || false
          }
          disabled={!textCapable || selectedElement?.locked}
          onClick={() => toggleTextFormat("italic")}
        />
        <Tool
          small
          icon={<Underline size={17} />}
          title="밑줄"
          preserveTextSelection
          active={
            editing
              ? inlineFormat.underline
              : selectedTextStyle?.underline || false
          }
          disabled={!textCapable || selectedElement?.locked}
          onClick={() => toggleTextFormat("underline")}
        />
        {classicHome && <TextExtras run={runHomeText} disabled={homeTextDisabled}/>}
        <button
          className="toolbar-color"
          title="글자 색"
          aria-label="글자 색"
          data-text-format-trigger
          disabled={!textCapable || selectedElement?.locked}
          onPointerDown={() => {
            const host = document.querySelector<HTMLElement>(".editing-text");
            colorSelection.current = host
              ? captureTextSelection(host)
              : undefined;
          }}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => openTextColor()}
        >
          <span>A</span>
          <span
            className="color-bar"
            style={{
              background: editing
                ? inlineTextStyle.color
                : selectedTextStyle?.color || (classicHome ? "#c53d2c" : "#233D35"),
            }}
          />
        </button>
      </div>
    </>
  );
  const addPreset = (preset: typeof EXTRA_SHAPES[number]) => {
    insertElements([element("shape", {
      shape: "custom",
      paths: [{d: preset.d, width: 100, height: 100, fill: true, stroke: true}],
      x: deck.width * .35, y: deck.height * .3, width: 220, height: 180,
      ...shapeInsertionStyle(preset.id),
    })]);
  };
  const shapeMenu = (
    <div
      className="popover shape-popover"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <h4>도형 삽입</h4>
      <div className="shape-options">
        {(
          [
            ["rect", "사각형", <Square />],
            [
              "roundRect",
              "둥근 사각형",
              <Square style={{ borderRadius: 5 }} />,
            ],
            ["ellipse", "타원", <Circle />],
            ["triangle", "삼각형", <Triangle />],
            ["line", "선", <Minus />],
            ["arrow", "화살표", <ArrowRight />],
          ] as [ShapeKind, string, ReactNode][]
        ).map(([shape, label, icon]) => (
          <button key={shape} onClick={() => addElement("shape", shape)}>
            {icon}
            <span>{label}</span>
          </button>
        ))}
        {EXTRA_SHAPES.map((preset) => (
          <button
            key={preset.id}
            onClick={() => addPreset(preset)}
          >
            <svg
              width="24"
              height="24"
              viewBox="-4 -4 108 108"
              aria-hidden="true"
            >
              <path d={preset.d}
                fill={shapeInsertionStyle(preset.id).fill === "transparent" ? "none" : "currentColor"}
                stroke={shapeInsertionStyle(preset.id).strokeWidth ? "currentColor" : "none"}
                strokeWidth={6} />
            </svg>
            <span>{preset.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
  const formatGroup = (
    <>{selectedElement?.type === "image" ? <div className="ribbon-group">{imageTools}<span className="group-label">그림 서식</span></div> : <div className="ribbon-group shape-format-group" role="group" aria-label="도형 서식">
                <div className="shape-format-controls">
                  <label>
                    채우기
                    <input type="color" aria-label="도형 채우기 색"
                      value={shapeStyleTarget?.fill && shapeStyleTarget.fill !== "transparent" ? shapeStyleTarget.fill : "#FFFFFF"}
                      disabled={shapeStylesDisabled}
                      onChange={(event) => setShapeFill(event.target.value)} />
                  </label>
                  <label>
                    <input type="checkbox" aria-label="도형 채우기 없음"
                      checked={shapeStyleTarget?.fill === "transparent" && !shapeStyleTarget.imageFill}
                      disabled={shapeStylesDisabled}
                      onChange={(event) => setShapeFill(event.target.checked ? "transparent" : DEFAULT_SHAPE_FILL)} />
                    채우기 없음
                  </label>
                  <label>
                    선 색
                    <input type="color" aria-label="도형 선 색"
                      value={shapeStyleTarget?.stroke && shapeStyleTarget.stroke !== "transparent" ? shapeStyleTarget.stroke : "#233D35"}
                      disabled={shapeStylesDisabled}
                      onChange={(event) => setShapeStroke(event.target.value)} />
                  </label>
                  <label className="shape-line-width">
                    두께
                    <NumberInput aria-label="도형 선 두께"
                      key={selected.join(",")}
                      value={shapeStyleTarget?.strokeWidth || 0}
                      min={0} max={30} step={0.5}
                      disabled={shapeStylesDisabled}
                      onChange={setShapeStrokeWidth} />
                  </label>
                </div>
                <span className="group-label">도형 서식</span>
              </div>}</>
  );
  const alignmentMenu = menu === "align" && <ObjectAlignMenu
    count={selectionUnits(slide.elements, selected).filter(unit => !unit.locked).length}
    scope={alignScope} onScope={setAlignScope} onAction={alignElements}
    onClose={() => {
      setMenu(null);
      document.querySelector<HTMLButtonElement>('#object-align-trigger, .drawing-group button[aria-label="정렬"]')?.focus({preventScroll:true});
    }}/>;
  const arrangeGroup = (
              <div className="ribbon-group arrange-group">
                <div className="tools-stack">
                  <button
                    disabled={!selected.length}
                    onClick={() => layerSelected("front")}
                  >
                    <ArrowUpToLine size={15} />맨 앞으로
                  </button>
                  <button
                    disabled={!selected.length}
                    onClick={() => layerSelected("back")}
                  >
                    <ArrowDownToLine size={15} />맨 뒤로
                  </button>
                  <div className="menu-anchor">
                    <button id="object-align-trigger" aria-haspopup="menu" aria-expanded={menu === "align"}
                      disabled={!selected.length} onPointerDown={event=>event.stopPropagation()}
                      onClick={()=>setMenu(menu === "align" ? null : "align")}>
                      <AlignLeft size={15}/>개체 맞춤<ChevronDown size={12}/>
                    </button>
                    {alignmentMenu}
                  </div>
                </div>
                <span className="group-label">정렬</span>
              </div>
  );
  const alignmentTools = (
                <div className="tools-row align-tools">
                  {(
                    [
                      ["left", AlignLeft, "왼쪽 정렬"],
                      ["center", AlignCenter, "가운데 정렬"],
                      ["right", AlignRight, "오른쪽 정렬"],
                      ["justify", AlignJustify, "양쪽 맞춤"],
                    ] as const
                  ).map(([align, Icon, label]) => (
                    <Tool
                      key={align}
                      small
                      icon={<Icon size={18} />}
                      title={label}
                      preserveTextSelection
                      active={
                        (editing
                          ? inlineTextStyle.align
                          : textCapable ? uniformTextAlignment(selectedTextStyle) : undefined) === align
                      }
                      disabled={!textCapable || !!selectedElement?.locked}
                      onClick={() => setTextStyle("align", align)}
                    />
                  ))}
                </div>
  );
  const listTools = (
    <>
                <button
                  aria-label="• 글머리 기호" title="글머리 기호" className="ribbon-text-action"
                  disabled={
                    !textCapable ||
                    selectedElement?.locked ||
                    (selectedElement?.type === "table" && !editing)
                  }
                  data-text-selection-control
                  onPointerDown={(event) => {
                    if (editing) event.preventDefault();
                  }}
                  aria-pressed={
                    selectedElement?.type === "text" &&
                    hasTextBullets(selectedElement)
                  }
                  onClick={() => {
                    if (editing) {
                      document
                        .querySelector(".editing-text")
                        ?.dispatchEvent(
                          new Event("slide-studio:toggle-bullets"),
                        );
                      return;
                    }
                    finish();
                    setEditing(null);
                    changeSlide((s) => ({
                      ...s,
                      elements: s.elements.map((e) =>
                        selected.includes(e.id) &&
                        !e.locked &&
                        (e.type === "text" || e.type === "shape")
                          ? toggleTextBullets(e)
                          : e,
                      ),
                    }));
                  }}
                >
                  {classicHome ? <List size={18}/> : "• 글머리 기호"}
                </button>
                <button
                  aria-label="1. 번호 매기기" title="번호 매기기" className="ribbon-text-action"
                  disabled={homeTextDisabled}
                  data-text-selection-control
                  onPointerDown={(e) => {
                    if (editing) e.preventDefault();
                  }}
                  onClick={() => {
                    if (editing) {
                      document
                        .querySelector(".editing-text")
                        ?.dispatchEvent(
                          new Event("slide-studio:toggle-numbering"),
                        );
                      return;
                    }
                    changeSlide((s) => ({
                      ...s,
                      elements: s.elements.map((e) =>
                        selected.includes(e.id) && !e.locked
                          ? toggleTextNumbering(e)
                          : e,
                      ),
                    }));
                  }}
                >
                  {classicHome ? <ListOrdered size={18}/> : "1. 번호 매기기"}
                </button>
    </>
  );
  const layoutMenu = (
    <div
      className="popover layout-popover"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <h4>{menu === "relayout" ? "슬라이드 레이아웃" : "새 슬라이드 레이아웃"}</h4>
      {[
        ["title", "제목 슬라이드"],
        ["content", "제목 및 내용"],
        ["two-column", "두 개의 내용"],
        ["blank", "빈 슬라이드"],
      ].map(([id, label]) => (
        <button key={id} onClick={() => menu === "relayout" ? applySlideLayout(id) : addSlide(id)}>
          <span className={"layout-sample layout-" + id} aria-hidden="true"><i/><i/><i/></span>
          {label}
        </button>
      ))}
    </div>
  );

  const objectMenuActions: ObjectMenuAction[] = [];
  if (selectedElement) {
    const locked = slide.elements.some(
      (el) => selected.includes(el.id) && el.locked,
    );
    objectMenuActions.push(
      {
        label: "그룹화",
        icon: <Layers size={16} />,
        disabled: locked || selected.length < 2,
        run: () =>
          changeSlide((s) => ({
            ...s,
            elements: groupElements(s.elements, selected),
          })),
      },
      {
        label: "그룹 해제",
        icon: <Layers size={16} />,
        disabled:
          locked ||
          !slide.elements.some(
            (e) => selected.includes(e.id) && e.groups?.length,
          ),
        run: () =>
          changeSlide((s) => ({
            ...s,
            elements: ungroupElements(s.elements, selected),
          })),
      },
      {
        label: "잘라내기",
        icon: <Scissors size={16} />,
        disabled: locked,
        run: () => {
          copySelection();
          removeSelected();
        },
      },
      { label: "복사", icon: <Copy size={16} />, run: copySelection },
      {
        label: "붙여넣기",
        icon: <ClipboardPaste size={16} />,
        run: () => void pasteFromClipboard(),
      },
      { label: "복제", icon: <Copy size={16} />, run: duplicateSelected },
      {
        label: "삭제",
        icon: <Trash2 size={16} />,
        disabled: locked,
        run: removeSelected,
      },
    );
    objectMenuActions.push(
      { label: "서식 복사", icon: <Paintbrush size={16} />, separator: true, run: () => copyFormat() },
      { label: "서식 붙여넣기", icon: <Paintbrush size={16} />, disabled: !formatSample || locked, run: () => pasteFormat() },
    );
    if (["text", "shape"].includes(selectedElement.type))
      objectMenuActions.push({
        label: "글자 색",
        icon: <Type size={16} />,
        separator: true,
        disabled: locked,
        run: () => openTextColor(),
      });
    if (
      selected.length === 1 &&
      ["text", "shape"].includes(selectedElement.type)
    )
      objectMenuActions.push({
        label: "텍스트 편집",
        icon: <Type size={16} />,
        separator: true,
        disabled: locked,
        run: () => {
          begin();
          setEditing(selectedElement.id);
        },
      });
    if (selected.length === 1 && selectedElement.type === "table")
      objectMenuActions.push({
        label: "표 편집",
        icon: <Table2 size={16} />,
        separator: true,
        disabled: locked,
        run: () => openTable(selectedElement.id),
      });
    if (selected.length === 1 && selectedEditableChart)
      objectMenuActions.push({
        label: "차트 데이터 편집", icon: <BarChart3 size={16} />, separator: true,
        disabled: locked, run: () => openChart(selectedElement.id),
      });
    if (selected.length === 1 && selectedElement.type === "image")
      objectMenuActions.push(
        { label: "자르기", icon: <Crop size={16} />, separator: true, disabled: locked || !selectedElement.width || !selectedElement.height, run: openImageCrop },
        { label: "그림 교체", icon: <ImageIcon size={16} />, disabled: locked, run: chooseReplacementImage },
        { label: "그림 맞춤", icon: <Maximize size={16} />, disabled: locked, run: () => void fitImage("fit") },
        { label: "그림 채우기", icon: <Crop size={16} />, disabled: locked, run: () => void fitImage("fill") },
      );
    objectMenuActions.push(
      {
        label: "맨 앞으로 가져오기",
        icon: <ArrowUpToLine size={16} />,
        separator: true,
        disabled: locked,
        run: () => layerSelected("front"),
      },
      {
        label: "앞으로 한 단계",
        icon: <ArrowUp size={16} />,
        disabled: locked,
        run: () => layerSelected("up"),
      },
      {
        label: "뒤로 한 단계",
        icon: <ArrowDown size={16} />,
        disabled: locked,
        run: () => layerSelected("down"),
      },
      {
        label: "맨 뒤로 보내기",
        icon: <ArrowDownToLine size={16} />,
        disabled: locked,
        run: () => layerSelected("back"),
      },
      {
        label: locked ? "잠금 해제" : "잠금",
        icon: locked ? <UnlockKeyhole size={16} /> : <LockKeyhole size={16} />,
        separator: true,
        run: () =>
          changeSlide((s) => ({
            ...s,
            elements: s.elements.map((el) =>
              selected.includes(el.id) ? { ...el, locked: !locked } : el,
            ),
          })),
      },
      {
        label: "개체 서식",
        icon: <Settings2 size={16} />,
        run: () => openInspector(),
      },
    );
  }

  const enterAndroidEdit = async () => {
    if (busy) return false;
    try {
      setBusy("편집 화면을 준비하고 있습니다");
      await preserveAndroidRecovery();
      mutationAllowed.current = true;
      setAndroidMode("edit"); setAndroidHome(false);
      setSelected([]); setEditing(null); setNotesVisible(androidTablet && !shortWindow); setZoom(null);
      return true;
    } catch (error) {
      notify(error instanceof Error ? error.message : "이전 편집 자료를 보관하지 못했습니다.");
      return false;
    }
    finally { setBusy(""); }
  };
  const leaveAndroidEdit = async () => {
    if (busy) return;
    commitPendingInputs();
    const writer = recoveryWriter.current;
    if (writer) {
      const snapshot = documentRef.current;
      const saved = await writer.flush();
      if (writer !== recoveryWriter.current || !sameDocument(snapshot, documentRef.current)) return;
      if (!saved && hasFileChanges) {
        notify("복구본을 저장하지 못했습니다. PPTX로 저장한 뒤 보기로 돌아가세요.");
        return;
      }
    }
    setEditing(null); setSelected([]); setTableSelection(null);
    setObjectMenu(null); setTextMenu(null); setColorPalette(null); setSlideMenu(null);
    setInspectorVisible(false); setNotesVisible(false); setSorter(false); setFindOpen(false);
    setAndroidMode("view");
  };
  useEffect(() => {
    if (!androidRuntime || !window.slideStudioAndroid?.onOpenFile) return;
    return window.slideStudioAndroid.onOpenFile(file => setAndroidIncomingFile(current => {
      if (current) { notify("열기 대기 중인 파일이 있습니다. 잠시 뒤 다시 열어 주세요."); return current; }
      return new window.File([new Uint8Array(file.data)], file.name, {type:file.type});
    }));
  }, []);
  useEffect(() => {
    if (!ready || busy || modal || presenting || pendingInk || !androidIncomingFile ||
        openingFile.current || savingPptx.current || printing.current) return;
    const input = document.querySelector<HTMLInputElement>('input[type="file"][accept*="pptx"]');
    if (!input) return;
    const transfer = new DataTransfer(); transfer.items.add(androidIncomingFile);
    input.files=transfer.files; input.dispatchEvent(new Event("change",{bubbles:true})); setAndroidIncomingFile(null);
  }, [ready, busy, modal, presenting, pendingInk, androidIncomingFile]);
  const downloadAndroidOriginal = () => {
    const file = androidOriginal.current;
    if (!file) return;
    const url = URL.createObjectURL(file), link = document.createElement("a");
    link.href = url; link.download = file.name; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  const shareAndroidOriginal = async () => {
    const file = androidOriginal.current;
    if (!file) return;
    try {
      if (!navigator.share || !navigator.canShare?.({ files: [file] })) {
        notify("이 환경에서는 파일 공유를 사용할 수 없습니다. 원본 파일 다운로드를 이용하세요."); return;
      }
      await navigator.share({ files: [file], title: file.name });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        notify("원본 파일을 공유하지 못했습니다. 원본 파일 다운로드를 이용하세요.");
    }
  };
  useAndroidBack(source => {
    if (busy) return true;
    if (modal === "table" || modal === "chart") { window.dispatchEvent(new Event("studio-request-close")); return true; }
    if (modal) { setModal(null); return true; }
    if (pendingInk) return true;
    if (presenting) {
      if (presentationInk.current?.handleKey(new KeyboardEvent("keydown", { key: "Escape" }))) return true;
      stopPresent(); return true;
    }
    if (colorPalette) { closeTextColor(true); return true; }
    if (textMenu) { closeTextMenu(); return true; }
    if (objectMenu || slideMenu) { setObjectMenu(null); setSlideMenu(null); return true; }
    if (!androidReadOnly) {
      if (androidEditor.current?.back()) return true;
      if (menu) { setMenu(null); return true; }
      if (findOpen) { closeFind(); return true; }
      if (inspectorVisible) { setInspectorVisible(false); return true; }
      if (editing) { commitPendingInputs(); setEditing(null); return true; }
      if (source === "escape") { setSelected([]); setTableSelection(null); return true; }
      leaveAndroidEdit(); return true;
    }
    return androidReader.current?.back(source === "escape") ?? false;
  });

  if (!ready)
    return (
      <div className="loading-screen">
        <Presentation size={38} />
        <h2>Slide Studio</h2>
        <p>작업 공간을 열고 있습니다</p>
        <LoaderCircle className="spin" size={20} />
      </div>
    );
  const commandSearch = (
    <CommandSearch
            enabled={!presenting && !modal && !busy && menu !== "file"}
            commands={[
              {
                id: "new-slide",
                label: "새 슬라이드",
                hint: shortcut("M"),
                run: () => addSlide(),
              },
              {
                id: "open",
                label: "파일 열기",
                hint: shortcut("O"),
                run: () => void openProject(),
              },
              {
                id: "save",
                label: "PPTX 저장",
                hint: shortcut("S"),
                run: () => void savePptx(),
              },
              { id:"save-as", label:"다른 이름으로 저장", hint: isMac ? "⇧⌘S" : "Ctrl+Shift+S", run:()=>void savePptx(true) },
              {
                id: "text",
                label: "텍스트 상자 삽입",
                run: () => addElement("text"),
              },
              {
                id: "shape",
                label: "사각형 도형 삽입",
                run: () => addElement("shape", "rect"),
              },
              {
                id: "picture",
                label: "그림 삽입",
                run: () => imageInput.current?.click(),
              },
              { id: "video", label: "동영상 삽입", run: () => videoInput.current?.click() },
              { id: "audio", label: "오디오 삽입", keywords:"음악 소리 배경음 MP3 WAV M4A", run: () => audioInput.current?.click() },
              {
                id: "table",
                label: "표 삽입",
                keywords: "행 열 셀",
                run: () => openTable(),
              },
              {
                id: "chart",
                label: "차트 삽입",
                keywords: "그래프 막대 원 꺾은선",
                run: () => openChart(),
              },
              {
                id: "diagram",
                label: "다이어그램 삽입",
                keywords: "조직도 순서도 SmartArt",
                run: () => setModal("diagram"),
              },
              {
                id: "icons",
                label: "아이콘 삽입",
                run: () => setModal("icons"),
              },
              {
                id: "album",
                label: "사진 앨범 만들기",
                run: () => setModal("album"),
              },
              {
                id: "screenshot",
                label: "스크린샷 삽입",
                keywords: "화면 캡처",
                run: () => setModal("screenshot"),
              },
              {
                id: "link",
                label: "링크 삽입",
                keywords: "하이퍼링크",
                run: () => setModal("link"),
              },
              {
                id: "footer",
                label: "날짜 · 번호 · 바닥글",
                run: () => openFooter("footer"),
              },
              {
                id: "wordart",
                label: "WordArt 삽입",
                keywords: "장식 글자",
                run: () => setModal("wordart"),
              },
              {
                id: "equation",
                label: "수식 삽입",
                keywords: "분수",
                run: () => setModal("equation"),
              },
              {
                id: "symbol",
                label: "기호 삽입",
                run: () => setModal("symbol"),
              },
              {
                id: "format",
                label: "서식 패널 열기",
                keywords: "배경 위치 크기 회전",
                run: () => openInspector(),
              },
              { id: "layers", label: "선택 창 열기", keywords: "레이어 이름 숨김 순서 개체", hint: "Alt+F10", run: () => openInspector("layers") },
              ...(selectedElement ? [{ id: "copy-format", label: "서식 복사", keywords: "글꼴 색 선 채우기", run: () => copyFormat() }] : []),
              ...(selectedElement && formatSample ? [{ id: "paste-format", label: "서식 붙여넣기", keywords: "글꼴 색 선 채우기", run: () => pasteFormat() }] : []),
              { id: "find", label: "찾기", keywords: "검색 문서 내용", hint: shortcut("F"), run: () => openFind() },
              { id: "replace", label: "바꾸기", keywords: "찾기 텍스트 일괄 변경", run: () => openFind(true) },
              {
                id: "show",
                label: "처음부터 슬라이드 쇼",
                hint: "F5",
                run: () => startPresent(true),
              },
              {
                id: "sorter",
                label: "여러 슬라이드 보기",
                run: () => setSorter(true),
              },
              {
                id: "fit",
                label: "화면에 맞춤",
                keywords: "확대 축소",
                run: () => setZoom(null),
              },
              { id: "pdf", label: "PDF 내보내기", run: () => void exportPdf() },
              ...deck.slides.map((item, index) => ({
                id: item.id,
                label: `${index + 1}. ${slideTitle(item)}`,
                hint: "슬라이드로 이동",
                keywords: slideSearchText(item),
                run: () => {
                  selectSlide(item.id);
                  setSorter(false);
                },
              })),
            ]}
          />
  );
  return (
    <>
      {androidReadOnly ? <AndroidReader ref={androidReader} deck={deck} index={activeIndex}
        home={androidHome} hasDocument={androidHasDocument} version={appVersion}
        dirty={hasFileChanges} warnings={warnings} canShare={androidHasOriginal} disabled={!!busy || !!modal || presenting || !!pendingInk}
        hasRecovery={!!androidRecovery} hasBackups={hasRecoveryBackups || autosaveBlocked}
        onRecover={() => {
          if (!androidRecovery || !canReplaceDocument()) return;
          replaceDeck(androidRecovery); setFileSnapshot(null); setAndroidRecovery(null);
          mutationAllowed.current = true; setAndroidMode("edit"); setNotesVisible(androidTablet && !shortWindow);
        }} onBackups={() => setModal("recovery")}
        onHome={setAndroidHome} onOpen={() => void openProject()} onNew={() => void createDocument()}
        onSelect={index => { const target = deck.slides[index]; if (target) selectSlide(target.id); }}
        onEdit={() => void enterAndroidEdit()} onPresent={() => startPresent()}
        onShare={() => void shareAndroidOriginal()} onDownload={downloadAndroidOriginal} onSave={() => void savePptx()}
        onPrint={() => void printDeck()}
      /> :
      <div
        className={`app-shell office-shell ${androidRuntime ? `android-editor ${androidTablet ? "android-editor-tablet" : "android-editor-phone"}` : ""} ${window.desktop?.platform === "win32" ? "desktop-windows" : ""} ${painterMode ? "format-painting" : ""}`}
        data-short={shortWindow || undefined}
        inert={presenting}
        onPointerDownCapture={event => {
          if (!painterMode || !formatSample || event.button !== 0 || modal || busy) return;
          const target = event.target instanceof Element ? event.target : null;
          const item = target?.closest<HTMLElement>(".editable-slide [data-element-id]");
          if (!item || target?.closest(".editing-text")) return;
          const id = item.dataset.elementId!;
          event.preventDefault(); event.stopPropagation();
          pasteFormat(selected.includes(id) ? selected : expandGroups(slide.elements, [id]), true);
        }}
        onPointerUpCapture={event => {
          if (!painterMode || !(event.target instanceof Element) || !event.target.closest(".editing-text")) return;
          requestAnimationFrame(() => {
            const host = document.querySelector<HTMLElement>(".editing-text");
            const selection = host && captureTextSelection(host);
            if (selection && !selection.range.collapsed) pasteFormat();
          });
        }}
      >
        {androidPhoneEditor && <AndroidEditorBar collapsed={ribbonCollapsed} onCollapse={setRibbonCollapsed} ref={androidEditor} name={deck.name} dirty={hasFileChanges}
          disabled={!!busy || !!modal || presenting || !!pendingInk} canUndo={!!history.past.length || inlineUndoAvailable || pendingPreview}
          canRedo={!!history.future.length || inlineRedoAvailable} fontTools={fontTools}
          canEditText={!!selectedElement && ["text", "shape"].includes(selectedElement.type) && !selectedElement.locked}
          onEditText={() => { if (selectedElement) { begin(); setEditing(selectedElement.id); } }}
          onPresent={startPresent} onPrint={() => void printDeck()}
          designTools={<>
            {THEMES.map(theme => <button key={theme.id} aria-pressed={deck.theme === theme.id} onClick={() => applyTheme(theme.id)}>
              <span className="android-theme-swatch" style={{ background: theme.background, color: theme.text }}>Aa</span>{theme.name}
            </button>)}
            <button onClick={() => resizeDeck(1280, deck.height === 720 ? 960 : 720)}>비율 {Math.abs(deck.width / deck.height - 16 / 9) < 0.02 ? "16:9" : "4:3"}</button>
          </>}
          transitionTools={<>
            {([ ["none", "없음"], ["fade", "페이드"] ] as const).map(([value, label]) =>
              <button key={value} aria-pressed={slide.transition === value} onClick={() => changeSlide(s => replaceSlideTransition(s, value))}>{label}</button>)}
            <button onClick={() => commit(d => ({ ...d, slides: d.slides.map(s => replaceSlideTransition(s, slide.transition)) }))}>모두 적용</button>
          </>}
          viewTools={<>
            <button aria-pressed={!sorter} onClick={() => setSorter(false)}>기본 보기</button>
            <button aria-pressed={sorter} onClick={() => setSorter(true)}>여러 슬라이드</button>
            <button aria-pressed={rulerVisible} onClick={() => setRulerVisible(value => !value)}>눈금자</button>
            <button aria-pressed={guides} onClick={() => setGuides(value => !value)}>가운데 안내선</button>
          </>}
          insertTools={<>
            {([ ["rect", "사각형"], ["ellipse", "타원"], ["triangle", "삼각형"], ["right-arrow", "블록 화살표"] ] as const).map(([kind, label]) =>
              <button key={kind} onClick={() => addElement("shape", kind as ShapeKind)}>{label}</button>)}
            <button onClick={() => openTable()}>표</button>
          </>}
          slideTools={<div className="android-insert-actions">
            <button onClick={() => setSorter(value => !value)}>전체 슬라이드 보기</button>
            <button disabled={!activeIndex} onClick={() => selectSlide(deck.slides[activeIndex - 1].id)}>이전 장 선택</button>
            <button disabled={activeIndex >= deck.slides.length - 1} onClick={() => selectSlide(deck.slides[activeIndex + 1].id)}>다음 장 선택</button>
            <button onClick={() => copySelection(undefined, true)}>슬라이드 복사</button>
            <button disabled={!clipboard.current.slides?.length && !clipboard.current.slide} onClick={pasteSelection}>슬라이드 붙여넣기</button>
            <button title="슬라이드 복제" onClick={duplicateCurrentSlide}>슬라이드 복제</button>
            <button disabled={deck.slides.length <= 1} onClick={() => removeSlide()}>슬라이드 삭제</button>
            <button disabled={!activeIndex} onClick={() => commit(d => ({ ...d, slides: stepSlides(d.slides, selectedSlideIds, -1) }))}>슬라이드 앞으로 이동</button>
            <button disabled={activeIndex >= deck.slides.length - 1} onClick={() => commit(d => ({ ...d, slides: stepSlides(d.slides, selectedSlideIds, 1) }))}>슬라이드 뒤로 이동</button>
            <button onClick={() => selectSlideInsertion(deck.slides[activeIndex].id)}>현재 장 앞에 삽입</button>
            <button onClick={() => selectSlideInsertion(deck.slides[activeIndex + 1]?.id ?? null)}>현재 장 뒤에 삽입</button>
            <span role="status">삽입 위치: {slideInsertIndex + 1}번째</span>
          </div>}
          shapeTools={<div className="shape-format-controls">
            <ColorField label="도형 채우기" value={shapeStyleTarget?.fill ?? DEFAULT_SHAPE_FILL} onChange={setShapeFill} />
            <button disabled={shapeStylesDisabled} onClick={() => setShapeFill("transparent")}>채우기 없음</button>
            <ColorField label="도형 선 색" value={shapeStyleTarget?.stroke ?? "#000000"} onChange={setShapeStroke} />
            <NumberField label="도형 선 두께" value={shapeStyleTarget?.strokeWidth ?? 3} min={0} max={100} onChange={setShapeStrokeWidth} disabled={shapeStylesDisabled} />
          </div>}
          selectionTools={<div className="android-insert-actions">
            {slide.elements.map(item => <button key={item.id} aria-pressed={selected.includes(item.id)} onClick={() => { finish(); setEditing(null); setSelected([item.id]); }}>{item.text?.slice(0, 45) || item.alt || item.type}{item.locked ? " (잠금)" : ""}</button>)}
            <button disabled={!selected.length} onClick={() => copySelection()}>개체 복사</button>
            <button disabled={!selected.length} onClick={duplicateSelected}>개체 복제</button>
            <button disabled={!selected.length} onClick={removeSelected}>개체 삭제</button>
          </div>}
          onDone={leaveAndroidEdit} onSave={() => void savePptx()} onOpen={() => void openProject()}
          onUndo={() => runToolbarHistory("undo")} onRedo={() => runToolbarHistory("redo")}
          onText={() => addElement("text")} onImage={() => imageInput.current?.click()} onSlide={() => addSlide()}
          onNotes={() => setNotesVisible(value => !value)} onFormat={() => setInspectorVisible(value => !value)}
        />}
        <header className="topbar">
          {!windowsEditor && (
          <button
            className="app-brand"
            onClick={() => void showLibrary()}
            title="내 프레젠테이션"
          >
            <span className="brand-mark">
              <Presentation size={21} />
            </span>
            <span className="brand-name">
              Slide<span className="brand-light"> Studio</span>
            </span>
            <small className="app-version" aria-label={`앱 버전 ${appVersion}`}>v{appVersion}</small>
          </button>
          )}
          <div className="top-separator" />
          <div className="document-title">
            <input
              aria-label="프레젠테이션 이름"
              title={fileContext?.path ?? "아직 파일로 저장하지 않은 프레젠테이션"}
              value={deck.name}
              maxLength={100}
              onChange={(e) => commit((d) => ({ ...d, name: e.target.value }))}
              onBlur={() => {
                if (!deck.name.trim())
                  commit((d) => ({ ...d, name: "제목 없는 프레젠테이션" }));
              }}
            />
            {windowsEditor && <>
              <span className="title-separator">–</span>
              <button className="title-brand" title="내 프레젠테이션" onClick={showLibrary}>Slide Studio</button>
            </>}
            <span
              className={`save-indicator ${saveStatus}${hasFileChanges ? " file-dirty" : ""}`}
              aria-label={saveStatus === "saved" && hasFileChanges ? "PPTX 미저장, 복구본 저장됨" : undefined}
              title={
                saveStatus === "saved"
                  ? hasFileChanges
                    ? "현재 창의 복구용 임시 저장입니다. 내용을 보관하려면 PPTX로 저장해 주세요."
                    : "현재 창의 내용이 저장되었습니다"
                  : saveStatus === "saving"
                    ? "변경 사항을 저장하고 있습니다"
                    : "자동 저장 실패. 파일로 저장해 주세요."
              }
            >
              {saveStatus === "saved" ? (
                hasFileChanges ? <AlertCircle size={13} /> : <CheckCircle2 size={13} />
              ) : saveStatus === "saving" ? (
                <LoaderCircle size={13} className="spin" />
              ) : (
                <AlertCircle size={13} />
              )}
              <span>
                {saveStatus === "saved"
                  ? "저장됨"
                  : saveStatus === "saving"
                    ? "저장 중"
                    : "저장 실패"}
              </span>
            </span>
            {hasFileChanges && <strong className="file-save-state">PPTX 미저장</strong>}
          </div>
          <div className="header-actions" role="toolbar" aria-label="빠른 실행 도구 모음">
            <button
              className="icon-button quick-save"
              aria-label="빠른 저장"
              title={`PPTX 저장 ${shortcut("S")}`}
              onClick={() => void savePptx()}
            >
              <Save size={16} />
            </button>
            <button
              className="icon-button"
              aria-label="실행 취소"
              title={`실행 취소 ${shortcut("Z")}`}
              disabled={!history.past.length && !inlineUndoAvailable && !pendingPreview}
              data-text-selection-control
              onPointerDown={(event) => { if (editing) event.preventDefault(); }}
              onClick={() => runToolbarHistory("undo")}
            >
              <Undo2 size={17} />
            </button>
            <button
              className="icon-button"
              aria-label="다시 실행"
              title={`다시 실행 ${isMac ? "⇧⌘Z" : "Ctrl+Y"}`}
              disabled={!inlineRedoAvailable && (!history.future.length || inlineUndoAvailable || pendingPreview)}
              data-text-selection-control
              onPointerDown={(event) => { if (editing) event.preventDefault(); }}
              onClick={() => runToolbarHistory("redo")}
            >
              <Redo2 size={17} />
            </button>
            <button className="icon-button" aria-label="처음부터 슬라이드 쇼" title="처음부터 슬라이드 쇼 (F5)" onClick={() => startPresent(true)}>
              <MonitorPlay size={17} />
            </button>
          </div>
          {!windowsEditor && commandSearch}
          <div className="document-actions">
            {windowsEditor ? <small className="app-version" aria-label={`앱 버전 ${appVersion}`}>v{appVersion}</small> : <>
            <button
              className="button secondary export-button"
              onClick={() => void savePptx()}
            >
              <Save size={15} />
              PPTX 저장
            </button>
            <button className="button primary" onClick={() => startPresent()}>
              <Play size={15} fill="currentColor" />
              발표하기
            </button>
            </>}
            <button
              className="icon-button theme-toggle"
              aria-label={
                chromeTheme === "dark"
                  ? "밝은 테마로 전환"
                  : "어두운 테마로 전환"
              }
              onClick={() =>
                setChromeTheme(chromeTheme === "dark" ? "light" : "dark")
              }
            >
              {chromeTheme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </header>
        <nav className="tabs" aria-label="리본 메뉴">
          <div className="menu-anchor">
            <button
              className={menu === "file" ? "selected-tab file-tab" : "file-tab"}
              onPointerDown={(e) => e.stopPropagation()}
              aria-expanded={menu === "file"} aria-keyshortcuts="Alt+F"
              onClick={() => setMenu(menu === "file" ? null : "file")}
            >
              파일
            </button>
            {menu === "file" && (
              <dialog className="file-popover backstage" aria-label="파일"
                ref={node => { if (node && !node.open) node.showModal(); }}
                onCancel={() => setMenu(null)}
                onKeyDown={event => {
                  if (event.key !== "Escape" && event.key !== "F12" && !event.ctrlKey && !event.metaKey && !event.altKey)
                    event.stopPropagation();
                }}
                onPointerDown={event => event.stopPropagation()}>
                <div className="file-rail">
                  <button className="file-back" aria-label="편집 화면으로 돌아가기" title="뒤로 (Esc)" onClick={() => setMenu(null)}>
                    <ArrowLeft size={24} />
                  </button>
                <button
                  onClick={() => {
                    setModal("new");
                    setMenu(null);
                  }}
                >
                  <File size={16} />새 프레젠테이션
                </button>
                <button onClick={() => void showLibrary()}>
                  <FolderOpen size={16} />내 프레젠테이션
                </button>
                <button onClick={() => void openProject()}>
                  <FolderOpen size={16} />
                  파일 열기<span>{shortcut("O")}</span>
                </button>
                <hr />
                <button
                  onClick={() => {
                    finish();
                    setEditing(null);
                    setModal("fonts");
                    setMenu(null);
                  }}
                >
                  <Type size={16} />
                  원본 글꼴 추가
                </button>
                <hr />
                <button onClick={() => void savePptx()}>
                  <Save size={16} />
                  PPTX 저장<span>{shortcut("S")}</span>
                </button>
                <button onClick={()=>void savePptx(true)}><Save size={16}/>다른 이름으로 저장<span>{isMac?"⇧⌘S":"F12"}</span></button>

                {visibleCount < deck.slides.length && (
                  <label className="hidden-output">
                    <input type="checkbox" checked={includeHidden}
                      onChange={event => setIncludeHidden(event.target.checked)} />
                    PDF·인쇄에 숨긴 슬라이드 포함 ({outputCount}/{deck.slides.length}장)
                  </label>
                )}
                <button onClick={() => void exportPdf()}>
                  <FileDown size={16} />
                  PDF 내보내기
                </button>
                <button onClick={() => void printDeck()}>
                  <Printer size={16} />
                  인쇄<span>{shortcut("P")}</span>
                </button>
                <hr />
                {(hasRecoveryBackups || autosaveBlocked) && <button onClick={() => { setModal("recovery"); setMenu(null); }}><FileDown size={16}/>보관된 복구 데이터</button>}
                <button
                  onClick={() => {
                    setModal("shortcuts");
                    setMenu(null);
                  }}
                >
                  <Keyboard size={16} />
                  키보드 단축키
                </button>
                {window.desktop?.getUpdateState && <>
                  <hr/>
                  <button onClick={() => openUpdates(true)}><LoaderCircle size={16}/>업데이트 확인…</button>
                  <button onClick={() => openUpdates()}><FileDown size={16}/>수동 업데이트…</button>
                </>}
                  <div className="file-current">Slide Studio v{appVersion}</div>
                </div>
                <section className="file-details">
                  <h1>프레젠테이션 정보</h1>
                  <div className="file-overview">
                    <div className="file-preview">
                      <SlidePreview slide={slide} width={deck.width} height={deck.height}
                        size={Math.min(260, 170 * deck.width / deck.height)} active />
                    </div>
                    <div>
                      <h2 title={fileContext?.path || pptxName(deck.name)}>{fileContext?.path.split(/[\\/]/).at(-1) || pptxName(deck.name)}</h2>
                      <p>PowerPoint 프레젠테이션 (*.pptx)</p>
                      <p>{deck.slides.length}개 슬라이드 · {Math.abs(deck.width / deck.height - 16 / 9) < 0.02 ? "와이드스크린 (16:9)" : Math.abs(deck.width / deck.height - 4 / 3) < 0.02 ? "표준 (4:3)" : "사용자 지정"}</p>
                      <div className="file-current" title={fileContext?.path}>{fileContext?.path || "저장 위치를 선택하지 않았습니다."}</div>
                      <button className="browse-save" onClick={() => void savePptx(true)}><FilePenLine size={17} />저장 위치 선택</button>
                    </div>
                  </div>
                  <LibraryContents compact notify={notify} onNew={() => { setMenu(null); setModal("new"); }} onOpen={openRecent} />
                </section>
              </dialog>
            )}
          </div>
          {ribbonTabs.map(([id, label, access]) => (
            <button
              key={id}
              aria-pressed={tab === id}
              aria-keyshortcuts={`Alt+${access}`}
              title={`${label} (Alt+${access})`}
              data-text-selection-control
              onMouseDown={(event) => {
                if (editing) event.preventDefault();
              }}
              className={tab === id ? "selected-tab" : ""}
              onClick={(event) => {
                setTab(id);
                if (event.detail < 2) setRibbonCollapsed(false);
                setMenu(null);
              }}
              onDoubleClick={() => setRibbonCollapsed(true)}
            >
              {label}
            </button>
          ))}
          {contextLabel && !sorter && <button
            className={tab === "format" ? "context-tab selected-tab" : "context-tab"}
            aria-pressed={tab === "format"} data-text-selection-control
            onMouseDown={event => { if (editing) event.preventDefault(); }}
            onClick={() => { setTab("format"); setRibbonCollapsed(false); setMenu(null); }}
            onDoubleClick={() => setRibbonCollapsed(true)}
          >{contextLabel}</button>}
          {windowsEditor && commandSearch}
          <span className="tab-spacer" />
          {(androidTablet || (windowsEditor && windowSize.w < 970)) && !ribbonCollapsed &&
            <RibbonPager key={tab} ribbon={ribbonRef} />}
          <button
            className="format-pane-toggle"
            aria-pressed={inspectorVisible}
            onClick={() => setInspectorVisible(!inspectorVisible)}
          >
            <PanelRight size={14} />
            서식
          </button>
          <button
            aria-label={ribbonCollapsed ? "리본 메뉴 펼치기" : "리본 메뉴 축소"}
            title="리본 메뉴 표시 (Ctrl+F1)"
            onClick={() => {
              setRibbonCollapsed(!ribbonCollapsed);
              setMenu(null);
            }}
          >
            {ribbonCollapsed ? (
              <ChevronDown size={14} />
            ) : (
              <ChevronUp size={14} />
            )}
          </button>
        </nav>
        <div
          className={`ribbon ${classicHome ? "classic-home" : ""} ${tab === "insert" ? "insert-ribbon" : ""} ${tab === "home" ? "home-ribbon" : ""}`}
          ref={ribbonRef}
          hidden={ribbonCollapsed}
        >
          {tab === "home" && (
            <>
              <div className="ribbon-group clipboard-group">
                <div className="tools-row">
                  <Tool
                    icon={classicHome ? <RibbonIcon name="paste"/> : <ClipboardPaste size={25} />}
                    title={`붙여넣기 (${shortcut("V")})`}
                    onClick={() => void pasteFromClipboard()}
                  >
                    붙여넣기
                  </Tool>
                  <div className="tools-stack">
                    <button
                      title={`잘라내기 (${shortcut("X")})`} onClick={() => cutSelection()}
                      disabled={!selected.length && selectedSlideIds.length === deck.slides.length}
                    >
                      <Scissors size={16} />
                      잘라내기
                    </button>
                    <button title={`복사 (${shortcut("C")})`} onClick={() => copySelection()}>
                      {classicHome ? <RibbonIcon name="copy"/> : <Copy size={14} />}
                      복사
                    </button>
                    <button aria-label="서식 복사" aria-pressed={!!painterMode} disabled={!selectedElement}
                      title={`서식 복사 ${isMac ? "⇧⌘C" : "Ctrl+Shift+C"} · 두 번 클릭하면 계속 적용`}
                      data-text-selection-control onMouseDown={event => event.preventDefault()}
                      onClick={event => { if (event.detail < 2) { if (painterMode) setPainterMode(null); else copyFormat(); } }}
                      onDoubleClick={() => setPainterMode(formatSample ? "repeat" : null)}>{classicHome ? <RibbonIcon name="paint"/> : <Paintbrush size={14} />}서식 복사</button>
                  </div>
                </div>
                <span className="group-label">클립보드</span>
              </div>
              <div className="ribbon-group slide-group">
                <div className="tools-row">
                  <div className="menu-anchor">
                    <Tool icon={classicHome ? <RibbonIcon name="newSlide"/> : <Plus size={24} />}
                      title={`새 슬라이드 (${shortcut("M")})`} onClick={() => addSlide()}>
                      새 슬라이드
                    </Tool>
                    <button
                      className="split-arrow"
                      aria-label="슬라이드 레이아웃 선택"
                      aria-expanded={menu === "layout"}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() =>
                        setMenu(menu === "layout" ? null : "layout")
                      }
                    >
                      <ChevronDown size={13} />
                    </button>
                    {menu === "layout" && layoutMenu}
                  </div>
                  <div className="tools-stack">
                    <button aria-expanded={menu === "relayout"} onPointerDown={event => event.stopPropagation()}
                      title="레이아웃" onClick={() => setMenu(menu === "relayout" ? null : "relayout")}>
                      {classicHome ? <RibbonIcon name="layout"/> : <LayoutTemplate size={15}/>}레이아웃<ChevronDown size={11}/>
                    </button>
                    {menu === "relayout" && layoutMenu}
                    {classicHome ? <>
                      <button title="제목 및 내용 자리 표시자의 위치와 크기 복원"
                        disabled={!slide.elements.some(e => e.prompt && !e.locked)}
                        onClick={() => changeSlide(s => resetPlaceholderPositions(s, deck.width, deck.height))}>
                        <RibbonIcon name="reset"/>다시 설정
                      </button>
                      <RibbonMenu label="슬라이드 관리" caption="슬라이드" icon={<RibbonIcon name="copy"/>}>
                        <button onClick={duplicateCurrentSlide}><Copy size={15}/>슬라이드 복제</button>
                        <button onClick={() => removeSlide()} disabled={selectedSlideIds.length === deck.slides.length}>
                          <Trash2 size={15}/>슬라이드 삭제
                        </button>
                        <button onClick={() => changeSlide(s => ({...s, hidden: !s.hidden}))}>
                          <EyeOff size={15}/>{slide.hidden ? "숨김 해제" : "슬라이드 숨기기"}
                        </button>
                      </RibbonMenu>
                    </> : <>
                    <button onClick={duplicateCurrentSlide}>
                      <Copy size={14} />
                      복제
                    </button>
                    <button
                      title="슬라이드 삭제" onClick={() => removeSlide()}
                      disabled={deck.slides.length === 1}
                    >
                      <Trash2 size={14} />
                      삭제
                    </button>
                    </>}
                  </div>
                </div>
                <span className="group-label">슬라이드</span>
              </div>
              <div className="ribbon-group font-group">
                {fontTools}
                <span className="group-label">글꼴</span>
              </div>

              <div className="ribbon-group paragraph-group">
                {classicHome ? <ParagraphTools alignment={alignmentTools} lists={listTools}
                  run={runHomeText} disabled={homeTextDisabled}
                  box={selected.length === 1 && selectedElement?.type === "text" && !selectedElement.locked ? selectedElement : undefined}
                  setBox={patch => { finish(); setEditing(null); updateSelected(patch); }}/>
                  : <>{alignmentTools}{listTools}</>}
                <span className="group-label">단락</span>
              </div>
              {classicHome ?
                <DrawingTools shape={shapeStyleTarget} selected={!!selected.length}
                  pictures={selectedElement?.type === "image" ? imageTools : undefined}
                  insert={kind => kind ? addElement("shape", kind) : addElement("text")}
                  extra={addPreset} image={() => imageInput.current?.click()} shapeMenu={shapeMenu}
                  expand={() => setMenu(menu === "shape" ? null : "shape")} expanded={menu === "shape"}
                  layer={layerSelected} align={() => setMenu("align")} alignMenu={alignmentMenu}
                  setFill={setShapeFill} setStroke={setShapeStroke} setWeight={setShapeStrokeWidth}
                  style={patch => updateSelectedShapes(el => ({...el, ...patch}))}
                  inspector={() => openInspector()}/>
                : <>
              <div className="ribbon-group">
                <div className="tools-row">
                  <Tool
                    icon={<Type size={24} />}
                    onClick={() => addElement("text")}
                  >
                    텍스트
                  </Tool>
                  <div className="menu-anchor">
                    <Tool
                      icon={<Shapes size={24} />}
                      expanded={menu === "shape"}
                      onClick={() => setMenu(menu === "shape" ? null : "shape")}
                    >
                      도형
                    </Tool>
                    {menu === "shape" && shapeMenu}
                  </div>
                  <Tool
                    icon={<ImageIcon size={23} />}
                    onClick={() => imageInput.current?.click()}
                  >
                    이미지
                  </Tool>
                </div>
                <span className="group-label">삽입</span>
              </div>
              {formatGroup}
              {arrangeGroup}
                </>}
              <div className="ribbon-group editing-group">
                <div className="tools-stack">
                  <button aria-label="찾기" title={`찾기 ${shortcut("F")}`} onClick={() => openFind()}><Search size={15} />찾기</button>
                  <button aria-label="바꾸기" title={`바꾸기 ${isMac ? "⇧⌘H" : "Ctrl+H"}`} onClick={() => openFind(true)}><Replace size={15} />바꾸기</button>
                  {classicHome ? <SelectTools pane={() => openInspector("layers")}
                    all={() => setSelected(expandGroups(slide.elements, slide.elements.filter(el => !isElementHidden(el)).map(el => el.id)))}/>
                    : <button aria-label="선택 창" title="선택 창 Alt+F10" onClick={() => openInspector("layers")}><Layers size={15} />선택 창</button>}
                </div>
                <span className="group-label">편집</span>
              </div>
            </>
          )}
          {tab === "insert" && (
            <>
              <div className="ribbon-group">
                <Tool icon={<Plus size={25} />} onClick={() => addSlide()}>
                  새 슬라이드
                </Tool>
                <span className="group-label">슬라이드</span>
              </div>
              <div className="ribbon-group">
                <div className="tools-row">
                  <Tool icon={<Table2 size={26} />} onClick={() => openTable()}>
                    표
                  </Tool>
                  {selectedElement?.type === "table" && (
                    <Tool
                      icon={<Settings2 size={22} />}
                      disabled={selectedElement.locked}
                      onClick={() => openTable(selectedElement.id)}
                    >
                      표 편집
                    </Tool>
                  )}
                </div>
                <span className="group-label">표</span>
              </div>
              <div className="ribbon-group">
                <div className="tools-row">
                  <Tool
                    icon={<ImageIcon size={26} />}
                    onClick={() => imageInput.current?.click()}
                  >
                    그림 삽입
                  </Tool>
                  <Tool icon={<Play size={25} />} onClick={() => videoInput.current?.click()}>동영상</Tool>
                  <Tool icon={<Volume2 size={25} />} onClick={() => audioInput.current?.click()}>오디오</Tool>
                  <div className="tools-stack">
                    <button onClick={() => setModal("screenshot")}>
                      <Camera size={16} />
                      스크린샷
                    </button>
                    <button onClick={() => setModal("album")}>
                      <Images size={16} />
                      사진 앨범
                    </button>
                  </div>
                </div>
                <span className="group-label">이미지·미디어</span>
              </div>
              <div className="ribbon-group">
                <div className="tools-row">
                  <div className="menu-anchor">
                    <Tool
                      icon={<Shapes size={26} />}
                      expanded={menu === "shape"}
                      onClick={() => setMenu(menu === "shape" ? null : "shape")}
                    >
                      도형
                    </Tool>
                    {menu === "shape" && shapeMenu}
                  </div>
                  <Tool
                    icon={<Smile size={25} />}
                    onClick={() => setModal("icons")}
                  >
                    아이콘
                  </Tool>
                  <Tool
                    icon={<Network size={25} />}
                    onClick={() => setModal("diagram")}
                  >
                    다이어그램
                  </Tool>
                  <Tool
                    icon={<BarChart3 size={25} />}
                    onClick={() => openChart()}
                  >
                    차트
                  </Tool>
                </div>
                <span className="group-label">일러스트레이션</span>
              </div>
              <div className="ribbon-group">
                <Tool
                  icon={<LinkIcon size={25} />}
                  disabled={selectedElement?.locked}
                  onClick={() => setModal("link")}
                >
                  링크
                </Tool>
                <span className="group-label">연결</span>
              </div>
              <div className="ribbon-group">
                <div className="tools-row">
                  <Tool
                    icon={<Type size={25} />}
                    onClick={() => addElement("text")}
                  >
                    텍스트 상자
                  </Tool>
                  <Tool
                    icon={
                      <Type
                        size={26}
                        style={{ fontStyle: "italic", color: "#ca684a" }}
                      />
                    }
                    onClick={() => setModal("wordart")}
                  >
                    WordArt
                  </Tool>
                  <div className="tools-stack">
                    <button onClick={() => openFooter("date")}>
                      <CalendarDays size={15} />
                      날짜 및 시간
                    </button>
                    <button onClick={() => openFooter("number")}>
                      <Hash size={15} />
                      슬라이드 번호
                    </button>
                    <button onClick={() => openFooter("footer")}>
                      <PanelLeft size={15} />
                      바닥글
                    </button>
                  </div>
                </div>
                <span className="group-label">텍스트</span>
              </div>
              <div className="ribbon-group">
                <div className="tools-row">
                  <Tool
                    icon={<Sigma size={25} />}
                    onClick={() => setModal("equation")}
                  >
                    수식
                  </Tool>
                  <Tool
                    icon={<Omega size={25} />}
                    onClick={() => setModal("symbol")}
                  >
                    기호
                  </Tool>
                </div>
                <span className="group-label">기호</span>
              </div>
            </>
          )}
          {tab === "design" && (
            <>
              <div className="ribbon-group theme-ribbon">
                <div className="theme-options">
                  {THEMES.map((t) => (
                    <button
                      key={t.id}
                      aria-label={t.name}
                      className={`theme-choice ${deck.theme === t.id ? "chosen" : ""}`}
                      onClick={() => applyTheme(t.id)}
                    >
                      <div style={{ background: t.background, color: t.text }}>
                        <span>Aa</span>
                        <i style={{ background: t.accent }} />
                      </div>
                      <small>{t.name}</small>
                    </button>
                  ))}
                </div>
                <span className="group-label">테마</span>
              </div>
              <div className="ribbon-group">
                <Tool
                  icon={<LayoutTemplate size={25} />}
                  onClick={() =>
                    resizeDeck(1280, deck.height === 720 ? 960 : 720)
                  }
                >
                  비율{" "}
                  {Math.abs(deck.width / deck.height - 16 / 9) < 0.02
                    ? "16:9"
                    : "4:3"}
                </Tool>
                <span className="group-label">슬라이드 크기</span>
              </div>
              <div className="ribbon-hint">
                <span>
                  테마를 선택하면 전체 슬라이드의
                  <br />
                  기본 배경과 글자 색이 바뀝니다.
                </span>
              </div>
            </>
          )}
          {tab === "transitions" && (
            <>
              <div className="ribbon-group">
                <div className="tools-row">
                  <Tool
                    icon={<Square size={25} />}
                    active={slide.transition === "none"}
                    onClick={() =>
                      changeSlide((s) => replaceSlideTransition(s, "none"))
                    }
                  >
                    없음
                  </Tool>
                  <Tool
                    icon={<Layers size={25} />}
                    active={slide.transition === "fade"}
                    onClick={() =>
                      changeSlide((s) => replaceSlideTransition(s, "fade"))
                    }
                  >
                    페이드
                  </Tool>
                </div>
                <span className="group-label">화면 전환</span>
              </div>
              <div className="ribbon-group">
                <Tool
                  icon={<Check size={24} />}
                  onClick={() =>
                    commit((d) => ({
                      ...d,
                      slides: d.slides.map((s) => ({
                        ...replaceSlideTransition(s, slide.transition),
                      })),
                    }))
                  }
                >
                  모두 적용
                </Tool>
                <span className="group-label">설정</span>
              </div>
              <div className="ribbon-hint">
                <span>
                  앱의 발표 모드에 적용됩니다.
                  <br />
                  슬라이드 내용은 그대로 유지됩니다.
                </span>
              </div>
            </>
          )}
          {tab === "format" && selectedElement && (
            <>
              {["image", "shape"].includes(selectedElement.type) && formatGroup}
              {["text", "shape", "table"].includes(selectedElement.type) && (
                <div className="ribbon-group font-group">{fontTools}<span className="group-label">글꼴</span></div>
              )}
              {["table", "chart"].includes(selectedElement.type) && (
                <div className="ribbon-group">
                  {selectedElement.type === "table"
                    ? <Tool icon={<Table2 size={26}/>} disabled={selectedElement.locked} onClick={() => openTable(selectedElement.id)}>표 편집</Tool>
                    : <Tool icon={<BarChart3 size={26}/>} disabled={selectedElement.locked} onClick={() => openChart(selectedElement.id)}>데이터 편집</Tool>}
                  <span className="group-label">{contextLabel}</span>
                </div>
              )}
              {arrangeGroup}
              <div className="ribbon-group">
                <div className="tools-row">
                  <Tool icon={<Copy size={24}/>} onClick={duplicateSelected}>복제</Tool>
                  <Tool icon={<Layers size={24}/>} onClick={() => openInspector("layers")}>선택 창</Tool>
                  <Tool icon={<Settings2 size={24}/>} onClick={() => openInspector()}>크기 및 위치</Tool>
                </div>
                <span className="group-label">개체</span>
              </div>
            </>
          )}
          {tab === "review" && (
            <>
              <div className="ribbon-group">
                <div className="tools-row">
                  <Tool icon={<Search size={25}/>} onClick={() => openFind()}>찾기</Tool>
                  <Tool icon={<Replace size={25}/>} onClick={() => openFind(true)}>바꾸기</Tool>
                  <Tool icon={<Type size={25}/>} onClick={() => setModal("fonts")}>글꼴 확인</Tool>
                </div>
                <span className="group-label">텍스트 검토</span>
              </div>
              <div className="ribbon-group">
                <div className="tools-row">
                  <Tool icon={<StickyNote size={25}/>} active={notesVisible} onClick={() => {
                    setSorter(false); setNotesVisible(true);
                    requestAnimationFrame(() => document.getElementById("speaker-notes-editor")?.focus());
                  }}>노트 편집</Tool>
                  <Tool icon={<ArrowLeft size={23}/>} disabled={!activeIndex} onClick={() => selectSlide(deck.slides[activeIndex - 1].id)}>이전 슬라이드</Tool>
                  <Tool icon={<ArrowRight size={23}/>} disabled={activeIndex + 1 >= deck.slides.length} onClick={() => selectSlide(deck.slides[activeIndex + 1].id)}>다음 슬라이드</Tool>
                </div>
                <span className="group-label">발표자 노트</span>
              </div>
              <div className="ribbon-group">
                <Tool icon={<ClipboardCheck size={24}/>} disabled={!warnings.length} onClick={() => setModal("import")}>가져오기 안내</Tool>
                <span className="group-label">호환성</span>
              </div>
            </>
          )}
          {tab === "help" && (
            <>
              <div className="ribbon-group">
                <div className="tools-row">
                  <Tool icon={<Keyboard size={26}/>} onClick={() => setModal("shortcuts")}>키보드 단축키</Tool>
                  <Tool icon={<BookOpen size={25}/>} onClick={() => document.querySelector<HTMLButtonElement>(".command-trigger")?.click()}>명령 검색</Tool>
                </div>
                <span className="group-label">도움말</span>
              </div>
              {window.desktop?.getUpdateState && <div className="ribbon-group">
                <Tool icon={<FileDown size={25}/>} onClick={() => openUpdates(true)}>업데이트 확인</Tool>
                <span className="group-label">Slide Studio</span>
              </div>}
              <div className="ribbon-hint">Slide Studio v{appVersion}</div>
            </>
          )}
          {tab === "view" && (
            <>
              <div className="ribbon-group">
                <div className="tools-row">
                  <Tool
                    icon={<PanelLeft size={25} />}
                    active={!sorter}
                    onClick={() => setSorter(false)}
                  >
                    기본 보기
                  </Tool>
                  <Tool
                    icon={<Grid2X2 size={25} />}
                    active={sorter}
                    onClick={() => setSorter(true)}
                  >
                    여러 슬라이드
                  </Tool>
                  <Tool
                    icon={<StickyNote size={24} />}
                    active={notesVisible}
                    onClick={() => setNotesVisible((v) => !v)}
                  >
                    발표자 노트
                  </Tool>
                </div>
                <span className="group-label">작업 보기</span>
              </div>
              <div className="ribbon-group">
                <div className="tools-stack">
                  <label>
                    <input
                      type="checkbox"
                      checked={rulerVisible}
                      onChange={(e) => setRulerVisible(e.target.checked)}
                    />
                    눈금자
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={guides}
                      onChange={(e) => setGuides(e.target.checked)}
                    />
                    가운데 안내선
                  </label>
                  <label><input type="checkbox" checked={gridVisible} onChange={e=>setGridVisible(e.target.checked)}/>눈금 표시</label>
                </div>
                <span className="group-label">표시</span>
              </div>
              <div className="ribbon-group">
                <div className="tools-stack">
                  <label>
                    <input
                      type="checkbox"
                      checked={grid}
                      onChange={(e) => setGrid(e.target.checked)}
                    />
                    눈금에 맞추기
                  </label>
                  <label><input type="checkbox" checked={smartGuides} onChange={e=>setSmartGuides(e.target.checked)}/>개체에 맞추기</label>
                  <small title="Alt 키를 누르고 끌면 눈금과 개체 맞춤을 잠시 해제합니다.">Alt + 끌기: 자유 이동</small>
                </div>
                <span className="group-label">정렬 도구</span>
              </div>
              <div className="ribbon-group">
                <Tool
                  icon={<Maximize size={24} />}
                  onClick={() => setZoom(null)}
                >
                  화면에 맞춤
                </Tool>
                <span className="group-label">확대/축소</span>
              </div>
              <div className="ribbon-group">
                <Tool
                  icon={<Play size={24} />}
                  onClick={() => startPresent(true)}
                >
                  처음부터 발표
                </Tool>
                <span className="group-label">슬라이드 쇼</span>
              </div>
              <div className="ribbon-group">
                <Tool
                  icon={<PanelRight size={24} />}
                  active={inspectorVisible}
                  onClick={() => setInspectorVisible(!inspectorVisible)}
                >
                  서식 패널
                </Tool>
                <span className="group-label">작업 창</span>
              </div>
            </>
          )}
          {tab === "slideshow" && (
            <>
              <div className="ribbon-group slideshow-tools">
                <div className="tools-row">
                  <Tool
                    icon={<Presentation size={27} />}
                    title="처음부터 (F5)"
                    onClick={() => startPresent(true)}
                  >
                    처음부터
                  </Tool>
                  <Tool
                    icon={<Play size={27} />}
                    title="현재 슬라이드부터 (Shift+F5)"
                    onClick={() => startPresent()}
                  >
                    현재 슬라이드부터
                  </Tool>
                </div>
                <span className="group-label">슬라이드 쇼 시작</span>
              </div>
              <div className="ribbon-group slideshow-tools">
                <div className="tools-row">
                  <Tool
                    icon={<StickyNote size={25} />}
                    active={notesVisible}
                    onClick={() => setNotesVisible(!notesVisible)}
                  >
                    발표자 노트
                  </Tool>
                  <Tool
                    icon={<EyeOff size={25} />}
                    active={!!slide.hidden}
                    title={slide.hidden ? "숨김 해제" : "슬라이드 숨기기"}
                    onClick={() =>
                      changeSlide((s) => ({ ...s, hidden: !s.hidden }))
                    }
                  >
                    {slide.hidden ? "숨김 해제" : "슬라이드 숨기기"}
                  </Tool>
                </div>
                <span className="group-label">발표 준비</span>
              </div>
              <div className="ribbon-group slideshow-tools">
                <Tool
                  icon={<PanelRight size={25} />}
                  onClick={() => {
                    if (openPresenter()) startPresent(true);
                    else
                      notify(
                        "발표자 창을 열 수 없습니다. 팝업 허용을 확인하세요.",
                      );
                  }}
                >
                  발표자 보기
                </Tool>
                <span className="group-label">별도 창</span>
              </div>
              <div className="ribbon-hint">
                <Keyboard size={19} />
                <span>
                  방향키 / Space로 다음 슬라이드 · B로 검은 화면
                  <br />
                  숫자 + Enter로 이동 · Esc로 종료 · 우클릭 / F1: 레이저·펜
                </span>
              </div>
            </>
          )}
        </div>
        {(hasRecoveryBackups || autosaveBlocked) && <RecoveryNotice blocked={autosaveBlocked} onOpen={() => setModal("recovery")} />}
        <main className="workspace">
          {findOpen ? <FindReplacePanel query={findQuery} replacement={findReplacement}
            options={findOptions} results={findResults} index={activeFindIndex}
            replaceMode={findReplaceMode} focusVersion={findFocusVersion}
            onQuery={value => { setFindQuery(value); setFindIndex(0); }}
            onReplacement={setFindReplacement} onOptions={value => { setFindOptions(value); setFindIndex(0); }}
            onIndex={value => { setFindIndex(value); setFindNavigationVersion(version => version + 1); }} onMode={setFindReplaceMode} onReplace={replaceFoundText} onClose={closeFind}
          /> : <aside className="slide-sidebar">
            <div className="sidebar-heading">
              <span>
                슬라이드 <small>{deck.slides.length}</small>
              </span>
              <button
                className="icon-button"
                aria-label="여러 슬라이드 보기"
                onClick={() => setSorter((v) => !v)}
              >
                <Grid2X2 size={15} />
              </button>
            </div>
            <div className="thumbnail-list" ref={thumbnailList}
              onDragLeave={(event) => {
                if (!(event.relatedTarget instanceof Node) ||
                    !event.currentTarget.contains(event.relatedTarget))
                  setDropSlide(null);
              }}
            >
              <SlideThumbnails
                slides={deck.slides} width={deck.width} height={deck.height} activeId={slide.id}
                selectedIds={selectedSlideIds} dropIndex={dropSlide} insertBefore={slideInsertBefore}
                actions={{
                  select: selectSlide,
                  context: slideContext,
                  insertBefore: (before, position) => {
                    selectSlideInsertion(before);
                    if (position) setSlideMenu({ ...position, insertion: true });
                  },
                  startDrag: startSlideDrag,
                  dragOver: (index, event) => {
                    if (!dragSlideIds.current.length) return;
                    event.preventDefault();
                    event.dataTransfer.dropEffect = "move";
                    setDropSlide(index);
                  },
                  endDrag: () => {
                    setDragSlide(null);
                    setDropSlide(null);
                    dragSlideIds.current = [];
                  },
                  drop: index => dropSlides(deck.slides[index]?.id ?? null),
                }}
              />
            </div>
            <button className="add-slide-button" onClick={() => addSlide()}>
              <Plus size={16} />
              슬라이드 추가
            </button>
          </aside>}
          <section className="editor-column">
            <div className="canvas-topline" hidden={!sorter && deck.theme === "office"}>
              <span>{sorter ? "모든 슬라이드" : slideTitle(slide)}</span>
              <span>
                {tableRange
                  ? `${(tableRange.endRow - tableRange.startRow + 1) * (tableRange.endColumn - tableRange.startColumn + 1)}개 셀 선택`
                  : selected.length
                    ? `${selected.length}개 개체 선택됨`
                    : `${activeIndex + 1} / ${deck.slides.length}`}
              </span>
            </div>
            {sorter ? (
              <div className="slide-sorter">
                {deck.slides.map((s, i) => (
                  <button
                    key={s.id}
                    data-slide-id={s.id}
                    className={`${selectedSlideIds.includes(s.id) ? "chosen" : ""} ${dropSlide === i ? "drop-before" : ""}`}
                    draggable
                    onDragStart={(e) => startSlideDrag(s.id, i, e)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDropSlide(i);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      dropSlides(s.id);
                    }}
                    onDragEnd={() => {
                      setDragSlide(null);
                      setDropSlide(null);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      slideContext(s.id, e.clientX, e.clientY);
                    }}
                    aria-pressed={selectedSlideIds.includes(s.id)}
                    onClick={(e) => selectSlide(s.id, e)}
                    onDoubleClick={() => {
                      selectSlide(s.id);
                      setSorter(false);
                    }}
                  >
                    <div
                      style={{
                        width: 260,
                        height: (260 * deck.height) / deck.width,
                        position: "relative",
                        overflow: "hidden",
                      }}
                    >
                      <SlidePreview
                        slide={s}
                        width={deck.width}
                        height={deck.height}
                        size={260}
                        active={s.id === slide.id}
                      />
                    </div>
                    <span>
                      {i + 1}. {slideTitle(s)}
                      {s.hidden ? " (숨김)" : ""}
                    </span>
                  </button>
                ))}
                <button className="sorter-add" onClick={() => addSlide()}>
                  <Plus size={30} />
                  <span>슬라이드 추가</span>
                </button>
              </div>
            ) : (
              <div className="canvas-workspace">
                {painterMode && <div className="format-painter-status" role="status" aria-label="서식 복사 모드">
                  <Paintbrush size={16} />
                  <span>개체를 클릭해 서식을 적용하세요.{painterMode === "repeat" ? " 계속 적용 중" : " 한 번 적용"} · Esc로 종료</span>
                  <button aria-pressed={painterMode === "repeat"} onClick={() => setPainterMode(painterMode === "repeat" ? "once" : "repeat")}>계속 적용</button>
                  <button onClick={() => setPainterMode(null)}>종료</button>
                </div>}
                <div
                  id="slide-workspace"
                  className="canvas-area"
                  ref={canvasArea}
                  onPointerDown={(e) => {
                    setSlideInsertBefore(undefined);
                    if (e.target === e.currentTarget) setSelected([]);
                  }}
                  onDragOver={(e) => {
                    if (e.dataTransfer.types.includes("Files"))
                      e.preventDefault();
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const file = e.dataTransfer.files[0];
                    if (file) void (isAudioFile(file) ? addAudio(file) : isVideoFile(file) ? addVideo(file) : addImage(file));
                  }}
                >
                  <div className="canvas-scaler">
                    <div
                      className="ruler horizontal-ruler"
                      hidden={!rulerVisible}
                    >
                      <span>0</span>
                      <span>{Math.round(deck.width / 4)}</span>
                      <span>{Math.round(deck.width / 2)}</span>
                      <span>{Math.round((deck.width * 3) / 4)}</span>
                      <span>{deck.width}</span>
                    </div>
                    <SlideCanvas
                      contextMenu={(id, x, y, selection) => {
                        if (modal || busy || presenting) return;
                        if (selection) {
                          setObjectMenu(null);
                          setMenu(null);
                          setTextMenu({ x, y, selection });
                          return;
                        }
                        setTextMenu(null);
                        if (editing) {
                          finish();
                          setEditing(null);
                        }
                        setSelected(
                          selected.includes(id)
                            ? selected
                            : expandGroups(slide.elements, [id]),
                        );
                        setTableSelection(null);
                        setMenu(null);
                        setObjectMenu({ x, y });
                      }}
                      deck={deck}
                      slide={slide}
                      sourceElements={history.present.slides[activeIndex].elements}
                      scale={scale}
                      selected={selected}
                      tableSelection={activeTableSelection}
                      selectTableCells={setTableSelection}
                      editing={editing}
                      select={(ids) => {
                        if (editing) {
                          finish();
                          setEditing(null);
                        }
                        setSelected(ids);
                      }}
                      edit={setEditing}
                      editTable={(id, range) => openTable(id, range)}
                      editChart={openChart}
                      tableResizeEnabled={!modal && !busy && !presenting}
                      resizeTable={(id, before, table) =>
                        commit((d) => {
                          if (modalRef.current) return d;
                          const target = d.slides.find(
                            (s) => s.id === slide.id,
                          );
                          const original = target?.elements.find(
                            (el) => el.id === id,
                          );
                          // A cancelled gesture or a concurrent document edit must
                          // never replace a newer table with an older snapshot.
                          if (
                            !original ||
                            original.locked ||
                            original.table !== before ||
                            table === before
                          )
                            return d;
                          return {
                            ...d,
                            slides: d.slides.map((s) =>
                              s !== target
                                ? s
                                : {
                                    ...s,
                                    elements: s.elements.map((el) =>
                                      el === original ? { ...el, table } : el,
                                    ),
                                  },
                            ),
                          };
                        })
                      }
                      appendTableRow={appendTableRow}
                      begin={begin}
                      finish={finish}
                      cancel={cancel}
                      resizeText={resizeText}
                      preview={(elements) =>
                        preview((d) => ({
                          ...d,
                          slides: d.slides.map((s) =>
                            s.id === slide.id ? { ...s, elements } : s,
                          ),
                        }))
                      }
                      changeText={(id, text, formats, edit) =>
                        previewText(
                          (d) => ({
                            ...d,
                            slides: d.slides.map((s) =>
                              s.id === slide.id
                                ? {
                                    ...s,
                                    elements: s.elements.map((el) =>
                                      el.id === id
                                        ? {
                                            ...(formats
                                              ? applyTextFormatRanges(
                                                  editText(
                                                    el,
                                                    text,
                                                    edit?.softBreak,
                                                    edit,
                                                  ),
                                                  formats,
                                                )
                                              : editText(
                                                  el,
                                                  text,
                                                  edit?.softBreak,
                                                  edit,
                                                )),
                                            field: undefined,
                                          }
                                        : el,
                                    ),
                                  }
                                : s,
                            ),
                          }),
                          id,
                          edit?.inputType ?? "",
                        )
                      }
                      changeCell={(id, row, column, text, formats, edit) =>
                        previewText(
                          (d) => ({
                            ...d,
                            slides: d.slides.map((s) =>
                              s.id !== slide.id
                                ? s
                                : {
                                    ...s,
                                    elements: s.elements.map((el) => {
                                      if (
                                        el.id !== id ||
                                        !el.table ||
                                        el.locked
                                      )
                                        return el;
                                      const table = el.table,
                                        style = tableCellStyle(
                                          table,
                                          row,
                                          column,
                                        );
                                      const content = {
                                        ...el,
                                        ...style,
                                        type: "text" as const,
                                        table: undefined,
                                        text: table.cells[row][column],
                                        paragraphs: style.paragraphs,
                                      };
                                      const changed = editText(
                                          content,
                                          text,
                                          edit?.softBreak,
                                          edit,
                                        ),
                                        next = formats
                                          ? applyTextFormatRanges(
                                              changed,
                                              formats,
                                            )
                                          : changed;
                                      return fitTableRows(
                                        {
                                          ...el,
                                          table: {
                                            ...table,
                                            cells: table.cells.map((r, ri) =>
                                              r.map((v, ci) =>
                                                ri === row && ci === column
                                                  ? text
                                                  : v,
                                              ),
                                            ),
                                            cellStyles: table.cells.map(
                                              (r, ri) =>
                                                r.map((_, ci) =>
                                                  ri === row && ci === column
                                                    ? {
                                                        ...table.cellStyles?.[
                                                          ri
                                                        ]?.[ci],
                                                        paragraphs:
                                                          next.paragraphs,
                                                      }
                                                    : (table.cellStyles?.[ri]?.[
                                                        ci
                                                      ] ?? null),
                                                ),
                                            ),
                                          },
                                        },
                                        row,
                                      );
                                    }),
                                  },
                            ),
                          }),
                          id,
                          edit?.inputType ?? "",
                          row,
                          column,
                        )
                      }
                      showGuides={guides}
                      grid={grid}
                      gridVisible={gridVisible}
                      smartGuides={smartGuides}
                    />
                  </div>
                </div>
                <CanvasScrollbar
                  areaRef={canvasArea}
                  activeIndex={activeIndex}
                  slideCount={deck.slides.length}
                  onSelect={(index) => selectSlide(deck.slides[index].id)}
                />
              </div>
            )}
            {notesVisible && (
              <NotesPane>
                <div>
                  <StickyNote size={14} />
                  <span>발표자 노트</span>
                  <small>발표 화면에는 표시되지 않습니다</small>
                  <button
                    className="icon-button"
                    aria-label="노트 닫기"
                    onClick={() => setNotesVisible(false)}
                  >
                    <X size={14} />
                  </button>
                </div>
                <textarea
                  id="speaker-notes-editor"
                  aria-label="발표자 노트"
                  placeholder="슬라이드 노트를 입력하십시오."
                  value={slide.notes}
                  onFocus={begin}
                  onChange={(e) =>
                    preview((d) => ({
                      ...d,
                      slides: d.slides.map((s) =>
                        s.id === slide.id ? { ...s, notes: e.target.value } : s,
                      ),
                    }))
                  }
                  onBlur={finish}
                />
              </NotesPane>
            )}
          </section>
          <aside className="inspector" hidden={!inspectorVisible}>
            <div className="inspector-heading">
              <Settings2 size={16} />
              <span>{inspectorMode === "layers" ? "선택 창" : selectedElement ? "개체 서식" : "슬라이드 서식"}</span>
              <button
                className="icon-button"
                aria-label="서식 패널 닫기"
                onClick={() => setInspectorVisible(false)}
              >
                <X size={14} />
              </button>
            </div>
            <div className="inspector-tabs" aria-label="작업 창 종류">
              <button aria-label="서식 보기" aria-pressed={inspectorMode === "format"} onClick={() => setInspectorMode("format")}>서식</button>
              <button aria-label="선택 창 보기" aria-pressed={inspectorMode === "layers"} onClick={() => setInspectorMode("layers")}>선택 창</button>
            </div>
            <div className="inspector-body">
              <div hidden={inspectorMode !== "format"}>
              {selectedElement ? (
                <>
                  <div className="inspector-section">
                    <h4>
                      위치 및 크기{" "}
                      <span>
                        {selected.length > 1
                          ? `${selected.length}개 선택`
                          : selectedElement.type === "text"
                            ? "텍스트"
                            : selectedElement.type === "image"
                              ? "이미지"
                              : selectedElement.type === "chart" ? "차트"
                              : selectedElement.type === "video" ? "동영상" : selectedElement.type === "audio" ? "오디오" : "도형"}
                      </span>
                    </h4>
                    <div className="number-grid" key={selected.join(",")}>
                      <NumberField
                        label="X"
                        value={selectedElement.x}
                        onChange={(x) => updateSelected({ x })}
                      />
                      <NumberField
                        label="Y"
                        value={selectedElement.y}
                        onChange={(y) => updateSelected({ y })}
                      />
                      <NumberField
                        label="너비"
                        value={selectedElement.width}
                        min={16}
                        onChange={(width) => updateSelected({ width })}
                      />
                      <NumberField
                        label="높이"
                        value={selectedElement.height}
                        min={8}
                        onChange={(height) =>
                          updateSelected({ height, autoHeight: false })
                        }
                      />
                      <NumberField
                        label="회전"
                        value={selectedElement.rotation}
                        min={-360}
                        max={360}
                        onChange={(rotation) => updateSelected({ rotation })}
                      />
                      {!slide.elements.some(e => selected.includes(e.id) && e.type === "chart") && <NumberField
                        label="불투명도"
                        value={selectedElement.opacity * 100}
                        min={0}
                        max={100}
                        onChange={(n) => updateSelected({ opacity: n / 100 })}
                      />}
                    </div>
                  </div>
                  {selectedElement.type === "chart" && <div className="inspector-section">
                    <h4>PowerPoint 차트</h4>
                    {selectedEditableChart && <button className="text-button full" disabled={selectedElement.locked || selected.length !== 1}
                      onClick={() => openChart(selectedElement.id)}><BarChart3 size={15} />차트 데이터 편집</button>}
                    <p className="section-note">{selectedEditableChart ? "더블클릭하거나 데이터 편집에서 숫자·제목·종류·색상을 바꿀 수 있습니다. PPTX로 저장한 뒤에도 다시 편집할 수 있습니다."
                      : "위치와 크기를 조절할 수 있으며 원본 차트와 데이터가 유지됩니다. 이 차트의 데이터 편집은 PowerPoint에서 할 수 있습니다."}</p>
                  </div>}
                  {selectedElement.type === "video" && <div className="inspector-section">
                    <h4>동영상 재생</h4>
                    {([["autoPlay", "슬라이드 쇼에서 자동 시작"], ["loop", "반복 재생"], ["muted", "음소거"]] as const).map(([key, label]) =>
                      <label className="check-field" key={key}><input type="checkbox" checked={selectedElement[key] !== false} disabled={selectedElement.locked}
                        onChange={event => updateSelected({ [key]: event.target.checked })} />{label}</label>)}
                    <button className="text-button full" onClick={() => startPresent()}>현재 슬라이드에서 재생<Play size={14} /></button>
                    <p>MP4·WebM, 한 개당 20 MiB까지 지원합니다.</p>
                  </div>}
                  {selectedElement.type === "audio" && <div className="inspector-section">
                    <h4>오디오 재생</h4>
                    <label className="check-field"><input type="checkbox" checked={selectedElement.autoPlay!==false} disabled={selectedElement.locked}
                      onChange={event=>updateSelected({autoPlay:event.target.checked})}/>슬라이드 쇼에서 자동 시작</label>
                    {([["loop","반복 재생"],["muted","음소거"]] as const).map(([key,label])=><label className="check-field" key={key}>
                      <input type="checkbox" checked={selectedElement[key]===true} disabled={selectedElement.locked} onChange={event=>updateSelected({[key]:event.target.checked})}/>{label}</label>)}
                    <NumberField label="오디오 볼륨 (%)" value={Math.round((selectedElement.volume??1)*100)} min={0} max={100}
                      disabled={selectedElement.locked} onChange={value=>updateSelected({volume:value/100})}/>
                    <label className="check-field"><input type="checkbox" checked={selectedElement.playAcrossSlides===true} disabled={selectedElement.locked}
                      onChange={event=>updateSelected({playAcrossSlides:event.target.checked,audioSlideCount:event.target.checked?Math.max(2,selectedElement.audioSlideCount??999):selectedElement.audioSlideCount})}/>다음 슬라이드에서도 계속 재생</label>
                    {selectedElement.playAcrossSlides && <NumberField label="재생할 슬라이드 수" value={selectedElement.audioSlideCount??999} min={2} max={999}
                      disabled={selectedElement.locked} onChange={value=>updateSelected({audioSlideCount:Math.round(value)})}/>}
                    <label className="check-field"><input type="checkbox" checked={selectedElement.hideDuringShow===true} disabled={selectedElement.locked||selectedElement.autoPlay===false}
                      onChange={event=>updateSelected({hideDuringShow:event.target.checked})}/>아이콘 숨김 (앱 발표)</label>
                    <AudioPreview key={selectedElement.id} element={selectedElement} suspended={presenting}/>
                    <button className="text-button full" onClick={()=>startPresent()}>현재 슬라이드에서 재생<Play size={14}/></button>
                    <p>MP3·PCM WAV·AAC M4A, 한 개당 20 MiB. 자동 시작을 끄면 발표 중 아이콘을 눌러 재생합니다.</p>
                  </div>}
                  {selectedElement.type === "image" && <div className="inspector-section"><h4>그림</h4>{imageTools}</div>}
                  {selectedElement.type === "text" && (
                    <div className="inspector-section">
                      <h4>텍스트</h4>
                      <label className="check-field">
                        <input
                          type="checkbox"
                          checked={selectedElement.wrap !== false}
                          disabled={selectedElement.locked}
                          onChange={(e) =>
                            updateSelected({ wrap: e.target.checked })
                          }
                        />
                        상자 너비에 맞춰 자동 줄바꿈
                      </label>
                      <label className="check-field">
                        <input
                          type="checkbox"
                          checked={Boolean(selectedElement.autoHeight)}
                          disabled={
                            selectedElement.locked ||
                            (selectedElement.textColumns ?? 1) > 1 ||
                            Boolean(
                              selectedElement.writingMode &&
                                selectedElement.writingMode !== "horizontal",
                            )
                          }
                          onChange={(e) =>
                            updateSelected({ autoHeight: e.target.checked })
                          }
                        />
                        내용에 맞춰 상자 높이 자동 조절
                      </label>
                      <ColorField
                        label="색상"
                        value={selectedElement.color || "#233D35"}
                        onChange={(color) => updateSelected({ color })}
                      />
                      <label className="select-field">
                        세로 정렬
                        <select
                          aria-label="세로 정렬"
                          value={selectedElement.verticalAlign || "top"}
                          onChange={(e) =>
                            updateSelected({
                              verticalAlign: e.target
                                .value as SlideElement["verticalAlign"],
                            })
                          }
                        >
                          <option value="top">위쪽</option>
                          <option value="middle">가운데</option>
                          <option value="bottom">아래쪽</option>
                        </select>
                      </label>
                      <button
                        className="text-button full"
                        onClick={() => {
                          begin();
                          setEditing(selectedElement.id);
                        }}
                        disabled={selectedElement.locked}
                      >
                        텍스트 편집
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  )}
                  {selectedElement.type === "shape" && (
                    <div className="inspector-section">
                      <h4>채우기 및 윤곽선</h4>
                      <ColorField
                        label="채우기"
                        value={selectedElement.fill || "#D4613F"}
                        onChange={setShapeFill}
                      />
                      <label className="check-field">
                        <input
                          type="checkbox"
                          checked={selectedElement.fill === "transparent" && !selectedElement.imageFill}
                          onChange={(e) => setShapeFill(e.target.checked ? "transparent" : DEFAULT_SHAPE_FILL)}
                        />
                        채우기 없음
                      </label>
                      <ColorField
                        label="선 색상"
                        value={selectedElement.stroke || "#233D35"}
                        onChange={setShapeStroke}
                      />
                      <NumberField
                        label="선 두께"
                        key={selected.join(",")}
                        value={selectedElement.strokeWidth || 0}
                        min={0}
                        max={30}
                        onChange={setShapeStrokeWidth}
                      />
                    </div>
                  )}
                  <div className="inspector-section">
                    <h4>개체 정렬</h4>
                    <label>
                      정렬 기준{" "}
                      <select
                        aria-label="개체 정렬 기준"
                        value={selected.length > 1 ? alignScope : "slide"}
                        onChange={(e) =>
                          setAlignScope(e.target.value as "slide" | "selection")
                        }
                      >
                        <option value="slide">슬라이드</option>
                        <option
                          value="selection"
                          disabled={selected.length < 2}
                        >
                          선택 개체
                        </option>
                      </select>
                    </label>
                    <div className="inspector-tools">
                      <Tool
                        small
                        icon={<AlignLeft size={17} />}
                        title="왼쪽 가장자리 맞춤"
                        onClick={() => alignElements("left")}
                      />
                      <Tool
                        small
                        icon={<AlignCenter size={17} />}
                        title="가로 가운데 맞춤"
                        onClick={() => alignElements("center")}
                      />
                      <Tool
                        small
                        icon={<AlignRight size={17} />}
                        title="오른쪽 가장자리 맞춤"
                        onClick={() => alignElements("right")}
                      />
                      <Tool
                        small
                        icon={<ArrowUp size={17} />}
                        title="위쪽 가장자리 맞춤"
                        onClick={() => alignElements("top")}
                      />
                      <Tool
                        small
                        icon={<Minus size={17} />}
                        title="세로 가운데 맞춤"
                        onClick={() => alignElements("middle")}
                      />
                      <Tool
                        small
                        icon={<ArrowDown size={17} />}
                        title="아래쪽 가장자리 맞춤"
                        onClick={() => alignElements("bottom")}
                      />
                      <button
                        disabled={selected.length < 3}
                        onClick={() => alignElements("horizontal")}
                      >
                        가로 간격 동일
                      </button>
                      <button
                        disabled={selected.length < 3}
                        onClick={() => alignElements("vertical")}
                      >
                        세로 간격 동일
                      </button>

                      <Tool
                        small
                        icon={<ArrowUp size={17} />}
                        title="앞으로 한 단계"
                        onClick={() => layerSelected("up")}
                      />
                      <Tool
                        small
                        icon={<ArrowDown size={17} />}
                        title="뒤로 한 단계"
                        onClick={() => layerSelected("down")}
                      />
                    </div>
                  </div>
                  <div className="inspector-section">
                    <div className="object-actions">
                      <button onClick={duplicateSelected}>
                        <Copy size={15} />
                        복제
                      </button>
                      <button
                        onClick={() =>
                          changeSlide((s) => ({
                            ...s,
                            elements: s.elements.map((e) =>
                              selected.includes(e.id)
                                ? { ...e, locked: !selectedElement.locked }
                                : e,
                            ),
                          }))
                        }
                      >
                        {selectedElement.locked ? (
                          <UnlockKeyhole size={15} />
                        ) : (
                          <LockKeyhole size={15} />
                        )}{" "}
                        {selectedElement.locked ? "잠금 해제" : "잠금"}
                      </button>
                      <button
                        className="danger"
                        onClick={removeSelected}
                        disabled={selectedElement.locked}
                      >
                        <Trash2 size={15} />
                        삭제
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="inspector-section">
                    <h4>배경</h4>
                    <ColorField
                      label="단색 채우기"
                      value={slide.background}
                      onChange={(background) =>
                        changeSlide((s) => ({ ...s, background, backgroundGradient: undefined, backgroundImage: undefined }))
                      }
                    />
                    <div className="swatches">
                      {[
                        "#FFFFFF",
                        "#FAF8F2",
                        "#E7EBDD",
                        "#233D35",
                        "#D4613F",
                        "#1E2634",
                        "#EFF5F8",
                        "#F8F0EF",
                      ].map((color) => (
                        <button
                          key={color}
                          aria-label={`배경 ${color}`}
                          style={{ background: color }}
                          className={slide.background === color ? "chosen" : ""}
                          onClick={() =>
                            changeSlide((s) => ({
                              ...s,
                              background: color,
                              backgroundGradient: undefined,
                              backgroundImage: undefined,
                            }))
                          }
                        >
                          {slide.background === color && (
                            <Check
                              size={12}
                              color={
                                ["#233D35", "#1E2634", "#D4613F"].includes(
                                  color,
                                )
                                  ? "white"
                                  : "#233D35"
                              }
                            />
                          )}
                        </button>
                      ))}
                    </div>
                    <button
                      className="outline-button full"
                      onClick={() =>
                        commit((d) => ({
                          ...d,
                          slides: d.slides.map((s) => ({
                            ...s,
                            background: slide.background,
                            backgroundGradient: slide.backgroundGradient,
                            backgroundImage: slide.backgroundImage,
                          })),
                        }))
                      }
                    >
                      모든 슬라이드에 적용
                    </button>
                  </div>
                  <div className="inspector-section">
                    <h4>레이아웃</h4>
                    <div className="layout-preview-grid">
                      {[
                        ["title", "제목"],
                        ["content", "제목 + 내용"],
                        ["two-column", "두 단"],
                        ["blank", "빈 화면"],
                      ].map(([id, label]) => (
                        <button key={id} onClick={() => applySlideLayout(id)}>
                          <div className={`layout-mini ${id}`}>
                            <i />
                            <i />
                            {id === "two-column" && <i />}
                          </div>
                          <span>{label}</span>
                        </button>
                      ))}
                    </div>
                    <p className="section-note">
                      현재 슬라이드의 레이아웃을 바꿉니다. 기존 내용은
                      유지됩니다.
                    </p>
                  </div>
                  <div className="inspector-section">
                    <h4>슬라이드 크기</h4>
                    <select
                      className="wide-select"
                      aria-label="슬라이드 비율"
                      value={
                        Math.abs(deck.width / deck.height - 4 / 3) < 0.02
                          ? "standard"
                          : "wide"
                      }
                      onChange={(e) =>
                        resizeDeck(1280, e.target.value === "wide" ? 720 : 960)
                      }
                    >
                      <option value="wide">와이드스크린 (16:9)</option>
                      <option value="standard">표준 (4:3)</option>
                    </select>
                  </div>
                </>
              )}
              </div>
              {inspectorMode === "layers" && <LayerPanel key={slide.id} elements={slide.elements} selected={selected}
                onSelect={ids => { finish(); setEditing(null); setSelected(ids); setTableSelection(null); }}
                onChange={elements => changeSlide(s => ({ ...s, elements }))}
                onDelete={removeSelected} onError={notify} />}
            </div>
          </aside>
        </main>
        <footer className="statusbar">
          <span>
            슬라이드 {activeIndex + 1} / {deck.slides.length}
          </span>
          <span className="status-divider" />
          <button className="status-shortcuts" title="키보드 단축키" onClick={() => setModal("shortcuts")}>
            <Keyboard size={13} />
            단축키
          </button>
          {warnings.length > 0 && (
            <button onClick={() => setModal("import")}>
              <AlertCircle size={13} />
              가져오기 안내 ({warnings.length})
            </button>
          )}
          {window.desktop?.getUpdateState && <button className={`update-status ${["checking", "downloading", "verifying", "ready", "installing", "error", "installed"].includes(updates.state?.phase || "") ? "active" : ""}`}
            aria-label="업데이트 상태 보기" title={updateLabels[updates.state?.phase || "idle"]} onClick={() => openUpdates()}>
            <LoaderCircle size={13} className={["checking", "downloading", "verifying"].includes(updates.state?.phase || "") ? "spin" : ""}/>
            {updateLabels[updates.state?.phase || "idle"]}{updates.state?.phase === "downloading" ? ` ${updates.state.percent}%` : ""}
          </button>}
          <span className="footer-spacer" />
          <button
            className={notesVisible ? "on" : ""}
            onClick={() => setNotesVisible((v) => !v)}
          >
            <StickyNote size={13} />
            노트
          </button>
          <span className="status-divider" />
          <button aria-label="기본 편집 보기" aria-pressed={!sorter} title="기본 보기" onClick={() => setSorter(false)}>
            <PanelLeft size={14} />
          </button>
          <button
            aria-label="전체 슬라이드 보기" aria-pressed={sorter} title="여러 슬라이드"
            onClick={() => setSorter(true)}
          >
            <Grid2X2 size={14} />
          </button>
          <button aria-label="발표 모드" title="슬라이드 쇼 (Shift+F5)" onClick={() => startPresent()}>
            <Play size={14} />
          </button>
          <span className="status-divider" />
          <button
            aria-label="축소"
            disabled={scale <= minimumZoom}
            onClick={() => setZoom(Math.max(minimumZoom, scale - 0.1))}
          >
            <Minus size={13} />
          </button>
          <input
            aria-label="확대 비율"
            type="range"
            min={Math.max(1, Math.round(minimumZoom * 100))}
            max="150"
            value={Math.round(scale * 100)}
            onChange={(e) => setZoom(Number(e.target.value) / 100)}
          />
          <button
            aria-label="확대"
            onClick={() => setZoom(Math.min(1.5, scale + 0.1))}
          >
            <Plus size={13} />
          </button>
          <span className="zoom-value">{Math.round(scale * 100)}%</span>
          <button
            aria-label="화면에 맞춤"
            title="화면에 맞춤"
            onClick={() => setZoom(null)}
          >
            <Maximize size={14} />
          </button>
        </footer>
        {colorPalette && (
          <TextColorPalette
            {...colorPalette}
            onApply={applyTextColor}
            onClose={closeTextColor}
          />
        )}
        {textMenu && (
          <TextContextMenu
            key={`${textMenu.x}:${textMenu.y}`}
            {...textMenu}
            onClose={closeTextMenu}
            onError={notify}
            onCopyFormat={copyFormat}
            onPasteFormat={formatSample ? () => pasteFormat() : undefined}
            onColor={() =>
              openTextColor(textMenu.selection, {
                x: textMenu.x,
                y: textMenu.y,
              })
            }
            onObjectMenu={() => {
              finish();
              setEditing(null);
              setObjectMenu({ x: textMenu.x, y: textMenu.y });
            }}
          />
        )}
        {objectMenu && selectedElement && (
          <ObjectContextMenu
            {...objectMenu}
            actions={objectMenuActions}
            onClose={closeObjectMenu}
          />
        )}
      </div>}
      <input ref={videoInput} type="file" hidden accept={VIDEO_ACCEPT}
        onChange={event => { if (event.target.files?.[0]) void addVideo(event.target.files[0]); event.target.value = ""; }} />
      <input ref={audioInput} type="file" hidden accept={AUDIO_ACCEPT} aria-label="오디오 삽입 파일"
        onChange={event=>{if(event.target.files?.[0])void addAudio(event.target.files[0]);event.target.value="";}}/>
      <input ref={imageReplaceInput} type="file" hidden aria-label="그림 교체 파일" accept={IMAGE_ACCEPT}
        onChange={event => {
          const request = imageReplaceTarget.current, file = event.target.files?.[0];
          imageReplaceTarget.current = null; event.target.value = "";
          if (file && request) void replaceImageFile(file, request);
        }} />
      <input
        ref={imageInput}
        type="file"
        hidden
        aria-label="그림 삽입 파일"
        accept={IMAGE_ACCEPT}
        onChange={(e) => {
          if (e.target.files?.[0]) void addImage(e.target.files[0]);
          e.target.value = "";
        }}
      />
      <input
        ref={fileInput}
        type="file"
        hidden
        accept=".slide,.json,.pptx"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file || openingFile.current || savingPptx.current || printing.current) return;
          if (file.size > 256 * 1024 * 1024) {
            notify("256 MiB 이하의 파일을 선택해 주세요.");
            return;
          }
          // Reading a large File can take seconds before parsing even starts.
          // Keep subsequent Open/Save commands out of this interval as well.
          openingFile.current = true;
          setBusy("파일 데이터를 읽고 있습니다");
          try {
            await readFile(file.name, await file.arrayBuffer());
          } catch {
            notify("파일 데이터를 읽지 못했습니다. 다시 선택해 주세요.");
          } finally {
            openingFile.current = false;
            setBusy("");
          }
        }}
      />
      {modal === "image-crop" && cropImage && <ImageCropDialog key={cropImage.target.elementId} element={cropImage.element}
        onClose={() => { setModal(null); setCropImage(null); }}
        onApply={(crop: ImageCrop | undefined) => {
          updateImage(cropImage.target, () => ({ crop }));
          setModal(null); setCropImage(null);
        }} />}
      {modal === "fonts" && <FontManager deck={deck} onClose={() => setModal(null)} />}
      {modal === "table" && (
        <TableEditor
          initialRange={tableEditRange}
          slideWidth={deck.width}
          slideHeight={deck.height}
          elementSize={
            tableEditId
              ? slide.elements.find((el) => el.id === tableEditId)
              : undefined
          }
          initial={
            tableEditId
              ? slide.elements.find((el) => el.id === tableEditId)?.table
              : undefined
          }
          onCancel={() => setModal(null)}
          onApply={(table) => {
            if (tableEditId) {
              const current = deckRef.current;
              const candidate = { ...current, slides: current.slides.map((s) => s.id === slide.id
                ? { ...s, elements: s.elements.map((el) => el.id === tableEditId && !el.locked ? { ...el, table } : el) } : s) };
              const error = documentCapacityError(candidate);
              if (error) throw new Error(`${error} 표의 행·열 수를 줄여 주세요.`);
              commit(() => ({ ...candidate, slides: candidate.slides.map((s) => s.id === slide.id
                ? { ...s, elements: s.elements.map((el) => el.id === tableEditId && !el.locked ? fitTableRows(el) : el) } : s) }));
              setModal(null);
            } else {
              const next = createTableElement(table, deck.width, deck.height);
              const error = documentCapacityError(deckRef.current, {elements:{[slide.id]:[next]}});
              if (error) throw new Error(`${error} 표의 행·열 수를 줄여 주세요.`);
              insertElements([fitTableRows(next)]);
            }
          }}
        />
      )}
      {modal && contentDialogs.includes(modal as InsertContentKind) && (
        <InsertContentDialog
          key={modal === "chart" ? `${slide.id}:${chartEditId ?? "new"}` : modal}
          kind={modal as InsertContentKind}
          deck={deck}
          background={slide.background}
          initialChart={modal === "chart" && chartEditId ? slide.elements.find(e => e.id === chartEditId) : undefined}
          chartAssetBudget={modal === "chart" ? remainingAssetBytes(deck, chartEditId ? { slideId: slide.id, elementId: chartEditId } : undefined) : undefined}
          onInsert={elements => {
            if (modal === "chart" && chartEditId) {
              const original = slide.elements.find(e => e.id === chartEditId);
              if (original && !original.locked && elements[0]?.chart) {
                changeSlide(s => ({ ...s, elements: s.elements.map(e => e.id === original.id ? { ...e, chart: elements[0].chart } : e) }));
              }
              setModal(null);
            } else insertElements(elements);
          }}
          onCancel={() => setModal(null)}
        />
      )}
      {modal === "link" && (
        <LinkDialog
          deck={deck}
          selected={selectedElement}
          onCancel={() => setModal(null)}
          onApply={(hyperlink, label) => {
            if (selectedElement) {
              changeSlide((s) => ({
                ...s,
                elements: s.elements.map((el) =>
                  el.id === selectedElement.id && !el.locked
                    ? { ...el, hyperlink }
                    : el,
                ),
              }));
              setModal(null);
            } else if (hyperlink)
              insertElements([
                element("text", {
                  text: label,
                  hyperlink,
                  x: deck.width * 0.2,
                  y: deck.height * 0.4,
                  color: "#2563EB",
                  underline: true,
                }),
              ]);
          }}
        />
      )}
      {modal === "footer" && (
        <FooterDialog
          slide={slide}
          initial={footerInitial}
          onCancel={() => setModal(null)}
          onApply={(options, all) => {
            const next = applyFooters(deckRef.current, slide.id, options, all);
            if (!withinCapacity({}, next)) return;
            commit(() => next);
            setModal(null);
          }}
        />
      )}
      {modal === "album" && (
        <PhotoAlbumDialog
          deck={deck}
          onCancel={() => setModal(null)}
          onInsert={(slides) => {
            if (!withinCapacity({ slides })) return;
            const next = [...deck.slides];
            next.splice(activeIndex + 1, 0, ...slides);
            const valid = parseDeckJson(
              JSON.stringify({ ...deck, slides: next }),
            );
            commit(() => valid);
            selectSlide(slides[0].id);
            setModal(null);
            setSorter(false);
          }}
        />
      )}
      {modal === "screenshot" && (
        <ScreenshotDialog
          onCancel={() => setModal(null)}
          onInsert={(src) => {
            const deckId = deck.id;
            const instance = modalInstance.current;
            void imageElementFromData(src, deck)
              .then((el) => {
                if (
                  deckRef.current.id === deckId &&
                  modalRef.current === "screenshot" &&
                  modalInstance.current === instance
                )
                  insertElements([el]);
              })
              .catch(() => notify("스크린샷을 이미지로 읽지 못했습니다."));
          }}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 size={17} />
          <span>{toast}</span>
          <button onClick={() => setToast("")} aria-label="알림 닫기">
            <X size={14} />
          </button>
        </div>
      )}
      {busy && (
        <div className="modal-backdrop busy-backdrop">
          <div className="busy-dialog" role="status" aria-live="polite">
            <LoaderCircle className="spin" size={24} />
            <p>{busy}</p>
          </div>
        </div>
      )}
      {modal === "updates" && <UpdateDialog updates={updates} onClose={() => setModal(null)} />}
      {modal === "recovery" && <RecoveryBackups blocked={autosaveBlocked} sessionDrafts={androidRuntime} onRetry={retryRecovery} onClose={() => setModal(null)} />}
      {modal && ["new", "library", "shortcuts", "import"].includes(modal) && (
        <div
          className="modal-backdrop"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) setModal(null);
          }}
        >
          <div
            className={`dialog ${modal === "library" ? "library-dialog" : ""}`}
            role="dialog"
            aria-modal="true"
          >
            <button
              className="dialog-close icon-button"
              aria-label="대화상자 닫기"
              onClick={() => setModal(null)}
            >
              <X size={19} />
            </button>
            {modal === "new" ? (
              <>
                <div className="dialog-eyebrow">A FRESH START</div>
                <h2>어떤 이야기를 시작할까요?</h2>
                <p>첫 슬라이드의 레이아웃을 선택하세요.</p>
                <div className="new-layouts">
                  {[
                    ["title", "제목 슬라이드"],
                    ["content", "제목 및 내용"],
                    ["two-column", "두 개의 내용"],
                    ["blank", "빈 슬라이드"],
                  ].map(([id, label]) => (
                    <button
                      key={id}
                      className={layout === id ? "chosen" : ""}
                      onClick={() => setLayout(id)}
                    >
                      <div className={`layout-mini ${id}`}>
                        <i />
                        <i />
                        {id === "two-column" && <i />}
                      </div>
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
                <div className="dialog-actions">
                  <button
                    className="text-button"
                    onClick={() => void createDocument(true)}
                  >
                    예제 프레젠테이션
                  </button>
                  <button
                    className="button primary"
                    onClick={() => void createDocument()}
                  >
                    만들기
                    <ArrowRight size={15} />
                  </button>
                </div>
              </>
            ) : modal === "library" ? (
              <LibraryContents
                notify={notify}
                onNew={() => setModal("new")}
                onOpen={openRecent}
              />
            ) : modal === "shortcuts" ? (
              <>
                <div className="dialog-eyebrow">MAKE IT FLOW</div>
                <h2>키보드 단축키</h2>
                <div className="shortcut-list">
                  {[
                    ["PPTX 저장", "⌘ / Ctrl + S"],
                    ["다른 이름으로 저장", "F12 / Ctrl + Shift + S"],
                    ["링크 삽입", "⌘ / Ctrl + K"],
                    ["명령 검색", "Alt + Q / Ctrl + Shift + K"],
                    ["파일 / 홈 / 삽입 / 디자인", "Alt + F / H / N / G"],
                    ["전환 / 슬라이드 쇼 / 검토 / 보기", "Alt + K / S / R / W"],
                    ["리본 메뉴 축소 또는 확장", "Ctrl + F1"],
                    ["이전 / 다음 슬라이드", "Page Up / Page Down"],
                    ["축소판 처음 / 끝", "Home / End"],
                    ["파일 열기", "⌘ / Ctrl + O"],
                    ["인쇄", "⌘ / Ctrl + P"],
                    ["새 슬라이드", "⌘ / Ctrl + M"],
                    ["복제", "⌘ / Ctrl + D"],
                    ["선택 슬라이드 복제", "⌘ / Ctrl + Shift + D"],
                    ["슬라이드 순서 이동 (축소판)", "⌘ / Ctrl + ↑ / ↓ (Shift: 처음 / 끝)"],
                    ["실행 취소", "⌘ / Ctrl + Z"],
                    ["다시 실행", "⇧ + ⌘ / Ctrl + Z"],
                    ["전체 개체 선택", "⌘ / Ctrl + A"],
                    ["복사 / 붙여넣기", "⌘ / Ctrl + C / V"],
                    ["개체 미세 이동", "방향키 (Shift: 10px)"],
                    ["텍스트 편집", "더블클릭 / Enter"],
                    ["글자 크게 / 작게", "⌘ / Ctrl + Shift + > / <"],
                    ["왼쪽 / 가운데 / 오른쪽 정렬", "⌘ / Ctrl + L / E / R"],
                    ["개체 15° 회전", "Alt + ← / →"],
                    ["맞춤 잠시 해제", "Alt + 끌기"],
                    ["처음부터 / 현재부터 발표", "F5 / Shift + F5"],
                    ["발표 중 이동 / 종료", "방향키 / Esc"],
                    ["발표 중 검은 화면", "B"],
                    ["발표 도구", "우클릭 / F1"],
                    ["발표 레이저 / 펜", "⌘ / Ctrl + L / P"],
                    ["발표 화살표 / 지우개", "⌘ / Ctrl + A / E"],
                    ["현재 슬라이드의 그리기 지우기", "E"],
                    ["발표 중 슬라이드 번호로 이동", "숫자 + Enter"],
                  ].map(([label, key]) => (
                    <div key={label}>
                      <span>{label}</span>
                      <kbd>{key}</kbd>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <>
                <div className="dialog-eyebrow">PRESENTATION IMPORT</div>
                <h2>가져오기 안내</h2>
                <p>이 파일에서 아래 항목은 지원 범위에 제한이 있습니다.</p>
                <ul className="warning-list">
                  {warnings.map((warning, i) => (
                    <li key={i}>{warning}</li>
                  ))}
                </ul>
                <button
                  className="button primary"
                  onClick={() => setModal(null)}
                >
                  닫기
                </button>
              </>
            )}
          </div>
        </div>
      )}
      {presenting && (
        <div
          className={`presentation-view ${androidRuntime ? "android-presentation" : ""} ${blackout || whiteout ? "blackout" : ""} ${whiteout ? "whiteout" : ""}`}
          ref={presentationView}
          tabIndex={-1}
          data-testid="presentation-view"
          data-zoom={androidRuntime ? androidPresentationZoom.zoom.toFixed(2) : undefined}
          role="region"
          aria-label={
            presentEnded
              ? "슬라이드 쇼 종료 안내"
              : `발표 슬라이드 ${presentIndex + 1} / ${deck.slides.length}`
          }
          onClick={() => {
            if (!androidRuntime && !presentationInk.current?.consumeClick()) movePresent(1);
          }}
          onContextMenu={(event) => {
            if (
              event.target instanceof Element &&
              event.target.closest(".present-notes, .presentation-tools")
            )
              return;
            event.preventDefault();
            if (androidRuntime) return;
            presentationInk.current?.openMenu(event.clientX, event.clientY);
          }}
        >
          {presentEnded && (
            <p className="presentation-end" data-testid="presentation-end">
              {androidRuntime ? "슬라이드 쇼가 끝났습니다. 종료 버튼을 눌러 돌아가세요." : "슬라이드 쇼가 끝났습니다. 클릭하거나 Esc 키를 눌러 종료하세요."}
            </p>
          )}
          <PresentationAudio slide={deck.slides[presentIndex]} index={presentIndex} paused={blackout||whiteout||androidBackgrounded} ended={presentEnded}>
          <PresentationInk
            deferredVideos={deferredVideos}
            ref={presentationInk}
            slide={deck.slides[presentIndex]}
            width={deck.width}
            height={deck.height}
            scale={Math.min(
              (androidRuntime ? androidPresentationSize.w : windowSize.w) / deck.width,
              (androidRuntime ? androidPresentationSize.h : windowSize.h - (presentNotes ? 160 : 0)) / deck.height,
            )}
            ended={presentEnded}
            blackout={blackout || whiteout}
            paused={androidBackgrounded}
            viewportTransform={androidRuntime ? androidPresentationZoom : undefined}
            onToolChange={androidRuntime ? setAndroidPresentationTool : undefined}
            onSlideLink={(slideId) => {
              const index = deck.slides.findIndex((s) => s.id === slideId);
              if (index >= 0) showPresentationSlide(index);
            }}
          />
          </PresentationAudio>
          {androidRuntime && <AndroidPresentationControls view={presentationView} ink={presentationInk}
            index={presentIndex} total={deck.slides.length} ended={presentEnded} onStep={movePresent}
            drawing={androidPresentationTool !== "arrow"} onZoom={setAndroidPresentationZoom}
            bounds={{ width: androidPresentationSize.w, height: androidPresentationSize.h, slideWidth: deck.width, slideHeight: deck.height }}
            onEnd={stopPresent}
            onBlack={() => { setWhiteout(false); setBlackout(value => !value); }} />}
          {presentNotes && !presentEnded && !androidRuntime && (
            <div className="present-notes" onClick={(e) => e.stopPropagation()}>
              <strong>발표자 노트</strong>
              <p>
                {deck.slides[presentIndex].notes ||
                  "이 슬라이드에 노트가 없습니다."}
              </p>
            </div>
          )}
        </div>
      )}
      {slideMenu && (
        <ObjectContextMenu
          x={slideMenu.x}
          y={slideMenu.y}
          label="슬라이드 편집"
          onClose={() => setSlideMenu(null)}
          actions={slideMenu.insertion ? [
            {
              icon: <Plus size={16} />,
              label: "새 슬라이드",
              run: () => { addSlide(); setSlideMenu(null); },
            },
            {
              icon: <ClipboardPaste size={16} />,
              label: "슬라이드 붙여넣기",
              disabled: !window.desktop?.readCopy && !clipboard.current.slides?.length && !clipboard.current.slide,
              run: () => { if (window.desktop?.readCopy) void pasteFromClipboard(); else pasteSelection(); setSlideMenu(null); },
            },
          ] : [
            {
              icon: <Copy size={16} />,
              label: `슬라이드 복제 (${selectedSlideIds.length})`,
              run: () => {
                duplicateCurrentSlide();
                setSlideMenu(null);
              },
            },
            {
              icon: <Copy size={16} />,
              label: "슬라이드 복사",
              run: () => {
                copySelection();
                setSlideMenu(null);
              },
            },
            {
              icon: <ClipboardPaste size={16} />,
              label: "슬라이드 붙여넣기",
              disabled: !window.desktop?.readCopy && !clipboard.current.slides?.length && !clipboard.current.slide,
              run: () => {
                if (window.desktop?.readCopy) void pasteFromClipboard(); else pasteSelection();
                setSlideMenu(null);
              },
            },
            {
              icon: <EyeOff size={16} />,
              label: deck.slides
                .filter((s) => selectedSlideIds.includes(s.id))
                .every((s) => s.hidden)
                ? "숨김 해제"
                : "슬라이드 숨기기",
              run: () => {
                const hidden = !deck.slides
                  .filter((s) => selectedSlideIds.includes(s.id))
                  .every((s) => s.hidden);
                commit((d) => ({
                  ...d,
                  slides: d.slides.map((s) =>
                    selectedSlideIds.includes(s.id) ? { ...s, hidden } : s,
                  ),
                }));
                setSlideMenu(null);
              },
            },
            {
              icon: <Trash2 size={16} />,
              label: "슬라이드 삭제",
              run: () => {
                removeSlide();
                setSlideMenu(null);
              },
            },
          ]}
        />
      )}
      {pendingInk && (
        <div className="modal-backdrop">
          <section
            className="dialog"
            role="dialog"
            aria-label="발표 판서 보관"
            aria-modal="true"
          >
            <h2>발표 중 그린 내용을 보관할까요?</h2>
            <p>펜과 형광펜을 편집 가능한 도형으로 슬라이드에 추가합니다.</p>
            <div className="dialog-actions">
              <button disabled={!!busy} onClick={() => setPendingInk(null)}>판서 버리기</button>
              <button
                className="primary"
                autoFocus
                disabled={!!busy}
                onClick={async () => {
                  if (!withinCapacity({
                    elements: Object.fromEntries(Object.entries(pendingInk).map(([id, strokes]) => [id, strokes.length])),
                  })) return;
                  // Keeping ink starts editing too. Preserve an earlier recovery
                  // document first and leave this dialog open if that fails.
                  if (androidReadOnly && !await enterAndroidEdit()) return;
                  commit((d) => ({
                    ...d,
                    slides: d.slides.map((s) => {
                      const strokes = pendingInk[s.id];
                      if (!strokes) return s;
                      const group = uid();
                      const elements = strokes.map((stroke) => {
                        const xs = stroke.points.map((p) => p[0]),
                          ys = stroke.points.map((p) => p[1]),
                          x = Math.min(...xs),
                          y = Math.min(...ys),
                          width = Math.max(1, Math.max(...xs) - x),
                          height = Math.max(1, Math.max(...ys) - y);
                        return element("shape", {
                          shape: "custom",
                          groups: [group],
                          x,
                          y,
                          width,
                          height,
                          opacity: stroke.opacity ?? 1,
                          fill: "transparent",
                          stroke: stroke.color,
                          strokeCap: "round",
                          strokeWidth: stroke.width,
                          paths: [
                            {
                              d: stroke.points
                                .map(
                                  (p, i) =>
                                    `${i ? "L" : "M"} ${p[0] - x} ${p[1] - y}`,
                                )
                                .join(" "),
                              width,
                              height,
                              fill: false,
                              stroke: true,
                            },
                          ],
                        });
                      });
                      return { ...s, elements: [...s.elements, ...elements] };
                    }),
                  }));
                  setPendingInk(null);
                }}
              >
                슬라이드에 보관
              </button>
            </div>
          </section>
        </div>
      )}
      <div className="print-deck">
        <style>{`@media print { @page { size: ${deck.width / 96}in ${deck.height / 96}in; margin: 0; } }`}</style>
        {printRendering && deck.slides.filter(s => includeHidden || !s.hidden).map((s) => (
          <div
            className="print-slide"
            key={s.id}
            style={{ width: deck.width, height: deck.height }}
          >
            <SlideVisual slide={s} width={deck.width} height={deck.height} />
          </div>
        ))}
      </div>
    </>
  );
}
