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

const characters = loadTypeScript("src/animation/characters.ts");
let passed = 0;

function test(name, callback) {
  callback();
  passed++;
  console.log(`PASS ${passed}: ${name}`);
}

const paletteIds = ["palette-hero"];
const drawingIds = ["drawing-front", "drawing-expression"];

test("New character library has a supported version and no sheets", () => {
  const library = characters.createCharacterSheetLibrary();
  assert.equal(library.version, 1);
  assert.deepEqual(library.sheets, []);
});

test("New character sheet creates all four canonical turnaround views", () => {
  const sheet = characters.createCharacterSheet(
    "hero",
    "Hero",
    "palette-hero"
  );

  assert.deepEqual(
    sheet.views.map(view => view.angle),
    ["front", "three-quarter", "side", "rear"]
  );
  assert.ok(sheet.views.every(view =>
    view.drawingId === null &&
    view.imageData === null
  ));
  assert.equal(sheet.paletteId, "palette-hero");
  assert.equal(sheet.proportionGuide.headUnits, 7.5);
});

test("Character sheet insertion and replacement are immutable", () => {
  const original = characters.createCharacterSheetLibrary();
  const sheet = characters.createCharacterSheet("hero", "Hero");
  const added = characters.setCharacterSheet(original, sheet);

  assert.equal(original.sheets.length, 0);
  assert.equal(added.sheets.length, 1);

  const changed = characters.setCharacterSheet(added, {
    ...sheet,
    name: "Hero Updated"
  });
  assert.equal(added.sheets[0].name, "Hero");
  assert.equal(changed.sheets[0].name, "Hero Updated");
  assert.equal(changed.sheets.length, 1);
});

test("Character sheet metadata updates without replacing reference collections", () => {
  const sheet = characters.createCharacterSheet("hero", "Hero");
  const library = characters.setCharacterSheet(
    characters.createCharacterSheetLibrary(),
    sheet
  );

  const next = characters.updateCharacterSheet(library, "hero", {
    description: "Main protagonist",
    lineStyle: "Clean tapered ink",
    paletteId: "palette-hero",
    proportionGuide: { headUnits: 8, notes: "Eight-head design." }
  });

  assert.equal(library.sheets[0].description, "");
  assert.equal(next.sheets[0].description, "Main protagonist");
  assert.equal(next.sheets[0].views.length, 4);
  assert.equal(next.sheets[0].proportionGuide.headUnits, 8);
});

test("Missing sheet updates and deletes leave the library unchanged", () => {
  const library = characters.createCharacterSheetLibrary();
  assert.equal(
    characters.updateCharacterSheet(library, "missing", { name: "Nope" }),
    library
  );
  assert.equal(
    characters.removeCharacterSheet(library, "missing"),
    library
  );
});

test("Character sheet deletion removes only the selected sheet", () => {
  let library = characters.createCharacterSheetLibrary();
  library = characters.setCharacterSheet(
    library,
    characters.createCharacterSheet("hero", "Hero")
  );
  library = characters.setCharacterSheet(
    library,
    characters.createCharacterSheet("rival", "Rival")
  );

  const next = characters.removeCharacterSheet(library, "hero");
  assert.deepEqual(next.sheets.map(sheet => sheet.id), ["rival"]);
  assert.equal(library.sheets.length, 2);
});

test("Turnaround view edits replace only the matching angle", () => {
  const sheet = characters.createCharacterSheet("hero", "Hero");
  const library = characters.setCharacterSheet(
    characters.createCharacterSheetLibrary(),
    sheet
  );

  const next = characters.setCharacterSheetView(library, "hero", {
    id: "front-view-art",
    angle: "front",
    drawingId: "drawing-front",
    imageData: null,
    notes: "Neutral front pose"
  });

  assert.equal(library.sheets[0].views[0].drawingId, null);
  assert.equal(next.sheets[0].views.length, 4);
  assert.equal(next.sheets[0].views[0].id, "front-view-art");
  assert.equal(next.sheets[0].views[0].drawingId, "drawing-front");
  assert.equal(next.sheets[0].views[0].notes, "Neutral front pose");
});

