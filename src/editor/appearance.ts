import type { CanvasShape, LayerBlendMode } from "./types";

export const LAYER_BLEND_MODES: readonly LayerBlendMode[] = [
  "normal",
  "multiply",
  "screen",
  "overlay",
  "darken",
  "lighten",
  "color-dodge",
  "color-burn",
  "hard-light",
  "soft-light",
  "difference",
];

export interface LayerAppearancePatch {
  opacity?: number;
  blendMode?: LayerBlendMode;
}

export function isLayerBlendMode(value: unknown): value is LayerBlendMode {
  return (
    typeof value === "string" &&
    LAYER_BLEND_MODES.includes(value as LayerBlendMode)
  );
}

export function normalizeLayerOpacity(value: number): number {
  if (!Number.isFinite(value)) return 100;
  return Math.max(0, Math.min(100, value));
}

export function getLayerOpacity(
  shape: Pick<CanvasShape, "opacity">
): number {
  return shape.opacity === undefined
    ? 100
    : normalizeLayerOpacity(shape.opacity);
}

export function getLayerBlendMode(
  shape: Pick<CanvasShape, "blendMode">
): LayerBlendMode {
  return isLayerBlendMode(shape.blendMode)
    ? shape.blendMode
    : "normal";
}

export function applyLayerAppearance(
  shapes: CanvasShape[],
  ids: string[],
  patch: LayerAppearancePatch
): CanvasShape[] {
  const selected = new Set(ids);
  if (selected.size === 0) return shapes;

  const normalized: LayerAppearancePatch = {};

  if (patch.opacity !== undefined) {
    normalized.opacity = normalizeLayerOpacity(patch.opacity);
  }

  if (patch.blendMode !== undefined) {
    if (!isLayerBlendMode(patch.blendMode)) return shapes;
    normalized.blendMode = patch.blendMode;
  }

  if (Object.keys(normalized).length === 0) return shapes;

  return shapes.map((shape) =>
    selected.has(shape.id)
      ? { ...shape, ...normalized }
      : shape
  );
}
