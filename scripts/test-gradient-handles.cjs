const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

function loadTypeScript(filePath, dependencies = {}) {
  const source = fs.readFileSync(filePath, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;

  const loadedModule = { exports: {} };
  const localRequire = (name) => {
    if (Object.prototype.hasOwnProperty.call(dependencies, name)) {
      return dependencies[name];
    }
    return require(name);
  };

  const execute = new Function("require", "module", "exports", compiled);
  execute(localRequire, loadedModule, loadedModule.exports);
  return loadedModule.exports;
}

const projectRoot = path.resolve(__dirname, "..");
const gradient = loadTypeScript(
  path.join(projectRoot, "src/editor/gradient.ts")
);
const handles = loadTypeScript(
  path.join(projectRoot, "src/editor/gradientHandles.ts"),
  { "./gradient": gradient }
);

const {
  getGradientHandlePoints,
  updateShapeGradientFromHandle,
} = handles;

function makeGradient(type = "linear", overrides = {}) {
  return {
    type,
    angle: 0,
    centerX: 50,
    centerY: 50,
    radius: 70,
    stops: [
      { id: "start", color: "#000000", offset: 0 },
      { id: "end", color: "#ffffff", offset: 100 },
    ],
    ...overrides,
  };
}

function makeShape(overrides = {}) {
  return {
    id: "gradient-test",
    type: "rect",
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    fill: "#ffffff",
    stroke: "#000000",
    strokeWidth: 1,
    fillGradient: makeGradient(),
    ...overrides,
  };
}

function close(actual, expected, epsilon = 0.02) {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `Expected ${actual} to be within ${epsilon} of ${expected}`
  );
}

const tests = [];
function test(name, callback) {
  tests.push({ name, callback });
}

test("linear handles span the object along the default angle", () => {
  const shape = makeShape({
    x: 100,
    y: 50,
    width: 200,
    height: 100,
  });
  const points = getGradientHandlePoints(shape);

  assert.equal(points.type, "linear");
  close(points.start.x, 100);
  close(points.start.y, 100);
  close(points.end.x, 300);
  close(points.end.y, 100);
});

test("dragging the linear end handle updates the angle", () => {
  const shape = makeShape();
  const updated = updateShapeGradientFromHandle(
    shape,
    "linear-end",
    { x: 100, y: 100 }
  );

  close(updated.fillGradient.angle, 45);
  assert.equal(updated.x, shape.x);
  assert.equal(updated.width, shape.width);
});

test("dragging the linear start handle updates the direction", () => {
  const shape = makeShape();
  const updated = updateShapeGradientFromHandle(
    shape,
    "linear-start",
    { x: 0, y: 100 }
  );

  close(updated.fillGradient.angle, 315);
});

test("linear handles rotate with their object", () => {
  const shape = makeShape({ rotation: 90 });
  const points = getGradientHandlePoints(shape);

  assert.equal(points.type, "linear");
  close(points.start.x, 50);
  close(points.start.y, 0);
  close(points.end.x, 50);
  close(points.end.y, 100);
});

test("dragging a rotated linear handle calculates the local angle", () => {
  const shape = makeShape({ rotation: 90 });
  const updated = updateShapeGradientFromHandle(
    shape,
    "linear-end",
    { x: 0, y: 100 }
  );

  close(updated.fillGradient.angle, 45);
});

test("radial handles represent the configured center and radius", () => {
  const shape = makeShape({
    x: 10,
    y: 20,
    width: 200,
    height: 100,
    fillGradient: makeGradient("radial", {
      centerX: 25,
      centerY: 60,
      radius: 40,
    }),
  });
  const points = getGradientHandlePoints(shape);

  assert.equal(points.type, "radial");
  close(points.center.x, 60);
  close(points.center.y, 80);
  close(points.radius.x, 140);
  close(points.radius.y, 80);
});

test("dragging the radial center changes its position only", () => {
  const shape = makeShape({
    fillGradient: makeGradient("radial", {
      centerX: 50,
      centerY: 50,
      radius: 35,
    }),
  });
  const updated = updateShapeGradientFromHandle(
    shape,
    "radial-center",
    { x: 50, y: 75 }
  );

  close(updated.fillGradient.centerX, 50);
  close(updated.fillGradient.centerY, 75);
  close(updated.fillGradient.radius, 35);
});

test("dragging the radial radius updates its size", () => {
  const shape = makeShape({
    width: 200,
    height: 100,
    fillGradient: makeGradient("radial", {
      centerX: 50,
      centerY: 50,
      radius: 70,
    }),
  });
  const updated = updateShapeGradientFromHandle(
    shape,
    "radial-radius",
    { x: 200, y: 50 }
  );

  close(updated.fillGradient.radius, 50);
});

test("radial radius is capped at one hundred percent", () => {
  const shape = makeShape({
    width: 200,
    fillGradient: makeGradient("radial", {
      centerX: 50,
      centerY: 50,
      radius: 70,
    }),
  });
  const updated = updateShapeGradientFromHandle(
    shape,
    "radial-radius",
    { x: 400, y: 50 }
  );

  close(updated.fillGradient.radius, 100);
});

test("radial handles rotate with their object", () => {
  const shape = makeShape({
    rotation: 90,
    fillGradient: makeGradient("radial", {
      centerX: 50,
      centerY: 50,
      radius: 40,
    }),
  });
  const points = getGradientHandlePoints(shape);

  assert.equal(points.type, "radial");
  close(points.center.x, 50);
  close(points.center.y, 50);
  close(points.radius.x, 50);
  close(points.radius.y, 90);
});

test("dragging a rotated radial radius uses local coordinates", () => {
  const shape = makeShape({
    rotation: 90,
    fillGradient: makeGradient("radial", {
      centerX: 50,
      centerY: 50,
      radius: 40,
    }),
  });
  const updated = updateShapeGradientFromHandle(
    shape,
    "radial-radius",
    { x: 50, y: 90 }
  );

  close(updated.fillGradient.radius, 40);
});

test("a handle for the wrong gradient type leaves the shape unchanged", () => {
  const shape = makeShape();
  const updated = updateShapeGradientFromHandle(
    shape,
    "radial-center",
    { x: 20, y: 20 }
  );

  assert.equal(updated, shape);
});

test("shapes without a gradient have no gradient handles", () => {
  const shape = makeShape({ fillGradient: undefined });
  assert.equal(getGradientHandlePoints(shape), null);
});

test("freehand shapes do not expose gradient handles", () => {
  const shape = makeShape({ type: "freehand" });
  assert.equal(getGradientHandlePoints(shape), null);
});

test("a degenerate linear handle position does not corrupt its angle", () => {
  const shape = makeShape();
  const updated = updateShapeGradientFromHandle(
    shape,
    "linear-end",
    { x: 50, y: 50 }
  );

  assert.equal(updated, shape);
});

let failures = 0;
for (const item of tests) {
  try {
    item.callback();
    console.log(`✓ ${item.name}`);
  } catch (error) {
    failures += 1;
    console.error(`✗ ${item.name}`);
    console.error(error);
  }
}

console.log(`\n${tests.length - failures}/${tests.length} gradient handle tests passed.`);
if (failures > 0) process.exitCode = 1;
