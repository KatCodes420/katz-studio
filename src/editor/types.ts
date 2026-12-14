export type EditorTool =
  | "select"
  | "marquee"
  | "lasso"
  | "magic-wand"
  | "eyedropper"
  | "rectangle"
  | "ellipse"
  | "freehand"
  | "eraser"
  | "warp"
  | "text";

export type BrushType =
  | "pen"
  | "pencil"
  | "marker"
  | "highlighter"
  | "airbrush"
  | "calligraphy";

export type LayerBlendMode =
  | "normal"
  | "multiply"
  | "screen"
  | "overlay"
  | "darken"
  | "lighten"
  | "color-dodge"
  | "color-burn"
  | "hard-light"
  | "soft-light"
  | "difference";

export type GradientType = "linear" | "radial";

export interface GradientStop {
  id: string;
  color: string;
  offset: number;
}

export interface FillGradient {
  type: GradientType;
  angle: number;
  centerX: number;
  centerY: number;
  radius: number;
  stops: GradientStop[];
}

export interface RigSkinWeight {
  boneId: string;
  weight: number;
}

export type Point = {
  x: number;
  y: number;
  pressure?: number;
  tiltX?: number;
  tiltY?: number;
  twist?: number;
  speed?: number;
  /** Optional normalized linear-blend skin weights. */
  skinWeights?: RigSkinWeight[];
  /** Original normalized drawing-space position used for skinning. */
  skinBindX?: number;
  skinBindY?: number;
};

export type LayerMaskColor = "black" | "white";

export interface LayerMaskPoint {
  x: number;
  y: number;
}

export interface LayerMaskStroke {
  id: string;
  points: LayerMaskPoint[];
  width: number;
  color: LayerMaskColor;
  opacity: number;
}

export interface LayerMask {
  enabled: boolean;
  inverted: boolean;
  strokes: LayerMaskStroke[];
}

export interface CanvasShape {
  id: string;
  type: "rect" | "ellipse" | "text" | "freehand" | "image";

  x: number;
  y: number;
  width: number;
  height: number;

  fill: string;
  stroke: string;
  strokeWidth: number;

  rotation?: number;

  // Layer management
  name?: string;
  visible?: boolean;
  locked?: boolean;

  // Optional flat group metadata keeps older project files compatible.
  layerGroupId?: string;
  layerGroupName?: string;

  // Layer appearance. Missing values retain legacy defaults.
  opacity?: number;
  blendMode?: LayerBlendMode;
  fillGradient?: FillGradient;
  /** Optional non-destructive grayscale alpha/luminance mask. */
  layerMask?: LayerMask;

  text?: string;
  fontSize?: number;

  // Embedded raster data keeps imported image layers self-contained.
  imageData?: string;
  imageMime?: string;

  brushType?: BrushType;
  points?: Point[];
  /** Geometry used by point-backed cel vector artwork. */
  pointGeometry?: "stroke" | "line" | "polygon" | "bezier";
  /** Rig used to deform weighted freehand points. */
  skinRigId?: string;
  inputDevice?: "mouse" | "pen" | "touch";
  pressureSizeSensitivity?: number;
  pressureOpacitySensitivity?: number;
  tiltSensitivity?: number;
  strokeTaperStart?: number;
  strokeTaperEnd?: number;
  speedSizeSensitivity?: number;
}

export const CANVAS_WIDTH = 1200;
export const CANVAS_HEIGHT = 800;

export const DEFAULT_FILL = "#A5B4FC";
export const DEFAULT_STROKE = "#30364F";
export const DEFAULT_STROKE_WIDTH = 2;

export const COLOR_PALETTE = [
  "#111827", "#30364F", "#374151", "#6B7280", "#9CA3AF", "#FFFFFF",
  "#EF4444", "#F97316", "#F59E0B", "#EAB308", "#FDE68A", "#FEF08A",
  "#22C55E", "#10B981", "#06B6D4", "#0EA5E9", "#3B82F6", "#6366F1",
  "#8B5CF6", "#A855F7", "#EC4899", "#FBCFE8", "#BBF7D0", "#BFDBFE",
  "#DDD6FE", "#A5B4FC",
];
