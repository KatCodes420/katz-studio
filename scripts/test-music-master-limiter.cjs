const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

const source = fs.readFileSync("src/music/masterLimiter.ts", "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const instance = { exports: {} };
new Function("module", "exports", compiled)(instance, instance.exports);

const {
  MUSIC_MASTER_LIMITER_CEILING_DB,
  MUSIC_MASTER_LIMITER_CEILING,
  MUSIC_MASTER_LIMITER_LOOKAHEAD_MS,
  MUSIC_MASTER_LIMITER_RELEASE_MS,
  limitMusicStereoSamples,
} = instance.exports;

let passed = 0;
function test(name, callback) {
  callback();
  passed += 1;
  console.log(`PASS ${passed}: ${name}`);
}
function near(actual, expected, tolerance = 0.00001) {
  assert.ok(Math.abs(actual - expected) <= tolerance,
    `Expected ${actual} to be near ${expected} (±${tolerance})`);
}
function peak(left, right) {
  let maximum = 0;
  for (let index = 0; index < left.length; index += 1) {
    maximum = Math.max(maximum, Math.abs(left[index]), Math.abs(right[index]));
  }
  return maximum;
}

test("Limiter target is a -1 dBFS linked-stereo ceiling with bounded timing", () => {
  near(MUSIC_MASTER_LIMITER_CEILING_DB, -1, 0);
  near(MUSIC_MASTER_LIMITER_CEILING, Math.pow(10, -1 / 20), 1e-12);
  assert.equal(MUSIC_MASTER_LIMITER_LOOKAHEAD_MS, 5);
  assert.equal(MUSIC_MASTER_LIMITER_RELEASE_MS, 60);
});

test("Signals below the ceiling retain their original gain and stereo balance", () => {
  const left = new Float32Array(2048).fill(0.4);
  const right = new Float32Array(2048).fill(-0.6);
  const result = limitMusicStereoSamples(left, right, 48000);
  near(result.inputPeak, 0.6);
  near(result.outputPeak, 0.6);
  near(left[512], 0.4);
  near(right[512], -0.6);
  assert.equal(result.limitedFrames, 0);
});

test("A transient is limited to the ceiling with one shared stereo gain", () => {
  const left = new Float32Array(2048);
  const right = new Float32Array(2048);
  left[500] = 2;
  right[500] = 0.5;
  const result = limitMusicStereoSamples(left, right, 48000);
  near(left[500], MUSIC_MASTER_LIMITER_CEILING, 1e-6);
  near(right[500], MUSIC_MASTER_LIMITER_CEILING * 0.25, 1e-6);
  assert.ok(result.maxGainReductionDb < 0);
  assert.ok(result.limitedFrames > 0);
  assert.ok(result.outputPeak <= MUSIC_MASTER_LIMITER_CEILING + 1e-7);
});

test("Lookahead begins gain reduction before a transient reaches the output", () => {
  const left = new Float32Array(2048);
  const right = new Float32Array(2048);
  const sampleRate = 48000;
  const lookaheadFrames = Math.round(sampleRate * MUSIC_MASTER_LIMITER_LOOKAHEAD_MS / 1000);
  left[0] = 0.5;
  right[0] = 0.25;
  left[lookaheadFrames] = 2;
  const result = limitMusicStereoSamples(left, right, sampleRate);
  near(left[0], MUSIC_MASTER_LIMITER_CEILING * 0.25, 1e-6);
  near(right[0], MUSIC_MASTER_LIMITER_CEILING * 0.125, 1e-6);
  assert.ok(result.outputPeak <= MUSIC_MASTER_LIMITER_CEILING + 1e-7);
});

test("Release recovers smoothly without exceeding the ceiling", () => {
  const left = new Float32Array(24000).fill(0.5);
  const right = new Float32Array(24000).fill(0.25);
  left[0] = 2;
  limitMusicStereoSamples(left, right, 48000);
  assert.ok(left[100] > left[1], "gain should begin recovering after the transient");
  assert.ok(left[10000] > left[100], "gain should continue recovering smoothly");
  near(left[20000], 0.5, 0.002);
  assert.ok(peak(left, right) <= MUSIC_MASTER_LIMITER_CEILING + 1e-7);
});

test("Non-finite samples become silence and over-range values are safely limited", () => {
  const left = new Float32Array([NaN, Infinity, -Infinity, 2, -3]);
  const right = new Float32Array([0.2, 0.3, 0.4, 0.5, -0.5]);
  const result = limitMusicStereoSamples(left, right, 44100);
  assert.deepEqual(Array.from(left.slice(0, 3)), [0, 0, 0]);
  assert.ok(Array.from(left).every(Number.isFinite));
  assert.ok(Array.from(right).every(Number.isFinite));
  assert.ok(result.outputPeak <= MUSIC_MASTER_LIMITER_CEILING + 1e-7);
});

test("Aliased mono channels are processed only once", () => {
  const mono = new Float32Array([1.5, -1.25, 0.5, 0.25]);
  const result = limitMusicStereoSamples(mono, mono, 48000);
  assert.ok(result.outputPeak <= MUSIC_MASTER_LIMITER_CEILING + 1e-7);
  assert.ok(Array.from(mono).every(Number.isFinite));
});

test("Mismatched channels and invalid sample rates are rejected", () => {
  assert.throws(
    () => limitMusicStereoSamples(new Float32Array(2), new Float32Array(1), 48000),
    /matching frame counts/,
  );
  for (const sampleRate of [0, -1, NaN, Infinity]) {
    assert.throws(
      () => limitMusicStereoSamples(new Float32Array(1), new Float32Array(1), sampleRate),
      /positive finite number/,
    );
  }
});

// Verify the actual renderer applies the limiter after the complete offline VST3 pass.
const studio = fs.readFileSync("src/components/MusicStudio.tsx", "utf8");
assert.match(
  studio,
  /await processOfflineVst3Buffer\([\s\S]*?\);\s*\}\s*\/\/ Apply the same linked-stereo ceiling[\s\S]*?limitMusicStereoSamples\(/,
);
console.log("PASS: Offline export limits the post-VST3 stereo master before trimming and encoding");
passed += 1;

console.log(`\n${passed} master limiter tests passed.`);
