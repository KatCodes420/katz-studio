const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

const source = fs.readFileSync("src/animation/cels.ts", "utf8");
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
  createCelAnimation,
  createCelDrawing,
  createCelTrack,
  setCelDrawing,
  duplicateCelDrawing,
  removeCelDrawing,
  placeCelExposure,
  removeCelExposure,
  getCelExposureAtFrame,
  getCelDrawingAtFrame,
  getCelOnionSkinDrawings,
  normalizeCelAnimation,
  createCelMeshDeformer,
  normalizeCelMeshDeformer,
  deformCelPointWithMesh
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

function makeShape(id = "shape-1") {
  return {
    id,
    type: "freehand",
    x: 0,
    y: 0,
    width: 20,
    height: 20,
    fill: "none",
    stroke: "#222222",
    strokeWidth: 3,
    points: [
      { x: 1, y: 2, pressure: 0.5 },
      { x: 8, y: 9, pressure: 1 }
    ]
  };
}

test("A new 3x3 cel mesh has nine independent neutral control offsets", () => {
  const mesh = createCelMeshDeformer(3, 3);

  assert.equal(mesh.version, 1);
  assert.equal(mesh.columns, 3);
  assert.equal(mesh.rows, 3);
  assert.equal(mesh.offsets.length, 9);
  assert.ok(mesh.offsets.every(point => point.x === 0 && point.y === 0));
  assert.notEqual(mesh.offsets[0], mesh.offsets[1]);
});

test("A neutral cel mesh preserves drawing points", () => {
  const mesh = createCelMeshDeformer(3, 3);
  const point = { x: 245, y: 310 };

  assert.deepEqual(deformCelPointWithMesh(point, mesh), point);
});

test("Cel mesh interpolation applies a moved centre control point", () => {
  const mesh = createCelMeshDeformer(3, 3);
  mesh.offsets[4] = { x: 60, y: -40 };

  assert.deepEqual(
    deformCelPointWithMesh({ x: 600, y: 400 }, mesh),
    { x: 660, y: 360 }
  );
  assert.deepEqual(
    deformCelPointWithMesh({ x: 300, y: 400 }, mesh),
    { x: 330, y: 380 }
  );
});

test("Cel mesh normalization rejects malformed grids and clamps offsets", () => {
  assert.equal(normalizeCelMeshDeformer({
    version: 1,
    columns: 3,
    rows: 3,
    offsets: []
  }), undefined);

  const normalized = normalizeCelMeshDeformer({
    version: 1,
    columns: 3,
    rows: 3,
    offsets: Array.from({ length: 9 }, () => ({
      x: 99999,
      y: -99999
    }))
  });

  assert.ok(normalized);
  assert.equal(normalized.offsets[0].x, 1200);
  assert.equal(normalized.offsets[0].y, -1200);
});

test("Duplicating a cel drawing gives its mesh independent control offsets", () => {
  const mesh = createCelMeshDeformer(3, 3);
  mesh.offsets[4] = { x: 45, y: 20 };

  const source = createCelDrawing(
    "mesh-source",
    "Mesh source",
    [makeShape()],
    undefined,
    mesh
  );
  const track = setCelDrawing(createCelTrack("mesh-layer"), source);
  const duplicated = duplicateCelDrawing(
    track,
    "mesh-source",
    "mesh-copy"
  );
  const copy = duplicated.drawings.find(
    drawing => drawing.id === "mesh-copy"
  );

  assert.ok(copy?.meshDeformer);
  assert.deepEqual(copy.meshDeformer.offsets, source.meshDeformer.offsets);
  assert.notEqual(copy.meshDeformer, source.meshDeformer);
  assert.notEqual(copy.meshDeformer.offsets, source.meshDeformer.offsets);

  copy.meshDeformer.offsets[4].x = 100;
  assert.equal(source.meshDeformer.offsets[4].x, 45);
});

let splitId = 0;
const makeId = () => `split-${++splitId}`;

test("New cel animation has one visible, unlocked drawing track", () => {
  const animation = createCelAnimation("layer-a");
  assert.equal(animation.version, 1);
  assert.equal(animation.tracks.length, 1);
  assert.equal(animation.tracks[0].id, "layer-a");
  assert.equal(animation.tracks[0].visible, true);
  assert.equal(animation.tracks[0].locked, false);
  assert.equal(animation.tracks[0].opacity, 1);
});

