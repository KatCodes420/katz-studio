const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

const source = fs.readFileSync("src/music/model.ts", "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022
  }
}).outputText;

const moduleInstance = { exports: {} };
new Function("module", "exports", compiled)(moduleInstance, moduleInstance.exports);

const synthSource = fs.readFileSync("src/music/synth.ts", "utf8");
const synthCompiled = ts.transpileModule(synthSource, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022
  }
}).outputText;
const synthModule = { exports: {} };
new Function("module", "exports", synthCompiled)(synthModule, synthModule.exports);
const { createMusicVoicePlan } = synthModule.exports;

const performanceSource = fs.readFileSync("src/music/performance.ts", "utf8");
const performanceCompiled = ts.transpileModule(performanceSource, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022
  }
}).outputText;
const performanceModule = { exports: {} };
new Function("module", "exports", performanceCompiled)(
  performanceModule,
  performanceModule.exports
);
const {
  summarizeMusicSchedulerSamples,
  getMusicAudioLatencyMetrics,
} = performanceModule.exports;

const {
  MUSIC_STEPS,
  MUSIC_BARS,
  MAX_MUSIC_BARS,
  appendMusicBar,
  removeMusicBarAt,
  createDefaultMusicArrangement,
  createDefaultMusicMixer,
  createDefaultMusicInstrument,
  MUSIC_BUILT_IN_PRESETS,
  createDefaultMusicEffects,
  parseMusicDrumSamples,
  parseMusicDrumSampleSettings,
  parseMusicInstrument,
  parseMusicEffects,
  isMusicArrangement,
  toggleMusicBar,
  MUSIC_TRACKS,
  MUSIC_PITCH_MIN,
  MUSIC_PITCH_MAX,
  clampMusicBpm,
  clampMusicMasterVolume,
  clampMusicSwing,
  createDefaultMusicPattern,
  createMusicBars,
  cloneMusicBar,
  createEmptyMusicPattern,
  getMusicBarDuration,
  getMusicStepDuration,
  getMusicStepIndex,
  getMusicStepTime,
  getMusicTapBpm,
  getMusicTracksForStep,
  getMusicNotesForStep,
  getMusicNoteFrequency,
  isMusicSteps,
  isMusicNote,
  parseMusicNotes,
  parseMusicProject,
  toggleMusicNote,
  moveMusicNote,
  quantizeMusicNote,
  updateMusicNote,
  placeMusicNoteGroup,
  copyMusicBarGroup,
  pasteMusicBarGroup,
  duplicateMusicBarGroup,
  clearMusicBarGroup,
  getMusicSampleSliceBounds,
  getMusicArrangementPlaybackStep,
  createMusicStemMixer,
  toggleMusicStep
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

const expectedArrangement = Array(8).fill(true);
const expectedDrumSampleSettings = {
  kick: { start: 0, end: 1, volume: 1, slices: 1 },
  snare: { start: 0, end: 1, volume: 1, slices: 1 },
  hat: { start: 0, end: 1, volume: 1, slices: 1 }
};

const expectedDefault = {
  kick:  [true, false, false, false, false, false, false, false, true, false, false, false, false, false, false, false],
  snare: [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false],
  hat:   [true, false, true, false, true, false, true, false, true, false, true, false, true, false, true, false]
};

test("The DAW pattern is one 16-step bar with three drum channels", () => {
  assert.equal(MUSIC_STEPS, 16);
  assert.deepEqual(MUSIC_TRACKS.map(track => track.id), ["kick", "snare", "hat"]);
  for (const track of MUSIC_TRACKS) assert.equal(expectedDefault[track.id].length, MUSIC_STEPS);
});

test("Default pattern has the expected kick, snare and hat arrangement", () => {
  assert.deepEqual(createDefaultMusicPattern(), expectedDefault);
});

test("Default patterns are independent between projects", () => {
  const first = createDefaultMusicPattern();
  const second = createDefaultMusicPattern();
  first.kick[0] = false;
  assert.equal(second.kick[0], true);
  assert.notEqual(first.kick, second.kick);
});

test("Cloned clips deeply isolate drum steps and melody notes", () => {
  const original = {
    pattern: createEmptyMusicPattern(),
    notes: [{ pitch: 60, start: 0, length: 1, velocity: 90 }]
  };
  original.pattern.kick[0] = true;

  const copy = cloneMusicBar(original);
  copy.pattern.kick[0] = false;
  copy.notes[0].velocity = 1;

  assert.equal(original.pattern.kick[0], true);
  assert.equal(original.notes[0].velocity, 90);
  assert.notEqual(copy.pattern.kick, original.pattern.kick);
  assert.notEqual(copy.notes[0], original.notes[0]);
});

test("Moving and resizing notes respects pitch, bar and overlap limits", () => {
  const notes = [
    { pitch: 60, start: 0, length: 2, velocity: 90 },
    { pitch: 60, start: 5, length: 2, velocity: 80 },
    { pitch: 62, start: 2, length: 2, velocity: 75 }
  ];

  const moved = moveMusicNote(notes, 60, 0, 62, 7);
  assert.deepEqual(moved.find(note => note.pitch === 62 && note.start === 7),
    { pitch: 62, start: 7, length: 2, velocity: 90 });
  assert.equal(notes[0].pitch, 60);

  assert.strictEqual(moveMusicNote(notes, 60, 0, 60, 4), notes);
  assert.strictEqual(moveMusicNote(notes, 60, 0, MUSIC_PITCH_MIN - 1, 2), notes);
  assert.strictEqual(moveMusicNote(notes, 60, 0, 60, 15), notes);
  assert.strictEqual(updateMusicNote(notes, 60, 0, { length: 6 }), notes);
});

test("Quantization snaps note starts and ends", () => {
  const notes = [
    { pitch: 60, start: 1, length: 3, velocity: 90 },
    { pitch: 60, start: 8, length: 2, velocity: 80 }
  ];
  const result = quantizeMusicNote(notes, 60, 1, 4);
  assert.deepEqual(result[0], {
    pitch: 60, start: 0, length: 4, velocity: 90
  });
  assert.equal(notes[0].start, 1);

  const collision = [
    { pitch: 60, start: 1, length: 5, velocity: 90 },
    { pitch: 60, start: 6, length: 2, velocity: 80 }
  ];
  assert.strictEqual(quantizeMusicNote(collision, 60, 1, 4), collision);
  assert.strictEqual(quantizeMusicNote(notes, 60, 1, 3), notes);
});

test("Empty pattern contains sixteen disabled steps per channel", () => {
  const pattern = createEmptyMusicPattern();
  for (const track of MUSIC_TRACKS) {
    assert.equal(pattern[track.id].length, MUSIC_STEPS);
    assert.equal(pattern[track.id].some(Boolean), false);
  }
});

test("Tempo is clamped to 60–200 BPM and rounded to whole BPM", () => {
  assert.equal(clampMusicBpm(10), 60);
  assert.equal(clampMusicBpm(240), 200);
  assert.equal(clampMusicBpm(119.6), 120);
  assert.equal(clampMusicBpm(119.4), 119);
});

test("Tap tempo averages recent valid beat intervals", () => {
  assert.equal(getMusicTapBpm([0]), null);
  assert.equal(getMusicTapBpm([0, 500]), 120);
  assert.equal(getMusicTapBpm([0, 500, 1000, 1500, 2000]), 120);
  assert.equal(getMusicTapBpm([0, 750]), 80);
  assert.equal(getMusicTapBpm([0, 1000]), 60);
  assert.equal(getMusicTapBpm([0, 200]), 200);
  assert.equal(getMusicTapBpm([0, 100]), null);
  assert.equal(getMusicTapBpm([0, 2500]), null);
});

test("Drum sample trim and volume settings persist and clamp", () => {
  assert.deepEqual(parseMusicDrumSampleSettings(null), expectedDrumSampleSettings);
  assert.deepEqual(
    parseMusicDrumSampleSettings({
      kick: { start: -1, end: 0.7, volume: 1.5 },
      snare: { start: 0.8, end: 0.2, volume: -1 },
      hat: { start: 0.25, end: 0.75, volume: 0.4, slices: 1 }
    }),
    {
      kick: { start: 0, end: 0.7, volume: 1, slices: 1 },
      snare: { start: 0.8, end: 0.81, volume: 0, slices: 1 },
      hat: { start: 0.25, end: 0.75, volume: 0.4, slices: 1 }
    }
  );

  const project = parseMusicProject(JSON.stringify({
    drumSampleSettings: { hat: { start: 0.1, end: 0.9, volume: 0.6, slices: 1 } }
  }));
  assert.deepEqual(project.drumSampleSettings.hat, {
    start: 0.1, end: 0.9, volume: 0.6, slices: 1
  });
});

test("Custom drum WAV samples persist and invalid sample data is rejected", () => {
  const kick = "data:audio/wav;base64,AA==";
  const loaded = parseMusicProject(JSON.stringify({
    drumSamples: { kick, snare: "not-a-wav", hat: null }
  }));
  assert.deepEqual(loaded.drumSamples, { kick, snare: null, hat: null });
  assert.deepEqual(parseMusicDrumSamples(null), { kick: null, snare: null, hat: null });
});

test("Master volume defaults to 100%, persists and clamps safely", () => {
  assert.equal(clampMusicMasterVolume(-0.5), 0);
  assert.equal(clampMusicMasterVolume(0.65), 0.65);
  assert.equal(clampMusicMasterVolume(2), 1);
  assert.equal(clampMusicMasterVolume(Number.NaN), 1);
  assert.equal(parseMusicProject(null).masterVolume, 1);
  assert.equal(parseMusicProject(JSON.stringify({ masterVolume: 0.4 })).masterVolume, 0.4);
  assert.equal(parseMusicProject(JSON.stringify({ masterVolume: 1.5 })).masterVolume, 1);
  assert.equal(parseMusicProject(JSON.stringify({ masterVolume: -1 })).masterVolume, 0);
  assert.equal(parseMusicProject(JSON.stringify({ masterVolume: "loud" })).masterVolume, 1);
});

test("Metronome defaults off and persists as a project setting", () => {
  assert.equal(parseMusicProject(null).metronome, false);
  assert.equal(parseMusicProject(JSON.stringify({ metronome: true })).metronome, true);
  assert.equal(parseMusicProject(JSON.stringify({ metronome: false })).metronome, false);
  assert.equal(parseMusicProject(JSON.stringify({ metronome: "on" })).metronome, false);
});

test("Swing defaults to straight timing and clamps to 0–100%", () => {
  assert.equal(clampMusicSwing(-10), 0);
  assert.equal(clampMusicSwing(45.6), 46);
  assert.equal(clampMusicSwing(150), 100);
  assert.equal(clampMusicSwing(Number.NaN), 0);
  assert.equal(parseMusicProject(JSON.stringify({ swing: 68 })).swing, 68);
  assert.equal(parseMusicProject(JSON.stringify({ swing: 150 })).swing, 100);
  assert.equal(parseMusicProject(JSON.stringify({ swing: -5 })).swing, 0);
  assert.equal(parseMusicProject(JSON.stringify({ bpm: 120 })).swing, 0);
});

test("Non-finite tempo falls back to 110 BPM", () => {
  assert.equal(clampMusicBpm(Number.NaN), 110);
  assert.equal(clampMusicBpm(Number.POSITIVE_INFINITY), 110);
});

test("Step validation requires exactly sixteen booleans", () => {
  assert.equal(isMusicSteps(Array(16).fill(false)), true);
  assert.equal(isMusicSteps(Array(15).fill(false)), false);
  assert.equal(isMusicSteps([...Array(15).fill(false), 1]), false);
  assert.equal(isMusicSteps(null), false);
});

test("Missing saved project loads the default 110 BPM pattern", () => {
  assert.deepEqual(parseMusicProject(null), { bpm: 110, swing: 0, metronome: false, masterVolume: 1, drumSamples: { kick: null, snare: null, hat: null }, drumSampleSettings: expectedDrumSampleSettings, pattern: expectedDefault, notes: [], bars: createMusicBars(expectedDefault), arrangement: expectedArrangement, mixer: createDefaultMusicMixer(), instrument: createDefaultMusicInstrument(), effects: createDefaultMusicEffects(), automation: [], audioAssets: [], audioClips: [], vst3Sidechains: {} });
});

test("Malformed saved JSON safely falls back to defaults", () => {
  assert.deepEqual(parseMusicProject("{not valid json"), { bpm: 110, swing: 0, metronome: false, masterVolume: 1, drumSamples: { kick: null, snare: null, hat: null }, drumSampleSettings: expectedDrumSampleSettings, pattern: expectedDefault, notes: [], bars: createMusicBars(expectedDefault), arrangement: expectedArrangement, mixer: createDefaultMusicMixer(), instrument: createDefaultMusicInstrument(), effects: createDefaultMusicEffects(), automation: [], audioAssets: [], audioClips: [], vst3Sidechains: {} });
});

test("Valid saved project restores tempo and all three channels", () => {
  const saved = { bpm: 128, pattern: createEmptyMusicPattern() };
  saved.pattern.kick[3] = true;
  saved.pattern.hat[15] = true;
  const loaded = parseMusicProject(JSON.stringify(saved));
  assert.equal(loaded.bpm, 128);
  assert.equal(loaded.pattern.kick[3], true);
  assert.equal(loaded.pattern.hat[15], true);
  assert.equal(loaded.pattern.snare.some(Boolean), false);
});

test("Loaded tempo is clamped to the supported range", () => {
  assert.equal(parseMusicProject(JSON.stringify({ bpm: 20 })).bpm, 60);
  assert.equal(parseMusicProject(JSON.stringify({ bpm: 500 })).bpm, 200);
});

test("Invalid saved channels fall back independently without discarding valid data", () => {
  const raw = {
    bpm: 124,
    pattern: {
      kick: Array(16).fill(false),
      snare: Array(4).fill(true),
      hat: [...Array(15).fill(false), true]
    }
  };
  const loaded = parseMusicProject(JSON.stringify(raw));
  assert.equal(loaded.bpm, 124);
  assert.deepEqual(loaded.pattern.kick, Array(16).fill(false));
  assert.deepEqual(loaded.pattern.snare, expectedDefault.snare);
  assert.equal(loaded.pattern.hat[15], true);
});

test("Invalid top-level saved values safely use defaults", () => {
  assert.deepEqual(parseMusicProject("null"), { bpm: 110, swing: 0, metronome: false, masterVolume: 1, drumSamples: { kick: null, snare: null, hat: null }, drumSampleSettings: expectedDrumSampleSettings, pattern: expectedDefault, notes: [], bars: createMusicBars(expectedDefault), arrangement: expectedArrangement, mixer: createDefaultMusicMixer(), instrument: createDefaultMusicInstrument(), effects: createDefaultMusicEffects(), automation: [], audioAssets: [], audioClips: [], vst3Sidechains: {} });
  assert.deepEqual(parseMusicProject("[]"), { bpm: 110, swing: 0, metronome: false, masterVolume: 1, drumSamples: { kick: null, snare: null, hat: null }, drumSampleSettings: expectedDrumSampleSettings, pattern: expectedDefault, notes: [], bars: createMusicBars(expectedDefault), arrangement: expectedArrangement, mixer: createDefaultMusicMixer(), instrument: createDefaultMusicInstrument(), effects: createDefaultMusicEffects(), automation: [], audioAssets: [], audioClips: [], vst3Sidechains: {} });
});

test("Mixer defaults create five centered unmuted channels", () => {
  const mixer = createDefaultMusicMixer();
  assert.deepEqual(Object.keys(mixer), ["kick", "snare", "hat", "melody", "audioClips"]);
  for (const channel of Object.values(mixer)) {
    assert.deepEqual(channel, { volume: 0.8, pan: 0, muted: false, solo: false, delaySend: 1, reverbSend: 1 });
  }
});

test("Mixer settings persist and clamp volume and pan", () => {
  const mixer = parseMusicProject(JSON.stringify({
    mixer: {
      kick: { volume: 0.45, pan: -0.5, muted: true, solo: false, delaySend: 1, reverbSend: 1 },
      melody: { volume: 1.5, pan: -3, muted: false, solo: true }
    }
  })).mixer;
  assert.deepEqual(mixer.kick, { volume: 0.45, pan: -0.5, muted: true, solo: false, delaySend: 1, reverbSend: 1 });
  assert.deepEqual(mixer.melody, { volume: 1, pan: -1, muted: false, solo: true, delaySend: 1, reverbSend: 1 });
});

test("Invalid Mixer settings safely use channel defaults", () => {
  const mixer = parseMusicProject(JSON.stringify({
    mixer: { kick: { volume: -1, pan: 4, muted: "yes", solo: 0 }, snare: null }
  })).mixer;
  assert.deepEqual(mixer.kick, { volume: 0, pan: 1, muted: false, solo: false, delaySend: 1, reverbSend: 1 });
  assert.deepEqual(mixer.snare, { volume: 0.8, pan: 0, muted: false, solo: false, delaySend: 1, reverbSend: 1 });
});

test("VST3 sidechain routing persists per plugin class and bus index", () => {
  const classA = "0123456789abcdef0123456789abcdef";
  const classB = "fedcba9876543210fedcba9876543210";
  const loaded = parseMusicProject(JSON.stringify({
    vst3Sidechains: {
      [classA]: { "1": "kick", "2": "audioClips" },
      [classB]: { "1": "snare" },
    },
  }));

  assert.deepEqual(loaded.vst3Sidechains, {
    [classA]: { "1": "kick", "2": "audioClips" },
    [classB]: { "1": "snare" },
  });
});

test("Invalid VST3 sidechain plugin IDs, bus indexes and tracks are rejected", () => {
  const validClassId = "0123456789abcdef0123456789abcdef";
  const loaded = parseMusicProject(JSON.stringify({
    vst3Sidechains: {
      "not-a-class-id": { "1": "kick" },
      [validClassId]: {
        "-1": "kick",
        "16": "snare",
        "bad": "hat",
        "1": "master",
        "2": "melody",
      },
    },
  }));

  assert.deepEqual(loaded.vst3Sidechains, {
    [validClassId]: { "2": "melody" },
  });
});

test("Instrument defaults use triangle waveform and expected filter settings", () => {
  assert.deepEqual(createDefaultMusicInstrument(), {
    voice: "classic",
    waveform: "triangle", filterCutoff: 5200, resonance: 0.8,
    attack: 0.01, decay: 0.22, sustain: 0.68, release: 0.3,
    layerWaveform: "off", layerMix: 0.25, layerDetune: 0,
    presets: []
  });
});

test("Instrument settings validate waveform and clamp filter controls", () => {
  assert.deepEqual(parseMusicInstrument({
    waveform: "square", filterCutoff: 15000, resonance: 20
  }), {
    voice: "classic",
    waveform: "square", filterCutoff: 12000, resonance: 12,
    attack: 0.01, decay: 0.22, sustain: 0.68, release: 0.3,
    layerWaveform: "off", layerMix: 0.25, layerDetune: 0,
    presets: []
  });
  assert.deepEqual(parseMusicInstrument({ waveform: "invalid" }), createDefaultMusicInstrument());
});

test("Instrument voice modes validate and preserve backward compatibility", () => {
  assert.equal(parseMusicInstrument({}).voice, "classic");
  assert.equal(parseMusicInstrument({ voice: "unknown" }).voice, "classic");

  for (const voice of ["classic", "fm", "pluck", "organ", "supersaw", "sub", "brass", "reed", "metallic"]) {
    assert.equal(parseMusicInstrument({ voice }).voice, voice);
  }

  const saved = parseMusicInstrument({
    voice: "fm",
    presets: [{ name: "Saved Organ", settings: { voice: "organ" } }],
  });
  assert.equal(saved.voice, "fm");
  assert.equal(saved.presets[0].settings.voice, "organ");
});

test("Built-in presets include dedicated FM, pluck, organ and supersaw voices", () => {
  const voices = new Map(
    MUSIC_BUILT_IN_PRESETS.map((preset) => [preset.name, preset.settings.voice])
  );
  assert.equal(voices.get("FM Bell"), "fm");
  assert.equal(voices.get("Mallet Pluck"), "pluck");
  assert.equal(voices.get("Drawbar Organ"), "organ");
  assert.equal(voices.get("Supersaw Lead"), "supersaw");
});

test("Classic synth voice preserves the selected waveform and optional layer", () => {
  const plan = createMusicVoicePlan({
    ...createDefaultMusicInstrument(),
    voice: "classic",
    waveform: "square",
    layerWaveform: "sine",
    layerMix: 0.3,
    layerDetune: 7,
  });
  assert.equal(plan.envelope, "adsr");
  assert.equal(plan.fm, null);
  assert.deepEqual(plan.oscillators, [
    { waveform: "square", frequencyRatio: 1, detuneCents: 0, gain: 1 },
    { waveform: "sine", frequencyRatio: 1, detuneCents: 7, gain: 0.3 },
  ]);
});

test("FM voice uses a sine carrier and a harmonic-ratio modulator", () => {
  const plan = createMusicVoicePlan({
    ...createDefaultMusicInstrument(),
    voice: "fm",
  });
  assert.equal(plan.oscillators.length, 1);
  assert.equal(plan.oscillators[0].waveform, "sine");
  assert.deepEqual(plan.fm, { frequencyRatio: 2, modulationIndex: 1.4 });
  assert.equal(plan.envelope, "adsr");
});

test("Pluck voice combines harmonics and uses a percussive envelope", () => {
  const plan = createMusicVoicePlan({
    ...createDefaultMusicInstrument(),
    voice: "pluck",
  });
  assert.deepEqual(plan.oscillators.map((item) => item.frequencyRatio), [1, 2]);
  assert.equal(plan.envelope, "pluck");
  assert.equal(plan.pluckDecaySeconds, 0.34);
});

test("Organ voice creates four additive harmonics", () => {
  const plan = createMusicVoicePlan({
    ...createDefaultMusicInstrument(),
    voice: "organ",
  });
  assert.deepEqual(plan.oscillators.map((item) => item.frequencyRatio), [1, 2, 3, 4]);
  assert.ok(Math.abs(plan.oscillators.reduce((sum, item) => sum + item.gain, 0) - 1) < 0.0001);
  assert.equal(plan.fm, null);
});

test("Supersaw voice creates five detuned saw oscillators with normalized mix", () => {
  const plan = createMusicVoicePlan({
    ...createDefaultMusicInstrument(),
    voice: "supersaw",
  });
  assert.deepEqual(plan.oscillators.map((item) => item.detuneCents), [-16, -8, 0, 8, 16]);
  assert.ok(plan.oscillators.every((item) => item.waveform === "sawtooth"));
  assert.ok(Math.abs(plan.oscillators.reduce((sum, item) => sum + item.gain, 0) - 1) < 0.0001);
});

test("Effects settings clamp delay and reverb controls", () => {
  assert.deepEqual(parseMusicEffects({
    delayMix: 1.5, delayTime: -1, delayFeedback: 2, reverbMix: -0.5
  }), {
    delayMix: 1, delayTime: 0.05, delayFeedback: 0.85, reverbMix: 0,
    eqLow: 0, eqMid: 0, eqHigh: 0,
    compressorEnabled: false, compressorThreshold: -18,
    compressorRatio: 4, compressorAttack: 0.003, compressorRelease: 0.25
  });
});

test("New projects include an enabled eight-bar arrangement", () => {
  assert.equal(MUSIC_BARS, 8);
  assert.deepEqual(createDefaultMusicArrangement(), expectedArrangement);
  assert.equal(isMusicArrangement(expectedArrangement), true);
});

test("Playlist bar toggles are immutable and preserve other bars", () => {
  const original = createDefaultMusicArrangement();
  const updated = toggleMusicBar(original, 2);
  assert.equal(original[2], true);
  assert.equal(updated[2], false);
  assert.equal(updated[1], true);
  assert.notEqual(updated, original);
  assert.equal(toggleMusicBar(original, -1), original);
});

test("Invalid saved arrangements safely use the default eight bars", () => {
  const loaded = parseMusicProject(JSON.stringify({ arrangement: [true, false] }));
  assert.deepEqual(loaded.arrangement, expectedArrangement);
});

test("Projects parse variable bar counts while retaining the eight-bar default", () => {
  const bars = createMusicBars(createEmptyMusicPattern(), [], 12);
  bars[10].pattern.kick[3] = true;
  const arrangement = createDefaultMusicArrangement(12);
  const loaded = parseMusicProject(JSON.stringify({
    bars,
    arrangement,
    automation: [{
      target: "masterVolume",
      points: [
        { step: 191, value: 0.75 },
        { step: 192, value: 0.5 },
      ],
    }],
  }));

  assert.equal(loaded.bars.length, 12);
  assert.equal(loaded.arrangement.length, 12);
  assert.equal(loaded.bars[10].pattern.kick[3], true);
  assert.deepEqual(loaded.automation[0].points, [
    { step: 191, value: 0.75 },
  ]);
  assert.equal(createMusicBars(createEmptyMusicPattern(), [], MAX_MUSIC_BARS + 1).length, MAX_MUSIC_BARS);
});

test("Appending a bar creates an empty enabled clip without mutating the project", () => {
  const bars = createMusicBars(createDefaultMusicPattern());
  const arrangement = createDefaultMusicArrangement();
  const result = appendMusicBar(bars, arrangement);

  assert.ok(result);
  assert.equal(result.bars.length, 9);
  assert.equal(result.arrangement.length, 9);
  assert.equal(result.arrangement[8], true);
  assert.deepEqual(result.bars[8].pattern, createEmptyMusicPattern());
  assert.deepEqual(result.bars[8].notes, []);
  assert.equal(bars.length, 8);
  assert.equal(arrangement.length, 8);

  const maximumBars = createMusicBars(createEmptyMusicPattern(), [], MAX_MUSIC_BARS);
  assert.equal(appendMusicBar(maximumBars, createDefaultMusicArrangement(MAX_MUSIC_BARS)), null);
});

test("Removing a bar shifts later clips, arrangement states and automation together", () => {
  const bars = createMusicBars(createEmptyMusicPattern(), [], 5);
  bars[1].pattern.kick[2] = true;
  bars[3].pattern.snare[4] = true;
  const arrangement = [true, false, true, false, true];
  const automation = [{
    target: "masterVolume",
    points: [
      { step: 4, value: 0.4 },
      { step: 17, value: 0.5 },
      { step: 55, value: 0.8 },
    ],
  }];

  const result = removeMusicBarAt(bars, arrangement, automation, 1);
  assert.ok(result);
  assert.equal(result.bars.length, 4);
  assert.equal(result.bars[2].pattern.snare[4], true);
  assert.deepEqual(result.arrangement, [true, true, false, true]);
  assert.deepEqual(result.automation[0].points, [
    { step: 4, value: 0.4 },
    { step: 39, value: 0.8 },
  ]);
  assert.equal(bars.length, 5);
  assert.equal(automation[0].points[2].step, 55);
  assert.equal(removeMusicBarAt(result.bars, result.arrangement, result.automation, -1), null);
  assert.equal(removeMusicBarAt(result.bars.slice(0, 1), [true], [], 0), null);
});

test("Playlist group copy and paste support bars beyond the original eight", () => {
  const bars = createMusicBars(createEmptyMusicPattern(), [], 12);
  bars[10].pattern.hat[7] = true;
  const arrangement = createDefaultMusicArrangement(12);
  arrangement[10] = false;

  const copied = copyMusicBarGroup(bars, arrangement, [10]);
  assert.equal(copied[0].offset, 0);
  const pasted = pasteMusicBarGroup(bars, arrangement, copied, 11);
  assert.ok(pasted);
  assert.equal(pasted.bars[11].pattern.hat[7], true);
  assert.equal(pasted.arrangement[11], false);
});

test("Playback wraps at the actual end of a twelve-bar arrangement", () => {
  assert.deepEqual(
    getMusicArrangementPlaybackStep(191, false, 0, 11, 12),
    { step: 191, nextStep: 0 },
  );
  assert.deepEqual(
    getMusicArrangementPlaybackStep(0, true, 9, 11, 12),
    { step: 144, nextStep: 145 },
  );
});

test("A sixteenth-note step lasts 250 ms at 60 BPM", () => {
  assert.equal(getMusicStepDuration(60), 0.25);
});

test("Step duration scales correctly at 120 and 200 BPM", () => {
  assert.equal(getMusicStepDuration(120), 0.125);
  assert.ok(Math.abs(getMusicStepDuration(200) - 0.075) < 1e-12);
});

test("One 4/4 bar lasts four seconds at 60 BPM and two at 120 BPM", () => {
  assert.equal(getMusicBarDuration(60), 4);
  assert.equal(getMusicBarDuration(120), 2);
});

test("Step time advances evenly from the bar start", () => {
  assert.equal(getMusicStepTime(10, 0, 120), 10);
  assert.equal(getMusicStepTime(10, 1, 120), 10.125);
  assert.equal(getMusicStepTime(10, 15, 120), 11.875);
});

test("Swing delays alternating sixteenth steps without moving downbeats", () => {
  assert.equal(getMusicStepTime(10, 0, 120, 100), 10);
  assert.ok(Math.abs(getMusicStepTime(10, 1, 120, 100) - 10.1666666667) < 1e-9);
  assert.equal(getMusicStepTime(10, 2, 120, 100), 10.25);
  assert.ok(Math.abs(getMusicStepTime(10, 3, 120, 100) - 10.4166666667) < 1e-9);
  assert.equal(getMusicStepTime(10, 1, 120, 0), 10.125);
});

test("Step index wraps at bar boundaries, including negative values", () => {
  assert.equal(getMusicStepIndex(0), 0);
  assert.equal(getMusicStepIndex(15), 15);
  assert.equal(getMusicStepIndex(16), 0);
  assert.equal(getMusicStepIndex(17), 1);
  assert.equal(getMusicStepIndex(-1), 15);
  assert.equal(getMusicStepIndex(Number.NaN), 0);
});

test("Active tracks for a step are returned in channel-rack order", () => {
  const pattern = createEmptyMusicPattern();
  pattern.kick[3] = true;
  pattern.hat[3] = true;
  pattern.snare[3] = true;
  assert.deepEqual(getMusicTracksForStep(pattern, 3), ["kick", "snare", "hat"]);
  assert.deepEqual(getMusicTracksForStep(pattern, 2), []);
});

test("Track lookup rejects out-of-range step indices", () => {
  const pattern = createDefaultMusicPattern();
  assert.deepEqual(getMusicTracksForStep(pattern, -1), []);
  assert.deepEqual(getMusicTracksForStep(pattern, 16), []);
});

test("Toggling a step updates only the selected channel immutably", () => {
  const original = createEmptyMusicPattern();
  const updated = toggleMusicStep(original, "kick", 5);
  assert.equal(original.kick[5], false);
  assert.equal(updated.kick[5], true);
  assert.equal(updated.snare, original.snare);
  assert.notEqual(updated.kick, original.kick);
});

test("Toggling an enabled step turns it off", () => {
  const original = createDefaultMusicPattern();
  const updated = toggleMusicStep(original, "kick", 0);
  assert.equal(updated.kick[0], false);
});

test("Invalid step toggles are ignored safely", () => {
  const original = createEmptyMusicPattern();
  assert.equal(toggleMusicStep(original, "kick", -1), original);
  assert.equal(toggleMusicStep(original, "kick", 16), original);
});

test("New projects include an empty melody without changing the drum pattern", () => {
  const loaded = parseMusicProject(null);
  assert.deepEqual(loaded.notes, []);
  assert.deepEqual(loaded.pattern, expectedDefault);
});

test("Older saved projects load with an empty Piano Roll", () => {
  const legacy = { bpm: 132, pattern: createDefaultMusicPattern() };
  const loaded = parseMusicProject(JSON.stringify(legacy));
  assert.equal(loaded.bpm, 132);
  assert.deepEqual(loaded.notes, []);
  assert.deepEqual(loaded.pattern, legacy.pattern);
});

test("Piano Roll pitch range is exactly two octaves from C4 to B5", () => {
  assert.equal(MUSIC_PITCH_MIN, 60);
  assert.equal(MUSIC_PITCH_MAX, 83);
  assert.equal(MUSIC_PITCH_MAX - MUSIC_PITCH_MIN + 1, 24);
});

test("Valid melody notes are saved and restored", () => {
  const notes = [
    { pitch: 60, start: 0, length: 4, velocity: 100 },
    { pitch: 69, start: 7, length: 2, velocity: 64 }
  ];
  const loaded = parseMusicProject(JSON.stringify({
    bpm: 124, pattern: createEmptyMusicPattern(), notes
  }));
  assert.deepEqual(loaded.notes, notes);
});

test("Malformed and out-of-range melody notes are discarded safely", () => {
  const loaded = parseMusicNotes([
    { pitch: 60, start: 0, length: 1, velocity: 100 },
    { pitch: 59, start: 0, length: 1, velocity: 100 },
    { pitch: 84, start: 0, length: 1, velocity: 100 },
    { pitch: 60, start: 15, length: 2, velocity: 100 },
    { pitch: 60, start: 1, length: 1, velocity: 0 },
    { pitch: 60, start: 1, length: 1, velocity: 128 },
    null
  ]);
  assert.deepEqual(loaded, [{ pitch: 60, start: 0, length: 1, velocity: 100 }]);
});

test("Duplicate notes at the same pitch and step are removed when loading", () => {
  const loaded = parseMusicNotes([
    { pitch: 64, start: 2, length: 1, velocity: 80 },
    { pitch: 64, start: 2, length: 3, velocity: 90 }
  ]);
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].length, 1);
});

