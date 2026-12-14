import type {
  CanvasShape,
  FillGradient,
  Point,
} from "../editor/types";
import type {
  CelColorRegion,
  CelDrawing,
  CelMeshDeformer,
  CelPaintLayer,
} from "./cels";

/**
 * Interpolates compatible vector geometry between two exposed cel drawings.
 *
 * Incompatible artwork is retained as independently identified shapes and
 * cross-faded. Source and target drawings are never mutated.
 */
function clampProgress(value: number): number {
  return Number.isFinite(value)
    ? Math.max(0, Math.min(1, value))
    : 0.5;
}

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function lerp(a: number, b: number, progress: number): number {
  return a + (b - a) * progress;
}

function lerpOptional(
  a: number | undefined,
  b: number | undefined,
  progress: number
): number | undefined {
  if (finite(a) && finite(b)) return lerp(a, b, progress);
  const selected = progress < 0.5 ? a : b;
  return finite(selected) ? selected : undefined;
}

function lerpAngle(a: number, b: number, progress: number): number {
  const difference = ((b - a + 540) % 360) - 180;
  const angle = a + difference * progress;
  return ((angle % 360) + 360) % 360;
}

function parseHexColor(value: string): number[] | null {
  const match = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(
    value.trim()
  );
  if (!match) return null;

  const digits = match[1];
  if (digits.length === 3 || digits.length === 4) {
    return [...digits].map(character =>
      parseInt(character + character, 16)
    );
  }

  return digits.match(/../g)?.map(pair => parseInt(pair, 16)) ?? null;
}

function formatHexColor(channels: number[]): string {
  return "#" + channels
    .map(channel =>
      Math.round(Math.max(0, Math.min(255, channel)))
        .toString(16)
        .padStart(2, "0")
    )
    .join("");
}

function lerpColor(a: string, b: string, progress: number): string {
  const left = parseHexColor(a);
  const right = parseHexColor(b);

  if (!left || !right || left.length !== right.length) {
    return progress < 0.5 ? a : b;
  }

  return formatHexColor(
    left.map((channel, index) =>
      lerp(channel, right[index], progress)
    )
  );
}

function cloneGradient(
  gradient: FillGradient,
  makeId: () => string
): FillGradient {
  return {
    ...gradient,
    stops: gradient.stops.map(stop => ({
      ...stop,
      id: makeId(),
    })),
  };
}

function interpolateGradient(
  source: FillGradient,
  target: FillGradient,
  progress: number,
  makeId: () => string
): FillGradient | null {
  if (
    source.type !== target.type ||
    source.stops.length !== target.stops.length
  ) {
    return null;
  }

  return {
    type: source.type,
    angle: lerpAngle(source.angle, target.angle, progress),
    centerX: lerp(source.centerX, target.centerX, progress),
    centerY: lerp(source.centerY, target.centerY, progress),
    radius: lerp(source.radius, target.radius, progress),
    stops: source.stops.map((stop, index) => ({
      id: makeId(),
      color: lerpColor(
        stop.color,
        target.stops[index].color,
        progress
      ),
      offset: lerp(
        stop.offset,
        target.stops[index].offset,
        progress
      ),
    })),
  };
}

function cloneShape(
  shape: CanvasShape,
  id: string,
  makeId: () => string
): CanvasShape {
  return {
    ...shape,
    id,
    ...(shape.points
      ? {
          points: shape.points.map(point => ({
            ...point,
            ...(point.skinWeights
              ? {
                  skinWeights: point.skinWeights.map(weight => ({
                    ...weight,
                  })),
                }
              : {}),
          })),
        }
      : {}),
    ...(shape.fillGradient
      ? { fillGradient: cloneGradient(shape.fillGradient, makeId) }
      : {}),
    ...(shape.layerMask
      ? {
          layerMask: {
            ...shape.layerMask,
            strokes: shape.layerMask.strokes.map(stroke => ({
              ...stroke,
              points: stroke.points.map(point => ({ ...point })),
            })),
          },
        }
      : {}),
  };
}

