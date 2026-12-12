const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync("public/vst3-audio-processor.js", "utf8");

class MockPort {
  constructor() {
    this.onmessage = null;
    this.messages = [];
    this.closed = false;
  }
  postMessage(data) {
    this.messages.push(data);
  }
  close() {
    this.closed = true;
  }
}

class MockAudioWorkletProcessor {
  constructor() {
    this.port = new MockPort();
  }
}

function createHarness({ auxBusCount = 0 } = {}) {
  let Processor;
  const sandbox = {
    AudioWorkletProcessor: MockAudioWorkletProcessor,
    Float32Array,
    ArrayBuffer,
    registerProcessor(name, constructor) {
      assert.equal(name, "katz-vst3-processor");
      Processor = constructor;
    },
    sampleRate: 48000,
    currentFrame: 0,
  };

  vm.runInNewContext(source, sandbox);
  assert.equal(typeof Processor, "function");

  const processor = new Processor({ processorOptions: { auxBusCount } });
  let frame = 0;

  function quantum(inputValue = 0, sidechainValues = []) {
    sandbox.currentFrame = frame;

    const inputLeft = new Float32Array(128).fill(inputValue);
    const inputRight = new Float32Array(128).fill(inputValue);
    const inputs = [[inputLeft, inputRight]];

    for (let busIndex = 0; busIndex < auxBusCount; busIndex += 1) {
      const value = sidechainValues[busIndex] ?? 0;
      inputs.push([
        new Float32Array(128).fill(value),
        new Float32Array(128).fill(value),
      ]);
    }

    const outputLeft = new Float32Array(128);
    const outputRight = new Float32Array(128);

    processor.process(inputs, [[outputLeft, outputRight]]);

    frame += 128;
    return { left: outputLeft, right: outputRight };
  }

  function quanta(count, inputValue = 0, sidechainValues = []) {
    return Array.from(
      { length: count },
      () => quantum(inputValue, sidechainValues),
    );
  }

  function renderBlock(inputValue = 0, sidechainValues = []) {
    return quanta(4, inputValue, sidechainValues);
  }

  function setTransport(
    time, step, tempo = 120, playing = true,
    timeSigNumerator = 4, timeSigDenominator = 4
  ) {
    processor.port.onmessage({
      data: {
        type: "transport",
        time,
        step,
        tempo,
        playing,
        timeSigNumerator,
        timeSigDenominator,
      },
    });
  }

  function respond(id, value) {
    const left = new Float32Array(512).fill(value);
    const right = new Float32Array(512).fill(value);
    processor.port.onmessage({
      data: {
        type: "processed",
        id,
        left: left.buffer,
        right: right.buffer,
      },
    });
  }

  function requests() {
    return processor.port.messages.filter(message => message.type === "process");
  }

  function flatten(block) {
    return block.flatMap(quantum => Array.from(quantum.left));
  }

  function expectValue(samples, expected) {
    assert.ok(
      samples.every(value => Math.abs(value - expected) < 0.000001),
      `Expected every sample to be ${expected}; got ${samples.slice(0, 8).join(", ")}`,
    );
  }

  return {
    processor, quantum, quanta, renderBlock, respond, requests,
    setTransport, flatten, expectValue,
  };
}

let passed = 0;
function test(name, callback) {
  callback();
  passed += 1;
  console.log(`PASS ${passed}: ${name}`);
}

test("Emits sequential 512-frame processing requests", () => {
  const h = createHarness();
  h.quanta(8, 0.2);
  const requests = h.requests();

  assert.deepEqual(requests.map(item => item.id), [1, 2]);
  assert.equal(requests[0].left.byteLength, 512 * 4);
  assert.equal(requests[0].right.byteLength, 512 * 4);
});

test("Captures configured auxiliary buses as aligned stereo blocks", () => {
  const h = createHarness({ auxBusCount: 2 });
  h.quanta(4, 0.1, [0.25, -0.375]);

  const request = h.requests()[0];
  assert.ok(request);
  assert.equal(request.sidechains.length, 2);

  const firstLeft = new Float32Array(request.sidechains[0].left);
  const firstRight = new Float32Array(request.sidechains[0].right);
  const secondLeft = new Float32Array(request.sidechains[1].left);
  const secondRight = new Float32Array(request.sidechains[1].right);

  assert.equal(firstLeft.length, 512);
  assert.equal(firstRight.length, 512);
  assert.equal(secondLeft.length, 512);
  assert.equal(secondRight.length, 512);
  h.expectValue(Array.from(firstLeft), 0.25);
  h.expectValue(Array.from(firstRight), 0.25);
  h.expectValue(Array.from(secondLeft), -0.375);
  h.expectValue(Array.from(secondRight), -0.375);
});