test("Adding a Piano Roll note uses one step and default velocity", () => {
  const original = [];
  const updated = toggleMusicNote(original, 60, 3);
  assert.deepEqual(updated, [{ pitch: 60, start: 3, length: 1, velocity: 100 }]);
  assert.deepEqual(original, []);
});

test("Removing a Piano Roll note is immutable", () => {
  const original = [{ pitch: 60, start: 3, length: 2, velocity: 100 }];
  const updated = toggleMusicNote(original, 60, 3);
  assert.deepEqual(updated, []);
  assert.equal(original.length, 1);
});

test("Piano Roll rejects pitches and steps outside the supported range", () => {
  const original = [];
  assert.equal(toggleMusicNote(original, 59, 0), original);
  assert.equal(toggleMusicNote(original, 84, 0), original);
  assert.equal(toggleMusicNote(original, 60, -1), original);
  assert.equal(toggleMusicNote(original, 60, 16), original);
});

test("Note length and velocity can be edited without changing other notes", () => {
  const original = [
    { pitch: 60, start: 0, length: 1, velocity: 100 },
    { pitch: 64, start: 4, length: 2, velocity: 90 }
  ];
  const updated = updateMusicNote(original, 60, 0, { length: 4, velocity: 72 });
  assert.equal(updated[0].length, 4);
  assert.equal(updated[0].velocity, 72);
  assert.deepEqual(updated[1], original[1]);
  assert.equal(original[0].length, 1);
});

