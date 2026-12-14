const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

const source = fs.readFileSync("src/animation/production.ts", "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022
  }
}).outputText;

const moduleInstance = { exports: {} };
new Function("module", "exports", compiled)(
  moduleInstance,
  moduleInstance.exports
);

const {
  createAnimeProduction,
  createStoryboardShot,
  createDrawingProduction,
  getDrawingProduction,
  createSecondKeyDrawingProduction,
  createCleanupDrawingProduction,
  normalizeAnimeProduction,
  setStoryboardShot,
  removeStoryboardShot,
  linkDrawingToStoryboardShot,
  setDrawingProduction,
  removeDrawingProduction,
  getTimingChartPositions,
  getInbetweenFramePositions
} = moduleInstance.exports;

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

test("New anime production project starts with empty storyboard and drawing annotations", () => {
  const production = createAnimeProduction();
  assert.equal(production.version, 1);
  assert.deepEqual(production.storyboard, []);
  assert.deepEqual(production.drawings, []);
});

test("Storyboard shots retain frame ranges and descriptions", () => {
  const shot = createStoryboardShot("shot-a", "Opening", 12, 24);
  shot.description = "A wide establishing shot";

  assert.equal(shot.startFrame, 12);
  assert.equal(shot.duration, 24);
  assert.equal(shot.description, "A wide establishing shot");
  assert.deepEqual(shot.drawingIds, []);
});

test("Storyboard shots are added and updated immutably", () => {
  const base = createAnimeProduction();
  const shot = createStoryboardShot("shot-a", "Opening", 0, 12);
  const first = setStoryboardShot(base, shot, 120);
  const updated = setStoryboardShot(first, { ...shot, title: "Opening wide" }, 120);

  assert.equal(base.storyboard.length, 0);
  assert.equal(first.storyboard[0].title, "Opening");
  assert.equal(updated.storyboard[0].title, "Opening wide");
});

test("Storyboard frame ranges are clamped to the project", () => {
  const production = createAnimeProduction();
  const shot = createStoryboardShot("shot-a", "End", 9, 20);
  const next = setStoryboardShot(production, shot, 12);

  assert.equal(next.storyboard[0].startFrame, 9);
  assert.equal(next.storyboard[0].duration, 3);
});

test("Invalid storyboard IDs and frame values are rejected", () => {
  const production = createAnimeProduction();
  const invalid = createStoryboardShot(" ", "Bad", -1, 0);
  const next = setStoryboardShot(production, invalid, 12);

  assert.equal(next.storyboard.length, 0);
});

test("Storyboard shots can be deleted without modifying drawings", () => {
  let production = createAnimeProduction();
  const shot = createStoryboardShot("shot-a", "Opening", 0, 12);
  production = setStoryboardShot(production, shot, 24);
  production = setDrawingProduction(production, createDrawingProduction("drawing-a"));

  const next = removeStoryboardShot(production, "shot-a");

  assert.equal(next.storyboard.length, 0);
  assert.equal(next.drawings.length, 1);
});

test("Storyboard drawing links are unique and require a valid drawing", () => {
  let production = createAnimeProduction();
  production = setStoryboardShot(
    production,
    createStoryboardShot("shot-a", "Opening", 0, 12),
    24
  );
  production = setDrawingProduction(production, createDrawingProduction("drawing-a"));

  production = linkDrawingToStoryboardShot(production, "shot-a", "missing");
  assert.deepEqual(production.storyboard[0].drawingIds, []);

  production = linkDrawingToStoryboardShot(production, "shot-a", "drawing-a");
  production = linkDrawingToStoryboardShot(production, "shot-a", "drawing-a");

  assert.deepEqual(production.storyboard[0].drawingIds, ["drawing-a"]);
});

test("Drawing production defaults to Genga key-pose work", () => {
  const drawing = createDrawingProduction("drawing-a");

  assert.equal(drawing.stage, "genga");
  assert.equal(drawing.poseRole, "key");
  assert.equal(drawing.timingChart.spacing, "even");
  assert.equal(drawing.timingChart.inbetweenCount, 2);
});

test("Drawing production metadata can be updated immutably", () => {
  const base = createAnimeProduction();
  const drawing = {
    ...createDrawingProduction("drawing-a"),
    stage: "layout",
    poseRole: "breakdown",
    notes: "Establish character proportions"
  };

  const next = setDrawingProduction(base, drawing);

  assert.equal(base.drawings.length, 0);
  assert.equal(next.drawings[0].stage, "layout");
  assert.equal(next.drawings[0].poseRole, "breakdown");
  assert.equal(next.drawings[0].notes, "Establish character proportions");
});