test("Cel drawings retain vector artwork and stylus point data", () => {
  const drawing = createCelDrawing("drawing-a", "Key pose", [makeShape()]);
  assert.equal(drawing.name, "Key pose");
  assert.equal(drawing.shapes.length, 1);
  assert.equal(drawing.shapes[0].points[0].pressure, 0.5);
});

test("Adding a drawing does not mutate the source track", () => {
  const track = createCelTrack("layer-a");
  const next = setCelDrawing(track, createCelDrawing("drawing-a", "A"));

  assert.equal(track.drawings.length, 0);
  assert.equal(next.drawings.length, 1);
  assert.notEqual(track, next);
});

test("Replacing a drawing updates its source without changing exposures", () => {
  let track = createCelTrack("layer-a");
  track = setCelDrawing(track, createCelDrawing("drawing-a", "A"));
  track = placeCelExposure(track, {
    id: "exposure-a",
    startFrame: 0,
    duration: 4,
    drawingId: "drawing-a"
  }, 24, makeId);

  const next = setCelDrawing(
    track,
    createCelDrawing("drawing-a", "A revised", [makeShape()])
  );

  assert.equal(next.exposures[0].id, "exposure-a");
  assert.equal(next.drawings[0].name, "A revised");
  assert.equal(next.drawings[0].shapes.length, 1);
});

test("Exposure evaluation uses an inclusive start and exclusive end", () => {
  let track = createCelTrack("layer-a");
  track = setCelDrawing(track, createCelDrawing("drawing-a", "A"));
  track = placeCelExposure(track, {
    id: "exposure-a",
    startFrame: 3,
    duration: 4,
    drawingId: "drawing-a"
  }, 24, makeId);

  assert.equal(getCelExposureAtFrame(track, 2), null);
  assert.equal(getCelExposureAtFrame(track, 3).id, "exposure-a");
  assert.equal(getCelExposureAtFrame(track, 6).id, "exposure-a");
  assert.equal(getCelExposureAtFrame(track, 7), null);
  assert.equal(getCelDrawingAtFrame(track, 4).id, "drawing-a");
});

test("Held drawings remain visible throughout their exposure duration", () => {
  let track = createCelTrack("layer-a");
  track = setCelDrawing(track, createCelDrawing("drawing-a", "A"));
  track = placeCelExposure(track, {
    id: "exposure-a",
    startFrame: 0,
    duration: 3,
    drawingId: "drawing-a"
  }, 24, makeId);

  for (let frame = 0; frame < 3; frame++) {
    assert.equal(getCelDrawingAtFrame(track, frame).id, "drawing-a");
  }
  assert.equal(getCelDrawingAtFrame(track, 3), null);
});

test("Blank exposures explicitly hold an empty frame", () => {
  const track = placeCelExposure(
    createCelTrack("layer-a"),
    {
      id: "blank-a",
      startFrame: 5,
      duration: 2,
      drawingId: null
    },
    24,
    makeId
  );

  assert.equal(getCelExposureAtFrame(track, 5).drawingId, null);
  assert.equal(getCelDrawingAtFrame(track, 5), null);
});

test("Replacing an exposure splits and preserves both unaffected portions", () => {
  let track = createCelTrack("layer-a");
  track = setCelDrawing(track, createCelDrawing("drawing-a", "A"));
  track = setCelDrawing(track, createCelDrawing("drawing-b", "B"));

  track = placeCelExposure(track, {
    id: "original",
    startFrame: 0,
    duration: 8,
    drawingId: "drawing-a"
  }, 24, makeId);

  track = placeCelExposure(track, {
    id: "replacement",
    startFrame: 3,
    duration: 2,
    drawingId: "drawing-b"
  }, 24, makeId);

  assert.deepEqual(
    track.exposures.map(item => [
      item.startFrame,
      item.duration,
      item.drawingId
    ]),
    [
      [0, 3, "drawing-a"],
      [3, 2, "drawing-b"],
      [5, 3, "drawing-a"]
    ]
  );

  assert.equal(getCelDrawingAtFrame(track, 1).id, "drawing-a");
  assert.equal(getCelDrawingAtFrame(track, 3).id, "drawing-b");
  assert.equal(getCelDrawingAtFrame(track, 6).id, "drawing-a");
});

