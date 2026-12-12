const KATZ_VST3_MAX_PENDING_BLOCKS = 4;

class KatzVst3Processor extends AudioWorkletProcessor {
  constructor(options = {}) {
    super();
    const requestedAuxBusCount = options?.processorOptions?.auxBusCount;
    this.auxBusCount = Number.isInteger(requestedAuxBusCount)
      ? Math.max(0, Math.min(15, requestedAuxBusCount))
      : 0;
    this.captureLeft = new Float32Array(512);
    this.captureRight = new Float32Array(512);
    this.captureSidechains = Array.from(
      { length: this.auxBusCount },
      () => ({
        left: new Float32Array(512),
        right: new Float32Array(512),
      }),
    );
    this.captureIndex = 0;
    this.nextId = 1;

    // Processed blocks and dry fallbacks are kept by sequence ID.
    this.pendingProcessed = new Map();
    this.pendingDry = new Map();
    this.nextOutputId = 1;
    this.outputBlock = null;
    this.outputOffset = 0;
    this.startupFrames = 1024;
    this.captureBlockStartFrame = 0;
    this.pendingMidiEvents = [];
    this.pendingParameterEvents = [];
    this.pendingTransportEvents = [];
    this.activeTransport = {
      frame: 0,
      step: 0,
      tempo: 120,
      timeSigNumerator: 4,
      timeSigDenominator: 4,
      playing: false,
    };

    this.port.onmessage = ({ data }) => {
      if (data?.type === "transport") {
        const validDenominators = [1, 2, 4, 8, 16, 32, 64];
        if (
          !Number.isFinite(data.time) || data.time < 0 ||
          !Number.isSafeInteger(Math.round(data.time * sampleRate)) ||
          !Number.isSafeInteger(data.step) || data.step < 0 ||
          !Number.isFinite(data.tempo) || data.tempo < 1 || data.tempo > 1000 ||
          !Number.isInteger(data.timeSigNumerator) ||
          data.timeSigNumerator < 1 || data.timeSigNumerator > 64 ||
          !validDenominators.includes(data.timeSigDenominator) ||
          typeof data.playing !== "boolean"
        ) return;

        const event = {
          frame: Math.round(data.time * sampleRate),
          step: data.step,
          tempo: data.tempo,
          timeSigNumerator: data.timeSigNumerator,
          timeSigDenominator: data.timeSigDenominator,
          playing: data.playing,
        };

        // Stop cancels any future transport updates already scheduled ahead.
        if (!event.playing) {
          this.pendingTransportEvents.length = 0;
          this.pendingParameterEvents.length = 0;
        }

        this.pendingTransportEvents.push(event);
        this.pendingTransportEvents.sort((a, b) => a.frame - b.frame);
        if (this.pendingTransportEvents.length > 256) {
          this.pendingTransportEvents.length = 256;
        }
        return;
      }

      if (data?.type === "midi") {
        if (
          !["noteOn", "noteOff"].includes(data.eventType) ||
          !Number.isInteger(data.pitch) || data.pitch < 0 || data.pitch > 127 ||
          !Number.isFinite(data.time) ||
          this.pendingMidiEvents.length >= 1024
        ) return;

        this.pendingMidiEvents.push({
          frame: Math.round(data.time * sampleRate),
          type: data.eventType,
          channel: Number.isInteger(data.channel) ? data.channel : 0,
          pitch: data.pitch,
          velocity: Number.isFinite(data.velocity)
            ? Math.max(0, Math.min(1, data.velocity))
            : 0,
        });
        return;
      }

      if (data?.type === "parameterAutomation") {
        if (
          !Number.isInteger(data.id) || data.id < 0 || data.id > 0xffffffff ||
          !Number.isFinite(data.value) || data.value < 0 || data.value > 1 ||
          !Number.isFinite(data.time) || data.time < 0 ||
          this.pendingParameterEvents.length >= 1024
        ) return;

        const frame = Math.round(data.time * sampleRate);
        if (!Number.isSafeInteger(frame)) return;

        this.pendingParameterEvents.push({
          frame,
          id: data.id,
          value: data.value,
        });
        this.pendingParameterEvents.sort((a, b) => a.frame - b.frame);
        return;
      }

      if (
        data?.type !== "processed" ||
        !Number.isSafeInteger(data.id) ||
        data.id < this.nextOutputId ||
        !(data.left instanceof ArrayBuffer) ||
        !(data.right instanceof ArrayBuffer)
      ) return;

      const left = new Float32Array(data.left);
      const right = new Float32Array(data.right);
      if (left.length !== 512 || right.length !== 512) return;

      this.storePendingBlock(
        this.pendingProcessed,
        data.id,
        { left, right },
      );
    };
  }

  transportAtFrame(frame) {
    while (
      this.pendingTransportEvents.length > 0 &&
      this.pendingTransportEvents[0].frame <= frame
    ) {
      this.activeTransport = this.pendingTransportEvents.shift();
    }

    const active = this.activeTransport;
    const elapsedFrames = active.playing
      ? Math.max(0, frame - active.frame)
      : 0;
    const projectTimeMusic = active.step / 4 +
      (elapsedFrames / sampleRate) * (active.tempo / 60);
    const quarterNotesPerBar =
      active.timeSigNumerator * 4 / active.timeSigDenominator;
    const barPositionMusic =
      Math.floor((projectTimeMusic + 1e-9) / quarterNotesPerBar) *
      quarterNotesPerBar;

    return {
      playing: active.playing,
      projectTimeSamples: frame,
      projectTimeMusic,
      barPositionMusic,
      tempo: active.tempo,
      timeSigNumerator: active.timeSigNumerator,
      timeSigDenominator: active.timeSigDenominator,
    };
  }