test("Invalid turnaround angles are rejected by view editing", () => {
  const sheet = characters.createCharacterSheet("hero", "Hero");
  const library = characters.setCharacterSheet(
    characters.createCharacterSheetLibrary(),
    sheet
  );

  const next = characters.setCharacterSheetView(library, "hero", {
    id: "invalid-view",
    angle: "overhead",
    drawingId: null,
    imageData: null,
    notes: ""
  });

  assert.equal(next, library);
});

test("Expression references can link to an existing cel drawing", () => {
  let library = characters.setCharacterSheet(
    characters.createCharacterSheetLibrary(),
    characters.createCharacterSheet("hero", "Hero")
  );

  library = characters.addCharacterSheetExpression(library, "hero", {
    id: "expression-happy",
    name: "Happy",
    drawingId: "drawing-expression",
    imageData: null,
    notes: "Raised cheeks and open smile"
  });

  const expression = library.sheets[0].expressions[0];
  assert.equal(expression.name, "Happy");
  assert.equal(expression.drawingId, "drawing-expression");
  assert.equal(expression.notes, "Raised cheeks and open smile");
});

test("Reusable eye, mouth, hand, body, pose and viseme assets are supported", () => {
  let library = characters.setCharacterSheet(
    characters.createCharacterSheetLibrary(),
    characters.createCharacterSheet("hero", "Hero")
  );

  for (const [index, kind] of [
    "eye", "mouth", "hand", "body-part", "pose", "viseme"
  ].entries()) {
    library = characters.addCharacterSheetAsset(library, "hero", {
      id: `asset-${kind}`,
      name: kind,
      kind,
      drawingId: null,
      imageData: null,
      notes: ""
    });
  }

  assert.deepEqual(
    library.sheets[0].assets.map(asset => asset.kind),
    ["eye", "mouth", "hand", "body-part", "pose", "viseme"]
  );
});

test("Library normalization preserves valid palette and cel drawing links", () => {
  const normalized = characters.normalizeCharacterSheetLibrary({
    version: 1,
    sheets: [{
      id: "hero",
      name: "Hero",
      paletteId: "palette-hero",
      views: [{
        id: "front",
        angle: "front",
        drawingId: "drawing-front",
        notes: "Front reference"
      }],
      expressions: [{
        id: "happy",
        name: "Happy",
        drawingId: "drawing-expression"
      }]
    }]
  }, drawingIds, paletteIds);

  const sheet = normalized.sheets[0];
  assert.equal(sheet.paletteId, "palette-hero");
  assert.equal(sheet.views[0].drawingId, "drawing-front");
  assert.equal(sheet.expressions[0].drawingId, "drawing-expression");
});

test("Normalization detaches missing drawings and palettes safely", () => {
  const normalized = characters.normalizeCharacterSheetLibrary({
    version: 1,
    sheets: [{
      id: "hero",
      name: "Hero",
      paletteId: "deleted-palette",
      views: [{
        id: "front",
        angle: "front",
        drawingId: "deleted-drawing",
        imageData: null
      }]
    }]
  }, [], []);

  assert.equal(normalized.sheets[0].paletteId, null);
  assert.equal(normalized.sheets[0].views[0].drawingId, null);
});

test("Image references accept PNG, JPEG and WebP data URIs", () => {
  for (const imageData of [
    "data:image/png;base64,AAAA",
    "data:image/jpeg;base64,AAAA",
    "data:image/webp;base64,AAAA"
  ]) {
    const normalized = characters.normalizeCharacterSheetLibrary({
      version: 1,
      sheets: [{
        id: "hero",
        views: [{
          id: "front",
          angle: "front",
          imageData
        }]
      }]
    });

    assert.equal(normalized.sheets[0].views[0].imageData, imageData);
  }
});