test("Second-key revision inherits timing and pose metadata with independent lineage", () => {
  let production = createAnimeProduction();
  const source = {
    ...createDrawingProduction("genga-a"),
    poseRole: "extreme",
    notes: "Preserve the silhouette",
    timingChart: { spacing: "ease-out", inbetweenCount: 4 }
  };
  production = setDrawingProduction(production, source);

  const revision = createSecondKeyDrawingProduction(
    production,
    "genga-a",
    "second-key-a"
  );

  assert.ok(revision);
  assert.equal(revision.stage, "second-key");
  assert.equal(revision.poseRole, "extreme");
  assert.equal(revision.sourceDrawingId, "genga-a");
  assert.equal(revision.notes, "Preserve the silhouette");
  assert.deepEqual(revision.timingChart, source.timingChart);
  assert.notEqual(revision.timingChart, source.timingChart);

  const next = setDrawingProduction(production, revision);
  assert.equal(next.drawings.length, 2);
  assert.equal(next.drawings[0].stage, "genga");
  assert.equal(next.drawings[1].sourceDrawingId, "genga-a");
});

test("Second-key revision rejects missing sources and duplicate drawing IDs", () => {
  let production = createAnimeProduction();
  production = setDrawingProduction(
    production,
    createDrawingProduction("genga-a")
  );

  assert.equal(
    createSecondKeyDrawingProduction(production, "missing", "revision"),
    null
  );
  assert.equal(
    createSecondKeyDrawingProduction(production, "genga-a", "genga-a"),
    null
  );

  const revision = createSecondKeyDrawingProduction(
    production,
    "genga-a",
    "revision-a"
  );
  production = setDrawingProduction(production, revision);

  assert.equal(
    createSecondKeyDrawingProduction(production, "genga-a", "revision-a"),
    null
  );
});

test("Cleanup drawings inherit Douga pose and timing annotations with independent lineage", () => {
  let production = createAnimeProduction();
  const douga = {
    ...createDrawingProduction("douga-a"),
    stage: "douga",
    poseRole: "in-between",
    notes: "Refine the line weight and silhouette",
    timingChart: { spacing: "ease-in-out", inbetweenCount: 3 }
  };

  production = setDrawingProduction(production, douga);

  const cleanup = createCleanupDrawingProduction(
    production,
    "douga-a",
    "cleanup-a"
  );

  assert.ok(cleanup);
  assert.equal(cleanup.stage, "cleanup");
  assert.equal(cleanup.sourceDrawingId, "douga-a");
  assert.equal(cleanup.poseRole, "in-between");
  assert.equal(cleanup.notes, douga.notes);
  assert.deepEqual(cleanup.timingChart, douga.timingChart);
  assert.notEqual(cleanup.timingChart, douga.timingChart);

  const next = setDrawingProduction(production, cleanup);
  assert.equal(next.drawings.length, 2);
  assert.equal(next.drawings[0].stage, "douga");
  assert.equal(next.drawings[1].stage, "cleanup");
  assert.equal(next.drawings[1].sourceDrawingId, "douga-a");
});

test("Cleanup revisions preserve their immediate second-key source lineage", () => {
  let production = createAnimeProduction();
  production = setDrawingProduction(
    production,
    createDrawingProduction("genga-a")
  );

  const secondKey = createSecondKeyDrawingProduction(
    production,
    "genga-a",
    "second-key-a"
  );
  assert.ok(secondKey);
  production = setDrawingProduction(production, secondKey);

  const cleanup = createCleanupDrawingProduction(
    production,
    "second-key-a",
    "cleanup-a"
  );

  assert.ok(cleanup);
  assert.equal(cleanup.stage, "cleanup");
  assert.equal(cleanup.sourceDrawingId, "second-key-a");

  production = setDrawingProduction(production, cleanup);

  assert.equal(
    production.drawings.find(item => item.drawingId === "second-key-a").sourceDrawingId,
    "genga-a"
  );
  assert.equal(
    production.drawings.find(item => item.drawingId === "cleanup-a").sourceDrawingId,
    "second-key-a"
  );
});

