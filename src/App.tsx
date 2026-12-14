import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  DEFAULT_STUDIO_MODULE_SETTINGS,
  STUDIO_MODULES,
  getFirstEnabledWorkspace,
  normalizeStudioModuleSettings,
  setStudioModuleEnabled as updateStudioModuleSettings,
  type StudioModuleId,
  type StudioModuleSettings,
} from "./modules/registry";
import type { ComponentType, PointerEvent, WheelEvent } from "react";

import {
  ArrowLeftRight, ArrowUpDown, Circle, Download, Eraser,
  HardDrive, Layers3, Lasso, MousePointer2, PenTool,
  Pencil, Redo2, RotateCcw, Scan, Square, Type,
  Undo2, Trash2, WandSparkles,
  ChevronUp,
  ChevronDown,
  Eye,
  EyeOff,
  Folder,
  FolderOpen,
  FolderPlus,
  Image as ImageIcon,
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
import CommandCenter from "./components/CommandCenter";
import AssetBrowser from "./components/AssetBrowser";
import {
  STUDIO_ASSET_USE_EVENT,
  fetchStudioAssetFile,
  type StudioAssetUseRequest,
} from "./studioAssetEvents";
import {
  STUDIO_COMMAND_EVENT,
  type StudioCommandRequest,
} from "./shortcuts/registry";
import { eraseFreehandShape } from "./editor/eraser";
import {
  addLayerMask,
  appendLayerMaskStroke,
  clearLayerMask,
  getLayerMaskStrokeColor,
  getLayerMaskSvgId,
  normalizeLayerMask,
  removeLayerMask,
  setLayerMaskEnabled,
  setLayerMaskInverted,
} from "./editor/masks";
import { cloneClipboardData } from "./shared/clipboard";
import { createSymmetricFreehandShapes } from "./editor/symmetry";
import {
  createSvgGradientDefinition,
  getLinearGradientCoordinates,
  getShapeGradientId,
  normalizeFillGradient,
} from "./editor/gradient";
import {
  getGradientHandlePoints,
  updateShapeGradientFromHandle,
  type GradientHandle,
} from "./editor/gradientHandles";
import {
  applyLayerAppearance,
  getLayerOpacity,
  getLayerBlendMode,
  LAYER_BLEND_MODES,
  type LayerAppearancePatch,
} from "./editor/appearance";
import {
  createLayerGroup,
  ungroupLayerGroups,
  setLayerGroupVisibility,
  setLayerGroupLocked,
  getLayerStackEntries,
} from "./editor/layers";
import { buildStrokeSegments, createStylusPoint, getCoalescedPointerEvents, getStrokeMetrics, type PointerStrokeInput } from "./editor/stroke";
import { BUILT_IN_BRUSH_PRESETS, parseCustomBrushPresets, parseBrushPresetFile, serializeBrushPresetFile, mergeImportedBrushPresets, type BrushPreset, type BrushPresetSettings } from "./editor/brushPresets";

import ColorEditor from "./components/ColorEditor";
import GradientEditor from "./components/GradientEditor";
type StudioModuleComponent = {
  default: ComponentType;
};

async function loadStudioModuleStyles(
  moduleId: Exclude<StudioModuleId, "drawing">,
  styleUrls: string[],
): Promise<void> {
  for (const href of styleUrls) {
    if (
      typeof href !== "string" ||
      !href.startsWith("/assets/")
    ) {
      throw new Error(`Rejected an invalid ${moduleId} stylesheet URL.`);
    }

    const absoluteUrl = new URL(href, window.location.href).href;
    const existing = Array.from(
      document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'),
    ).find(link => link.href === absoluteUrl);

    if (existing?.sheet) continue;

    if (existing) {
      await new Promise<void>((resolve, reject) => {
        existing.addEventListener("load", () => resolve(), { once: true });
        existing.addEventListener(
          "error",
          () => reject(new Error(`Could not load stylesheet: ${href}`)),
          { once: true },
        );
      });
      continue;
    }

    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = absoluteUrl;
    link.dataset.katzStudioModule = moduleId;

    const loaded = await new Promise<boolean>(resolve => {
      link.onload = () => resolve(true);
      link.onerror = () => resolve(false);
      document.head.appendChild(link);
    });

    if (!loaded) {
      link.remove();
      throw new Error(`Could not load stylesheet: ${href}`);
    }
  }
}

async function loadStudioModule(
  moduleId: Exclude<StudioModuleId, "drawing">,
  developmentLoader: () => Promise<StudioModuleComponent>,
): Promise<StudioModuleComponent> {
  const bridge = window.katzStudioModules;

  // Browser-based Vite development has no Electron bridge and keeps its
  // ordinary development chunks. Packaged Electron never uses this path.
  if (!bridge) return developmentLoader();

  const status = await bridge.getStatus();
  const installed = status.modules.find(module => module.id === moduleId);
  const installedEntryUrl = installed?.entryUrl;

  if (!installed?.installed || !installed.healthy) {
    throw new Error(
      `The ${moduleId} module is not installed or failed its integrity check. ` +
      "Install or repair its KatZ Studio module package.",
    );
  }

  if (
    typeof installedEntryUrl !== "string" ||
    !installedEntryUrl.startsWith("/assets/")
  ) {
    throw new Error(`The installed ${moduleId} module has an invalid entry URL.`);
  }

  await loadStudioModuleStyles(moduleId, installed.styleUrls ?? []);

  return await import(
    /* @vite-ignore */
    installedEntryUrl
  ) as StudioModuleComponent;
}

const VideoStudio = lazy(() =>
  loadStudioModule("video", () => import("./components/VideoStudio")),
);
const MusicStudio = lazy(() =>
  loadStudioModule("music", () => import("./components/MusicStudio")),
);
const AnimationStudio = lazy(() =>
  loadStudioModule("animating", () => import("./components/AnimationStudio")),
);
import { exportDocumentImage } from "./editor/export";
import type { ExportFormat } from "./editor/export";

import { useEditorStore } from "./editor/store";
import { applyInterfaceLanguage, LANGUAGES, type LanguageCode } from "./editor/i18n";

import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  COLOR_PALETTE,
  type CanvasShape,
  type LayerMaskStroke,
  type EditorTool,
  type Point,
  type BrushType,
} from "./editor/types";

const EMPTY_SHAPES: CanvasShape[] = [];

import {
  DRAWING_RECOVERY_KEY,
  loadLocalDocumentRecord,
  saveLocalDocument,
} from "./storage/localProject";
import {
  loadRecoverySnapshot,
  saveRecoverySnapshot,
  clearRecoverySnapshot,
} from "./storage/recovery";
import { isRecoveryNewer } from "./storage/recoveryModel";
import {
  collectModuleBrowserBackupEntries,
  validateModuleBrowserBackupEntries,
  restoreModuleBrowserBackupEntries,
} from "./storage/moduleBackup";

type MaskPaintDraft = {
  shapeId: string;
  pointerId: number;
  stroke: LayerMaskStroke;
};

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
  | { kind: "gradient"; handle: GradientHandle; shapeId: string; originalShapes: CanvasShape[] }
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
  { id: "blossom", label: "Blossom", kind: "Solid", swatch: "linear-gradient(135deg, #fff8fc 0 70%, #e65396 70%)" },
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
  { id: "calligraphy", label: "Calligraphy", description: "Chisel nib shaped by pen rotation" },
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

    case "calligraphy":
      return {
        widthMultiplier: 2.6,
        opacity: 1,
        filter: undefined,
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

type FreehandFilterState = {
  lastRaw: Point;
  lastFiltered: Point;
  lastTime: number;
  filteredSpeed: number;
};

function filterFreehandPoint(
  point: Point,
  previous: FreehandFilterState,
  smoothing: number,
  timestamp: number
): FreehandFilterState {
  const amount = Math.max(0, Math.min(100, smoothing)) / 100;

  if (amount <= 0) {
    const deltaTime = Math.max(
      1 / 240,
      Math.min(0.1, (timestamp - previous.lastTime) / 1000)
    );
    const rawSpeed = Math.hypot(
      point.x - previous.lastRaw.x,
      point.y - previous.lastRaw.y
    ) / deltaTime;

    return {
      lastRaw: { ...point },
      lastFiltered: { ...point },
      lastTime: timestamp,
      filteredSpeed: rawSpeed,
    };
  }

  const deltaTime = Math.max(
    1 / 240,
    Math.min(0.1, (timestamp - previous.lastTime) / 1000)
  );

  const alphaForCutoff = (cutoff: number) => {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / deltaTime);
  };

  const rawSpeed = Math.hypot(
    point.x - previous.lastRaw.x,
    point.y - previous.lastRaw.y
  ) / deltaTime;

  const speedAlpha = alphaForCutoff(1);
  const filteredSpeed =
    speedAlpha * rawSpeed +
    (1 - speedAlpha) * previous.filteredSpeed;

  // Lower speeds receive stronger stabilization. Faster strokes remain responsive.
  const minimumCutoff = 8 - 6 * amount;
  const speedResponsiveness = 0.02 * amount;
  const cutoff = minimumCutoff + speedResponsiveness * filteredSpeed;
  const alpha = alphaForCutoff(cutoff);

  const filtered = {
    x: alpha * point.x + (1 - alpha) * previous.lastFiltered.x,
    y: alpha * point.y + (1 - alpha) * previous.lastFiltered.y,
  };

  return {
    lastRaw: { ...point },
    lastFiltered: filtered,
    lastTime: timestamp,
    filteredSpeed,
  };
}