test("Adjacent exposures are allowed without overlapping", () => {
  let track = createCelTrack("layer-a");
  track = setCelDrawing(track, createCelDrawing("drawing-a", "A"));

  track = placeCelExposure(track, {
    id: "first",
    startFrame: 0,
    duration: 3,
    drawingId: "drawing-a"
  }, 24, makeId);

  track = placeCelExposure(track, {
    id: "second",
    startFrame: 3,
    duration: 3,
    drawingId: "drawing-a"
  }, 24, makeId);

  assert.equal(track.exposures.length, 2);
  assert.equal(track.exposures[0].startFrame + track.exposures[0].duration, 3);
  assert.equal(track.exposures[1].startFrame, 3);
});

test("Out-of-range and invalid exposures are rejected", () => {
  const track = createCelTrack("layer-a");

  const invalid = placeCelExposure(track, {
    id: "invalid",
    startFrame: 23,
    duration: 2,
    drawingId: null
  }, 24, makeId);

  assert.equal(invalid, track);

  const negative = placeCelExposure(track, {
    id: "negative",
    startFrame: -1,
    duration: 1,
    drawingId: null
  }, 24, makeId);

  assert.equal(negative, track);
});

test("Unknown drawing references cannot be exposed", () => {
  const track = placeCelExposure(
    createCelTrack("layer-a"),
    {
      id: "invalid",
      startFrame: 0,
      duration: 1,
      drawingId: "missing-drawing"
    },
    24,
    makeId
  );

  assert.equal(track.exposures.length, 0);
});

test("Duplicating a drawing gives it independent nested artwork", () => {
  let track = createCelTrack("layer-a");
  track = setCelDrawing(
    track,
    createCelDrawing("drawing-a", "A", [makeShape()])
  );

  const next = duplicateCelDrawing(track, "drawing-a", "drawing-b");
  const sourcePoint = next.drawings[0].shapes[0].points[0];
  const duplicatePoint = next.drawings[1].shapes[0].points[0];

  assert.notEqual(next.drawings[0].id, next.drawings[1].id);
  assert.notEqual(next.drawings[0].shapes, next.drawings[1].shapes);
  assert.notEqual(sourcePoint, duplicatePoint);

  duplicatePoint.x = 999;
  assert.equal(sourcePoint.x, 1);
});

test("Duplicating a weighted cel keeps independent nested skin weights", () => {
  const shape = makeShape("skinned-shape");
  shape.skinRigId = "rig-a";
  shape.points = shape.points.map(point => ({
    ...point,
    skinBindX: point.x,
    skinBindY: point.y,
    skinWeights: [{ boneId: "bone-a", weight: 1 }]
  }));

  let track = createCelTrack("layer-a");
  track = setCelDrawing(
    track,
    createCelDrawing("drawing-a", "Weighted", [shape])
  );

  const next = duplicateCelDrawing(track, "drawing-a", "drawing-b");
  const sourcePoint = next.drawings[0].shapes[0].points[0];
  const duplicatePoint = next.drawings[1].shapes[0].points[0];

  assert.equal(next.drawings[1].shapes[0].skinRigId, "rig-a");
  assert.deepEqual(duplicatePoint.skinWeights, [
    { boneId: "bone-a", weight: 1 }
  ]);
  assert.equal(duplicatePoint.skinBindX, sourcePoint.skinBindX);
  assert.notEqual(duplicatePoint.skinWeights, sourcePoint.skinWeights);
  assert.notEqual(duplicatePoint.skinWeights[0], sourcePoint.skinWeights[0]);

  duplicatePoint.skinWeights[0].weight = 0.25;
  assert.equal(sourcePoint.skinWeights[0].weight, 1);
});

test("Cel mesh offsets survive cel animation normalization", () => {
  const mesh = createCelMeshDeformer(3, 3);
  mesh.offsets[4] = { x: 42, y: -18 };

  let track = setCelDrawing(
    createCelTrack("mesh-layer"),
    createCelDrawing(
      "mesh-drawing",
      "Warped drawing",
      [makeShape()],
      undefined,
      mesh
    )
  );

  track = placeCelExposure(track, {
    id: "mesh-exposure",
    startFrame: 0,
    duration: 4,
    drawingId: "mesh-drawing"
  }, 24, makeId);

  const normalized = normalizeCelAnimation({
    version: 1,
    tracks: [track]
  }, 24);

  const restored = normalized.tracks[0].drawings[0];

  assert.deepEqual(restored.meshDeformer?.offsets[4], {
    x: 42,
    y: -18
  });
  assert.notEqual(restored.meshDeformer, mesh);
  assert.notEqual(restored.meshDeformer?.offsets, mesh.offsets);
});

