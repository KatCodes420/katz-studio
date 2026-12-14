import type { CanvasShape } from "../editor/types";

export const CEL_ANIMATION_VERSION = 1;
export const MAX_CEL_TRACKS = 128;
export const MAX_CEL_DRAWINGS_PER_TRACK = 10000;
export const MAX_CEL_EXPOSURES_PER_TRACK = 20000;
export const MAX_CEL_SHAPES_PER_DRAWING = 10000;
export const MAX_CEL_ANIMATION_FRAMES = 1000000;

export interface CelColorPoint {
  x: number;
  y: number;
}

export interface CelColorRegionBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CelColorRegion {
  id: string;
  name: string;
  swatchId: string;
  points: CelColorPoint[];
  maskData?: string;
  bounds?: CelColorRegionBounds;
}

export interface CelPaintLayer {
  id: string;
  name: string;
  visible: boolean;
  opacity: number;
  regions: CelColorRegion[];
}

export interface CelMeshDeformer {
  version: 1;
  columns: number;
  rows: number;
  /** Row-major control-point offsets in 1200 × 800 drawing coordinates. */
  offsets: CelColorPoint[];
}

export interface CelDrawing {
  id: string;
  name: string;
  shapes: CanvasShape[];
  colorLayer: CelPaintLayer;
  meshDeformer?: CelMeshDeformer;
}

export interface CelExposure {
  id: string;
  startFrame: number;
  duration: number;
  drawingId: string | null;
}

export interface CelTrack {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  opacity: number;
  drawings: CelDrawing[];
  exposures: CelExposure[];
}