test("Note length and velocity are clamped to valid ranges", () => {
  const original = [{ pitch: 60, start: 14, length: 1, velocity: 100 }];
  const updated = updateMusicNote(original, 60, 14, { length: 99, velocity: 0 });
  assert.equal(updated[0].length, 2);
  assert.equal(updated[0].velocity, 1);
});

test("Notes can extend only to the end of the current bar", () => {
  const original = [{ pitch: 60, start: 15, length: 1, velocity: 100 }];
  const updated = updateMusicNote(original, 60, 15, { length: 8 });
  assert.equal(updated[0].length, 1);
});

test("Step lookup returns only melody notes starting on that step", () => {
  const notes = [
    { pitch: 60, start: 0, length: 4, velocity: 100 },
    { pitch: 64, start: 3, length: 1, velocity: 90 }
  ];
  assert.deepEqual(getMusicNotesForStep(notes, 0), [notes[0]]);
  assert.deepEqual(getMusicNotesForStep(notes, 3), [notes[1]]);
  assert.deepEqual(getMusicNotesForStep(notes, 2), []);
  assert.deepEqual(getMusicNotesForStep(notes, 16), []);
});

test("MIDI pitch conversion uses A4 as the 440 Hz reference", () => {
  assert.equal(getMusicNoteFrequency(69), 440);
  assert.ok(Math.abs(getMusicNoteFrequency(60) - 261.625565) < 0.001);
  assert.ok(Math.abs(getMusicNoteFrequency(72) - 523.251131) < 0.001);
});

