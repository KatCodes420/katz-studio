const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

const source = fs.readFileSync("src/animation/cartoon.ts", "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022
  }
}).outputText;

const instance = { exports: {} };
new Function("module", "exports", compiled)(instance, instance.exports);

const {
  MIN_SQUASH_STRETCH,
  MAX_SQUASH_STRETCH,
  DEFAULT_SQUASH_STRETCH,
  normalizeSquashStretch,
  normalizeDeformationAngle,
  getSquashStretchScales,
  interpolateSquashStretch,
  evaluateSquashStretchKeyframes,
  DEFAULT_CARTOON_MOTION,
  normalizeCartoonMotion,
  evaluateCartoonMotion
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

test("Default deformation is neutral", () => {
  assert.deepEqual(normalizeSquashStretch(undefined), DEFAULT_SQUASH_STRETCH);
  assert.deepEqual(normalizeSquashStretch(null), { amount: 1, angle: 0 });
});

test("Deformation amount is clamped to supported limits", () => {
  assert.equal(normalizeSquashStretch({ amount: 0.1, angle: 0 }).amount, MIN_SQUASH_STRETCH);
  assert.equal(normalizeSquashStretch({ amount: 8, angle: 0 }).amount, MAX_SQUASH_STRETCH);
});

test("Deformation angle wraps into the canonical range", () => {
  assert.equal(normalizeDeformationAngle(270), -90);
  assert.equal(normalizeDeformationAngle(540), -180);
  assert.equal(normalizeDeformationAngle(-270), 90);
});

test("Malformed and non-finite values safely fall back", () => {
  assert.deepEqual(
    normalizeSquashStretch({ amount: Infinity, angle: NaN }),
    { amount: 1, angle: 0 }
  );
  assert.deepEqual(normalizeSquashStretch("invalid"), { amount: 1, angle: 0 });
});

test("Horizontal squash expands the perpendicular axis", () => {
  const scales = getSquashStretchScales({ amount: 0.75, angle: 0 });
  assert.equal(scales.scaleX, 0.75);
  assert.ok(Math.abs(scales.scaleY - 1 / 0.75) < 0.000001);
});

test("Horizontal stretch compresses the perpendicular axis", () => {
  const scales = getSquashStretchScales({ amount: 1.6, angle: 0 });
  assert.equal(scales.scaleX, 1.6);
  assert.ok(Math.abs(scales.scaleY - 0.625) < 0.000001);
});

test("Squash and stretch preserve area", () => {
  for (const amount of [0.5, 0.65, 0.8, 1, 1.25, 1.5, 2]) {
    const scales = getSquashStretchScales({ amount, angle: 35 });
    assert.ok(
      Math.abs(scales.scaleX * scales.scaleY - 1) < 0.000001,
      `Area changed at deformation amount ${amount}`
    );
  }
});

test("Neutral deformation produces no scaling", () => {
  assert.deepEqual(
    getSquashStretchScales(DEFAULT_SQUASH_STRETCH),
    { scaleX: 1, scaleY: 1 }
  );
});

test("Deformation interpolates amount and angle", () => {
  const middle = interpolateSquashStretch(
    { amount: 0.8, angle: 0 },
    { amount: 1.6, angle: 90 },
    0.5
  );

  assert.ok(Math.abs(middle.amount - 1.2) < 0.000001);
  assert.equal(middle.angle, 45);
});

test("Angular interpolation follows the shortest rotation", () => {
  const middle = interpolateSquashStretch(
    { amount: 1, angle: 170 },
    { amount: 1, angle: -170 },
    0.5
  );

  assert.equal(Math.abs(middle.angle), 180);
});

test("Interpolation clamps progress to valid endpoints", () => {
  const start = { amount: 0.7, angle: -30 };
  const end = { amount: 1.8, angle: 60 };

  assert.deepEqual(interpolateSquashStretch(start, end, -1), start);
  assert.deepEqual(interpolateSquashStretch(start, end, 2), end);
});

test("Interpolation safely handles non-finite progress", () => {
  assert.deepEqual(
    interpolateSquashStretch(
      { amount: 0.8, angle: 0 },
      { amount: 1.6, angle: 90 },
      NaN
    ),
    { amount: 0.8, angle: 0 }
  );
});

test("Interpolation does not mutate its source values", () => {
  const start = { amount: 0.8, angle: 10 };
  const end = { amount: 1.5, angle: 80 };
  const originalStart = { ...start };
  const originalEnd = { ...end };

  interpolateSquashStretch(start, end, 0.5);

  assert.deepEqual(start, originalStart);
  assert.deepEqual(end, originalEnd);
});


test("Keyframe evaluator interpolates deformation at intermediate times", () => {
  const result = evaluateSquashStretchKeyframes([
    { time: 0, squashStretch: { amount: 0.8, angle: 10 } },
    { time: 2, squashStretch: { amount: 1.6, angle: 50 } }
  ], 1);

  assert.ok(Math.abs(result.amount - 1.2) < 0.000001);
  assert.equal(result.angle, 30);
});

test("Keyframe evaluator follows the existing segment easing", () => {
  const result = evaluateSquashStretchKeyframes([
    { time: 0, easing: "ease-in", squashStretch: { amount: 1, angle: 0 } },
    { time: 2, squashStretch: { amount: 2, angle: 90 } }
  ], 1, (progress, easing) =>
    easing === "ease-in" ? progress * progress : progress
  );

  assert.equal(result.amount, 1.25);
  assert.equal(result.angle, 22.5);
});

test("Legacy keyframes without deformation interpolate from neutral", () => {
  const result = evaluateSquashStretchKeyframes([
    { time: 0 },
    { time: 2, squashStretch: { amount: 1.5, angle: 0 } }
  ], 1);

  assert.equal(result.amount, 1.25);
  assert.equal(result.angle, 0);
});

test("Keyframe evaluator holds deformation outside the keyed range", () => {
  const frames = [
    { time: 1, squashStretch: { amount: 0.75, angle: -20 } },
    { time: 3, squashStretch: { amount: 1.6, angle: 40 } }
  ];

  assert.deepEqual(evaluateSquashStretchKeyframes(frames, 0), frames[0].squashStretch);
  assert.deepEqual(evaluateSquashStretchKeyframes(frames, 5), frames[1].squashStretch);
});


test("Default cartoon motion accents are disabled", () => {
  assert.deepEqual(normalizeCartoonMotion(undefined), DEFAULT_CARTOON_MOTION);
  assert.deepEqual(normalizeCartoonMotion(null), DEFAULT_CARTOON_MOTION);
});

test("Cartoon motion strengths are safely clamped", () => {
  assert.deepEqual(
    normalizeCartoonMotion({
      anticipation: -2,
      overshoot: 4,
      followThrough: 0.5
    }),
    { anticipation: 0, overshoot: 1, followThrough: 0.5 }
  );
});

test("Anticipation delays main travel and moves opposite its direction", () => {
  const a = { x: 0, y: 0, width: 100, height: 100, rotation: 0 };
  const b = { x: 200, y: 0, width: 100, height: 100, rotation: 0 };

  const sample = evaluateCartoonMotion(
    a, b, 0.1,
    { anticipation: 1, overshoot: 0, followThrough: 0 }
  );

  assert.equal(sample.progress, 0);
  assert.ok(sample.offsetX < 0);
  assert.equal(sample.offsetY, 0);
});

test("Anticipation finishes before main travel begins", () => {
  const a = { x: 0, y: 0, width: 100, height: 100, rotation: 0 };
  const b = { x: 200, y: 0, width: 100, height: 100, rotation: 0 };

  const sample = evaluateCartoonMotion(
    a, b, 0.2,
    { anticipation: 1, overshoot: 0, followThrough: 0 }
  );

  assert.equal(sample.progress, 0);
  assert.ok(Math.abs(sample.offsetX) < 0.000001);
});

test("Overshoot briefly extends beyond the destination", () => {
  const a = { x: 0, y: 0, width: 100, height: 100, rotation: 0 };
  const b = { x: 200, y: 0, width: 100, height: 100, rotation: 0 };

  const sample = evaluateCartoonMotion(
    a, b, 0.94,
    { anticipation: 0, overshoot: 1, followThrough: 0 }
  );

  const currentCenterX = 50 + 200 * sample.progress + sample.offsetX;
  assert.ok(currentCenterX > 250);
});

test("Overshoot settles to zero at the destination keyframe", () => {
  const a = { x: 0, y: 0, width: 100, height: 100, rotation: 0 };
  const b = { x: 200, y: 0, width: 100, height: 100, rotation: 0 };

  const sample = evaluateCartoonMotion(
    a, b, 1,
    { anticipation: 0, overshoot: 1, followThrough: 0 }
  );

  assert.equal(sample.progress, 1);
  assert.ok(Math.abs(sample.offsetX) < 0.000001);
});

test("Follow-through adds trailing movement and rotation", () => {
  const a = { x: 0, y: 0, width: 100, height: 100, rotation: 0 };
  const b = { x: 100, y: 100, width: 100, height: 100, rotation: 60 };

  const sample = evaluateCartoonMotion(
    a, b, 0.825,
    { anticipation: 0, overshoot: 0, followThrough: 1 }
  );

  assert.ok(Math.abs(sample.rotationOffset) > 0);
  assert.ok(Math.hypot(sample.offsetX, sample.offsetY) > 0);
});

test("Disabled motion accents preserve linear travel", () => {
  const a = { x: 0, y: 0, width: 100, height: 100, rotation: 0 };
  const b = { x: 200, y: 0, width: 100, height: 100, rotation: 0 };

  const sample = evaluateCartoonMotion(a, b, 0.4, DEFAULT_CARTOON_MOTION);

  assert.equal(sample.progress, 0.4);
  assert.equal(sample.offsetX, 0);
  assert.equal(sample.offsetY, 0);
  assert.equal(sample.rotationOffset, 0);
});

console.log(`\\n${passed}/25 cartoon deformation tests passed.`);

if (failures.length) {
  process.exitCode = 1;
} else {
  console.log("SUCCESS: Cartoon deformation model tests passed.");
}
