const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const filename = path.resolve("src/modules/registry.ts");
const source = fs.readFileSync(filename, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
});

const loaded = new Module(filename, module);
loaded.filename = filename;
loaded.paths = Module._nodeModulePaths(path.dirname(filename));
loaded._compile(compiled.outputText, filename);

const {
  STUDIO_MODULES,
  DEFAULT_STUDIO_MODULE_SETTINGS,
  normalizeStudioModuleSettings,
  getFirstEnabledWorkspace,
  setStudioModuleEnabled,
} = loaded.exports;

function test(name, callback) {
  callback();
  console.log(`PASS: ${name}`);
}

test("Four independently addressable studio modules are registered", () => {
  assert.deepEqual(
    STUDIO_MODULES.map(item => item.id),
    ["drawing", "animating", "video", "music"],
  );
});

test("Fresh installs enable all modules by default", () => {
  assert.deepEqual(
    normalizeStudioModuleSettings(null),
    DEFAULT_STUDIO_MODULE_SETTINGS,
  );
  assert.equal(getFirstEnabledWorkspace(DEFAULT_STUDIO_MODULE_SETTINGS), "drawing");
});

test("Saved module preferences are restored independently", () => {
  const saved = {
    drawing: true,
    animating: false,
    video: true,
    music: false,
  };

  assert.deepEqual(normalizeStudioModuleSettings(saved), saved);
  assert.equal(getFirstEnabledWorkspace(saved), "drawing");
});

test("Missing or malformed settings use safe defaults per module", () => {
  assert.deepEqual(
    normalizeStudioModuleSettings({
      drawing: false,
      animating: "disabled",
      video: false,
    }),
    {
      drawing: false,
      animating: true,
      video: false,
      music: true,
    },
  );
});

test("Disabling a module does not mutate the previous settings", () => {
  const original = { ...DEFAULT_STUDIO_MODULE_SETTINGS };
  const next = setStudioModuleEnabled(original, "animating", false);

  assert.notEqual(next, original);
  assert.equal(original.animating, true);
  assert.equal(next.animating, false);
  assert.equal(next.drawing, true);
  assert.equal(next.video, true);
  assert.equal(next.music, true);
});

test("Enabling an installed module preserves other preferences", () => {
  const current = {
    drawing: true,
    animating: false,
    video: false,
    music: true,
  };

  assert.deepEqual(
    setStudioModuleEnabled(current, "video", true),
    {
      drawing: true,
      animating: false,
      video: true,
      music: true,
    },
  );
});

test("Disabling the active workspace can resolve to the next enabled workspace", () => {
  const current = {
    drawing: false,
    animating: true,
    video: true,
    music: false,
  };

  assert.equal(getFirstEnabledWorkspace(current), "animating");
  assert.equal(
    getFirstEnabledWorkspace(
      setStudioModuleEnabled(current, "animating", false),
    ),
    "video",
  );
});

test("The final enabled workspace cannot be disabled", () => {
  const onlyDrawing = {
    drawing: true,
    animating: false,
    video: false,
    music: false,
  };

  assert.equal(
    setStudioModuleEnabled(onlyDrawing, "drawing", false),
    onlyDrawing,
  );
  assert.equal(getFirstEnabledWorkspace(onlyDrawing), "drawing");
});

test("An already applied setting is a no-op", () => {
  const current = { ...DEFAULT_STUDIO_MODULE_SETTINGS };
  assert.equal(setStudioModuleEnabled(current, "music", true), current);
});

test("Normalization never leaves the application without a workspace", () => {
  const result = normalizeStudioModuleSettings({
    drawing: false,
    animating: false,
    video: false,
    music: false,
  });

  assert.ok(Object.values(result).some(Boolean));
  assert.deepEqual(result, DEFAULT_STUDIO_MODULE_SETTINGS);
});

console.log("\n10/10 module lifecycle tests passed.");
