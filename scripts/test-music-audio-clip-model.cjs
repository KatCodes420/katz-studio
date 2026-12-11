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

const {
  parseMusicProject,
  parseMusicAudioAssets,
  parseMusicAudioClips,
  moveMusicAudioClip,
  trimMusicAudioClip,
  splitMusicAudioClip,
  setMusicAudioClipGain,
  setMusicAudioClipFades,
  MAX_MUSIC_AUDIO_GAIN,
} = moduleInstance.exports;

let passed = 0;

function test(name, callback) {
  try {
    callback();
    passed++;
    console.log(`PASS: ${name}`);
  } catch (error) {
    console.error(`FAIL: ${name}`);
    throw error;
  }
}

function makeAsset(overrides = {}) {
  return {
    id: "audio_loop_01",
    name: "Loop.wav",
    mimeType: "audio/wav",
    byteLength: 48000,
    durationSeconds: 3,
    sha256: "a".repeat(64),
    encrypted: true,
    createdAt: 123456789,
    ...overrides,
  };
}

function makeClip(overrides = {}) {
  return {
    id: "clip_01",
    assetId: "audio_loop_01",
    startStep: 16,
    sourceStartSeconds: 0.25,
    sourceEndSeconds: 2.75,
    gain: 0.8,
    fadeInSeconds: 0.1,
    fadeOutSeconds: 0.2,
    ...overrides,
  };
}

test("new and legacy projects default to empty audio collections", () => {
  const empty = parseMusicProject(null);
  assert.deepEqual(empty.audioAssets, []);
  assert.deepEqual(empty.audioClips, []);

  const legacy = parseMusicProject(JSON.stringify({
    bpm: 120,
    arrangement: [true, false],
  }));
  assert.equal(legacy.bpm, 120);
  assert.deepEqual(legacy.audioAssets, []);
  assert.deepEqual(legacy.audioClips, []);
});

test("valid audio asset metadata is parsed and normalized", () => {
  const assets = parseMusicAudioAssets([
    makeAsset({ name: "  Guitar.wav  ", mimeType: "audio/WAV" }),
  ]);

  assert.equal(assets.length, 1);
  assert.equal(assets[0].name, "Guitar.wav");
  assert.equal(assets[0].mimeType, "audio/wav");
  assert.equal(assets[0].sha256, "a".repeat(64));
});

test("invalid and duplicate audio assets are discarded", () => {
  const assets = parseMusicAudioAssets([
    makeAsset(),
    makeAsset({ name: "Duplicate.wav" }),
    makeAsset({ id: "../invalid" }),
    makeAsset({ durationSeconds: 0 }),
    makeAsset({ byteLength: 0 }),
    makeAsset({ sha256: "not-a-hash" }),
    makeAsset({ mimeType: "application/octet-stream" }),
  ]);

  assert.equal(assets.length, 1);
  assert.equal(assets[0].name, "Loop.wav");
});

test("valid clips retain trim, position, gain and fade metadata", () => {
  const assets = parseMusicAudioAssets([makeAsset()]);
  const clips = parseMusicAudioClips([makeClip()], assets);

  assert.equal(clips.length, 1);
  assert.deepEqual(clips[0], makeClip());
});

test("clips must reference a known asset", () => {
  const clips = parseMusicAudioClips(
    [makeClip({ assetId: "missing_asset" })],
    parseMusicAudioAssets([makeAsset()]),
  );

  assert.deepEqual(clips, []);
});

test("invalid clip ranges, positions, gain and fades are rejected", () => {
  const assets = parseMusicAudioAssets([makeAsset()]);
  const invalid = [
    makeClip({ startStep: -1 }),
    makeClip({ startStep: 16 * 128 }),
    makeClip({ sourceStartSeconds: -0.1 }),
    makeClip({ sourceEndSeconds: 3.1 }),
    makeClip({ sourceEndSeconds: 0.25 }),
    makeClip({ gain: -0.1 }),
    makeClip({ gain: MAX_MUSIC_AUDIO_GAIN + 0.1 }),
    makeClip({ fadeInSeconds: -0.1 }),
    makeClip({ fadeOutSeconds: 3 }),
  ];

  assert.deepEqual(parseMusicAudioClips(invalid, assets), []);
});

test("duplicate clip IDs are discarded", () => {
  const assets = parseMusicAudioAssets([makeAsset()]);
  const clips = parseMusicAudioClips([
    makeClip(),
    makeClip({ startStep: 32 }),
  ], assets);

  assert.equal(clips.length, 1);
  assert.equal(clips[0].startStep, 16);
});