function interpolateWeights(
  source: NonNullable<Point["skinWeights"]>,
  target: NonNullable<Point["skinWeights"]>,
  progress: number
): NonNullable<Point["skinWeights"]> {
  const totals = new Map<string, number>();

  for (const weight of source) {
    if (finite(weight.weight) && weight.weight > 0) {
      totals.set(
        weight.boneId,
        (totals.get(weight.boneId) ?? 0) +
          weight.weight * (1 - progress)
      );
    }
  }

  for (const weight of target) {
    if (finite(weight.weight) && weight.weight > 0) {
      totals.set(
        weight.boneId,
        (totals.get(weight.boneId) ?? 0) +
          weight.weight * progress
      );
    }
  }

  const strongest = [...totals.entries()]
    .filter(([, weight]) => weight > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 4);

  const total = strongest.reduce((sum, item) => sum + item[1], 0);
  if (total <= 1e-10) return [];

  return strongest.map(([boneId, weight]) => ({
    boneId,
    weight: weight / total,
  }));
}

function interpolatePoint(
  source: Point,
  target: Point,
  progress: number
): Point {
  const selected = progress < 0.5 ? source : target;
  const point: Point = {
    ...selected,
    x: lerp(source.x, target.x, progress),
    y: lerp(source.y, target.y, progress),
  };

  const optionalFields = [
    "pressure",
    "tiltX",
    "tiltY",
    "twist",
    "speed",
    "skinBindX",
    "skinBindY",
  ] as const;

  for (const field of optionalFields) {
    const value = lerpOptional(source[field], target[field], progress);
    if (value === undefined) {
      delete point[field];
    } else {
      point[field] = value;
    }
  }

  if (source.skinWeights?.length && target.skinWeights?.length) {
    point.skinWeights = interpolateWeights(
      source.skinWeights,
      target.skinWeights,
      progress
    );
  } else if (selected.skinWeights) {
    point.skinWeights = selected.skinWeights.map(weight => ({
      ...weight,
    }));
  } else {
    delete point.skinWeights;
  }

  return point;
}


const MAX_RESAMPLED_STROKE_POINTS = 2048;
const STROKE_PATH_EPSILON = 1e-8;

function clonePoint(point: Point): Point {
  return {
    ...point,
    ...(point.skinWeights
      ? {
          skinWeights: point.skinWeights.map(weight => ({
            ...weight,
          })),
        }
      : {}),
  };
}

function pathCumulativeLengths(points: Point[]): number[] {
  const cumulative = [0];

  for (let index = 1; index < points.length; index++) {
    const segmentLength = Math.hypot(
      points[index].x - points[index - 1].x,
      points[index].y - points[index - 1].y
    );

    cumulative.push(
      cumulative[index - 1] +
        (Number.isFinite(segmentLength) ? segmentLength : 0)
    );
  }

  return cumulative;
}


type StrokeTurnEvent = {
  distance: number;
  angle: number;
  strength: number;
};

const CURVATURE_INFLUENCE_RATIO = 0.08;
const CURVATURE_SAMPLING_STRENGTH = 3;

function getStrokeTurnEvents(
  points: Point[],
  cumulative: number[]
): StrokeTurnEvent[] {
  const events: StrokeTurnEvent[] = [];

  for (let index = 1; index < points.length - 1; index++) {
    const previous = points[index - 1];
    const current = points[index];
    const next = points[index + 1];

    const incomingX = current.x - previous.x;
    const incomingY = current.y - previous.y;
    const outgoingX = next.x - current.x;
    const outgoingY = next.y - current.y;

    const incomingLength = Math.hypot(incomingX, incomingY);
    const outgoingLength = Math.hypot(outgoingX, outgoingY);

    if (
      incomingLength <= STROKE_PATH_EPSILON ||
      outgoingLength <= STROKE_PATH_EPSILON
    ) {
      continue;
    }

    const cosine = Math.max(
      -1,
      Math.min(
        1,
        (
          incomingX * outgoingX +
          incomingY * outgoingY
        ) / (incomingLength * outgoingLength)
      )
    );

    const angle = Math.acos(cosine);

    // Ignore tiny changes caused by insignificant hand-drawn jitter.
    if (angle < Math.PI / 180) continue;

    events.push({
      distance: cumulative[index],
      angle,
      strength: angle / Math.PI,
    });
  }

  return events;
}

function totalStrokeCurvature(events: StrokeTurnEvent[]): number {
  return events.reduce((total, event) => total + event.angle, 0);
}

