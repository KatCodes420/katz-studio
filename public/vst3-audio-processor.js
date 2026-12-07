class KatzVst3Processor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.captureLeft = new Float32Array(512);
    this.captureRight = new Float32Array(512);
    this.captureIndex = 0;
    this.nextId = 1;
    this.outputQueue = [];
    this.outputBlock = null;
    this.outputOffset = 0;
    this.startupFrames = 1024;
    this.captureBlockStartFrame = 0;
    this.pendingMidiEvents = [];

    this.port.onmessage = ({ data }) => {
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

      if (data?.type !== "processed" ||
          !(data.left instanceof ArrayBuffer) ||
          !(data.right instanceof ArrayBuffer)) return;

      const left = new Float32Array(data.left);
      const right = new Float32Array(data.right);
      if (left.length !== 512 || right.length !== 512) return;

      if (this.outputQueue.length >= 8) this.outputQueue.shift();
      this.outputQueue.push({ left, right });
    };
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
      this.captureIndex += 1;

      let left = 0;
      let right = 0;

      if (this.startupFrames > 0) {
        this.startupFrames -= 1;
      } else {
        if (!this.outputBlock && this.outputQueue.length) {
          this.outputBlock = this.outputQueue.shift();
          this.outputOffset = 0;
        }

        if (this.outputBlock) {
          left = this.outputBlock.left[this.outputOffset];
          right = this.outputBlock.right[this.outputOffset];
          this.outputOffset += 1;

          if (this.outputOffset === 512) {
            this.outputBlock = null;
            this.outputOffset = 0;
          }
        }
      }

      if (outputLeft) outputLeft[i] = left;
      if (outputRight) outputRight[i] = right;
    }

    if (this.captureIndex === 512) {
      const left = this.captureLeft;
      const right = this.captureRight;
      const id = this.nextId++;

      this.captureLeft = new Float32Array(512);
      this.captureRight = new Float32Array(512);
      this.captureIndex = 0;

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
      dueEvents.sort((a, b) => a.sampleOffset - b.sampleOffset);

      this.port.postMessage({
        type: "process",
        id,
        left: left.buffer,
        right: right.buffer,
        events: dueEvents,
      }, [left.buffer, right.buffer]);
    }

    return true;
  }
}

registerProcessor("katz-vst3-processor", KatzVst3Processor);
