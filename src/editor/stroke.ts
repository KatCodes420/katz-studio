import type { Point } from "./types";

export type StrokeDynamicsOptions = {
  pressureSizeSensitivity?: number;
  pressureOpacitySensitivity?: number;
  tiltSensitivity?: number;
  speedSizeSensitivity?: number;
  calligraphy?: boolean;
  taperStart?: number;
  taperEnd?: number;
};

export type StrokeMetrics = {
  width: number;
  opacity: number;
};

export type StrokeSegment = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  opacity: number;
};

export type PointerStrokeInput = {
  pointerType?: string;
  pressure?: number;
  tiltX?: number;
  tiltY?: number;
  twist?: number;
};

export type StylusSample = {
  device: "mouse" | "pen" | "touch";
  point: Point;
};

export function getCoalescedPointerEvents(
  event: globalThis.PointerEvent
): globalThis.PointerEvent[] {
  let coalesced: globalThis.PointerEvent[];

  try {
    coalesced = event.getCoalescedEvents?.() ?? [];
  } catch {
    coalesced = [];
  }

  if (coalesced.length === 0) return [event];

  const last = coalesced[coalesced.length - 1];
  const includesCurrent =
    last.timeStamp === event.timeStamp &&
    last.clientX === event.clientX &&
    last.clientY === event.clientY &&
    last.pressure === event.pressure &&
    last.tiltX === event.tiltX &&
    last.tiltY === event.tiltY &&
    last.twist === event.twist;

  return includesCurrent ? coalesced : [...coalesced, event];
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
}

function sensitivity(value: number | undefined): number {
  return clamp(value ?? 0, 0, 100) / 100;
}

export function createStylusPoint(
  point: Point,
  input: PointerStrokeInput
): StylusSample {
  const device = input.pointerType === "pen"
    ? "pen"
    : input.pointerType === "touch"
      ? "touch"
      : "mouse";

  const rawPressure = Number(input.pressure);
  const pressure = device === "pen"
    ? clamp(Number.isFinite(rawPressure) && rawPressure > 0 ? rawPressure : 0.5, 0.02, 1)
    : 1;

  const tiltX = device === "pen" ? clamp(input.tiltX ?? 0, -90, 90) : 0;
  const tiltY = device === "pen" ? clamp(input.tiltY ?? 0, -90, 90) : 0;
  const twist = device === "pen" ? clamp(input.twist ?? 0, 0, 359) : 0;

  return {
    device,
    point: { ...point, pressure, tiltX, tiltY, twist },
  };
}

function getTaperScale(
  progress: number,
  options: StrokeDynamicsOptions
): number {
  const position = clamp(progress, 0, 1);
  const start = clamp(options.taperStart ?? 0, 0, 49) / 100;
  const end = clamp(options.taperEnd ?? 0, 0, 49) / 100;

  const startScale = start > 0
    ? Math.min(1, position / start)
    : 1;
  const endScale = end > 0
    ? Math.min(1, (1 - position) / end)
    : 1;

  return Math.max(0.04, Math.min(startScale, endScale));
}

export function getStrokeMetrics(
  point: Point,
  baseWidth: number,
  baseOpacity: number,
  options: StrokeDynamicsOptions = {},
  segmentAngle = 0,
  pathProgress = 0.5
): StrokeMetrics {
  const pressure = clamp(point.pressure ?? 1, 0, 1);
  const sizeSensitivity = sensitivity(options.pressureSizeSensitivity);
  const opacitySensitivity = sensitivity(options.pressureOpacitySensitivity);
  const tiltSensitivity = sensitivity(options.tiltSensitivity);
  const speedSensitivity = sensitivity(options.speedSizeSensitivity);
  const speedAmount = clamp(point.speed ?? 0, 0, 1);
  const speedScale = 1 - speedSensitivity * 0.65 * speedAmount;

  const pressureScale =
    1 - sizeSensitivity * 0.88 * (1 - Math.pow(pressure, 1.2));

  const tiltAmount = Math.min(
    1,
    Math.hypot(point.tiltX ?? 0, point.tiltY ?? 0) / 90
  );
  const tiltScale = 1 + tiltSensitivity * tiltAmount * 0.45;

  let width = Math.max(0.25, baseWidth * pressureScale * tiltScale * speedScale);

  if (options.calligraphy) {
    const twist = ((point.twist ?? 45) * Math.PI) / 180;
    const strokeNormal = segmentAngle + Math.PI / 2;
    const projection = Math.abs(Math.cos(twist - strokeNormal));
    width *= 0.18 + 0.82 * projection;
  }

  const opacityScale =
    1 - opacitySensitivity * 0.85 * (1 - pressure);

  return {
    width: Math.max(0.04, width * getTaperScale(pathProgress, options)),
    opacity: clamp(baseOpacity * opacityScale, 0, 1),
  };
}

export function buildStrokeSegments(
  points: Point[],
  baseWidth: number,
  baseOpacity: number,
  options: StrokeDynamicsOptions = {}
): StrokeSegment[] {
  const segments: StrokeSegment[] = [];
  if (points.length < 2) return segments;

  const cumulativeDistances = [0];
  for (let i = 1; i < points.length; i++) {
    const previous = points[i - 1];
    const current = points[i];
    cumulativeDistances.push(
      cumulativeDistances[i - 1] +
      Math.hypot(current.x - previous.x, current.y - previous.y)
    );
  }

  const totalDistance = cumulativeDistances[points.length - 1];
  const fallbackDistance = Math.max(1, points.length - 1);

  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const angle = Math.atan2(b.y - a.y, b.x - a.x);

    const startProgress = totalDistance > 0
      ? cumulativeDistances[i - 1] / totalDistance
      : (i - 1) / fallbackDistance;
    const endProgress = totalDistance > 0
      ? cumulativeDistances[i] / totalDistance
      : i / fallbackDistance;

    const start = getStrokeMetrics(
      a, baseWidth, baseOpacity, options, angle, startProgress
    );
    const end = getStrokeMetrics(
      b, baseWidth, baseOpacity, options, angle, endProgress
    );

    segments.push({
      x1: a.x,
      y1: a.y,
      x2: b.x,
      y2: b.y,
      width: (start.width + end.width) / 2,
      opacity: (start.opacity + end.opacity) / 2,
    });
  }

  return segments;
}

export function interpolateStrokePoint(
  a: Point,
  b: Point,
  progress: number
): Point {
  const t = clamp(progress, 0, 1);

  const optional = (start?: number, end?: number): number | undefined => {
    if (start === undefined && end === undefined) return undefined;
    return (start ?? end ?? 0) + ((end ?? start ?? 0) - (start ?? end ?? 0)) * t;
  };

  const result: Point = {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  };

  const pressure = optional(a.pressure, b.pressure);
  const tiltX = optional(a.tiltX, b.tiltX);
  const tiltY = optional(a.tiltY, b.tiltY);
  const twist = optional(a.twist, b.twist);
  const speed = optional(a.speed, b.speed);

  if (pressure !== undefined) result.pressure = pressure;
  if (tiltX !== undefined) result.tiltX = tiltX;
  if (tiltY !== undefined) result.tiltY = tiltY;
  if (twist !== undefined) result.twist = twist;
  if (speed !== undefined) result.speed = speed;

  return result;
}
