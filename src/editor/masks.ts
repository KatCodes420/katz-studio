import type {
  CanvasShape,
  LayerMask,
  LayerMaskColor,
  LayerMaskStroke,
} from "./types";

const MAX_MASK_STROKES = 5000;
const MAX_MASK_POINTS_PER_STROKE = 10000;
const MAX_MASK_COORDINATE = 100000;

export function createEmptyLayerMask(): LayerMask {
  return {
    enabled: true,
    inverted: false,
    strokes: [],
  };
}

export function normalizeLayerMask(value: unknown): LayerMask | null {
  if (!value || typeof value !== "object") return null;

  const candidate = value as Partial<LayerMask>;
  if (!Array.isArray(candidate.strokes)) return null;

  const strokes: LayerMaskStroke[] = [];

  for (const raw of candidate.strokes.slice(0, MAX_MASK_STROKES)) {
    if (!raw || typeof raw !== "object") continue;

    const stroke = raw as Partial<LayerMaskStroke>;
    if (
      typeof stroke.id !== "string" ||
      !stroke.id ||
      (stroke.color !== "black" && stroke.color !== "white") ||
      !Array.isArray(stroke.points) ||
      typeof stroke.width !== "number" ||
      !Number.isFinite(stroke.width) ||
      stroke.width <= 0 ||
      typeof stroke.opacity !== "number" ||
      !Number.isFinite(stroke.opacity)
    ) continue;

    const width = stroke.width;
    const opacity = stroke.opacity;
    const points = stroke.points
      .slice(0, MAX_MASK_POINTS_PER_STROKE)
      .filter((point) =>
        point &&
        Number.isFinite(point.x) &&
        Number.isFinite(point.y) &&
        Math.abs(point.x) <= MAX_MASK_COORDINATE &&
        Math.abs(point.y) <= MAX_MASK_COORDINATE
      )
      .map((point) => ({ x: point.x, y: point.y }));

    if (points.length === 0) continue;

    strokes.push({
      id: stroke.id,
      points,
      width: Math.max(1, Math.min(1000, width)),
      color: stroke.color,
      opacity: Math.max(0, Math.min(1, opacity)),
    });
  }

  return {
    enabled: candidate.enabled !== false,
    inverted: candidate.inverted === true,
    strokes,
  };
}

export function getLayerMaskStrokeColor(
  color: LayerMaskColor,
  inverted: boolean,
): LayerMaskColor {
  if (!inverted) return color;
  return color === "black" ? "white" : "black";
}

export function getLayerMaskSvgId(shapeId: string): string {
  const safeId = shapeId.replace(/[^a-zA-Z0-9_-]/g, "-");
  return `katz-layer-mask-${safeId}`;
}

export function addLayerMask(
  shapes: CanvasShape[],
  shapeId: string,
): CanvasShape[] {
  const shape = shapes.find((item) => item.id === shapeId);
  if (!shape || normalizeLayerMask(shape.layerMask)) return shapes;

  return shapes.map((item) =>
    item.id === shapeId
      ? { ...item, layerMask: createEmptyLayerMask() }
      : item
  );
}

function updateMask(
  shapes: CanvasShape[],
  shapeId: string,
  update: (mask: LayerMask) => LayerMask,
): CanvasShape[] {
  return shapes.map((shape) => {
    if (shape.id !== shapeId) return shape;

    const current = normalizeLayerMask(shape.layerMask);
    if (!current) return shape;

    const next = normalizeLayerMask(update(current));
    return next ? { ...shape, layerMask: next } : shape;
  });
}

export function setLayerMaskEnabled(
  shapes: CanvasShape[],
  shapeId: string,
  enabled: boolean,
): CanvasShape[] {
  return updateMask(shapes, shapeId, (mask) => ({ ...mask, enabled }));
}

export function setLayerMaskInverted(
  shapes: CanvasShape[],
  shapeId: string,
  inverted: boolean,
): CanvasShape[] {
  return updateMask(shapes, shapeId, (mask) => ({ ...mask, inverted }));
}

export function clearLayerMask(
  shapes: CanvasShape[],
  shapeId: string,
): CanvasShape[] {
  return updateMask(shapes, shapeId, (mask) => ({ ...mask, strokes: [] }));
}

export function removeLayerMask(
  shapes: CanvasShape[],
  shapeId: string,
): CanvasShape[] {
  return shapes.map((shape) => {
    if (shape.id !== shapeId || !shape.layerMask) return shape;
    const next = { ...shape };
    delete next.layerMask;
    return next;
  });
}

export function appendLayerMaskStroke(
  shapes: CanvasShape[],
  shapeId: string,
  stroke: LayerMaskStroke,
): CanvasShape[] {
  return updateMask(shapes, shapeId, (mask) => ({
    ...mask,
    strokes: [...mask.strokes, stroke].slice(-MAX_MASK_STROKES),
  }));
}