function createCurvatureSamplingMap(
  points: Point[],
  cumulative: number[],
  totalLength: number
): { distances: number[]; weightedDistances: number[] } {
  const turns = getStrokeTurnEvents(points, cumulative);

  if (turns.length === 0) {
    return {
      distances: [0, totalLength],
      weightedDistances: [0, totalLength],
    };
  }

  const radius = Math.max(
    totalLength * CURVATURE_INFLUENCE_RATIO,
    STROKE_PATH_EPSILON * 10
  );

  const boundaries = new Set<number>([0, totalLength]);

  for (const turn of turns) {
    const start = turn.distance - radius;
    const end = turn.distance + radius;

    if (start > 0 && start < totalLength) boundaries.add(start);
    if (turn.distance > 0 && turn.distance < totalLength) {
      boundaries.add(turn.distance);
    }
    if (end > 0 && end < totalLength) boundaries.add(end);
  }

  const distances = [...boundaries].sort((a, b) => a - b);
  const weightedDistances = [0];

  // Prefix sums make the combined influence of nearby turns O(log n)
  // per interval instead of scanning every turn for every interval.
  const prefixStrength = [0];
  const prefixWeightedDistance = [0];

  for (const turn of turns) {
    prefixStrength.push(
      prefixStrength[prefixStrength.length - 1] + turn.strength
    );
    prefixWeightedDistance.push(
      prefixWeightedDistance[prefixWeightedDistance.length - 1] +
      turn.distance * turn.strength
    );
  }

  function lowerBound(distance: number): number {
    let low = 0;
    let high = turns.length;

    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (turns[middle].distance < distance) low = middle + 1;
      else high = middle;
    }

    return low;
  }

  function upperBound(distance: number): number {
    let low = 0;
    let high = turns.length;

    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (turns[middle].distance <= distance) low = middle + 1;
      else high = middle;
    }

    return low;
  }

  for (let index = 1; index < distances.length; index++) {
    const start = distances[index - 1];
    const end = distances[index];
    const midpoint = (start + end) / 2;

    const leftStart = lowerBound(midpoint - radius);
    const split = upperBound(midpoint);
    const rightEnd = upperBound(midpoint + radius);

    const leftStrength =
      prefixStrength[split] - prefixStrength[leftStart];
    const leftMoment =
      prefixWeightedDistance[split] -
      prefixWeightedDistance[leftStart];

    const rightStrength =
      prefixStrength[rightEnd] - prefixStrength[split];
    const rightMoment =
      prefixWeightedDistance[rightEnd] -
      prefixWeightedDistance[split];

    const leftInfluence =
      leftStrength * (1 - midpoint / radius) +
      leftMoment / radius;

    const rightInfluence =
      rightStrength * (1 + midpoint / radius) -
      rightMoment / radius;

    const curvatureInfluence = Math.max(
      0,
      leftInfluence + rightInfluence
    );

    // Each triangular influence is linear between the inserted boundaries.
    // Midpoint integration therefore exactly integrates each interval.
    const density =
      1 + CURVATURE_SAMPLING_STRENGTH * curvatureInfluence;

    weightedDistances.push(
      weightedDistances[weightedDistances.length - 1] +
      (end - start) * density
    );
  }

  return { distances, weightedDistances };
}

function getAdaptiveStrokePointCount(
  source: Point[],
  target: Point[]
): number {
  const sourceCumulative = pathCumulativeLengths(source);
  const targetCumulative = pathCumulativeLengths(target);

  const sourceLength = sourceCumulative[sourceCumulative.length - 1] ?? 0;
  const targetLength = targetCumulative[targetCumulative.length - 1] ?? 0;
  const longestLength = Math.max(sourceLength, targetLength);

  const sourceDensity = sourceLength > STROKE_PATH_EPSILON
    ? (source.length - 1) / sourceLength
    : 0;
  const targetDensity = targetLength > STROKE_PATH_EPSILON
    ? (target.length - 1) / targetLength
    : 0;

  const densestPath = Math.max(sourceDensity, targetDensity);
  const densityBasedCount = densestPath > 0
    ? Math.ceil(longestLength * densestPath) + 1
    : 2;

  const sourceTurns = getStrokeTurnEvents(source, sourceCumulative);
  const targetTurns = getStrokeTurnEvents(target, targetCumulative);
  const strongestCurvature = Math.max(
    totalStrokeCurvature(sourceTurns),
    totalStrokeCurvature(targetTurns)
  );

  // Add samples for meaningful bends even when both input paths are sparse.
  const curvatureBasedCount = 2 + Math.ceil(
    (strongestCurvature / (Math.PI / 4)) * 2
  );

  const requestedCount = Math.max(
    source.length,
    target.length,
    densityBasedCount,
    curvatureBasedCount,
    2
  );

  return Math.max(
    2,
    Math.min(MAX_RESAMPLED_STROKE_POINTS, requestedCount)
  );
}

