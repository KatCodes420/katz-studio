const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

const studio = fs.readFileSync("src/components/MusicStudio.tsx", "utf8");

const start = studio.indexOf(
  "function createMixerNodes(context: BaseAudioContext): MixerNodes {"
);
const end = studio.indexOf(
  "\nasync function connectVst3Processor",
  start
);

assert.ok(start >= 0 && end > start, "Mixer factory source must exist.");

const factorySource = studio.slice(start, end);
const compiled = ts.transpileModule(factorySource, {
  compilerOptions: {
    module: ts.ModuleKind.None,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;

function parameter() {
  return {
    setValueAtTime() {},
    setTargetAtTime() {},
  };
}

class FakeAudioNode {
  constructor(name, context) {
    this.name = name;
    this.context = context;
    this.connections = [];
  }

  connect(target) {
    this.connections.push(target);
    return target;
  }
}

class FakeAudioContext {
  constructor() {
    this.currentTime = 1;
    this.destination = new FakeAudioNode("destination", this);
  }

  createGain() {
    const node = new FakeAudioNode("gain", this);
    node.gain = parameter();
    return node;
  }

  createAnalyser() {
    const node = new FakeAudioNode("analyser", this);
    node.fftSize = 2048;
    return node;
  }

  createBiquadFilter() {
    const node = new FakeAudioNode("biquad", this);
    node.frequency = parameter();
    node.Q = parameter();
    node.gain = parameter();
    return node;
  }

  createDynamicsCompressor() {
    const node = new FakeAudioNode("compressor", this);
    node.knee = parameter();
    node.threshold = parameter();
    node.ratio = parameter();
    node.attack = parameter();
    node.release = parameter();
    return node;
  }

  createStereoPanner() {
    const node = new FakeAudioNode("panner", this);
    node.pan = parameter();
    return node;
  }

  createDelay() {
    const node = new FakeAudioNode("delay", this);
    node.delayTime = parameter();
    return node;
  }

  createConvolver() {
    return new FakeAudioNode("convolver", this);
  }
}

const loadFactory = new Function(
  "createReverbImpulse",
  `${compiled}\nreturn { createMixerNodes, getMusicMeterSources };`
);

const { createMixerNodes, getMusicMeterSources } = loadFactory(
  () => ({ mockImpulse: true }),
);

const context = new FakeAudioContext();
const nodes = createMixerNodes(context);
let passed = 0;

function test(name, callback) {
  callback();
  passed += 1;
  console.log(`PASS ${passed}: ${name}`);
}

function connected(from, to) {
  return from.connections.includes(to);
}

const tracks = ["kick", "snare", "hat", "melody", "audioClips"];

test("Creates exactly five independent channel analysers", () => {
  assert.deepEqual(Object.keys(nodes.channels).sort(), [...tracks].sort());

  for (const track of tracks) {
    assert.equal(nodes.channels[track].analyser.fftSize, 1024);
    assert.equal(nodes.channels[track].analyser.context, context);
  }
});

test("Every channel analyser observes its post-pan signal", () => {
  for (const track of tracks) {
    const channel = nodes.channels[track];

    assert.ok(connected(channel.gain, channel.pan));
    assert.ok(connected(channel.pan, channel.analyser));
    assert.ok(connected(channel.analyser, channel.masterSend));
    assert.ok(connected(channel.masterSend, nodes.master));
    assert.ok(!connected(channel.pan, nodes.master));
  }
});

test("Channel analyser taps preserve delay and reverb sends", () => {
  for (const track of tracks) {
    const channel = nodes.channels[track];

    assert.ok(connected(channel.pan, channel.delaySend));
    assert.ok(connected(channel.pan, channel.reverbSend));
    assert.ok(connected(channel.delaySend, nodes.delay));
    assert.ok(connected(channel.reverbSend, nodes.reverb));
  }
});

test("Master analyser observes the complete output after the VST3 insert", () => {
  assert.ok(connected(nodes.master, nodes.eqLow));
  assert.ok(connected(nodes.eqLow, nodes.eqMid));
  assert.ok(connected(nodes.eqMid, nodes.eqHigh));
  assert.ok(connected(nodes.eqHigh, nodes.compressor));
  assert.ok(connected(nodes.compressor, nodes.vst3Input));
  assert.ok(connected(nodes.vst3Input, nodes.vst3Output));
  assert.ok(connected(nodes.vst3Output, nodes.masterLimiterInput));
  assert.ok(connected(nodes.masterLimiterInput, nodes.masterLimiterOutput));
  assert.ok(connected(nodes.masterLimiterOutput, nodes.masterAnalyser));
  assert.ok(connected(nodes.masterAnalyser, context.destination));
  assert.ok(!connected(nodes.vst3Output, nodes.masterAnalyser));
  assert.ok(!connected(nodes.vst3Output, context.destination));
  assert.equal(nodes.masterAnalyser.fftSize, 1024);
});

test("Live master lookahead limiter is inserted before the master analyser", () => {
  assert.match(studio, /async function ensureMusicMasterLimiter\(/);
  assert.match(studio, /nodes\.masterLimiterInput\.disconnect\(nodes\.masterLimiterOutput\)/);
  assert.match(studio, /nodes\.masterLimiterInput\.connect\(limiter\)/);
  assert.match(studio, /limiter\.connect\(nodes\.masterLimiterOutput\)/);
  assert.equal(
    (studio.match(/await ensureMusicMasterLimiter\(context, mixerNodesRef\.current!\);/g) || []).length,
    3,
    "playback, sample preview and drum preview must all enable the limiter",
  );
});

test("Master analyser includes delay and reverb returns", () => {
  assert.ok(connected(nodes.delayWet, nodes.master));
  assert.ok(connected(nodes.reverbWet, nodes.master));
  assert.ok(connected(nodes.master, nodes.eqLow));
});

test("Meter source registry exposes the exact live analysers", () => {
  const sources = getMusicMeterSources(nodes);

  for (const track of tracks) {
    assert.equal(sources.channels[track], nodes.channels[track].analyser);
  }

  assert.equal(sources.master, nodes.masterAnalyser);
});

test("Playback and both sample-preview paths register meter sources", () => {
  const registration = "setMeterSources(getMusicMeterSources(meterNodes));";
  const count = studio.split(registration).length - 1;

  assert.equal(count, 3, "Expected playback, sample-slice and drum-preview registration");
  assert.equal((studio.match(/new AudioContext\(/g) || []).length, 3);
});

test("Mixer UI displays master and all five channel analysers", () => {
  assert.ok(studio.includes("<MusicLevelMeters"));
  assert.ok(studio.includes("channels={meterSources?.channels ?? null}"));
  assert.ok(studio.includes("master={meterSources?.master ?? null}"));
  assert.ok(studio.includes("active={meterSources !== null}"));
});

test("Changing the audio context releases old analyser references", () => {
  assert.ok(studio.includes("setMeterSources(null);"));
});

console.log(`\n${passed} metering integration tests passed; 0 failed.`);