export interface CelAnimation {
  version: 1;
  tracks: CelTrack[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function finiteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

const MAX_CEL_MESH_GRID_SIZE = 8;
const MAX_CEL_MESH_OFFSET = 1200;

export function createCelMeshDeformer(
  columns = 3,
  rows = 3
): CelMeshDeformer {
  const safeColumns = Math.max(
    2,
    Math.min(MAX_CEL_MESH_GRID_SIZE, Math.floor(
      Number.isFinite(columns) ? columns : 3
    ))
  );
  const safeRows = Math.max(
    2,
    Math.min(MAX_CEL_MESH_GRID_SIZE, Math.floor(
      Number.isFinite(rows) ? rows : 3
    ))
  );

  return {
    version: 1,
    columns: safeColumns,
    rows: safeRows,
    offsets: Array.from(
      { length: safeColumns * safeRows },
      () => ({ x: 0, y: 0 })
    )
  };
}

export function normalizeCelMeshDeformer(
  value: unknown
): CelMeshDeformer | undefined {
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    !Number.isInteger(value.columns) ||
    !Number.isInteger(value.rows)
  ) {
    return undefined;
  }

  const columns = value.columns as number;
  const rows = value.rows as number;

  if (
    columns < 2 ||
    columns > MAX_CEL_MESH_GRID_SIZE ||
    rows < 2 ||
    rows > MAX_CEL_MESH_GRID_SIZE ||
    !Array.isArray(value.offsets) ||
    value.offsets.length !== columns * rows
  ) {
    return undefined;
  }

  const offsets: CelColorPoint[] = [];

  for (const rawOffset of value.offsets) {
    if (
      !isRecord(rawOffset) ||
      !finiteNumber(rawOffset.x) ||
      !finiteNumber(rawOffset.y)
    ) {
      return undefined;
    }

    offsets.push({
      x: Math.max(-MAX_CEL_MESH_OFFSET, Math.min(
        MAX_CEL_MESH_OFFSET,
        rawOffset.x
      )),
      y: Math.max(-MAX_CEL_MESH_OFFSET, Math.min(
        MAX_CEL_MESH_OFFSET,
        rawOffset.y
      ))
    });
  }

  return { version: 1, columns, rows, offsets };
}

/** Bilinearly interpolates the lattice displacement at a drawing-space point. */
export function deformCelPointWithMesh(
  point: CelColorPoint,
  deformer: CelMeshDeformer
): CelColorPoint {
  if (
    !deformer ||
    !Number.isInteger(deformer.columns) ||
    !Number.isInteger(deformer.rows) ||
    deformer.columns < 2 ||
    deformer.rows < 2 ||
    !Array.isArray(deformer.offsets) ||
    deformer.offsets.length !== deformer.columns * deformer.rows
  ) {
    return { x: point.x, y: point.y };
  }

  const gridX = Math.max(
    0,
    Math.min(1, point.x / 1200)
  ) * (deformer.columns - 1);
  const gridY = Math.max(
    0,
    Math.min(1, point.y / 800)
  ) * (deformer.rows - 1);

  const column = Math.min(
    deformer.columns - 2,
    Math.floor(gridX)
  );
  const row = Math.min(
    deformer.rows - 2,
    Math.floor(gridY)
  );
  const tx = gridX - column;
  const ty = gridY - row;

  const topLeft = deformer.offsets[row * deformer.columns + column];
  const topRight = deformer.offsets[row * deformer.columns + column + 1];
  const bottomLeft = deformer.offsets[
    (row + 1) * deformer.columns + column
  ];
  const bottomRight = deformer.offsets[
    (row + 1) * deformer.columns + column + 1
  ];

  const interpolate = (
    a: number,
    b: number,
    c: number,
    d: number
  ) => {
    const top = a + (b - a) * tx;
    const bottom = c + (d - c) * tx;
    return top + (bottom - top) * ty;
  };

  return {
    x: point.x + interpolate(
      topLeft.x, topRight.x, bottomLeft.x, bottomRight.x
    ),
    y: point.y + interpolate(
      topLeft.y, topRight.y, bottomLeft.y, bottomRight.y
    )
  };
}

function safeFrameCount(frameCount: number): number {
  return Math.max(
    1,
    Math.min(
      MAX_CEL_ANIMATION_FRAMES,
      Number.isFinite(frameCount) ? Math.floor(frameCount) : 1
    )
  );
}

function isCanvasShape(value: unknown): value is CanvasShape {
  if (!isRecord(value)) return false;

  return (
    typeof value.id === "string" &&
    ["rect", "ellipse", "text", "freehand", "image"].includes(
      String(value.type)
    ) &&
    finiteNumber(value.x) &&
    finiteNumber(value.y) &&
    finiteNumber(value.width) &&
    finiteNumber(value.height) &&
    typeof value.fill === "string" &&
    typeof value.stroke === "string" &&
    finiteNumber(value.strokeWidth)
  );
}

function cloneCanvasShape(shape: CanvasShape): CanvasShape {
  return {
    ...shape,
    ...(shape.points
      ? {
          points: shape.points.map(point => ({
            ...point,
            ...(point.skinWeights
              ? { skinWeights: point.skinWeights.map(weight => ({ ...weight })) }
              : {})
          }))
        }
      : {}),
    ...(shape.fillGradient
      ? {
          fillGradient: {
            ...shape.fillGradient,
            stops: shape.fillGradient.stops.map(stop => ({ ...stop }))
          }
        }
      : {}),
    ...(shape.layerMask
      ? {
          layerMask: {
            ...shape.layerMask,
            strokes: shape.layerMask.strokes.map(stroke => ({
              ...stroke,
              points: stroke.points.map(point => ({ ...point }))
            }))
          }
        }
      : {})
  };
}

function normalizeCelColorRegions(value: unknown): CelColorRegion[] {
  if (!Array.isArray(value)) return [];

  const ids = new Set<string>();
  const regions: CelColorRegion[] = [];

  for (const raw of value.slice(0, 2000)) {
    if (
      !isRecord(raw) ||
      typeof raw.id !== "string" ||
      !raw.id.trim() ||
      ids.has(raw.id) ||
      typeof raw.swatchId !== "string" ||
      !raw.swatchId.trim()
    ) continue;

    const rawPoints = Array.isArray(raw.points) ? raw.points : [];
    const points = rawPoints.slice(0, 256).filter(
      (point): point is Record<string, unknown> =>
        isRecord(point) &&
        finiteNumber(point.x) &&
        finiteNumber(point.y) &&
        point.x >= 0 && point.x <= 1200 &&
        point.y >= 0 && point.y <= 800
    ).map(point => ({
      x: point.x as number,
      y: point.y as number
    }));

    const maskData =
      typeof raw.maskData === "string" &&
      raw.maskData.startsWith("data:image/png;base64,") &&
      raw.maskData.length <= 16000000
        ? raw.maskData
        : undefined;

    let bounds: CelColorRegionBounds | undefined;
    if (isRecord(raw.bounds)) {
      const { x, y, width, height } = raw.bounds;
      if (
        finiteNumber(x) &&
        finiteNumber(y) &&
        finiteNumber(width) &&
        finiteNumber(height) &&
        Number.isInteger(x) &&
        Number.isInteger(y) &&
        Number.isInteger(width) &&
        Number.isInteger(height) &&
        x >= 0 && y >= 0 &&
        width >= 1 && height >= 1 &&
        x + width <= 1200 &&
        y + height <= 800
      ) {
        bounds = { x, y, width, height };
      }
    }

    const validMask = Boolean(maskData && bounds);
    if (points.length < 3 && !validMask) continue;

    ids.add(raw.id);
    regions.push({
      id: raw.id,
      name: typeof raw.name === "string"
        ? raw.name.slice(0, 80) || "Color region"
        : "Color region",
      swatchId: raw.swatchId,
      points,
      ...(validMask ? { maskData, bounds } : {})
    });
  }

  return regions;
}

function normalizeCelPaintLayer(
  value: unknown,
  drawingId: string
): CelPaintLayer {
  const raw = isRecord(value) ? value : {};

  return {
    id: typeof raw.id === "string" && raw.id.trim()
      ? raw.id
      : `${drawingId}-paint`,
    name: typeof raw.name === "string" && raw.name.trim()
      ? raw.name.slice(0, 64)
      : "Color",
    visible: raw.visible !== false,
    opacity: finiteNumber(raw.opacity)
      ? Math.max(0, Math.min(1, raw.opacity))
      : 1,
    regions: normalizeCelColorRegions(raw.regions)
  };
}

export function createCelDrawing(
  id: string,
  name: string,
  shapes: CanvasShape[] = [],
  colorLayer?: Partial<CelPaintLayer>,
  meshDeformer?: CelMeshDeformer
): CelDrawing {
  const normalizedMesh = normalizeCelMeshDeformer(meshDeformer);

  return {
    id,
    name: name.trim() || "Drawing",
    shapes: shapes.map(cloneCanvasShape),
    colorLayer: normalizeCelPaintLayer(colorLayer, id),
    ...(normalizedMesh ? { meshDeformer: normalizedMesh } : {})
  };
}

export function createCelTrack(
  id: string,
  index = 0,
  name?: string
): CelTrack {
  return {
    id,
    name: name?.trim() || `Animation Layer ${index + 1}`,
    visible: true,
    locked: false,
    opacity: 1,
    drawings: [],
    exposures: []
  };
}

export function createCelAnimation(
  trackId = "cel-layer-1"
): CelAnimation {
  return {
    version: CEL_ANIMATION_VERSION,
    tracks: [createCelTrack(trackId)]
  };
}

export function setCelDrawing(
  track: CelTrack,
  drawing: CelDrawing
): CelTrack {
  if (!drawing.id.trim()) return track;

  const normalized = createCelDrawing(
    drawing.id,
    drawing.name,
    drawing.shapes,
    drawing.colorLayer,
    drawing.meshDeformer
  );

  const index = track.drawings.findIndex(item => item.id === drawing.id);
  if (index < 0) {
    if (track.drawings.length >= MAX_CEL_DRAWINGS_PER_TRACK) return track;

    return {
      ...track,
      drawings: [...track.drawings, normalized]
    };
  }

  return {
    ...track,
    drawings: track.drawings.map((item, drawingIndex) =>
      drawingIndex === index ? normalized : item
    )
  };
}

export function duplicateCelDrawing(
  track: CelTrack,
  drawingId: string,
  newId: string
): CelTrack {
  const source = track.drawings.find(item => item.id === drawingId);
  if (!source || !newId.trim() || track.drawings.some(item => item.id === newId)) {
    return track;
  }

  return setCelDrawing(track, createCelDrawing(
    newId,
    `${source.name} copy`,
    source.shapes,
    {
      ...source.colorLayer,
      id: `${newId}-paint`,
      regions: source.colorLayer.regions.map(region => ({
        ...region,
        points: region.points.map(point => ({ ...point }))
      }))
    },
    source.meshDeformer
      ? {
          ...source.meshDeformer,
          offsets: source.meshDeformer.offsets.map(point => ({ ...point }))
        }
      : undefined
  ));
}

export function copyCelColorRegionToDrawings(
  track: CelTrack,
  sourceDrawingId: string,
  regionId: string,
  targetDrawingIds: string[],
  makeId: () => string
): CelTrack {
  const source = track.drawings.find(item => item.id === sourceDrawingId);
  const region = source?.colorLayer.regions.find(item => item.id === regionId);
  if (!source || !region) return track;

  let next = track;
  const targets = new Set(targetDrawingIds);

  for (const targetId of targets) {
    if (targetId === sourceDrawingId) continue;

    const target = next.drawings.find(item => item.id === targetId);
    if (!target) continue;

    const regionCopy: CelColorRegion = {
      ...region,
      id: makeId(),
      points: region.points.map(point => ({ ...point })),
      ...(region.bounds ? { bounds: { ...region.bounds } } : {})
    };

    if (
      !regionCopy.id.trim() ||
      next.drawings.some(drawing =>
        drawing.colorLayer.regions.some(item => item.id === regionCopy.id)
      )
    ) continue;

    next = setCelDrawing(next, {
      ...target,
      colorLayer: {
        ...target.colorLayer,
        regions: [...target.colorLayer.regions, regionCopy]
      }
    });
  }

  return next;
}

export function removeCelDrawing(
  track: CelTrack,
  drawingId: string
): CelTrack {
  if (!track.drawings.some(item => item.id === drawingId)) return track;

  return {
    ...track,
    drawings: track.drawings.filter(item => item.id !== drawingId),
    exposures: track.exposures.map(exposure =>
      exposure.drawingId === drawingId
        ? { ...exposure, drawingId: null }
        : exposure
    )
  };
}

export function removeCelExposure(
  track: CelTrack,
  exposureId: string
): CelTrack {
  if (!track.exposures.some(item => item.id === exposureId)) return track;

  return {
    ...track,
    exposures: track.exposures.filter(item => item.id !== exposureId)
  };
}

export function placeCelExposure(
  track: CelTrack,
  exposure: CelExposure,
  frameCount: number,
  makeId: () => string
): CelTrack {
  const limit = safeFrameCount(frameCount);
  const endFrame = exposure.startFrame + exposure.duration;

  if (
    !exposure.id.trim() ||
    !Number.isInteger(exposure.startFrame) ||
    !Number.isInteger(exposure.duration) ||
    exposure.startFrame < 0 ||
    exposure.duration < 1 ||
    !Number.isSafeInteger(endFrame) ||
    endFrame > limit ||
    (exposure.drawingId !== null &&
      !track.drawings.some(item => item.id === exposure.drawingId)) ||
    track.exposures.some(item => item.id === exposure.id)
  ) {
    return track;
  }

  const usedIds = new Set([
    ...track.exposures.map(item => item.id),
    exposure.id
  ]);

  const nextId = (): string | null => {
    for (let attempt = 0; attempt < 100; attempt++) {
      const candidate = makeId();
      if (candidate.trim() && !usedIds.has(candidate)) {
        usedIds.add(candidate);
        return candidate;
      }
    }
    return null;
  };

  const result: CelExposure[] = [];

  for (const existing of track.exposures) {
    const existingEnd = existing.startFrame + existing.duration;
    const overlaps =
      existing.startFrame < endFrame &&
      existingEnd > exposure.startFrame;

    if (!overlaps) {
      result.push(existing);
      continue;
    }

    // Preserve the unaffected portion before the replacement.
    if (existing.startFrame < exposure.startFrame) {
      result.push({
        ...existing,
        duration: exposure.startFrame - existing.startFrame
      });
    }

    // Preserve the unaffected portion after the replacement.
    if (existingEnd > endFrame) {
      const splitId = nextId();
      if (!splitId) return track;

      result.push({
        ...existing,
        id: splitId,
        startFrame: endFrame,
        duration: existingEnd - endFrame
      });
    }
  }

  result.push({ ...exposure });
  result.sort((a, b) => a.startFrame - b.startFrame);

  return { ...track, exposures: result };
}

function getCelExposureIndexAtFrame(
  track: CelTrack,
  frame: number
): number {
  if (!Number.isInteger(frame) || frame < 0) return -1;

  let low = 0;
  let high = track.exposures.length - 1;

  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const exposure = track.exposures[middle];
    const end = exposure.startFrame + exposure.duration;

    if (frame < exposure.startFrame) {
      high = middle - 1;
    } else if (frame >= end) {
      low = middle + 1;
    } else {
      return middle;
    }
  }

