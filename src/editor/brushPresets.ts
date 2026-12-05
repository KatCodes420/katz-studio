import type { BrushType } from "./types";

export interface BrushPresetSettings {
  brushType: BrushType;
  strokeWidth: number;
  strokeColor: string;
  strokeSmoothing: number;
  pressureSizeSensitivity: number;
  pressureOpacitySensitivity: number;
  tiltSensitivity: number;
  strokeTaperStart: number;
  strokeTaperEnd: number;
  speedSizeSensitivity: number;
}

export interface BrushPreset extends BrushPresetSettings {
  id: string;
  name: string;
}

export const BUILT_IN_BRUSH_PRESETS: readonly BrushPreset[] = [
  {
    id: "builtin-pencil",
    name: "Graphite Pencil",
    brushType: "pencil",
    strokeWidth: 3,
    strokeColor: "#30364F",
    strokeSmoothing: 45,
    pressureSizeSensitivity: 85,
    pressureOpacitySensitivity: 30,
    tiltSensitivity: 25,
    strokeTaperStart: 8,
    strokeTaperEnd: 12,
    speedSizeSensitivity: 25,
  },
  {
    id: "builtin-ink",
    name: "Fine Ink",
    brushType: "pen",
    strokeWidth: 2,
    strokeColor: "#111827",
    strokeSmoothing: 40,
    pressureSizeSensitivity: 70,
    pressureOpacitySensitivity: 10,
    tiltSensitivity: 0,
    strokeTaperStart: 10,
    strokeTaperEnd: 10,
    speedSizeSensitivity: 15,
  },
  {
    id: "builtin-marker",
    name: "Bold Marker",
    brushType: "marker",
    strokeWidth: 6,
    strokeColor: "#EF4444",
    strokeSmoothing: 20,
    pressureSizeSensitivity: 25,
    pressureOpacitySensitivity: 0,
    tiltSensitivity: 0,
    strokeTaperStart: 0,
    strokeTaperEnd: 0,
    speedSizeSensitivity: 0,
  },
  {
    id: "builtin-highlighter",
    name: "Highlighter",
    brushType: "highlighter",
    strokeWidth: 8,
    strokeColor: "#FDE68A",
    strokeSmoothing: 20,
    pressureSizeSensitivity: 0,
    pressureOpacitySensitivity: 0,
    tiltSensitivity: 0,
    strokeTaperStart: 0,
    strokeTaperEnd: 0,
    speedSizeSensitivity: 0,
  },
  {
    id: "builtin-airbrush",
    name: "Soft Airbrush",
    brushType: "airbrush",
    strokeWidth: 16,
    strokeColor: "#6366F1",
    strokeSmoothing: 30,
    pressureSizeSensitivity: 50,
    pressureOpacitySensitivity: 65,
    tiltSensitivity: 10,
    strokeTaperStart: 0,
    strokeTaperEnd: 0,
    speedSizeSensitivity: 0,
  },
  {
    id: "builtin-calligraphy",
    name: "Calligraphy",
    brushType: "calligraphy",
    strokeWidth: 5,
    strokeColor: "#111827",
    strokeSmoothing: 45,
    pressureSizeSensitivity: 90,
    pressureOpacitySensitivity: 20,
    tiltSensitivity: 70,
    strokeTaperStart: 18,
    strokeTaperEnd: 18,
    speedSizeSensitivity: 20,
  },
];

const brushTypes: readonly BrushType[] = [
  "pen",
  "pencil",
  "marker",
  "highlighter",
  "airbrush",
  "calligraphy",
];

function boundedNumber(
  value: unknown,
  fallback: number,
  minimum: number,
  maximum: number
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }

  return Math.max(minimum, Math.min(maximum, value));
}