function samplePathAtDistance(
  points: Point[],
  cumulative: number[],
  totalLength: number,
  distance: number,
  fallbackProgress: number
): Point {
  if (points.length === 1) {
    return clonePoint(points[0]);
  }

  // A tap or fully stationary path has no meaningful arc length.
  // Sample its point metadata by the original point sequence instead.
  if (totalLength <= STROKE_PATH_EPSILON) {
    const position = fallbackProgress * (points.length - 1);
    const startIndex = Math.floor(position);
    const endIndex = Math.min(startIndex + 1, points.length - 1);

    return interpolatePoint(
      points[startIndex],
      points[endIndex],
      position - startIndex
    );
  }

  if (distance <= 0) return clonePoint(points[0]);
  if (distance >= totalLength) return clonePoint(points[points.length - 1]);

  // Find the segment containing this arc-length position.
  let low = 1;
  let high = points.length - 1;

  while (low < high) {
    const middle = Math.floor((low + high) / 2);

    if (cumulative[middle] < distance) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }

  const segmentLength = cumulative[low] - cumulative[low - 1];

  if (segmentLength <= STROKE_PATH_EPSILON) {
    return clonePoint(points[low]);
  }

  const segmentProgress = Math.max(
    0,
    Math.min(
      1,
      (distance - cumulative[low - 1]) / segmentLength
    )
  );

  return interpolatePoint(
    points[low - 1],
    points[low],
    segmentProgress
  );
}

function resampleStrokePath(
  points: Point[],
  sampleCount: number
): Point[] {
  const cumulative = pathCumulativeLengths(points);
  const totalLength = cumulative[cumulative.length - 1] ?? 0;

  if (points.length === 0) return [];

  if (points.length === 1) {
    return Array.from(
      { length: sampleCount },
      () => clonePoint(points[0])
    );
  }

  // A stationary stroke has no arc-length or curvature information.
  if (totalLength <= STROKE_PATH_EPSILON) {
    return Array.from({ length: sampleCount }, (_, index) => {
      const progress = sampleCount <= 1
        ? 0
        : index / (sampleCount - 1);

      return samplePathAtDistance(
        points,
        cumulative,
        totalLength,
        0,
        progress
      );
    });
  }

  const samplingMap = createCurvatureSamplingMap(
    points,
    cumulative,
    totalLength
  );
  const weightedTotal =
    samplingMap.weightedDistances[
      samplingMap.weightedDistances.length - 1
    ] ?? totalLength;

  return Array.from({ length: sampleCount }, (_, index) => {
    const progress = sampleCount <= 1
      ? 0
      : index / (sampleCount - 1);
    const weightedDistance = weightedTotal * progress;

    let low = 1;
    let high = samplingMap.distances.length - 1;

    while (low < high) {
      const middle = Math.floor((low + high) / 2);

      if (samplingMap.weightedDistances[middle] < weightedDistance) {
        low = middle + 1;
      } else {
        high = middle;
      }
    }

    const weightedStart = samplingMap.weightedDistances[low - 1];
    const weightedEnd = samplingMap.weightedDistances[low];
    const intervalWeight = weightedEnd - weightedStart;

    const intervalProgress = intervalWeight > STROKE_PATH_EPSILON
      ? Math.max(
          0,
          Math.min(
            1,
            (weightedDistance - weightedStart) / intervalWeight
          )
        )
      : 0;

    const arcDistance = lerp(
      samplingMap.distances[low - 1],
      samplingMap.distances[low],
      intervalProgress
    );

    return samplePathAtDistance(
      points,
      cumulative,
      totalLength,
      arcDistance,
      progress
    );
  });
}

function pointDistance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function shouldReverseStrokeTarget(
  source: Point[],
  target: Point[]
): boolean {
  if (source.length < 2 || target.length < 2) return false;

  const sourceStart = source[0];
  const sourceEnd = source[source.length - 1];
  const targetStart = target[0];
  const targetEnd = target[target.length - 1];

  const directDistance =
    pointDistance(sourceStart, targetStart) +
    pointDistance(sourceEnd, targetEnd);

  const reversedDistance =
    pointDistance(sourceStart, targetEnd) +
    pointDistance(sourceEnd, targetStart);

  return reversedDistance + STROKE_PATH_EPSILON < directDistance;
}

