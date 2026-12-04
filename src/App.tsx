import { useEffect, useRef, useState } from "react";
import type { PointerEvent, WheelEvent } from "react";

import {
  ArrowLeftRight, ArrowUpDown, Circle, Download, Eraser,
  HardDrive, Layers3, Lasso, MousePointer2, PenTool,
  Pencil, Redo2, RotateCcw, Scan, Square, Type,
  Undo2, Trash2, WandSparkles,
  ChevronUp,
  ChevronDown,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Pipette,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Grid3X3,
  Languages,
  Settings,
} from "lucide-react";

import type { LucideIcon } from "lucide-react";

import "./App.css";
import { eraseFreehandShape } from "./editor/eraser";

import ColorEditor from "./components/ColorEditor";
import VideoStudio from "./components/VideoStudio";
import { exportDocumentImage } from "./editor/export";
import type { ExportFormat } from "./editor/export";

import { useEditorStore } from "./editor/store";
import { applyInterfaceLanguage, LANGUAGES, type LanguageCode } from "./editor/i18n";

import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  COLOR_PALETTE,
  type CanvasShape,
  type EditorTool,
  type Point,
  type BrushType,
} from "./editor/types";

import {
  loadLocalDocument,
  saveLocalDocument,
} from "./storage/localProject";

type Bounds = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type ResizeHandle =
  | "nw" | "n" | "ne"
  | "w" | "e"
  | "sw" | "s" | "se";

type Interaction =
  | { kind: "move"; start: Point; originalShapes: CanvasShape[]; ids: string[] }
  | { kind: "resize"; start: Point; handle: ResizeHandle; bounds: Bounds; originalShapes: CanvasShape[]; ids: string[] }
  | { kind: "rotate"; startAngle: number; center: Point; originalShapes: CanvasShape[]; ids: string[] }
  | { kind: "warp"; start: Point; shapeId: string; originalShapes: CanvasShape[]; ids: string[] };

type SelectionGesture = {
  kind: "marquee" | "lasso";
  start: Point;
  points: Point[];
};

const tools: {
  id: EditorTool;
  label: string;
  icon: LucideIcon;
  shortcut: string;
}[] = [
  { id: "select", label: "Free Transform", icon: MousePointer2, shortcut: "V" },
  { id: "marquee", label: "Marquee Select", icon: Scan, shortcut: "M" },
  { id: "lasso", label: "Lasso Select", icon: Lasso, shortcut: "L" },
  { id: "magic-wand", label: "Magic Wand", icon: WandSparkles, shortcut: "G" },
  { id: "eyedropper", label: "Eyedropper", icon: Pipette, shortcut: "I" },
  { id: "rectangle", label: "Rectangle", icon: Square, shortcut: "R" },
  { id: "ellipse", label: "Ellipse", icon: Circle, shortcut: "O" },
  { id: "freehand", label: "Freehand Brush", icon: Pencil, shortcut: "P" },
  { id: "eraser", label: "Eraser", icon: Eraser, shortcut: "E" },
  { id: "warp", label: "Warp Brush", icon: PenTool, shortcut: "W" },
  { id: "text", label: "Text", icon: Type, shortcut: "T" },
];

const UI_SCALE_PRESETS = [
  { value: 0.85, label: "Compact — 85%" },
  { value: 0.9, label: "Small — 90%" },
  { value: 1, label: "Default — 100%" },
  { value: 1.15, label: "Large — 115%" },
  { value: 1.3, label: "Extra Large — 130%" },
  { value: 1.45, label: "4K Comfortable — 145%" },
] as const;

const APP_THEMES = [
  { id: "midnight", label: "Midnight", kind: "Solid", swatch: "linear-gradient(135deg, #10131d 0 70%, #8797ff 70%)" },
  { id: "sapphire", label: "Sapphire", kind: "Solid", swatch: "linear-gradient(135deg, #0e1726 0 70%, #69b9ff 70%)" },
  { id: "amethyst", label: "Amethyst", kind: "Solid", swatch: "linear-gradient(135deg, #160f22 0 70%, #c08aff 70%)" },
  { id: "emerald", label: "Emerald", kind: "Solid", swatch: "linear-gradient(135deg, #0e1917 0 70%, #62d6a5 70%)" },
  { id: "rose", label: "Rose", kind: "Solid", swatch: "linear-gradient(135deg, #1c111b 0 70%, #ff8fc7 70%)" },
  { id: "amber", label: "Amber", kind: "Solid", swatch: "linear-gradient(135deg, #1b1710 0 70%, #f3bb62 70%)" },
  { id: "graphite", label: "Graphite", kind: "Solid", swatch: "linear-gradient(135deg, #14171b 0 70%, #a4c8eb 70%)" },
  { id: "aurora", label: "Aurora", kind: "Gradient", swatch: "linear-gradient(120deg, #25204c, #147b78, #75d7b4)" },
  { id: "sunset", label: "Sunset", kind: "Gradient", swatch: "linear-gradient(120deg, #542444, #b44d52, #ed9b52)" },
  { id: "ocean", label: "Ocean Glow", kind: "Gradient", swatch: "linear-gradient(120deg, #102b50, #126b85, #50c8c0)" },
  { id: "neon", label: "Neon", kind: "Gradient", swatch: "linear-gradient(120deg, #28123f, #a12e78, #287ac2)" },
  { id: "classic", label: "Classic B&W", kind: "Solid", swatch: "linear-gradient(135deg, #101010 0 50%, #ffffff 50%)" }
] as const;

type AppTheme = (typeof APP_THEMES)[number]["id"] | "classic-inverted";

const HANDLE_SIZE = 10;
const MIN_SHAPE_SIZE = 2;

const brushPresets: {
  id: BrushType;
  label: string;
  description: string;
}[] = [
  { id: "pen", label: "Pen", description: "Clean solid stroke" },
  { id: "pencil", label: "Pencil", description: "Fine soft stroke" },
  { id: "marker", label: "Marker", description: "Thick opaque stroke" },
  { id: "highlighter", label: "Highlighter", description: "Transparent overlay" },
  { id: "airbrush", label: "Airbrush", description: "Soft blurred stroke" },
];

function getBrushAppearance(brush?: BrushType) {
  switch (brush ?? "pen") {
    case "pencil":
      return {
        widthMultiplier: 0.7,
        opacity: 0.85,
        filter: undefined,
        blendMode: undefined as "multiply" | undefined,
      };

    case "marker":
      return {
        widthMultiplier: 2.2,
        opacity: 0.8,
        filter: undefined,
        blendMode: undefined as "multiply" | undefined,
      };

    case "highlighter":
      return {
        widthMultiplier: 4,
        opacity: 0.28,
        filter: undefined,
        blendMode: "multiply" as const,
      };

    case "airbrush":
      return {
        widthMultiplier: 3,
        opacity: 0.3,
        filter: "url(#katz-studio-airbrush)",
        blendMode: undefined as "multiply" | undefined,
      };

    default:
      return {
        widthMultiplier: 1,
        opacity: 1,
        filter: undefined,
        blendMode: undefined as "multiply" | undefined,
      };
  }
}

function getSvgPoint(
  event: { clientX: number; clientY: number },
  svg: SVGSVGElement
): Point {
  const matrix = svg.getScreenCTM();

  if (!matrix) {
    return { x: 0, y: 0 };
  }

  const point = svg.createSVGPoint();

  point.x = event.clientX;
  point.y = event.clientY;

  const transformed = point.matrixTransform(matrix.inverse());

  return {
    x: Math.max(0, Math.min(CANVAS_WIDTH, transformed.x)),
    y: Math.max(0, Math.min(CANVAS_HEIGHT, transformed.y)),
  };
}

function getSelectionBounds(shapes: CanvasShape[]): Bounds | null {
  if (shapes.length === 0) return null;

  const left = Math.min(...shapes.map((s) => s.x));
  const top = Math.min(...shapes.map((s) => s.y));

  const right = Math.max(...shapes.map((s) => s.x + s.width));
  const bottom = Math.max(...shapes.map((s) => s.y + s.height));

  return {
    x: left,
    y: top,
    width: Math.max(1, right - left),
    height: Math.max(1, bottom - top),
  };
}

function pointInPolygon(point: Point, polygon: Point[]): boolean {
  let inside = false;

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];

    const crosses =
      (a.y > point.y) !== (b.y > point.y) &&
      point.x < ((b.x - a.x) * (point.y - a.y)) /
        (b.y - a.y || 0.000001) + a.x;

    if (crosses) inside = !inside;
  }

  return inside;
}

function shapeIntersectsBounds(shape: CanvasShape, bounds: Bounds): boolean {
  return (
    shape.x <= bounds.x + bounds.width &&
    shape.x + shape.width >= bounds.x &&
    shape.y <= bounds.y + bounds.height &&
    shape.y + shape.height >= bounds.y
  );
}

function resizeBounds(
  bounds: Bounds,
  handle: ResizeHandle,
  dx: number,
  dy: number,
  keepAspect: boolean
): Bounds {
  let left = bounds.x;
  let top = bounds.y;
  let right = bounds.x + bounds.width;
  let bottom = bounds.y + bounds.height;

  if (handle.includes("w")) {
    left = Math.min(right - MIN_SHAPE_SIZE, left + dx);
  }

  if (handle.includes("e")) {
    right = Math.max(left + MIN_SHAPE_SIZE, right + dx);
  }

  if (handle.includes("n")) {
    top = Math.min(bottom - MIN_SHAPE_SIZE, top + dy);
  }

  if (handle.includes("s")) {
    bottom = Math.max(top + MIN_SHAPE_SIZE, bottom + dy);
  }

  if (keepAspect) {
    const ratio = bounds.width / Math.max(bounds.height, 1);

    let width = right - left;
    let height = bottom - top;

    const horizontal = handle.includes("w") || handle.includes("e");
    const vertical = handle.includes("n") || handle.includes("s");

    if (horizontal && vertical) {
      const widthChange = Math.abs(width / bounds.width - 1);
      const heightChange = Math.abs(height / bounds.height - 1);

      if (widthChange >= heightChange) {
        height = width / ratio;
      } else {
        width = height * ratio;
      }

      if (handle.includes("w")) left = right - width;
      else right = left + width;

      if (handle.includes("n")) top = bottom - height;
      else bottom = top + height;
    } else if (horizontal) {
      height = width / ratio;
      const center = bounds.y + bounds.height / 2;
      top = center - height / 2;
      bottom = center + height / 2;
    } else if (vertical) {
      width = height * ratio;
      const center = bounds.x + bounds.width / 2;
      left = center - width / 2;
      right = center + width / 2;
    }
  }

  return {
    x: left,
    y: top,
    width: Math.max(MIN_SHAPE_SIZE, right - left),
    height: Math.max(MIN_SHAPE_SIZE, bottom - top),
  };
}

