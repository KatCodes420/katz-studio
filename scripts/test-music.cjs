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

const preferencesSource = fs.readFileSync("src/music/preferences.ts", "utf8");
const preferencesCompiled = ts.transpileModule(preferencesSource, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const preferencesModule = { exports: {} };
new Function("module", "exports", preferencesCompiled)(
  preferencesModule, preferencesModule.exports,
);
const {
  DEFAULT_MUSIC_PREFERENCES,
  parseMusicStudioPreferences,
} = preferencesModule.exports;

const {
  MUSIC_STEPS,
  MUSIC_BARS,
  createDefaultMusicArrangement,
  createDefaultMusicMixer,
  createDefaultMusicAutomation,
  parseMusicAutomation,
  getMusicAutomationValue,
  upsertMusicAutomationPoint,
  MUSIC_AUTOMATION_STEPS,
  createMusicStemMixer,
  createDefaultMusicInstrument,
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
  copyMusicBarGroup,
  pasteMusicBarGroup,
  duplicateMusicBarGroup,
  clearMusicBarGroup,
  createEmptyMusicPattern,
  getMusicBarDuration,
  getMusicStepDuration,
  getMusicStepIndex,
  getMusicStepTime,
  getMusicTapBpm,
  getMusicTracksForStep,
  getMusicNotesForStep,
  getMusicArrangementPlaybackStep,
  getMusicSampleSliceBounds,
  getMusicNoteFrequency,
  isMusicSteps,
  isMusicNote,
  parseMusicNotes,
  parseMusicProject,
  toggleMusicNote,
  updateMusicNote,
  pasteMusicNotes,
  toggleMusicStep
} = moduleInstance.exports;

const zipSource = fs.readFileSync("src/music/zip.ts", "utf8");
const zipCompiled = ts.transpileModule(zipSource, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022
  }
}).outputText;
const zipModule = { exports: {} };
new Function("module", "exports", zipCompiled)(zipModule, zipModule.exports);
const { createStoredZip } = zipModule.exports;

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
  kick: { start: 0, end: 1, volume: 1 },
  snare: { start: 0, end: 1, volume: 1 },
  hat: { start: 0, end: 1, volume: 1 }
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
      hat: { start: 0.25, end: 0.75, volume: 0.4 }
    }),
    {
      kick: { start: 0, end: 0.7, volume: 1 },
      snare: { start: 0.8, end: 0.81, volume: 0 },
      hat: { start: 0.25, end: 0.75, volume: 0.4 }
    }
  );

  const project = parseMusicProject(JSON.stringify({
    drumSampleSettings: { hat: { start: 0.1, end: 0.9, volume: 0.6 } }
  }));
  assert.deepEqual(project.drumSampleSettings.hat, {
    start: 0.1, end: 0.9, volume: 0.6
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
  assert.deepEqual(parseMusicProject(null), { bpm: 110, swing: 0, metronome: false, masterVolume: 1, drumSamples: { kick: null, snare: null, hat: null }, drumSampleSettings: expectedDrumSampleSettings, pattern: expectedDefault, notes: [], bars: createMusicBars(expectedDefault), arrangement: expectedArrangement, mixer: createDefaultMusicMixer(), automation: createDefaultMusicAutomation(), instrument: createDefaultMusicInstrument(), effects: createDefaultMusicEffects() });
});

