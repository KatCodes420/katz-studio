import type { CanvasShape, Point } from "./types";
import {
  getLinearGradientCoordinates,
  normalizeFillGradient,
} from "./gradient";

export type GradientHandle =
  | "linear-start"
  | "linear-end"
  | "radial-center"
  | "radial-radius";

export type GradientHandlePoints =
  | {
      type: "linear";
      start: Point;
      end: Point;
    }
  | {
      type: "radial";
      center: Point;
      radius: Point;
    };

function dimensions(shape: CanvasShape) {
  return {
    width: Math.max(1, Math.abs(shape.width)),
    height: Math.max(1, Math.abs(shape.height)),
  };
}

function centerOf(shape: CanvasShape): Point {
  const { width, height } = dimensions(shape);

  return {
    x: shape.x + width / 2,
    y: shape.y + height / 2,
  };
}

function rotatePoint(
  point: Point,
  center: Point,
  degrees: number
): Point {
  const radians = (degrees * Math.PI) / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  const dx = point.x - center.x;
  const dy = point.y - center.y;

  return {
    x: center.x + dx * cosine - dy * sine,
    y: center.y + dx * sine + dy * cosine,
  };
}

function toLocalPoint(shape: CanvasShape, documentPoint: Point): Point {
  return rotatePoint(
    documentPoint,
    centerOf(shape),
    -(shape.rotation ?? 0)
  );
}

function toDocumentPoint(shape: CanvasShape, localPoint: Point): Point {
  return rotatePoint(
    localPoint,
    centerOf(shape),
    shape.rotation ?? 0
  );
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}

function round(value: number): number {
  return Number(value.toFixed(2));
}

function normalizeAngle(value: number): number {
  return round(((value % 360) + 360) % 360);
}

export function getGradientHandlePoints(
  shape: CanvasShape
): GradientHandlePoints | null {
  if (shape.type === "freehand") return null;

  const gradient = normalizeFillGradient(shape.fillGradient);
  if (!gradient) return null;

  const { width, height } = dimensions(shape);

  if (gradient.type === "linear") {
    const coordinates = getLinearGradientCoordinates(gradient.angle);

    const localStart = {
      x: shape.x + coordinates.x1 * width,
      y: shape.y + coordinates.y1 * height,
    };
    const localEnd = {
      x: shape.x + coordinates.x2 * width,
      y: shape.y + coordinates.y2 * height,
    };

    return {
      type: "linear",
      start: toDocumentPoint(shape, localStart),
      end: toDocumentPoint(shape, localEnd),
    };
  }

  const localCenter = {
    x: shape.x + (gradient.centerX / 100) * width,
    y: shape.y + (gradient.centerY / 100) * height,
  };
  const localRadius = {
    x: localCenter.x + (gradient.radius / 100) * width,
    y: localCenter.y,
  };

  return {
    type: "radial",
    center: toDocumentPoint(shape, localCenter),
    radius: toDocumentPoint(shape, localRadius),
  };
}

export function updateShapeGradientFromHandle(
  shape: CanvasShape,
  handle: GradientHandle,
  documentPoint: Point
): CanvasShape {
  if (shape.type === "freehand") return shape;

  const gradient = normalizeFillGradient(shape.fillGradient);
  if (!gradient) return shape;

  const { width, height } = dimensions(shape);
  const localPoint = toLocalPoint(shape, documentPoint);

  if (
    gradient.type === "linear" &&
    (handle === "linear-start" || handle === "linear-end")
  ) {
    const center = centerOf(shape);
    const direction = handle === "linear-end" ? 1 : -1;
    const dx = ((localPoint.x - center.x) / width) * direction;
    const dy = ((localPoint.y - center.y) / height) * direction;

    if (Math.hypot(dx, dy) < 1e-9) return shape;

    const angle = normalizeAngle(
      (Math.atan2(dy, dx) * 180) / Math.PI
    );

    return {
      ...shape,
      fillGradient: {
        ...gradient,
        angle,
      },
    };
  }

  if (
    gradient.type === "radial" &&
    handle === "radial-center"
  ) {
    return {
      ...shape,
      fillGradient: {
        ...gradient,
        centerX: round(
          clamp(((localPoint.x - shape.x) / width) * 100, 0, 100)
        ),
        centerY: round(
          clamp(((localPoint.y - shape.y) / height) * 100, 0, 100)
        ),
      },
    };
  }

  if (
    gradient.type === "radial" &&
    handle === "radial-radius"
  ) {
    const gradientCenter = {
      x: shape.x + (gradient.centerX / 100) * width,
      y: shape.y + (gradient.centerY / 100) * height,
    };
    const dx = (localPoint.x - gradientCenter.x) / width;
    const dy = (localPoint.y - gradientCenter.y) / height;
    const radius = clamp(Math.hypot(dx, dy) * 100, 1, 100);

    return {
      ...shape,
      fillGradient: {
        ...gradient,
        radius: round(radius),
      },
    };
  }

  return shape;
}