test("Malformed cel mesh data is discarded without losing its drawing", () => {
  const normalized = normalizeCelAnimation({
    version: 1,
    tracks: [{
      id: "mesh-layer",
      name: "Mesh layer",
      visible: true,
      locked: false,
      opacity: 1,
      drawings: [{
        id: "mesh-drawing",
        name: "Valid artwork",
        shapes: [makeShape()],
        meshDeformer: {
          version: 1,
          columns: 3,
          rows: 3,
          offsets: []
        }
      }],
      exposures: [{
        id: "mesh-exposure",
        startFrame: 0,
        duration: 4,
        drawingId: "mesh-drawing"
      }]
    }]
  }, 24);

  const drawing = normalized.tracks[0].drawings[0];

  assert.equal(drawing.id, "mesh-drawing");
  assert.equal(drawing.shapes.length, 1);
  assert.equal(drawing.meshDeformer, undefined);
});

test("Removing a drawing makes its exposures blank instead of dangling", () => {
  let track = createCelTrack("layer-a");
  track = setCelDrawing(track, createCelDrawing("drawing-a", "A"));
  track = placeCelExposure(track, {
    id: "exposure-a",
    startFrame: 0,
    duration: 2,
    drawingId: "drawing-a"
  }, 24, makeId);

  track = removeCelDrawing(track, "drawing-a");

  assert.equal(track.drawings.length, 0);
  assert.equal(track.exposures[0].drawingId, null);
  assert.equal(getCelDrawingAtFrame(track, 0), null);
});

test("Removing an exposure does not remove its source drawing", () => {
  let track = createCelTrack("layer-a");
  track = setCelDrawing(track, createCelDrawing("drawing-a", "A"));
  track = placeCelExposure(track, {
    id: "exposure-a",
    startFrame: 0,
    duration: 2,
    drawingId: "drawing-a"
  }, 24, makeId);

  track = removeCelExposure(track, "exposure-a");

  assert.equal(track.exposures.length, 0);
  assert.equal(track.drawings.length, 1);
});

test("Malformed or overlapping saved exposures are safely normalized", () => {
  const normalized = normalizeCelAnimation({
    version: 1,
    tracks: [{
      id: "layer-a",
      drawings: [{
        id: "drawing-a",
        name: "A",
        shapes: [makeShape()]
      }],
      exposures: [
        { id: "first", startFrame: 0, duration: 4, drawingId: "drawing-a" },
        { id: "overlap", startFrame: 2, duration: 2, drawingId: "drawing-a" },
        { id: "missing", startFrame: 5, duration: 1, drawingId: "missing" },
        { id: "past-end", startFrame: 23, duration: 2, drawingId: "drawing-a" }
      ]
    }]
  }, 24);

  assert.equal(normalized.tracks.length, 1);
  assert.deepEqual(
    normalized.tracks[0].exposures.map(item => item.id),
    ["first"]
  );
  assert.equal(normalized.tracks[0].drawings[0].shapes.length, 1);
});

test("Legacy projects without cel data receive an empty compatible track", () => {
  const normalized = normalizeCelAnimation(undefined, 48);

  assert.equal(normalized.version, 1);
  assert.equal(normalized.tracks.length, 1);
  assert.equal(normalized.tracks[0].visible, true);
  assert.equal(normalized.tracks[0].drawings.length, 0);
  assert.equal(normalized.tracks[0].exposures.length, 0);
});

test("Duplicate track IDs and unsupported versions fall back safely", () => {
  const invalid = normalizeCelAnimation({
    version: 99,
    tracks: []
  }, 24);

  assert.equal(invalid.version, 1);
  assert.equal(invalid.tracks.length, 1);
});

test("Exposure lookup rejects invalid frame values", () => {
  const track = createCelTrack("layer-a");
  assert.equal(getCelExposureAtFrame(track, -1), null);
  assert.equal(getCelExposureAtFrame(track, 0.5), null);
  assert.equal(getCelExposureAtFrame(track, Number.NaN), null);
});