  return -1;
}

export function getCelExposureAtFrame(
  track: CelTrack,
  frame: number
): CelExposure | null {
  const index = getCelExposureIndexAtFrame(track, frame);
  return index < 0 ? null : track.exposures[index];
}

/**
 * Returns drawings from the exposure blocks immediately before and after
 * the exposure containing the requested frame.
 *
 * A blank exposure deliberately returns null for that side. The lookup
 * does not skip blank exposures or ghost a drawing held by the current
 * exposure back onto itself.
 */
export function getCelOnionSkinDrawings(
  track: CelTrack,
  frame: number
): { previous: CelDrawing | null; next: CelDrawing | null } {
  const index = getCelExposureIndexAtFrame(track, frame);

  if (index < 0) {
    return { previous: null, next: null };
  }

  const resolveDrawing = (exposure: CelExposure | undefined): CelDrawing | null => {
    if (!exposure?.drawingId) return null;

    return track.drawings.find(
      drawing => drawing.id === exposure.drawingId
    ) ?? null;
  };

  return {
    previous: resolveDrawing(track.exposures[index - 1]),
    next: resolveDrawing(track.exposures[index + 1])
  };
}

export function getCelDrawingAtFrame(
  track: CelTrack,
  frame: number
): CelDrawing | null {
  const exposure = getCelExposureAtFrame(track, frame);
  if (!exposure?.drawingId) return null;

  return track.drawings.find(
    drawing => drawing.id === exposure.drawingId
  ) ?? null;
}

