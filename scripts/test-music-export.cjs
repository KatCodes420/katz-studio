const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

function loadTypeScriptModule(path) {
  const source = fs.readFileSync(path, "utf8")
    .replaceAll("import.meta.env.BASE_URL", '"./"');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const moduleInstance = { exports: {} };
  new Function("module", "exports", compiled)(
    moduleInstance,
    moduleInstance.exports,
  );
  return moduleInstance.exports;
}

const { createWavBlob } = loadTypeScriptModule("src/music/export.ts");
const { createStoredZip } = loadTypeScriptModule("src/music/zip.ts");
const {
  createDefaultMusicMixer,
  createMusicStemMixer,
} = loadTypeScriptModule("src/music/model.ts");

const studio = fs.readFileSync("src/components/MusicStudio.tsx", "utf8");
const worker = fs.readFileSync("public/flac-encoder.worker.js", "utf8");
const preferences = fs.readFileSync("src/music/preferences.ts", "utf8");
const roadmap = fs.readFileSync("MUSIC_STUDIO_ROADMAP.md", "utf8");

let passed = 0;

async function test(name, callback) {
  await callback();
  passed += 1;
  console.log(`PASS ${passed}: ${name}`);
}

function makeAudioBuffer(left, right = left, sampleRate = 48000) {
  const channels = [Float32Array.from(left), Float32Array.from(right)];
  assert.equal(channels[0].length, channels[1].length);

  return {
    length: channels[0].length,
    sampleRate,
    numberOfChannels: 2,
    getChannelData(channel) {
      return channels[channel];
    },
  };
}

function readWavHeader(view, sampleRate, bitDepth, frames) {
  const bytesPerSample = bitDepth / 8;
  const expectedDataBytes = frames * 2 * bytesPerSample;

  assert.equal(view.getUint32(4, true), 36 + expectedDataBytes);
  assert.equal(view.getUint16(20, true), 1, "PCM format");
  assert.equal(view.getUint16(22, true), 2, "stereo");
  assert.equal(view.getUint32(24, true), sampleRate);
  assert.equal(view.getUint32(28, true), sampleRate * 2 * bytesPerSample);
  assert.equal(view.getUint16(32, true), 2 * bytesPerSample);
  assert.equal(view.getUint16(34, true), bitDepth);
  assert.equal(view.getUint32(40, true), expectedDataBytes);
}

function decodeInt24(view, offset) {
  let value =
    view.getUint8(offset) |
    (view.getUint8(offset + 1) << 8) |
    (view.getUint8(offset + 2) << 16);
  if (value & 0x800000) value -= 0x1000000;
  return value;
}

function crc32(data) {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function readStoredZip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  const entries = [];
  let offset = 0;

  while (offset + 4 <= bytes.length) {
    const signature = view.getUint32(offset, true);
    if (signature === 0x02014b50 || signature === 0x06054b50) break;
    assert.equal(signature, 0x04034b50, "valid ZIP local-file signature");

    const flags = view.getUint16(offset + 6, true);
    const method = view.getUint16(offset + 8, true);
    const expectedCrc = view.getUint32(offset + 14, true);
    const compressedSize = view.getUint32(offset + 18, true);
    const size = view.getUint32(offset + 22, true);
    const nameLength = view.getUint16(offset + 26, true);
    const extraLength = view.getUint16(offset + 28, true);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLength + extraLength;

    assert.equal(method, 0, "stored ZIP entry");
    assert.equal(compressedSize, size, "stored sizes agree");
    assert.ok(flags & 0x0800, "UTF-8 filename flag");

    const name = decoder.decode(bytes.subarray(nameStart, nameStart + nameLength));
    const data = bytes.slice(dataStart, dataStart + size);

    assert.equal(data.length, size);
    assert.equal(crc32(data), expectedCrc, `CRC32 for ${name}`);

    entries.push({ name, data });
    offset = dataStart + size;
  }

  assert.ok(
    Array.from({ length: Math.max(0, bytes.length - 3) }, (_, i) =>
      view.getUint32(i, true)
    ).includes(0x06054b50),
    "ZIP end-of-central-directory record exists",
  );

  return entries;
}