test("Melody note validation checks pitch, bar position, length and velocity", () => {
  assert.equal(isMusicNote({ pitch: 72, start: 8, length: 4, velocity: 127 }), true);
  assert.equal(isMusicNote({ pitch: 72, start: 8, length: 9, velocity: 127 }), false);
  assert.equal(isMusicNote({ pitch: 72, start: 8, length: 4, velocity: 128 }), false);
  assert.equal(isMusicNote({ pitch: 84, start: 8, length: 1, velocity: 90 }), false);
});


test("Playlist group copy preserves gaps, active states and independent clips", () => {
  const bars = createMusicBars(createEmptyMusicPattern());
  bars[1].pattern.kick[2] = true;
  bars[3].notes = [{ pitch: 65, start: 4, length: 2, velocity: 90 }];
  bars[3].startStep = 2;
  bars[3].endStep = 12;
  const arrangement = Array(8).fill(true);
  arrangement[3] = false;

  const copied = copyMusicBarGroup(bars, arrangement, [3, 1, 1, -1, 8]);
  assert.deepEqual(copied.map(item => item.offset), [0, 2]);
  assert.deepEqual(copied.map(item => item.active), [true, false]);
  assert.equal(copied[1].clip.startStep, 2);
  assert.equal(copied[1].clip.endStep, 12);

  copied[0].clip.pattern.kick[2] = false;
  assert.equal(bars[1].pattern.kick[2], true);
});

