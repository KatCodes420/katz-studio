import type { CanvasShape, Point } from "./types";
import { getStrokeMetrics, interpolateStrokePoint } from "./stroke";

export interface EraseResult {
  changed: boolean;
  fragments: CanvasShape[];
}

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;

  if (dx === 0 && dy === 0) {
    return Math.hypot(p.x - a.x, p.y - a.y);
  }

  const t = Math.max(
    0,
    Math.min(
      1,
      ((p.x - a.x) * dx + (p.y - a.y) * dy) /
        (dx * dx + dy * dy)
    )
  );

  return Math.hypot(
    p.x - (a.x + t * dx),
    p.y - (a.y + t * dy)
  );
}

function distanceToTrail(point: Point, trail: Point[]): number {
  if (trail.length === 0) return Infinity;

  if (trail.length === 1) {
    return Math.hypot(
      point.x - trail[0].x,
      point.y - trail[0].y
    );
  }

  let minimum = Infinity;

  for (let i = 1; i < trail.length; i++) {
    minimum = Math.min(
      minimum,
      distanceToSegment(point, trail[i - 1], trail[i])
    );
  }

  return minimum;
}

function rotatePoint(
  point: Point,
  center: Point,
  degrees: number
): Point {
  const radians = (degrees * Math.PI) / 180;

  const dx = point.x - center.x;
  const dy = point.y - center.y;

  return {
    ...point,
    x: center.x + dx * Math.cos(radians) - dy * Math.sin(radians),
    y: center.y + dx * Math.sin(radians) + dy * Math.cos(radians),
  };
}

function createFragment(
  original: CanvasShape,
  points: Point[],
  index: number
): CanvasShape {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);

  const minX = Math.min(...xs);
  const minY = Math.min(...ys);

  const width = Math.max(1, Math.max(...xs) - minX);
  const height = Math.max(1, Math.max(...ys) - minY);

  return {
    ...original,
    id: index === 0 ? original.id : crypto.randomUUID(),
    name:
      index === 0
        ? original.name
        : original.name
          ? `${original.name} (cut ${index + 1})`
          : undefined,
    x: minX,
    y: minY,
    width,
    height,
    rotation: 0,
    points: points.map((point) => ({
      ...point,
      x: (point.x - minX) / width,
      y: (point.y - minY) / height,
    })),
  };
}

/**
 * Removes the portions of a freehand stroke touched by the eraser trail.
 *
 * The remaining portions become independent editable SVG paths.
 * A single eraser gesture can generate multiple fragments.
 */
export function eraseFreehandShape(
  shape: CanvasShape,
  trail: Point[],
  radius = 12
): EraseResult {
  if (
    shape.type !== "freehand" ||
    !shape.points ||
    shape.points.length === 0 ||
    trail.length === 0
  ) {
    return { changed: false, fragments: [shape] };
  }

  // A single-point freehand shape is a brush dab, not a path.
  if (shape.points.length === 1) {
    const point = shape.points[0];
    const center = {
      x: shape.x + shape.width / 2,
      y: shape.y + shape.height / 2,
    };
    const absolute = {
      ...point,
      x: shape.x + point.x * shape.width,
      y: shape.y + point.y * shape.height,
    };
    const rotated = rotatePoint(absolute, center, shape.rotation ?? 0);

    const brushMultiplier =
      shape.brushType === "marker" ? 2.2 :
      shape.brushType === "highlighter" ? 4 :
      shape.brushType === "airbrush" ? 3 :
      shape.brushType === "calligraphy" ? 2.6 :
      shape.brushType === "pencil" ? 0.7 : 1;

    const metrics = getStrokeMetrics(
      point,
      shape.strokeWidth * brushMultiplier,
      1,
      {
        pressureSizeSensitivity: shape.pressureSizeSensitivity ?? 0,
        speedSizeSensitivity: shape.speedSizeSensitivity ?? 0,
        tiltSensitivity: shape.tiltSensitivity ?? 0,
      }
    );

    const eraseRadius = Math.max(0, radius) + metrics.width / 2;
    const erased = distanceToTrail(rotated, trail) <= eraseRadius;

    return erased
      ? { changed: true, fragments: [] }
      : { changed: false, fragments: [shape] };
  }

  const center = {
    x: shape.x + shape.width / 2,
    y: shape.y + shape.height / 2,
  };

  const rotation = shape.rotation ?? 0;

  // Convert normalized SVG points to document coordinates.
  // Account for any rotation before erasing.
  const sourcePoints = shape.points.map((point) => {
    const absolute = {
      ...point,
      x: shape.x + point.x * shape.width,
      y: shape.y + point.y * shape.height,
    };

    return rotatePoint(absolute, center, rotation);
  });

  // Densify long segments so fast eraser movements don't leave gaps.
  const samples: Point[] = [sourcePoints[0]];

  for (let i = 1; i < sourcePoints.length; i++) {
    const a = sourcePoints[i - 1];
    const b = sourcePoints[i];

    const distance = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(1, Math.ceil(distance / 2));

    for (let step = 1; step <= steps; step++) {
      const t = step / steps;

      samples.push(interpolateStrokePoint(a, b, t));
    }
  }

  const brushMultiplier =
    shape.brushType === "marker" ? 2.2 :
    shape.brushType === "highlighter" ? 4 :
    shape.brushType === "airbrush" ? 3 :
    shape.brushType === "calligraphy" ? 2.6 :
    shape.brushType === "pencil" ? 0.7 : 1;

  const fragments: Point[][] = [];
  let current: Point[] = [];
  let changed = false;

  for (let sampleIndex = 0; sampleIndex < samples.length; sampleIndex++) {
    const point = samples[sampleIndex];
    const before = samples[Math.max(0, sampleIndex - 1)];
    const after = samples[Math.min(samples.length - 1, sampleIndex + 1)];
    const angle = Math.atan2(after.y - before.y, after.x - before.x);
    const metrics = getStrokeMetrics(
      point,
      shape.strokeWidth * brushMultiplier,
      1,
      {
        pressureSizeSensitivity: shape.pressureSizeSensitivity ?? 0,
        tiltSensitivity: shape.tiltSensitivity ?? 0,
        speedSizeSensitivity: shape.speedSizeSensitivity ?? 0,
        calligraphy: shape.brushType === "calligraphy",
        taperStart: shape.strokeTaperStart ?? 0,
        taperEnd: shape.strokeTaperEnd ?? 0,
      },
      angle,
      samples.length > 1 ? sampleIndex / (samples.length - 1) : 0.5
    );
    const eraseRadius = Math.max(0, radius) + metrics.width / 2;
    const erased = distanceToTrail(point, trail) <= eraseRadius;

    if (erased) {
      changed = true;

      if (current.length >= 2) {
        fragments.push(current);
      }

      current = [];
    } else {
      const last = current[current.length - 1];

      if (
        !last ||
        Math.hypot(point.x - last.x, point.y - last.y) > 0.1
      ) {
        current.push(point);
      }
    }
  }

  if (current.length >= 2) {
    fragments.push(current);
  }

  if (!changed) {
    return { changed: false, fragments: [shape] };
  }

  return {
    changed: true,
    fragments: fragments.map((points, index) =>
      createFragment(shape, points, index)
    ),
  };
}
