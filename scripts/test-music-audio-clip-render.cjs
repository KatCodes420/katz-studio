const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

function loadTypeScriptModule(path, imports = {}) {
  const source = fs.readFileSync(path, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const moduleInstance = { exports: {} };
  const localRequire = (name) =>
    Object.prototype.hasOwnProperty.call(imports, name)
      ? imports[name]
      : require(name);

  new Function("module", "exports", "require", compiled)(
    moduleInstance,
    moduleInstance.exports,
    localRequire,
  );
  return moduleInstance.exports;
}

const model = loadTypeScriptModule("src/music/model.ts");
const playback = loadTypeScriptModule("src/music/audioClipPlayback.ts");
const {
  getMusicAudioClipRenderWindow,
  createMusicAudioClipRenderEnvelope,
} = loadTypeScriptModule("src/music/audioClipRender.ts", {
  "./model": model,
  "./audioClipPlayback": playback,
});

const studio = fs.readFileSync("src/components/MusicStudio.tsx", "utf8");

let passed = 0;
function test(name, callback) {
  callback();
  passed += 1;
  console.log(`PASS ${passed}: ${name}`);
}

function makeClip(overrides = {}) {
  return {
    id: "clip-1",
    assetId: "asset-1",
    startStep: 0,
    sourceStartSeconds: 0,
    sourceEndSeconds: 4,
    gain: 0.8,
    fadeInSeconds: 0,
    fadeOutSeconds: 0,
    ...overrides,
  };
}

test("full-song window preserves the clip's absolute arrangement position", () => {
  const clip = makeClip({ startStep: 17 });
  const window = getMusicAudioClipRenderWindow(clip, 8, 120, 0);
  const expected =
    model.MUSIC_STEPS * model.getMusicStepDuration(120) +
    model.getMusicStepTime(0, 1, 120, 0);

  assert.ok(window);
  assert.ok(Math.abs(window.startTime - expected) < 1e-9);
  assert.equal(window.sourceOffset, 0);
});

test("selected-bar window advances source offset for a clip crossing the bar boundary", () => {
  const clip = makeClip({
    startStep: 15,
    sourceStartSeconds: 1,
    sourceEndSeconds: 6,
  });
  const window = getMusicAudioClipRenderWindow(clip, 10, 120, 0, 1);

  assert.ok(window);
  assert.equal(window.startTime, 0);
  assert.ok(window.clipElapsedSeconds > 0);
  assert.ok(Math.abs(window.sourceOffset - (1 + window.clipElapsedSeconds)) < 1e-9);
  assert.ok(Math.abs(window.durationSeconds - (5 - window.clipElapsedSeconds)) < 1e-9);
});

test("selected-bar window retains the original source offset for a clip starting inside the bar", () => {
  const clip = makeClip({
    startStep: 17,
    sourceStartSeconds: 2,
    sourceEndSeconds: 5,
  });
  const window = getMusicAudioClipRenderWindow(clip, 8, 120, 0, 1);

  assert.ok(window);
  assert.equal(window.sourceOffset, 2);
  assert.ok(window.startTime > 0);
  assert.equal(window.clipElapsedSeconds, 0);
});

test("selected-bar render excludes clips ending before the bar", () => {
  const clip = makeClip({ sourceEndSeconds: 0.5 });
  assert.equal(getMusicAudioClipRenderWindow(clip, 8, 120, 0, 1), null);
});

test("selected-bar render excludes clips beginning in a later bar", () => {
  const clip = makeClip({ startStep: model.MUSIC_STEPS * 2 });
  assert.equal(getMusicAudioClipRenderWindow(clip, 8, 120, 0, 1), null);
});

test("source range is clamped to the decoded asset duration", () => {
  const clip = makeClip({
    sourceStartSeconds: 2,
    sourceEndSeconds: 8,
  });
  const window = getMusicAudioClipRenderWindow(clip, 5, 120, 0);

  assert.ok(window);
  assert.equal(window.sourceOffset, 2);
  assert.equal(window.durationSeconds, 3);
});

test("swing-aware placement uses the same step timing as the arrangement", () => {
  const clip = makeClip({ startStep: 3 });
  const window = getMusicAudioClipRenderWindow(clip, 8, 120, 60);
  const expected = model.getMusicStepTime(0, 3, 120, 60);

  assert.ok(window);
  assert.ok(Math.abs(window.startTime - expected) < 1e-9);
});

test("render envelope preserves fade progress for a sliced clip", () => {
  const clip = makeClip({
    sourceEndSeconds: 4,
    gain: 1,
    fadeInSeconds: 2,
    fadeOutSeconds: 2,
  });
  const envelope = createMusicAudioClipRenderEnvelope(clip, 0.5, 2.5);

  assert.equal(envelope.length, 64);
  assert.ok(Math.abs(envelope[0] - 0.25) < 0.01);
  assert.ok(Math.abs(envelope[envelope.length - 1] - 0.5) < 0.01);
});

test("render envelope preserves a constant gain when there are no fades", () => {
  const clip = makeClip({ gain: 0.35 });
  const envelope = createMusicAudioClipRenderEnvelope(clip, 1, 2);

  assert.equal(envelope.length, 64);
  for (const value of envelope) {
    assert.ok(Math.abs(value - 0.35) < 1e-6);
  }
});

test("renderer routes decoded audio clips through their dedicated mixer channel", () => {
  assert.match(studio, /audioClipAssetBytes/);
  assert.match(studio, /context\.decodeAudioData/);
  assert.match(studio, /gainNode\.connect\(nodes\.channels\.audioClips\.gain\)/);
  assert.match(studio, /source\.start\(\s*renderWindow\.startTime,\s*renderWindow\.sourceOffset,\s*duration,/s);
});

test("audio-only rendering excludes instrument note and drum scheduling", () => {
  assert.match(studio, /isClipStep && !options\.audioClipsOnly/);
  assert.match(studio, /audioClipsOnly\s*\?\s*null\s*:\s*await beginMusicVst3OfflineRender/);
});

test("audio clips are offered as a separate stem and included in all-stems ZIP", () => {
  assert.match(studio, /value="audioClips"/);
  assert.match(studio, /audioClipsOnly: true/);
  assert.match(studio, /name: "audio-clips\.wav"/);
});

console.log(`\n${passed} audio clip offline-render tests passed.`);