test("Unsafe, malformed and oversized image references are rejected", () => {
  for (const imageData of [
    "https://example.com/image.png",
    "data:image/svg+xml;base64,PHN2Zy8+",
    "data:image/png,not-base64",
    "data:image/png;base64,not base64"
  ]) {
    const normalized = characters.normalizeCharacterSheetLibrary({
      version: 1,
      sheets: [{
        id: "hero",
        views: [{
          id: "front",
          angle: "front",
          imageData
        }]
      }]
    });

    assert.equal(normalized.sheets[0].views[0].imageData, null);
  }

  const oversized = `data:image/png;base64,${"A".repeat(
    characters.MAX_CHARACTER_REFERENCE_DATA_LENGTH
  )}`;
  const normalized = characters.normalizeCharacterSheetLibrary({
    version: 1,
    sheets: [{
      id: "hero",
      views: [{
        id: "front",
        angle: "front",
        imageData: oversized
      }]
    }]
  });

  assert.equal(normalized.sheets[0].views[0].imageData, null);
});

test("Missing and unsupported character library versions migrate to empty libraries", () => {
  assert.deepEqual(
    characters.normalizeCharacterSheetLibrary(undefined),
    characters.createCharacterSheetLibrary()
  );
  assert.deepEqual(
    characters.normalizeCharacterSheetLibrary({
      version: 99,
      sheets: [{ id: "unexpected" }]
    }),
    characters.createCharacterSheetLibrary()
  );
});

test("Normalization always restores exactly one of each turnaround angle", () => {
  const normalized = characters.normalizeCharacterSheetLibrary({
    version: 1,
    sheets: [{
      id: "hero",
      views: [
        { id: "front-a", angle: "front", notes: "First front" },
        { id: "front-b", angle: "front", notes: "Duplicate front" },
        { id: "unknown", angle: "overhead" }
      ]
    }]
  });

  const views = normalized.sheets[0].views;
  assert.deepEqual(
    views.map(view => view.angle),
    ["front", "three-quarter", "side", "rear"]
  );
  assert.equal(views[0].notes, "First front");
  assert.equal(new Set(views.map(view => view.id)).size, 4);
});

test("Duplicate IDs are made unique across sheets and references", () => {
  const normalized = characters.normalizeCharacterSheetLibrary({
    version: 1,
    sheets: [
      {
        id: "hero",
        views: [{ id: "shared", angle: "front" }],
        expressions: [{ id: "shared", name: "Happy" }],
        assets: [{ id: "shared", name: "Eye", kind: "eye" }]
      },
      {
        id: "hero",
        views: [{ id: "shared", angle: "front" }]
      }
    ]
  });

  const ids = normalized.sheets.flatMap(sheet => [
    sheet.id,
    ...sheet.views.map(item => item.id),
    ...sheet.expressions.map(item => item.id),
    ...sheet.assets.map(item => item.id)
  ]);

  assert.equal(new Set(ids).size, ids.length);
});

test("Invalid reusable asset kinds are discarded", () => {
  const normalized = characters.normalizeCharacterSheetLibrary({
    version: 1,
    sheets: [{
      id: "hero",
      assets: [
        { id: "eye", name: "Eye", kind: "eye" },
        { id: "bad", name: "Bad", kind: "weapon" }
      ]
    }]
  });

  assert.deepEqual(
    normalized.sheets[0].assets.map(asset => asset.kind),
    ["eye"]
  );
});

test("Character text and proportion guides are bounded", () => {
  const normalized = characters.normalizeCharacterSheetLibrary({
    version: 1,
    sheets: [{
      id: "hero",
      name: "  Hero  ",
      description: "D".repeat(5000),
      lineStyle: "L".repeat(2000),
      proportionGuide: {
        headUnits: 500,
        notes: "P".repeat(3000)
      }
    }]
  });

  const sheet = normalized.sheets[0];
  assert.equal(sheet.name, "Hero");
  assert.equal(sheet.description.length, 4000);
  assert.equal(sheet.lineStyle.length, 1000);
  assert.equal(sheet.proportionGuide.headUnits, 20);
  assert.equal(sheet.proportionGuide.notes.length, 2000);
});