test("Cleanup creation rejects missing sources and duplicate drawing IDs", () => {
  let production = createAnimeProduction();
  production = setDrawingProduction(
    production,
    createDrawingProduction("source-a")
  );

  assert.equal(
    createCleanupDrawingProduction(production, "missing", "cleanup-a"),
    null
  );
  assert.equal(
    createCleanupDrawingProduction(production, "source-a", "source-a"),
    null
  );

  const cleanup = createCleanupDrawingProduction(
    production,
    "source-a",
    "cleanup-a"
  );
  assert.ok(cleanup);
  production = setDrawingProduction(production, cleanup);

  assert.equal(
    createCleanupDrawingProduction(production, "source-a", "cleanup-a"),
    null
  );
});

test("Lineage normalization validates sources and deletion detaches revisions safely", () => {
  const normalized = normalizeAnimeProduction({
    version: 1,
    storyboard: [],
    drawings: [{
      ...createDrawingProduction("revision-a"),
      sourceDrawingId: "source-a",
      stage: "second-key"
    }, {
      ...createDrawingProduction("revision-b"),
      sourceDrawingId: "missing"
    }]
  }, ["source-a", "revision-a", "revision-b"], 24);

  assert.equal(
    normalized.drawings.find(item => item.drawingId === "revision-a").sourceDrawingId,
    "source-a"
  );
  assert.equal(
    normalized.drawings.find(item => item.drawingId === "revision-b").sourceDrawingId,
    null
  );

  const afterDelete = removeDrawingProduction(normalized, "source-a");
  const survivingRevision = afterDelete.drawings.find(
    item => item.drawingId === "revision-a"
  );

  assert.ok(survivingRevision);
  assert.equal(survivingRevision.sourceDrawingId, null);
});

test("Removing a drawing also removes storyboard links", () => {
  let production = createAnimeProduction();
  production = setStoryboardShot(
    production,
    createStoryboardShot("shot-a", "Opening", 0, 12),
    24
  );
  production = setDrawingProduction(production, createDrawingProduction("drawing-a"));
  production = linkDrawingToStoryboardShot(production, "shot-a", "drawing-a");

  const next = removeDrawingProduction(production, "drawing-a");

  assert.equal(next.drawings.length, 0);
  assert.deepEqual(next.storyboard[0].drawingIds, []);
});

test("Legacy or missing production metadata creates safe drawing defaults", () => {
  const normalized = normalizeAnimeProduction(undefined, ["drawing-a", "drawing-b"], 48);

  assert.equal(normalized.version, 1);
  assert.equal(normalized.storyboard.length, 0);
  assert.deepEqual(
    normalized.drawings.map(item => item.drawingId),
    ["drawing-a", "drawing-b"]
  );
});

test("Normalization discards annotations for deleted drawings", () => {
  const normalized = normalizeAnimeProduction({
    version: 1,
    storyboard: [{
      id: "shot-a",
      title: "Opening",
      startFrame: 0,
      duration: 12,
      drawingIds: ["valid", "deleted"]
    }],
    drawings: [
      { ...createDrawingProduction("valid"), stage: "layout" },
      createDrawingProduction("deleted")
    ]
  }, ["valid"], 24);

  assert.equal(normalized.drawings.length, 1);
  assert.equal(normalized.storyboard[0].drawingIds.length, 1);
  assert.equal(normalized.storyboard[0].drawingIds[0], "valid");
});

test("Normalization rejects duplicate storyboard and drawing IDs", () => {
  const shot = createStoryboardShot("shot-a", "Opening", 0, 4);
  const drawing = createDrawingProduction("drawing-a");

  const normalized = normalizeAnimeProduction({
    version: 1,
    storyboard: [shot, { ...shot, title: "Duplicate" }],
    drawings: [drawing, drawing]
  }, ["drawing-a"], 12);

  assert.equal(normalized.storyboard.length, 1);
  assert.equal(normalized.drawings.length, 1);
});


test("In-between planner maps even timing marks to free frames", () => {
  assert.deepEqual(
    getInbetweenFramePositions(
      1,
      6,
      { spacing: "even", inbetweenCount: 3 }
    ),
    [2, 3, 5]
  );
});

test("In-between planner skips occupied exposure frames without overwriting them", () => {
  assert.deepEqual(
    getInbetweenFramePositions(
      1,
      7,
      { spacing: "even", inbetweenCount: 3 },
      [2, 4, 6]
    ),
    [3, 5]
  );
});

test("In-between planner reduces its count when the gap has fewer free frames", () => {
  const frames = getInbetweenFramePositions(
    0,
    5,
    { spacing: "even", inbetweenCount: 8 },
    [2, 3]
  );

  assert.deepEqual(frames, [1, 4]);
  assert.equal(new Set(frames).size, frames.length);
});

