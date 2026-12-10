const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

function loadTs(path, dependencies = {}) {
  const code = ts.transpileModule(fs.readFileSync(path, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const instance = { exports: {} };
  const localRequire = (name) => {
    if (Object.prototype.hasOwnProperty.call(dependencies, name)) return dependencies[name];
    throw new Error(`Unexpected dependency: ${name}`);
  };
  new Function("require", "module", "exports", code)(
    localRequire, instance, instance.exports
  );
  return instance.exports;
}

const model = loadTs("src/music/model.ts");
const midi = loadTs("src/music/midi.ts", { "./model": model });
let passed = 0;
function test(name, fn) {
  fn();
  console.log(`PASS ${++passed}: ${name}`);
}

const pattern = model.createEmptyMusicPattern();
pattern.kick[0] = true;
pattern.kick[15] = true;
pattern.snare[4] = true;
pattern.hat[2] = true;

const project = {
  bpm: 123,
  pattern,
  notes: [
    { pitch: 60, start: 0, length: 2, velocity: 100 },
    { pitch: 72, start: 7, length: 3, velocity: 64 },
  ],
  arrangement: Array(8).fill(true),
};

const bytes = midi.exportMusicMidi(project);
const imported = midi.importMusicMidi(bytes.buffer.slice(0));

test("Exports a standard format-1 MIDI header", () => {
  assert.equal(String.fromCharCode(...bytes.slice(0, 4)), "MThd");
  const view = new DataView(bytes.buffer);
  assert.equal(view.getUint16(8), 1);
  assert.equal(view.getUint16(10), 2);
  assert.equal(view.getUint16(12), 480);
});

test("Round-trip preserves tempo", () => assert.equal(imported.bpm, 123));
test("Round-trip preserves all drum steps", () => {
  assert.deepEqual(imported.pattern, pattern);
});
test("Round-trip preserves melody notes and velocities", () => {
  assert.deepEqual(imported.notes, project.notes);
});

test("Exports General MIDI drum pitches", () => {
  const raw = String.fromCharCode(...bytes);
  for (const pitch of [0x24, 0x26, 0x2a]) {
    assert.ok(raw.includes(String.fromCharCode(0x99, pitch, 100)));
  }
});

test("Imports a valid format-0 MIDI file", () => {
  const events = Uint8Array.from([
    0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20,
    0, 0x90, 60, 100,
    0x78, 0x80, 60, 0,
    0, 0xff, 0x2f, 0,
  ]);
  const file = new Uint8Array(22 + events.length);
  file.set([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 1, 0xe0]);
  file.set([0x4d, 0x54, 0x72, 0x6b], 14);
  new DataView(file.buffer).setUint32(18, events.length);
  file.set(events, 22);

  const result = midi.importMusicMidi(file.buffer);
  assert.equal(result.bpm, 120);
  assert.deepEqual(result.notes, [
    { pitch: 60, start: 0, length: 1, velocity: 100 },
  ]);
});

test("Rejects an invalid MIDI signature", () => {
  const bad = bytes.slice();
  bad[0] = 0;
  assert.throws(() => midi.importMusicMidi(bad.buffer), /valid MIDI/);
});

test("Rejects unsupported MIDI formats", () => {
  const bad = bytes.slice();
  new DataView(bad.buffer).setUint16(8, 2);
  assert.throws(() => midi.importMusicMidi(bad.buffer), /Unsupported MIDI/);
});

test("Rejects truncated MIDI files", () => {
  assert.throws(() => midi.importMusicMidi(bytes.slice(0, 20).buffer));
});


const legacy = model.parseMusicProject(JSON.stringify({
  bpm: 123,
  pattern,
  notes: project.notes,
}));

test("Migrates older projects into eight independent clips", () => {
  assert.equal(legacy.bars.length, 8);
  assert.deepEqual(legacy.bars[0].pattern, legacy.bars[7].pattern);
  assert.deepEqual(legacy.bars[0].notes, legacy.bars[7].notes);
  legacy.bars[0].pattern.kick[1] = true;
  assert.equal(legacy.bars[7].pattern.kick[1], false);
});

const multiBars = model.createMusicBars(pattern, project.notes);
multiBars[1].pattern.kick[3] = true;
multiBars[1].notes = [
  { pitch: 64, start: 5, length: 2, velocity: 88 },
];
multiBars[7].pattern.hat[15] = true;
multiBars[7].notes = [
  { pitch: 83, start: 14, length: 2, velocity: 92 },
];

const multiBarFile = midi.exportMusicMidi({
  ...project,
  bars: multiBars,
});
const multiBarImport = midi.importMusicMidi(multiBarFile.buffer.slice(0));

test("MIDI round-trip preserves independent drum clips in bars 2 and 8", () => {
  assert.equal(multiBarImport.bars[1].pattern.kick[3], true);
  assert.equal(multiBarImport.bars[0].pattern.kick[3], false);
  assert.equal(multiBarImport.bars[7].pattern.hat[15], true);
  assert.equal(multiBarImport.bars[6].pattern.hat[15], false);
});

test("MIDI round-trip preserves independent melodies in bars 2 and 8", () => {
  assert.deepEqual(multiBarImport.bars[1].notes, multiBars[1].notes);
  assert.deepEqual(multiBarImport.bars[7].notes, multiBars[7].notes);
  assert.deepEqual(multiBarImport.bars[0].notes, project.notes);
});

const twelveBars = model.createMusicBars(model.createEmptyMusicPattern(), [], 12);
twelveBars[10].pattern.kick[3] = true;
twelveBars[10].notes = [
  { pitch: 76, start: 5, length: 3, velocity: 91 },
];
const twelveBarFile = midi.exportMusicMidi({
  ...project,
  bars: twelveBars,
  arrangement: Array(12).fill(true),
});
const twelveBarImport = midi.importMusicMidi(twelveBarFile.buffer.slice(0));

test("MIDI round-trip preserves twelve bars and clips beyond bar eight", () => {
  assert.equal(twelveBarImport.bars.length, 12);
  assert.equal(twelveBarImport.bars[10].pattern.kick[3], true);
  assert.deepEqual(twelveBarImport.bars[10].notes, twelveBars[10].notes);
});

test("MIDI duration marker preserves trailing empty bars", () => {
  assert.equal(twelveBarImport.bars[11].notes.length, 0);
  assert.equal(twelveBarImport.bars[11].pattern.kick.some(Boolean), false);
  assert.equal(twelveBarImport.bars[11].pattern.snare.some(Boolean), false);
  assert.equal(twelveBarImport.bars[11].pattern.hat.some(Boolean), false);
});

console.log(`\n${passed} MIDI tests passed; 0 failed.`);