test("Malformed saved JSON safely falls back to defaults", () => {
  assert.deepEqual(parseMusicProject("{not valid json"), { bpm: 110, swing: 0, metronome: false, masterVolume: 1, drumSamples: { kick: null, snare: null, hat: null }, drumSampleSettings: expectedDrumSampleSettings, pattern: expectedDefault, notes: [], bars: createMusicBars(expectedDefault), arrangement: expectedArrangement, mixer: createDefaultMusicMixer(), automation: createDefaultMusicAutomation(), instrument: createDefaultMusicInstrument(), effects: createDefaultMusicEffects() });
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
  assert.deepEqual(parseMusicProject("null"), { bpm: 110, swing: 0, metronome: false, masterVolume: 1, drumSamples: { kick: null, snare: null, hat: null }, drumSampleSettings: expectedDrumSampleSettings, pattern: expectedDefault, notes: [], bars: createMusicBars(expectedDefault), arrangement: expectedArrangement, mixer: createDefaultMusicMixer(), automation: createDefaultMusicAutomation(), instrument: createDefaultMusicInstrument(), effects: createDefaultMusicEffects() });
  assert.deepEqual(parseMusicProject("[]"), { bpm: 110, swing: 0, metronome: false, masterVolume: 1, drumSamples: { kick: null, snare: null, hat: null }, drumSampleSettings: expectedDrumSampleSettings, pattern: expectedDefault, notes: [], bars: createMusicBars(expectedDefault), arrangement: expectedArrangement, mixer: createDefaultMusicMixer(), automation: createDefaultMusicAutomation(), instrument: createDefaultMusicInstrument(), effects: createDefaultMusicEffects() });
});

test("Mixer defaults create four centered unmuted channels", () => {
  const mixer = createDefaultMusicMixer();
  assert.deepEqual(Object.keys(mixer), ["kick", "snare", "hat", "melody"]);
  for (const channel of Object.values(mixer)) {
    assert.deepEqual(channel, { volume: 0.8, pan: 0, muted: false, solo: false });
  }
});

test("Mixer settings persist and clamp volume and pan", () => {
  const mixer = parseMusicProject(JSON.stringify({
    mixer: {
      kick: { volume: 0.45, pan: -0.5, muted: true, solo: false },
      melody: { volume: 1.5, pan: -3, muted: false, solo: true }
    }
  })).mixer;
  assert.deepEqual(mixer.kick, { volume: 0.45, pan: -0.5, muted: true, solo: false });
  assert.deepEqual(mixer.melody, { volume: 1, pan: -1, muted: false, solo: true });
});

test("Invalid Mixer settings safely use channel defaults", () => {
  const mixer = parseMusicProject(JSON.stringify({
    mixer: { kick: { volume: -1, pan: 4, muted: "yes", solo: 0 }, snare: null }
  })).mixer;
  assert.deepEqual(mixer.kick, { volume: 0, pan: 1, muted: false, solo: false });
  assert.deepEqual(mixer.snare, { volume: 0.8, pan: 0, muted: false, solo: false });
});

test("Automation defaults provide independent empty volume and pan lanes", () => {
  const automation = createDefaultMusicAutomation();
  assert.equal(MUSIC_AUTOMATION_STEPS, 128);
  for (const track of ["kick", "snare", "hat", "melody"]) {
    assert.deepEqual(automation[track], { volume: [], pan: [] });
  }
  assert.notEqual(automation.kick.volume, automation.snare.volume);
});

test("Older projects load with empty automation lanes", () => {
  assert.deepEqual(
    parseMusicProject(JSON.stringify({ bpm: 124 })).automation,
    createDefaultMusicAutomation(),
  );
});

test("Automation parser sorts points, clamps values and replaces duplicate steps", () => {
  const automation = parseMusicAutomation({
    kick: {
      volume: [
        { step: 12, value: 0.25 },
        { step: 0, value: 1.4 },
        { step: 12, value: 0.7 },
        { step: 128, value: 0.5 },
        { step: -1, value: 0.1 },
      ],
      pan: [{ step: 0, value: -2 }, { step: 127, value: 2 }],
    },
    melody: { volume: [{ step: 4, value: -0.5 }] },
  });
  assert.deepEqual(automation.kick.volume, [
    { step: 0, value: 1 },
    { step: 12, value: 0.7 },
  ]);
  assert.deepEqual(automation.kick.pan, [
    { step: 0, value: -1 },
    { step: 127, value: 1 },
  ]);
  assert.deepEqual(automation.melody.volume, [{ step: 4, value: 0 }]);
  assert.deepEqual(automation.snare, { volume: [], pan: [] });
});

