export interface CharacterPaletteSwatch {
  id: string;
  name: string;
  color: string;
}

export interface CharacterPalette {
  id: string;
  name: string;
  swatches: CharacterPaletteSwatch[];
}

const DEFAULT_SWATCHES = [
  { key: "ink", name: "Ink", color: "#242424" },
  { key: "skin", name: "Skin", color: "#E9B896" },
  { key: "hair", name: "Hair", color: "#513126" },
  { key: "shadow", name: "Shadow", color: "#C68D70" },
  { key: "highlight", name: "Highlight", color: "#F4D6BF" }
] as const;

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function createPaletteSwatch(
  id: string,
  name: string,
  color: string
): CharacterPaletteSwatch {
  return {
    id,
    name: name.trim().slice(0, 64) || "Color",
    color: HEX_COLOR.test(color) ? color : "#F59E0B"
  };
}

export function createCharacterPalette(
  id: string,
  name: string
): CharacterPalette {
  return {
    id,
    name: name.trim().slice(0, 64) || "Character",
    swatches: DEFAULT_SWATCHES.map(item =>
      createPaletteSwatch(`${id}-${item.key}`, item.name, item.color)
    )
  };
}

export function createDefaultCharacterPalettes(): CharacterPalette[] {
  return [createCharacterPalette("character-palette-1", "Character 1")];
}

export function normalizeCharacterPalettes(value: unknown): CharacterPalette[] {
  if (!Array.isArray(value)) return createDefaultCharacterPalettes();

  const paletteIds = new Set<string>();
  const swatchIds = new Set<string>();
  const result: CharacterPalette[] = [];

  for (const rawPalette of value.slice(0, 32)) {
    if (
      !isRecord(rawPalette) ||
      typeof rawPalette.id !== "string" ||
      !rawPalette.id.trim() ||
      paletteIds.has(rawPalette.id)
    ) continue;

    paletteIds.add(rawPalette.id);
    const swatches: CharacterPaletteSwatch[] = [];

    if (Array.isArray(rawPalette.swatches)) {
      for (const rawSwatch of rawPalette.swatches.slice(0, 128)) {
        if (
          !isRecord(rawSwatch) ||
          typeof rawSwatch.id !== "string" ||
          !rawSwatch.id.trim() ||
          swatchIds.has(rawSwatch.id) ||
          typeof rawSwatch.color !== "string" ||
          !HEX_COLOR.test(rawSwatch.color)
        ) continue;

        swatchIds.add(rawSwatch.id);
        swatches.push(createPaletteSwatch(
          rawSwatch.id,
          typeof rawSwatch.name === "string" ? rawSwatch.name : "Color",
          rawSwatch.color
        ));
      }
    }

    result.push({
      id: rawPalette.id,
      name: typeof rawPalette.name === "string"
        ? rawPalette.name.slice(0, 64) || "Character"
        : "Character",
      swatches
    });
  }

  return result.length ? result : createDefaultCharacterPalettes();
}

export function findCharacterPaletteSwatch(
  palettes: CharacterPalette[],
  swatchId: string
): CharacterPaletteSwatch | null {
  for (const palette of palettes) {
    const swatch = palette.swatches.find(item => item.id === swatchId);
    if (swatch) return swatch;
  }
  return null;
}

export function updateCharacterPaletteSwatch(
  palettes: CharacterPalette[],
  paletteId: string,
  swatchId: string,
  patch: Partial<Pick<CharacterPaletteSwatch, "name" | "color">>
): CharacterPalette[] {
  if (patch.color !== undefined && !HEX_COLOR.test(patch.color)) {
    return palettes;
  }

  return palettes.map(palette => palette.id !== paletteId
    ? palette
    : {
        ...palette,
        swatches: palette.swatches.map(swatch => swatch.id !== swatchId
          ? swatch
          : {
              ...swatch,
              ...(patch.name !== undefined
                ? { name: patch.name.trim().slice(0, 64) || "Color" }
                : {}),
              ...(patch.color !== undefined ? { color: patch.color } : {})
            })
      });
}