test("In-between planner returns no frames for adjacent keys or a fully occupied gap", () => {
  assert.deepEqual(
    getInbetweenFramePositions(
      0,
      1,
      { spacing: "even", inbetweenCount: 2 }
    ),
    []
  );
  assert.deepEqual(
    getInbetweenFramePositions(
      0,
      4,
      { spacing: "even", inbetweenCount: 2 },
      [1, 2, 3]
    ),
    []
  );
});

test("In-between planner respects the selected timing curve", () => {
  const even = getInbetweenFramePositions(
    0,
    10,
    { spacing: "even", inbetweenCount: 2 }
  );
  const easeIn = getInbetweenFramePositions(
    0,
    10,
    { spacing: "ease-in", inbetweenCount: 2 }
  );
  const hold = getInbetweenFramePositions(
    0,
    10,
    { spacing: "hold", inbetweenCount: 2 }
  );

  assert.deepEqual(even, [3, 7]);
  assert.deepEqual(easeIn, [1, 4]);
  assert.deepEqual(hold, [8, 9]);
});

test("Timing charts generate evenly spaced in-betweens", () => {
  assert.deepEqual(
    getTimingChartPositions({ spacing: "even", inbetweenCount: 3 }),
    [0.25, 0.5, 0.75]
  );
});

test("Ease-in and ease-out charts produce different spacing patterns", () => {
  const easeIn = getTimingChartPositions({ spacing: "ease-in", inbetweenCount: 3 });
  const easeOut = getTimingChartPositions({ spacing: "ease-out", inbetweenCount: 3 });

  assert.deepEqual(easeIn, [0.0625, 0.25, 0.5625]);
  assert.deepEqual(easeOut, [0.4375, 0.75, 0.9375]);
});

test("Ease-in-out chart is symmetric around the middle", () => {
  const positions = getTimingChartPositions({
    spacing: "ease-in-out",
    inbetweenCount: 4
  });

  assert.equal(positions.length, 4);
  assert.ok(Math.abs(positions[0] - (1 - positions[3])) < 0.00001);
  assert.ok(Math.abs(positions[1] - (1 - positions[2])) < 0.00001);
});

test("Hold timing clusters in-betweens near the next key pose", () => {
  const positions = getTimingChartPositions({ spacing: "hold", inbetweenCount: 3 });

  assert.equal(positions.length, 3);
  assert.ok(positions[0] > 0.7);
  assert.ok(positions[2] < 1);
});

test("Timing chart count is bounded and zero in-betweens is supported", () => {
  assert.deepEqual(
    getTimingChartPositions({ spacing: "even", inbetweenCount: 0 }),
    []
  );
  assert.equal(
    getTimingChartPositions({ spacing: "even", inbetweenCount: 100 }).length,
    8
  );
});

test("Invalid timing chart values safely normalize to defaults", () => {
  const normalized = normalizeAnimeProduction({
    version: 1,
    storyboard: [],
    drawings: [{
      drawingId: "drawing-a",
      stage: "unknown",
      poseRole: "unknown",
      timingChart: { spacing: "unknown", inbetweenCount: 99 }
    }]
  }, ["drawing-a"], 24);

  assert.equal(normalized.drawings[0].stage, "genga");
  assert.equal(normalized.drawings[0].poseRole, "key");
  assert.equal(normalized.drawings[0].timingChart.spacing, "even");
  assert.equal(normalized.drawings[0].timingChart.inbetweenCount, 8);
});

test("Storyboard and drawing notes are length-limited", () => {
  const normalized = normalizeAnimeProduction({
    version: 1,
    storyboard: [{
      id: "shot-a",
      title: "x".repeat(300),
      description: "d".repeat(5000),
      startFrame: 0,
      duration: 4,
      drawingIds: []
    }],
    drawings: [{
      ...createDrawingProduction("drawing-a"),
      notes: "n".repeat(5000)
    }]
  }, ["drawing-a"], 24);

  assert.equal(normalized.storyboard[0].title.length, 160);
  assert.equal(normalized.storyboard[0].description.length, 4000);
  assert.equal(normalized.drawings[0].notes.length, 4000);
});

console.log(`\n${passed}/31 anime production tests passed.`);

if (failures.length) {
  process.exitCode = 1;
} else {
  console.log("SUCCESS: Anime production model tests passed.");
}