test("Unconnected auxiliary buses are sent as silent stereo blocks", () => {
  const h = createHarness({ auxBusCount: 1 });
  h.quanta(4, 0.2);

  const request = h.requests()[0];
  assert.ok(request);
  assert.equal(request.sidechains.length, 1);
  h.expectValue(
    Array.from(new Float32Array(request.sidechains[0].left)),
    0,
  );
  h.expectValue(
    Array.from(new Float32Array(request.sidechains[0].right)),
    0,
  );
});

test("Uses processed audio when it arrives before the output deadline", () => {
  const h = createHarness();
  h.quanta(8, 0.2);
  h.respond(1, 0.75);

  const output = h.flatten(h.renderBlock(0.2));
  h.expectValue(output, 0.75);
});

test("Uses the original dry mixer audio when processing misses its deadline", () => {
  const h = createHarness();
  h.quanta(8, 0.25);

  const output = h.flatten(h.renderBlock(0.25));
  h.expectValue(output, 0.25);
  assert.equal(h.processor.nextOutputId, 2);
});

test("A late response cannot begin halfway through an output block", () => {
  const h = createHarness();
  h.quanta(8, 0.25);

  const firstQuantum = h.quantum(0.25);
  h.expectValue(Array.from(firstQuantum.left), 0.25);

  h.respond(1, 0.9);
  const remaining = h.quanta(3, 0.25);
  h.expectValue(remaining.flatMap(item => Array.from(item.left)), 0.25);
  assert.equal(h.processor.nextOutputId, 2);
});

test("Out-of-order responses are played in their original block order", () => {
  const h = createHarness();
  h.quanta(8, 0.2);

  h.respond(2, 0.8);
  h.respond(1, 0.6);

  h.expectValue(h.flatten(h.renderBlock(0.2)), 0.6);
  h.expectValue(h.flatten(h.renderBlock(0.2)), 0.8);
});

test("Duplicate and stale responses cannot replace a block", () => {
  const h = createHarness();
  h.quanta(8, 0.2);

  h.respond(1, 0.4);
  h.respond(1, 0.9);
  h.expectValue(h.flatten(h.renderBlock(0.2)), 0.4);

  h.respond(1, 0.99);
  h.expectValue(h.flatten(h.renderBlock(0.2)), 0.2);
  assert.equal(h.processor.pendingProcessed.has(1), false);
});

test("The completed-block queue is bounded and retains nearer deadlines", () => {
  const h = createHarness();
  h.quanta(8, 0.25);

  h.respond(4, 0.4);
  h.respond(3, 0.3);
  h.respond(2, 0.2);
  h.respond(5, 0.5);
  h.respond(1, 0.1);

  assert.equal(h.processor.pendingProcessed.size, 4);
  assert.equal(h.processor.pendingProcessed.has(5), false);

  h.expectValue(h.flatten(h.renderBlock(0.25)), 0.1);
  h.expectValue(h.flatten(h.renderBlock(0.25)), 0.2);
  h.expectValue(h.flatten(h.renderBlock(0.25)), 0.3);
  h.expectValue(h.flatten(h.renderBlock(0.25)), 0.4);
  h.expectValue(h.flatten(h.renderBlock(0.25)), 0.25);
});

test("Malformed responses are ignored", () => {
  const h = createHarness();
  h.quanta(8);

  h.processor.port.onmessage({
    data: { type: "processed", id: 0, left: new ArrayBuffer(2048), right: new ArrayBuffer(2048) },
  });
  h.processor.port.onmessage({
    data: { type: "processed", id: 1, left: new ArrayBuffer(32), right: new ArrayBuffer(32) },
  });
  h.processor.port.onmessage({
    data: { type: "processed", id: 1.5, left: new ArrayBuffer(2048), right: new ArrayBuffer(2048) },
  });

  assert.equal(h.processor.pendingProcessed.size, 0);
});

test("MIDI events retain their sample-accurate offsets within a block", () => {
  const h = createHarness();
  h.quanta(4, 0.1);

  h.processor.port.onmessage({
    data: {
      type: "midi",
      eventType: "noteOn",
      time: 543 / 48000,
      channel: 0,
      pitch: 60,
      velocity: 0.8,
    },
  });
  h.quanta(4, 0.1);

  const secondBlock = h.requests().find(item => item.id === 2);
  assert.ok(secondBlock);
  assert.equal(secondBlock.events.length, 1);
  assert.equal(secondBlock.events[0].sampleOffset, 31);
  assert.equal(secondBlock.events[0].type, "noteOn");
});