function createFreehandShape(
  points: Point[],
  stroke: string,
  strokeWidth: number,
  brushType: BrushType,
  settings: {
    inputDevice: "mouse" | "pen" | "touch";
    pressureSizeSensitivity: number;
    pressureOpacitySensitivity: number;
    tiltSensitivity: number;
    strokeTaperStart: number;
    strokeTaperEnd: number;
    speedSizeSensitivity: number;
  }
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
    inputDevice: settings.inputDevice,
    pressureSizeSensitivity: settings.pressureSizeSensitivity,
    pressureOpacitySensitivity: settings.pressureOpacitySensitivity,
    tiltSensitivity: settings.tiltSensitivity,
    strokeTaperStart: settings.strokeTaperStart,
    strokeTaperEnd: settings.strokeTaperEnd,
    speedSizeSensitivity: settings.speedSizeSensitivity,

    points: points.map((point) => ({
      ...point,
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

function createSvgMaskDefinition(shape: CanvasShape): string {
  const mask = normalizeLayerMask(shape.layerMask);
  if (!mask || !mask.enabled) return "";

  const strokes = mask.strokes.map((stroke) => {
    const color = getLayerMaskStrokeColor(stroke.color, mask.inverted);

    if (stroke.points.length === 1) {
      const point = stroke.points[0];
      return `<circle cx="${point.x}" cy="${point.y}" r="${stroke.width / 2}" fill="${color}" opacity="${stroke.opacity}" />`;
    }

    const points = stroke.points
      .map((point) => `${point.x},${point.y}`)
      .join(" ");

    return `<polyline points="${points}" fill="none" stroke="${color}" stroke-width="${stroke.width}" stroke-opacity="${stroke.opacity}" stroke-linecap="round" stroke-linejoin="round" />`;
  }).join("\n");

  return `<mask id="${getLayerMaskSvgId(shape.id)}" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="0" y="0" width="${CANVAS_WIDTH}" height="${CANVAS_HEIGHT}" style="mask-type:luminance"><rect x="0" y="0" width="${CANVAS_WIDTH}" height="${CANVAS_HEIGHT}" fill="${mask.inverted ? "#000000" : "#FFFFFF"}" />${strokes}</mask>`;
}

function createSvgDocument(shapes: CanvasShape[]): string {
  const elements = shapes.map((shape) => {
    const rotation = shape.rotation ?? 0;
    const layerMask = normalizeLayerMask(shape.layerMask);
    const maskAttribute = layerMask?.enabled
      ? ` mask="url(#${getLayerMaskSvgId(shape.id)})"`
      : "";
    const layerAttributes =
      ` opacity="${getLayerOpacity(shape) / 100}" style="mix-blend-mode:${getLayerBlendMode(shape)}"${maskAttribute}`;
    const gradient = normalizeFillGradient(shape.fillGradient);
    const gradientDefinition = gradient
      ? createSvgGradientDefinition(shape.id, gradient)
      : "";
    const fillValue = gradient
      ? `url(#${getShapeGradientId(shape.id)})`
      : escapeXml(shape.fill);

    const transform = rotation
      ? ` transform="rotate(${rotation} ${shape.x + shape.width / 2} ${shape.y + shape.height / 2})"`
      : "";

    const common = `stroke="${escapeXml(shape.stroke)}" stroke-width="${shape.strokeWidth}"`;

    if (shape.type === "image") {
      const imageData = escapeXml(shape.imageData ?? "");
      return `<g${layerAttributes}><image href="${imageData}" x="${shape.x}" y="${shape.y}" width="${shape.width}" height="${shape.height}" preserveAspectRatio="none"${transform} /></g>`;
    }

    if (shape.type === "rect") {
      return `<g${layerAttributes}><defs>${gradientDefinition}</defs><rect x="${shape.x}" y="${shape.y}" width="${shape.width}" height="${shape.height}" fill="${fillValue}" ${common}${transform} /></g>`;
    }

    if (shape.type === "ellipse") {
      return `<g${layerAttributes}><defs>${gradientDefinition}</defs><ellipse cx="${shape.x + shape.width / 2}" cy="${shape.y + shape.height / 2}" rx="${shape.width / 2}" ry="${shape.height / 2}" fill="${fillValue}" ${common}${transform} /></g>`;
    }

    if (shape.type === "freehand") {
      const brush = getBrushAppearance(shape.brushType);
      const localPoints = (shape.points ?? []).map((point) => ({
        ...point,
        x: point.x * shape.width,
        y: point.y * shape.height,
      }));

      const segments = buildStrokeSegments(
        localPoints,
        shape.strokeWidth * brush.widthMultiplier,
        brush.opacity,
        {
          pressureSizeSensitivity: shape.pressureSizeSensitivity ?? 0,
          speedSizeSensitivity: shape.speedSizeSensitivity ?? 0,
          pressureOpacitySensitivity: shape.pressureOpacitySensitivity ?? 0,
          tiltSensitivity: shape.tiltSensitivity ?? 0,
          taperStart: shape.strokeTaperStart ?? 0,
          taperEnd: shape.strokeTaperEnd ?? 0,
          calligraphy: shape.brushType === "calligraphy",
        }
      );

      const filter = brush.filter ? ` filter="${brush.filter}"` : "";
      const blend = brush.blendMode ? ` style="mix-blend-mode:${brush.blendMode}"` : "";
      const lines = segments.map((segment) =>
        `<line x1="${segment.x1}" y1="${segment.y1}" x2="${segment.x2}" y2="${segment.y2}" stroke="${escapeXml(shape.stroke)}" stroke-width="${segment.width}" stroke-opacity="${segment.opacity}" stroke-linecap="round" />`
      ).join("\\n");

      const dab = localPoints.length === 1
        ? (() => {
            const point = localPoints[0];
            const metrics = getStrokeMetrics(
              point,
              shape.strokeWidth * brush.widthMultiplier,
              brush.opacity,
              {
                pressureSizeSensitivity: shape.pressureSizeSensitivity ?? 0,
                pressureOpacitySensitivity: shape.pressureOpacitySensitivity ?? 0,
                speedSizeSensitivity: shape.speedSizeSensitivity ?? 0,
                tiltSensitivity: shape.tiltSensitivity ?? 0,
              }
            );
            return `<circle cx="${point.x}" cy="${point.y}" r="${metrics.width / 2}" fill="${escapeXml(shape.stroke)}" fill-opacity="${metrics.opacity}" />`;
          })()
        : "";

      const marks = [dab, lines].filter(Boolean).join("\\n");

      return `<g${layerAttributes}><g${filter}${blend} transform="translate(${shape.x} ${shape.y})${rotation ? ` rotate(${rotation} ${shape.width / 2} ${shape.height / 2})` : ""}">\\n${marks}\\n</g></g>`;
    }

    return `<g${layerAttributes}><defs>${gradientDefinition}</defs><text x="${shape.x}" y="${shape.y + (shape.fontSize ?? 32)}" font-family="Arial, sans-serif" font-size="${shape.fontSize ?? 32}" fill="${fillValue}" transform="${rotation ? `rotate(${rotation} ${shape.x + shape.width / 2} ${shape.y + shape.height / 2})` : ""}">${escapeXml(shape.text ?? "Text")}</text></g>`;
  }).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg"
     width="${CANVAS_WIDTH}"
     height="${CANVAS_HEIGHT}"
     viewBox="0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}">
<defs>
  ${shapes.map(createSvgMaskDefinition).filter(Boolean).join("\n")}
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
  const moduleSettingsKey = "katz-studio.modules.v1";

  const [enabledModules, setEnabledModules] = useState<StudioModuleSettings>(() => {
    let settings: StudioModuleSettings;

    try {
      const raw = window.localStorage.getItem(moduleSettingsKey);
      settings = normalizeStudioModuleSettings(raw ? JSON.parse(raw) : null);
    } catch {
      settings = { ...DEFAULT_STUDIO_MODULE_SETTINGS };
    }

    // The pruned production web build has no Electron bridge and does not
    // bundle optional module assets. Keep only the Drawing core available.
    if (!window.katzStudioModules && !import.meta.env.DEV) {
      return {
        ...settings,
        animating: false,
        video: false,
        music: false,
      };
    }

    return settings;
  });

  const [workspaceMode, setWorkspaceMode] = useState<StudioModuleId>(() => {
    try {
      const saved =
        window.localStorage.getItem("katz-studio.workspaceMode") ??
        window.localStorage.getItem(`${legacyStoragePrefix}.workspaceMode`);

      const candidate: StudioModuleId =
        saved === "animating" || saved === "video" || saved === "music"
          ? saved
          : "drawing";

      return enabledModules[candidate]
        ? candidate
        : getFirstEnabledWorkspace(enabledModules);
    } catch {
      return getFirstEnabledWorkspace(enabledModules);
    }
  });

  const [moduleInstallStatus, setModuleInstallStatus] =
    useState<StudioModuleRuntimeStatus | null>(null);
  const [moduleInstallMessage, setModuleInstallMessage] = useState("");
  const [moduleInstallBusy, setModuleInstallBusy] = useState(false);
  const [moduleBackupBusy, setModuleBackupBusy] = useState<StudioModuleId | null>(null);
  const [moduleBackupMessage, setModuleBackupMessage] = useState("");
  const [moduleRestoreBusy, setModuleRestoreBusy] = useState<StudioModuleId | null>(null);
  const [moduleRestoreMessage, setModuleRestoreMessage] = useState("");

  function isStudioModuleRuntimeAvailable(moduleId: StudioModuleId): boolean {
    if (moduleId === "drawing") return true;

    // Full Vite development mode includes all module source files.
    // The pruned production browser build does not.
    if (!window.katzStudioModules) return import.meta.env.DEV;

    const runtime = moduleInstallStatus?.modules.find(
      module => module.id === moduleId,
    );

    return Boolean(runtime?.installed && runtime.healthy);
  }

  const enabledModuleCount = STUDIO_MODULES.filter(
    module =>
      enabledModules[module.id] &&
      isStudioModuleRuntimeAvailable(module.id),
  ).length;

  useEffect(() => {
    let active = true;
    const bridge = window.katzStudioModules;

    if (!bridge) return;

    void bridge.getStatus()
      .then(status => {
        if (!active) return;

        setModuleInstallStatus(status);

        const availableModules = new Set(
          status.modules
            .filter(module => module.installed && module.healthy)
            .map(module => module.id),
        );

        setEnabledModules(current => ({
          ...current,
          animating: current.animating && availableModules.has("animating"),
          video: current.video && availableModules.has("video"),
          music: current.music && availableModules.has("music"),
        }));

        setWorkspaceMode(current => {
          if (current === "drawing") return current;

          const runtime = status.modules.find(
            module => module.id === current,
          );

          return runtime?.installed && runtime.healthy
            ? current
            : "drawing";
        });
      })
      .catch(error => {
        console.warn("Could not read installed studio modules:", error);
      });

    return () => {
      active = false;
    };
  }, []);


  useEffect(() => {
    try {
      window.localStorage.setItem(
        moduleSettingsKey,
        JSON.stringify(enabledModules),
      );
    } catch {
      /* Keep the current session working when local storage is unavailable. */
    }
  }, [enabledModules]);

  useEffect(() => {
    try {
      window.localStorage.setItem("katz-studio.workspaceMode", workspaceMode);
    } catch {
      /* Local storage unavailable; keep the current session working. */
    }
  }, [workspaceMode]);

  function setStudioModuleEnabled(moduleId: StudioModuleId, enabled: boolean) {
    const next = updateStudioModuleSettings(enabledModules, moduleId, enabled);

    if (next === enabledModules) return;

    setEnabledModules(next);

    if (!enabled && workspaceMode === moduleId) {
      setWorkspaceMode(getFirstEnabledWorkspace(next));
    }
  }

  async function installStudioModulePackage() {
    const bridge = window.katzStudioModules;

    if (!bridge || moduleInstallBusy) return;

    setModuleInstallBusy(true);
    setModuleInstallMessage("Choose a KatZ Studio module package.");

    try {
      const result = await bridge.installPackage();

      if (result.cancelled) {
        setModuleInstallMessage("Module installation cancelled.");
        return;
      }

      const status = await bridge.getStatus();
      setModuleInstallStatus(status);

      if (!result.ok) {
        setModuleInstallMessage("The module package was not installed.");
      } else if (result.changed) {
        setModuleInstallMessage(
          `${result.displayName ?? "Module"} installed. Restart KatZ Studio to activate it.`,
        );
      } else {
        setModuleInstallMessage(
          `${result.displayName ?? "Module"} is already installed. Restart KatZ Studio to reload it.`,
        );
      }
    } catch (error) {
      setModuleInstallMessage(
        error instanceof Error ? error.message : String(error),
      );
    } finally {
      setModuleInstallBusy(false);
    }
  }
  async function uninstallStudioModulePackage(
    moduleId: Exclude<StudioModuleId, "drawing">,
  ) {
    const bridge = window.katzStudioModules;

    if (!bridge || moduleInstallBusy || moduleBackupBusy || moduleRestoreBusy) {
      return;
    }

    if (enabledModules[moduleId]) {
      setModuleInstallMessage("Disable this workspace before uninstalling its module.");
      return;
    }

    if (workspaceMode === moduleId) {
      setModuleInstallMessage("Switch to another workspace before uninstalling it.");
      return;
    }

    const runtime = moduleInstallStatus?.modules.find(
      item => item.id === moduleId,
    );

    if (!runtime?.installed || !runtime.healthy || !runtime.removable) {
      setModuleInstallMessage(
        "This module is not healthy enough to uninstall. Repair or reinstall it first.",
      );
      return;
    }

    const accepted = window.confirm(
      `Uninstall ${runtime.displayName}?\\n\\n` +
      "You must select a verified backup created after this module was installed. " +
      "KatZ Studio will remove only the module's installed code. " +
      "Projects, recovery data, media, settings and backups will be kept.\\n\\n" +
      "Continue?",
    );

    if (!accepted) {
      setModuleInstallMessage("Uninstall cancelled. No module files were changed.");
      return;
    }

    setModuleInstallBusy(true);
    setModuleInstallMessage(`Select a verified backup for ${runtime.displayName}.`);

    try {
      const result = await bridge.uninstallWithBackup(moduleId);

      if (result.cancelled) {
        setModuleInstallMessage("Uninstall cancelled. No module files were changed.");
        return;
      }

      if (!result.ok || !result.changed) {
        throw new Error("The module was not uninstalled.");
      }

      const status = await bridge.getStatus();
      setModuleInstallStatus(status);
      setStudioModuleEnabled(moduleId, false);

      setModuleInstallMessage(
        result.cleanupPending
          ? `${runtime.displayName} is uninstalled and no longer loadable. Some code cleanup is pending. Your projects and verified backup were kept.`
          : `${runtime.displayName} was uninstalled. Its verified backup, projects, recovery data and media were kept.`,
      );
    } catch (error) {
      setModuleInstallMessage(
        error instanceof Error ? error.message : String(error),
      );
    } finally {
      setModuleInstallBusy(false);
    }
  }

  async function backupStudioModule(moduleId: StudioModuleId) {
    const bridge = window.katzStudioModules;
    if (!bridge || moduleBackupBusy) return;

    setModuleBackupBusy(moduleId);
    setModuleBackupMessage(
      `Preparing ${STUDIO_MODULES.find(item => item.id === moduleId)?.label ?? moduleId} backup...`,
    );

    let token: string | null = null;

    try {
      const started = await bridge.beginBackup(moduleId);

      if (started.cancelled) {
        setModuleBackupMessage("Backup cancelled. No project data was changed.");
        return;
      }

      if (!started.ok || !started.token) {
        throw new Error("Could not start the module backup.");
      }

      token = started.token;
      let written = 0;

      for await (const entry of collectModuleBrowserBackupEntries(moduleId)) {
        await bridge.writeBackupEntry(token, entry.path, entry.contents);
        written++;
        setModuleBackupMessage(
          `Backing up ${moduleId}: ${written} browser storage files written...`,
        );
      }

      const finished = await bridge.finishBackup(token);
      token = null;

      if (!finished.ok || !finished.verified) {
        throw new Error("The backup could not be verified.");
      }

      const sizeMb = (finished.totalBytes / (1024 * 1024)).toFixed(1);
      setModuleBackupMessage(
        `Verified backup created: ${finished.directoryName} (${finished.fileCount} files, ${sizeMb} MiB).`,
      );
    } catch (error) {
      if (token) {
        await bridge.abortBackup(token).catch(() => undefined);
      }

      setModuleBackupMessage(
        error instanceof Error
          ? `Backup failed: ${error.message}`
          : `Backup failed: ${String(error)}`,
      );
    } finally {
      setModuleBackupBusy(null);
    }
  }

  async function restoreStudioModule(moduleId: StudioModuleId) {
    const bridge = window.katzStudioModules;

    if (!bridge || moduleRestoreBusy || moduleBackupBusy) return;

    // An active editor may autosave stale state. It must be unmounted first.
    if (workspaceMode === moduleId) {
      setModuleRestoreMessage(
        "Switch to another workspace before restoring this module.",
      );
      return;
    }

    setModuleRestoreBusy(moduleId);
    setModuleRestoreMessage("Select a verified module backup.");

    let restoreToken: string | null = null;
    let rollbackToken: string | null = null;
    let rollbackCreated = false;
    let rollbackDirectoryName = "";

    try {
      const opened = await bridge.openRestore(moduleId);

      if (opened.cancelled) {
        setModuleRestoreMessage("Restore cancelled. No project data was changed.");
        return;
      }

      if (!opened.ok || !opened.token || !opened.browserEntries) {
        throw new Error("Could not open the selected module backup.");
      }

      restoreToken = opened.token;

      const moduleLabel =
        STUDIO_MODULES.find(item => item.id === moduleId)?.label ?? moduleId;
      const backupDate = opened.createdAt
        ? new Date(opened.createdAt).toLocaleString()
        : "unknown date";
      const sizeMiB = ((opened.totalBytes ?? 0) / (1024 * 1024)).toFixed(1);

      const accepted = window.confirm(
        `Restore ${moduleLabel} from this backup?\n\n` +
        `Created: ${backupDate}\n` +
        `Files: ${opened.fileCount ?? 0}\n` +
        `Size: ${sizeMiB} MiB\n\n` +
        `KatZ Studio will first create and verify a backup of the current ` +
        `module data beside the selected backup. Then it will replace this ` +
        `module's stored projects, recovery records and associated native data.\n\n` +
        `The application must be closed and reopened after restoration.\n\n` +
        `Continue?`,
      );

      if (!accepted) {
        await bridge.abortRestore(restoreToken);
        restoreToken = null;
        setModuleRestoreMessage("Restore cancelled. No project data was changed.");
        return;
      }

      setModuleRestoreMessage("Checking the selected backup...");

      const readSelectedEntry = (relativePath: string) =>
        bridge.readRestoreEntry(restoreToken!, relativePath);

      // Verify every browser record can be safely decoded before changing
      // any live project storage.
      await validateModuleBrowserBackupEntries(
        moduleId,
        opened.browserEntries,
        readSelectedEntry,
      );

      setModuleRestoreMessage("Creating a verified pre-restore backup...");

      const rollbackStarted = await bridge.beginRestoreRollback(restoreToken);

      if (!rollbackStarted.ok || !rollbackStarted.token) {
        throw new Error("Could not start the automatic pre-restore backup.");
      }

      rollbackToken = rollbackStarted.token;
      let rollbackEntriesWritten = 0;

      for await (const entry of collectModuleBrowserBackupEntries(moduleId)) {
        await bridge.writeBackupEntry(
          rollbackToken,
          entry.path,
          entry.contents,
        );
        rollbackEntriesWritten++;
        setModuleRestoreMessage(
          `Protecting current ${moduleLabel} data: ${rollbackEntriesWritten} browser entries saved...`,
        );
      }

      const rollbackFinished = await bridge.finishBackup(rollbackToken);

      if (
        !rollbackFinished.ok ||
        !rollbackFinished.verified ||
        !rollbackFinished.directoryPath
      ) {
        throw new Error("The automatic pre-restore backup could not be verified.");
      }

      rollbackCreated = true;
      rollbackDirectoryName = rollbackFinished.directoryName;

      setModuleRestoreMessage("Restoring verified native project files...");

      const nativeResult = await bridge.applyNativeRestore(restoreToken);

      if (!nativeResult.ok) {
        throw new Error("Native module data could not be restored.");
      }

      setModuleRestoreMessage("Restoring browser project records...");

      await restoreModuleBrowserBackupEntries(
        moduleId,
        opened.browserEntries,
        readSelectedEntry,
      );

      await bridge.finishRestore(restoreToken);
      restoreToken = null;

      setModuleRestoreMessage(
        `Restore completed for ${moduleLabel}. Your previous data is safely backed up in ${rollbackDirectoryName}. Close and reopen KatZ Studio to load the restored project.`,
      );
    } catch (error) {
      const originalMessage =
        error instanceof Error ? error.message : String(error);

      if (rollbackToken) {
        await bridge.abortBackup(rollbackToken).catch(() => undefined);
      }

      if (restoreToken && rollbackCreated) {
        try {
          setModuleRestoreMessage(
            "A restore step failed. Reinstating the pre-restore data...",
          );

          const rollback = await bridge.activateRollback(restoreToken);

          await bridge.applyNativeRestore(restoreToken);

          await restoreModuleBrowserBackupEntries(
            moduleId,
            rollback.browserEntries,
            relativePath => bridge.readRestoreEntry(
              restoreToken!,
              relativePath,
            ),
          );

          await bridge.finishRestore(restoreToken);
          restoreToken = null;

          setModuleRestoreMessage(
            `Restore was stopped: ${originalMessage}. Your previous module data was reinstated. The verified safety backup remains at ${rollbackDirectoryName}. Close and reopen KatZ Studio.`,
          );
        } catch (rollbackError) {
          const rollbackMessage = rollbackError instanceof Error
            ? rollbackError.message
            : String(rollbackError);

          setModuleRestoreMessage(
            `Restore failed: ${originalMessage}. Automatic rollback also needs attention: ${rollbackMessage}. Do not delete anything. Keep the verified pre-restore backup: ${rollbackDirectoryName}.`,
          );
        }
      } else {
        if (restoreToken) {
          await bridge.abortRestore(restoreToken).catch(() => undefined);
          restoreToken = null;
        }

        setModuleRestoreMessage(`Restore failed: ${originalMessage}`);
      }
    } finally {
      setModuleRestoreBusy(null);
    }
  }

  const [commandCenterOpen, setCommandCenterOpen] = useState(false);
  const [assetBrowserOpen, setAssetBrowserOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [appTheme, setAppTheme] = useState<AppTheme>(() => {
    try {
      const themeKey = "katz-studio.theme";
      const migrationKey = "katz-studio.theme.blossom-default-v1";
      let saved = window.localStorage.getItem(themeKey);

      if (window.localStorage.getItem(migrationKey) !== "1") {
        // Midnight was the previous first-run default; move that default to Blossom.
        if (!saved || saved === "midnight") {
          saved = "blossom";
          window.localStorage.setItem(themeKey, saved);
        }
        window.localStorage.setItem(migrationKey, "1");
      }

      return saved === "classic-inverted" ||
        APP_THEMES.some(item => item.id === saved)
        ? saved as AppTheme
        : "blossom";
    } catch {
      return "blossom";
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
  const [strokeSmoothing, setStrokeSmoothing] = useState<number>(() => {
    try {
      const saved = window.localStorage.getItem("katz-studio.strokeSmoothing");
      const parsed = saved === null ? 35 : Number(saved);
      return Number.isFinite(parsed)
        ? Math.max(0, Math.min(100, parsed))
        : 35;
    } catch {
      return 35;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(
        "katz-studio.strokeSmoothing",
        String(strokeSmoothing)
      );
    } catch {
      // Keep the setting for this session if storage is unavailable.
    }
  }, [strokeSmoothing]);

  const [pressureSizeSensitivity, setPressureSizeSensitivity] =
    useState<number>(() => {
      try {
        return Math.max(0, Math.min(100, Number(localStorage.getItem("katz-studio.pressureSize") ?? 70)));
      } catch { return 70; }
    });
  const [pressureOpacitySensitivity, setPressureOpacitySensitivity] =
    useState<number>(() => {
      try {
        return Math.max(0, Math.min(100, Number(localStorage.getItem("katz-studio.pressureOpacity") ?? 25)));
      } catch { return 25; }
    });
  const [tiltSensitivity, setTiltSensitivity] =
    useState<number>(() => {
      try {
        return Math.max(0, Math.min(100, Number(localStorage.getItem("katz-studio.tiltSensitivity") ?? 35)));
      } catch { return 35; }
    });

  useEffect(() => {
    try {
      localStorage.setItem("katz-studio.pressureSize", String(pressureSizeSensitivity));
      localStorage.setItem("katz-studio.pressureOpacity", String(pressureOpacitySensitivity));
      localStorage.setItem("katz-studio.tiltSensitivity", String(tiltSensitivity));
    } catch { /* Keep settings for this session. */ }
  }, [pressureSizeSensitivity, pressureOpacitySensitivity, tiltSensitivity]);

  const [strokeTaperStart, setStrokeTaperStart] = useState<number>(() => {
    try {
      const value = Number(localStorage.getItem("katz-studio.strokeTaperStart") ?? 0);
      return Number.isFinite(value) ? Math.max(0, Math.min(49, value)) : 0;
    } catch { return 0; }
  });
  const [strokeTaperEnd, setStrokeTaperEnd] = useState<number>(() => {
    try {
      const value = Number(localStorage.getItem("katz-studio.strokeTaperEnd") ?? 0);
      return Number.isFinite(value) ? Math.max(0, Math.min(49, value)) : 0;
    } catch { return 0; }
  });

  useEffect(() => {
    try {
      localStorage.setItem("katz-studio.strokeTaperStart", String(strokeTaperStart));
      localStorage.setItem("katz-studio.strokeTaperEnd", String(strokeTaperEnd));
    } catch { /* Keep settings for this session. */ }
  }, [strokeTaperStart, strokeTaperEnd]);

  const [speedSizeSensitivity, setSpeedSizeSensitivity] = useState<number>(() => {
    try {
      const value = Number(localStorage.getItem("katz-studio.speedSize") ?? 30);
      return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 30;
    } catch { return 30; }
  });

  useEffect(() => {
    try {
      localStorage.setItem("katz-studio.speedSize", String(speedSizeSensitivity));
    } catch { /* Keep setting for this session. */ }
  }, [speedSizeSensitivity]);

  const [customBrushPresets, setCustomBrushPresets] = useState<BrushPreset[]>(() => {
    try {
      return parseCustomBrushPresets(
        localStorage.getItem("katz-studio.customBrushPresets")
      );
    } catch {
      return [];
    }
  });
  const [selectedBrushPresetId, setSelectedBrushPresetId] = useState("");
  const [brushPresetName, setBrushPresetName] = useState("");
  const [brushPresetTransferMessage, setBrushPresetTransferMessage] = useState("");
  const brushPresetImportInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(
        "katz-studio.customBrushPresets",
        JSON.stringify(customBrushPresets)
      );
    } catch {
      // Custom presets remain available for this session.
    }
  }, [customBrushPresets]);

  const [symmetryMirrorX, setSymmetryMirrorX] = useState<boolean>(() => {
    try {
      return localStorage.getItem("katz-studio.symmetryMirrorX") === "true";
    } catch { return false; }
  });
  const [symmetryMirrorY, setSymmetryMirrorY] = useState<boolean>(() => {
    try {
      return localStorage.getItem("katz-studio.symmetryMirrorY") === "true";
    } catch { return false; }
  });
  const [symmetryAxisX, setSymmetryAxisX] = useState<number>(() => {
    try {
      const value = Number(localStorage.getItem("katz-studio.symmetryAxisX") ?? CANVAS_WIDTH / 2);
      return Number.isFinite(value) ? Math.max(0, Math.min(CANVAS_WIDTH, value)) : CANVAS_WIDTH / 2;
    } catch { return CANVAS_WIDTH / 2; }
  });
  const [symmetryAxisY, setSymmetryAxisY] = useState<number>(() => {
    try {
      const value = Number(localStorage.getItem("katz-studio.symmetryAxisY") ?? CANVAS_HEIGHT / 2);
      return Number.isFinite(value) ? Math.max(0, Math.min(CANVAS_HEIGHT, value)) : CANVAS_HEIGHT / 2;
    } catch { return CANVAS_HEIGHT / 2; }
  });

  useEffect(() => {
    try {
      localStorage.setItem("katz-studio.symmetryMirrorX", String(symmetryMirrorX));
      localStorage.setItem("katz-studio.symmetryMirrorY", String(symmetryMirrorY));
      localStorage.setItem("katz-studio.symmetryAxisX", String(symmetryAxisX));
      localStorage.setItem("katz-studio.symmetryAxisY", String(symmetryAxisY));
    } catch { /* Keep symmetry settings for this session. */ }
  }, [symmetryMirrorX, symmetryMirrorY, symmetryAxisX, symmetryAxisY]);

  const history = useEditorStore((state) => state.history);
  const historyIndex = useEditorStore((state) => state.historyIndex);

  const shapes = history[historyIndex] ?? EMPTY_SHAPES;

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

  const allBrushPresets = [...BUILT_IN_BRUSH_PRESETS, ...customBrushPresets];
  const selectedBrushPreset = allBrushPresets.find(
    (preset) => preset.id === selectedBrushPresetId
  );
  const selectedBrushPresetIsCustom = customBrushPresets.some(
    (preset) => preset.id === selectedBrushPresetId
  );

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
  const freehandRawRef = useRef<Point[]>([]);
  const freehandFilterRef = useRef<FreehandFilterState | null>(null);
  const freehandDeviceRef = useRef<"mouse" | "pen" | "touch">("mouse");

  const [previewShapes, setPreviewShapes] =
    useState<CanvasShape[] | null>(null);

  const [draftShape, setDraftShape] =
    useState<CanvasShape | null>(null);

  const [freehandPoints, setFreehandPoints] =
    useState<Point[]>([]);

  const [maskPaintTargetId, setMaskPaintTargetId] =
    useState<string | null>(null);
  const [maskPaintColor, setMaskPaintColor] =
    useState<"black" | "white">("black");
  const [maskBrushSize, setMaskBrushSize] = useState(48);
  const [maskPaintPreview, setMaskPaintPreview] =
    useState<MaskPaintDraft | null>(null);
  const maskPaintStrokeRef = useRef<MaskPaintDraft | null>(null);

  const [pointerTelemetry, setPointerTelemetry] = useState({
    device: "mouse" as "mouse" | "pen" | "touch",
    pressure: 1,
    tiltX: 0,
    tiltY: 0,
    twist: 0,
  });

  const [selectionGesture, setSelectionGesture] =
    useState<SelectionGesture | null>(null);

  const selectionGestureRef = useRef<SelectionGesture | null>(null);
  const eraserTouchedRef = useRef<Set<string>>(new Set());
  const eraserTrailRef = useRef<Point[]>([]);
  const eraserChangedRef = useRef(false);
  const eraserActiveRef = useRef(false);

  const [ready, setReady] = useState(false);
  const [saveStatus, setSaveStatus] = useState("Loading...");

  useEffect(() => {
    const handleSharedDrawingImage = (event: Event) => {
      const request = (event as CustomEvent<StudioAssetUseRequest>).detail;
      if (
        !request ||
        request.workspace !== "drawing" ||
        request.asset.kind !== "image"
      ) {
        return;
      }

      void (async () => {
        try {
          const downloadedFile = await fetchStudioAssetFile(request.asset);
          const extension = downloadedFile.name.toLowerCase().split(".").pop() ?? "";
          const mimeByExtension: Record<string, string> = {
            png: "image/png",
            jpg: "image/jpeg",
            jpeg: "image/jpeg",
            webp: "image/webp",
          };
          const allowedTypes = ["image/png", "image/jpeg", "image/webp"];
          const mime = allowedTypes.includes(downloadedFile.type)
            ? downloadedFile.type
            : mimeByExtension[extension];

          if (!mime) {
            throw new Error("Drawing supports PNG, JPEG and WebP images.");
          }
          if (downloadedFile.size === 0 || downloadedFile.size > 25 * 1024 * 1024) {
            throw new Error("Images must be between 1 byte and 25 MB.");
          }

          const file = downloadedFile.type === mime
            ? downloadedFile
            : new File([downloadedFile], downloadedFile.name, { type: mime });

          const imageData = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => typeof reader.result === "string"
              ? resolve(reader.result)
              : reject(new Error("Could not read the selected image."));
            reader.onerror = () => reject(new Error("Could not read the selected image."));
            reader.readAsDataURL(file);
          });

          const image = new Image();
          await new Promise<void>((resolve, reject) => {
            image.onload = () => resolve();
            image.onerror = () => reject(new Error("The selected file is not a valid image."));
            image.src = imageData;
          });

          if (
            image.naturalWidth < 1 ||
            image.naturalHeight < 1 ||
            image.naturalWidth * image.naturalHeight > 16000000
          ) {
            throw new Error("Image dimensions exceed the 16 megapixel limit.");
          }

          const scale = Math.min(
            1,
            (CANVAS_WIDTH * 0.9) / image.naturalWidth,
            (CANVAS_HEIGHT * 0.9) / image.naturalHeight,
          );
          const width = Math.max(1, Math.round(image.naturalWidth * scale));
          const height = Math.max(1, Math.round(image.naturalHeight * scale));

          const imageShape: CanvasShape = {
            id: crypto.randomUUID(),
            type: "image",
            x: (CANVAS_WIDTH - width) / 2,
            y: (CANVAS_HEIGHT - height) / 2,
            width,
            height,
            fill: "none",
            stroke: "none",
            strokeWidth: 0,
            name: file.name,
            imageData,
            imageMime: mime,
            visible: true,
            locked: false,
          };

          // Read the latest store state after the asynchronous file load,
          // so edits made while the image was loading are not overwritten.
          const editor = useEditorStore.getState();
          const currentShapes = editor.history[editor.historyIndex] ?? [];
          editor.commitShapes([...currentShapes, imageShape]);
          editor.setSelectedIds([imageShape.id]);
          setSaveStatus(`Imported ${file.name} into Drawing`);
        } catch (error) {
          setSaveStatus(
            error instanceof Error
              ? `Image import failed: ${error.message}`
              : "Image import failed.",
          );
        }
      })();
    };

    window.addEventListener(STUDIO_ASSET_USE_EVENT, handleSharedDrawingImage);
    return () => window.removeEventListener(STUDIO_ASSET_USE_EVENT, handleSharedDrawingImage);
  }, []);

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

  const [collapsedLayerGroups, setCollapsedLayerGroups] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(
        localStorage.getItem("katz-studio.collapsedLayerGroups") ?? "[]"
      );
      return Array.isArray(saved)
        ? saved.filter((value): value is string => typeof value === "string")
        : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        "katz-studio.collapsedLayerGroups",
        JSON.stringify(collapsedLayerGroups)
      );
    } catch {
      // Collapse state remains available for this session.
    }
  }, [collapsedLayerGroups]);

  const displayShapes = previewShapes ?? shapes;
  const layerStackEntries = getLayerStackEntries(shapes);

  const selectedShapes = displayShapes.filter((shape) =>
    selectedIds.includes(shape.id)
  );

  const selectedShape =
    selectedIds.length === 1
      ? shapes.find((shape) => shape.id === selectedIds[0])
      : undefined;

  const selectedGradientHandlePoints =
    selectedShapes.length === 1
      ? getGradientHandlePoints(selectedShapes[0])
      : null;

  const selectedLayerShapes = shapes.filter((shape) =>
    selectedIds.includes(shape.id)
  );
  const primarySelectedLayer = selectedLayerShapes[0];
  const selectedLayerOpacity = primarySelectedLayer
    ? getLayerOpacity(primarySelectedLayer)
    : 100;
  const selectedLayerBlendMode = primarySelectedLayer
    ? getLayerBlendMode(primarySelectedLayer)
    : "normal";
  const mixedLayerOpacity = selectedLayerShapes.some(
    (shape) => getLayerOpacity(shape) !== selectedLayerOpacity
  );
  const mixedLayerBlendMode = selectedLayerShapes.some(
    (shape) => getLayerBlendMode(shape) !== selectedLayerBlendMode
  );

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

  // Restore the primary document or offer a newer interrupted-save snapshot.
  useEffect(() => {
    let active = true;

    async function restoreLocalDocument() {
      try {
        const saved = await loadLocalDocumentRecord();
        const recovery = await loadRecoverySnapshot<CanvasShape[]>(
          DRAWING_RECOVERY_KEY,
        );
        if (!active) return;

        let document = saved?.shapes ?? null;
        let recovered = false;

        if (recovery && !Array.isArray(recovery.data)) {
          void clearRecoverySnapshot(DRAWING_RECOVERY_KEY).catch(() => undefined);
        } else if (
          recovery &&
          Array.isArray(recovery.data) &&
          isRecoveryNewer(recovery, saved?.savedAt ?? 0)
        ) {
          const savedAt = new Date(recovery.savedAt).toLocaleString();
          const shouldRecover = window.confirm(
            `A newer Drawing recovery snapshot from ${savedAt} is available.\\n\\n` +
            `Restore that version?`,
          );

          if (shouldRecover) {
            document = recovery.data;
            recovered = true;
          } else {
            void clearRecoverySnapshot(DRAWING_RECOVERY_KEY).catch(() => undefined);
          }
        }

        if (document !== null) replaceDocument(document);
        setSaveStatus(recovered ? "Recovered drawing snapshot" : "Saved locally");
      } catch (error) {
        console.error("Could not load local project:", error);
        if (active) setSaveStatus("Storage unavailable");
      } finally {
        if (active) setReady(true);
      }
    }

    void restoreLocalDocument();

    return () => {
      active = false;
    };
  }, [replaceDocument]);

  // Save recovery first, then the primary document with the same timestamp.
  useEffect(() => {
    if (!ready) return;

    const timeout = window.setTimeout(async () => {
      setSaveStatus("Saving...");
      const savedAt = Date.now();

      try {
        await saveRecoverySnapshot(DRAWING_RECOVERY_KEY, shapes, savedAt);
      } catch (error) {
        console.warn("Drawing recovery snapshot could not be saved:", error);
      }

      try {
        await saveLocalDocument(shapes, savedAt);
        setSaveStatus("Saved locally");
      } catch (error) {
        console.error(error);
        setSaveStatus("Save failed; recovery copy may be available");
      }
    }, 400);

    return () => window.clearTimeout(timeout);
  }, [shapes, ready]);

  // Keyboard shortcuts.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandCenterOpen(true);
        return;
      }

      // Drawing shortcuts must not run while another studio is active.
      if (workspaceMode !== "drawing") return;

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
          .map((shape) => cloneClipboardData(shape));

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
            ...cloneClipboardData(shape),
            id: crypto.randomUUID(),
            name: shape.name ? `${shape.name} copy` : undefined,
            x: shape.x + 20,
            y: shape.y + 20,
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

        if (tool) {
          setActiveTool(tool.id);
          if (tool.id === "freehand") setColorTarget("stroke");
        }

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
    setCommandCenterOpen,
    workspaceMode,
  ]);


  useEffect(() => {
    const handleStudioCommand = (event: Event) => {
      const request = (event as CustomEvent<StudioCommandRequest>).detail;
      if (!request || workspaceMode !== "drawing") return;

      switch (request.id) {
        case "drawing.select-all":
          setSelectedIds(shapes.map((shape) => shape.id));
          setActiveTool("select");
          break;

        case "drawing.copy":
          clipboardRef.current = shapes
            .filter((shape) =>
              selectedIds.includes(shape.id) &&
              !shape.locked &&
              shape.visible !== false
            )
            .map((shape) => cloneClipboardData(shape));
          break;

        case "drawing.paste":
        case "drawing.duplicate": {
          const source = request.id === "drawing.duplicate"
            ? shapes.filter((shape) =>
                selectedIds.includes(shape.id) &&
                !shape.locked &&
                shape.visible !== false
              )
            : clipboardRef.current;

          if (source.length === 0) break;

          const copies = source.map((shape) => ({
            ...cloneClipboardData(shape),
            id: crypto.randomUUID(),
            name: shape.name ? `${shape.name} copy` : undefined,
            x: shape.x + 20,
            y: shape.y + 20,
          }));

          commitShapes([...shapes, ...copies]);
          setSelectedIds(copies.map((shape) => shape.id));
          break;
        }

        case "drawing.delete": {
          const idSet = new Set(selectedIds);
          commitShapes(
            shapes.filter((shape) => !idSet.has(shape.id) || shape.locked)
          );
          setSelectedIds(
            selectedIds.filter((id) =>
              shapes.some((shape) => shape.id === id && shape.locked)
            )
          );
          break;
        }
      }
    };

    window.addEventListener(STUDIO_COMMAND_EVENT, handleStudioCommand);
    return () => window.removeEventListener(STUDIO_COMMAND_EVENT, handleStudioCommand);
  }, [workspaceMode, shapes, selectedIds, commitShapes, setSelectedIds, setActiveTool]);

  function applyPatch(patch: Partial<CanvasShape>) {
    const editableIds = selectedIds.filter((id) => {
      const shape = shapes.find((item) => item.id === id);
      return shape && !shape.locked && shape.visible !== false;
    });

    if (editableIds.length > 0) {
      patchShapes(editableIds, patch);
    }
  }

  function applySelectedLayerAppearance(patch: LayerAppearancePatch) {
    const editableIds = selectedIds.filter((id) => {
      const shape = shapes.find((item) => item.id === id);
      return shape && !shape.locked && shape.visible !== false;
    });

    if (editableIds.length === 0) return;

    commitShapes(
      applyLayerAppearance(shapes, editableIds, patch)
    );
  }

  function handleFillChange(color: string) {
    setFillColor(color);
    applyPatch({ fill: color, fillGradient: undefined });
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

  function getCurrentBrushPresetSettings(): BrushPresetSettings {
    return {
      brushType,
      strokeWidth,
      strokeColor,
      strokeSmoothing,
      pressureSizeSensitivity,
      pressureOpacitySensitivity,
      tiltSensitivity,
      strokeTaperStart,
      strokeTaperEnd,
      speedSizeSensitivity,
    };
  }

  function applyBrushPreset(preset: BrushPreset) {
    setBrushType(preset.brushType);
    setStrokeWidth(preset.strokeWidth);
    setStrokeColor(preset.strokeColor);
    setStrokeSmoothing(preset.strokeSmoothing);
    setPressureSizeSensitivity(preset.pressureSizeSensitivity);
    setPressureOpacitySensitivity(preset.pressureOpacitySensitivity);
    setTiltSensitivity(preset.tiltSensitivity);
    setStrokeTaperStart(preset.strokeTaperStart);
    setStrokeTaperEnd(preset.strokeTaperEnd);
    setSpeedSizeSensitivity(preset.speedSizeSensitivity);
    setActiveTool("freehand");
    setColorTarget("stroke");
    setColorTarget("stroke");
  }

  function createCustomPresetId() {
    return `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
  }

  function saveCurrentBrushPreset() {
    const name = brushPresetName.trim().slice(0, 48);
    if (!name) return;

    const preset: BrushPreset = {
      id: createCustomPresetId(),
      name,
      ...getCurrentBrushPresetSettings(),
    };

    setCustomBrushPresets((current) => [...current, preset]);
    setSelectedBrushPresetId(preset.id);
    setBrushPresetName("");
  }

  function duplicateSelectedBrushPreset() {
    const name = brushPresetName.trim().slice(0, 48);
    if (!selectedBrushPreset || !name) return;

    const duplicate: BrushPreset = {
      ...selectedBrushPreset,
      id: createCustomPresetId(),
      name,
    };

    setCustomBrushPresets((current) => [...current, duplicate]);
    setSelectedBrushPresetId(duplicate.id);
    setBrushPresetName("");
  }

  function updateSelectedBrushPreset() {
    if (!selectedBrushPresetIsCustom || !selectedBrushPreset) return;

    const settings = getCurrentBrushPresetSettings();
    setCustomBrushPresets((current) =>
      current.map((preset) =>
        preset.id === selectedBrushPreset.id
          ? { ...preset, ...settings }
          : preset
      )
    );
  }

  function renameSelectedBrushPreset() {
    const name = brushPresetName.trim().slice(0, 48);
    if (!selectedBrushPresetIsCustom || !selectedBrushPreset || !name) return;

    setCustomBrushPresets((current) =>
      current.map((preset) =>
        preset.id === selectedBrushPreset.id
          ? { ...preset, name }
          : preset
      )
    );
    setBrushPresetName("");
  }

  function deleteSelectedBrushPreset() {
    if (!selectedBrushPresetIsCustom || !selectedBrushPreset) return;
    if (!window.confirm(`Delete the brush preset "${selectedBrushPreset.name}"?`)) {
      return;
    }

    setCustomBrushPresets((current) =>
      current.filter((preset) => preset.id !== selectedBrushPreset.id)
    );
    setSelectedBrushPresetId("");
    setBrushPresetName("");
  }

  function exportCustomBrushPresets() {
    if (customBrushPresets.length === 0) return;

    try {
      const content = serializeBrushPresetFile(customBrushPresets);
      const blob = new Blob([content], { type: "application/json" });
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement("a");

      anchor.href = url;
      anchor.download = "katz-studio-brush-presets.katzbrushes";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

      window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
      setBrushPresetTransferMessage(
        `Exported ${customBrushPresets.length} custom preset(s).`
      );
    } catch {
      setBrushPresetTransferMessage("Could not export the brush presets.");
    }
  }

  async function importCustomBrushPresets(file: File) {
    try {
      if (file.size > 1024 * 1024) {
        throw new Error("Brush preset files must be smaller than 1 MB.");
      }

      const imported = parseBrushPresetFile(await file.text());
      const result = mergeImportedBrushPresets(
        customBrushPresets,
        imported,
        createCustomPresetId
      );

      if (result.added > 0) {
        setCustomBrushPresets(result.presets);
        setSelectedBrushPresetId(
          result.presets[result.presets.length - 1].id
        );
      }

      setBrushPresetTransferMessage(
        `Imported ${result.added} preset(s). ${result.skipped} duplicate(s) skipped.`
      );
    } catch (error) {
      setBrushPresetTransferMessage(
        error instanceof Error
          ? error.message
          : "Could not import the brush presets."
      );
    }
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

  function beginMaskStroke(
    event: {
      pointerId: number;
      button: number;
      preventDefault: () => void;
      stopPropagation: () => void;
    },
    point: Point,
  ) {
    if (event.button !== 0 || !maskPaintTargetId) return;

    const targetId = maskPaintTargetId;
    const target = shapes.find((shape) => shape.id === targetId);
    const mask = target ? normalizeLayerMask(target.layerMask) : null;

    if (
      !target ||
      target.locked ||
      !selectedIds.includes(targetId) ||
      !mask ||
      !mask.enabled
    ) return;

    event.preventDefault();
    event.stopPropagation();

    const storedColor = mask.inverted
      ? (maskPaintColor === "black" ? "white" : "black")
      : maskPaintColor;

    const draft: MaskPaintDraft = {
      shapeId: targetId,
      pointerId: event.pointerId,
      stroke: {
        id: crypto.randomUUID(),
        points: [{ x: point.x, y: point.y }],
        width: maskBrushSize,
        color: storedColor,
        opacity: 1,
      },
    };

    maskPaintStrokeRef.current = draft;
    setMaskPaintPreview(draft);
    svgRef.current?.setPointerCapture(event.pointerId);
  }

  function handleShapePointerDown(
    event: PointerEvent<SVGGElement>,
    shape: CanvasShape
  ) {
    if (maskPaintTargetId) {
      if (
        shape.id === maskPaintTargetId &&
        selectedIds.includes(maskPaintTargetId)
      ) {
        event.stopPropagation();
        if (svgRef.current) {
          beginMaskStroke(event, getSvgPoint(event, svgRef.current));
        }
        return;
      }

      setMaskPaintTargetId(null);
    }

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

  function startGradientHandle(
    event: PointerEvent<SVGCircleElement>,
    handle: GradientHandle
  ) {
    event.stopPropagation();
    event.preventDefault();

    if (
      activeTool !== "select" ||
      selectedIds.length !== 1 ||
      !svgRef.current
    ) return;

    const shape = shapes.find((item) => item.id === selectedIds[0]);

    if (
      !shape ||
      shape.type === "freehand" ||
      !shape.fillGradient ||
      shape.locked ||
      shape.visible === false ||
      !getGradientHandlePoints(shape)
    ) return;

    interactionRef.current = {
      kind: "gradient",
      handle,
      shapeId: shape.id,
      originalShapes: shapes,
    };

    updatePreview(shapes);
    svgRef.current.setPointerCapture(event.pointerId);
  }

  function captureStylusPoint(
    event: PointerStrokeInput,
    point: Point
  ): Point {
    const sample = createStylusPoint(point, event);
    freehandDeviceRef.current = sample.device;

    setPointerTelemetry({
      device: sample.device,
      pressure: sample.point.pressure ?? 1,
      tiltX: sample.point.tiltX ?? 0,
      tiltY: sample.point.tiltY ?? 0,
      twist: sample.point.twist ?? 0,
    });

    return sample.point;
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

    if (maskPaintTargetId) {
      if (selectedIds.includes(maskPaintTargetId)) {
        beginMaskStroke(event, rawPoint);
        return;
      }
      setMaskPaintTargetId(null);
    }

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
      const sample = captureStylusPoint(event, point);
      const points = [sample];

      freehandRawRef.current = [sample];
      freehandFilterRef.current = {
        lastRaw: { ...sample },
        lastFiltered: { ...sample },
        lastTime: event.timeStamp,
        filteredSpeed: 0,
      };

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

    const maskDraft = maskPaintStrokeRef.current;
    if (maskDraft && maskDraft.pointerId === event.pointerId) {
      const points = maskDraft.stroke.points;
      const last = points[points.length - 1];

      if (!last || Math.hypot(rawPoint.x - last.x, rawPoint.y - last.y) >= 0.75) {
        const nextDraft: MaskPaintDraft = {
          ...maskDraft,
          stroke: {
            ...maskDraft.stroke,
            points: [...points, { x: rawPoint.x, y: rawPoint.y }],
          },
        };

        maskPaintStrokeRef.current = nextDraft;
        setMaskPaintPreview(nextDraft);
      }
      return;
    }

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
      if (interaction.kind === "gradient") {
        const originalShape = interaction.originalShapes.find(
          (shape) => shape.id === interaction.shapeId
        );

        if (!originalShape) return;

        const updatedShape = updateShapeGradientFromHandle(
          originalShape,
          interaction.handle,
          point
        );

        updatePreview(
          interaction.originalShapes.map((shape) =>
            shape.id === interaction.shapeId ? updatedShape : shape
          )
        );

        return;
      }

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
                ...p,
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

    // Process every available stylus sample, not only the browser's
    // potentially coalesced pointermove event.
    if (freehandRef.current) {
      const svg = svgRef.current;
      if (!svg) return;

      const pointerSamples = getCoalescedPointerEvents(event.nativeEvent);
      const rawPoints = freehandRawRef.current;
      let nextPoints = freehandRef.current;
      let changed = false;

      for (const pointerSample of pointerSamples) {
        const rawSamplePoint = getSvgPoint(pointerSample, svg);
        const samplePoint = snapToGrid
          ? snapDocumentPoint(rawSamplePoint)
          : rawSamplePoint;
        const sample = captureStylusPoint(pointerSample, samplePoint);

        const lastRaw = rawPoints[rawPoints.length - 1];
        if (!lastRaw) continue;

        const distance = Math.hypot(
          sample.x - lastRaw.x,
          sample.y - lastRaw.y
        );
        const pressureChanged =
          Math.abs((sample.pressure ?? 1) - (lastRaw.pressure ?? 1)) >= 0.025;
        const tiltChanged =
          Math.abs((sample.tiltX ?? 0) - (lastRaw.tiltX ?? 0)) >= 2 ||
          Math.abs((sample.tiltY ?? 0) - (lastRaw.tiltY ?? 0)) >= 2;
        const twistChanged =
          Math.abs((sample.twist ?? 0) - (lastRaw.twist ?? 0)) >= 3;

        if (
          distance < 1.5 &&
          !pressureChanged &&
          !tiltChanged &&
          !twistChanged
        ) {
          continue;
        }

        rawPoints.push(sample);

        const previousFilter = freehandFilterRef.current;
        if (!previousFilter) continue;

        const nextFilter = filterFreehandPoint(
          sample,
          previousFilter,
          strokeSmoothing,
          pointerSample.timeStamp
        );
        freehandFilterRef.current = nextFilter;

        const filteredSample: Point = {
          ...nextFilter.lastFiltered,
          pressure: sample.pressure,
          tiltX: sample.tiltX,
          tiltY: sample.tiltY,
          twist: sample.twist,
          speed: Math.max(0, Math.min(1, nextFilter.filteredSpeed / 900)),
        };

        nextPoints = [...nextPoints, filteredSample];
        freehandRef.current = nextPoints;
        changed = true;
      }

      if (changed) setFreehandPoints(nextPoints);
    }
  }

  function finishPointer() {
    const maskDraft = maskPaintStrokeRef.current;
    if (maskDraft) {
      maskPaintStrokeRef.current = null;
      setMaskPaintPreview(null);

      if (maskDraft.stroke.points.length > 0) {
        commitShapes(
          appendLayerMaskStroke(shapes, maskDraft.shapeId, maskDraft.stroke)
        );
      }
      return;
    }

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

    // Finish freehand brush stroke or single-point brush dab.
    if (freehandRef.current) {
      const points = freehandRef.current;

      if (points.length >= 1) {
        const shape = createFreehandShape(
          points,
          strokeColor,
          strokeWidth,
          brushType,
          {
            inputDevice: freehandDeviceRef.current,
            pressureSizeSensitivity,
            pressureOpacitySensitivity,
            tiltSensitivity,
            strokeTaperStart,
            strokeTaperEnd,
            speedSizeSensitivity,
          }
        );

        const symmetryShapes = createSymmetricFreehandShapes(shape, {
          mirrorX: symmetryMirrorX,
          mirrorY: symmetryMirrorY,
          axisX: symmetryAxisX,
          axisY: symmetryAxisY,
        });

        commitShapes([...shapes, ...symmetryShapes]);
        setSelectedIds(symmetryShapes.map(item => item.id));
      }

      freehandRef.current = null;
      freehandRawRef.current = [];
      freehandFilterRef.current = null;
      freehandDeviceRef.current = "mouse";
      setFreehandPoints([]);
    }
  }

  function cancelPointer() {
    maskPaintStrokeRef.current = null;
    setMaskPaintPreview(null);
    interactionRef.current = null;
    previewRef.current = null;
    selectionGestureRef.current = null;
    eraserActiveRef.current = false;
    eraserTouchedRef.current = new Set();
    eraserTrailRef.current = [];

    draftRef.current = null;
    freehandRef.current = null;
    freehandRawRef.current = [];
    freehandFilterRef.current = null;
    freehandDeviceRef.current = "mouse";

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

  function groupSelectedLayers() {
    const ids = selectedIds.filter((id) =>
      shapes.some((shape) => shape.id === id)
    );

    if (ids.length < 2) return;

    const existingGroups = new Set(
      shapes
        .map((shape) => shape.layerGroupId)
        .filter((id): id is string => Boolean(id))
    );

    const groupId =
      `layer-group-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

    const groupName = `Group ${existingGroups.size + 1}`;

    const next = createLayerGroup(shapes, ids, groupId, groupName);
    if (next === shapes) return;

    commitShapes(next);
    setCollapsedLayerGroups((current) =>
      current.filter((id) => id !== groupId)
    );
    setSelectedIds(ids);
  }

  function ungroupSelectedLayers() {
    const groupIds = [
      ...new Set(
        shapes
          .filter((shape) => selectedIds.includes(shape.id))
          .map((shape) => shape.layerGroupId)
          .filter((id): id is string => Boolean(id))
      ),
    ];

    if (groupIds.length === 0) return;

    commitShapes(ungroupLayerGroups(shapes, groupIds));
    setCollapsedLayerGroups((current) =>
      current.filter((id) => !groupIds.includes(id))
    );
  }

  function toggleGroupVisibility(groupId: string) {
    const members = shapes.filter(
      (shape) => shape.layerGroupId === groupId
    );
    if (members.length === 0) return;

    const allVisible = members.every(
      (shape) => shape.visible !== false
    );

    commitShapes(
      setLayerGroupVisibility(shapes, groupId, !allVisible)
    );

    if (allVisible) {
      const memberIds = new Set(members.map((shape) => shape.id));
      setSelectedIds(
        selectedIds.filter((id) => !memberIds.has(id))
      );
    }
  }

  function toggleGroupLock(groupId: string) {
    const members = shapes.filter(
      (shape) => shape.layerGroupId === groupId
    );
    if (members.length === 0) return;

    const allLocked = members.every((shape) => shape.locked === true);

    commitShapes(
      setLayerGroupLocked(shapes, groupId, !allLocked)
    );
  }

  function toggleGroupCollapsed(groupId: string) {
    setCollapsedLayerGroups((current) =>
      current.includes(groupId)
        ? current.filter((id) => id !== groupId)
        : [...current, groupId]
    );
  }

  function beginGroupRename(groupId: string, name: string) {
    setRenamingId(groupId);
    setRenameDraft(name);
  }

  function finishGroupRename(groupId: string) {
    const name = renameDraft.trim() || "Group";
    const memberIds = shapes
      .filter((shape) => shape.layerGroupId === groupId)
      .map((shape) => shape.id);

    if (memberIds.length > 0) {
      commitShapes(
        shapes.map((shape) =>
          shape.layerGroupId === groupId
            ? { ...shape, layerGroupName: name }
            : shape
        )
      );
    }

    setRenamingId(null);
    setRenameDraft("");
  }

  function renderLayerRow(shape: CanvasShape, grouped = false) {
    const Icon =
      shape.type === "image"
        ? ImageIcon
        : shape.type === "rect"
          ? Square
          : shape.type === "ellipse"
            ? Circle
            : shape.type === "freehand"
              ? Pencil
              : Type;

    const layerIndex = shapes.findIndex(
      (item) => item.id === shape.id
    );

    const visible = shape.visible !== false;
    const locked = shape.locked === true;

    const fallbackName =
      shape.type === "image"
        ? `Image ${layerIndex + 1}`
        : shape.type === "text"
          ? shape.text || "Text"
          : shape.type === "freehand"
            ? `Brush stroke ${layerIndex + 1}`
            : `${shape.type === "rect" ? "Rectangle" : "Ellipse"} ${layerIndex + 1}`;

    const layerName = shape.name || fallbackName;

    return (
      <div
        className={`layer-row ${grouped ? "layer-child-row" : ""} ${selectedIds.includes(shape.id) ? "selected" : ""} ${!visible ? "layer-hidden" : ""} ${locked ? "layer-locked" : ""}`}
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
          {STUDIO_MODULES.filter(module =>
            enabledModules[module.id] &&
            isStudioModuleRuntimeAvailable(module.id)
          ).map(
            ({ id, label, description }) => (
              <button
                key={id}
                type="button"
                className={`workspace-mode-button ${workspaceMode === id ? "active" : ""}`}
                aria-pressed={workspaceMode === id}
                onClick={() => setWorkspaceMode(id)}
                title={description}
              >
                {label}
              </button>
            ),
          )}

          <details className="kc-options-wrap module-manager-menu">
            <summary className="kc-options-button">
              <Settings size={16} />
              <span>Modules</span>
            </summary>
            <div className="kc-options-popover module-manager-popover">
              <strong>Studio modules</strong>
              <p className="module-manager-intro">
                Enable the workspaces you use. Disabled workspaces are removed
                from navigation and their editor interface is unmounted.
                Project data and settings are kept.
              </p>

              <div className="module-manager-install">
                <button
                  type="button"
                  className="kc-options-button"
                  disabled={!window.katzStudioModules || moduleInstallBusy}
                  onClick={() => void installStudioModulePackage()}
                >
                  {moduleInstallBusy ? "Installing module..." : "Install module package..."}
                </button>
                {moduleInstallMessage ? (
                  <p className="module-manager-note" role="status">
                    {moduleInstallMessage}
                  </p>
                ) : null}
                {!window.katzStudioModules ? (
                  <p className="module-manager-note">
                    Package installation is available in the desktop app.
                  </p>
                ) : null}
              </div>

              <div className="module-manager-list">
                {STUDIO_MODULES.map(module => (
                  <div className="module-manager-row" key={module.id}>
                    <label className="module-manager-item">
                      <input
                        type="checkbox"
                        checked={enabledModules[module.id]}
                        disabled={
                          (!isStudioModuleRuntimeAvailable(module.id) &&
                            !enabledModules[module.id]) ||
                          (enabledModules[module.id] && enabledModuleCount <= 1)
                        }
                        onChange={event => setStudioModuleEnabled(
                          module.id,
                          event.currentTarget.checked,
                        )}
                      />
                      <span>
                        <strong>{module.label}</strong>
                        <small>{module.description}</small>
                        <small>
                          {module.id === "drawing"
                            ? "Included in the core app"
                            : !window.katzStudioModules
                              ? import.meta.env.DEV
                                ? "Available in browser development mode"
                                : "Not installed — install its module package"
                              : moduleInstallStatus?.modules.find(
                                  item => item.id === module.id,
                                )?.installed
                                ? moduleInstallStatus.modules.find(
                                    item => item.id === module.id,
                                  )?.healthy
                                  ? "External package installed"
                                  : "Installed package failed integrity checks"
                                : "Not installed — install its module package"}
                        </small>
                      </span>
                    </label>
                    <div className="module-manager-actions">
                      <button
                        type="button"
                        className="module-backup-button"
                        disabled={
                          !window.katzStudioModules ||
                          moduleBackupBusy !== null ||
                          moduleRestoreBusy !== null
                        }
                        onClick={() => void backupStudioModule(module.id)}
                      >
                        {moduleBackupBusy === module.id ? "Backing up..." : "Back up"}
                      </button>
                      <button
                        type="button"
                        className="module-restore-button"
                        disabled={
                          !window.katzStudioModules ||
                          moduleBackupBusy !== null ||
                          moduleRestoreBusy !== null ||
                          workspaceMode === module.id
                        }
                        title={
                          workspaceMode === module.id
                            ? "Switch to another workspace before restoring."
                            : "Restore this module from a verified backup."
                        }
                        onClick={() => void restoreStudioModule(module.id)}
                      >
                        {moduleRestoreBusy === module.id ? "Restoring..." : "Restore"}
                      </button>

                      {module.id !== "drawing" &&
                        moduleInstallStatus?.modules.find(
                          item => item.id === module.id,
                        )?.installed ? (
                        <button
                          type="button"
                          className="module-restore-button"
                          disabled={
                            !moduleInstallStatus.modules.find(
                              item => item.id === module.id,
                            )?.removable ||
                            enabledModules[module.id] ||
                            workspaceMode === module.id ||
                            moduleInstallBusy ||
                            moduleBackupBusy !== null ||
                            moduleRestoreBusy !== null
                          }
                          title={
                            enabledModules[module.id]
                              ? "Disable this workspace before uninstalling."
                              : "Uninstall only after selecting a verified backup created after installation."
                          }
                          onClick={() => void uninstallStudioModulePackage(module.id)}
                        >
                          Uninstall
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
              {moduleBackupMessage ? (
                <p className="module-manager-note" role="status" aria-live="polite">
                  {moduleBackupMessage}
                </p>
              ) : null}
              {moduleRestoreMessage ? (
                <p className="module-manager-note" role="status" aria-live="polite">
                  {moduleRestoreMessage}
                </p>
              ) : null}

              <p className="module-manager-note">
                At least one module must remain enabled.
              </p>
              <p className="module-manager-note">
                Optional modules can be uninstalled only after they are disabled
                and a verified backup created after installation is selected.
                Uninstall removes module code only; projects, recovery data,
                media and backups remain stored separately.
              </p>
            </div>
          </details>
        </nav>

        <div className="document-title">
          <span>{workspaceMode === "music" ? "Untitled music project" : "Untitled design"}</span>
          <span className="document-format">
            {workspaceMode === "drawing" ? "SVG" : workspaceMode === "animating" ? "2D ANIMATION" : workspaceMode === "video" ? "VIDEO" : "MUSIC"}
          </span>
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className="kc-options-button"
            title="Open shared Asset Browser"
            onClick={() => setAssetBrowserOpen(true)}
          >
            <FolderOpen size={16} />
            <span>Assets</span>
          </button>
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

      {workspaceMode === "drawing" && (
      <main className="editor-layout">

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
                onClick={() => { setActiveTool(id); if (id === "freehand") setColorTarget("stroke"); }}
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

            <div className="layer-group-toolbar">
              <button
                type="button"
                className="layer-group-button"
                disabled={selectedIds.filter((id) =>
                  shapes.some((shape) => shape.id === id)
                ).length < 2}
                onClick={groupSelectedLayers}
                title="Group selected layers"
              >
                <FolderPlus size={14} />
                Group
              </button>

              <button
                type="button"
                className="layer-group-button"
                disabled={!shapes.some(
                  (shape) =>
                    selectedIds.includes(shape.id) &&
                    Boolean(shape.layerGroupId)
                )}
                onClick={ungroupSelectedLayers}
                title="Ungroup selected layers"
              >
                Ungroup
              </button>
            </div>

            {shapes.length === 0 && (
              <div className="empty-layers">
                Your canvas is empty.

                <br />

                Choose a drawing tool to get started.
              </div>
            )}

            {layerStackEntries.map((entry) => {
              if (entry.type === "shape") {
                return renderLayerRow(entry.shape);
              }

              const group = entry;
              const collapsed = collapsedLayerGroups.includes(group.groupId);
              const visible = group.members.every(
                (shape) => shape.visible !== false
              );
              const locked = group.members.every(
                (shape) => shape.locked === true
              );
              const selected = group.members.some(
                (shape) => selectedIds.includes(shape.id)
              );

              return (
                <div className="layer-group-container" key={group.groupId}>
                  <div
                    className={`layer-row layer-group-row ${selected ? "selected" : ""} ${!visible ? "layer-hidden" : ""} ${locked ? "layer-locked" : ""}`}
                  >
                    {renamingId === group.groupId ? (
                      <input
                        className="layer-rename-input"
                        autoFocus
                        value={renameDraft}
                        onChange={(event) =>
                          setRenameDraft(event.currentTarget.value)
                        }
                        onBlur={() => finishGroupRename(group.groupId)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            finishGroupRename(group.groupId);
                          }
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
                          const ids = group.members.map((shape) => shape.id);
                          const allSelected = ids.every((id) =>
                            selectedIds.includes(id)
                          );

                          if (event.shiftKey && allSelected) {
                            setSelectedIds(
                              selectedIds.filter((id) => !ids.includes(id))
                            );
                          } else if (event.shiftKey) {
                            setSelectedIds([...selectedIds, ...ids]);
                          } else {
                            setSelectedIds(ids);
                          }
                        }}
                        onDoubleClick={() =>
                          beginGroupRename(group.groupId, group.groupName)
                        }
                        title="Click to select the group. Double-click to rename."
                      >
                        {collapsed
                          ? <Folder size={15} />
                          : <FolderOpen size={15} />}
                        <span>{group.groupName}</span>
                        <small className="layer-group-count">
                          {group.members.length}
                        </small>
                      </button>
                    )}

                    <div className="layer-actions">
                      <button
                        className="layer-action"
                        title={collapsed ? "Expand group" : "Collapse group"}
                        aria-label={collapsed ? "Expand group" : "Collapse group"}
                        aria-expanded={!collapsed}
                        onClick={() => toggleGroupCollapsed(group.groupId)}
                      >
                        {collapsed
                          ? <ChevronDown size={14} />
                          : <ChevronUp size={14} />}
                      </button>

                      <button
                        className="layer-action"
                        title={visible ? "Hide group" : "Show group"}
                        aria-label={visible ? "Hide group" : "Show group"}
                        onClick={() => toggleGroupVisibility(group.groupId)}
                      >
                        {visible ? <Eye size={14} /> : <EyeOff size={14} />}
                      </button>

                      <button
                        className={`layer-action ${locked ? "layer-action-locked" : ""}`}
                        title={locked ? "Unlock group" : "Lock group"}
                        aria-label={locked ? "Unlock group" : "Lock group"}
                        onClick={() => toggleGroupLock(group.groupId)}
                      >
                        {locked ? <Lock size={14} /> : <Unlock size={14} />}
                      </button>
                    </div>
                  </div>

                  {!collapsed && group.members.map((member) =>
                    renderLayerRow(member, true)
                  )}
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

                {(symmetryMirrorX || symmetryMirrorY) && (
                  <g
                    className="symmetry-guides"
                    pointerEvents="none"
                    opacity={0.8}
                  >
                    {symmetryMirrorX && (
                      <line
                        x1={symmetryAxisX}
                        y1={0}
                        x2={symmetryAxisX}
                        y2={CANVAS_HEIGHT}
                        stroke="#A78BFA"
                        strokeWidth={1.5}
                        strokeDasharray="8 5"
                        vectorEffect="non-scaling-stroke"
                      />
                    )}
                    {symmetryMirrorY && (
                      <line
                        x1={0}
                        y1={symmetryAxisY}
                        x2={CANVAS_WIDTH}
                        y2={symmetryAxisY}
                        stroke="#38BDF8"
                        strokeWidth={1.5}
                        strokeDasharray="8 5"
                        vectorEffect="non-scaling-stroke"
                      />
                    )}
                  </g>
                )}

                <defs>
                  {displayShapes.map((shape) => {
                    const mask = normalizeLayerMask(shape.layerMask);
                    if (!mask || !mask.enabled) return null;

                    const previewStroke =
                      maskPaintPreview?.shapeId === shape.id
                        ? [maskPaintPreview.stroke]
                        : [];
                    const strokes = [...mask.strokes, ...previewStroke];

                    return (
                      <mask
                        key={getLayerMaskSvgId(shape.id)}
                        id={getLayerMaskSvgId(shape.id)}
                        maskUnits="userSpaceOnUse"
                        maskContentUnits="userSpaceOnUse"
                        x="0"
                        y="0"
                        width={CANVAS_WIDTH}
                        height={CANVAS_HEIGHT}
                        style={{ maskType: "luminance" }}
                      >
                        <rect
                          x="0"
                          y="0"
                          width={CANVAS_WIDTH}
                          height={CANVAS_HEIGHT}
                          fill={mask.inverted ? "#000000" : "#FFFFFF"}
                        />
                        {strokes.map((stroke) => {
                          const color = getLayerMaskStrokeColor(
                            stroke.color,
                            mask.inverted,
                          );

                          if (stroke.points.length === 1) {
                            const point = stroke.points[0];
                            return (
                              <circle
                                key={stroke.id}
                                cx={point.x}
                                cy={point.y}
                                r={stroke.width / 2}
                                fill={color}
                                opacity={stroke.opacity}
                              />
                            );
                          }

                          return (
                            <polyline
                              key={stroke.id}
                              points={stroke.points
                                .map((point) => `${point.x},${point.y}`)
                                .join(" ")}
                              fill="none"
                              stroke={color}
                              strokeWidth={stroke.width}
                              strokeOpacity={stroke.opacity}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          );
                        })}
                      </mask>
                    );
                  })}
                </defs>


                {/* EXISTING DOCUMENT OBJECTS */}

                {displayShapes.map((shape) => {
                  if (shape.visible === false) return null;

                  const rotation = shape.rotation ?? 0;
                  const brushAppearance = getBrushAppearance(shape.brushType);
                  const fillGradient = normalizeFillGradient(shape.fillGradient);
                  const shapeFill = fillGradient
                    ? `url(#${getShapeGradientId(shape.id)})`
                    : shape.fill;

                  const transform = rotation
                    ? `rotate(${rotation} ${shape.x + shape.width / 2} ${shape.y + shape.height / 2})`
                    : undefined;
                  const layerMask = normalizeLayerMask(shape.layerMask);

                  return (
                    <g
                      key={shape.id}
                      mask={layerMask?.enabled
                        ? `url(#${getLayerMaskSvgId(shape.id)})`
                        : undefined}
                      onPointerDown={(event) =>
                        handleShapePointerDown(event, shape)
                      }
                      style={{
                        cursor: maskPaintTargetId
                          ? "crosshair"
                          : activeTool === "select" ? "move" : "inherit",
                        opacity: getLayerOpacity(shape) / 100,
                        mixBlendMode: getLayerBlendMode(shape),
                      }}
                    >
                      <g transform={transform}>
                      {fillGradient && (
                        <defs>
                          {fillGradient.type === "linear" ? (() => {
                            const coordinates = getLinearGradientCoordinates(
                              fillGradient.angle
                            );
                            return (
                              <linearGradient
                                id={getShapeGradientId(shape.id)}
                                gradientUnits="objectBoundingBox"
                                x1={`${coordinates.x1 * 100}%`}
                                y1={`${coordinates.y1 * 100}%`}
                                x2={`${coordinates.x2 * 100}%`}
                                y2={`${coordinates.y2 * 100}%`}
                              >
                                {fillGradient.stops.map((stop) => (
                                  <stop
                                    key={stop.id}
                                    offset={`${stop.offset}%`}
                                    stopColor={stop.color}
                                  />
                                ))}
                              </linearGradient>
                            );
                          })() : (
                            <radialGradient
                              id={getShapeGradientId(shape.id)}
                              gradientUnits="objectBoundingBox"
                              cx={`${fillGradient.centerX}%`}
                              cy={`${fillGradient.centerY}%`}
                              r={`${fillGradient.radius}%`}
                            >
                              {fillGradient.stops.map((stop) => (
                                <stop
                                  key={stop.id}
                                  offset={`${stop.offset}%`}
                                  stopColor={stop.color}
                                />
                              ))}
                            </radialGradient>
                          )}
                        </defs>
                      )}

                      {shape.type === "image" && shape.imageData && (
                        <image
                          href={shape.imageData}
                          x={shape.x}
                          y={shape.y}
                          width={shape.width}
                          height={shape.height}
                          preserveAspectRatio="none"
                        />
                      )}

                      {shape.type === "rect" && (
                        <rect
                          x={shape.x}
                          y={shape.y}
                          width={shape.width}
                          height={shape.height}
                          fill={shapeFill}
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
                          fill={shapeFill}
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
                          fill={shapeFill}
                        >
                          {shape.text}
                        </text>
                      )}

                      {shape.type === "freehand" && (
                        <g
                          transform={`translate(${shape.x} ${shape.y})`}
                          filter={brushAppearance.filter}
                          style={
                            brushAppearance.blendMode
                              ? { mixBlendMode: brushAppearance.blendMode }
                              : undefined
                          }
                        >
                          {shape.points?.length === 1 && (() => {
                            const point = shape.points![0];
                            const metrics = getStrokeMetrics(
                              point,
                              shape.strokeWidth * brushAppearance.widthMultiplier,
                              brushAppearance.opacity,
                              {
                                pressureSizeSensitivity: shape.pressureSizeSensitivity ?? 0,
                                pressureOpacitySensitivity: shape.pressureOpacitySensitivity ?? 0,
                                speedSizeSensitivity: shape.speedSizeSensitivity ?? 0,
                                tiltSensitivity: shape.tiltSensitivity ?? 0,
                              }
                            );

                            return (
                              <circle
                                key={`${shape.id}-dab`}
                                cx={point.x * shape.width}
                                cy={point.y * shape.height}
                                r={metrics.width / 2}
                                fill={shape.stroke}
                                opacity={metrics.opacity}
                              />
                            );
                          })()}

                          {buildStrokeSegments(
                            (shape.points ?? []).map((point) => ({
                              ...point,
                              x: point.x * shape.width,
                              y: point.y * shape.height,
                            })),
                            shape.strokeWidth * brushAppearance.widthMultiplier,
                            brushAppearance.opacity,
                            {
                              pressureSizeSensitivity: shape.pressureSizeSensitivity ?? 0,
          speedSizeSensitivity: shape.speedSizeSensitivity ?? 0,
                              pressureOpacitySensitivity: shape.pressureOpacitySensitivity ?? 0,
                              tiltSensitivity: shape.tiltSensitivity ?? 0,
                              taperStart: shape.strokeTaperStart ?? 0,
                              taperEnd: shape.strokeTaperEnd ?? 0,
                              calligraphy: shape.brushType === "calligraphy",
                            }
                          ).map((segment, index) => (
                            <line
                              key={`${shape.id}-stroke-${index}`}
                              x1={segment.x1}
                              y1={segment.y1}
                              x2={segment.x2}
                              y2={segment.y2}
                              fill="none"
                              stroke={shape.stroke}
                              strokeWidth={segment.width}
                              strokeOpacity={segment.opacity}
                              strokeLinecap="round"
                              vectorEffect="non-scaling-stroke"
                            />
                          ))}
                        </g>
                      )}

                      </g>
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
                  <g
                    id="katz-freehand-live-preview"
                    filter={getBrushAppearance(brushType).filter}
                    style={
                      getBrushAppearance(brushType).blendMode
                        ? { mixBlendMode: getBrushAppearance(brushType).blendMode }
                        : undefined
                    }
                    pointerEvents="none"
                  >
                    {freehandPoints.length === 1 && (() => {
                      const point = freehandPoints[0];
                      const brush = getBrushAppearance(brushType);
                      const metrics = getStrokeMetrics(
                        point,
                        strokeWidth * brush.widthMultiplier,
                        brush.opacity,
                        {
                          pressureSizeSensitivity,
                          pressureOpacitySensitivity,
                          speedSizeSensitivity,
                          tiltSensitivity,
                        }
                      );

                      return (
                        <circle
                          cx={point.x}
                          cy={point.y}
                          r={metrics.width / 2}
                          fill={strokeColor}
                          opacity={metrics.opacity}
                        />
                      );
                    })()}

                    {buildStrokeSegments(
                      freehandPoints,
                      strokeWidth * getBrushAppearance(brushType).widthMultiplier,
                      getBrushAppearance(brushType).opacity,
                      {
                        pressureSizeSensitivity,
                        pressureOpacitySensitivity,
                        tiltSensitivity,
                        speedSizeSensitivity,
                        taperStart: strokeTaperStart,
                        taperEnd: strokeTaperEnd,
                        calligraphy: brushType === "calligraphy",
                      }
                    ).map((segment, index) => (
                      <line
                        key={`preview-stroke-${index}`}
                        x1={segment.x1}
                        y1={segment.y1}
                        x2={segment.x2}
                        y2={segment.y2}
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth={segment.width}
                        strokeOpacity={segment.opacity}
                        strokeLinecap="round"
                      />
                    ))}
                  </g>
                )}
                {freehandPoints.length > 0 && symmetryMirrorX && (
                  <use
                    href="#katz-freehand-live-preview"
                    transform={`translate(${2 * symmetryAxisX} 0) scale(-1 1)`}
                    pointerEvents="none"
                  />
                )}
                {freehandPoints.length > 0 && symmetryMirrorY && (
                  <use
                    href="#katz-freehand-live-preview"
                    transform={`translate(0 ${2 * symmetryAxisY}) scale(1 -1)`}
                    pointerEvents="none"
                  />
                )}
                {freehandPoints.length > 0 && symmetryMirrorX && symmetryMirrorY && (
                  <use
                    href="#katz-freehand-live-preview"
                    transform={`translate(${2 * symmetryAxisX} ${2 * symmetryAxisY}) scale(-1 -1)`}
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

                    {/* ON-CANVAS GRADIENT CONTROLS */}

                    {selectedGradientHandlePoints?.type === "linear" && (
                      <g className="gradient-canvas-handles">
                        <line
                          x1={selectedGradientHandlePoints.start.x}
                          y1={selectedGradientHandlePoints.start.y}
                          x2={selectedGradientHandlePoints.end.x}
                          y2={selectedGradientHandlePoints.end.y}
                          className="gradient-handle-line"
                        />

                        <circle
                          className="gradient-handle"
                          cx={selectedGradientHandlePoints.start.x}
                          cy={selectedGradientHandlePoints.start.y}
                          r="7"
                          onPointerDown={(event) =>
                            startGradientHandle(event, "linear-start")
                          }
                        >
                          <title>Drag to change the gradient direction</title>
                        </circle>

                        <circle
                          className="gradient-handle"
                          cx={selectedGradientHandlePoints.end.x}
                          cy={selectedGradientHandlePoints.end.y}
                          r="7"
                          onPointerDown={(event) =>
                            startGradientHandle(event, "linear-end")
                          }
                        >
                          <title>Drag to change the gradient direction</title>
                        </circle>
                      </g>
                    )}

                    {selectedGradientHandlePoints?.type === "radial" && (
                      <g className="gradient-canvas-handles">
                        <line
                          x1={selectedGradientHandlePoints.center.x}
                          y1={selectedGradientHandlePoints.center.y}
                          x2={selectedGradientHandlePoints.radius.x}
                          y2={selectedGradientHandlePoints.radius.y}
                          className="gradient-handle-line"
                        />

                        <circle
                          className="gradient-handle gradient-handle-center"
                          cx={selectedGradientHandlePoints.center.x}
                          cy={selectedGradientHandlePoints.center.y}
                          r="7"
                          onPointerDown={(event) =>
                            startGradientHandle(event, "radial-center")
                          }
                        >
                          <title>Drag to move the radial gradient center</title>
                        </circle>

                        <circle
                          className="gradient-handle gradient-handle-radius"
                          cx={selectedGradientHandlePoints.radius.x}
                          cy={selectedGradientHandlePoints.radius.y}
                          r="7"
                          onPointerDown={(event) =>
                            startGradientHandle(event, "radial-radius")
                          }
                        >
                          <title>Drag to change the radial gradient radius</title>
                        </circle>
                      </g>
                    )}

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

            {selectedIds.length > 0 && (
              <div className="inspector-section layer-appearance-controls">
                <span className="section-heading">LAYER APPEARANCE</span>

                <label className="property-field">
                  <span>
                    Layer opacity
                    {mixedLayerOpacity ? " · mixed values" : ""}
                  </span>
                  <div className="brush-size-row">
                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="1"
                      value={selectedLayerOpacity}
                      onChange={(event) =>
                        applySelectedLayerAppearance({
                          opacity: Number(event.currentTarget.value),
                        })
                      }
                      aria-label="Layer opacity"
                    />
                    <strong>{Math.round(selectedLayerOpacity)}%</strong>
                  </div>
                </label>

                <label className="property-field">
                  <span>
                    Blend mode
                    {mixedLayerBlendMode ? " · mixed values" : ""}
                  </span>
                  <select
                    className="layer-blend-select"
                    value={mixedLayerBlendMode
                      ? "__mixed__"
                      : selectedLayerBlendMode}
                    onChange={(event) =>
                      applySelectedLayerAppearance({
                        blendMode: event.currentTarget.value as
                          typeof LAYER_BLEND_MODES[number],
                      })
                    }
                    aria-label="Layer blend mode"
                  >
                    {mixedLayerBlendMode && (
                      <option value="__mixed__" disabled>
                        Mixed blend modes
                      </option>
                    )}
                    {LAYER_BLEND_MODES.map((mode) => (
                      <option value={mode} key={mode}>
                        {mode === "normal"
                          ? "Normal"
                          : mode.replaceAll("-", " ").replace(
                              /\b\w/g,
                              (letter) => letter.toUpperCase()
                            )}
                      </option>
                    ))}
                  </select>
                </label>

                <p className="muted-copy">
                  Changes apply to all selected, visible and unlocked layers.
                  Use Normal to remove a blend effect.
                </p>
              </div>
            )}

            {selectedIds.length === 1 && selectedShape && !selectedShape.locked && (
              <div className="inspector-section layer-mask-controls">
                <span className="section-heading">LAYER MASK</span>

                {!normalizeLayerMask(selectedShape.layerMask) ? (
                  <button
                    type="button"
                    className="mask-control-button"
                    onClick={() =>
                      commitShapes(addLayerMask(shapes, selectedShape.id))
                    }
                  >
                    Add layer mask
                  </button>
                ) : (
                  <>
                    <label className="mask-control-toggle">
                      <input
                        type="checkbox"
                        checked={normalizeLayerMask(selectedShape.layerMask)?.enabled ?? false}
                        onChange={(event) => {
                          const enabled = event.currentTarget.checked;
                          commitShapes(
                            setLayerMaskEnabled(shapes, selectedShape.id, enabled)
                          );
                          if (!enabled) setMaskPaintTargetId(null);
                        }}
                      />
                      <span>Mask enabled</span>
                    </label>

                    <label className="mask-control-toggle">
                      <input
                        type="checkbox"
                        checked={normalizeLayerMask(selectedShape.layerMask)?.inverted ?? false}
                        onChange={(event) =>
                          commitShapes(
                            setLayerMaskInverted(
                              shapes,
                              selectedShape.id,
                              event.currentTarget.checked,
                            )
                          )
                        }
                      />
                      <span>Invert mask</span>
                    </label>

                    <button
                      type="button"
                      className="mask-control-button"
                      aria-pressed={maskPaintTargetId === selectedShape.id}
                      disabled={!normalizeLayerMask(selectedShape.layerMask)?.enabled}
                      onClick={() => {
                        if (maskPaintTargetId === selectedShape.id) {
                          setMaskPaintTargetId(null);
                        } else {
                          setMaskPaintTargetId(selectedShape.id);
                        }
                      }}
                    >
                      {maskPaintTargetId === selectedShape.id
                        ? "Stop painting mask"
                        : "Paint mask"}
                    </button>

                    {maskPaintTargetId === selectedShape.id && (
                      <>
                        <div className="mask-control-row">
                          <button
                            type="button"
                            className="mask-control-button"
                            aria-pressed={maskPaintColor === "black"}
                            onClick={() => setMaskPaintColor("black")}
                          >
                            Hide
                          </button>
                          <button
                            type="button"
                            className="mask-control-button"
                            aria-pressed={maskPaintColor === "white"}
                            onClick={() => setMaskPaintColor("white")}
                          >
                            Restore
                          </button>
                        </div>

                        <label className="property-field">
                          <span>Mask brush size · {maskBrushSize}px</span>
                          <input
                            type="range"
                            min="2"
                            max="240"
                            step="1"
                            value={maskBrushSize}
                            aria-label="Mask brush size"
                            onChange={(event) =>
                              setMaskBrushSize(Number(event.currentTarget.value))
                            }
                          />
                        </label>

                        <p className="muted-copy">
                          Paint on the canvas. Hide removes pixels from this layer;
                          Restore reveals them. Original artwork remains unchanged.
                        </p>
                      </>
                    )}

                    <div className="mask-control-row">
                      <button
                        type="button"
                        className="mask-control-button"
                        disabled={
                          (normalizeLayerMask(selectedShape.layerMask)?.strokes.length ?? 0) === 0
                        }
                        onClick={() =>
                          commitShapes(clearLayerMask(shapes, selectedShape.id))
                        }
                      >
                        Clear mask
                      </button>
                      <button
                        type="button"
                        className="mask-control-button mask-control-danger"
                        onClick={() => {
                          setMaskPaintTargetId(null);
                          commitShapes(removeLayerMask(shapes, selectedShape.id));
                        }}
                      >
                        Remove mask
                      </button>
                    </div>
                  </>
                )}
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

              <GradientEditor
                gradient={selectedLayerShapes[0]?.fillGradient}
                baseColor={selectedFillColor}
                disabled={
                  selectedLayerShapes.length === 0 ||
                  selectedLayerShapes.some((shape) => shape.type === "freehand")
                }
                onChange={(gradient) =>
                  applyPatch({ fillGradient: gradient })
                }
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
                        setColorTarget("stroke");
                      }}
                    >
                      <span className={`brush-preview brush-preview-${preset.id}`} />
                      <span>{preset.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="brush-preset-manager">
                <span className="palette-heading">Saved brush presets</span>

                <div className="brush-preset-select-row">
                  <select
                    value={selectedBrushPresetId}
                    onChange={(event) => setSelectedBrushPresetId(event.currentTarget.value)}
                    aria-label="Choose a brush preset"
                  >
                    <option value="">Choose a preset…</option>
                    <optgroup label="Built-in presets">
                      {BUILT_IN_BRUSH_PRESETS.map((preset) => (
                        <option key={preset.id} value={preset.id}>
                          {preset.name}
                        </option>
                      ))}
                    </optgroup>
                    {customBrushPresets.length > 0 && (
                      <optgroup label="My presets">
                        {customBrushPresets.map((preset) => (
                          <option key={preset.id} value={preset.id}>
                            {preset.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>

                  <button
                    type="button"
                    className="brush-preset-button"
                    disabled={!selectedBrushPreset}
                    onClick={() => {
                      if (selectedBrushPreset) applyBrushPreset(selectedBrushPreset);
                    }}
                  >
                    Apply
                  </button>
                </div>

                <div className="brush-preset-name-row">
                  <input
                    type="text"
                    value={brushPresetName}
                    maxLength={48}
                    placeholder="Preset name"
                    aria-label="Brush preset name"
                    onChange={(event) => setBrushPresetName(event.currentTarget.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && brushPresetName.trim()) {
                        event.preventDefault();
                        saveCurrentBrushPreset();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="brush-preset-button"
                    disabled={!brushPresetName.trim()}
                    onClick={saveCurrentBrushPreset}
                  >
                    Save current
                  </button>
                </div>

                <div className="brush-preset-actions">
                  <button
                    type="button"
                    className="brush-preset-button"
                    disabled={!selectedBrushPreset || !brushPresetName.trim()}
                    onClick={duplicateSelectedBrushPreset}
                  >
                    Duplicate
                  </button>
                  <button
                    type="button"
                    className="brush-preset-button"
                    disabled={!selectedBrushPresetIsCustom || !brushPresetName.trim()}
                    onClick={renameSelectedBrushPreset}
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    className="brush-preset-button"
                    disabled={!selectedBrushPresetIsCustom}
                    onClick={updateSelectedBrushPreset}
                  >
                    Update
                  </button>
                  <button
                    type="button"
                    className="brush-preset-button danger"
                    disabled={!selectedBrushPresetIsCustom}
                    onClick={deleteSelectedBrushPreset}
                  >
                    Delete
                  </button>
                </div>

                <div className="brush-preset-actions">
                  <button
                    type="button"
                    className="brush-preset-button"
                    disabled={customBrushPresets.length === 0}
                    onClick={exportCustomBrushPresets}
                  >
                    Export library
                  </button>
                  <button
                    type="button"
                    className="brush-preset-button"
                    onClick={() => brushPresetImportInputRef.current?.click()}
                  >
                    Import library
                  </button>
                  <input
                    ref={brushPresetImportInputRef}
                    type="file"
                    accept=".katzbrushes,.json,application/json"
                    aria-label="Import brush preset library"
                    style={{ display: "none" }}
                    onChange={(event) => {
                      const file = event.currentTarget.files?.[0];
                      event.currentTarget.value = "";
                      if (file) void importCustomBrushPresets(file);
                    }}
                  />
                </div>

                <span className="muted-copy" role="status" aria-live="polite">
                  {brushPresetTransferMessage ||
                    "Built-in presets are read-only. Save or duplicate one to create your own."}
                </span>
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

                <label className="property-field">
                  <span>Stroke stabilization</span>
                  <div className="brush-size-row">
                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="5"
                      value={strokeSmoothing}
                      onChange={(event) =>
                        setStrokeSmoothing(Number(event.currentTarget.value))
                      }
                    />
                    <strong>{strokeSmoothing}%</strong>
                  </div>
                  <span className="muted-copy">
                    0% is raw input. Higher values smooth hand movement while
                    keeping faster strokes responsive.
                  </span>
                </label>

                <label className="property-field">
                  <span>Pen pressure · brush size</span>
                  <div className="brush-size-row">
                    <input type="range" min="0" max="100" step="5"
                      value={pressureSizeSensitivity}
                      onChange={event => setPressureSizeSensitivity(Number(event.currentTarget.value))}/>
                    <strong>{pressureSizeSensitivity}%</strong>
                  </div>
                </label>

                <label className="property-field">
                  <span>Pen pressure · opacity</span>
                  <div className="brush-size-row">
                    <input type="range" min="0" max="100" step="5"
                      value={pressureOpacitySensitivity}
                      onChange={event => setPressureOpacitySensitivity(Number(event.currentTarget.value))}/>
                    <strong>{pressureOpacitySensitivity}%</strong>
                  </div>
                </label>

                <label className="property-field">
                  <span>Pen tilt · brush width</span>
                  <div className="brush-size-row">
                    <input type="range" min="0" max="100" step="5"
                      value={tiltSensitivity}
                      onChange={event => setTiltSensitivity(Number(event.currentTarget.value))}/>
                    <strong>{tiltSensitivity}%</strong>
                  </div>
                </label>

                <label className="property-field">
                  <span>Stroke taper · start</span>
                  <div className="brush-size-row">
                    <input type="range" min="0" max="49" step="1"
                      value={strokeTaperStart}
                      onChange={event => setStrokeTaperStart(Number(event.currentTarget.value))}/>
                    <strong>{strokeTaperStart}%</strong>
                  </div>
                  <span className="muted-copy">
                    Gradually narrows the beginning of each new stroke. 0% disables taper.
                  </span>
                </label>

                <label className="property-field">
                  <span>Stroke taper · end</span>
                  <div className="brush-size-row">
                    <input type="range" min="0" max="49" step="1"
                      value={strokeTaperEnd}
                      onChange={event => setStrokeTaperEnd(Number(event.currentTarget.value))}/>
                    <strong>{strokeTaperEnd}%</strong>
                  </div>
                  <span className="muted-copy">
                    Gradually narrows the end of each new stroke. 0% disables taper.
                  </span>
                </label>

                <label className="property-field">
                  <span>Drawing speed · brush width</span>
                  <div className="brush-size-row">
                    <input type="range" min="0" max="100" step="5"
                      value={speedSizeSensitivity}
                      onChange={event => setSpeedSizeSensitivity(Number(event.currentTarget.value))}/>
                    <strong>{speedSizeSensitivity}%</strong>
                  </div>
                  <span className="muted-copy">
                    Faster movements create thinner strokes. 0% disables speed dynamics.
                  </span>
                </label>

                <div className="muted-copy" role="status" aria-live="polite">
                  {pointerTelemetry.device === "pen"
                    ? `Stylus detected · Pressure ${Math.round(pointerTelemetry.pressure * 100)}% · Tilt ${Math.round(pointerTelemetry.tiltX)}° / ${Math.round(pointerTelemetry.tiltY)}° · Rotation ${Math.round(pointerTelemetry.twist)}°`
                    : pointerTelemetry.device === "touch"
                      ? "Touch input detected · No stylus pressure or tilt data"
                      : "Mouse input · Constant width. Use a compatible drawing pen for pressure and tilt."}
                </div>

              </div>

            </div>

            <div className="inspector-section symmetry-controls">
              <span className="section-heading">SYMMETRY DRAWING</span>

              <label className="symmetry-toggle">
                <input
                  type="checkbox"
                  checked={symmetryMirrorX}
                  onChange={event => setSymmetryMirrorX(event.currentTarget.checked)}
                />
                <span>Mirror left ↔ right</span>
              </label>

              {symmetryMirrorX && (
                <label className="property-field">
                  <span>Vertical axis · {Math.round(symmetryAxisX)} px</span>
                  <input
                    type="range"
                    min="0"
                    max={CANVAS_WIDTH}
                    step="1"
                    value={symmetryAxisX}
                    onChange={event => setSymmetryAxisX(Number(event.currentTarget.value))}
                  />
                </label>
              )}

              <label className="symmetry-toggle">
                <input
                  type="checkbox"
                  checked={symmetryMirrorY}
                  onChange={event => setSymmetryMirrorY(event.currentTarget.checked)}
                />
                <span>Mirror top ↕ bottom</span>
              </label>

              {symmetryMirrorY && (
                <label className="property-field">
                  <span>Horizontal axis · {Math.round(symmetryAxisY)} px</span>
                  <input
                    type="range"
                    min="0"
                    max={CANVAS_HEIGHT}
                    step="1"
                    value={symmetryAxisY}
                    onChange={event => setSymmetryAxisY(Number(event.currentTarget.value))}
                  />
                </label>
              )}

              <p className="muted-copy">
                New brush strokes are mirrored into separate editable layers.
                Existing artwork is not changed.
              </p>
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
      )}

      {workspaceMode === "animating" && (
        <Suspense fallback={<div style={{ padding: 24 }}>Loading Animation Studio...</div>}>
          <AnimationStudio />
        </Suspense>
      )}

      {workspaceMode === "video" && (
        <main className="video-studio-viewport">
          <Suspense fallback={<div style={{ padding: 24 }}>Loading Video Studio...</div>}>
            <VideoStudio />
          </Suspense>
        </main>
      )}

      {workspaceMode === "music" && (
        <Suspense fallback={<div style={{ padding: 24 }}>Loading Music Studio...</div>}>
          <MusicStudio />
        </Suspense>
      )}

      {assetBrowserOpen && (
        <AssetBrowser workspace={workspaceMode} onClose={() => setAssetBrowserOpen(false)} />
      )}

      {commandCenterOpen && (
        <CommandCenter
          workspace={workspaceMode}
          onSwitchWorkspace={setWorkspaceMode}
          onSetDrawingTool={(tool) => {
            setActiveTool(tool);
            if (tool === "freehand") setColorTarget("stroke");
          }}
          onUndo={undo}
          onRedo={redo}
          onOpenAssets={() => setAssetBrowserOpen(true)}
          onClose={() => setCommandCenterOpen(false)}
        />
      )}
    </div>
  );
}

export default App;
