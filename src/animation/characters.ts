export const CHARACTER_SHEET_LIBRARY_VERSION = 1;
export const MAX_CHARACTER_SHEETS = 100;
export const MAX_CHARACTER_REFERENCES = 256;
export const MAX_CHARACTER_REFERENCE_DATA_LENGTH = 16_000_000;
export const MAX_CHARACTER_TEXT_LENGTH = 4000;

export const CHARACTER_VIEW_ANGLES = [
  { value: "front", label: "Front" },
  { value: "three-quarter", label: "Three-quarter" },
  { value: "side", label: "Side" },
  { value: "rear", label: "Rear" }
] as const;

export type CharacterViewAngle =
  typeof CHARACTER_VIEW_ANGLES[number]["value"];

export const CHARACTER_ASSET_KINDS = [
  { value: "eye", label: "Eye" },
  { value: "mouth", label: "Mouth" },
  { value: "hand", label: "Hand" },
  { value: "body-part", label: "Body part" },
  { value: "pose", label: "Pose" },
  { value: "viseme", label: "Viseme" }
] as const;

export type CharacterAssetKind =
  typeof CHARACTER_ASSET_KINDS[number]["value"];

export interface CharacterSourceReference {
  drawingId: string | null;
  imageData: string | null;
  notes: string;
}

export interface CharacterSheetView extends CharacterSourceReference {
  id: string;
  angle: CharacterViewAngle;
}

export interface CharacterExpressionReference extends CharacterSourceReference {
  id: string;
  name: string;
}

export interface CharacterReusableAsset extends CharacterSourceReference {
  id: string;
  name: string;
  kind: CharacterAssetKind;
}

export interface CharacterProportionGuide {
  headUnits: number;
  notes: string;
}

export interface CharacterSheet {
  id: string;
  name: string;
  description: string;
  paletteId: string | null;
  lineStyle: string;
  proportionGuide: CharacterProportionGuide;
  views: CharacterSheetView[];
  expressions: CharacterExpressionReference[];
  assets: CharacterReusableAsset[];
}

export interface CharacterSheetLibrary {
  version: 1;
  sheets: CharacterSheet[];
}

export type CharacterSheetPatch = Partial<
  Pick<
    CharacterSheet,
    "name" | "description" | "paletteId" | "lineStyle" | "proportionGuide"
  >
>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function boundedText(
  value: unknown,
  fallback: string,
  maximum = MAX_CHARACTER_TEXT_LENGTH
): string {
  if (typeof value !== "string") return fallback;
  return value.trim().slice(0, maximum);
}

function isViewAngle(value: unknown): value is CharacterViewAngle {
  return CHARACTER_VIEW_ANGLES.some(item => item.value === value);
}

function isAssetKind(value: unknown): value is CharacterAssetKind {
  return CHARACTER_ASSET_KINDS.some(item => item.value === value);
}

function cleanImageData(value: unknown): string | null {
  if (
    typeof value !== "string" ||
    value.length > MAX_CHARACTER_REFERENCE_DATA_LENGTH ||
    !/^data:image\/(?:png|jpeg|webp);base64,[a-zA-Z0-9+/]+={0,2}$/.test(value)
  ) {
    return null;
  }

  return value;
}

function uniqueId(
  value: unknown,
  fallback: string,
  usedIds: Set<string>
): string {
  const base = typeof value === "string" && value.trim()
    ? value.trim().slice(0, 128)
    : fallback.slice(0, 128);

  let candidate = base || "character-reference";
  let suffix = 2;

  while (usedIds.has(candidate)) {
    const ending = `-${suffix++}`;
    candidate = `${base.slice(0, 128 - ending.length)}${ending}`;
  }

  usedIds.add(candidate);
  return candidate;
}

function normalizeSource(
  value: unknown,
  drawingIds: Set<string>
): CharacterSourceReference {
  const raw = isRecord(value) ? value : {};
  const rawDrawingId = typeof raw.drawingId === "string"
    ? raw.drawingId
    : null;

  return {
    drawingId: rawDrawingId && drawingIds.has(rawDrawingId)
      ? rawDrawingId
      : null,
    imageData: cleanImageData(raw.imageData),
    notes: boundedText(raw.notes, "", MAX_CHARACTER_TEXT_LENGTH)
  };
}

export function createCharacterSheetLibrary(): CharacterSheetLibrary {
  return {
    version: CHARACTER_SHEET_LIBRARY_VERSION,
    sheets: []
  };
}

export function createCharacterSheet(
  id: string,
  name: string,
  paletteId: string | null = null
): CharacterSheet {
  return {
    id,
    name: boundedText(name, "Character", 128) || "Character",
    description: "",
    paletteId,
    lineStyle: "",
    proportionGuide: {
      headUnits: 7.5,
      notes: ""
    },
    views: CHARACTER_VIEW_ANGLES.map(item => ({
      id: `${id}-view-${item.value}`,
      angle: item.value,
      drawingId: null,
      imageData: null,
      notes: ""
    })),
    expressions: [],
    assets: []
  };
}

