const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

const source = fs.readFileSync("src/music/automationRecording.ts", "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;

const instance = { exports: {} };
new Function("module", "exports", compiled)(instance, instance.exports);

const {
  MUSIC_AUTOMATION_RECORDING_STEP_COUNT,
  getMusicAutomationRecordingPoint,
  recordMusicAutomationValue,
} = instance.exports;

let passed = 0;

function test(name, callback) {
  callback();
  passed += 1;
  console.log(`PASS ${passed}: ${name}`);
}

const armed = { armed: true, playing: true, step: 12 };

test("Disarmed WRITE does not create a point", () => {
  assert.equal(
    getMusicAutomationRecordingPoint({ ...armed, armed: false }, "masterVolume", 0.5),
    null,
  );
});

test("Stopped playback does not create a point", () => {
  assert.equal(
    getMusicAutomationRecordingPoint({ ...armed, playing: false }, "masterVolume", 0.5),
    null,
  );
});

test("Invalid and out-of-range steps are rejected", () => {
  for (const step of [-1, 128, 1.5, NaN]) {
    assert.equal(
      getMusicAutomationRecordingPoint({ ...armed, step }, "masterVolume", 0.5),
      null,
    );
  }
});

test("Non-finite control values are rejected", () => {
  for (const value of [NaN, Infinity, -Infinity]) {
    assert.equal(
      getMusicAutomationRecordingPoint(armed, "masterVolume", value),
      null,
    );
  }
});

test("Master and channel volume values are clamped to zero through one", () => {
  assert.equal(getMusicAutomationRecordingPoint(armed, "masterVolume", 2).value, 1);
  assert.equal(getMusicAutomationRecordingPoint(armed, "kickVolume", -1).value, 0);
  assert.equal(getMusicAutomationRecordingPoint(armed, "snareVolume", 0.6).value, 0.6);
  assert.equal(getMusicAutomationRecordingPoint(armed, "hatVolume", 0.4).value, 0.4);
  assert.equal(getMusicAutomationRecordingPoint(armed, "melodyVolume", 0.8).value, 0.8);
  assert.equal(getMusicAutomationRecordingPoint(armed, "audioClipsVolume", 0.65).value, 0.65);
});

test("Pan values are clamped to minus one through one", () => {
  assert.equal(getMusicAutomationRecordingPoint(armed, "kickPan", -2).value, -1);
  assert.equal(getMusicAutomationRecordingPoint(armed, "snarePan", 2).value, 1);
  assert.equal(getMusicAutomationRecordingPoint(armed, "hatPan", 0.25).value, 0.25);
  assert.equal(getMusicAutomationRecordingPoint(armed, "melodyPan", -0.5).value, -0.5);
  assert.equal(getMusicAutomationRecordingPoint(armed, "audioClipsPan", 0.4).value, 0.4);
});

test("Filter cutoff is clamped to its supported frequency range", () => {
  assert.equal(getMusicAutomationRecordingPoint(armed, "filterCutoff", 20).value, 100);
  assert.equal(getMusicAutomationRecordingPoint(armed, "filterCutoff", 20000).value, 12000);
  assert.equal(getMusicAutomationRecordingPoint(armed, "filterCutoff", 800).value, 800);
});

test("The final song step can be recorded", () => {
  const point = getMusicAutomationRecordingPoint(
    { ...armed, step: MUSIC_AUTOMATION_RECORDING_STEP_COUNT - 1 },
    "masterVolume",
    0.7,
  );
  assert.deepEqual(point, { step: 127, value: 0.7 });
});

test("A first recording creates a new sorted lane", () => {
  const result = recordMusicAutomationValue([], armed, "masterVolume", 0.5);
  assert.deepEqual(result, [{
    target: "masterVolume",
    points: [{ step: 12, value: 0.5 }],
  }]);
});

test("Recorded points are sorted by song step", () => {
  let lanes = recordMusicAutomationValue([], { ...armed, step: 8 }, "masterVolume", 0.2);
  lanes = recordMusicAutomationValue(lanes, { ...armed, step: 3 }, "masterVolume", 0.4);
  lanes = recordMusicAutomationValue(lanes, { ...armed, step: 15 }, "masterVolume", 0.8);
  assert.deepEqual(lanes[0].points.map((point) => point.step), [3, 8, 15]);
});

test("Recording at an existing step replaces that point", () => {
  const original = [{
    target: "masterVolume",
    points: [{ step: 4, value: 0.2 }, { step: 8, value: 0.8 }],
  }];
  const result = recordMusicAutomationValue(
    original, { ...armed, step: 4 }, "masterVolume", 0.9,
  );
  assert.deepEqual(result[0].points, [
    { step: 4, value: 0.9 },
    { step: 8, value: 0.8 },
  ]);
  assert.equal(result[0].points.filter((point) => point.step === 4).length, 1);
});

test("Recording preserves unrelated automation lanes", () => {
  const original = [
    { target: "masterVolume", points: [{ step: 2, value: 0.3 }] },
    { target: "kickPan", points: [{ step: 6, value: -0.5 }] },
  ];
  const result = recordMusicAutomationValue(
    original, { ...armed, step: 12 }, "masterVolume", 0.9,
  );
  assert.deepEqual(result[1], original[1]);
  assert.deepEqual(result[0].points, [
    { step: 2, value: 0.3 },
    { step: 12, value: 0.9 },
  ]);
});

test("Recording does not mutate the existing lanes or points", () => {
  const original = [{
    target: "masterVolume",
    points: [{ step: 2, value: 0.3 }],
  }];
  const originalPoints = original[0].points;
  const result = recordMusicAutomationValue(
    original, { ...armed, step: 12 }, "masterVolume", 0.9,
  );
  assert.notEqual(result, original);
  assert.notEqual(result[0], original[0]);
  assert.notEqual(result[0].points, originalPoints);
  assert.deepEqual(original[0].points, [{ step: 2, value: 0.3 }]);
});

test("An unchanged value at the same step does not create duplicate history data", () => {
  const original = [{
    target: "masterVolume",
    points: [{ step: 12, value: 0.5 }],
  }];
  assert.equal(
    recordMusicAutomationValue(original, armed, "masterVolume", 0.5),
    original,
  );
});

test("VST3 recording clamps normalized values and saves plugin identity", () => {
  const classId = "0123456789abcdef0123456789abcdef";
  const target = `vst3:${classId}:7`;
  const result = recordMusicAutomationValue(
    [],
    armed,
    target,
    1.5,
    {
      pluginClassId: classId,
      pluginParameterId: 7,
      pluginParameterName: "Resonance",
    },
  );

  assert.deepEqual(result, [{
    target,
    pluginClassId: classId,
    pluginParameterId: 7,
    pluginParameterName: "Resonance",
    points: [{ step: 12, value: 1 }],
  }]);
});

test("Recording preserves VST3 metadata when replacing an existing point", () => {
  const classId = "0123456789abcdef0123456789abcdef";
  const target = `vst3:${classId}:9`;
  const original = [{
    target,
    pluginClassId: classId,
    pluginParameterId: 9,
    pluginParameterName: "Drive",
    points: [{ step: 12, value: 0.2 }],
  }];

  const result = recordMusicAutomationValue(
    original,
    armed,
    target,
    0.75,
  );

  assert.equal(result[0].pluginClassId, classId);
  assert.equal(result[0].pluginParameterId, 9);
  assert.equal(result[0].pluginParameterName, "Drive");
  assert.deepEqual(result[0].points, [{ step: 12, value: 0.75 }]);
});

test("Invalid VST3 target identities cannot be recorded", () => {
  assert.equal(
    getMusicAutomationRecordingPoint(armed, "vst3:invalid:3", 0.5),
    null,
  );
});

console.log(`\n${passed} automation recording tests passed; 0 failed.`);