test("Attaches a valid transport snapshot to each captured block", () => {
  const h = createHarness();
  h.setTransport(0, 16, 120, true);
  h.quanta(4);

  const transport = h.requests()[0].transport;
  assert.equal(transport.playing, true);
  assert.equal(transport.projectTimeSamples, 0);
  assert.equal(transport.projectTimeMusic, 4);
  assert.equal(transport.barPositionMusic, 4);
  assert.equal(transport.tempo, 120);
  assert.equal(transport.timeSigNumerator, 4);
  assert.equal(transport.timeSigDenominator, 4);
});

test("Interpolates musical position using the block sample frame and tempo", () => {
  const h = createHarness();
  h.setTransport(0, 0, 120, true);
  h.quanta(8);

  const transport = h.requests()[1].transport;
  assert.equal(transport.projectTimeSamples, 512);
  assert.ok(Math.abs(transport.projectTimeMusic - (512 / 48000 * 2)) < 1e-12);
});

test("Loop wraps musical PPQ without resetting the continuous sample clock", () => {
  const h = createHarness();
  h.setTransport(0, 64, 120, true);
  h.quanta(4);

  h.setTransport(512 / 48000, 32, 120, true);
  h.quanta(4);

  const requests = h.requests();
  assert.equal(requests[0].transport.projectTimeMusic, 16);
  assert.equal(requests[1].transport.projectTimeMusic, 8);
  assert.equal(requests[1].transport.projectTimeSamples, 512);
});

test("Stop cancels future scheduled transport updates", () => {
  const h = createHarness();
  h.setTransport(4096 / 48000, 100, 120, true);
  h.setTransport(0, 4, 120, false);
  h.quanta(4);

  const transport = h.requests()[0].transport;
  assert.equal(transport.playing, false);
  assert.equal(transport.projectTimeMusic, 1);
  assert.equal(h.processor.pendingTransportEvents.length, 0);
});

test("Malformed transport messages are ignored", () => {
  const h = createHarness();
  h.setTransport(0, -1, 120, true);
  h.setTransport(0, 0, 120, true, 4, 3);
  h.setTransport(0, 0, 0, true);

  assert.equal(h.processor.pendingTransportEvents.length, 0);
});

test("Parameter automation is emitted at its exact sample offset", () => {
  const h = createHarness();
  h.processor.port.onmessage({
    data: {
      type: "parameterAutomation",
      time: 240 / 48000,
      id: 0x12345678,
      value: 0.625,
    },
  });

  h.quanta(4);
  const event = h.requests()[0].events.find(item => item.type === "parameter");
  assert.ok(event);
  assert.equal(event.sampleOffset, 240);
  assert.equal(event.type, "parameter");
  assert.equal(event.id, 0x12345678);
  assert.equal(event.value, 0.625);
});

test("Emits the full combined MIDI and parameter event capacity", () => {
  const h = createHarness();

  for (let index = 0; index < 1024; index += 1) {
    h.processor.port.onmessage({
      data: {
        type: "midi",
        eventType: "noteOn",
        time: 0,
        channel: index % 16,
        pitch: index % 128,
        velocity: 0.5,
      },
    });
    h.processor.port.onmessage({
      data: {
        type: "parameterAutomation",
        time: 0,
        id: index,
        value: 0.5,
      },
    });
  }

  h.quanta(4);
  const block = h.requests()[0];
  assert.ok(block);
  assert.equal(block.events.length, 2048);
  assert.equal(
    block.events.filter(event => event.type === "noteOn").length,
    1024,
  );
  assert.equal(
    block.events.filter(event => event.type === "parameter").length,
    1024,
  );
});

test("Playback stop cancels future parameter automation events", () => {
  const h = createHarness();
  h.processor.port.onmessage({
    data: {
      type: "parameterAutomation",
      time: 1440 / 48000,
      id: 42,
      value: 0.9,
    },
  });
  h.setTransport(240 / 48000, 0, 120, false);
  h.quanta(12);

  assert.equal(
    h.requests().some(request =>
      request.events.some(event => event.type === "parameter")
    ),
    false,
  );
});

test("Invalid parameter automation messages are ignored", () => {
  const h = createHarness();
  for (const data of [
    { type: "parameterAutomation", time: 0, id: -1, value: 0.5 },
    { type: "parameterAutomation", time: 0, id: 1, value: 1.1 },
    { type: "parameterAutomation", time: -1, id: 1, value: 0.5 },
  ]) {
    h.processor.port.onmessage({ data });
  }

  h.quanta(4);
  assert.equal(h.requests()[0].events.length, 0);
});

console.log(`\n${passed} VST3 audio worklet tests passed; 0 failed.`);
