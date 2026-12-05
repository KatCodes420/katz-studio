const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

function load(file) {
  const source = fs.readFileSync(file, "utf8");
  const code = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020
    }
  }).outputText;
  const module = { exports: {} };
  new Function("require", "module", "exports", code)(
    require, module, module.exports
  );
  return module.exports;
}

const root = path.resolve(__dirname, "..");
const interaction = load(path.join(root, "src/animation/interaction.ts"));
const snapping = load(path.join(root, "src/animation/snapping.ts"));
const start = { x: 100, y: 80, width: 200, height: 100, rotation: 0 };

const corner = interaction.calculateResizeTransform(
  start, 260, 145, "resize-corner"
);
assert.ok(Math.abs(corner.width / corner.height - 2) < 0.0001);
assert.equal(corner.x, start.x);
assert.equal(corner.y, start.y);
console.log("PASS: Corner resize preserves aspect ratio");

const right = interaction.calculateResizeTransform(
  start, 260, 120, "resize-right"
);
assert.equal(right.width, 260);
assert.equal(right.height, 100);
console.log("PASS: Right-side resize changes width only");

const bottom = interaction.calculateResizeTransform(
  start, 220, 145, "resize-bottom"
);
assert.equal(bottom.width, 200);
assert.equal(bottom.height, 145);
console.log("PASS: Bottom-side resize changes height only");

const left = interaction.calculateResizeTransform(
  start, -30, 50, "resize-left"
);
assert.equal(left.width, 230);
assert.equal(left.x + left.width, start.x + start.width);
console.log("PASS: Left-side resize keeps opposite edge anchored");

const top = interaction.calculateResizeTransform(
  start, 100, -20, "resize-top"
);
assert.equal(top.height, 120);
assert.equal(top.y + top.height, start.y + start.height);
console.log("PASS: Top-side resize keeps opposite edge anchored");

for (const angle of [0, 90, 180, -90, -180]) {
  assert.equal(snapping.snapRotationToRightAngle(angle + 2, 4), angle);
}
assert.equal(snapping.snapRotationToRightAngle(358, 4), 0);
assert.equal(snapping.snapRotationToRightAngle(270, 4), -90);
assert.equal(snapping.snapRotationToRightAngle(45, 4), 45);
console.log("PASS: Rotation snaps to canonical right angles");

const grid = snapping.snapAnimationPosition({
  object: { id: "moving", x: 114, y: 114, width: 40, height: 40, rotation: 0 },
  others: [],
  canvasWidth: 1200,
  canvasHeight: 800,
  tolerance: 8,
  gridSize: 40
});
assert.equal(grid.x, 120);
assert.equal(grid.y, 120);
console.log("PASS: Movement snaps to grid");

const aligned = snapping.snapAnimationPosition({
  object: { id: "moving", x: 296, y: 180, width: 100, height: 100, rotation: 0 },
  others: [{ id: "target", x: 310, y: 180, width: 80, height: 100, rotation: 0 }],
  canvasWidth: 1200,
  canvasHeight: 800,
  tolerance: 8,
  gridSize: 40
});
assert.equal(aligned.x, 300);
assert.equal(aligned.guides.vertical, 350);
console.log("PASS: Movement snaps to other object alignment");

console.log("8/8 interaction tests passed.");