function canInterpolateShapes(
  source: CanvasShape,
  target: CanvasShape
): boolean {
  if (source.type !== target.type) return false;

  if (source.type === "text") {
    return source.text === target.text;
  }

  if (source.type === "image") {
    return (
      source.imageData === target.imageData &&
      source.imageMime === target.imageMime
    );
  }

  if (source.type === "freehand") {
    return (
      source.pointGeometry === target.pointGeometry &&
      (source.skinRigId ?? "") === (target.skinRigId ?? "") &&
      Array.isArray(source.points) &&
      Array.isArray(target.points) &&
      (
        source.points.length === target.points.length ||
        (
          (source.pointGeometry ?? "stroke") === "stroke" &&
          source.points.length > 0 &&
          target.points.length > 0
        )
      )
    );
  }

  return source.type === "rect" || source.type === "ellipse";
}

function interpolateShape(
  source: CanvasShape,
  target: CanvasShape,
  progress: number,
  makeId: () => string
): CanvasShape {
  const selected = progress < 0.5 ? source : target;
  const result = cloneShape(selected, makeId(), makeId);

  result.x = lerp(source.x, target.x, progress);
  result.y = lerp(source.y, target.y, progress);
  result.width = lerp(source.width, target.width, progress);
  result.height = lerp(source.height, target.height, progress);
  result.rotation = lerpAngle(
    source.rotation ?? 0,
    target.rotation ?? 0,
    progress
  );
  result.strokeWidth = lerp(
    source.strokeWidth,
    target.strokeWidth,
    progress
  );
  result.opacity = Math.max(
    0,
    Math.min(
      100,
      lerp(source.opacity ?? 100, target.opacity ?? 100, progress)
    )
  );
  result.fill = lerpColor(source.fill, target.fill, progress);
  result.stroke = lerpColor(source.stroke, target.stroke, progress);

  const fontSize = lerpOptional(
    source.fontSize,
    target.fontSize,
    progress
  );
  if (fontSize === undefined) delete result.fontSize;
  else result.fontSize = fontSize;

  if (source.points && target.points) {
    const isResampleableStroke =
      source.type === "freehand" &&
      (source.pointGeometry ?? "stroke") === "stroke" &&
      source.points.length > 0 &&
      target.points.length > 0;

    if (isResampleableStroke) {
      const alignedTargetPoints = shouldReverseStrokeTarget(
        source.points,
        target.points
      )
        ? [...target.points].reverse()
        : target.points;

      const sampleCount = getAdaptiveStrokePointCount(
        source.points,
        alignedTargetPoints
      );

      const sourceSamples = resampleStrokePath(
        source.points,
        sampleCount
      );
      const targetSamples = resampleStrokePath(
        alignedTargetPoints,
        sampleCount
      );

      result.points = sourceSamples.map((point, index) =>
        interpolatePoint(point, targetSamples[index], progress)
      );
    } else {
      result.points = source.points.map((point, index) =>
        interpolatePoint(point, target.points![index], progress)
      );
    }
  }

  if (source.fillGradient && target.fillGradient) {
    const gradient = interpolateGradient(
      source.fillGradient,
      target.fillGradient,
      progress,
      makeId
    );
    if (gradient) result.fillGradient = gradient;
  }

  return result;
}

function fadeShape(
  shape: CanvasShape,
  opacityMultiplier: number,
  makeId: () => string
): CanvasShape {
  const result = cloneShape(shape, makeId(), makeId);
  result.opacity = Math.max(
    0,
    Math.min(100, (shape.opacity ?? 100) * opacityMultiplier)
  );
  return result;
}

function regionCompatible(
  source: CelColorRegion,
  target: CelColorRegion
): boolean {
  return (
    source.swatchId === target.swatchId &&
    source.points.length === target.points.length
  );
}

function cloneRegion(
  region: CelColorRegion,
  makeId: () => string
): CelColorRegion {
  return {
    ...region,
    id: makeId(),
    points: region.points.map(point => ({ ...point })),
    ...(region.bounds ? { bounds: { ...region.bounds } } : {}),
  };
}

