const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

const source = fs.readFileSync("src/animation/smears.ts", "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022
  }
}).outputText;

const instance = { exports: {} };
new Function("module", "exports", compiled)(instance, instance.exports);

const {
  createSmearFrameLibrary,
  createSmearFrameRecord,
  addSmearFrameRecord,
  normalizeSmearFrameLibrary,
  buildSmearShapes
} = instance.exports;

let passed = 0;
const failures = [];

function test(name, callback) {
  try {
    callback();
    passed++;
    console.log(`PASS ${passed}: ${name}`);
  } catch (error) {
    failures.push({ name, error });
    console.error(`FAIL: ${name}`);
    console.error(error);
  }
}

function makeShape(id, x, y, fill = "#cc3344") {
  return {
    id,
    type: "rect",
    x,
    y,
    width: 100,
    height: 80,
    fill,
    stroke: "#222222",
    strokeWidth: 3
  };
}

test("New smear library starts empty and versioned", () => {
  assert.deepEqual(createSmearFrameLibrary(), { version: 1, frames: [] });
});

test("Smear metadata records source, destination and exposure frame", () => {
  const record = createSmearFrameRecord("s1", "smear1", "source", "target", 4, 1);
  assert.deepEqual(record, {
    id: "s1",
    drawingId: "smear1",
    sourceDrawingId: "source",
    targetDrawingId: "target",
    frame: 4,
    strength: 1
  });
});

test("Invalid smear identities and frame indices are rejected", () => {
  assert.equal(createSmearFrameRecord("", "smear", "a", "b", 1), null);
  assert.equal(createSmearFrameRecord("s", "a", "a", "b", 1), null);
  assert.equal(createSmearFrameRecord("s", "c", "a", "a", 1), null);
  assert.equal(createSmearFrameRecord("s", "c", "a", "b", -1), null);
  assert.equal(createSmearFrameRecord("s", "c", "a", "b", 1.5), null);
});

test("Smear strength is bounded to safe limits", () => {
  assert.equal(
    createSmearFrameRecord("s1", "c", "a", "b", 0, 0).strength,
    0.25
  );
  assert.equal(
    createSmearFrameRecord("s2", "d", "a", "b", 0, 20).strength,
    2
  );
  assert.equal(
    createSmearFrameRecord("s3", "e", "a", "b", 0, NaN).strength,
    1
  );
});

test("Adding smear metadata is immutable and rejects duplicate drawings", () => {
  const library = createSmearFrameLibrary();
  const first = createSmearFrameRecord("s1", "smear1", "a", "b", 2);
  const second = createSmearFrameRecord("s2", "smear1", "a", "b", 3);

  const updated = addSmearFrameRecord(library, first);

  assert.equal(library.frames.length, 0);
  assert.equal(updated.frames.length, 1);
  assert.equal(addSmearFrameRecord(updated, second), updated);
});

test("Legacy projects receive an empty smear library", () => {
  assert.deepEqual(
    normalizeSmearFrameLibrary(undefined, ["a", "b"], 8),
    createSmearFrameLibrary()
  );
});

test("Smear normalization preserves valid drawing links", () => {
  const normalized = normalizeSmearFrameLibrary({
    version: 1,
    frames: [{
      id: "smear-record",
      drawingId: "smear",
      sourceDrawingId: "source",
      targetDrawingId: "target",
      frame: 3,
      strength: 1.4
    }]
  }, ["smear", "source", "target"], 8);

  assert.equal(normalized.frames.length, 1);
  assert.equal(normalized.frames[0].frame, 3);
  assert.equal(normalized.frames[0].strength, 1.4);
});