export function setCharacterSheet(
  library: CharacterSheetLibrary,
  sheet: CharacterSheet
): CharacterSheetLibrary {
  const existingIndex = library.sheets.findIndex(item => item.id === sheet.id);

  if (existingIndex >= 0) {
    return {
      ...library,
      sheets: library.sheets.map((item, index) =>
        index === existingIndex ? sheet : item
      )
    };
  }

  if (library.sheets.length >= MAX_CHARACTER_SHEETS || !sheet.id.trim()) {
    return library;
  }

  return {
    ...library,
    sheets: [...library.sheets, sheet]
  };
}

export function updateCharacterSheet(
  library: CharacterSheetLibrary,
  sheetId: string,
  patch: CharacterSheetPatch
): CharacterSheetLibrary {
  if (!library.sheets.some(item => item.id === sheetId)) return library;

  return {
    ...library,
    sheets: library.sheets.map(sheet => sheet.id !== sheetId
      ? sheet
      : {
          ...sheet,
          ...patch
        })
  };
}

export function removeCharacterSheet(
  library: CharacterSheetLibrary,
  sheetId: string
): CharacterSheetLibrary {
  if (!library.sheets.some(item => item.id === sheetId)) return library;

  return {
    ...library,
    sheets: library.sheets.filter(item => item.id !== sheetId)
  };
}

export function setCharacterSheetView(
  library: CharacterSheetLibrary,
  sheetId: string,
  view: CharacterSheetView
): CharacterSheetLibrary {
  if (
    !isViewAngle(view.angle) ||
    !library.sheets.some(item => item.id === sheetId)
  ) {
    return library;
  }

  return {
    ...library,
    sheets: library.sheets.map(sheet => sheet.id !== sheetId
      ? sheet
      : {
          ...sheet,
          views: sheet.views.some(item => item.angle === view.angle)
            ? sheet.views.map(item =>
                item.angle === view.angle ? view : item
              )
            : [...sheet.views, view]
        })
  };
}

export function addCharacterSheetExpression(
  library: CharacterSheetLibrary,
  sheetId: string,
  expression: CharacterExpressionReference
): CharacterSheetLibrary {
  const sheet = library.sheets.find(item => item.id === sheetId);
  if (
    !sheet ||
    sheet.expressions.length >= MAX_CHARACTER_REFERENCES ||
    !expression.id.trim() ||
    library.sheets.some(item =>
      item.expressions.some(existing => existing.id === expression.id) ||
      item.assets.some(existing => existing.id === expression.id) ||
      item.views.some(existing => existing.id === expression.id)
    )
  ) {
    return library;
  }

  return {
    ...library,
    sheets: library.sheets.map(item => item.id !== sheetId
      ? item
      : {
          ...item,
          expressions: [...item.expressions, expression]
        })
  };
}

export function addCharacterSheetAsset(
  library: CharacterSheetLibrary,
  sheetId: string,
  asset: CharacterReusableAsset
): CharacterSheetLibrary {
  const sheet = library.sheets.find(item => item.id === sheetId);
  if (
    !sheet ||
    sheet.assets.length >= MAX_CHARACTER_REFERENCES ||
    !asset.id.trim() ||
    !isAssetKind(asset.kind) ||
    library.sheets.some(item =>
      item.expressions.some(existing => existing.id === asset.id) ||
      item.assets.some(existing => existing.id === asset.id) ||
      item.views.some(existing => existing.id === asset.id)
    )
  ) {
    return library;
  }

  return {
    ...library,
    sheets: library.sheets.map(item => item.id !== sheetId
      ? item
      : {
          ...item,
          assets: [...item.assets, asset]
        })
  };
}

export function updateCharacterSheetExpression(
  library: CharacterSheetLibrary,
  sheetId: string,
  expressionId: string,
  patch: Partial<Pick<
    CharacterExpressionReference,
    "name" | "drawingId" | "imageData" | "notes"
  >>
): CharacterSheetLibrary {
  if (!library.sheets.some(item =>
    item.id === sheetId &&
    item.expressions.some(expression => expression.id === expressionId)
  )) return library;

  return {
    ...library,
    sheets: library.sheets.map(sheet => sheet.id !== sheetId
      ? sheet
      : {
          ...sheet,
          expressions: sheet.expressions.map(expression =>
            expression.id !== expressionId
              ? expression
              : { ...expression, ...patch }
          )
        })
  };
}

export function removeCharacterSheetExpression(
  library: CharacterSheetLibrary,
  sheetId: string,
  expressionId: string
): CharacterSheetLibrary {
  const sheet = library.sheets.find(item => item.id === sheetId);
  if (!sheet?.expressions.some(item => item.id === expressionId)) {
    return library;
  }

  return {
    ...library,
    sheets: library.sheets.map(item => item.id !== sheetId
      ? item
      : {
          ...item,
          expressions: item.expressions.filter(
            expression => expression.id !== expressionId
          )
        })
  };
}