function interpolateRegion(
  source: CelColorRegion,
  target: CelColorRegion,
  progress: number,
  makeId: () => string
): CelColorRegion {
  const selected = progress < 0.5 ? source : target;
  const result: CelColorRegion = {
    ...selected,
    id: makeId(),
    points: source.points.map((point, index) => ({
      x: lerp(point.x, target.points[index].x, progress),
      y: lerp(point.y, target.points[index].y, progress),
    })),
  };

  if (source.bounds && target.bounds) {
    result.bounds = {
      x: lerp(source.bounds.x, target.bounds.x, progress),
      y: lerp(source.bounds.y, target.bounds.y, progress),
      width: lerp(source.bounds.width, target.bounds.width, progress),
      height: lerp(source.bounds.height, target.bounds.height, progress),
    };
  } else if (selected.bounds) {
    result.bounds = { ...selected.bounds };
  }

  return result;
}

function interpolatePaintLayer(
  source: CelPaintLayer,
  target: CelPaintLayer,
  drawingId: string,
  progress: number,
  makeId: () => string
): CelPaintLayer {
  const selected = progress < 0.5 ? source : target;
  const other = progress < 0.5 ? target : source;

  const regions = selected.regions.map((region, index) => {
    const matching = other.regions.find(item => item.id === region.id) ??
      other.regions[index];

    return matching && regionCompatible(region, matching)
      ? interpolateRegion(region, matching, progress, makeId)
      : cloneRegion(region, makeId);
  });

  return {
    id: `${drawingId}-paint`,
    name: selected.name,
    visible: selected.visible,
    opacity: Math.max(
      0,
      Math.min(1, lerp(source.opacity, target.opacity, progress))
    ),
    regions,
  };
}

function cloneMesh(mesh: CelMeshDeformer): CelMeshDeformer {
  return {
    ...mesh,
    offsets: mesh.offsets.map(point => ({ ...point })),
  };
}

function interpolateMesh(
  source: CelMeshDeformer | undefined,
  target: CelMeshDeformer | undefined,
  progress: number
): CelMeshDeformer | undefined {
  if (!source && !target) return undefined;
  if (!source || !target) {
    return cloneMesh((progress < 0.5 ? source : target) ?? source ?? target!);
  }

  if (
    source.columns !== target.columns ||
    source.rows !== target.rows ||
    source.offsets.length !== target.offsets.length
  ) {
    return cloneMesh(progress < 0.5 ? source : target);
  }

  return {
    version: 1,
    columns: source.columns,
    rows: source.rows,
    offsets: source.offsets.map((point, index) => ({
      x: lerp(point.x, target.offsets[index].x, progress),
      y: lerp(point.y, target.offsets[index].y, progress),
    })),
  };
}

/**
 * Creates an independently editable Douga drawing between two Genga poses.
 * Compatible vector shapes are interpolated; incompatible shapes cross-fade.
 */
export function interpolateCelDrawing(
  source: CelDrawing,
  target: CelDrawing,
  progressValue: number,
  drawingId: string,
  makeId: () => string
): CelDrawing {
  const progress = clampProgress(progressValue);
  const usedTargets = new Set<number>();
  const shapes: CanvasShape[] = [];

  for (let sourceIndex = 0; sourceIndex < source.shapes.length; sourceIndex++) {
    const sourceShape = source.shapes[sourceIndex];

    let targetIndex = target.shapes.findIndex((candidate, index) =>
      !usedTargets.has(index) &&
      candidate.id === sourceShape.id &&
      canInterpolateShapes(sourceShape, candidate)
    );

    if (
      targetIndex < 0 &&
      sourceIndex < target.shapes.length &&
      !usedTargets.has(sourceIndex) &&
      canInterpolateShapes(sourceShape, target.shapes[sourceIndex])
    ) {
      targetIndex = sourceIndex;
    }

    if (targetIndex >= 0) {
      usedTargets.add(targetIndex);
      shapes.push(interpolateShape(
        sourceShape,
        target.shapes[targetIndex],
        progress,
        makeId
      ));
    } else {
      shapes.push(fadeShape(sourceShape, 1 - progress, makeId));
    }
  }

  for (let index = 0; index < target.shapes.length; index++) {
    if (!usedTargets.has(index)) {
      shapes.push(fadeShape(target.shapes[index], progress, makeId));
    }
  }

  return {
    id: drawingId,
    name: `In-between · ${source.name} → ${target.name}`,
    shapes,
    colorLayer: interpolatePaintLayer(
      source.colorLayer,
      target.colorLayer,
      drawingId,
      progress,
      makeId
    ),
    ...(interpolateMesh(
      source.meshDeformer,
      target.meshDeformer,
      progress
    )
      ? {
          meshDeformer: interpolateMesh(
            source.meshDeformer,
            target.meshDeformer,
            progress
          ),
        }
      : {}),
  };
}