function transformSelectedShapes(
  original: CanvasShape[],
  ids: string[],
  oldBounds: Bounds,
  newBounds: Bounds
): CanvasShape[] {
  const idSet = new Set(ids);

  const scaleX = newBounds.width / oldBounds.width;
  const scaleY = newBounds.height / oldBounds.height;

  return original.map((shape) => {
    if (!idSet.has(shape.id)) return shape;

    return {
      ...shape,

      x: newBounds.x + (shape.x - oldBounds.x) * scaleX,
      y: newBounds.y + (shape.y - oldBounds.y) * scaleY,

      width: shape.width * scaleX,
      height: shape.height * scaleY,

      fontSize: shape.fontSize
        ? Math.max(
            4,
            shape.fontSize * Math.sqrt(scaleX * scaleY)
          )
        : undefined,
    };
  });
}

function createFreehandShape(
  points: Point[],
  stroke: string,
  strokeWidth: number,
  brushType: BrushType
): CanvasShape {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);

  const minX = Math.min(...xs);
  const minY = Math.min(...ys);

  const width = Math.max(1, Math.max(...xs) - minX);
  const height = Math.max(1, Math.max(...ys) - minY);

  return {
    id: crypto.randomUUID(),
    type: "freehand",

    x: minX,
    y: minY,
    width,
    height,

    fill: "none",
    stroke,
    strokeWidth,
    brushType,

    points: points.map((point) => ({
      x: (point.x - minX) / width,
      y: (point.y - minY) / height,
    })),
  };
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function createSvgDocument(shapes: CanvasShape[]): string {
  const elements = shapes.map((shape) => {
    const rotation = shape.rotation ?? 0;

    const transform = rotation
      ? ` transform="rotate(${rotation} ${shape.x + shape.width / 2} ${shape.y + shape.height / 2})"`
      : "";

    const common = `stroke="${escapeXml(shape.stroke)}" stroke-width="${shape.strokeWidth}"`;

    if (shape.type === "rect") {
      return `<rect x="${shape.x}" y="${shape.y}" width="${shape.width}" height="${shape.height}" fill="${shape.fill}" ${common}${transform} />`;
    }

    if (shape.type === "ellipse") {
      return `<ellipse cx="${shape.x + shape.width / 2}" cy="${shape.y + shape.height / 2}" rx="${shape.width / 2}" ry="${shape.height / 2}" fill="${shape.fill}" ${common}${transform} />`;
    }

    if (shape.type === "freehand") {
      const points = (shape.points ?? [])
        .map((point) => `${point.x * shape.width},${point.y * shape.height}`)
        .join(" ");

      const brush = getBrushAppearance(shape.brushType);

      const filter = brush.filter
        ? ` filter="${brush.filter}"`
        : "";

      const blend = brush.blendMode
        ? ` style="mix-blend-mode:${brush.blendMode}"`
        : "";

      return `<polyline points="${points}" fill="none" stroke="${escapeXml(shape.stroke)}" stroke-width="${shape.strokeWidth * brush.widthMultiplier}" stroke-opacity="${brush.opacity}" stroke-linecap="round" stroke-linejoin="round"${filter}${blend} transform="translate(${shape.x} ${shape.y})${rotation ? ` rotate(${rotation} ${shape.width / 2} ${shape.height / 2})` : ""}" />`;
    }

    return `<text x="${shape.x}" y="${shape.y + (shape.fontSize ?? 32)}" font-family="Arial, sans-serif" font-size="${shape.fontSize ?? 32}" fill="${shape.fill}" transform="${rotation ? `rotate(${rotation} ${shape.x + shape.width / 2} ${shape.y + shape.height / 2})` : ""}">${escapeXml(shape.text ?? "Text")}</text>`;
  }).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg"
     width="${CANVAS_WIDTH}"
     height="${CANVAS_HEIGHT}"
     viewBox="0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}">
<defs>
  <filter id="katz-studio-airbrush">
    <feGaussianBlur stdDeviation="2.5" />
  </filter>
</defs>
${elements}
</svg>`;
}

function downloadSvg(shapes: CanvasShape[]) {
  const blob = new Blob(
    [createSvgDocument(shapes)],
    { type: "image/svg+xml;charset=utf-8" }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "katz-studio-design.svg";
  link.click();

  URL.revokeObjectURL(url);
}

function App() {
  const legacyStoragePrefix = ["kite", "canvas"].join("");
  const [workspaceMode, setWorkspaceMode] = useState<"drawing" | "animating" | "video">(() => {
    try {
      const saved =
        window.localStorage.getItem("katz-studio.workspaceMode") ??
        window.localStorage.getItem(`${legacyStoragePrefix}.workspaceMode`);
      return saved === "animating" || saved === "video" ? saved : "drawing";
    } catch { return "drawing"; }
  });

  useEffect(() => {
    try { window.localStorage.setItem("katz-studio.workspaceMode", workspaceMode); }
    catch { /* Local storage unavailable; keep the current session working. */ }
  }, [workspaceMode]);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [appTheme, setAppTheme] = useState<AppTheme>(() => {
    try {
      const saved = window.localStorage.getItem("katz-studio.theme");
      return saved === "classic-inverted" ||
        APP_THEMES.some(item => item.id === saved)
        ? saved as AppTheme
        : "midnight";
    } catch {
      return "midnight";
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem("katz-studio.theme", appTheme);
    } catch {
      // Keep the selected theme for this session.
    }
  }, [appTheme]);
  const [language, setLanguage] = useState<LanguageCode>(() => {
    try {
      const saved =
        window.localStorage.getItem("katz-studio.language") ??
        window.localStorage.getItem(`${legacyStoragePrefix}.language`);
      return LANGUAGES.some((item) => item.code === saved)
        ? saved as LanguageCode : "en";
    } catch { return "en"; }
  });

  useEffect(() => {
    const root = document.querySelector(".app-shell");
    if (!root) return;
    return applyInterfaceLanguage(root, language);
  }, [language]);

  useEffect(() => {
    try { window.localStorage.setItem("katz-studio.language", language); }
    catch { /* local storage may be unavailable */ }
  }, [language]);

  const [uiScale, setUiScale] = useState<number>(() => {
    try {
      const saved =
        window.localStorage.getItem("katz-studio.uiScale") ??
        window.localStorage.getItem(`${legacyStoragePrefix}.uiScale`);
      const parsed = saved === null ? 1 : Number(saved);

      return UI_SCALE_PRESETS.some(item => item.value === parsed)
        ? parsed
        : 1;
    } catch {
      return 1;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem("katz-studio.uiScale", String(uiScale));
    } catch {
      // Keep the selected scale for the current session.
    }
  }, [uiScale]);
  const history = useEditorStore((state) => state.history);
  const historyIndex = useEditorStore((state) => state.historyIndex);

  const shapes = history[historyIndex] ?? [];

  const selectedIds = useEditorStore((state) => state.selectedIds);
  const activeTool = useEditorStore((state) => state.activeTool);

  const fillColor = useEditorStore((state) => state.fillColor);
  const strokeColor = useEditorStore((state) => state.strokeColor);
  const strokeWidth = useEditorStore((state) => state.strokeWidth);
  const brushType = useEditorStore((state) => state.brushType);

  const setBrushType = useEditorStore((state) => state.setBrushType);
  const setActiveTool = useEditorStore((state) => state.setActiveTool);
  const setSelectedIds = useEditorStore((state) => state.setSelectedIds);

  const setFillColor = useEditorStore((state) => state.setFillColor);
  const setStrokeColor = useEditorStore((state) => state.setStrokeColor);
  const setStrokeWidth = useEditorStore((state) => state.setStrokeWidth);
  const resetSettings = useEditorStore((state) => state.resetSettings);

  const commitShapes = useEditorStore((state) => state.commitShapes);
  const patchShapes = useEditorStore((state) => state.patchShapes);
  const replaceDocument = useEditorStore((state) => state.replaceDocument);

  const undo = useEditorStore((state) => state.undo);
  const redo = useEditorStore((state) => state.redo);

  const svgRef = useRef<SVGSVGElement>(null);

  const interactionRef = useRef<Interaction | null>(null);
  const previewRef = useRef<CanvasShape[] | null>(null);

  const draftRef = useRef<CanvasShape | null>(null);
  const freehandRef = useRef<Point[] | null>(null);

  const [previewShapes, setPreviewShapes] =
    useState<CanvasShape[] | null>(null);

  const [draftShape, setDraftShape] =
    useState<CanvasShape | null>(null);

  const [freehandPoints, setFreehandPoints] =
    useState<Point[]>([]);

  const [selectionGesture, setSelectionGesture] =
    useState<SelectionGesture | null>(null);

  const selectionGestureRef = useRef<SelectionGesture | null>(null);
  const eraserTouchedRef = useRef<Set<string>>(new Set());
  const eraserTrailRef = useRef<Point[]>([]);
  const eraserChangedRef = useRef(false);
  const eraserActiveRef = useRef(false);

  const [ready, setReady] = useState(false);
  const [saveStatus, setSaveStatus] = useState("Loading...");

  const [colorTarget, setColorTarget] = useState<"fill" | "stroke">("fill");

  const [viewport, setViewport] = useState({
    x: 0,
    y: 0,
    zoom: 1,
  });

  const [gridVisible, setGridVisible] = useState(false);
  const [snapToGrid, setSnapToGrid] = useState(false);
  const [gridSize, setGridSize] = useState(20);

  const spacePressedRef = useRef(false);

  const panRef = useRef<{
    pointerId: number;
    clientX: number;
    clientY: number;
    originX: number;
    originY: number;
    worldPerPixelX: number;
    worldPerPixelY: number;
  } | null>(null);

  const clipboardRef = useRef<CanvasShape[]>([]);
  const [eraserSize, setEraserSize] = useState(24);
  const [exportFormat, setExportFormat] =
    useState<ExportFormat | "svg">("svg");

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");

  const displayShapes = previewShapes ?? shapes;

  const selectedShapes = displayShapes.filter((shape) =>
    selectedIds.includes(shape.id)
  );

  const selectedShape =
    selectedIds.length === 1
      ? shapes.find((shape) => shape.id === selectedIds[0])
      : undefined;

  const selectedFillColor =
    selectedShape?.fill?.startsWith("#") ? selectedShape.fill : fillColor;

  const selectedStrokeColor =
    selectedShape?.stroke?.startsWith("#") ? selectedShape.stroke : strokeColor;

  const selectionBounds = getSelectionBounds(
    selectedShapes.filter(
      (shape) => shape.visible !== false && !shape.locked
    )
  );

  const canUndo = historyIndex > 0;
  const canRedo = historyIndex < history.length - 1;

  function updatePreview(next: CanvasShape[]) {
    previewRef.current = next;
    setPreviewShapes(next);
  }

  function updateDraft(next: CanvasShape | null) {
    draftRef.current = next;
    setDraftShape(next);
  }

  // Freehand editing naturally uses the stroke/brush color target.
  useEffect(() => {
    if (activeTool === "freehand") {
      setColorTarget("stroke");
    }
  }, [activeTool]);

  useEffect(() => {
    function handleCanvasKeyUp(event: KeyboardEvent) {
      if (event.code === "Space") {
        spacePressedRef.current = false;
      }
    }

    window.addEventListener("keyup", handleCanvasKeyUp);

    return () => {
      window.removeEventListener("keyup", handleCanvasKeyUp);
      spacePressedRef.current = false;
    };
  }, []);

  // Restore locally saved document.
  useEffect(() => {
    let active = true;

    loadLocalDocument()
      .then((saved) => {
        if (!active) return;

        if (saved !== null) {
          replaceDocument(saved);
        }

        setSaveStatus("Saved locally");
      })
      .catch((error: unknown) => {
        console.error("Could not load local project:", error);

        if (active) {
          setSaveStatus("Storage unavailable");
        }
      })
      .finally(() => {
        if (active) setReady(true);
      });

    return () => {
      active = false;
    };
  }, [replaceDocument]);

  // Autosave committed document changes.
  useEffect(() => {
    if (!ready) return;

    setSaveStatus("Saving...");

    const timeout = window.setTimeout(() => {
      saveLocalDocument(shapes)
        .then(() => setSaveStatus("Saved locally"))
        .catch((error: unknown) => {
          console.error(error);
          setSaveStatus("Save failed");
        });
    }, 400);

    return () => window.clearTimeout(timeout);
  }, [shapes, ready]);

  // Keyboard shortcuts.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;

      if (
        target?.closest("input, textarea, select, [contenteditable=true]")
      ) {
        return;
      }

      if (event.code === "Space") {
        event.preventDefault();
        spacePressedRef.current = true;
        return;
      }

      const key = event.key.toLowerCase();
      const modifier = event.ctrlKey || event.metaKey;

      if (modifier && key === "z") {
        event.preventDefault();

        if (event.shiftKey) redo();
        else undo();

        return;
      }

      if (modifier && key === "y") {
        event.preventDefault();
        redo();
        return;
      }

      if (modifier && key === "a") {
        event.preventDefault();
        setSelectedIds(shapes.map((shape) => shape.id));
        setActiveTool("select");
        return;
      }

      if (modifier && key === "c" && selectedIds.length > 0) {
        clipboardRef.current = shapes
          .filter((shape) =>
            selectedIds.includes(shape.id) &&
            !shape.locked &&
            shape.visible !== false
          )
          .map((shape) => ({
            ...shape,
            points: shape.points?.map((point) => ({ ...point })),
          }));

        event.preventDefault();
        return;
      }

      if (
        modifier &&
        (key === "v" || key === "d")
      ) {
        const source = key === "d"
          ? shapes.filter((shape) =>
              selectedIds.includes(shape.id) &&
              !shape.locked &&
              shape.visible !== false
            )
          : clipboardRef.current;

        if (source.length > 0) {
          const copies = source.map((shape) => ({
            ...shape,
            id: crypto.randomUUID(),
            name: shape.name ? `${shape.name} copy` : undefined,
            x: shape.x + 20,
            y: shape.y + 20,
            points: shape.points?.map((point) => ({ ...point })),
          }));

          commitShapes([...shapes, ...copies]);
          setSelectedIds(copies.map((shape) => shape.id));
        }

        event.preventDefault();
        return;
      }

      if (
        (key === "delete" || key === "backspace") &&
        selectedIds.length > 0
      ) {
        event.preventDefault();

        const idSet = new Set(selectedIds);

        commitShapes(
          shapes.filter(
            (shape) => !idSet.has(shape.id) || shape.locked
          )
        );

        setSelectedIds(
          selectedIds.filter((id) =>
            shapes.some((shape) => shape.id === id && shape.locked)
          )
        );
        return;
      }

      if (
        !modifier &&
        !event.altKey &&
        ["v", "m", "l", "g", "i", "r", "o", "p", "e", "w", "t"].includes(key)
      ) {
        const tool = tools.find(
          (item) => item.shortcut.toLowerCase() === key
        );

        if (tool) setActiveTool(tool.id);

        return;
      }

      const directions: Record<string, Point> = {
        arrowup: { x: 0, y: -1 },
        arrowdown: { x: 0, y: 1 },
        arrowleft: { x: -1, y: 0 },
        arrowright: { x: 1, y: 0 },
      };

      if (directions[key] && selectedIds.length > 0) {
        event.preventDefault();

        const distance = event.shiftKey ? 10 : 1;
        const direction = directions[key];
        const idSet = new Set(selectedIds);

        commitShapes(
          shapes.map((shape) =>
            idSet.has(shape.id)
              ? {
                  ...shape,
                  x: shape.x + direction.x * distance,
                  y: shape.y + direction.y * distance,
                }
              : shape
          )
        );
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [
    shapes,
    selectedIds,
    undo,
    redo,
    commitShapes,
    setSelectedIds,
    setActiveTool,
  ]);

  function applyPatch(patch: Partial<CanvasShape>) {
    const editableIds = selectedIds.filter((id) => {
      const shape = shapes.find((item) => item.id === id);
      return shape && !shape.locked && shape.visible !== false;
    });

    if (editableIds.length > 0) {
      patchShapes(editableIds, patch);
    }
  }

  function handleFillChange(color: string) {
    setFillColor(color);
    applyPatch({ fill: color });
  }

  function handleStrokeChange(color: string) {
    setStrokeColor(color);
    applyPatch({ stroke: color });
  }

  function handleStrokeWidthChange(width: number) {
    if (!Number.isFinite(width) || width < 0 || width > 80) {
      return;
    }

    setStrokeWidth(width);
    applyPatch({ strokeWidth: width });
  }

  // Start moving a selected object.
  function eraseAt(point: Point) {
    const radius = eraserSize / 2;

    for (const shape of shapes) {
      // Freehand shapes are handled by geometric path splitting.
      if (
        shape.type === "freehand" ||
        shape.locked ||
        shape.visible === false
      ) {
        continue;
      }

      // Other objects retain whole-object erasing.
      const margin = radius + shape.strokeWidth / 2;

      if (
        point.x >= shape.x - margin &&
        point.x <= shape.x + shape.width + margin &&
        point.y >= shape.y - margin &&
        point.y <= shape.y + shape.height + margin
      ) {
        eraserTouchedRef.current.add(shape.id);
      }
    }
  }

  function updateEraserPreview() {
    const trail = eraserTrailRef.current;
    const touched = eraserTouchedRef.current;

    const nextShapes: CanvasShape[] = [];
    let changed = touched.size > 0;

    for (const shape of shapes) {
      // Remove touched non-freehand objects.
      if (touched.has(shape.id)) {
        continue;
      }

      if (
        shape.type === "freehand" &&
        !shape.locked &&
        shape.visible !== false
      ) {
        // Recalculate from the original committed document
        // using the complete pointer trail.
        const result = eraseFreehandShape(
          shape,
          trail,
          eraserSize / 2
        );

        if (result.changed) {
          changed = true;
          nextShapes.push(...result.fragments);
        } else {
          nextShapes.push(shape);
        }
      } else {
        nextShapes.push(shape);
      }
    }

    eraserChangedRef.current = changed;

    // Updating previewShapes makes the erasure visible immediately.
    updatePreview(changed ? nextShapes : shapes);
  }

  function handleShapePointerDown(
    event: PointerEvent<SVGGElement>,
    shape: CanvasShape
  ) {
    if (activeTool === "eyedropper") {
      event.stopPropagation();

      const sampled =
        colorTarget === "fill" && shape.fill.startsWith("#")
          ? shape.fill
          : shape.stroke.startsWith("#")
            ? shape.stroke
            : shape.fill;

      if (sampled.startsWith("#")) {
        if (colorTarget === "fill") handleFillChange(sampled);
        else handleStrokeChange(sampled);
      }

      return;
    }


    if (shape.locked || shape.visible === false) {
      if (activeTool === "select") {
        event.stopPropagation();
        setSelectedIds([shape.id]);
      }
      return;
    }

    if (activeTool === "magic-wand") {
      event.stopPropagation();

      const useFill = shape.fill !== "none";
      const target = (useFill ? shape.fill : shape.stroke).toLowerCase();

      const matching = shapes
        .filter((item) => {
          if (item.locked || item.visible === false) return false;
          const candidate = useFill ? item.fill : item.stroke;
          return candidate.toLowerCase() === target;
        })
        .map((item) => item.id);

      setSelectedIds(matching);
      return;
    }

    if (activeTool === "eraser") {
      eraserTouchedRef.current.add(shape.id);
      return;
    }

    if (activeTool === "warp") {
      event.stopPropagation();

      if (shape.type !== "freehand" || !svgRef.current) {
        setSelectedIds([shape.id]);
        return;
      }

      setSelectedIds([shape.id]);
      interactionRef.current = {
        kind: "warp",
        start: getSvgPoint(event, svgRef.current),
        shapeId: shape.id,
        originalShapes: shapes,
        ids: [shape.id],
      };

      updatePreview(shapes);
      svgRef.current.setPointerCapture(event.pointerId);
      return;
    }

    if (activeTool !== "select") return;

    event.stopPropagation();

    if (event.shiftKey) {
      const next = selectedIds.includes(shape.id)
        ? selectedIds.filter((id) => id !== shape.id)
        : [...selectedIds, shape.id];

      setSelectedIds(next);
      return;
    }

    const ids = selectedIds.includes(shape.id)
      ? selectedIds.filter((id) => {
          const item = shapes.find((candidate) => candidate.id === id);
          return item && !item.locked && item.visible !== false;
        })
      : [shape.id];

    if (ids.length === 0) return;

    setSelectedIds(ids);

    if (!svgRef.current) return;

    interactionRef.current = {
      kind: "move",
      start: getSvgPoint(event, svgRef.current),
      originalShapes: shapes,
      ids,
    };

    updatePreview(shapes);

    svgRef.current.setPointerCapture(event.pointerId);
  }

  function startResize(
    event: PointerEvent<SVGRectElement>,
    handle: ResizeHandle
  ) {
    event.stopPropagation();
    event.preventDefault();

    if (!selectionBounds || !svgRef.current) return;

    const ids = selectedIds.filter((id) => {
      const shape = shapes.find((item) => item.id === id);
      return shape && !shape.locked && shape.visible !== false;
    });

    if (ids.length === 0) return;

    interactionRef.current = {
      kind: "resize",
      start: getSvgPoint(event, svgRef.current),
      handle,
      bounds: selectionBounds,
      originalShapes: shapes,
      ids,
    };

    updatePreview(shapes);

    svgRef.current.setPointerCapture(event.pointerId);
  }

  function startRotation(
    event: PointerEvent<SVGCircleElement>
  ) {
    event.stopPropagation();
    event.preventDefault();

    if (!selectionBounds || !svgRef.current) return;

    const center = {
      x: selectionBounds.x + selectionBounds.width / 2,
      y: selectionBounds.y + selectionBounds.height / 2,
    };

    const point = getSvgPoint(event, svgRef.current);

    const ids = selectedIds.filter((id) => {
      const shape = shapes.find((item) => item.id === id);
      return shape && !shape.locked && shape.visible !== false;
    });

    if (ids.length === 0) return;

    interactionRef.current = {
      kind: "rotate",
      center,
      startAngle: Math.atan2(
        point.y - center.y,
        point.x - center.x
      ),
      originalShapes: shapes,
      ids,
    };

    updatePreview(shapes);

    svgRef.current.setPointerCapture(event.pointerId);
  }

  function handleCanvasPointerDown(
    event: PointerEvent<SVGSVGElement>
  ) {
    if (event.button !== 0 || !svgRef.current) return;

    const rawPoint = getSvgPoint(event, svgRef.current);

    const point =
      snapToGrid &&
      ["rectangle", "ellipse", "freehand", "text"].includes(activeTool)
        ? snapDocumentPoint(rawPoint)
        : rawPoint;

    if (activeTool === "marquee" || activeTool === "lasso") {
      event.preventDefault();

      const gesture: SelectionGesture = {
        kind: activeTool,
        start: point,
        points: [point],
      };

      selectionGestureRef.current = gesture;
      setSelectionGesture(gesture);
      svgRef.current.setPointerCapture(event.pointerId);
      return;
    }

    if (activeTool === "eraser") {
      event.preventDefault();

      eraserActiveRef.current = true;
      eraserTouchedRef.current = new Set();
      eraserTrailRef.current = [point];
      eraserChangedRef.current = false;

      eraseAt(point);
      updateEraserPreview();

      svgRef.current.setPointerCapture(event.pointerId);
      return;
    }

    if (activeTool === "magic-wand" || activeTool === "warp") return;

    if (activeTool === "select") {
      if (event.target === event.currentTarget) {
        setSelectedIds([]);
      }

      return;
    }

    event.preventDefault();

    if (activeTool === "text") {
      const textShape: CanvasShape = {
        id: crypto.randomUUID(),
        type: "text",
        x: point.x,
        y: point.y,
        width: 180,
        height: 48,
        fill: fillColor,
        stroke: "none",
        strokeWidth: 0,
        text: "Text",
        fontSize: 32,
      };

      commitShapes([...shapes, textShape]);
      setSelectedIds([textShape.id]);

      return;
    }

    if (activeTool === "freehand") {
      const points = [point];

      freehandRef.current = points;
      setFreehandPoints(points);
    } else {
      updateDraft({
        id: crypto.randomUUID(),
        type: activeTool === "rectangle" ? "rect" : "ellipse",
        x: point.x,
        y: point.y,
        width: 0,
        height: 0,
        fill: fillColor,
        stroke: strokeColor,
        strokeWidth,
      });
    }

    svgRef.current.setPointerCapture(event.pointerId);
  }

  function handleCanvasPointerMove(
    event: PointerEvent<SVGSVGElement>
  ) {
    if (!svgRef.current) return;

    const rawPoint = getSvgPoint(event, svgRef.current);

    const point =
      snapToGrid &&
      ["rectangle", "ellipse", "freehand"].includes(activeTool)
        ? snapDocumentPoint(rawPoint)
        : rawPoint;

    const gesture = selectionGestureRef.current;

    if (gesture) {
      const next: SelectionGesture = {
        ...gesture,
        points: gesture.kind === "lasso"
          ? [...gesture.points, point]
          : [gesture.start, point],
      };

      selectionGestureRef.current = next;
      setSelectionGesture(next);
      return;
    }

    if (eraserActiveRef.current) {
      const trail = eraserTrailRef.current;
      const last = trail[trail.length - 1];

      if (
        !last ||
        Math.hypot(point.x - last.x, point.y - last.y) >= 0.5
      ) {
        trail.push(point);
      }

      eraseAt(point);
      updateEraserPreview();
      return;
    }

    const interaction = interactionRef.current;

    if (interaction) {
      if (interaction.kind === "move") {
        const dx = point.x - interaction.start.x;
        const dy = point.y - interaction.start.y;

        const idSet = new Set(interaction.ids);

        updatePreview(
          interaction.originalShapes.map((shape) =>
            idSet.has(shape.id)
              ? {
                  ...shape,
                  x: shape.x + dx,
                  y: shape.y + dy,
                }
              : shape
          )
        );

        return;
      }

      if (interaction.kind === "resize") {
        const dx = point.x - interaction.start.x;
        const dy = point.y - interaction.start.y;

        const nextBounds = resizeBounds(
          interaction.bounds,
          interaction.handle,
          dx,
          dy,
          event.shiftKey
        );

        updatePreview(
          transformSelectedShapes(
            interaction.originalShapes,
            interaction.ids,
            interaction.bounds,
            nextBounds
          )
        );

        return;
      }

      if (interaction.kind === "rotate") {
        const currentAngle = Math.atan2(
          point.y - interaction.center.y,
          point.x - interaction.center.x
        );

        const delta =
          ((currentAngle - interaction.startAngle) * 180) / Math.PI;

        const idSet = new Set(interaction.ids);

        updatePreview(
          interaction.originalShapes.map((shape) =>
            idSet.has(shape.id)
              ? {
                  ...shape,
                  rotation: (shape.rotation ?? 0) + delta,
                }
              : shape
          )
        );

        return;
      }
    }

    if (interaction?.kind === "warp") {
      const dx = point.x - interaction.start.x;
      const dy = point.y - interaction.start.y;
      const radius = 110;

      updatePreview(
        interaction.originalShapes.map((shape) => {
          if (
            shape.id !== interaction.shapeId ||
            shape.type !== "freehand"
          ) return shape;

          const width = Math.max(1, shape.width);
          const height = Math.max(1, shape.height);

          return {
            ...shape,
            points: (shape.points ?? []).map((p) => {
              const px = shape.x + p.x * width;
              const py = shape.y + p.y * height;

              const distance = Math.hypot(
                px - interaction.start.x,
                py - interaction.start.y
              );

              const weight = Math.exp(
                -(distance * distance) / (2 * radius * radius)
              );

              return {
                x: Math.max(0, Math.min(1, p.x + (dx * weight) / width)),
                y: Math.max(0, Math.min(1, p.y + (dy * weight) / height)),
              };
            }),
          };
        })
      );

      return;
    }

    // Shape drawing.
    if (draftRef.current) {
      const start = {
        x: draftRef.current.x,
        y: draftRef.current.y,
      };

      let dx = point.x - start.x;
      let dy = point.y - start.y;

      if (event.shiftKey) {
        const size = Math.max(Math.abs(dx), Math.abs(dy));

        dx = Math.sign(dx || 1) * size;
        dy = Math.sign(dy || 1) * size;
      }

      updateDraft({
        ...draftRef.current,
        x: Math.min(start.x, start.x + dx),
        y: Math.min(start.y, start.y + dy),
        width: Math.abs(dx),
        height: Math.abs(dy),
      });

      return;
    }

    // Freehand drawing.
    if (freehandRef.current) {
      const points = freehandRef.current;
      const last = points[points.length - 1];

      const distance = Math.hypot(
        point.x - last.x,
        point.y - last.y
      );

      if (distance < 1.5) return;

      const next = [...points, point];

      freehandRef.current = next;
      setFreehandPoints(next);
    }
  }

  function finishPointer() {
    const gesture = selectionGestureRef.current;

    if (gesture) {
      const end = gesture.points[gesture.points.length - 1] ?? gesture.start;
      let ids: string[] = [];

      if (gesture.kind === "marquee") {
        const bounds: Bounds = {
          x: Math.min(gesture.start.x, end.x),
          y: Math.min(gesture.start.y, end.y),
          width: Math.abs(end.x - gesture.start.x),
          height: Math.abs(end.y - gesture.start.y),
        };

        ids = shapes
          .filter(
            (shape) =>
              !shape.locked &&
              shape.visible !== false &&
              shapeIntersectsBounds(shape, bounds)
          )
          .map((shape) => shape.id);
      } else if (gesture.points.length >= 3) {
        ids = shapes
          .filter((shape) =>
            !shape.locked &&
            shape.visible !== false &&
            pointInPolygon({
            x: shape.x + shape.width / 2,
            y: shape.y + shape.height / 2,
          }, gesture.points)
          )
          .map((shape) => shape.id);
      }

      setSelectedIds(ids);
      selectionGestureRef.current = null;
      setSelectionGesture(null);
      return;
    }

    if (eraserActiveRef.current) {
      eraserActiveRef.current = false;

      const result = previewRef.current;

      if (eraserChangedRef.current && result) {
        commitShapes(result);

        setSelectedIds(
          selectedIds.filter((id) =>
            result.some((shape) => shape.id === id)
          )
        );
      }

      eraserTouchedRef.current = new Set();
      eraserTrailRef.current = [];
      eraserChangedRef.current = false;

      previewRef.current = null;
      setPreviewShapes(null);
      return;
    }

    // Finish object transformation.
    if (interactionRef.current) {
      const result = previewRef.current;

      if (result) {
        commitShapes(result);
      }

      interactionRef.current = null;
      previewRef.current = null;
      setPreviewShapes(null);

      return;
    }

    // Finish rectangle or ellipse.
    if (draftRef.current) {
      const draft = draftRef.current;

      if (
        draft.width >= MIN_SHAPE_SIZE &&
        draft.height >= MIN_SHAPE_SIZE
      ) {
        commitShapes([...shapes, draft]);
        setSelectedIds([draft.id]);
      }

      updateDraft(null);
      return;
    }

    // Finish freehand brush stroke.
    if (freehandRef.current) {
      const points = freehandRef.current;

      if (points.length >= 2) {
        const shape = createFreehandShape(
          points,
          strokeColor,
          strokeWidth,
          brushType
        );

        commitShapes([...shapes, shape]);
        setSelectedIds([shape.id]);
      }

      freehandRef.current = null;
      setFreehandPoints([]);
    }
  }

  function cancelPointer() {
    interactionRef.current = null;
    previewRef.current = null;
    selectionGestureRef.current = null;
    eraserActiveRef.current = false;
    eraserTouchedRef.current = new Set();
    eraserTrailRef.current = [];

    draftRef.current = null;
    freehandRef.current = null;

    setPreviewShapes(null);
    setDraftShape(null);
    setFreehandPoints([]);
    setSelectionGesture(null);
  }


  function snapDocumentPoint(point: Point): Point {
    if (!snapToGrid || gridSize <= 0) return point;

    return {
      x: Math.round(point.x / gridSize) * gridSize,
      y: Math.round(point.y / gridSize) * gridSize,
    };
  }

  function handleCanvasWheel(event: WheelEvent<HTMLDivElement>) {
    event.preventDefault();

    const svg = svgRef.current;
    if (!svg) return;

    const rect = svg.getBoundingClientRect();
    const relativeX = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const relativeY = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));

    const anchorX = viewport.x + relativeX * CANVAS_WIDTH / viewport.zoom;
    const anchorY = viewport.y + relativeY * CANVAS_HEIGHT / viewport.zoom;

    const nextZoom = Math.max(
      0.2,
      Math.min(8, viewport.zoom * Math.exp(-event.deltaY * 0.001))
    );

    setViewport({
      zoom: nextZoom,
      x: anchorX - relativeX * CANVAS_WIDTH / nextZoom,
      y: anchorY - relativeY * CANVAS_HEIGHT / nextZoom,
    });
  }

  function handleStagePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 1 && !spacePressedRef.current) return;
    if (!svgRef.current) return;

    event.preventDefault();
    event.stopPropagation();

    const rect = svgRef.current.getBoundingClientRect();

    panRef.current = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      originX: viewport.x,
      originY: viewport.y,
      worldPerPixelX: CANVAS_WIDTH / viewport.zoom / rect.width,
      worldPerPixelY: CANVAS_HEIGHT / viewport.zoom / rect.height,
    };

    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleStagePointerMove(event: PointerEvent<HTMLDivElement>) {
    const pan = panRef.current;

    if (!pan || pan.pointerId !== event.pointerId) return;

    event.preventDefault();
    event.stopPropagation();

    setViewport((current) => ({
      ...current,
      x: pan.originX - (event.clientX - pan.clientX) * pan.worldPerPixelX,
      y: pan.originY - (event.clientY - pan.clientY) * pan.worldPerPixelY,
    }));
  }

  function handleStagePointerUp(event: PointerEvent<HTMLDivElement>) {
    if (panRef.current?.pointerId === event.pointerId) {
      panRef.current = null;
    }
  }

  function changeZoom(factor: number) {
    const svg = svgRef.current;

    if (!svg) {
      setViewport((current) => ({
        ...current,
        zoom: Math.max(0.2, Math.min(8, current.zoom * factor)),
      }));
      return;
    }

    const relativeX = 0.5;
    const relativeY = 0.5;

    const anchorX = viewport.x + relativeX * CANVAS_WIDTH / viewport.zoom;
    const anchorY = viewport.y + relativeY * CANVAS_HEIGHT / viewport.zoom;

    const nextZoom = Math.max(
      0.2,
      Math.min(8, viewport.zoom * factor)
    );

    setViewport({
      zoom: nextZoom,
      x: anchorX - relativeX * CANVAS_WIDTH / nextZoom,
      y: anchorY - relativeY * CANVAS_HEIGHT / nextZoom,
    });
  }

  function fitCanvas() {
    setViewport({ x: 0, y: 0, zoom: 1 });
  }

  function handleDeleteSelection() {
    const ids = new Set(
      selectedIds.filter((id) => {
        const shape = shapes.find((item) => item.id === id);
        return shape && !shape.locked;
      })
    );

    if (ids.size === 0) return;

    commitShapes(
      shapes.filter((shape) => !ids.has(shape.id))
    );

    setSelectedIds(selectedIds.filter((id) => !ids.has(id)));
  }

  function toggleLayerVisibility(id: string) {
    const shape = shapes.find((item) => item.id === id);
    if (!shape) return;

    const visible = shape.visible !== false;
    patchShapes([id], { visible: !visible });

    if (visible) {
      setSelectedIds(selectedIds.filter((selectedId) => selectedId !== id));
    }
  }

  function toggleLayerLock(id: string) {
    const shape = shapes.find((item) => item.id === id);
    if (!shape) return;

    patchShapes([id], { locked: !shape.locked });
  }

  function beginLayerRename(shape: CanvasShape, fallbackName: string) {
    setRenamingId(shape.id);
    setRenameDraft(shape.name || fallbackName);
  }

  function finishLayerRename(id: string) {
    const name = renameDraft.trim();

    patchShapes([id], {
      name: name || undefined,
    });

    setRenamingId(null);
    setRenameDraft("");
  }

  function moveLayer(id: string, direction: -1 | 1) {
    const index = shapes.findIndex((shape) => shape.id === id);
    const targetIndex = index + direction;

    if (
      index < 0 ||
      targetIndex < 0 ||
      targetIndex >= shapes.length
    ) return;

    const next = [...shapes];

    [next[index], next[targetIndex]] = [
      next[targetIndex],
      next[index],
    ];

    commitShapes(next);
  }


  function alignSelected(
    mode: "left" | "centerX" | "right" | "top" | "centerY" | "bottom"
  ) {
    const selected = shapes.filter(
      (shape) =>
        selectedIds.includes(shape.id) &&
        !shape.locked &&
        shape.visible !== false
    );

    if (selected.length < 2) return;

    const bounds = getSelectionBounds(selected);
    if (!bounds) return;

    const ids = new Set(selected.map((shape) => shape.id));

    const next = shapes.map((shape) => {
      if (!ids.has(shape.id)) return shape;

      switch (mode) {
        case "left":
          return { ...shape, x: bounds.x };
        case "centerX":
          return { ...shape, x: bounds.x + (bounds.width - shape.width) / 2 };
        case "right":
          return { ...shape, x: bounds.x + bounds.width - shape.width };
        case "top":
          return { ...shape, y: bounds.y };
        case "centerY":
          return { ...shape, y: bounds.y + (bounds.height - shape.height) / 2 };
        case "bottom":
          return { ...shape, y: bounds.y + bounds.height - shape.height };
      }
    });

    commitShapes(next);
  }

  function distributeSelected(axis: "horizontal" | "vertical") {
    const selected = shapes
      .filter(
        (shape) =>
          selectedIds.includes(shape.id) &&
          !shape.locked &&
          shape.visible !== false
      )
      .sort((a, b) =>
        axis === "horizontal" ? a.x - b.x : a.y - b.y
      );

    if (selected.length < 3) return;

    const horizontal = axis === "horizontal";
    const first = selected[0];
    const last = selected[selected.length - 1];

    const firstStart = horizontal ? first.x : first.y;
    const lastEnd = horizontal
      ? last.x + last.width
      : last.y + last.height;

    const totalSize = selected.reduce(
      (sum, shape) => sum + (horizontal ? shape.width : shape.height),
      0
    );

    const gap = (lastEnd - firstStart - totalSize) / (selected.length - 1);
    const positions = new Map<string, number>();
    let cursor = firstStart;

    selected.forEach((shape) => {
      positions.set(shape.id, cursor);
      cursor += (horizontal ? shape.width : shape.height) + gap;
    });

    commitShapes(
      shapes.map((shape) => {
        if (!positions.has(shape.id)) return shape;

        return horizontal
          ? { ...shape, x: positions.get(shape.id)! }
          : { ...shape, y: positions.get(shape.id)! };
      })
    );
  }

  function handleTextChange(text: string) {
    applyPatch({ text });
  }

  function handleNumberChange(
    property: "x" | "y" | "width" | "height" | "rotation",
    value: number
  ) {
    if (!Number.isFinite(value)) return;

    const safeValue =
      property === "width" || property === "height"
        ? Math.max(1, value)
        : value;

    applyPatch({ [property]: safeValue });
  }

  function flipSelection(axis: "horizontal" | "vertical") {
    if (shapes.length === 0) return;

    const ids = selectedIds.length
      ? new Set(selectedIds)
      : new Set(shapes.map((shape) => shape.id));

    const targets = shapes.filter((shape) => ids.has(shape.id));

    const bounds = selectedIds.length
      ? getSelectionBounds(targets)
      : { x: 0, y: 0, width: CANVAS_WIDTH, height: CANVAS_HEIGHT };

    if (!bounds) return;

    const next = shapes.map((shape) => {
      if (!ids.has(shape.id) || shape.locked || shape.visible === false) return shape;

      const common = { ...shape, rotation: -(shape.rotation ?? 0) };

      if (axis === "horizontal") {
        return {
          ...common,
          x: bounds.x + bounds.width - (shape.x - bounds.x) - shape.width,
          points: shape.points?.map((p) => ({ ...p, x: 1 - p.x })),
        };
      }

      return {
        ...common,
        y: bounds.y + bounds.height - (shape.y - bounds.y) - shape.height,
        points: shape.points?.map((p) => ({ ...p, y: 1 - p.y })),
      };
    });

    commitShapes(next);
  }

  function clearCanvas() {
    if (shapes.length === 0) return;

    if (!window.confirm("Delete every object on this canvas? You can undo this action.")) {
      return;
    }

    commitShapes([]);
    setSelectedIds([]);
  }

  function resetEditorSettings() {
    if (!window.confirm("Reset tools, colors and brush settings? Your artwork will be kept.")) {
      return;
    }

    resetSettings();
    setColorTarget("fill");
    setExportFormat("svg");
  }

  async function handleExport() {
    try {
      if (exportFormat === "svg") {
        downloadSvg(shapes);
      } else {
        await exportDocumentImage(createSvgDocument(shapes), exportFormat);
      }

      setSaveStatus("Export complete");
    } catch (error) {
      console.error("Export failed:", error);
      setSaveStatus("Export failed");
      window.alert(error instanceof Error ? error.message : "Export failed.");
    }
  }

  return (
    <div
      className="app-shell"
      data-theme={appTheme}
      data-ui-scale={uiScale}
      style={{
        zoom: uiScale,
        width: "100%",
        height: `${100 / uiScale}vh`
      }}
    >

      {/* HEADER */}

      <header className="topbar">

        <div className="brand">
          <div className="brand-mark">
            <PenTool size={22} />
          </div>

          <div className="brand-name">
            <strong>KatZ Studio</strong>
            <span>DRAW • ANIMATE • EDIT • COMPOSE</span>
          </div>
        </div>

        <nav className="workspace-mode-switch" aria-label="Workspace mode">
          {([
            ["drawing", "Drawing"],
            ["animating", "Animating"],
            ["video", "Video"],
          ] as const).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              className={`workspace-mode-button ${workspaceMode === mode ? "active" : ""}`}
              aria-pressed={workspaceMode === mode}
              onClick={() => setWorkspaceMode(mode)}
              title={
                mode === "drawing" ? "Main SVG drawing workspace" :
                mode === "animating" ? "GIF animation workspace" :
                "Video editing workspace"
              }
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="document-title">
          <span>Untitled design</span>
          <span className="document-format">
            {workspaceMode === "drawing" ? "SVG" : workspaceMode === "animating" ? "GIF" : "VIDEO"}
          </span>
        </div>

        <div className="topbar-actions">
          <div className="kc-options-wrap">
            <button
              className={`kc-options-button ${optionsOpen ? "active" : ""}`}
              aria-label="Options"
              aria-expanded={optionsOpen}
              onClick={() => setOptionsOpen((open) => !open)}
            >
              <Settings size={16} />
              <span>Options</span>
            </button>
            {optionsOpen && (
              <div className="kc-options-popover">
                <label htmlFor="katz-studio-language-select">
                  <Languages size={15} />
                  <span>Language</span>
                </label>
                <select
                  id="katz-studio-language-select"
                  value={language}
                  onChange={(event) =>
                    setLanguage(event.currentTarget.value as LanguageCode)
                  }
                >
                  {LANGUAGES.map((item) => (
                    <option key={item.code} value={item.code}>
                      {item.nativeName} — {item.label}
                    </option>
                  ))}
                </select>

                <label htmlFor="katz-studio-ui-scale-select">
                  <span>UI Scale</span>
                </label>
                <select
                  id="katz-studio-ui-scale-select"
                  value={uiScale}
                  onChange={event => setUiScale(Number(event.currentTarget.value))}
                >
                  {UI_SCALE_PRESETS.map(item => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>

                <div className="kc-theme-picker">
                  <div className="kc-theme-picker-heading">Color theme</div>
                  <div className="kc-theme-grid">
                    {APP_THEMES.map(item => (
                      <button
                        key={item.id}
                        type="button"
                        className={`kc-theme-card ${
                          appTheme === item.id ||
                          (item.id === "classic" && appTheme === "classic-inverted")
                            ? "active" : ""
                        }`}
                        aria-label={`Use ${item.label} theme`}
                        aria-pressed={
                          appTheme === item.id ||
                          (item.id === "classic" && appTheme === "classic-inverted")
                        }
                        title={
                          item.id === "classic"
                            ? "Click to switch between light and dark monochrome"
                            : `${item.label} · ${item.kind}`
                        }
                        onClick={() => setAppTheme(current =>
                          item.id !== "classic"
                            ? item.id
                            : current === "classic"
                              ? "classic-inverted"
                              : "classic"
                        )}
                      >
                        <span
                          className="kc-theme-swatch"
                          style={{ background: item.swatch }}
                        />
                        <span className="kc-theme-name">
                          {item.id === "classic"
                            ? appTheme === "classic-inverted"
                              ? "Classic · Dark"
                              : "Classic · Light"
                            : item.label}
                        </span>
                        <span className="kc-theme-kind">{item.kind}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
          <div className="history-actions">
            <button
              className="icon-button"
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
              disabled={!canUndo}
              onClick={undo}
            >
              <Undo2 size={18} />
            </button>

            <button
              className="icon-button"
              title="Redo (Ctrl+Y)"
              aria-label="Redo"
              disabled={!canRedo}
              onClick={redo}
            >
              <Redo2 size={18} />
            </button>
          </div>

          {selectedIds.length > 0 && (
            <button
              className="icon-button danger-button"
              title="Delete selection"
              onClick={handleDeleteSelection}
            >
              <Trash2 size={17} />
            </button>
          )}

          <button className="icon-button" title="Flip horizontally" onClick={() => flipSelection("horizontal")}>
            <ArrowLeftRight size={17} />
          </button>

          <button className="icon-button" title="Flip vertically" onClick={() => flipSelection("vertical")}>
            <ArrowUpDown size={17} />
          </button>

          <button className="icon-button danger-button" title="Clear entire canvas" onClick={clearCanvas}>
            <Trash2 size={17} />
          </button>

          <button className="icon-button" title="Reset editor settings" onClick={resetEditorSettings}>
            <RotateCcw size={17} />
          </button>

          <div className="save-indicator">
            <span className={`save-dot ${saveStatus === "Save failed" ? "save-error" : ""}`} />
            {saveStatus}
          </div>

          <div className="export-actions">
            <select
              aria-label="Export format"
              value={exportFormat}
              onChange={(event) => setExportFormat(event.currentTarget.value as ExportFormat | "svg")}
            >
              <option value="svg">SVG</option>
              <option value="png">PNG</option>
              <option value="webp">WebP</option>
              <option value="gif">GIF</option>
              <option value="ico">ICO</option>
            </select>

            <button className="export-button" onClick={handleExport}>
              <Download size={16} />
              Export
            </button>
          </div>

        </div>
      </header>

      {/* EDITOR */}

      <main className="editor-layout" style={workspaceMode === "drawing" ? undefined : { display: "none" }}>

        {/* TOOL RAIL */}

        <aside className="tool-rail">

          <div className="tool-group">

            <span className="rail-heading">TOOLS</span>

            {tools.map(({ id, label, icon: Icon, shortcut }) => (
              <button
                key={id}
                className={`tool-button ${activeTool === id ? "active" : ""}`}
                title={`${label} (${shortcut})`}
                aria-label={label}
                aria-pressed={activeTool === id}
                onClick={() => setActiveTool(id)}
              >
                <Icon size={20} />
              </button>
            ))}

          </div>

          <div className="rail-bottom">
            <div className="tool-hint">K</div>
          </div>

        </aside>

        {/* LAYERS */}

        <aside className="layers-panel">

          <div className="panel-title">
            <Layers3 size={17} />
            <strong>Layers</strong>
            <span className="count-badge">{shapes.length}</span>
          </div>

          <div className="layer-list">

            {shapes.length === 0 && (
              <div className="empty-layers">
                Your canvas is empty.

                <br />

                Choose a drawing tool to get started.
              </div>
            )}

            {[...shapes].reverse().map((shape) => {
              const Icon =
                shape.type === "rect"
                  ? Square
                  : shape.type === "ellipse"
                    ? Circle
                    : shape.type === "freehand"
                      ? Pencil
                      : Type;

              const layerIndex =
                shapes.findIndex((item) => item.id === shape.id);

              const visible = shape.visible !== false;
              const locked = shape.locked === true;

              const fallbackName =
                shape.type === "text"
                  ? shape.text || "Text"
                  : shape.type === "freehand"
                    ? `Brush stroke ${layerIndex + 1}`
                    : `${shape.type === "rect" ? "Rectangle" : "Ellipse"} ${layerIndex + 1}`;

              const layerName = shape.name || fallbackName;

              return (
                <div
                  className={`layer-row ${selectedIds.includes(shape.id) ? "selected" : ""} ${!visible ? "layer-hidden" : ""} ${locked ? "layer-locked" : ""}`}
                  key={shape.id}
                >
                  {renamingId === shape.id ? (
                    <input
                      className="layer-rename-input"
                      autoFocus
                      value={renameDraft}
                      onChange={(event) => setRenameDraft(event.currentTarget.value)}
                      onBlur={() => finishLayerRename(shape.id)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") finishLayerRename(shape.id);
                        if (event.key === "Escape") {
                          setRenamingId(null);
                          setRenameDraft("");
                        }
                      }}
                    />
                  ) : (
                    <button
                      className="layer-select"
                      onClick={(event) => {
                        if (event.shiftKey) {
                          setSelectedIds(
                            selectedIds.includes(shape.id)
                              ? selectedIds.filter((id) => id !== shape.id)
                              : [...selectedIds, shape.id]
                          );
                        } else {
                          setSelectedIds([shape.id]);
                        }
                      }}
                      onDoubleClick={() => beginLayerRename(shape, fallbackName)}
                      title="Click to select. Double-click to rename."
                    >
                      <Icon size={15} />
                      <span>{layerName}</span>
                    </button>
                  )}

                  <div className="layer-actions">
                    <button
                      className="layer-action"
                      title={visible ? "Hide layer" : "Show layer"}
                      aria-label={visible ? "Hide layer" : "Show layer"}
                      onClick={() => toggleLayerVisibility(shape.id)}
                    >
                      {visible ? <Eye size={14} /> : <EyeOff size={14} />}
                    </button>

                    <button
                      className={`layer-action ${locked ? "layer-action-locked" : ""}`}
                      title={locked ? "Unlock layer" : "Lock layer"}
                      aria-label={locked ? "Unlock layer" : "Lock layer"}
                      onClick={() => toggleLayerLock(shape.id)}
                    >
                      {locked ? <Lock size={14} /> : <Unlock size={14} />}
                    </button>

                    <button
                      className="layer-action"
                      title="Move forward"
                      aria-label="Move layer forward"
                      disabled={layerIndex === shapes.length - 1}
                      onClick={() => moveLayer(shape.id, 1)}
                    >
                      <ChevronUp size={14} />
                    </button>

                    <button
                      className="layer-action"
                      title="Move backward"
                      aria-label="Move layer backward"
                      disabled={layerIndex === 0}
                      onClick={() => moveLayer(shape.id, -1)}
                    >
                      <ChevronDown size={14} />
                    </button>
                  </div>
                </div>
              );
            })}

          </div>

          <div className="layers-footer">
            {shapes.length} {shapes.length === 1 ? "object" : "objects"}
          </div>

        </aside>

        {/* WORKSPACE */}

        <section className="workspace">

          <div className="workspace-heading">

            <div>
              <span className="workspace-label">DESIGN CANVAS</span>
              <span className="workspace-size">
                1200 × 800 px
              </span>
            </div>

            <span className="workspace-tool">
              {tools.find((tool) => tool.id === activeTool)?.label}
              {activeTool === "freehand" && ` · ${strokeWidth}px`}
              {activeTool === "eraser" && ` · ${eraserSize}px`}
            </span>

            <div className="viewport-controls">
              <button
                className={`viewport-button ${gridVisible ? "active" : ""}`}
                onClick={() => setGridVisible((value) => !value)}
                title="Toggle grid"
              >
                <Grid3X3 size={15} />
                Grid
              </button>

              <button
                className={`viewport-button ${snapToGrid ? "active" : ""}`}
                onClick={() => setSnapToGrid((value) => !value)}
                title="Toggle snap to grid"
              >
                Snap
              </button>

              <select
                className="grid-size-select"
                aria-label="Grid size"
                value={gridSize}
                onChange={(event) => setGridSize(Number(event.currentTarget.value))}
              >
                <option value="10">10 px</option>
                <option value="20">20 px</option>
                <option value="40">40 px</option>
                <option value="50">50 px</option>
              </select>

              <button
                className="viewport-button"
                onClick={() => changeZoom(1 / 1.2)}
                title="Zoom out"
              >
                <ZoomOut size={15} />
              </button>

              <span className="zoom-label">
                {Math.round(viewport.zoom * 100)}%
              </span>

              <button
                className="viewport-button"
                onClick={() => changeZoom(1.2)}
                title="Zoom in"
              >
                <ZoomIn size={15} />
              </button>

              <button
                className="viewport-button"
                onClick={fitCanvas}
                title="Fit canvas"
              >
                <Maximize2 size={15} />
              </button>
            </div>

          </div>

          <div
            className="canvas-stage"
            onWheel={handleCanvasWheel}
            onPointerDownCapture={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={handleStagePointerUp}
            onPointerCancel={handleStagePointerUp}
          >

            <div className="artboard">

              <svg
                ref={svgRef}
                className={`canvas-svg ${activeTool === "select" ? "cursor-select" : "cursor-draw"}`}
                viewBox={`${viewport.x} ${viewport.y} ${CANVAS_WIDTH / viewport.zoom} ${CANVAS_HEIGHT / viewport.zoom}`}
                xmlns="http://www.w3.org/2000/svg"
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={finishPointer}
                onPointerCancel={cancelPointer}
              >

                {gridVisible && (
                  <>
                    <defs>
                      <pattern
                        id="katz-studio-grid"
                        width={gridSize}
                        height={gridSize}
                        patternUnits="userSpaceOnUse"
                      >
                        <path
                          d={`M ${gridSize} 0 L 0 0 0 ${gridSize}`}
                          fill="none"
                          stroke="#C9D1E0"
                          strokeWidth="0.8"
                        />
                      </pattern>
                    </defs>

                    <rect
                      x="0"
                      y="0"
                      width={CANVAS_WIDTH}
                      height={CANVAS_HEIGHT}
                      fill="url(#katz-studio-grid)"
                      pointerEvents="none"
                    />
                  </>
                )}

                {/* EXISTING DOCUMENT OBJECTS */}

                {displayShapes.map((shape) => {
                  if (shape.visible === false) return null;

                  const rotation = shape.rotation ?? 0;
                  const brushAppearance = getBrushAppearance(shape.brushType);

                  const transform = rotation
                    ? `rotate(${rotation} ${shape.x + shape.width / 2} ${shape.y + shape.height / 2})`
                    : undefined;

                  return (
                    <g
                      key={shape.id}
                      transform={transform}
                      onPointerDown={(event) =>
                        handleShapePointerDown(event, shape)
                      }
                      style={{
                        cursor: activeTool === "select" ? "move" : "inherit",
                      }}
                    >

                      {shape.type === "rect" && (
                        <rect
                          x={shape.x}
                          y={shape.y}
                          width={shape.width}
                          height={shape.height}
                          fill={shape.fill}
                          stroke={shape.stroke}
                          strokeWidth={shape.strokeWidth}
                          vectorEffect="non-scaling-stroke"
                        />
                      )}

                      {shape.type === "ellipse" && (
                        <ellipse
                          cx={shape.x + shape.width / 2}
                          cy={shape.y + shape.height / 2}
                          rx={shape.width / 2}
                          ry={shape.height / 2}
                          fill={shape.fill}
                          stroke={shape.stroke}
                          strokeWidth={shape.strokeWidth}
                          vectorEffect="non-scaling-stroke"
                        />
                      )}

                      {shape.type === "text" && (
                        <text
                          x={shape.x}
                          y={shape.y + (shape.fontSize ?? 32)}
                          fontSize={shape.fontSize ?? 32}
                          fontFamily="Arial, sans-serif"
                          fill={shape.fill}
                        >
                          {shape.text}
                        </text>
                      )}

                      {shape.type === "freehand" && (
                        <polyline
                          points={(shape.points ?? [])
                            .map((point) =>
                              `${point.x * shape.width},${point.y * shape.height}`
                            )
                            .join(" ")}
                          transform={`translate(${shape.x} ${shape.y})`}
                          fill="none"
                          stroke={shape.stroke}
                          strokeWidth={shape.strokeWidth * brushAppearance.widthMultiplier}
                          opacity={brushAppearance.opacity}
                          filter={brushAppearance.filter}
                          style={
                            brushAppearance.blendMode
                              ? { mixBlendMode: brushAppearance.blendMode }
                              : undefined
                          }
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          vectorEffect="non-scaling-stroke"
                        />
                      )}

                    </g>
                  );
                })}

                {/* RECTANGLE / ELLIPSE PREVIEW */}

                {draftShape?.type === "rect" && (
                  <rect
                    x={draftShape.x}
                    y={draftShape.y}
                    width={draftShape.width}
                    height={draftShape.height}
                    fill={draftShape.fill}
                    stroke={draftShape.stroke}
                    strokeWidth={draftShape.strokeWidth}
                    opacity="0.75"
                    pointerEvents="none"
                  />
                )}

                {draftShape?.type === "ellipse" && (
                  <ellipse
                    cx={draftShape.x + draftShape.width / 2}
                    cy={draftShape.y + draftShape.height / 2}
                    rx={draftShape.width / 2}
                    ry={draftShape.height / 2}
                    fill={draftShape.fill}
                    stroke={draftShape.stroke}
                    strokeWidth={draftShape.strokeWidth}
                    opacity="0.75"
                    pointerEvents="none"
                  />
                )}

                {/* FREEHAND BRUSH PREVIEW */}

                {freehandPoints.length > 0 && (
                  <polyline
                    points={freehandPoints
                      .map((point) => `${point.x},${point.y}`)
                      .join(" ")}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={strokeWidth * getBrushAppearance(brushType).widthMultiplier}
                    opacity={getBrushAppearance(brushType).opacity}
                    filter={getBrushAppearance(brushType).filter}
                    style={
                      getBrushAppearance(brushType).blendMode
                        ? { mixBlendMode: getBrushAppearance(brushType).blendMode }
                        : undefined
                    }
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    pointerEvents="none"
                  />
                )}

                {/* MARQUEE AND LASSO PREVIEW */}

                {selectionGesture?.kind === "marquee" && (
                  <rect
                    x={Math.min(selectionGesture.start.x, selectionGesture.points[1]?.x ?? selectionGesture.start.x)}
                    y={Math.min(selectionGesture.start.y, selectionGesture.points[1]?.y ?? selectionGesture.start.y)}
                    width={Math.abs((selectionGesture.points[1]?.x ?? selectionGesture.start.x) - selectionGesture.start.x)}
                    height={Math.abs((selectionGesture.points[1]?.y ?? selectionGesture.start.y) - selectionGesture.start.y)}
                    fill="#647CFF"
                    fillOpacity="0.10"
                    stroke="#536CF2"
                    strokeDasharray="7 4"
                    strokeWidth="1.5"
                    pointerEvents="none"
                  />
                )}

                {selectionGesture?.kind === "lasso" && (
                  <polyline
                    points={selectionGesture.points.map((p) => `${p.x},${p.y}`).join(" ")}
                    fill="rgba(100,124,255,0.10)"
                    stroke="#536CF2"
                    strokeWidth="1.5"
                    strokeDasharray="7 4"
                    pointerEvents="none"
                  />
                )}

                {/* SELECTION BOUNDING BOX */}

                {selectionBounds && activeTool === "select" && (
                  <g>

                    <rect
                      className="selection-outline"
                      x={selectionBounds.x}
                      y={selectionBounds.y}
                      width={selectionBounds.width}
                      height={selectionBounds.height}
                      fill="none"
                      pointerEvents="none"
                    />

                    {/* RESIZE HANDLES */}

                    {(
                      [
                        "nw", "n", "ne",
                        "w", "e",
                        "sw", "s", "se",
                      ] as ResizeHandle[]
                    ).map((handle) => {
                      const positions: Record<ResizeHandle, Point> = {
                        nw: { x: selectionBounds.x, y: selectionBounds.y },
                        n: {
                          x: selectionBounds.x + selectionBounds.width / 2,
                          y: selectionBounds.y,
                        },
                        ne: {
                          x: selectionBounds.x + selectionBounds.width,
                          y: selectionBounds.y,
                        },
                        w: {
                          x: selectionBounds.x,
                          y: selectionBounds.y + selectionBounds.height / 2,
                        },
                        e: {
                          x: selectionBounds.x + selectionBounds.width,
                          y: selectionBounds.y + selectionBounds.height / 2,
                        },
                        sw: {
                          x: selectionBounds.x,
                          y: selectionBounds.y + selectionBounds.height,
                        },
                        s: {
                          x: selectionBounds.x + selectionBounds.width / 2,
                          y: selectionBounds.y + selectionBounds.height,
                        },
                        se: {
                          x: selectionBounds.x + selectionBounds.width,
                          y: selectionBounds.y + selectionBounds.height,
                        },
                      };

                      const position = positions[handle];

                      return (
                        <rect
                          key={handle}
                          className={`resize-handle handle-${handle}`}
                          x={position.x - HANDLE_SIZE / 2}
                          y={position.y - HANDLE_SIZE / 2}
                          width={HANDLE_SIZE}
                          height={HANDLE_SIZE}
                          rx="1.5"
                          onPointerDown={(event) =>
                            startResize(event, handle)
                          }
                        />
                      );
                    })}

                    {/* ROTATION HANDLE */}

                    <line
                      x1={selectionBounds.x + selectionBounds.width / 2}
                      y1={selectionBounds.y}
                      x2={selectionBounds.x + selectionBounds.width / 2}
                      y2={selectionBounds.y - 30}
                      className="rotation-line"
                      pointerEvents="none"
                    />

                    <circle
                      className="rotation-handle"
                      cx={selectionBounds.x + selectionBounds.width / 2}
                      cy={selectionBounds.y - 30}
                      r="7"
                      onPointerDown={startRotation}
                    />

                    <title>
                      Drag the handles to resize.
                      Drag the top circle to rotate.
                    </title>

                  </g>
                )}

              </svg>

            </div>

          </div>

          <footer className="workspace-footer">
            <span>SVG ARTBOARD</span>
            <span>1200 × 800</span>
            <span>100%</span>
          </footer>

        </section>

        {/* INSPECTOR */}

        <aside className="inspector">

          <div className="panel-title">
            <strong>Properties</strong>
          </div>

          <div className="inspector-content">

            {/* OBJECT PROPERTIES */}

            {selectedShape && (
              <div className="inspector-section">

                <span className="section-heading">OBJECT</span>

                <div className="object-type">
                  <span className="object-type-icon">
                    {selectedShape.type === "rect" ? (
                      <Square size={18} />
                    ) : selectedShape.type === "ellipse" ? (
                      <Circle size={18} />
                    ) : selectedShape.type === "freehand" ? (
                      <Pencil size={18} />
                    ) : (
                      <Type size={18} />
                    )}
                  </span>

                  <span>
                    {selectedShape.type === "rect"
                      ? "Rectangle"
                      : selectedShape.type === "ellipse"
                        ? "Ellipse"
                        : selectedShape.type === "freehand"
                          ? "Brush stroke"
                          : "Text"}
                  </span>
                </div>

                {selectedShape.type === "text" && (
                  <label className="property-field">
                    <span>Content</span>

                    <input
                      type="text"
                      value={selectedShape.text ?? ""}
                      onChange={(event) =>
                        handleTextChange(event.currentTarget.value)
                      }
                    />
                  </label>
                )}

                <div className="dimension-grid">

                  {(
                    ["x", "y", "width", "height"] as const
                  ).map((property) => (
                    <label className="property-field" key={property}>
                      <span>
                        {property === "x"
                          ? "X position"
                          : property === "y"
                            ? "Y position"
                            : property === "width"
                              ? "Width"
                              : "Height"}
                      </span>

                      <input
                        type="number"
                        min={property === "width" || property === "height" ? 1 : undefined}
                        value={Math.round(selectedShape[property])}
                        onChange={(event) =>
                          handleNumberChange(
                            property,
                            Number(event.currentTarget.value)
                          )
                        }
                      />
                    </label>
                  ))}

                </div>

                <label className="property-field">
                  <span>Rotation (degrees)</span>

                  <input
                    type="number"
                    value={Math.round(selectedShape.rotation ?? 0)}
                    onChange={(event) =>
                      handleNumberChange(
                        "rotation",
                        Number(event.currentTarget.value)
                      )
                    }
                  />
                </label>

              </div>
            )}

            {selectedIds.length > 1 && (
              <div className="inspector-section">
                <span className="section-heading">SELECTION</span>

                <div className="object-type">
                  {selectedIds.length} objects selected
                </div>

                <p className="muted-copy">
                  Move or transform the selected objects together.
                  Appearance changes apply to all selected objects.
                </p>
              </div>
            )}

            {selectedIds.length >= 2 && (
              <div className="inspector-section">
                <span className="section-heading">ALIGN & DISTRIBUTE</span>

                <div className="alignment-grid">
                  <button onClick={() => alignSelected("left")}>Left</button>
                  <button onClick={() => alignSelected("centerX")}>Center X</button>
                  <button onClick={() => alignSelected("right")}>Right</button>
                  <button onClick={() => alignSelected("top")}>Top</button>
                  <button onClick={() => alignSelected("centerY")}>Center Y</button>
                  <button onClick={() => alignSelected("bottom")}>Bottom</button>
                  <button onClick={() => distributeSelected("horizontal")}>Distribute H</button>
                  <button onClick={() => distributeSelected("vertical")}>Distribute V</button>
                </div>
              </div>
            )}

            {/* APPEARANCE */}

            <div className="inspector-section">

              <span className="section-heading">COLORS</span>

              <div className="color-target-switch">
                <button
                  className={colorTarget === "fill" ? "target-active" : ""}
                  onClick={() => setColorTarget("fill")}
                >
                  Fill
                </button>

                <button
                  className={colorTarget === "stroke" ? "target-active" : ""}
                  onClick={() => setColorTarget("stroke")}
                >
                  Stroke / Brush
                </button>
              </div>

              <ColorEditor
                color={colorTarget === "fill" ? selectedFillColor : selectedStrokeColor}
                onChange={colorTarget === "fill" ? handleFillChange : handleStrokeChange}
              />

              <label className="color-field">
                <span>Fill color</span>

                <input
                  type="color"
                  value={selectedFillColor}
                  onChange={(event) =>
                    handleFillChange(event.currentTarget.value)
                  }
                />
              </label>

              <label className="color-field">
                <span>Stroke / Brush</span>

                <input
                  type="color"
                  value={selectedStrokeColor}
                  onChange={(event) =>
                    handleStrokeChange(event.currentTarget.value)
                  }
                />
              </label>

              <div className="palette-heading">
                Quick palette
              </div>

              <div className="color-palette">

                {COLOR_PALETTE.map((color) => {
                  const isFill = selectedFillColor.toLowerCase() === color.toLowerCase();
                  const isStroke = selectedStrokeColor.toLowerCase() === color.toLowerCase();

                  return (
                    <button
                      key={color}
                      className={`palette-swatch ${isFill ? "is-fill" : ""} ${isStroke ? "is-stroke" : ""}`}
                      style={{ backgroundColor: color }}
                      title={`${color}${isFill ? " · Current fill" : ""}${isStroke ? " · Current stroke" : ""}`}
                      aria-label={`Apply ${color} to ${colorTarget}`}
                      onClick={() => {
                        if (colorTarget === "fill") handleFillChange(color);
                        else handleStrokeChange(color);
                      }}
                    >
                      {isFill && <span className="palette-marker fill-marker" />}
                      {isStroke && <span className="palette-marker stroke-marker" />}
                    </button>
                  );
                })}

              </div>

              <div className="brush-presets">
                <span className="palette-heading">Brush presets</span>

                <div className="brush-picker">
                  {brushPresets.map((preset) => (
                    <button
                      key={preset.id}
                      className={`brush-option ${brushType === preset.id ? "brush-option-active" : ""}`}
                      title={preset.description}
                      onClick={() => {
                        setBrushType(preset.id);
                        setActiveTool("freehand");
                        setColorTarget("stroke");
                      }}
                    >
                      <span className={`brush-preview brush-preview-${preset.id}`} />
                      <span>{preset.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="brush-controls">

                <label className="property-field">
                  <span>Brush / stroke width</span>

                  <div className="brush-size-row">
                    <input
                      type="range"
                      min="1"
                      max="40"
                      value={strokeWidth}
                      onChange={(event) =>
                        handleStrokeWidthChange(
                          Number(event.currentTarget.value)
                        )
                      }
                    />

                    <strong>{strokeWidth}px</strong>
                  </div>
                </label>

              </div>

            </div>

            {activeTool === "eraser" && (
              <div className="inspector-section eraser-controls">
                <span className="section-heading">ERASER SETTINGS</span>

                <div className="eraser-size-header">
                  <span>Brush diameter</span>
                  <strong>{eraserSize}px</strong>
                </div>

                <input
                  className="eraser-size-slider"
                  type="range"
                  min="2"
                  max="120"
                  step="1"
                  value={eraserSize}
                  onChange={(event) =>
                    setEraserSize(Number(event.currentTarget.value))
                  }
                />

                <div className="eraser-size-scale">
                  <span>2 px</span>
                  <span>120 px</span>
                </div>

                <p className="muted-copy">
                  Erasing happens live while you drag.
                  One complete stroke can be undone with Ctrl+Z.
                </p>
              </div>
            )}

            {/* DOCUMENT PROPERTIES */}

            {!selectedShape && selectedIds.length === 0 && (
              <div className="inspector-section">

                <span className="section-heading">DOCUMENT</span>

                <p className="muted-copy">
                  Select an object to edit it, or choose a drawing
                  tool to create something new.
                </p>

                <div className="document-info">
                  <span>Width</span>
                  <strong>1200 px</strong>

                  <span>Height</span>
                  <strong>800 px</strong>

                  <span>Objects</span>
                  <strong>{shapes.length}</strong>
                </div>

              </div>
            )}

            {selectedIds.length > 0 && (
              <div className="inspector-section">

                <button
                  className="delete-selection-button"
                  onClick={handleDeleteSelection}
                >
                  <Trash2 size={15} />
                  Delete selection
                </button>

              </div>
            )}

          </div>

          <div className="inspector-footer">
            <HardDrive size={15} />
            <span>Stored on this device</span>
          </div>

        </aside>

      </main>

      {workspaceMode === "animating" && (
        <main className="mode-workspace">
          <section className="mode-workspace-card">
            <span className="mode-workspace-tag">GIF WORKSPACE</span>
            <div className="mode-workspace-symbol">GIF</div>
            <h1>Animating</h1>
            <p>Create frame-by-frame animations and turn your artwork into animated GIFs.</p>
            <div className="mode-feature-list">
              <span>Frame timeline</span>
              <span>Frame duration controls</span>
              <span>Onion-skin preview</span>
              <span>Animated GIF export</span>
            </div>
            <p className="mode-workspace-note">
              Animation editing tools are the next development step. Your Drawing workspace is preserved.
            </p>
          </section>
        </main>
      )}

      {workspaceMode === "video" && (
        <main className="video-studio-viewport">
          <VideoStudio />
        </main>
      )}

    </div>
  );
}

export default App;
