import type { CanvasShape, Point } from "./types";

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
    shape.points.length < 2 ||
    trail.length === 0
  ) {
    return { changed: false, fragments: [shape] };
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

      samples.push({
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
      });
    }
  }

  const eraseRadius = Math.max(0, radius) + shape.strokeWidth / 2;

  const fragments: Point[][] = [];
  let current: Point[] = [];
  let changed = false;

  for (const point of samples) {
    const erased =
      distanceToTrail(point, trail) <= eraseRadius;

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