test("Playlist group copy returns empty for no valid selections", () => {
  const bars = createMusicBars(createEmptyMusicPattern());
  assert.deepEqual(copyMusicBarGroup(bars, Array(8).fill(true), []), []);
  assert.deepEqual(copyMusicBarGroup(bars, Array(8).fill(true), [-1, 8]), []);
});

test("Playlist group paste preserves offsets, clips and arrangement states", () => {
  const bars = createMusicBars(createEmptyMusicPattern());
  bars[1].pattern.kick[3] = true;
  bars[3].notes = [{ pitch: 70, start: 6, length: 2, velocity: 100 }];
  bars[3].startStep = 3;
  bars[3].endStep = 14;

  const arrangement = Array(8).fill(true);
  arrangement[3] = false;
  const clipboard = copyMusicBarGroup(bars, arrangement, [1, 3]);
  const result = pasteMusicBarGroup(bars, arrangement, clipboard, 4);

  assert.deepEqual(result.targetIndices, [4, 6]);
  assert.equal(result.bars[4].pattern.kick[3], true);
  assert.equal(result.bars[6].notes[0].pitch, 70);
  assert.equal(result.bars[6].startStep, 3);
  assert.equal(result.bars[6].endStep, 14);
  assert.equal(result.arrangement[4], true);
  assert.equal(result.arrangement[6], false);

  result.bars[4].pattern.kick[3] = false;
  assert.equal(bars[1].pattern.kick[3], true);
});

