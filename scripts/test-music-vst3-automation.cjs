const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

const source = fs.readFileSync("src/music/model.ts", "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
  },
}).outputText;

const instance = { exports: {} };
new Function("require", "module", "exports", compiled)(
  require,
  instance,
  instance.exports,
);

const {
  createVst3AutomationTarget,
  parseVst3AutomationTarget,
  parseMusicAutomation,
  getMusicAutomationValue,
} = instance.exports;

let passed = 0;
function test(name, callback) {
  callback();
  passed += 1;
  console.log(`PASS ${passed}: ${name}`);
}

const classId = "0123456789abcdef0123456789abcdef";
const target = `vst3:${classId}:42`;

test("Creates canonical VST3 targets from plugin identity and parameter ID", () => {
  assert.equal(createVst3AutomationTarget(classId.toUpperCase(), 42), target);
  assert.equal(createVst3AutomationTarget("not-a-class-id", 42), null);
  assert.equal(createVst3AutomationTarget(classId, -1), null);
  assert.equal(createVst3AutomationTarget(classId, 0x100000000), null);
});

test("Parses valid VST3 target identity", () => {
  assert.deepEqual(parseVst3AutomationTarget(target), {
    target,
    pluginClassId: classId,
    pluginParameterId: 42,
  });
  assert.equal(parseVst3AutomationTarget("vst3:bad:42"), null);
});

test("Restores VST3 lane metadata, sorts points and clamps normalized values", () => {
  const lanes = parseMusicAutomation([{
    target,
    pluginClassId: classId,
    pluginParameterId: 42,
    pluginParameterName: "Cutoff",
    points: [
      { step: 12, value: 1.4 },
      { step: 4, value: -0.5 },
    ],
  }], 2);

  assert.equal(lanes.length, 1);
  assert.equal(lanes[0].target, target);
  assert.equal(lanes[0].pluginClassId, classId);
  assert.equal(lanes[0].pluginParameterId, 42);
  assert.equal(lanes[0].pluginParameterName, "Cutoff");
  assert.deepEqual(lanes[0].points, [
    { step: 4, value: 0 },
    { step: 12, value: 1 },
  ]);
});

test("Rejects VST3 lane metadata that conflicts with its target identity", () => {
  const lanes = parseMusicAutomation([
    {
      target,
      pluginClassId: "ffffffffffffffffffffffffffffffff",
      pluginParameterId: 42,
      points: [{ step: 0, value: 0.5 }],
    },
    {
      target: "vst3:0123456789abcdef0123456789abcdef:4294967296",
      points: [{ step: 0, value: 0.5 }],
    },
  ]);

  assert.deepEqual(lanes, []);
});

test("Interpolates normalized VST3 automation values", () => {
  const lanes = parseMusicAutomation([{
    target,
    points: [
      { step: 0, value: 0.2 },
      { step: 8, value: 0.8 },
    ],
  }]);

  assert.equal(getMusicAutomationValue(lanes, target, 4, 0), 0.5);
  assert.equal(getMusicAutomationValue(lanes, target, 10, 0), 0.8);
  assert.equal(getMusicAutomationValue(lanes, target, 0, 0), 0.2);
});

test("Legacy built-in automation lanes still parse with their original ranges", () => {
  const lanes = parseMusicAutomation([{
    target: "kickPan",
    points: [{ step: 0, value: 4 }],
  }]);

  assert.deepEqual(lanes, [{
    target: "kickPan",
    points: [{ step: 0, value: 1 }],
  }]);
});

console.log(`\n${passed} VST3 automation model tests passed; 0 failed.`);
