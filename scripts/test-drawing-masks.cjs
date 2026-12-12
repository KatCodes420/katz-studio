const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

function loadTypeScript(file) {
  const source = fs.readFileSync(path.resolve(__dirname, "..", file), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;

  const instance = { exports: {} };
  new Function("require", "module", "exports", compiled)(
    require, instance, instance.exports,
  );
  return instance.exports;
}

const masks = loadTypeScript("src/editor/masks.ts");
const originalShape = {
  id: "layer-one",
  type: "rect",
  x: 10,
  y: 20,
  width: 300,
  height: 200,
  fill: "#ff0000",
  stroke: "#000000",
  strokeWidth: 2,
};

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS ${passed}: ${name}`);
}

test("legacy layers remain valid without mask metadata", () => {
  assert.equal(masks.normalizeLayerMask(undefined), null);
  assert.equal(originalShape.layerMask, undefined);
});

test("adding a mask creates an enabled, non-inverted empty mask", () => {
  const source = [originalShape];
  const result = masks.addLayerMask(source, originalShape.id);
  assert.notEqual(result, source);
  assert.deepEqual(result[0].layerMask, {
    enabled: true, inverted: false, strokes: [],
  });
  assert.equal(originalShape.layerMask, undefined);
});

test("adding an existing mask does not overwrite its contents", () => {
  const existing = masks.addLayerMask([originalShape], originalShape.id);
  assert.equal(masks.addLayerMask(existing, originalShape.id), existing);
});

test("mask strokes append immutably without altering source artwork", () => {
  const masked = masks.addLayerMask([originalShape], originalShape.id);
  const stroke = {
    id: "stroke-one",
    points: [{ x: 40, y: 50 }, { x: 80, y: 90 }],
    width: 42, color: "black", opacity: 1,
  };
  const result = masks.appendLayerMaskStroke(masked, originalShape.id, stroke);

  assert.equal(result[0].layerMask.strokes.length, 1);
  assert.equal(result[0].fill, originalShape.fill);
  assert.equal(result[0].x, originalShape.x);
  assert.equal(result[0].width, originalShape.width);
  assert.equal(masked[0].layerMask.strokes.length, 0);
});

test("mask enable and invert toggles preserve strokes", () => {
  let result = masks.addLayerMask([originalShape], originalShape.id);
  result = masks.appendLayerMaskStroke(result, originalShape.id, {
    id: "stroke-one", points: [{ x: 25, y: 25 }],
    width: 30, color: "black", opacity: 1,
  });
  result = masks.setLayerMaskEnabled(result, originalShape.id, false);
  result = masks.setLayerMaskInverted(result, originalShape.id, true);

  assert.equal(result[0].layerMask.enabled, false);
  assert.equal(result[0].layerMask.inverted, true);
  assert.equal(result[0].layerMask.strokes.length, 1);
});

test("Hide and Restore remain intuitive when the mask is inverted", () => {
  assert.equal(masks.getLayerMaskStrokeColor("black", false), "black");
  assert.equal(masks.getLayerMaskStrokeColor("white", false), "white");
  assert.equal(masks.getLayerMaskStrokeColor("black", true), "white");
  assert.equal(masks.getLayerMaskStrokeColor("white", true), "black");
});

test("clear removes strokes while retaining mask settings", () => {
  let result = masks.addLayerMask([originalShape], originalShape.id);
  result = masks.appendLayerMaskStroke(result, originalShape.id, {
    id: "stroke-one", points: [{ x: 1, y: 1 }],
    width: 12, color: "black", opacity: 1,
  });
  result = masks.setLayerMaskInverted(result, originalShape.id, true);
  result = masks.clearLayerMask(result, originalShape.id);

  assert.equal(result[0].layerMask.strokes.length, 0);
  assert.equal(result[0].layerMask.inverted, true);
});

test("remove mask leaves the original layer intact", () => {
  const masked = masks.addLayerMask([originalShape], originalShape.id);
  const result = masks.removeLayerMask(masked, originalShape.id);
  assert.equal(result[0].layerMask, undefined);
  assert.equal(result[0].fill, originalShape.fill);
  assert.equal(result[0].width, originalShape.width);
});

test("malformed mask strokes are filtered safely", () => {
  const normalized = masks.normalizeLayerMask({
    enabled: true,
    inverted: false,
    strokes: [
      {
        id: "valid", points: [{ x: 10, y: 20 }],
        width: 20, color: "black", opacity: 1,
      },
      {
        id: "bad", points: [{ x: Number.NaN, y: 4 }],
        width: 20, color: "black", opacity: 1,
      },
      {
        id: "bad-color", points: [{ x: 1, y: 2 }],
        width: 20, color: "red", opacity: 1,
      },
    ],
  });
  assert.equal(normalized.strokes.length, 1);
  assert.equal(normalized.strokes[0].id, "valid");
});

test("live canvas and SVG export both include layer masks", () => {
  const app = fs.readFileSync(path.resolve(__dirname, "../src/App.tsx"), "utf8");
  assert.equal(
    app.split("function createSvgMaskDefinition").length - 1,
    1,
  );
  assert.ok(app.includes("shapes.map(createSvgMaskDefinition)"));
  assert.ok(app.includes("maskUnits="));
  assert.ok(app.includes("maskPaintPreview"));
  assert.ok(app.includes("appendLayerMaskStroke"));
  assert.ok(app.includes("mask={layerMask?.enabled"));
  assert.ok(app.includes("Paint mask"));
  assert.ok(app.includes("Restore"));
});

test("mask metadata uses the existing CanvasShape persistence and history path", () => {
  const types = fs.readFileSync(path.resolve(__dirname, "../src/editor/types.ts"), "utf8");
  const storage = fs.readFileSync(path.resolve(__dirname, "../src/storage/localProject.ts"), "utf8");
  const store = fs.readFileSync(path.resolve(__dirname, "../src/editor/store.ts"), "utf8");
  assert.ok(types.includes("layerMask?: LayerMask"));
  assert.ok(storage.includes("shapes"));
  assert.ok(store.includes("commitShapes"));
  assert.ok(store.includes("history"));
});

console.log(`\n${passed} Drawing layer mask tests passed.`);