export function parseCustomBrushPresets(raw: string | null): BrushPreset[] {
  if (!raw) return [];

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed.slice(0, MAX_IMPORTED_BRUSH_PRESETS).flatMap((entry): BrushPreset[] => {
      if (!entry || typeof entry !== "object") return [];

      const item = entry as Record<string, unknown>;
      if (
        typeof item.id !== "string" ||
        !item.id.startsWith("custom-") ||
        typeof item.name !== "string" ||
        !item.name.trim() ||
        typeof item.brushType !== "string" ||
        !brushTypes.includes(item.brushType as BrushType)
      ) {
        return [];
      }

      return [{
        id: item.id,
        name: item.name.trim().slice(0, 48),
        brushType: item.brushType as BrushType,
        strokeWidth: boundedNumber(item.strokeWidth, 2, 1, 40),
        strokeColor:
          typeof item.strokeColor === "string" &&
          /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(item.strokeColor)
            ? item.strokeColor
            : "#111827",
        strokeSmoothing: boundedNumber(item.strokeSmoothing, 0, 0, 100),
        pressureSizeSensitivity: boundedNumber(item.pressureSizeSensitivity, 0, 0, 100),
        pressureOpacitySensitivity: boundedNumber(item.pressureOpacitySensitivity, 0, 0, 100),
        tiltSensitivity: boundedNumber(item.tiltSensitivity, 0, 0, 100),
        strokeTaperStart: boundedNumber(item.strokeTaperStart, 0, 0, 49),
        strokeTaperEnd: boundedNumber(item.strokeTaperEnd, 0, 0, 49),
        speedSizeSensitivity: boundedNumber(item.speedSizeSensitivity, 0, 0, 100),
      }];
    });
  } catch {
    return [];
  }
}


export const BRUSH_PRESET_FILE_FORMAT = "katz-studio-brush-presets";
export const BRUSH_PRESET_FILE_VERSION = 1;
export const MAX_IMPORTED_BRUSH_PRESETS = 250;

export function serializeBrushPresetFile(
  presets: readonly BrushPreset[]
): string {
  return JSON.stringify(
    {
      format: BRUSH_PRESET_FILE_FORMAT,
      version: BRUSH_PRESET_FILE_VERSION,
      presets: presets.map(preset => Object.fromEntries(Object.entries(preset).filter(([key]) => key !== "id"))),
    },
    null,
    2
  );
}

export function parseBrushPresetFile(raw: string): BrushPreset[] {
  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("The selected file is not valid JSON.");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("This is not a KatZ Studio brush preset file.");
  }

  const file = parsed as Record<string, unknown>;

  if (
    file.format !== BRUSH_PRESET_FILE_FORMAT ||
    file.version !== BRUSH_PRESET_FILE_VERSION
  ) {
    throw new Error("Unsupported brush preset file format or version.");
  }

  if (!Array.isArray(file.presets)) {
    throw new Error("The file does not contain a valid preset collection.");
  }

  if (file.presets.length > MAX_IMPORTED_BRUSH_PRESETS) {
    throw new Error(
      `A file can contain at most ${MAX_IMPORTED_BRUSH_PRESETS} presets.`
    );
  }

  const entries = file.presets.map((entry, index) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      return entry;
    }

    return {
      ...(entry as Record<string, unknown>),
      id: `custom-import-${index}`,
    };
  });

  const presets = parseCustomBrushPresets(JSON.stringify(entries));

  if (presets.length === 0) {
    throw new Error("No valid brush presets were found in this file.");
  }

  return presets;
}

function hasSameBrushSettings(
  first: BrushPreset,
  second: BrushPreset
): boolean {
  return (
    first.brushType === second.brushType &&
    first.strokeWidth === second.strokeWidth &&
    first.strokeColor.toLowerCase() === second.strokeColor.toLowerCase() &&
    first.strokeSmoothing === second.strokeSmoothing &&
    first.pressureSizeSensitivity === second.pressureSizeSensitivity &&
    first.pressureOpacitySensitivity === second.pressureOpacitySensitivity &&
    first.tiltSensitivity === second.tiltSensitivity &&
    first.strokeTaperStart === second.strokeTaperStart &&
    first.strokeTaperEnd === second.strokeTaperEnd &&
    first.speedSizeSensitivity === second.speedSizeSensitivity
  );
}

export interface BrushPresetMergeResult {
  presets: BrushPreset[];
  added: number;
  skipped: number;
}

export function mergeImportedBrushPresets(
  existing: readonly BrushPreset[],
  incoming: readonly BrushPreset[],
  createId: () => string
): BrushPresetMergeResult {
  const presets = [...existing];
  const names = new Set(presets.map((preset) => preset.name.toLowerCase()));
  let added = 0;
  let skipped = 0;

  for (const imported of incoming) {
    const existingSameName = presets.find(
      (preset) => preset.name.toLowerCase() === imported.name.toLowerCase()
    );

    if (
      existingSameName &&
      hasSameBrushSettings(existingSameName, imported)
    ) {
      skipped += 1;
      continue;
    }

    let name = imported.name;
    let suffix = 2;

    while (names.has(name.toLowerCase())) {
      name = `${imported.name} (${suffix})`;
      suffix += 1;
    }

    presets.push({
      ...imported,
      id: createId(),
      name,
    });

    names.add(name.toLowerCase());
    added += 1;
  }

  return { presets, added, skipped };
}
