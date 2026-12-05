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
const appearance = loadTypeScript(
  path.join(root, "src/editor/appearance.ts")
);

const {
  LAYER_BLEND_MODES,
  isLayerBlendMode,
  normalizeLayerOpacity,
  getLayerOpacity,
  getLayerBlendMode,
  applyLayerAppearance,
} = appearance;

function shape(id, extra = {}) {
  return {
    id,
    type: "rect",
    x: 10,
    y: 20,
    width: 100,
    height: 80,
    fill: "#ffffff",
    stroke: "#000000",
    strokeWidth: 2,
    ...extra,
  };
}

function test(name, callback) {
  callback();
  console.log(`PASS: ${name}`);
}

test("Legacy layers default to full opacity and normal blending", () => {
  const item = shape("legacy");
  assert.equal(getLayerOpacity(item), 100);
  assert.equal(getLayerBlendMode(item), "normal");
});

test("Opacity is bounded between zero and one hundred", () => {
  assert.equal(normalizeLayerOpacity(-20), 0);
  assert.equal(normalizeLayerOpacity(150), 100);
  assert.equal(normalizeLayerOpacity(42.5), 42.5);
  assert.equal(normalizeLayerOpacity(Infinity), 100);
});

test("Saved opacity values are safely clamped", () => {
  assert.equal(getLayerOpacity(shape("low", { opacity: -5 })), 0);
  assert.equal(getLayerOpacity(shape("high", { opacity: 150 })), 100);
  assert.equal(getLayerOpacity(shape("partial", { opacity: 35 })), 35);
});

test("All supported blend modes are recognized", () => {
  assert.equal(LAYER_BLEND_MODES.length, 11);
  for (const mode of LAYER_BLEND_MODES) {
    assert.equal(isLayerBlendMode(mode), true);
    assert.equal(getLayerBlendMode(shape("test", { blendMode: mode })), mode);
  }
});

test("Unknown blend modes safely fall back to normal", () => {
  assert.equal(isLayerBlendMode("unsupported"), false);
  assert.equal(getLayerBlendMode(shape("bad", {
    blendMode: "unsupported"
  })), "normal");
});

test("Opacity changes only the requested selected layers", () => {
  const original = [
    shape("a"),
    shape("b"),
    shape("c"),
  ];

  const result = applyLayerAppearance(
    original,
    ["a", "c"],
    { opacity: 45 }
  );

  assert.equal(result[0].opacity, 45);
  assert.equal(result[1].opacity, undefined);
  assert.equal(result[2].opacity, 45);
  assert.equal(original[0].opacity, undefined);
});

test("Blend modes can be applied to multiple selected layers", () => {
  const original = [shape("a"), shape("b"), shape("c")];

  const result = applyLayerAppearance(
    original,
    ["a", "b"],
    { blendMode: "multiply" }
  );

  assert.equal(result[0].blendMode, "multiply");
  assert.equal(result[1].blendMode, "multiply");
  assert.equal(result[2].blendMode, undefined);
});

test("Appearance updates can change opacity and blend mode together", () => {
  const result = applyLayerAppearance(
    [shape("a")],
    ["a"],
    { opacity: 60, blendMode: "screen" }
  );

  assert.equal(result[0].opacity, 60);
  assert.equal(result[0].blendMode, "screen");
});

test("Invalid blend mode patches are rejected without changing artwork", () => {
  const original = [shape("a")];

  const result = applyLayerAppearance(
    original,
    ["a"],
    { blendMode: "not-a-mode" }
  );

  assert.equal(result, original);
});

test("Empty selections and empty patches preserve the original array", () => {
  const original = [shape("a")];

  assert.equal(
    applyLayerAppearance(original, [], { opacity: 50 }),
    original
  );

  assert.equal(
    applyLayerAppearance(original, ["a"], {}),
    original
  );
});

console.log("10/10 layer appearance tests passed.");
