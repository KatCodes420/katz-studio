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
const gradient = loadTypeScript(
  path.join(root, "src/editor/gradient.ts")
);

const {
  MAX_GRADIENT_STOPS,
  createDefaultFillGradient,
  normalizeFillGradient,
  getLinearGradientCoordinates,
  getShapeGradientId,
  createSvgGradientDefinition,
} = gradient;

function test(name, callback) {
  callback();
  console.log(`PASS: ${name}`);
}

test("Default linear gradients have two valid color stops", () => {
  const result = createDefaultFillGradient("linear", "#123456");

  assert.equal(result.type, "linear");
  assert.equal(result.angle, 0);
  assert.equal(result.stops.length, 2);
  assert.equal(result.stops[0].color, "#123456");
  assert.equal(result.stops[0].offset, 0);
  assert.equal(result.stops[1].offset, 100);
});

test("Default radial gradients have editable center and radius", () => {
  const result = createDefaultFillGradient("radial", "#ABCDEF");

  assert.equal(result.type, "radial");
  assert.equal(result.centerX, 50);
  assert.equal(result.centerY, 50);
  assert.equal(result.radius, 70);
});

test("Invalid base colors fall back to a safe color", () => {
  const result = createDefaultFillGradient(
    "linear",
    "url(javascript:bad)"
  );

  assert.equal(result.stops[0].color, "#30364F");
});

test("Gradient normalization clamps angle, center, radius and offsets", () => {
  const result = normalizeFillGradient({
    type: "radial",
    angle: 721,
    centerX: -20,
    centerY: 140,
    radius: 0,
    stops: [
      { id: "a", color: "#111111", offset: -20 },
      { id: "b", color: "#FFFFFF", offset: 120 },
    ],
  });

  assert.equal(result.angle, 1);
  assert.equal(result.centerX, 0);
  assert.equal(result.centerY, 100);
  assert.equal(result.radius, 1);
  assert.equal(result.stops[0].offset, 0);
  assert.equal(result.stops[1].offset, 100);
});

test("Gradient stops are sorted by position", () => {
  const result = normalizeFillGradient({
    type: "linear",
    stops: [
      { id: "late", color: "#FFFFFF", offset: 90 },
      { id: "early", color: "#000000", offset: 10 },
    ],
  });

  assert.deepEqual(
    result.stops.map((stop) => stop.id),
    ["early", "late"]
  );
});

test("Invalid color stops are ignored", () => {
  const result = normalizeFillGradient({
    type: "linear",
    stops: [
      { id: "bad", color: "red; url(bad)", offset: 20 },
      { id: "one", color: "#111111", offset: 0 },
      { id: "two", color: "#FFFFFF", offset: 100 },
    ],
  });

  assert.equal(result.stops.length, 2);
  assert.equal(result.stops[0].id, "one");
});

test("Gradients with fewer than two valid stops are rejected", () => {
  assert.equal(
    normalizeFillGradient({
      type: "linear",
      stops: [{ id: "only", color: "#FFFFFF", offset: 0 }],
    }),
    undefined
  );
});

test("Gradient stops are limited to the supported maximum", () => {
  const stops = Array.from({ length: 12 }, (_, index) => ({
    id: `stop-${index}`,
    color: "#123456",
    offset: index * 8,
  }));

  const result = normalizeFillGradient({
    type: "linear",
    stops,
  });

  assert.equal(MAX_GRADIENT_STOPS, 8);
  assert.equal(result.stops.length, 8);
});

test("Linear gradient angle zero runs left to right", () => {
  const coordinates = getLinearGradientCoordinates(0);

  assert.equal(coordinates.x1, 0);
  assert.equal(coordinates.y1, 0.5);
  assert.equal(coordinates.x2, 1);
  assert.equal(coordinates.y2, 0.5);
});

test("Linear gradient angle ninety runs top to bottom", () => {
  const coordinates = getLinearGradientCoordinates(90);

  assert.equal(coordinates.x1, 0.5);
  assert.equal(coordinates.y1, 0);
  assert.equal(coordinates.x2, 0.5);
  assert.equal(coordinates.y2, 1);
});

test("Gradient ids are safe for SVG references", () => {
  assert.equal(
    getShapeGradientId("shape/one two"),
    "katz-gradient-shape-one-two"
  );
});

test("Linear SVG definitions preserve stops and angle", () => {
  const definition = createSvgGradientDefinition(
    "shape-1",
    createDefaultFillGradient("linear", "#123456")
  );

  assert.match(definition, /<linearGradient/);
  assert.match(definition, /x1="0%"/);
  assert.match(definition, /x2="100%"/);
  assert.match(definition, /stop-color="#123456"/);
  assert.match(definition, /stop-color="#FFFFFF"/);
});

test("Radial SVG definitions preserve position and radius", () => {
  const radial = createDefaultFillGradient("radial", "#123456");
  radial.centerX = 25;
  radial.centerY = 60;
  radial.radius = 45;

  const definition = createSvgGradientDefinition("shape-2", radial);

  assert.match(definition, /<radialGradient/);
  assert.match(definition, /cx="25%"/);
  assert.match(definition, /cy="60%"/);
  assert.match(definition, /r="45%"/);
});

console.log("13/13 gradient tests passed.");