  storePendingBlock(queue, id, block) {
    if (queue.has(id)) return;

    if (queue.size >= KATZ_VST3_MAX_PENDING_BLOCKS) {
      let highestId = -1;
      for (const pendingId of queue.keys()) {
        if (pendingId > highestId) highestId = pendingId;
      }

      // Keep the blocks nearest to the next output deadline.
      if (id >= highestId) return;
      queue.delete(highestId);
    }

    queue.set(id, block);
  }

  discardStaleBlocks(queue) {
    for (const id of queue.keys()) {
      if (id < this.nextOutputId) queue.delete(id);
    }
  }

  process(inputs, outputs) {
    if (this.captureIndex === 0) {
      this.captureBlockStartFrame = currentFrame;
    }

    const input = inputs[0] || [];
    const output = outputs[0] || [];
    const inputLeft = input[0];
    const inputRight = input[1] || inputLeft;
    const outputLeft = output[0];
    const outputRight = output[1];

    for (let i = 0; i < 128; i += 1) {
      this.captureLeft[this.captureIndex] = inputLeft?.[i] ?? 0;
      this.captureRight[this.captureIndex] = inputRight?.[i] ?? 0;

      for (let busIndex = 0; busIndex < this.auxBusCount; busIndex += 1) {
        const auxInput = inputs[busIndex + 1] || [];
        const auxLeft = auxInput[0];
        const auxRight = auxInput[1] || auxLeft;
        const capture = this.captureSidechains[busIndex];
        capture.left[this.captureIndex] = auxLeft?.[i] ?? 0;
        capture.right[this.captureIndex] = auxRight?.[i] ?? 0;
      }

      this.captureIndex += 1;

      let left = 0;
      let right = 0;

      if (this.startupFrames > 0) {
        this.startupFrames -= 1;
      } else {
        // Select exactly once at the beginning of each 512-frame output block.
        // Never start a late response in the middle of an output block.
        if (this.outputOffset === 0) {
          this.outputBlock =
            this.pendingProcessed.get(this.nextOutputId) ??
            this.pendingDry.get(this.nextOutputId) ??
            null;

          this.pendingProcessed.delete(this.nextOutputId);
          this.pendingDry.delete(this.nextOutputId);
        }

        if (this.outputBlock) {
          left = this.outputBlock.left[this.outputOffset];
          right = this.outputBlock.right[this.outputOffset];
        }

        this.outputOffset += 1;
        if (this.outputOffset === 512) {
          this.outputOffset = 0;
          this.outputBlock = null;
          this.nextOutputId += 1;
          this.discardStaleBlocks(this.pendingProcessed);
          this.discardStaleBlocks(this.pendingDry);
        }
      }

      if (outputLeft) outputLeft[i] = left;
      if (outputRight) outputRight[i] = right;
    }

    if (this.captureIndex === 512) {
      const left = this.captureLeft;
      const right = this.captureRight;
      const id = this.nextId++;

      const sidechains = this.captureSidechains.map(({ left, right }) => ({
        left: left.buffer,
        right: right.buffer,
      }));

      this.captureLeft = new Float32Array(512);
      this.captureRight = new Float32Array(512);
      this.captureSidechains = this.captureSidechains.map(() => ({
        left: new Float32Array(512),
        right: new Float32Array(512),
      }));
      this.captureIndex = 0;

      // Retain a local copy so a missed deadline can bypass the plugin
      // without interrupting the rest of the mixer.
      this.storePendingBlock(
        this.pendingDry,
        id,
        { left: left.slice(), right: right.slice() },
      );

      const blockEndFrame = this.captureBlockStartFrame + 512;
      const dueEvents = [];
      const futureEvents = [];

      for (const event of this.pendingMidiEvents) {
        if (event.frame < blockEndFrame) {
          dueEvents.push({
            sampleOffset: Math.max(
              0,
              Math.min(511, event.frame - this.captureBlockStartFrame)
            ),
            type: event.type,
            channel: event.channel,
            pitch: event.pitch,
            velocity: event.velocity,
          });
        } else {
          futureEvents.push(event);
        }
      }
      this.pendingMidiEvents = futureEvents;

      const dueParameterEvents = [];
      const futureParameterEvents = [];
      for (const event of this.pendingParameterEvents) {
        if (event.frame < blockEndFrame) {
          dueParameterEvents.push({
            sampleOffset: Math.max(
              0,
              Math.min(511, event.frame - this.captureBlockStartFrame)
            ),
            type: "parameter",
            id: event.id,
            value: event.value,
          });
        } else {
          futureParameterEvents.push(event);
        }
      }
      this.pendingParameterEvents = futureParameterEvents;

      const blockEvents = [...dueEvents, ...dueParameterEvents];
      blockEvents.sort((a, b) => a.sampleOffset - b.sampleOffset);

      this.port.postMessage({
        type: "process",
        id,
        left: left.buffer,
        right: right.buffer,
        events: blockEvents,
        sidechains,
        transport: this.transportAtFrame(this.captureBlockStartFrame),
      }, [
        left.buffer,
        right.buffer,
        ...sidechains.flatMap(({ left, right }) => [left, right]),
      ]);
    }

    return true;
  }
}

registerProcessor("katz-vst3-processor", KatzVst3Processor);