(async () => {
  await test("WAV 16-bit PCM writes a correct stereo RIFF header and signed samples", async () => {
    const blob = createWavBlob(
      makeAudioBuffer([-1, 0.5], [1, -0.5], 44100),
      16,
    );
    const bytes = await blob.arrayBuffer();
    const view = new DataView(bytes);

    assert.equal(blob.type, "audio/wav");
    assert.equal(view.getUint32(0, true), 0x46464952);
    assert.equal(view.getUint32(8, true), 0x45564157);
    readWavHeader(view, 44100, 16, 2);

    assert.equal(view.getInt16(44, true), -32768);
    assert.equal(view.getInt16(46, true), 32767);
    assert.equal(view.getInt16(48, true), 16384);
    assert.equal(view.getInt16(50, true), -16384);
  });

  await test("WAV 24-bit PCM writes correct signed little-endian samples", async () => {
    const blob = createWavBlob(
      makeAudioBuffer([-1, 0.5], [1, -0.5]),
      24,
    );
    const view = new DataView(await blob.arrayBuffer());

    readWavHeader(view, 48000, 24, 2);
    assert.equal(decodeInt24(view, 44), -8388608);
    assert.equal(decodeInt24(view, 47), 8388607);
    assert.equal(decodeInt24(view, 50), 4194304);
    assert.equal(decodeInt24(view, 53), -4194304);
  });

  await test("WAV 32-bit PCM writes signed integer samples, not float samples", async () => {
    const blob = createWavBlob(
      makeAudioBuffer([-1, 0.5], [1, -0.5]),
      32,
    );
    const view = new DataView(await blob.arrayBuffer());

    readWavHeader(view, 48000, 32, 2);
    assert.equal(view.getInt32(44, true), -2147483648);
    assert.equal(view.getInt32(48, true), 2147483647);
    assert.equal(view.getInt32(52, true), 1073741824);
    assert.equal(view.getInt32(56, true), -1073741824);
  });

  await test("WAV encoder clamps over-range values and replaces non-finite samples with silence", async () => {
    const blob = createWavBlob(
      makeAudioBuffer([NaN, 1.5], [-1.5, Infinity]),
      16,
    );
    const view = new DataView(await blob.arrayBuffer());

    assert.deepEqual(
      [0, 1, 2, 3].map((index) => view.getInt16(44 + index * 2, true)),
      [0, -32768, 32767, 0],
    );
  });

  await test("WAV encoder duplicates mono data into a stereo file", async () => {
    const mono = {
      length: 2,
      sampleRate: 96000,
      numberOfChannels: 1,
      getChannelData() {
        return Float32Array.from([-1, 0.25]);
      },
    };
    const blob = createWavBlob(mono, 16);
    const view = new DataView(await blob.arrayBuffer());

    readWavHeader(view, 96000, 16, 2);
    assert.equal(view.getInt16(44, true), -32768);
    assert.equal(view.getInt16(46, true), -32768);
    assert.equal(view.getInt16(48, true), 8192);
    assert.equal(view.getInt16(50, true), 8192);
  });

  await test("WAV encoder rejects unsupported runtime bit depths", async () => {
    assert.throws(
      () => createWavBlob(makeAudioBuffer([0], [0]), 8),
      /Unsupported WAV bit depth/,
    );
  });

  await test("Stem mixer isolates a track and ignores pre-existing solo selections", async () => {
    const mixer = createDefaultMusicMixer();
    mixer.kick = { ...mixer.kick, solo: true, volume: 0.3, delaySend: 0.4 };
    mixer.snare = { ...mixer.snare, solo: true, pan: -0.5, reverbSend: 0.7 };

    const stem = createMusicStemMixer(mixer, "snare");

    assert.equal(stem.kick.muted, true);
    assert.equal(stem.snare.muted, false);
    assert.equal(stem.hat.muted, true);
    assert.equal(stem.melody.muted, true);
    for (const track of ["kick", "snare", "hat", "melody"]) {
      assert.equal(stem[track].solo, false);
    }
    assert.equal(stem.kick.volume, 0.3);
    assert.equal(stem.kick.delaySend, 0.4);
    assert.equal(stem.snare.pan, -0.5);
    assert.equal(stem.snare.reverbSend, 0.7);
  });

  await test("Stem export includes the selected channel even when muted in the live mix", async () => {
    const mixer = createDefaultMusicMixer();
    mixer.melody = { ...mixer.melody, muted: true };

    const stem = createMusicStemMixer(mixer, "melody");
    assert.equal(stem.melody.muted, false);
    assert.equal(stem.kick.muted, true);
    assert.equal(stem.snare.muted, true);
    assert.equal(stem.hat.muted, true);
  });

  await test("ZIP archive contains all four valid WAV stem entries with correct CRCs", async () => {
    const tracks = ["kick", "snare", "hat", "melody"];
    const entries = [];

    for (const track of tracks) {
      const wav = await createWavBlob(
        makeAudioBuffer([0, 0.25], [0, -0.25], 48000),
        24,
      );
      entries.push({
        name: `${track}.wav`,
        data: new Uint8Array(await wav.arrayBuffer()),
      });
    }

    const archive = createStoredZip(entries);
    const decoded = readStoredZip(archive);

    assert.deepEqual(decoded.map((entry) => entry.name), [
      "kick.wav", "snare.wav", "hat.wav", "melody.wav",
    ]);
    for (const entry of decoded) {
      assert.equal(
        String.fromCharCode(...entry.data.subarray(0, 4)),
        "RIFF",
      );
      assert.equal(
        String.fromCharCode(...entry.data.subarray(8, 12)),
        "WAVE",
      );
    }
  });

  await test("ZIP builder rejects empty archives and unsafe entry paths", async () => {
    assert.throws(() => createStoredZip([]), /between 1 and 65535/);
    assert.throws(
      () => createStoredZip([{ name: "../outside.wav", data: new Uint8Array() }]),
      /invalid filename/,
    );
    assert.throws(
      () => createStoredZip([{ name: "folder\\..\\outside.wav", data: new Uint8Array() }]),
      /invalid filename/,
    );
  });

  await test("Single-stem and all-stems exports share the same isolated render path", async () => {
    assert.match(
      studio,
      /const renderMixer: MusicMixer = options\.audioClipsOnly\s*\|\|\s*options\.stemTrack === "audioClips"\s*\?\s*createMusicStemMixer\(project\.mixer, "audioClips"\)\s*:\s*options\.stemTrack\s*\?\s*createMusicStemMixer\(project\.mixer, options\.stemTrack\)\s*:\s*project\.mixer;/,
    );
    assert.match(
      studio,
      /const audioClipsOnly = exportStemTrack === "audioClips";/,
    );
    assert.match(
      studio,
      /renderProjectForExport\(\{\s*sampleRate: exportSampleRate,\s*\.\.\.\(audioClipsOnly/,
    );
    assert.match(
      studio,
      /renderProjectForExport\(\{\s*sampleRate: exportSampleRate,\s*stemTrack: track,/,
    );
    assert.match(studio, /audioClipsOnly: true/);
    assert.match(studio, /name: "audio-clips\.wav"/);
    assert.match(studio, /const renderProjectForExport = async/);
    assert.match(studio, /finally \{\s*try \{\s*if \(session\) await endMusicVst3OfflineRender\(session\)/);
    assert.match(studio, /await processOfflineVst3Buffer\([\s\S]*?vst3Events,/);
    assert.doesNotMatch(studio, /const stemProject: Project/);
  });

  await test("Selected sample rate reaches WAV and FLAC rendering", async () => {
    assert.equal((studio.match(/sampleRate: exportSampleRate/g) || []).length, 5);
    assert.match(
      preferences,
      /exportSampleRate: raw\.exportSampleRate === 96000 \? 96000 : raw\.exportSampleRate === 48000 \? 48000 : 44100/,
    );
    assert.match(
      fs.readFileSync("src/music/export.ts", "utf8"),
      /sampleRate: audio\.sampleRate/,
    );
    assert.match(worker, /const sampleRate = message\.sampleRate/);
    assert.match(
      worker,
      /Flac\.create_libflac_encoder\(\s*sampleRate,\s*channels,\s*16/,
    );
  });

  await test("UI exposes all supported sample rates and WAV bit depths", async () => {
    for (const rate of [44100, 48000, 96000]) {
      assert.match(studio, new RegExp(`<option value=\\{${rate}\\}>`));
    }
    for (const depth of [16, 24, 32]) {
      assert.match(studio, new RegExp(`<option value=\\{${depth}\\}>`));
    }
  });

  await test("Roadmap records completed stem and render-format work", async () => {
    assert.match(roadmap, /\[x\] Export individual stems/);
    assert.match(roadmap, /\[x\] Export sample-rate selection/);
    assert.match(roadmap, /WAV bit-depth options \(16\/24\/32-bit\)/);
  });

  console.log(`\n${passed} Music export tests passed; 0 failed.`);
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