test("project parser preserves valid audio metadata and filters broken references", () => {
  const project = parseMusicProject(JSON.stringify({
    bpm: 110,
    audioAssets: [makeAsset()],
    audioClips: [
      makeClip(),
      makeClip({ id: "orphan_clip", assetId: "missing_asset" }),
    ],
  }));

  assert.equal(project.audioAssets.length, 1);
  assert.equal(project.audioClips.length, 1);
  assert.equal(project.audioClips[0].assetId, project.audioAssets[0].id);
});

test("moving a clip changes only its timeline position immutably", () => {
  const original = [makeClip(), makeClip({ id: "clip_02", startStep: 40 })];
  const moved = moveMusicAudioClip(original, "clip_01", 32);

  assert.equal(moved[0].startStep, 32);
  assert.equal(moved[1].startStep, 40);
  assert.equal(original[0].startStep, 16);
  assert.notEqual(moved, original);
});

test("invalid clip moves leave the original collection untouched", () => {
  const original = [makeClip()];

  assert.equal(moveMusicAudioClip(original, "clip_01", -1), original);
  assert.equal(moveMusicAudioClip(original, "clip_01", 16 * 128), original);
  assert.equal(moveMusicAudioClip(original, "missing", 32), original);
});

test("trimming the leading edge moves the clip by the nearest musical step", () => {
  const original = [makeClip()];
  const trimmed = trimMusicAudioClip(
    original,
    "clip_01",
    0.5,
    2.5,
    3,
    60,
  );

  assert.equal(trimmed[0].sourceStartSeconds, 0.5);
  assert.equal(trimmed[0].sourceEndSeconds, 2.5);
  assert.equal(trimmed[0].startStep, 17);
  assert.equal(original[0].sourceStartSeconds, 0.25);
  assert.equal(original[0].startStep, 16);
});

test("invalid trims and trims outside the source asset are rejected", () => {
  const original = [makeClip()];

  assert.equal(
    trimMusicAudioClip(original, "clip_01", 2, 1, 3, 120),
    original,
  );
  assert.equal(
    trimMusicAudioClip(original, "clip_01", 0, 4, 3, 120),
    original,
  );
  assert.equal(
    trimMusicAudioClip(original, "clip_01", 0, 2, 3, Number.NaN),
    original,
  );
});

test("splitting creates two source-contiguous clips without an artificial fade", () => {
  const original = [makeClip()];
  const split = splitMusicAudioClip(original, "clip_01", 20, 60, "clip_02");

  assert.equal(split.length, 2);
  assert.equal(split[0].id, "clip_01");
  assert.equal(split[1].id, "clip_02");
  assert.equal(split[0].sourceEndSeconds, 1.25);
  assert.equal(split[1].sourceStartSeconds, 1.25);
  assert.equal(split[0].startStep, 16);
  assert.equal(split[1].startStep, 20);
  assert.equal(split[0].fadeOutSeconds, 0);
  assert.equal(split[1].fadeInSeconds, 0);
  assert.equal(split[0].fadeInSeconds, original[0].fadeInSeconds);
  assert.equal(split[1].fadeOutSeconds, original[0].fadeOutSeconds);
  assert.equal(original.length, 1);
});

test("splits reject boundary positions, invalid BPM and duplicate IDs", () => {
  const original = [makeClip()];

  assert.equal(
    splitMusicAudioClip(original, "clip_01", 16, 120, "clip_02"),
    original,
  );
  assert.equal(
    splitMusicAudioClip(original, "clip_01", 100, 120, "clip_02"),
    original,
  );
  assert.equal(
    splitMusicAudioClip(original, "clip_01", 20, 0, "clip_02"),
    original,
  );
  assert.equal(
    splitMusicAudioClip(original, "clip_01", 20, 120, "clip_01"),
    original,
  );
});

test("clip gain changes immutably and rejects values outside the supported range", () => {
  const original = [makeClip()];
  const changed = setMusicAudioClipGain(original, "clip_01", 1.5);

  assert.equal(changed[0].gain, 1.5);
  assert.equal(original[0].gain, 0.8);
  assert.equal(setMusicAudioClipGain(original, "clip_01", -1), original);
  assert.equal(
    setMusicAudioClipGain(original, "clip_01", MAX_MUSIC_AUDIO_GAIN + 1),
    original,
  );
});

test("clip fades change independently and cannot exceed the clip duration", () => {
  const original = [makeClip()];
  const changed = setMusicAudioClipFades(original, "clip_01", 0.5, 0.75);

  assert.equal(changed[0].fadeInSeconds, 0.5);
  assert.equal(changed[0].fadeOutSeconds, 0.75);
  assert.equal(original[0].fadeInSeconds, 0.1);
  assert.equal(setMusicAudioClipFades(original, "clip_01", -1, 0.2), original);
  assert.equal(setMusicAudioClipFades(original, "clip_01", 0.2, 3), original);
});

console.log(`\n${passed} Music audio clip model tests passed; 0 failed.`);
