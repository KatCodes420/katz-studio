const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

function loadTypeScript(path) {
  const source = fs.readFileSync(path, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022
    }
  }).outputText;

  const instance = { exports: {} };
  new Function("module", "exports", compiled)(instance, instance.exports);
  return instance.exports;
}

const color = loadTypeScript("src/animation/color.ts");
const cels = loadTypeScript("src/animation/cels.ts");
let passed = 0;

function test(name, callback) {
  callback();
  passed++;
  console.log(`PASS ${passed}: ${name}`);
}

test("Default character palette includes named skin and hair swatches", () => {
  const palettes = color.createDefaultCharacterPalettes();
  assert.equal(palettes.length, 1);
  assert.ok(palettes[0].swatches.some(item => item.name === "Skin"));
  assert.ok(palettes[0].swatches.some(item => item.name === "Hair"));
});

test("Character palettes have independent swatch identities", () => {
  const first = color.createCharacterPalette("character-a", "Hero");
  const second = color.createCharacterPalette("character-b", "Rival");
  const ids = [...first.swatches, ...second.swatches].map(item => item.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("Palette normalization rejects malformed and duplicate swatches", () => {
  const normalized = color.normalizeCharacterPalettes([{
    id: "palette-a",
    name: "Hero",
    swatches: [
      { id: "skin", name: "Skin", color: "#E9B896" },
      { id: "skin", name: "Duplicate", color: "#FFFFFF" },
      { id: "bad", name: "Bad", color: "red" }
    ]
  }]);
  assert.equal(normalized.length, 1);
  assert.equal(normalized[0].swatches.length, 1);
  assert.equal(normalized[0].swatches[0].name, "Skin");
});

test("Old projects receive a default character palette", () => {
  const normalized = color.normalizeCharacterPalettes(undefined);
  assert.equal(normalized.length, 1);
  assert.ok(normalized[0].swatches.length >= 4);
});

test("Palette swatch changes are immutable and resolve by swatch ID", () => {
  const palettes = color.createDefaultCharacterPalettes();
  const swatch = palettes[0].swatches[0];
  const next = color.updateCharacterPaletteSwatch(
    palettes, palettes[0].id, swatch.id,
    { color: "#12AB34", name: "Outline" }
  );
  assert.equal(palettes[0].swatches[0].color, "#242424");
  assert.equal(color.findCharacterPaletteSwatch(next, swatch.id).color, "#12AB34");
  assert.equal(color.findCharacterPaletteSwatch(next, swatch.id).name, "Outline");
});

test("Invalid palette color changes are rejected", () => {
  const palettes = color.createDefaultCharacterPalettes();
  const swatch = palettes[0].swatches[0];
  const next = color.updateCharacterPaletteSwatch(
    palettes, palettes[0].id, swatch.id, { color: "not-a-color" }
  );
  assert.equal(next[0].swatches[0].color, swatch.color);
});

test("Character palette names can be changed without replacing swatches", () => {
  const palettes = color.createDefaultCharacterPalettes();
  const next = color.updateCharacterPaletteName(
    palettes, palettes[0].id, "Main Character"
  );
  assert.equal(next[0].name, "Main Character");
  assert.deepEqual(next[0].swatches, palettes[0].swatches);
});

test("New cels start with a separate visible paint layer", () => {
  const drawing = cels.createCelDrawing("drawing-a", "Key pose");
  assert.equal(drawing.colorLayer.name, "Color");
  assert.equal(drawing.colorLayer.visible, true);
  assert.equal(drawing.colorLayer.opacity, 1);
  assert.deepEqual(drawing.colorLayer.regions, []);
});

test("Color regions persist separately from original cel shapes", () => {
  const region = {
    id: "region-a",
    name: "Skin",
    swatchId: "skin",
    points: [{ x: 10, y: 10 }, { x: 100, y: 10 }, { x: 50, y: 90 }]
  };
  const drawing = cels.createCelDrawing(
    "drawing-a", "Pose", [],
    { regions: [region] }
  );
  assert.equal(drawing.shapes.length, 0);
  assert.deepEqual(drawing.colorLayer.regions[0].points, region.points);
});

test("Duplicating a cel deep-copies paint regions and paint-layer identity", () => {
  const region = {
    id: "region-a",
    name: "Skin",
    swatchId: "skin",
    points: [{ x: 10, y: 10 }, { x: 100, y: 10 }, { x: 50, y: 90 }]
  };
  let track = cels.createCelTrack("track-a");
  track = cels.setCelDrawing(
    track, cels.createCelDrawing("drawing-a", "Source", [], { regions: [region] })
  );
  const duplicated = cels.duplicateCelDrawing(track, "drawing-a", "drawing-b");
  const original = track.drawings[0];
  const copy = duplicated.drawings.find(item => item.id === "drawing-b");
  assert.ok(copy);
  assert.notEqual(copy.colorLayer.id, original.colorLayer.id);
  assert.deepEqual(copy.colorLayer.regions, original.colorLayer.regions);
  assert.notEqual(copy.colorLayer.regions, original.colorLayer.regions);
  assert.notEqual(
    copy.colorLayer.regions[0].points,
    original.colorLayer.regions[0].points
  );
});

test("Malformed color regions are discarded safely during normalization", () => {
  const normalized = cels.normalizeCelAnimation({
    version: 1,
    tracks: [{
      id: "track-a",
      drawings: [{
        id: "drawing-a",
        name: "Pose",
        shapes: [],
        colorLayer: {
          regions: [
            {
              id: "valid",
              name: "Valid",
              swatchId: "skin",
              points: [{ x: 1, y: 1 }, { x: 50, y: 1 }, { x: 25, y: 40 }]
            },
            {
              id: "invalid",
              name: "Invalid",
              swatchId: "skin",
              points: [{ x: -100, y: 1 }, { x: 50, y: 1 }]
            }
          ]
        }
      }],
      exposures: []
    }]
  }, 12);
  assert.equal(normalized.tracks[0].drawings[0].colorLayer.regions.length, 1);
  assert.equal(normalized.tracks[0].drawings[0].colorLayer.regions[0].id, "valid");
});


function makeRaster(width, height) {
  return new Uint8ClampedArray(width * height * 4);
}

function setInkPixel(raster, width, x, y) {
  const offset = (y * width + x) * 4;
  raster[offset] = 20;
  raster[offset + 1] = 20;
  raster[offset + 2] = 20;
  raster[offset + 3] = 255;
}

test("Bucket fill returns only the enclosed transparent area", () => {
  const width = 12;
  const height = 12;
  const raster = makeRaster(width, height);

  for (let x = 2; x <= 8; x++) {
    setInkPixel(raster, width, x, 2);
    setInkPixel(raster, width, x, 8);
  }
  for (let y = 2; y <= 8; y++) {
    setInkPixel(raster, width, 2, y);
    setInkPixel(raster, width, 8, y);
  }

  const result = color.floodFillLineArt(
    raster, width, height, 4, 4, 0
  );

  assert.ok(result);
  assert.equal(result.pixelCount, 25);
  assert.deepEqual(result.bounds, { x: 3, y: 3, width: 5, height: 5 });
  assert.equal(result.mask[4 * width + 4], 1);
  assert.equal(result.mask[0], 0);
});

test("Bucket gap closing bridges a one-pixel break in the ink outline", () => {
  const width = 100;
  const height = 80;
  const raster = makeRaster(width, height);

  for (let x = 10; x <= 89; x++) {
    if (x !== 50) setInkPixel(raster, width, x, 10);
    setInkPixel(raster, width, x, 69);
  }
  for (let y = 10; y <= 69; y++) {
    setInkPixel(raster, width, 10, y);
    setInkPixel(raster, width, 89, y);
  }

  const withoutClosing = color.floodFillLineArt(
    raster, width, height, 30, 30, 0
  );
  const withClosing = color.floodFillLineArt(
    raster, width, height, 30, 30, 1
  );

  assert.equal(withoutClosing, null);
  assert.ok(withClosing);
  assert.ok(withClosing.pixelCount < width * height * 0.85);
  assert.ok(withClosing.pixelCount > 3000);
});

test("Bucket fill rejects an open outline instead of flooding the canvas", () => {
  const width = 40;
  const height = 40;
  const raster = makeRaster(width, height);

  for (let x = 5; x <= 34; x++) {
    if (x !== 20) setInkPixel(raster, width, x, 5);
    setInkPixel(raster, width, x, 34);
  }
  for (let y = 5; y <= 34; y++) {
    setInkPixel(raster, width, 5, y);
    setInkPixel(raster, width, 34, y);
  }

  assert.equal(
    color.floodFillLineArt(raster, width, height, 15, 15, 0),
    null
  );
});

test("Bucket fill rejects clicks on ink and invalid image dimensions", () => {
  const width = 12;
  const height = 12;
  const raster = makeRaster(width, height);
  setInkPixel(raster, width, 5, 5);

  assert.equal(
    color.floodFillLineArt(raster, width, height, 5, 5),
    null
  );
  assert.equal(
    color.floodFillLineArt(raster, width, height, -1, 0),
    null
  );
  assert.equal(
    color.floodFillLineArt(new Uint8ClampedArray(4), 12, 12, 2, 2),
    null
  );
});

test("A selected color region can be copied to multiple registered cels", () => {
  const region = {
    id: "region-source",
    name: "Skin",
    swatchId: "skin",
    points: [{ x: 10, y: 10 }, { x: 100, y: 10 }, { x: 50, y: 90 }]
  };
  let track = cels.createCelTrack("track-a");

  track = cels.setCelDrawing(
    track,
    cels.createCelDrawing("drawing-a", "Source", [], {
      regions: [region]
    })
  );
  track = cels.setCelDrawing(
    track,
    cels.createCelDrawing("drawing-b", "Next pose")
  );
  track = cels.setCelDrawing(
    track,
    cels.createCelDrawing("drawing-c", "Following pose")
  );

  let nextId = 0;
  const next = cels.copyCelColorRegionToDrawings(
    track,
    "drawing-a",
    "region-source",
    ["drawing-a", "drawing-b", "drawing-c"],
    () => `copied-${++nextId}`
  );

  assert.equal(track.drawings[1].colorLayer.regions.length, 0);
  assert.equal(next.drawings[1].colorLayer.regions.length, 1);
  assert.equal(next.drawings[2].colorLayer.regions.length, 1);
  assert.equal(next.drawings[1].colorLayer.regions[0].swatchId, "skin");
  assert.notEqual(
    next.drawings[1].colorLayer.regions[0].id,
    next.drawings[2].colorLayer.regions[0].id
  );
});

test("Raster color masks survive cel normalization and duplication", () => {
  const region = {
    id: "mask-region",
    name: "Fill",
    swatchId: "skin",
    points: [],
    maskData: "data:image/png;base64,d2hpdGU=",
    bounds: { x: 10, y: 20, width: 3, height: 4 }
  };

  let track = cels.createCelTrack("track-mask");
  track = cels.setCelDrawing(
    track,
    cels.createCelDrawing("drawing-mask", "Masked", [], {
      regions: [region]
    })
  );

  const copied = cels.duplicateCelDrawing(
    track, "drawing-mask", "drawing-mask-copy"
  );
  const drawing = copied.drawings.find(item => item.id === "drawing-mask-copy");

  assert.ok(drawing);
  assert.equal(drawing.colorLayer.regions[0].maskData, region.maskData);
  assert.deepEqual(drawing.colorLayer.regions[0].bounds, region.bounds);
});

console.log(`\n${passed}/${passed} animation color tests passed.`);
