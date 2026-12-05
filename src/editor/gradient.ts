import type {
  FillGradient,
  GradientType,
} from "./types";

export const MAX_GRADIENT_STOPS = 8;

export interface LinearGradientCoordinates {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}

function validHexColor(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)
  );
}

export function createDefaultFillGradient(
  type: GradientType,
  baseColor: string
): FillGradient {
  const firstColor = validHexColor(baseColor) ? baseColor : "#30364F";

  return {
    type,
    angle: 0,
    centerX: 50,
    centerY: 50,
    radius: 70,
    stops: [
      { id: "gradient-start", color: firstColor, offset: 0 },
      { id: "gradient-end", color: "#FFFFFF", offset: 100 },
    ],
  };
}

export function normalizeFillGradient(
  value: unknown
): FillGradient | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }

  const item = value as Record<string, unknown>;

  if (item.type !== "linear" && item.type !== "radial") {
    return undefined;
  }

  if (!Array.isArray(item.stops)) {
    return undefined;
  }

  const stops = item.stops
    .filter((stop): stop is Record<string, unknown> =>
      Boolean(stop) &&
      typeof stop === "object" &&
      !Array.isArray(stop)
    )
    .filter((stop) => validHexColor(stop.color))
    .slice(0, MAX_GRADIENT_STOPS)
    .map((stop, index) => ({
      id:
        typeof stop.id === "string" && stop.id.trim()
          ? stop.id.slice(0, 100)
          : `gradient-stop-${index}`,
      color: stop.color as string,
      offset:
        typeof stop.offset === "number" && Number.isFinite(stop.offset)
          ? clamp(stop.offset, 0, 100)
          : index === 0 ? 0 : 100,
    }))
    .sort((a, b) => a.offset - b.offset);

  if (stops.length < 2) {
    return undefined;
  }

  const angle =
    typeof item.angle === "number" && Number.isFinite(item.angle)
      ? ((Math.round(item.angle) % 360) + 360) % 360
      : 0;

  const centerX =
    typeof item.centerX === "number" && Number.isFinite(item.centerX)
      ? clamp(item.centerX, 0, 100)
      : 50;

  const centerY =
    typeof item.centerY === "number" && Number.isFinite(item.centerY)
      ? clamp(item.centerY, 0, 100)
      : 50;

  const radius =
    typeof item.radius === "number" && Number.isFinite(item.radius)
      ? clamp(item.radius, 1, 100)
      : 70;

  return {
    type: item.type as GradientType,
    angle,
    centerX,
    centerY,
    radius,
    stops,
  };
}

export function getLinearGradientCoordinates(
  angle: number
): LinearGradientCoordinates {
  const safeAngle = Number.isFinite(angle) ? angle : 0;
  const radians = safeAngle * Math.PI / 180;
  const dx = Math.cos(radians);
  const dy = Math.sin(radians);

  const round = (value: number) => Number(value.toFixed(6));

  return {
    x1: round(0.5 - dx / 2),
    y1: round(0.5 - dy / 2),
    x2: round(0.5 + dx / 2),
    y2: round(0.5 + dy / 2),
  };
}

export function getShapeGradientId(shapeId: string): string {
  const safeId = shapeId.replace(/[^a-zA-Z0-9_-]/g, "-");
  return `katz-gradient-${safeId || "shape"}`;
}

export function createSvgGradientDefinition(
  shapeId: string,
  input: FillGradient
): string {
  const gradient = normalizeFillGradient(input);
  if (!gradient) return "";

  const id = getShapeGradientId(shapeId);
  const stops = gradient.stops.map((stop) =>
    `<stop offset="${stop.offset}%" stop-color="${stop.color}" />`
  ).join("");

  if (gradient.type === "linear") {
    const coordinates = getLinearGradientCoordinates(gradient.angle);

    return (
      `<linearGradient id="${id}" gradientUnits="objectBoundingBox" ` +
      `x1="${coordinates.x1 * 100}%" y1="${coordinates.y1 * 100}%" ` +
      `x2="${coordinates.x2 * 100}%" y2="${coordinates.y2 * 100}%">` +
      `${stops}</linearGradient>`
    );
  }

  return (
    `<radialGradient id="${id}" gradientUnits="objectBoundingBox" ` +
    `cx="${gradient.centerX}%" cy="${gradient.centerY}%" ` +
    `r="${gradient.radius}%">${stops}</radialGradient>`
  );
}
