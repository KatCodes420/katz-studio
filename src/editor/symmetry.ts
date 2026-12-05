import type { CanvasShape, Point } from "./types";

export type SymmetryOptions = {
  mirrorX?: boolean;
  mirrorY?: boolean;
  axisX?: number;
  axisY?: number;
};

function normalizeAngle(angle: number): number {
  return ((angle % 360) + 360) % 360;
}

function sameGeometry(a: CanvasShape, b: CanvasShape): boolean {
  if (!a.points || !b.points || a.points.length !== b.points.length) {
    return false;
  }

  return a.points.every((point, index) => {
    const other = b.points![index];
    const ax = a.x + point.x * a.width;
    const ay = a.y + point.y * a.height;
    const bx = b.x + other.x * b.width;
    const by = b.y + other.y * b.height;

    return Math.abs(ax - bx) < 0.000001 &&
      Math.abs(ay - by) < 0.000001;
  });
}

function reflectShape(
  shape: CanvasShape,
  mirrorX: boolean,
  mirrorY: boolean,
  axisX: number,
  axisY: number,
  suffix: string
): CanvasShape {
  const absolutePoints: Point[] = (shape.points ?? []).map(point => {
    let twist = point.twist;

    if (twist !== undefined) {
      if (mirrorX && mirrorY) twist += 180;
      else if (mirrorX) twist = 180 - twist;
      else if (mirrorY) twist = -twist;
      twist = normalizeAngle(twist);
    }

    return {
      ...point,
      x: mirrorX
        ? 2 * axisX - (shape.x + point.x * shape.width)
        : shape.x + point.x * shape.width,
      y: mirrorY
        ? 2 * axisY - (shape.y + point.y * shape.height)
        : shape.y + point.y * shape.height,
      tiltX: mirrorX && point.tiltX !== undefined
        ? -point.tiltX
        : point.tiltX,
      tiltY: mirrorY && point.tiltY !== undefined
        ? -point.tiltY
        : point.tiltY,
      twist,
    };
  });

  const xs = absolutePoints.map(point => point.x);
  const ys = absolutePoints.map(point => point.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const width = Math.max(1, Math.max(...xs) - minX);
  const height = Math.max(1, Math.max(...ys) - minY);

  return {
    ...shape,
    id: crypto.randomUUID(),
    name: `${shape.name ?? "Brush stroke"} (${suffix})`,
    x: minX,
    y: minY,
    width,
    height,
    rotation: 0,
    points: absolutePoints.map(point => ({
      ...point,
      x: (point.x - minX) / width,
      y: (point.y - minY) / height,
    })),
  };
}

/**
 * Creates independent reflected copies of a freehand shape.
 * The original shape is always returned first.
 */
export function createSymmetricFreehandShapes(
  shape: CanvasShape,
  options: SymmetryOptions
): CanvasShape[] {
  if (shape.type !== "freehand" || !shape.points?.length) {
    return [shape];
  }

  const mirrorX = options.mirrorX ?? false;
  const mirrorY = options.mirrorY ?? false;

  if (!mirrorX && !mirrorY) return [shape];

  const axisX = Number.isFinite(options.axisX)
    ? options.axisX!
    : 600;
  const axisY = Number.isFinite(options.axisY)
    ? options.axisY!
    : 400;

  const result = [shape];
  const variants: Array<{
    x: boolean;
    y: boolean;
    name: string;
  }> = [];

  if (mirrorX) {
    variants.push({ x: true, y: false, name: "left-right mirror" });
  }
  if (mirrorY) {
    variants.push({ x: false, y: true, name: "top-bottom mirror" });
  }
  if (mirrorX && mirrorY) {
    variants.push({ x: true, y: true, name: "opposite quadrant" });
  }

  for (const variant of variants) {
    const reflected = reflectShape(
      shape,
      variant.x,
      variant.y,
      axisX,
      axisY,
      variant.name
    );

    if (!result.some(existing => sameGeometry(existing, reflected))) {
      result.push(reflected);
    }
  }

  return result;
}