test("Proportion guide rejects non-finite values and clamps small values", () => {
  const normalized = characters.normalizeCharacterSheetLibrary({
    version: 1,
    sheets: [{
      id: "hero",
      proportionGuide: { headUnits: Number.NaN }
    }, {
      id: "rival",
      proportionGuide: { headUnits: 0.5 }
    }]
  });

  assert.equal(normalized.sheets[0].proportionGuide.headUnits, 7.5);
  assert.equal(normalized.sheets[1].proportionGuide.headUnits, 2);
});

test("Character sheet and reference counts are bounded", () => {
  const sheets = Array.from({ length: 110 }, (_, index) => ({
    id: `character-${index}`,
    expressions: Array.from({ length: 300 }, (_, refIndex) => ({
      id: `expression-${index}-${refIndex}`,
      name: `Expression ${refIndex}`
    }))
  }));

  const normalized = characters.normalizeCharacterSheetLibrary({
    version: 1,
    sheets
  });

  assert.equal(normalized.sheets.length, characters.MAX_CHARACTER_SHEETS);
  assert.equal(
    normalized.sheets[0].expressions.length,
    characters.MAX_CHARACTER_REFERENCES
  );
});


test("Expression references can be edited and removed immutably", () => {
  let library = characters.setCharacterSheet(
    characters.createCharacterSheetLibrary(),
    characters.createCharacterSheet("hero", "Hero")
  );

  library = characters.addCharacterSheetExpression(library, "hero", {
    id: "expression-happy",
    name: "Happy",
    drawingId: null,
    imageData: null,
    notes: ""
  });

  const edited = characters.updateCharacterSheetExpression(
    library,
    "hero",
    "expression-happy",
    { name: "Joyful", drawingId: "drawing-expression", notes: "Open smile" }
  );

  assert.equal(library.sheets[0].expressions[0].name, "Happy");
  assert.equal(edited.sheets[0].expressions[0].name, "Joyful");
  assert.equal(edited.sheets[0].expressions[0].drawingId, "drawing-expression");

  const removed = characters.removeCharacterSheetExpression(
    edited,
    "hero",
    "expression-happy"
  );

  assert.equal(edited.sheets[0].expressions.length, 1);
  assert.equal(removed.sheets[0].expressions.length, 0);
});

test("Reusable character assets can be edited and removed immutably", () => {
  let library = characters.setCharacterSheet(
    characters.createCharacterSheetLibrary(),
    characters.createCharacterSheet("hero", "Hero")
  );

  library = characters.addCharacterSheetAsset(library, "hero", {
    id: "hero-eye",
    name: "Neutral eye",
    kind: "eye",
    drawingId: null,
    imageData: null,
    notes: ""
  });

  const edited = characters.updateCharacterSheetAsset(
    library,
    "hero",
    "hero-eye",
    { name: "Happy eye", kind: "eye", notes: "Raised outer corner" }
  );

  assert.equal(library.sheets[0].assets[0].name, "Neutral eye");
  assert.equal(edited.sheets[0].assets[0].name, "Happy eye");

  const removed = characters.removeCharacterSheetAsset(
    edited,
    "hero",
    "hero-eye"
  );

  assert.equal(edited.sheets[0].assets.length, 1);
  assert.equal(removed.sheets[0].assets.length, 0);
});

test("Missing expression and asset edits are safe no-ops", () => {
  const library = characters.createCharacterSheetLibrary();

  assert.equal(
    characters.updateCharacterSheetExpression(
      library, "missing", "missing", { name: "Nope" }
    ),
    library
  );
  assert.equal(
    characters.removeCharacterSheetExpression(
      library, "missing", "missing"
    ),
    library
  );
  assert.equal(
    characters.updateCharacterSheetAsset(
      library, "missing", "missing", { name: "Nope" }
    ),
    library
  );
  assert.equal(
    characters.removeCharacterSheetAsset(
      library, "missing", "missing"
    ),
    library
  );
});

console.log(`\n${passed}/${passed} character-sheet model tests passed.`);