export function normalizeCelAnimation(
  value: unknown,
  frameCount: number
): CelAnimation {
  const fallback = createCelAnimation();
  const limit = safeFrameCount(frameCount);

  if (
    !isRecord(value) ||
    value.version !== CEL_ANIMATION_VERSION ||
    !Array.isArray(value.tracks)
  ) {
    return fallback;
  }

  const trackIds = new Set<string>();
  const tracks: CelTrack[] = [];

  for (const rawTrack of value.tracks.slice(0, MAX_CEL_TRACKS)) {
    if (
      !isRecord(rawTrack) ||
      typeof rawTrack.id !== "string" ||
      !rawTrack.id.trim() ||
      trackIds.has(rawTrack.id)
    ) {
      continue;
    }

    trackIds.add(rawTrack.id);

    const drawingIds = new Set<string>();
    const drawings: CelDrawing[] = [];

    if (Array.isArray(rawTrack.drawings)) {
      for (const rawDrawing of rawTrack.drawings.slice(
        0,
        MAX_CEL_DRAWINGS_PER_TRACK
      )) {
        if (
          !isRecord(rawDrawing) ||
          typeof rawDrawing.id !== "string" ||
          !rawDrawing.id.trim() ||
          drawingIds.has(rawDrawing.id) ||
          !Array.isArray(rawDrawing.shapes)
        ) {
          continue;
        }

        drawingIds.add(rawDrawing.id);

        drawings.push(createCelDrawing(
          rawDrawing.id,
          typeof rawDrawing.name === "string" ? rawDrawing.name : "Drawing",
          rawDrawing.shapes
            .slice(0, MAX_CEL_SHAPES_PER_DRAWING)
            .filter(isCanvasShape)
            .map(cloneCanvasShape),
          isRecord(rawDrawing.colorLayer)
            ? rawDrawing.colorLayer as Partial<CelPaintLayer>
            : undefined,
          isRecord(rawDrawing.meshDeformer)
            ? rawDrawing.meshDeformer as unknown as CelMeshDeformer
            : undefined
        ));
      }
    }

    const exposureIds = new Set<string>();
    const candidates: CelExposure[] = [];

    if (Array.isArray(rawTrack.exposures)) {
      for (const rawExposure of rawTrack.exposures.slice(
        0,
        MAX_CEL_EXPOSURES_PER_TRACK
      )) {
        if (
          !isRecord(rawExposure) ||
          typeof rawExposure.id !== "string" ||
          !rawExposure.id.trim() ||
          exposureIds.has(rawExposure.id) ||
          !Number.isInteger(rawExposure.startFrame) ||
          !Number.isInteger(rawExposure.duration) ||
          (rawExposure.startFrame as number) < 0 ||
          (rawExposure.duration as number) < 1
        ) {
          continue;
        }

        const startFrame = rawExposure.startFrame as number;
        const duration = rawExposure.duration as number;
        const endFrame = startFrame + duration;
        const drawingId = rawExposure.drawingId;

        if (
          !Number.isSafeInteger(endFrame) ||
          endFrame > limit ||
          (drawingId !== null &&
            (typeof drawingId !== "string" || !drawingIds.has(drawingId)))
        ) {
          continue;
        }

        exposureIds.add(rawExposure.id);
        candidates.push({
          id: rawExposure.id,
          startFrame,
          duration,
          drawingId
        });
      }
    }

    candidates.sort((a, b) => a.startFrame - b.startFrame);

    const exposures: CelExposure[] = [];
    let previousEnd = 0;

    for (const exposure of candidates) {
      if (exposures.length > 0 && exposure.startFrame < previousEnd) {
        continue;
      }

      exposures.push(exposure);
      previousEnd = exposure.startFrame + exposure.duration;
    }

    const rawOpacity = finiteNumber(rawTrack.opacity)
      ? rawTrack.opacity
      : 1;

    tracks.push({
      id: rawTrack.id,
      name: typeof rawTrack.name === "string"
        ? rawTrack.name
        : `Animation Layer ${tracks.length + 1}`,
      visible: typeof rawTrack.visible === "boolean"
        ? rawTrack.visible
        : true,
      locked: typeof rawTrack.locked === "boolean"
        ? rawTrack.locked
        : false,
      opacity: Math.max(0, Math.min(1, rawOpacity)),
      drawings,
      exposures
    });
  }

  return {
    version: CEL_ANIMATION_VERSION,
    tracks: tracks.length > 0 ? tracks : fallback.tracks
  };
}