test("Smear normalization removes dangling links, duplicates and invalid frames", () => {
  const normalized = normalizeSmearFrameLibrary({
    version: 1,
    frames: [
      {
        id: "good",
        drawingId: "smear",
        sourceDrawingId: "source",
        targetDrawingId: "target",
        frame: 2,
        strength: 1
      },
      {
        id: "missing",
        drawingId: "unknown",
        sourceDrawingId: "source",
        targetDrawingId: "target",
        frame: 2
      },
      {
        id: "late",
        drawingId: "late-smear",
        sourceDrawingId: "source",
        targetDrawingId: "target",
        frame: 8
      },
      {
        id: "duplicate",
        drawingId: "smear",
        sourceDrawingId: "source",
        targetDrawingId: "target",
        frame: 3
      }
    ]
  }, ["smear", "source", "target", "late-smear"], 8);

  assert.equal(normalized.frames.length, 1);
  assert.equal(normalized.frames[0].id, "good");
});

test("One moving shape generates three editable vector smear streaks", () => {
  let id = 0;
  const shapes = buildSmearShapes(
    [makeShape("source-shape", 100, 120)],
    [makeShape("target-shape", 300, 120)],
    1,
    () => `streak-${++id}`
  );

  assert.equal(shapes.length, 3);
  assert.ok(shapes.every(shape => shape.type === "freehand"));
  assert.ok(shapes.every(shape => shape.points.length === 2));
  assert.ok(shapes.every(shape => shape.stroke === "#cc3344"));
  assert.ok(shapes.every(shape => shape.strokeWidth > 0));
});

test("Smear streaks follow reverse travel direction", () => {
  let id = 0;
  const shapes = buildSmearShapes(
    [makeShape("source", 300, 120)],
    [makeShape("target", 100, 120)],
    1,
    () => `reverse-${++id}`
  );

  assert.equal(shapes.length, 3);

  const trail = shapes[1];
  const startX = trail.x + trail.points[0].x * trail.width;
  const endX = trail.x + trail.points[1].x * trail.width;
  assert.ok(endX < startX);
});

test("Multiple moving shape pairs generate independent streak groups", () => {
  let id = 0;
  const source = [
    makeShape("source-a", 100, 100, "#ff0000"),
    makeShape("source-b", 100, 300, "#00aa00")
  ];
  const target = [
    makeShape("target-a", 220, 100),
    makeShape("target-b", 260, 300)
  ];

  const shapes = buildSmearShapes(source, target, 1, () => `multi-${++id}`);

  assert.equal(shapes.length, 6);
  assert.equal(shapes[0].stroke, "#ff0000");
  assert.equal(shapes[3].stroke, "#00aa00");
});

test("Shapes without positional movement do not produce artificial smears", () => {
  let id = 0;
  const shape = makeShape("stationary", 100, 120);
  const shapes = buildSmearShapes(
    [shape],
    [{ ...shape, id: "stationary-copy" }],
    1,
    () => `none-${++id}`
  );

  assert.deepEqual(shapes, []);
});

test("Higher smear strength increases generated streak width", () => {
  let id = 0;
  const source = [makeShape("source", 100, 100)];
  const target = [makeShape("target", 250, 100)];

  const low = buildSmearShapes(source, target, 0.5, () => `low-${++id}`);
  const high = buildSmearShapes(source, target, 1.5, () => `high-${++id}`);

  assert.ok(high[1].strokeWidth > low[1].strokeWidth);
});

test("Smear generation never mutates the source or destination artwork", () => {
  let id = 0;
  const source = [makeShape("source", 100, 100)];
  const target = [makeShape("target", 250, 100)];
  const beforeSource = JSON.stringify(source);
  const beforeTarget = JSON.stringify(target);

  buildSmearShapes(source, target, 1, () => `immutable-${++id}`);

  assert.equal(JSON.stringify(source), beforeSource);
  assert.equal(JSON.stringify(target), beforeTarget);
});

console.log(`\n${passed}/14 smear frame tests passed.`);

if (failures.length) {
  process.exitCode = 1;
} else {
  console.log("SUCCESS: Smear frame model tests passed.");
}
