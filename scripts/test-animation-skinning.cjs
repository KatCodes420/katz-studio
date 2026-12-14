const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

const source = fs.readFileSync("src/animation/skinning.ts", "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022
  }
}).outputText;

const instance = { exports: {} };
new Function("module", "exports", compiled)(instance, instance.exports);

const {
  normalizePointSkinWeights,
  autoWeightPointToBones,
  deformPointWithBoneWeights,
  paintPointSkinWeight,
  setPointSkinBoneWeight,
  smoothPointSkinWeights,
  mirrorPointSkinWeights,
  transferPointSkinWeights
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

function bone(id, startX, startY, endX, endY, tx = 0, ty = 0) {
  return {
    boneId: id,
    startX, startY, endX, endY,
    worldPivotX: tx,
    worldPivotY: ty,
    matrixA: 1,
    matrixB: 0,
    matrixC: 0,
    matrixD: 1,
    posePivotX: 0,
    posePivotY: 0
  };
}

test("Weight normalization removes invalid entries and unknown bones", () => {
  const weights = normalizePointSkinWeights([
    { boneId: "arm", weight: 2 },
    { boneId: "leg", weight: 1 },
    { boneId: "arm", weight: 1 },
    { boneId: "missing", weight: 8 },
    { boneId: "bad", weight: -1 },
    { boneId: "nan", weight: Number.NaN }
  ], ["arm", "leg"]);

  assert.deepEqual(weights.map(item => item.boneId), ["arm", "leg"]);
  assert.ok(Math.abs(weights.reduce((sum, item) => sum + item.weight, 0) - 1) < 1e-10);
  assert.ok(weights[0].weight > weights[1].weight);
});

test("Weight normalization caps influences at four", () => {
  const ids = ["a", "b", "c", "d", "e"];
  const weights = normalizePointSkinWeights(
    ids.map(boneId => ({ boneId, weight: 1 })),
    ids
  );

  assert.equal(weights.length, 4);
  assert.ok(Math.abs(weights.reduce((sum, item) => sum + item.weight, 0) - 1) < 1e-10);
});

test("Automatic weighting selects the four nearest bone segments", () => {
  const bones = [
    bone("near-1", 0, 0, 100, 0),
    bone("near-2", 0, 10, 100, 10),
    bone("near-3", 0, 20, 100, 20),
    bone("near-4", 0, 30, 100, 30),
    bone("far", 0, 200, 100, 200)
  ];
  const weights = autoWeightPointToBones(50, 8, bones);

  assert.equal(weights.length, 4);
  assert.ok(!weights.some(item => item.boneId === "far"));
  assert.ok(Math.abs(weights.reduce((sum, item) => sum + item.weight, 0) - 1) < 1e-10);
});

test("Painting adds a selected bone influence and redistributes existing weights", () => {
  const original = [
    { boneId: "arm", weight: 1 }
  ];
  const result = paintPointSkinWeight(
    original,
    "hand",
    0.5,
    "add",
    ["arm", "hand"]
  );

  assert.ok(Math.abs(result.find(item => item.boneId === "hand").weight - 0.5) < 1e-10);
  assert.ok(Math.abs(result.find(item => item.boneId === "arm").weight - 0.5) < 1e-10);
  assert.deepEqual(original, [{ boneId: "arm", weight: 1 }]);
});

test("Painting removes selected influence while preserving other bones", () => {
  const result = paintPointSkinWeight([
    { boneId: "arm", weight: 0.6 },
    { boneId: "hand", weight: 0.4 }
  ], "arm", 0.5, "remove", ["arm", "hand"]);

  assert.ok(Math.abs(result.find(item => item.boneId === "arm").weight - 3 / 7) < 1e-10);
  assert.ok(Math.abs(result.find(item => item.boneId === "hand").weight - 4 / 7) < 1e-10);
});

test("Erasing the only bone influence returns an unweighted point", () => {
  assert.deepEqual(
    paintPointSkinWeight(
      [{ boneId: "arm", weight: 1 }],
      "arm",
      1,
      "remove",
      ["arm"]
    ),
    []
  );
});

test("Painting preserves the selected bone and caps influences at four", () => {
  const result = paintPointSkinWeight(
    ["a", "b", "c", "d"].map(boneId => ({ boneId, weight: 0.25 })),
    "e",
    0.3,
    "add",
    ["a", "b", "c", "d", "e"]
  );

  assert.equal(result.length, 4);
  assert.ok(result.some(item => item.boneId === "e"));
  assert.ok(Math.abs(result.reduce((sum, item) => sum + item.weight, 0) - 1) < 1e-10);
});

test("Smoothing blends a point toward neighboring bone weights", () => {
  const result = smoothPointSkinWeights(
    [{ boneId: "arm", weight: 1 }],
    [[{ boneId: "hand", weight: 1 }]],
    0.5,
    ["arm", "hand"]
  );

  assert.ok(Math.abs(result.find(item => item.boneId === "arm").weight - 0.5) < 1e-10);
  assert.ok(Math.abs(result.find(item => item.boneId === "hand").weight - 0.5) < 1e-10);
});

test("Smoothing retains valid normalized weights and does not mutate neighbors", () => {
  const original = [
    { boneId: "arm", weight: 0.8 },
    { boneId: "hand", weight: 0.2 }
  ];
  const neighbor = [{ boneId: "hand", weight: 1 }];
  const neighborBefore = structuredClone(neighbor);

  const result = smoothPointSkinWeights(
    original,
    [neighbor],
    0.35,
    ["arm", "hand"]
  );

  assert.ok(Math.abs(result.reduce((sum, item) => sum + item.weight, 0) - 1) < 1e-10);
  assert.deepEqual(neighbor, neighborBefore);
  assert.deepEqual(original, [
    { boneId: "arm", weight: 0.8 },
    { boneId: "hand", weight: 0.2 }
  ]);
});

test("Exact weight editing sets a percentage and redistributes other influences", () => {
  const result = setPointSkinBoneWeight([
    { boneId: "arm", weight: 0.6 },
    { boneId: "leg", weight: 0.4 }
  ], "arm", 0.25, ["arm", "leg"]);

  assert.ok(Math.abs(result.find(item => item.boneId === "arm").weight - 0.25) < 1e-10);
  assert.ok(Math.abs(result.find(item => item.boneId === "leg").weight - 0.75) < 1e-10);
  assert.ok(Math.abs(result.reduce((sum, item) => sum + item.weight, 0) - 1) < 1e-10);
});

test("Exact weight editing adds a new influence and redistributes the existing one", () => {
  const result = setPointSkinBoneWeight([
    { boneId: "arm", weight: 1 }
  ], "hand", 0.3, ["arm", "hand"]);

  assert.ok(Math.abs(result.find(item => item.boneId === "hand").weight - 0.3) < 1e-10);
  assert.ok(Math.abs(result.find(item => item.boneId === "arm").weight - 0.7) < 1e-10);
});

test("Exact weight editing removes an influence at zero percent", () => {
  const result = setPointSkinBoneWeight([
    { boneId: "arm", weight: 0.6 },
    { boneId: "leg", weight: 0.4 }
  ], "arm", 0, ["arm", "leg"]);

  assert.deepEqual(result, [{ boneId: "leg", weight: 1 }]);
});

test("Exact weight editing does not create a fifth influence", () => {
  const original = [
    { boneId: "a", weight: 0.4 },
    { boneId: "b", weight: 0.3 },
    { boneId: "c", weight: 0.2 },
    { boneId: "d", weight: 0.1 }
  ];
  const result = setPointSkinBoneWeight(
    original,
    "e",
    0.2,
    ["a", "b", "c", "d", "e"]
  );

  assert.deepEqual(result, normalizePointSkinWeights(original));
  assert.equal(result.length, 4);
});

test("A sole influence remains at 100 percent until another bone is added", () => {
  const result = setPointSkinBoneWeight(
    [{ boneId: "arm", weight: 1 }],
    "arm",
    0.45,
    ["arm"]
  );

  assert.deepEqual(result, [{ boneId: "arm", weight: 1 }]);
});

test("Exact weight editing rejects unknown bones and clamps percentages", () => {
  const original = [{ boneId: "arm", weight: 1 }];
  assert.deepEqual(
    setPointSkinBoneWeight(original, "missing", 0.5, ["arm"]),
    original
  );

  const clamped = setPointSkinBoneWeight([
    { boneId: "arm", weight: 0.5 },
    { boneId: "leg", weight: 0.5 }
  ], "arm", 1.5, ["arm", "leg"]);

  assert.deepEqual(clamped, [{ boneId: "arm", weight: 1 }]);
});

test("A single influence applies the bone's rest-to-posed translation", () => {
  const rest = [bone("arm", 0, 0, 100, 0)];
  const posed = [bone("arm", 10, 20, 110, 20, 10, 20)];
  const result = deformPointWithBoneWeights(
    { x: 5, y: 6 },
    [{ boneId: "arm", weight: 1 }],
    rest,
    posed
  );

  assert.deepEqual(result, { x: 15, y: 26 });
});

test("Multiple influences blend their transformed point positions", () => {
  const rest = [
    bone("a", 0, 0, 100, 0),
    bone("b", 0, 20, 100, 20)
  ];
  const posed = [
    bone("a", 10, 0, 110, 0, 10, 0),
    bone("b", 30, 0, 130, 0, 30, 0)
  ];
  const result = deformPointWithBoneWeights(
    { x: 2, y: 3 },
    [
      { boneId: "a", weight: 0.25 },
      { boneId: "b", weight: 0.75 }
    ],
    rest,
    posed
  );

  assert.ok(Math.abs(result.x - 27) < 1e-8);
  assert.ok(Math.abs(result.y - 3) < 1e-8);
});

test("An affine bone scale and rotation transform the point correctly", () => {
  const rest = [bone("arm", 0, 0, 100, 0)];
  const posed = [{
    ...bone("arm", 0, 0, 0, 200),
    matrixA: 0,
    matrixB: 2,
    matrixC: -2,
    matrixD: 0
  }];
  const result = deformPointWithBoneWeights(
    { x: 3, y: 4 },
    [{ boneId: "arm", weight: 1 }],
    rest,
    posed
  );

  assert.ok(Math.abs(result.x + 8) < 1e-8);
  assert.ok(Math.abs(result.y - 6) < 1e-8);
});

test("Points with no usable influences remain unchanged", () => {
  const point = { x: 12, y: 34 };
  assert.deepEqual(deformPointWithBoneWeights(
    point,
    [{ boneId: "missing", weight: 1 }],
    [],
    []
  ), point);
});

test("Singular rest transforms are skipped safely", () => {
  const rest = [{
    ...bone("arm", 0, 0, 100, 0),
    matrixA: 0,
    matrixB: 0,
    matrixC: 0,
    matrixD: 0
  }];
  const posed = [bone("arm", 10, 10, 110, 10, 10, 10)];
  const point = { x: 4, y: 5 };

  assert.deepEqual(deformPointWithBoneWeights(
    point,
    [{ boneId: "arm", weight: 1 }],
    rest,
    posed
  ), point);
});

test("Mirroring swaps paired influences and preserves unpaired center bones", () => {
  const result = mirrorPointSkinWeights([
    { boneId: "left-arm", weight: 0.6 },
    { boneId: "right-arm", weight: 0.25 },
    { boneId: "spine", weight: 0.15 }
  ], {
    "left-arm": "right-arm",
    "right-arm": "left-arm"
  }, ["left-arm", "right-arm", "spine"]);

  const weights = Object.fromEntries(result.map(item => [item.boneId, item.weight]));
  assert.ok(Math.abs(weights["left-arm"] - 0.25) < 1e-10);
  assert.ok(Math.abs(weights["right-arm"] - 0.6) < 1e-10);
  assert.ok(Math.abs(weights.spine - 0.15) < 1e-10);
  assert.ok(Math.abs(result.reduce((sum, item) => sum + item.weight, 0) - 1) < 1e-10);
});

test("Mirroring merges paired collisions and filters invalid target bones", () => {
  const result = mirrorPointSkinWeights([
    { boneId: "left", weight: 0.4 },
    { boneId: "center", weight: 0.6 }
  ], { left: "center" }, ["center"]);

  assert.deepEqual(result, [{ boneId: "center", weight: 1 }]);
});

test("Weight transfer remaps bone IDs, drops unmapped bones and renormalizes", () => {
  const result = transferPointSkinWeights([
    { boneId: "source-upper", weight: 0.4 },
    { boneId: "source-hand", weight: 0.35 },
    { boneId: "source-extra", weight: 0.25 }
  ], {
    "source-upper": "target-arm",
    "source-hand": "target-hand"
  }, ["target-arm", "target-hand"]);

  const weights = Object.fromEntries(result.map(item => [item.boneId, item.weight]));
  assert.ok(Math.abs(weights["target-arm"] - 8 / 15) < 1e-10);
  assert.ok(Math.abs(weights["target-hand"] - 7 / 15) < 1e-10);
  assert.equal(result.length, 2);
});

test("Weight transfer merges duplicate mappings and respects the four-influence limit", () => {
  const source = ["a", "b", "c", "d", "e"].map(boneId => ({
    boneId,
    weight: 1
  }));
  const result = transferPointSkinWeights(source, {
    a: "one",
    b: "one",
    c: "two",
    d: "three",
    e: "four"
  }, ["one", "two", "three", "four"]);

  assert.equal(result.length, 3);
  assert.ok(result.length <= 4);
  assert.ok(Math.abs(result.reduce((sum, item) => sum + item.weight, 0) - 1) < 1e-10);
  assert.ok(Math.abs(result.find(item => item.boneId === "one").weight - 0.5) < 1e-10);
});

test("Weight transfer with no explicit mappings returns no influences", () => {
  assert.deepEqual(
    transferPointSkinWeights([{ boneId: "arm", weight: 1 }], {}, ["target-arm"]),
    []
  );
});

console.log(`\n${passed} skinning tests passed.`);
if (failures.length) process.exitCode = 1;
else console.log("SUCCESS: Animation skinning model tests passed.");