export function updateCharacterSheetAsset(
  library: CharacterSheetLibrary,
  sheetId: string,
  assetId: string,
  patch: Partial<Pick<
    CharacterReusableAsset,
    "name" | "kind" | "drawingId" | "imageData" | "notes"
  >>
): CharacterSheetLibrary {
  if (
    patch.kind !== undefined &&
    !isAssetKind(patch.kind)
  ) return library;

  if (!library.sheets.some(item =>
    item.id === sheetId &&
    item.assets.some(asset => asset.id === assetId)
  )) return library;

  return {
    ...library,
    sheets: library.sheets.map(sheet => sheet.id !== sheetId
      ? sheet
      : {
          ...sheet,
          assets: sheet.assets.map(asset =>
            asset.id !== assetId
              ? asset
              : { ...asset, ...patch }
          )
        })
  };
}

export function removeCharacterSheetAsset(
  library: CharacterSheetLibrary,
  sheetId: string,
  assetId: string
): CharacterSheetLibrary {
  const sheet = library.sheets.find(item => item.id === sheetId);
  if (!sheet?.assets.some(item => item.id === assetId)) {
    return library;
  }

  return {
    ...library,
    sheets: library.sheets.map(item => item.id !== sheetId
      ? item
      : {
          ...item,
          assets: item.assets.filter(asset => asset.id !== assetId)
        })
  };
}

export function normalizeCharacterSheetLibrary(
  value: unknown,
  availableDrawingIds: string[] = [],
  availablePaletteIds: string[] = []
): CharacterSheetLibrary {
  if (
    !isRecord(value) ||
    value.version !== CHARACTER_SHEET_LIBRARY_VERSION ||
    !Array.isArray(value.sheets)
  ) {
    return createCharacterSheetLibrary();
  }

  const drawingIds = new Set(availableDrawingIds);
  const paletteIds = new Set(availablePaletteIds);
  const usedIds = new Set<string>();
  const sheets: CharacterSheet[] = [];

  for (const rawSheet of value.sheets.slice(0, MAX_CHARACTER_SHEETS)) {
    if (!isRecord(rawSheet)) continue;

    const id = uniqueId(
      rawSheet.id,
      `character-${sheets.length + 1}`,
      usedIds
    );
    const name = boundedText(rawSheet.name, `Character ${sheets.length + 1}`, 128)
      || `Character ${sheets.length + 1}`;
    const paletteId = typeof rawSheet.paletteId === "string" &&
      paletteIds.has(rawSheet.paletteId)
        ? rawSheet.paletteId
        : null;

    const proportion = isRecord(rawSheet.proportionGuide)
      ? rawSheet.proportionGuide
      : {};
    const rawHeadUnits = typeof proportion.headUnits === "number" &&
      Number.isFinite(proportion.headUnits)
        ? proportion.headUnits
        : 7.5;

    const rawViews = Array.isArray(rawSheet.views) ? rawSheet.views : [];
    const views: CharacterSheetView[] = [];

    for (const angle of CHARACTER_VIEW_ANGLES) {
      const match = rawViews.find(item =>
        isRecord(item) && item.angle === angle.value
      );
      const source = normalizeSource(match, drawingIds);

      views.push({
        id: uniqueId(
          isRecord(match) ? match.id : null,
          `${id}-view-${angle.value}`,
          usedIds
        ),
        angle: angle.value,
        ...source
      });
    }

    const expressions: CharacterExpressionReference[] = [];
    const rawExpressions = Array.isArray(rawSheet.expressions)
      ? rawSheet.expressions
      : [];

    for (const rawExpression of rawExpressions.slice(0, MAX_CHARACTER_REFERENCES)) {
      if (!isRecord(rawExpression)) continue;

      expressions.push({
        id: uniqueId(
          rawExpression.id,
          `${id}-expression-${expressions.length + 1}`,
          usedIds
        ),
        name: boundedText(
          rawExpression.name,
          `Expression ${expressions.length + 1}`,
          128
        ) || `Expression ${expressions.length + 1}`,
        ...normalizeSource(rawExpression, drawingIds)
      });
    }

    const assets: CharacterReusableAsset[] = [];
    const rawAssets = Array.isArray(rawSheet.assets) ? rawSheet.assets : [];

    for (const rawAsset of rawAssets.slice(0, MAX_CHARACTER_REFERENCES)) {
      if (!isRecord(rawAsset) || !isAssetKind(rawAsset.kind)) continue;

      assets.push({
        id: uniqueId(
          rawAsset.id,
          `${id}-asset-${assets.length + 1}`,
          usedIds
        ),
        name: boundedText(
          rawAsset.name,
          `Asset ${assets.length + 1}`,
          128
        ) || `Asset ${assets.length + 1}`,
        kind: rawAsset.kind,
        ...normalizeSource(rawAsset, drawingIds)
      });
    }

    sheets.push({
      id,
      name,
      description: boundedText(rawSheet.description, ""),
      paletteId,
      lineStyle: boundedText(rawSheet.lineStyle, "", 1000),
      proportionGuide: {
        headUnits: Math.round(
          Math.max(2, Math.min(20, rawHeadUnits)) * 10
        ) / 10,
        notes: boundedText(proportion.notes, "", 2000)
      },
      views,
      expressions,
      assets
    });
  }

  return {
    version: CHARACTER_SHEET_LIBRARY_VERSION,
    sheets
  };
}
