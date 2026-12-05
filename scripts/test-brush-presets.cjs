const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

function loadTypeScript(file) {
  const source = fs.readFileSync(file, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020
    }
  }).outputText;

  const module = { exports: {} };
  new Function("require", "module", "exports", compiled)(
    require,
    module,
    module.exports
  );
  return module.exports;
}

const root = path.resolve(__dirname, "..");
const presetsModule = loadTypeScript(
  path.join(root, "src/editor/brushPresets.ts")
);

const {
  BUILT_IN_BRUSH_PRESETS,
  serializeBrushPresetFile,
  parseBrushPresetFile,
  mergeImportedBrushPresets,
} = presetsModule;

function makePreset(overrides = {}) {
  return {
    ...BUILT_IN_BRUSH_PRESETS[0],
    id: "custom-test",
    name: "Test Pencil",
    ...overrides,
  };
}

function test(name, callback) {
  callback();
  console.log(`PASS: ${name}`);
}

test("Export produces a versioned KatZ Studio preset file", () => {
  const text = serializeBrushPresetFile([makePreset()]);
  const file = JSON.parse(text);

  assert.equal(file.format, "katz-studio-brush-presets");
  assert.equal(file.version, 1);
  assert.equal(file.presets.length, 1);
  assert.equal(file.presets[0].name, "Test Pencil");
  assert.equal("id" in file.presets[0], false);
});

test("Export and import preserve every brush setting", () => {
  const original = makePreset({
    brushType: "calligraphy",
    strokeWidth: 9,
    strokeColor: "#aabbcc",
    strokeSmoothing: 65,
    pressureSizeSensitivity: 91,
    pressureOpacitySensitivity: 37,
    tiltSensitivity: 73,
    strokeTaperStart: 22,
    strokeTaperEnd: 17,
    speedSizeSensitivity: 48,
  });

  const imported = parseBrushPresetFile(
    serializeBrushPresetFile([original])
  );

  assert.equal(imported.length, 1);
  const { id: _id, ...settings } = imported[0];
  const { id: _originalId, ...originalSettings } = original;
  assert.deepEqual(settings, originalSettings);
});

test("Invalid JSON is rejected", () => {
  assert.throws(
    () => parseBrushPresetFile("{not json"),
    /valid JSON/
  );
});

test("Unknown file formats and versions are rejected", () => {
  assert.throws(
    () => parseBrushPresetFile(JSON.stringify({
      format: "some-other-format",
      version: 1,
      presets: [],
    })),
    /Unsupported/
  );

  assert.throws(
    () => parseBrushPresetFile(JSON.stringify({
      format: "katz-studio-brush-presets",
      version: 99,
      presets: [],
    })),
    /Unsupported/
  );
});

test("Malformed preset entries are ignored while valid entries survive", () => {
  const file = {
    format: "katz-studio-brush-presets",
    version: 1,
    presets: [
      null,
      { name: "Invalid", brushType: "unknown" },
      { ...makePreset(), id: "ignored" },
    ],
  };

  const imported = parseBrushPresetFile(JSON.stringify(file));
  assert.equal(imported.length, 1);
  assert.equal(imported[0].name, "Test Pencil");
  assert.match(imported[0].id, /^custom-import-/);
});

test("Imported numeric settings are safely bounded", () => {
  const file = {
    format: "katz-studio-brush-presets",
    version: 1,
    presets: [{
      ...makePreset(),
      strokeWidth: 999,
      pressureSizeSensitivity: -20,
      strokeTaperStart: 100,
    }],
  };

  const imported = parseBrushPresetFile(JSON.stringify(file));
  assert.equal(imported[0].strokeWidth, 40);
  assert.equal(imported[0].pressureSizeSensitivity, 0);
  assert.equal(imported[0].strokeTaperStart, 49);
});

test("Importing a library preserves existing presets", () => {
  const existing = [makePreset({ id: "custom-existing", name: "Existing" })];
  const incoming = [makePreset({ name: "New Preset" })];
  let nextId = 0;

  const result = mergeImportedBrushPresets(
    existing,
    incoming,
    () => `custom-new-${++nextId}`
  );

  assert.equal(result.presets.length, 2);
  assert.equal(result.presets[0].id, "custom-existing");
  assert.equal(result.presets[1].id, "custom-new-1");
  assert.equal(result.added, 1);
  assert.equal(result.skipped, 0);
});

test("Importing the same library twice skips exact duplicates", () => {
  const preset = makePreset({ name: "Repeatable" });
  const first = mergeImportedBrushPresets([], [preset], () => "custom-one");
  const second = mergeImportedBrushPresets(
    first.presets,
    [preset],
    () => "custom-two"
  );

  assert.equal(first.presets.length, 1);
  assert.equal(second.presets.length, 1);
  assert.equal(second.added, 0);
  assert.equal(second.skipped, 1);
});

test("Name collisions receive unique imported names", () => {
  const existing = [makePreset({ id: "custom-existing", name: "My Brush" })];
  const incoming = [makePreset({
    name: "My Brush",
    strokeWidth: 14,
  })];

  const result = mergeImportedBrushPresets(
    existing,
    incoming,
    () => "custom-imported"
  );

  assert.equal(result.presets.length, 2);
  assert.equal(result.presets[1].name, "My Brush (2)");
  assert.equal(result.presets[1].id, "custom-imported");
});

test("Preset files containing too many entries are rejected", () => {
  const file = {
    format: "katz-studio-brush-presets",
    version: 1,
    presets: Array.from({ length: 251 }, (_, index) => ({
      ...makePreset(),
      name: `Preset ${index}`,
    })),
  };

  assert.throws(
    () => parseBrushPresetFile(JSON.stringify(file)),
    /at most 250/
  );
});

console.log("10/10 brush preset portability tests passed.");
