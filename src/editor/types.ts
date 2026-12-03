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
  | "airbrush";

export type Point = {
  x: number;
  y: number;
};

export interface CanvasShape {
  id: string;
  type: "rect" | "ellipse" | "text" | "freehand";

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

  text?: string;
  fontSize?: number;

  brushType?: BrushType;
  points?: Point[];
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