test("Onion skin uses neighboring exposure blocks across held drawings", () => {
  let track = createCelTrack("layer-a");

  track = setCelDrawing(track, createCelDrawing("drawing-a", "A", [makeShape("a")]));
  track = setCelDrawing(track, createCelDrawing("drawing-b", "B", [makeShape("b")]));
  track = setCelDrawing(track, createCelDrawing("drawing-c", "C", [makeShape("c")]));

  track = placeCelExposure(track, {
    id: "exposure-a",
    startFrame: 0,
    duration: 4,
    drawingId: "drawing-a"
  }, 12, makeId);
  track = placeCelExposure(track, {
    id: "exposure-b",
    startFrame: 4,
    duration: 3,
    drawingId: "drawing-b"
  }, 12, makeId);
  track = placeCelExposure(track, {
    id: "exposure-c",
    startFrame: 7,
    duration: 2,
    drawingId: "drawing-c"
  }, 12, makeId);

  const firstHeldFrame = getCelOnionSkinDrawings(track, 4);
  const lastHeldFrame = getCelOnionSkinDrawings(track, 6);

  assert.equal(firstHeldFrame.previous?.id, "drawing-a");
  assert.equal(firstHeldFrame.next?.id, "drawing-c");
  assert.equal(lastHeldFrame.previous?.id, "drawing-a");
  assert.equal(lastHeldFrame.next?.id, "drawing-c");
});

test("Blank neighboring exposures stop onion skin instead of skipping ahead", () => {
  let track = createCelTrack("layer-a");
  track = setCelDrawing(track, createCelDrawing("drawing-a", "A", [makeShape()]));
  track = setCelDrawing(track, createCelDrawing("drawing-b", "B", [makeShape()]));

  track = placeCelExposure(track, {
    id: "blank-before",
    startFrame: 0,
    duration: 2,
    drawingId: null
  }, 8, makeId);
  track = placeCelExposure(track, {
    id: "current",
    startFrame: 2,
    duration: 2,
    drawingId: "drawing-a"
  }, 8, makeId);
  track = placeCelExposure(track, {
    id: "blank-after",
    startFrame: 4,
    duration: 2,
    drawingId: null
  }, 8, makeId);
  track = placeCelExposure(track, {
    id: "later-drawing",
    startFrame: 6,
    duration: 2,
    drawingId: "drawing-b"
  }, 8, makeId);

  const neighbors = getCelOnionSkinDrawings(track, 2);

  assert.equal(neighbors.previous, null);
  assert.equal(neighbors.next, null);
});

test("First and last exposure blocks provide one-sided onion ghosts", () => {
  let track = createCelTrack("layer-a");
  track = setCelDrawing(track, createCelDrawing("drawing-a", "A", [makeShape()]));
  track = setCelDrawing(track, createCelDrawing("drawing-b", "B", [makeShape()]));

  track = placeCelExposure(track, {
    id: "first",
    startFrame: 0,
    duration: 2,
    drawingId: "drawing-a"
  }, 4, makeId);
  track = placeCelExposure(track, {
    id: "last",
    startFrame: 2,
    duration: 2,
    drawingId: "drawing-b"
  }, 4, makeId);

  const first = getCelOnionSkinDrawings(track, 0);
  const last = getCelOnionSkinDrawings(track, 3);

  assert.equal(first.previous, null);
  assert.equal(first.next?.id, "drawing-b");
  assert.equal(last.previous?.id, "drawing-a");
  assert.equal(last.next, null);
});

test("Frames outside every exposure have no onion-skin neighbors", () => {
  let track = createCelTrack("layer-a");
  track = setCelDrawing(track, createCelDrawing("drawing-a", "A", [makeShape()]));

  track = placeCelExposure(track, {
    id: "first",
    startFrame: 0,
    duration: 2,
    drawingId: "drawing-a"
  }, 6, makeId);
  track = placeCelExposure(track, {
    id: "later",
    startFrame: 3,
    duration: 1,
    drawingId: "drawing-a"
  }, 6, makeId);

  const neighbors = getCelOnionSkinDrawings(track, 2);

  assert.equal(neighbors.previous, null);
  assert.equal(neighbors.next, null);
});

console.log(`\n${passed}/${passed + failures.length} cel animation tests passed.`);

if (failures.length) {
  process.exitCode = 1;
} else {
  console.log("SUCCESS: Animation cel model tests passed.");
}