test("Playlist group paste rejects invalid and out-of-range destinations", () => {
  const bars = createMusicBars(createEmptyMusicPattern());
  const clip = copyMusicBarGroup(bars, Array(8).fill(true), [0, 2]);
  assert.equal(pasteMusicBarGroup(bars, Array(8).fill(true), clip, 6), null);
  assert.equal(pasteMusicBarGroup(bars, Array(8).fill(true), clip, -1), null);
  assert.equal(pasteMusicBarGroup(bars, Array(8).fill(true), [], 0), null);
});

test("Playlist group duplication writes after the last selected bar", () => {
  const bars = createMusicBars(createEmptyMusicPattern());
  bars[1].pattern.snare[4] = true;
  bars[3].pattern.hat[7] = true;
  const arrangement = Array(8).fill(true);
  arrangement[3] = false;

  const result = duplicateMusicBarGroup(bars, arrangement, [3, 1]);
  assert.deepEqual(result.targetIndices, [4, 6]);
  assert.equal(result.bars[4].pattern.snare[4], true);
  assert.equal(result.bars[6].pattern.hat[7], true);
  assert.equal(result.arrangement[6], false);
  assert.equal(duplicateMusicBarGroup(bars, arrangement, [6, 7]), null);
});

test("Clearing selected bars removes content but preserves clip trim metadata", () => {
  const bars = createMusicBars(createDefaultMusicPattern());
  bars[2].notes = [{ pitch: 64, start: 3, length: 2, velocity: 80 }];
  bars[2].startStep = 4;
  bars[2].endStep = 13;

  const cleared = clearMusicBarGroup(bars, [2, -1, 8]);
  assert.equal(cleared[2].notes.length, 0);
  assert.equal(cleared[2].pattern.kick.some(Boolean), false);
  assert.equal(cleared[2].startStep, 4);
  assert.equal(cleared[2].endStep, 13);
  assert.equal(cleared[1], bars[1]);
});

