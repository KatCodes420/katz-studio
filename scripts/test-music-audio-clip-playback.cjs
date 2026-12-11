const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

const source = fs.readFileSync("src/music/audioClipPlayback.ts", "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;

const instance = { exports: {} };
new Function("module", "exports", compiled)(instance, instance.exports);
const { createMusicAudioClipGainEnvelope } = instance.exports;

const base = {
  id: "clip_01",
  assetId: "asset_01",
  startStep: 0,
  sourceStartSeconds: 0,
  sourceEndSeconds: 2,
  gain: 0.75,
  fadeInSeconds: 0,
  fadeOutSeconds: 0,
};

function test(name, callback) {
  callback();
  console.log(`PASS: ${name}`);
}

test("clips without fades use constant gain", () => {
  const curve = createMusicAudioClipGainEnvelope(base);
  assert.equal(curve.length, 64);
  for (const sample of curve) assert.ok(Math.abs(sample - 0.75) < 0.0001);
});

test("fade-in rises from silence to clip gain", () => {
  const curve = createMusicAudioClipGainEnvelope({
    ...base,
    fadeInSeconds: 0.5,
  });
  assert.equal(curve[0], 0);
  assert.ok(Math.abs(curve[16] - 0.75) < 0.02);
  assert.ok(Math.abs(curve[curve.length - 1] - 0.75) < 0.0001);
});

test("fade-out falls from clip gain to silence", () => {
  const curve = createMusicAudioClipGainEnvelope({
    ...base,
    fadeOutSeconds: 0.5,
  });
  assert.ok(Math.abs(curve[0] - 0.75) < 0.0001);
  assert.equal(curve[curve.length - 1], 0);
});

test("overlapping fades remain bounded and meet at the quietest envelope", () => {
  const curve = createMusicAudioClipGainEnvelope({
    ...base,
    fadeInSeconds: 1.5,
    fadeOutSeconds: 1.5,
  });
  assert.equal(curve[0], 0);
  assert.equal(curve[curve.length - 1], 0);
  assert.ok(curve.every((value) => value >= 0 && value <= 0.75));
  assert.ok(Math.abs(curve[32] - 0.4920635) < 0.001);
});

test("envelope sample count is bounded", () => {
  assert.equal(createMusicAudioClipGainEnvelope(base, 10000).length, 256);
  assert.equal(createMusicAudioClipGainEnvelope(base, 1).length, 2);
});

test("invalid clip duration produces an empty envelope", () => {
  assert.equal(
    createMusicAudioClipGainEnvelope({ ...base, sourceEndSeconds: 0 }).length,
    0,
  );
});

console.log("\n6 Music audio clip playback tests passed; 0 failed.");
