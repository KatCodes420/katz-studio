const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync("public/music-master-limiter.js", "utf8");
const SAMPLE_RATE = 48000;
const LOOKAHEAD_FRAMES = Math.round(SAMPLE_RATE * 5 / 1000);
const CEILING = Math.pow(10, -1 / 20);
let Processor = null;

class MockAudioWorkletProcessor {}
const sandbox = {
  AudioWorkletProcessor: MockAudioWorkletProcessor,
  Float32Array,
  Float64Array,
  Math,
  Number,
  sampleRate: SAMPLE_RATE,
  registerProcessor(name, constructor) {
    assert.equal(name, "katz-master-limiter");
    Processor = constructor;
  },
};
vm.runInNewContext(source, sandbox);
assert.equal(typeof Processor, "function", "master limiter processor must register");

function render(frameCount, sampleAt) {
  const processor = new Processor();
  const left = new Float32Array(frameCount);
  const right = new Float32Array(frameCount);
  let cursor = 0;

  while (cursor < frameCount) {
    const inputLeft = new Float32Array(128);
    const inputRight = new Float32Array(128);
    const outputLeft = new Float32Array(128);
    const outputRight = new Float32Array(128);

    for (let offset = 0; offset < 128; offset += 1) {
      const sample = sampleAt(cursor + offset);
      inputLeft[offset] = sample[0];
      inputRight[offset] = sample[1];
    }

    processor.process(
      [[inputLeft, inputRight]],
      [[outputLeft, outputRight]],
    );
    left.set(outputLeft, cursor);
    right.set(outputRight, cursor);
    cursor += 128;
  }

  return { left, right };
}

function near(actual, expected, tolerance = 0.00002) {
  assert.ok(Math.abs(actual - expected) <= tolerance,
    `Expected ${actual} to be near ${expected} (±${tolerance})`);
}
function maxPeak(left, right) {
  let peak = 0;
  for (let index = 0; index < left.length; index += 1) {
    peak = Math.max(peak, Math.abs(left[index]), Math.abs(right[index]));
  }
  return peak;
}

let passed = 0;
function test(name, callback) {
  callback();
  passed += 1;
  console.log(`PASS ${passed}: ${name}`);
}

test("Processor registers the dedicated master limiter", () => {
  assert.equal(typeof Processor, "function");
});

test("Lookahead delay starts with silence and preserves sub-ceiling stereo audio", () => {
  const rendered = render(4096, () => [0.4, -0.5]);
  for (let index = 0; index < LOOKAHEAD_FRAMES; index += 1) {
    assert.equal(rendered.left[index], 0);
    assert.equal(rendered.right[index], 0);
  }
  near(rendered.left[LOOKAHEAD_FRAMES], 0.4);
  near(rendered.right[LOOKAHEAD_FRAMES], -0.5);
});

test("A transient is limited and linked gain preserves stereo balance", () => {
  const impulseFrame = 300;
  const preTransientFrame = impulseFrame - LOOKAHEAD_FRAMES;
  const rendered = render(8192, frame => {
    if (frame === preTransientFrame) return [0.5, 0.25];
    if (frame === impulseFrame) return [2, 0.5];
    return [0, 0];
  });
  near(rendered.left[LOOKAHEAD_FRAMES + preTransientFrame], CEILING * 0.25, 1e-6);
  near(rendered.right[LOOKAHEAD_FRAMES + preTransientFrame], CEILING * 0.125, 1e-6);
  near(rendered.left[LOOKAHEAD_FRAMES + impulseFrame], CEILING, 1e-6);
  near(rendered.right[LOOKAHEAD_FRAMES + impulseFrame], CEILING * 0.25, 1e-6);
  assert.ok(maxPeak(rendered.left, rendered.right) <= CEILING + 1e-7);
});

test("The limiter releases gain smoothly after a high peak", () => {
  const rendered = render(32768, frame => frame === 0 ? [2, 0.5] : [0.5, 0.25]);
  const first = LOOKAHEAD_FRAMES;
  assert.ok(rendered.left[first + 100] > rendered.left[first + 1]);
  assert.ok(rendered.left[first + 10000] > rendered.left[first + 100]);
  near(rendered.left[first + 30000], 0.5, 0.002);
  assert.ok(maxPeak(rendered.left, rendered.right) <= CEILING + 1e-7);
});

test("Missing or non-finite input samples are rendered as silence", () => {
  const rendered = render(2048, frame => {
    if (frame === 240) return [NaN, Infinity];
    if (frame === 241) return [-Infinity, 0.2];
    return [0, 0];
  });
  assert.ok(Array.from(rendered.left).every(Number.isFinite));
  assert.ok(Array.from(rendered.right).every(Number.isFinite));
  assert.equal(rendered.left[LOOKAHEAD_FRAMES + 240], 0);
  assert.equal(rendered.right[LOOKAHEAD_FRAMES + 240], 0);
  assert.ok(maxPeak(rendered.left, rendered.right) <= CEILING + 1e-7);
});

console.log(`\n${passed} master limiter AudioWorklet tests passed.`);