test("Automation interpolation uses fallback, ramps between points and holds endpoints", () => {
  const points = [{ step: 8, value: 0.2 }, { step: 16, value: 0.8 }];
  assert.equal(getMusicAutomationValue([], 12, 0.65), 0.65);
  assert.equal(getMusicAutomationValue(points, 0, 0.5), 0.2);
  assert.equal(getMusicAutomationValue(points, 12, 0.5), 0.5);
  assert.equal(getMusicAutomationValue(points, 24, 0.5), 0.8);
});

test("Automation point upsert clamps steps and values and keeps points sorted", () => {
  const points = [{ step: 8, value: 0.5 }, { step: 16, value: 0.75 }];
  const updated = upsertMusicAutomationPoint(points, 8, -2, 0, 1);
  assert.deepEqual(updated, [
    { step: 8, value: 0 },
    { step: 16, value: 0.75 },
  ]);
  assert.deepEqual(
    upsertMusicAutomationPoint(updated, 200, 2, 0, 1).at(-1),
    { step: 127, value: 1 },
  );
});

test("Instrument defaults use triangle waveform and expected filter settings", () => {
  assert.deepEqual(createDefaultMusicInstrument(), {
    waveform: "triangle", filterCutoff: 5200, resonance: 0.8
  });
});

test("Instrument settings validate waveform and clamp filter controls", () => {
  assert.deepEqual(parseMusicInstrument({
    waveform: "square", filterCutoff: 15000, resonance: 20
  }), { waveform: "square", filterCutoff: 12000, resonance: 12 });
  assert.deepEqual(parseMusicInstrument({ waveform: "invalid" }), createDefaultMusicInstrument());
});

