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

const {
  MUSIC_STEPS,
  MUSIC_BARS,
  createDefaultMusicArrangement,
  createDefaultMusicMixer,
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
  assert.deepEqual(parseMusicProject(null), { bpm: 110, swing: 0, metronome: false, masterVolume: 1, drumSamples: { kick: null, snare: null, hat: null }, drumSampleSettings: expectedDrumSampleSettings, pattern: expectedDefault, notes: [], bars: createMusicBars(expectedDefault), arrangement: expectedArrangement, mixer: createDefaultMusicMixer(), instrument: createDefaultMusicInstrument(), effects: createDefaultMusicEffects(), automation: [] });
});

test("Malformed saved JSON safely falls back to defaults", () => {
  assert.deepEqual(parseMusicProject("{not valid json"), { bpm: 110, swing: 0, metronome: false, masterVolume: 1, drumSamples: { kick: null, snare: null, hat: null }, drumSampleSettings: expectedDrumSampleSettings, pattern: expectedDefault, notes: [], bars: createMusicBars(expectedDefault), arrangement: expectedArrangement, mixer: createDefaultMusicMixer(), instrument: createDefaultMusicInstrument(), effects: createDefaultMusicEffects(), automation: [] });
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
  assert.deepEqual(parseMusicProject("null"), { bpm: 110, swing: 0, metronome: false, masterVolume: 1, drumSamples: { kick: null, snare: null, hat: null }, drumSampleSettings: expectedDrumSampleSettings, pattern: expectedDefault, notes: [], bars: createMusicBars(expectedDefault), arrangement: expectedArrangement, mixer: createDefaultMusicMixer(), instrument: createDefaultMusicInstrument(), effects: createDefaultMusicEffects(), automation: [] });
  assert.deepEqual(parseMusicProject("[]"), { bpm: 110, swing: 0, metronome: false, masterVolume: 1, drumSamples: { kick: null, snare: null, hat: null }, drumSampleSettings: expectedDrumSampleSettings, pattern: expectedDefault, notes: [], bars: createMusicBars(expectedDefault), arrangement: expectedArrangement, mixer: createDefaultMusicMixer(), instrument: createDefaultMusicInstrument(), effects: createDefaultMusicEffects(), automation: [] });
});

test("Mixer defaults create four centered unmuted channels", () => {
  const mixer = createDefaultMusicMixer();
  assert.deepEqual(Object.keys(mixer), ["kick", "snare", "hat", "melody"]);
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

test("Instrument defaults use triangle waveform and expected filter settings", () => {
  assert.deepEqual(createDefaultMusicInstrument(), {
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
    waveform: "square", filterCutoff: 12000, resonance: 12,
    attack: 0.01, decay: 0.22, sustain: 0.68, release: 0.3,
    layerWaveform: "off", layerMix: 0.25, layerDetune: 0,
    presets: []
  });
  assert.deepEqual(parseMusicInstrument({ waveform: "invalid" }), createDefaultMusicInstrument());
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

console.log(`\n${passed} music tests passed; ${failures.length} failed.`);
if (failures.length) process.exitCode = 1;
