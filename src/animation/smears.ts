import type { CanvasShape } from "../editor/types";

export const SMEAR_FRAME_VERSION = 1;
export const MAX_SMEAR_FRAME_RECORDS = 10000;
export const MAX_SMEAR_STREAKS = 512;
export const MIN_SMEAR_STRENGTH = 0.25;
export const MAX_SMEAR_STRENGTH = 2;

export interface SmearFrameRecord {
  id: string;
  drawingId: string;
  sourceDrawingId: string;
  targetDrawingId: string;
  frame: number;
  strength: number;
}

export interface SmearFrameLibrary {
  version: 1;
  frames: SmearFrameRecord[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validId(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function createSmearFrameLibrary(): SmearFrameLibrary {
  return { version: SMEAR_FRAME_VERSION, frames: [] };
}

export function createSmearFrameRecord(
  id: string,
  drawingId: string,
  sourceDrawingId: string,
  targetDrawingId: string,
  frame: number,
  strength = 1
): SmearFrameRecord | null {
  if (
    !validId(id) ||
    !validId(drawingId) ||
    !validId(sourceDrawingId) ||
    !validId(targetDrawingId) ||
    drawingId === sourceDrawingId ||
    drawingId === targetDrawingId ||
    sourceDrawingId === targetDrawingId ||
    !Number.isInteger(frame) ||
    frame < 0
  ) {
    return null;
  }

  return {
    id,
    drawingId,
    sourceDrawingId,
    targetDrawingId,
    frame,
    strength: Number.isFinite(strength)
      ? clamp(strength, MIN_SMEAR_STRENGTH, MAX_SMEAR_STRENGTH)
      : 1
  };
}

export function addSmearFrameRecord(
  library: SmearFrameLibrary,
  record: SmearFrameRecord
): SmearFrameLibrary {
  if (
    library.version !== SMEAR_FRAME_VERSION ||
    library.frames.length >= MAX_SMEAR_FRAME_RECORDS ||
    library.frames.some(item =>
      item.id === record.id || item.drawingId === record.drawingId
    )
  ) {
    return library;
  }

  return {
    ...library,
    frames: [...library.frames, { ...record }]
  };
}

export function normalizeSmearFrameLibrary(
  value: unknown,
  drawingIds: readonly string[],
  frameCount: number
): SmearFrameLibrary {
  if (
    !isRecord(value) ||
    value.version !== SMEAR_FRAME_VERSION ||
    !Array.isArray(value.frames)
  ) {
    return createSmearFrameLibrary();
  }

  const validDrawings = new Set(drawingIds);
  const usedIds = new Set<string>();
  const usedDrawings = new Set<string>();
  const limit = Math.max(1, Math.min(1000000,
    Number.isFinite(frameCount) ? Math.floor(frameCount) : 1
  ));
  const frames: SmearFrameRecord[] = [];

  for (const raw of value.frames.slice(0, MAX_SMEAR_FRAME_RECORDS)) {
    if (
      !isRecord(raw) ||
      !validId(raw.id) ||
      !validId(raw.drawingId) ||
      !validId(raw.sourceDrawingId) ||
      !validId(raw.targetDrawingId) ||
      !Number.isInteger(raw.frame) ||
      (raw.frame as number) < 0 ||
      (raw.frame as number) >= limit ||
      !validDrawings.has(raw.drawingId) ||
      !validDrawings.has(raw.sourceDrawingId) ||
      !validDrawings.has(raw.targetDrawingId)
    ) {
      continue;
    }

    if (usedIds.has(raw.id) || usedDrawings.has(raw.drawingId)) continue;

    const record = createSmearFrameRecord(
      raw.id,
      raw.drawingId,
      raw.sourceDrawingId,
      raw.targetDrawingId,
      raw.frame as number,
      typeof raw.strength === "number" ? raw.strength : 1
    );

    if (!record) continue;

    usedIds.add(record.id);
    usedDrawings.add(record.drawingId);
    frames.push(record);
  }

  return { version: SMEAR_FRAME_VERSION, frames };
}

function getShapeCenter(shape: CanvasShape): {
  x: number;
  y: number;
  width: number;
  height: number;
} | null {
  if (
    !Number.isFinite(shape.x) ||
    !Number.isFinite(shape.y) ||
    !Number.isFinite(shape.width) ||
    !Number.isFinite(shape.height)
  ) {
    return null;
  }

  const width = Math.max(1, Math.abs(shape.width));
  const height = Math.max(1, Math.abs(shape.height));

  return {
    x: shape.x + shape.width / 2,
    y: shape.y + shape.height / 2,
    width,
    height
  };
}

function getSmearColor(source: CanvasShape, target: CanvasShape): string {
  const candidates = [
    source.fill,
    source.stroke,
    target.fill,
    target.stroke
  ];

  return candidates.find(color =>
    typeof color === "string" &&
    color.length > 0 &&
    color !== "none" &&
    !color.startsWith("url(")
  ) ?? "#30364f";
}

/**
 * Builds editable freehand motion streaks between matching source and
 * destination shapes. Original artwork is never mutated.
 */
export function buildSmearShapes(
  sourceShapes: readonly CanvasShape[],
  targetShapes: readonly CanvasShape[],
  strengthValue: number,
  makeId: () => string
): CanvasShape[] {
  const strength = Number.isFinite(strengthValue)
    ? clamp(strengthValue, MIN_SMEAR_STRENGTH, MAX_SMEAR_STRENGTH)
    : 1;

  const sources = sourceShapes.filter(shape =>
    shape.visible !== false && getShapeCenter(shape) !== null
  );
  const targets = targetShapes.filter(shape =>
    shape.visible !== false && getShapeCenter(shape) !== null
  );

  const result: CanvasShape[] = [];
  const pairCount = Math.min(sources.length, targets.length);

  for (let index = 0; index < pairCount; index++) {
    if (result.length + 3 > MAX_SMEAR_STREAKS) break;

    const source = sources[index];
    const target = targets[index];
    const from = getShapeCenter(source);
    const to = getShapeCenter(target);

    if (!from || !to) continue;

    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const distance = Math.hypot(dx, dy);

    if (distance < 1) continue;

    const directionX = dx / distance;
    const directionY = dy / distance;
    const perpendicularX = -directionY;
    const perpendicularY = directionX;

    const bodySize = Math.max(2, Math.min(
      from.width, from.height, to.width, to.height
    ));
    const spread = Math.max(1, bodySize * 0.22 * strength);
    const tail = Math.max(1, bodySize * 0.12 * strength);
    const color = getSmearColor(source, target);

    for (const [trailIndex, offset] of [-1, 0, 1].entries()) {
      if (result.length >= MAX_SMEAR_STREAKS) break;

      const lateral = offset * spread * 0.65;

      const start = {
        x: from.x - directionX * tail + perpendicularX * lateral,
        y: from.y - directionY * tail + perpendicularY * lateral
      };
      const end = {
        x: to.x + directionX * tail + perpendicularX * lateral,
        y: to.y + directionY * tail + perpendicularY * lateral
      };

      const minX = Math.min(start.x, end.x);
      const minY = Math.min(start.y, end.y);
      const width = Math.max(1, Math.abs(end.x - start.x));
      const height = Math.max(1, Math.abs(end.y - start.y));
      const centerTrail = trailIndex === 1;

      const id = makeId();
      if (!validId(id)) continue;

      result.push({
        id,
        type: "freehand",
        name: `Smear streak ${result.length + 1}`,
        x: minX,
        y: minY,
        width,
        height,
        fill: "none",
        stroke: color,
        strokeWidth: clamp(
          bodySize * 0.08 * strength * (centerTrail ? 1.4 : 0.75),
          1,
          36
        ),
        opacity: centerTrail ? 76 : 48,
        brushType: "marker",
        inputDevice: "mouse",
        points: [
          {
            x: (start.x - minX) / width,
            y: (start.y - minY) / height
          },
          {
            x: (end.x - minX) / width,
            y: (end.y - minY) / height
          }
        ]
      });
    }
  }

  return result;
}