test("WAV sample slicing calculates exact equal-sized frame boundaries", () => {
  assert.deepEqual(getMusicSampleSliceBounds(1000, 4, 0), { start: 0, end: 250 });
  assert.deepEqual(getMusicSampleSliceBounds(1000, 4, 2), { start: 500, end: 750 });
  assert.deepEqual(getMusicSampleSliceBounds(1000, 4, 3), { start: 750, end: 1000 });
  assert.deepEqual(getMusicSampleSliceBounds(1001, 4, 1), { start: 250, end: 500 });
});

test("WAV sample slicing rejects invalid sizes, divisions and indices", () => {
  assert.equal(getMusicSampleSliceBounds(0, 4, 0), null);
  assert.equal(getMusicSampleSliceBounds(3, 4, 0), null);
  assert.equal(getMusicSampleSliceBounds(100, 3, 0), null);
  assert.equal(getMusicSampleSliceBounds(100, 4, -1), null);
  assert.equal(getMusicSampleSliceBounds(100, 4, 4), null);
});

test("Arrangement playback wraps normally when looping is disabled", () => {
  assert.deepEqual(
    getMusicArrangementPlaybackStep(127, false, 2, 4),
    { step: 127, nextStep: 0 },
  );
  assert.deepEqual(
    getMusicArrangementPlaybackStep(128, false, 0, 7),
    { step: 0, nextStep: 1 },
  );
});

test("Arrangement playback enters and wraps within selected loop bars", () => {
  assert.deepEqual(
    getMusicArrangementPlaybackStep(0, true, 2, 4),
    { step: 32, nextStep: 33 },
  );
  assert.deepEqual(
    getMusicArrangementPlaybackStep(79, true, 2, 4),
    { step: 79, nextStep: 32 },
  );
  assert.deepEqual(
    getMusicArrangementPlaybackStep(80, true, 2, 4),
    { step: 32, nextStep: 33 },
  );
});

test("Arrangement loop markers are clamped to valid bars", () => {
  assert.deepEqual(
    getMusicArrangementPlaybackStep(0, true, 99, 99),
    { step: 112, nextStep: 113 },
  );
  assert.deepEqual(
    getMusicArrangementPlaybackStep(0, true, 5, 2),
    { step: 80, nextStep: 81 },
  );
});

test("Stem mixer isolates one track and preserves its channel settings", () => {
  const mixer = createDefaultMusicMixer();
  mixer.kick = { ...mixer.kick, volume: 0.3, delaySend: 0.4 };
  mixer.snare = { ...mixer.snare, volume: 0.6, pan: -0.5, reverbSend: 0.7 };

  const stem = createMusicStemMixer(mixer, "snare");
  assert.equal(stem.kick.muted, true);
  assert.equal(stem.snare.muted, false);
  assert.equal(stem.hat.muted, true);
  assert.equal(stem.melody.muted, true);
  assert.equal(stem.audioClips.muted, true);
  for (const track of ["kick", "snare", "hat", "melody", "audioClips"]) {
    assert.equal(stem[track].solo, false);
  }
  assert.equal(stem.kick.volume, 0.3);
  assert.equal(stem.kick.delaySend, 0.4);
  assert.equal(stem.snare.volume, 0.6);
  assert.equal(stem.snare.pan, -0.5);
  assert.equal(stem.snare.reverbSend, 0.7);
});

test("Audio Clips stem isolates the audio channel", () => {
  const mixer = createDefaultMusicMixer();
  mixer.audioClips = { ...mixer.audioClips, volume: 0.42, pan: 0.35, delaySend: 0.2 };
  const stem = createMusicStemMixer(mixer, "audioClips");
  for (const track of ["kick", "snare", "hat", "melody"]) {
    assert.equal(stem[track].muted, true);
    assert.equal(stem[track].solo, false);
  }
  assert.equal(stem.audioClips.muted, false);
  assert.equal(stem.audioClips.solo, false);
  assert.equal(stem.audioClips.volume, 0.42);
  assert.equal(stem.audioClips.pan, 0.35);
  assert.equal(stem.audioClips.delaySend, 0.2);
});

test("Piano Roll note-group placement preserves relative timing and note properties", () => {
  const source = [
    { pitch: 60, start: 0, length: 2, velocity: 91 },
    { pitch: 64, start: 3, length: 1, velocity: 73 },
  ];
  const original = structuredClone(source);
  const result = placeMusicNoteGroup([], source);

  assert.ok(result);
  assert.equal(result.offset, 4);
  assert.deepEqual(result.created, [
    { pitch: 60, start: 4 },
    { pitch: 64, start: 7 },
  ]);
  assert.deepEqual(
    result.notes.filter((note) => note.start >= 4),
    [
      { pitch: 60, start: 4, length: 2, velocity: 91 },
      { pitch: 64, start: 7, length: 1, velocity: 73 },
    ],
  );
  assert.deepEqual(source, original);
});

test("Piano Roll note-group placement skips occupied positions", () => {
  const source = [
    { pitch: 60, start: 0, length: 2, velocity: 88 },
    { pitch: 64, start: 2, length: 2, velocity: 70 },
  ];
  const existing = [
    { pitch: 60, start: 2, length: 2, velocity: 80 },
    { pitch: 60, start: 4, length: 2, velocity: 80 },
  ];

  const result = placeMusicNoteGroup(existing, source);
  assert.ok(result);
  assert.equal(result.offset, 6);
  assert.deepEqual(result.created, [
    { pitch: 60, start: 6 },
    { pitch: 64, start: 8 },
  ]);
});

test("Piano Roll note-group placement rejects groups that cannot fit", () => {
  const source = [
    { pitch: 60, start: 0, length: 16, velocity: 100 },
  ];
  assert.equal(placeMusicNoteGroup([], source), null);
});