test("Effects settings clamp delay and reverb controls", () => {
  assert.deepEqual(parseMusicEffects({
    delayMix: 1.5, delayTime: -1, delayFeedback: 2, reverbMix: -0.5
  }), { delayMix: 1, delayTime: 0.05, delayFeedback: 0.85, reverbMix: 0 });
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



test("Copying selected bars preserves relative offsets and active state", () => {
  const bars = createMusicBars(createDefaultMusicPattern());
  bars[0].notes = [{ pitch: 60, start: 2, length: 2, velocity: 91 }];
  const arrangement = [false, true, true, true, false, true, true, true];
  const copied = copyMusicBarGroup(bars, arrangement, [2, 0, 2, -1, 99]);

  assert.deepEqual(copied.map((item) => item.offset), [0, 2]);
  assert.deepEqual(copied.map((item) => item.active), [false, true]);
  copied[0].clip.pattern.kick[0] = false;
  copied[0].clip.notes[0].velocity = 1;
  assert.equal(bars[0].pattern.kick[0], true);
  assert.equal(bars[0].notes[0].velocity, 91);
});

test("Pasting a bar group preserves gaps, clips and active state", () => {
  const bars = createMusicBars(createEmptyMusicPattern());
  bars[0].notes = [{ pitch: 64, start: 3, length: 2, velocity: 77 }];
  bars[2].pattern.hat[7] = true;
  const clipboard = copyMusicBarGroup(
    bars, [true, false, false, true, true, true, true, true], [0, 2]
  );
  const result = pasteMusicBarGroup(
    createMusicBars(createEmptyMusicPattern()),
    Array(8).fill(true), clipboard, 4
  );

  assert.ok(result);
  assert.deepEqual(result.targetIndices, [4, 6]);
  assert.equal(result.bars[4].notes[0].velocity, 77);
  assert.equal(result.bars[6].pattern.hat[7], true);
  assert.deepEqual([result.arrangement[4], result.arrangement[6]], [true, false]);
});

test("Pasting a group outside the eight-bar arrangement is rejected", () => {
  const bars = createMusicBars(createEmptyMusicPattern());
  const clipboard = copyMusicBarGroup(bars, Array(8).fill(true), [0, 2]);
  assert.equal(pasteMusicBarGroup(bars, Array(8).fill(true), clipboard, 6), null);
});

test("Duplicating selected bars creates independent copies after the selection", () => {
  const bars = createMusicBars(createEmptyMusicPattern());
  bars[0].pattern.kick[0] = true;
  bars[2].notes = [{ pitch: 72, start: 8, length: 3, velocity: 105 }];
  const arrangement = [true, false, false, true, true, true, true, true];
  const result = duplicateMusicBarGroup(bars, arrangement, [0, 2, 99]);

  assert.ok(result);
  assert.deepEqual(result.targetIndices, [3, 5]);
  assert.equal(result.bars[3].pattern.kick[0], true);
  assert.deepEqual(result.bars[5].notes, bars[2].notes);
  assert.deepEqual([result.arrangement[3], result.arrangement[5]], [true, false]);
  result.bars[3].pattern.kick[0] = false;
  assert.equal(bars[0].pattern.kick[0], true);
  assert.equal(duplicateMusicBarGroup(bars, arrangement, [6, 7]), null);
});

test("Clearing selected bars resets only their drums and melody", () => {
  const bars = createMusicBars(createDefaultMusicPattern());
  bars[1].notes = [{ pitch: 65, start: 4, length: 2, velocity: 88 }];
  const cleared = clearMusicBarGroup(bars, [1, 3]);

  assert.equal(cleared[1].notes.length, 0);
  assert.ok(cleared[1].pattern.kick.every((step) => !step));
  assert.equal(cleared[3].pattern.kick.some(Boolean), false);
  assert.equal(cleared[0].pattern.kick[0], true);
  assert.notEqual(cleared[1].pattern, cleared[3].pattern);
});

test("Piano Roll exposes multi-select and clipboard controls", () => {
  const ui = fs.readFileSync("src/components/MusicPianoRoll.tsx", "utf8");
  assert.ok(ui.includes("selectedKeys"));
  assert.ok(ui.includes("event.shiftKey"));
  assert.ok(ui.includes("pasteMusicNotes"));
  assert.ok(ui.includes("onReplaceNotes"));
  assert.ok(ui.includes('key === "delete"'));
});

test("Pasting notes preserves pitch, spacing, length and velocity", () => {
  const existing = [{ pitch: 60, start: 1, length: 1, velocity: 90 }];
  const clipboard = [
    { pitch: 64, start: 2, length: 2, velocity: 77 },
    { pitch: 67, start: 5, length: 1, velocity: 113 }
  ];
  const result = pasteMusicNotes(existing, clipboard, 7);
  assert.equal(result.length, 3);
  assert.deepEqual(result.slice(1), [
    { pitch: 64, start: 7, length: 2, velocity: 77 },
    { pitch: 67, start: 10, length: 1, velocity: 113 }
  ]);
});

test("Pasting moves forward when the requested region overlaps", () => {
  const existing = [{ pitch: 60, start: 5, length: 2, velocity: 100 }];
  const clipboard = [{ pitch: 60, start: 1, length: 2, velocity: 84 }];
  const result = pasteMusicNotes(existing, clipboard, 5);
  assert.equal(result.length, 2);
  assert.deepEqual(result[1], {
    pitch: 60, start: 7, length: 2, velocity: 84
  });
});

test("Pasting into a full same-pitch bar leaves notes unchanged", () => {
  const existing = Array.from({ length: MUSIC_STEPS }, (_, start) => ({
    pitch: 60, start, length: 1, velocity: 100
  }));
  const clipboard = [{ pitch: 60, start: 0, length: 1, velocity: 90 }];
  const result = pasteMusicNotes(existing, clipboard, 0);
  assert.equal(result, existing);
  assert.equal(result.length, MUSIC_STEPS);
});

test("Melody note validation checks pitch, bar position, length and velocity", () => {
  assert.equal(isMusicNote({ pitch: 72, start: 8, length: 4, velocity: 127 }), true);
  assert.equal(isMusicNote({ pitch: 72, start: 8, length: 9, velocity: 127 }), false);
  assert.equal(isMusicNote({ pitch: 72, start: 8, length: 4, velocity: 128 }), false);
  assert.equal(isMusicNote({ pitch: 84, start: 8, length: 1, velocity: 90 }), false);
});


test("Arrangement playback advances normally when looping is disabled", () => {
  assert.deepEqual(getMusicArrangementPlaybackStep(41, false, 1, 3), {
    step: 41, nextStep: 42
  });
  assert.deepEqual(getMusicArrangementPlaybackStep(127, false, 1, 3), {
    step: 127, nextStep: 0
  });
});

test("Enabling a loop moves playback into its start bar", () => {
  assert.deepEqual(getMusicArrangementPlaybackStep(0, true, 1, 3), {
    step: 16, nextStep: 17
  });
  assert.deepEqual(getMusicArrangementPlaybackStep(80, true, 1, 3), {
    step: 16, nextStep: 17
  });
});

test("Arrangement loop advances through an included bar without skipping steps", () => {
  assert.deepEqual(getMusicArrangementPlaybackStep(37, true, 1, 3), {
    step: 37, nextStep: 38
  });
});

test("Arrangement loop wraps from the final step of its OUT bar to its IN bar", () => {
  assert.deepEqual(getMusicArrangementPlaybackStep(63, true, 1, 3), {
    step: 63, nextStep: 16
  });
});

test("A one-bar arrangement loop wraps within that bar", () => {
  assert.deepEqual(getMusicArrangementPlaybackStep(95, true, 5, 5), {
    step: 95, nextStep: 80
  });
  assert.deepEqual(getMusicArrangementPlaybackStep(16, true, 5, 5), {
    step: 80, nextStep: 81
  });
});

test("Changing loop markers during playback takes effect on the next step", () => {
  const before = getMusicArrangementPlaybackStep(20, true, 1, 3);
  const after = getMusicArrangementPlaybackStep(before.nextStep, true, 4, 5);
  assert.deepEqual(before, { step: 20, nextStep: 21 });
  assert.deepEqual(after, { step: 64, nextStep: 65 });
});

test("Loop marker inputs are safely clamped to the eight-bar arrangement", () => {
  assert.deepEqual(getMusicArrangementPlaybackStep(0, true, 99, 99), {
    step: 112, nextStep: 113
  });
  assert.deepEqual(getMusicArrangementPlaybackStep(0, true, 6, 2), {
    step: 96, nextStep: 97
  });
});

test("Music Studio scheduler uses the tested live loop-step helper", () => {
  const ui = fs.readFileSync("src/components/MusicStudio.tsx", "utf8");
  assert.ok(ui.includes("getMusicArrangementPlaybackStep("));
  assert.ok(ui.includes("const updatedLoop = loopSettingsRef.current;"));
});


test("Sample slicing divides an even sample into exact equal regions", () => {
  assert.deepEqual(
    [0, 1, 2, 3].map((i) => getMusicSampleSliceBounds(100, 4, i)),
    [{start:0,end:25},{start:25,end:50},{start:50,end:75},{start:75,end:100}]
  );
});

test("Sample slicing preserves all frames when the length is not divisible", () => {
  const slices = Array.from({length:4}, (_, i) =>
    getMusicSampleSliceBounds(101, 4, i));
  assert.deepEqual(slices[0], {start:0,end:25});
  assert.deepEqual(slices[3], {start:75,end:101});
  assert.equal(slices.reduce((sum, item) => sum + item.end - item.start, 0), 101);
});

test("Sample slicing supports 2, 4, 8 and 16 slices", () => {
  for (const count of [2, 4, 8, 16]) {
    assert.ok(getMusicSampleSliceBounds(1600, count, count - 1));
  }
});

test("Sample slicing rejects unsupported counts and invalid indices", () => {
  assert.equal(getMusicSampleSliceBounds(100, 3, 0), null);
  assert.equal(getMusicSampleSliceBounds(100, 4, -1), null);
  assert.equal(getMusicSampleSliceBounds(100, 4, 4), null);
  assert.equal(getMusicSampleSliceBounds(0, 4, 0), null);
  assert.equal(getMusicSampleSliceBounds(10, 16, 0), null);
});


test("Stem mixer isolates each requested channel", () => {
  const mixer = createDefaultMusicMixer();
  for (const track of ["kick", "snare", "hat", "melody"]) {
    const stem = createMusicStemMixer(mixer, track);
    for (const other of ["kick", "snare", "hat", "melody"]) {
      assert.equal(stem[other].muted, other !== track);
      assert.equal(stem[other].solo, false);
    }
  }
});

test("Stem mixer preserves the selected channel level and pan", () => {
  const mixer = createDefaultMusicMixer();
  mixer.kick.volume = 0.37;
  mixer.kick.pan = -0.6;
  mixer.kick.muted = true;
  mixer.kick.solo = true;
  const stem = createMusicStemMixer(mixer, "kick");
  assert.equal(stem.kick.volume, 0.37);
  assert.equal(stem.kick.pan, -0.6);
  assert.equal(stem.kick.muted, false);
  assert.equal(stem.kick.solo, false);
});


test("ZIP writer creates valid local headers and preserves WAV bytes", () => {
  const data = new TextEncoder().encode("123456789");
  const zip = createStoredZip([{ name: "kick.wav", data }]);
  const view = new DataView(zip.buffer);
  assert.equal(view.getUint32(0, true), 0x04034b50);
  assert.equal(view.getUint16(8, true), 0);
  assert.equal(view.getUint32(14, true), 0xcbf43926);
  const nameLength = view.getUint16(26, true);
  assert.equal(new TextDecoder().decode(zip.slice(30, 30 + nameLength)), "kick.wav");
  assert.deepEqual(
    [...zip.slice(30 + nameLength, 30 + nameLength + data.length)],
    [...data]
  );
});

test("ZIP writer includes every stem in the central directory", () => {
  const names = ["kick.wav", "snare.wav", "hat.wav", "melody.wav"];
  const zip = createStoredZip(names.map((name) => ({
    name, data: new Uint8Array([1, 2, 3])
  })));
  const view = new DataView(zip.buffer);
  const endOffset = zip.length - 22;
  assert.equal(view.getUint32(endOffset, true), 0x06054b50);
  assert.equal(view.getUint16(endOffset + 10, true), 4);
  const centralOffset = view.getUint32(endOffset + 16, true);
  assert.equal(view.getUint32(centralOffset, true), 0x02014b50);
  assert.ok(new TextDecoder().decode(zip).includes("melody.wav"));
});

test("ZIP writer rejects unsafe paths and empty archives", () => {
  assert.throws(() => createStoredZip([]), /between 1 and 65535/);
  assert.throws(() => createStoredZip([
    { name: "../outside.wav", data: new Uint8Array() }
  ]), /invalid filename/);
});


test("Live scheduler applies current automation at each scheduled audio step", () => {
  const ui = fs.readFileSync("src/components/MusicStudio.tsx", "utf8");
  const start = ui.indexOf("const scheduleAhead = () => {");
  const end = ui.indexOf("const interval = window.setInterval(scheduleAhead", start);
  const scheduler = ui.slice(start, end);
  assert.ok(scheduler.includes("automationRef.current"));
  assert.ok(scheduler.includes("songStep, scheduledTime"));
  assert.ok(scheduler.includes("applyMusicAutomationAtTime"));
});

test("Offline renderer applies the same automation to WAV, FLAC and stems", () => {
  const ui = fs.readFileSync("src/components/MusicStudio.tsx", "utf8");
  const start = ui.indexOf("async function renderMusicProject(");
  const end = ui.indexOf("const rendered = await context.startRendering()", start);
  const renderer = ui.slice(start, end);
  assert.ok(renderer.includes("project.automation"));
  assert.ok(renderer.includes("bar * STEPS + step"));
  assert.ok(renderer.includes("applyMusicAutomationAtTime"));
});

test("Stopping playback cancels queued automation and restores mixer settings", () => {
  const ui = fs.readFileSync("src/components/MusicStudio.tsx", "utf8");
  const start = ui.indexOf("const stop = () => {");
  const end = ui.indexOf("const importDrumSample", start);
  const stop = ui.slice(start, end);
  assert.ok(stop.includes("cancelScheduledValues(now)"));
  assert.ok(stop.includes("applyMixerSettings(nodes, mixerRef.current)"));
});

test("Automation editor exposes track, parameter, point editing and removal", () => {
  const ui = fs.readFileSync("src/components/MusicStudio.tsx", "utf8");
  assert.ok(ui.includes("TRACK AUTOMATION"));
  assert.ok(ui.includes("Set / Update Point"));
  assert.ok(ui.includes("Remove Point"));
  assert.ok(ui.includes("activeAutomationPoints.map"));
  assert.ok(ui.includes("upsertMusicAutomationPoint"));
});


test("Studio preferences default to interactive audio and 44.1 kHz export", () => {
  assert.deepEqual(DEFAULT_MUSIC_PREFERENCES, {
    latencyMode: "interactive",
    exportSampleRate: 44100,
  });
  assert.deepEqual(parseMusicStudioPreferences(null), DEFAULT_MUSIC_PREFERENCES);
});

test("Studio preferences restore balanced and playback latency with 48 kHz export", () => {
  assert.deepEqual(
    parseMusicStudioPreferences(JSON.stringify({
      latencyMode: "balanced",
      exportSampleRate: 48000,
    })),
    { latencyMode: "balanced", exportSampleRate: 48000 },
  );
  assert.deepEqual(
    parseMusicStudioPreferences(JSON.stringify({
      latencyMode: "playback",
      exportSampleRate: 44100,
    })),
    { latencyMode: "playback", exportSampleRate: 44100 },
  );
});

test("Invalid or malformed studio preferences safely use defaults", () => {
  assert.deepEqual(parseMusicStudioPreferences("{bad json"), DEFAULT_MUSIC_PREFERENCES);
  assert.deepEqual(parseMusicStudioPreferences("[]"), DEFAULT_MUSIC_PREFERENCES);
  assert.deepEqual(
    parseMusicStudioPreferences(JSON.stringify({
      latencyMode: "ultra",
      exportSampleRate: 96000,
    })),
    DEFAULT_MUSIC_PREFERENCES,
  );
  assert.deepEqual(
    parseMusicStudioPreferences(JSON.stringify({
      latencyMode: "balanced",
      exportSampleRate: "48000",
    })),
    { latencyMode: "balanced", exportSampleRate: 44100 },
  );
});


test("Studio preferences persist separately from project data", () => {
  const ui = fs.readFileSync("src/components/MusicStudio.tsx", "utf8");
  assert.ok(ui.includes('PREFERENCES_STORAGE_KEY = "katz-studio.music-studio-preferences.v1"'));
  assert.ok(ui.includes("window.localStorage.setItem(PREFERENCES_STORAGE_KEY"));
  assert.ok(ui.includes("loadStudioPreferences"));
});

test("All live audio contexts use the selected latency preference", () => {
  const ui = fs.readFileSync("src/components/MusicStudio.tsx", "utf8");
  const matches = ui.split("new AudioContext({ latencyHint: preferences.latencyMode })").length - 1;
  assert.equal(matches, 3);
});

test("Rendered mix and stem exports use the selected sample rate", () => {
  const ui = fs.readFileSync("src/components/MusicStudio.tsx", "utf8");
  assert.ok(ui.includes("sampleRate: MusicExportSampleRate = 44100"));
  assert.ok(ui.includes("project, false, preferences.exportSampleRate"));
  assert.ok(ui.includes("stemProject, true, preferences.exportSampleRate"));
});

test("Settings UI exposes latency, export rate and autosave scope", () => {
  const ui = fs.readFileSync("src/components/MusicStudio.tsx", "utf8");
  assert.ok(ui.includes("PLAYBACK LATENCY"));
  assert.ok(ui.includes("EXPORT SAMPLE RATE"));
  assert.ok(ui.includes("PROJECT AUTOSAVE · ON"));
  assert.ok(ui.includes("Live recording uses the audio device's sample rate."));
});

console.log(`\n${passed} music tests passed; ${failures.length} failed.`);
if (failures.length) process.exitCode = 1;