export function updateCharacterPaletteName(
  palettes: CharacterPalette[],
  paletteId: string,
  name: string
): CharacterPalette[] {
  return palettes.map(palette => palette.id === paletteId
    ? { ...palette, name: name.trim().slice(0, 64) || "Character" }
    : palette);
}


export interface FloodFillBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FloodFillResult {
  mask: Uint8Array;
  bounds: FloodFillBounds;
  pixelCount: number;
}

/**
 * Flood-fill a transparent area surrounded by dark rasterized line art.
 * Gap closing dilates the ink barrier before the connected-area search.
 * Returns null for a click on ink, invalid input, or an area that leaks
 * beyond maxFillRatio of the canvas.
 */
export function floodFillLineArt(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  startX: number,
  startY: number,
  gapTolerance = 0,
  maxFillRatio = 0.85
): FloodFillResult | null {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    width * height > 4000000 ||
    rgba.length < width * height * 4 ||
    !Number.isFinite(startX) ||
    !Number.isFinite(startY)
  ) {
    return null;
  }

  const x = Math.floor(startX);
  const y = Math.floor(startY);
  if (x < 0 || x >= width || y < 0 || y >= height) return null;

  const total = width * height;
  const barrier = new Uint8Array(total);

  // Treat sufficiently dark, visible pixels as ink. White paper/fills
  // remain traversable; antialiased dark edges remain part of the barrier.
  for (let index = 0; index < total; index++) {
    const offset = index * 4;
    const alpha = rgba[offset + 3];
    if (alpha < 24) continue;

    const luminance =
      rgba[offset] * 0.2126 +
      rgba[offset + 1] * 0.7152 +
      rgba[offset + 2] * 0.0722;

    if (luminance < 220) barrier[index] = 1;
  }

  const tolerance = Math.max(0, Math.min(12, Math.round(gapTolerance)));

  // Dilate ink by one pixel per pass to bridge small gaps in the outline.
  let closedBarrier = barrier;
  for (let pass = 0; pass < tolerance; pass++) {
    const expanded = closedBarrier.slice();

    for (let py = 0; py < height; py++) {
      for (let px = 0; px < width; px++) {
        const index = py * width + px;
        if (!closedBarrier[index]) continue;

        for (let dy = -1; dy <= 1; dy++) {
          const ny = py + dy;
          if (ny < 0 || ny >= height) continue;

          for (let dx = -1; dx <= 1; dx++) {
            const nx = px + dx;
            if (nx < 0 || nx >= width) continue;
            expanded[ny * width + nx] = 1;
          }
        }
      }
    }

    closedBarrier = expanded;
  }

  const start = y * width + x;
  if (closedBarrier[start]) return null;

  const visited = new Uint8Array(total);
  const queue = new Uint32Array(total);
  let head = 0;
  let tail = 0;

  queue[tail++] = start;
  visited[start] = 1;

  let minX = x;
  let minY = y;
  let maxX = x;
  let maxY = y;

  const fillLimit = Math.max(
    1,
    Math.min(total, Math.floor(total * Math.max(0.1, Math.min(0.99, maxFillRatio))))
  );

  while (head < tail) {
    const index = queue[head++];
    const px = index % width;
    const py = Math.floor(index / width);

    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;

    const left = px > 0 ? index - 1 : -1;
    const right = px + 1 < width ? index + 1 : -1;
    const up = py > 0 ? index - width : -1;
    const down = py + 1 < height ? index + width : -1;

    for (const candidate of [left, right, up, down]) {
      if (
        candidate < 0 ||
        closedBarrier[candidate] ||
        visited[candidate]
      ) continue;

      visited[candidate] = 1;
      queue[tail++] = candidate;

      if (tail > fillLimit) return null;
    }
  }

  if (tail === 0) return null;

  return {
    mask: visited,
    bounds: {
      x: minX,
      y: minY,
      width: maxX - minX + 1,
      height: maxY - minY + 1
    },
    pixelCount: tail
  };
}
