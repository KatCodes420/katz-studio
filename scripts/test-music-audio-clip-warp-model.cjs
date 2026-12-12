const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

const source = fs.readFileSync("src/music/model.ts", "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;

const moduleInstance = { exports: {} };
new Function("module", "exports", compiled)(moduleInstance, moduleInstance.exports);
const model = moduleInstance.exports;

const asset = {
  id: "asset-1",
  name: "Loop.wav",
  mimeType: "audio/wav",
  byteLength: 48000,
  durationSeconds: 8,
  sha256: "a".repeat(64),
  encrypted: false,
  createdAt: 1,
};

function clip(overrides = {}) {
  return {
    id: "clip-1",
    assetId: "asset-1",
    startStep: 16,
    sourceStartSeconds: 0.25,
    sourceEndSeconds: 4.25,
    gain: 0.8,
    fadeInSeconds: 0.1,
    fadeOutSeconds: 0.2,
    ...overrides,
  };
}

const assets = model.parseMusicAudioAssets([asset]);
let passed = 0;

function test(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS ${passed}: ${name}`);
}

test("legacy clips remain valid without tempo metadata", () => {
  const original = clip();
  const parsed = model.parseMusicAudioClips([original], assets);
  assert.deepEqual(parsed, [original]);
});

test("source BPM and opt-in sync survive parsing", () => {
  const parsed = model.parseMusicAudioClips([
    clip({ sourceBpm: 120, tempoSync: true }),
  ], assets);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].sourceBpm, 120);
  assert.equal(parsed[0].tempoSync, true);
});

test("invalid source BPM and sync values are rejected", () => {
  const parsed = model.parseMusicAudioClips([
    clip({ sourceBpm: 20 }),
    clip({ id: "clip-2", tempoSync: "yes" }),
    clip({ id: "clip-3", sourceBpm: 120, tempoSync: true }),
  ], assets);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].id, "clip-3");
});

test("enabling sync captures the project's BPM when source BPM is unset", () => {
  const original = [clip()];
  const enabled = model.setMusicAudioClipTempoSync(
    original, "clip-1", true, 100,
  );
  assert.equal(enabled[0].tempoSync, true);
  assert.equal(enabled[0].sourceBpm, 100);
  assert.equal(original[0].tempoSync, undefined);
});

test("source BPM can be edited without changing trim or position", () => {
  const changed = model.setMusicAudioClipSourceBpm(
    [clip()], "clip-1", 125,
  );
  assert.equal(changed[0].sourceBpm, 125);
  assert.equal(changed[0].sourceStartSeconds, 0.25);
  assert.equal(changed[0].startStep, 16);
});

test("trimming a synced clip moves its timeline start by stretched time", () => {
  const original = [clip({ sourceBpm: 120, tempoSync: true })];
  const trimmed = model.trimMusicAudioClip(
    original, "clip-1", 0.5, 4.0, 8, 100,
  );
  assert.equal(trimmed[0].sourceStartSeconds, 0.5);
  assert.equal(trimmed[0].startStep, 18);
  assert.equal(original[0].startStep, 16);
});

test("splitting a synced clip maps timeline time back to source seconds", () => {
  const split = model.splitMusicAudioClip(
    [clip({ sourceBpm: 120, tempoSync: true })],
    "clip-1",
    24,
    100,
    "clip-2",
  );
  assert.equal(split.length, 2);
  assert.ok(Math.abs(split[0].sourceEndSeconds - 1.25) < 1e-9);
  assert.ok(Math.abs(split[1].sourceStartSeconds - 1.25) < 1e-9);
  assert.equal(split[1].sourceBpm, 120);
  assert.equal(split[1].tempoSync, true);
});

console.log(`\n${passed} audio clip warp model tests passed.`);