test("Piano Roll note-group placement rejects invalid and duplicate source notes", () => {
  assert.equal(placeMusicNoteGroup([], []), null);
  assert.equal(placeMusicNoteGroup([], [
    { pitch: 60, start: 0, length: 2, velocity: 90 },
    { pitch: 60, start: 0, length: 2, velocity: 90 },
  ]), null);
  assert.equal(placeMusicNoteGroup([], [
    { pitch: 60, start: 15, length: 2, velocity: 90 },
  ]), null);
});

test("Piano Roll placement preserves valid overlapping source notes", () => {
  const source = [
    { pitch: 60, start: 0, length: 2, velocity: 90 },
    { pitch: 60, start: 1, length: 2, velocity: 80 },
  ];
  const result = placeMusicNoteGroup([], source);
  assert.ok(result);
  assert.equal(result.offset, 3);
  assert.deepEqual(result.notes, [
    { pitch: 60, start: 3, length: 2, velocity: 90 },
    { pitch: 60, start: 4, length: 2, velocity: 80 },
  ]);
});

test("Piano Roll note-group placement does not mutate existing notes", () => {
  const existing = [
    { pitch: 60, start: 0, length: 2, velocity: 90 },
  ];
  const source = [
    { pitch: 64, start: 0, length: 1, velocity: 65 },
  ];
  const existingBefore = structuredClone(existing);
  const sourceBefore = structuredClone(source);

  const result = placeMusicNoteGroup(existing, source);
  assert.ok(result);
  assert.deepEqual(existing, existingBefore);
  assert.deepEqual(source, sourceBefore);
  assert.equal(result.notes.length, 2);
});

test("Audio scheduler diagnostics calculate average load, maximum duration and overruns", () => {
  assert.deepEqual(
    summarizeMusicSchedulerSamples([1, 2, 4, 30]),
    {
      averagePassMs: 9.25,
      maxPassMs: 30,
      loadPercent: 37,
      overrunCount: 1,
      passCount: 4,
    },
  );
});

test("Audio scheduler diagnostics ignore invalid samples and handle empty windows", () => {
  assert.deepEqual(
    summarizeMusicSchedulerSamples([10, -1, Number.NaN, Number.POSITIVE_INFINITY, 30], 0),
    {
      averagePassMs: 20,
      maxPassMs: 30,
      loadPercent: 80,
      overrunCount: 1,
      passCount: 2,
    },
  );
  assert.deepEqual(
    summarizeMusicSchedulerSamples([]),
    {
      averagePassMs: 0,
      maxPassMs: 0,
      loadPercent: 0,
      overrunCount: 0,
      passCount: 0,
    },
  );
});

test("AudioContext latency diagnostics convert seconds and tolerate unsupported values", () => {
  assert.deepEqual(
    getMusicAudioLatencyMetrics({
      sampleRate: 48000,
      baseLatency: 0.012,
      outputLatency: 0.034,
    }),
    {
      sampleRateHz: 48000,
      baseLatencyMs: 12,
      outputLatencyMs: 34,
    },
  );

  assert.deepEqual(
    getMusicAudioLatencyMetrics({
      sampleRate: -1,
      baseLatency: Number.NaN,
      outputLatency: -0.01,
    }),
    {
      sampleRateHz: null,
      baseLatencyMs: null,
      outputLatencyMs: null,
    },
  );

  assert.deepEqual(
    getMusicAudioLatencyMetrics({ sampleRate: 44100 }),
    {
      sampleRateHz: 44100,
      baseLatencyMs: null,
      outputLatencyMs: null,
    },
  );
});


test("Expanded synth voices create distinct oscillator architectures", () => {
  const sub = createMusicVoicePlan({
    ...createDefaultMusicInstrument(),
    voice: "sub",
    waveform: "square",
  });
  assert.deepEqual(
    sub.oscillators.map(({ waveform, frequencyRatio, gain }) => ({
      waveform, frequencyRatio, gain,
    })),
    [
      { waveform: "square", frequencyRatio: 1, gain: 0.72 },
      { waveform: "sine", frequencyRatio: 0.5, gain: 0.28 },
    ],
  );
  assert.equal(sub.fm, null);

  const brass = createMusicVoicePlan({
    ...createDefaultMusicInstrument(),
    voice: "brass",
  });
  assert.deepEqual(
    brass.oscillators.map(({ waveform, detuneCents }) => ({
      waveform, detuneCents,
    })),
    [
      { waveform: "sawtooth", detuneCents: -7 },
      { waveform: "sawtooth", detuneCents: 0 },
      { waveform: "sawtooth", detuneCents: 7 },
    ],
  );
  assert.equal(brass.fm, null);

  const reed = createMusicVoicePlan({
    ...createDefaultMusicInstrument(),
    voice: "reed",
  });
  assert.deepEqual(
    reed.oscillators.map(({ waveform, frequencyRatio }) => ({
      waveform, frequencyRatio,
    })),
    [
      { waveform: "square", frequencyRatio: 1 },
      { waveform: "sine", frequencyRatio: 3 },
      { waveform: "triangle", frequencyRatio: 5 },
    ],
  );

  const metallic = createMusicVoicePlan({
    ...createDefaultMusicInstrument(),
    voice: "metallic",
  });
  assert.deepEqual(metallic.fm, {
    frequencyRatio: 3.5,
    modulationIndex: 3.2,
  });
  assert.equal(metallic.envelope, "pluck");
  assert.equal(metallic.pluckDecaySeconds, 0.72);
});

test("Built-in preset catalog includes the expanded instrument palette", () => {
  const presets = new Map(
    MUSIC_BUILT_IN_PRESETS.map((preset) => [preset.name, preset.settings]),
  );

  assert.equal(presets.size, MUSIC_BUILT_IN_PRESETS.length);

  for (const name of [
    "Deep Sub",
    "Analog Brass",
    "Reed Organ",
    "Metallic Chime",
    "Acid Bass",
    "Soft Flute",
  ]) {
    assert.ok(presets.has(name), `Missing built-in preset: ${name}`);
  }

  assert.equal(presets.get("Deep Sub").voice, "sub");
  assert.equal(presets.get("Analog Brass").voice, "brass");
  assert.equal(presets.get("Reed Organ").voice, "reed");
  assert.equal(presets.get("Metallic Chime").voice, "metallic");
});

test("Expanded voice modes retain optional oscillator layering", () => {
  const plan = createMusicVoicePlan({
    ...createDefaultMusicInstrument(),
    voice: "brass",
    layerWaveform: "triangle",
    layerMix: 0.15,
    layerDetune: 9,
  });

  assert.equal(plan.oscillators.length, 4);
  assert.deepEqual(plan.oscillators[3], {
    waveform: "triangle",
    frequencyRatio: 1,
    detuneCents: 9,
    gain: 0.15,
  });
});

console.log(`\n${passed} music tests passed; ${failures.length} failed.`);
if (failures.length) process.exitCode = 1;
