const KATZ_MASTER_LIMITER_CEILING = Math.pow(10, -1 / 20);
const KATZ_MASTER_LIMITER_LOOKAHEAD_MS = 5;
const KATZ_MASTER_LIMITER_RELEASE_MS = 60;

class KatzMasterLimiterProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.lookaheadFrames = Math.max(
      1,
      Math.round(sampleRate * KATZ_MASTER_LIMITER_LOOKAHEAD_MS / 1000),
    );
    this.bufferLength = this.lookaheadFrames + 1;
    this.delayLeft = new Float32Array(this.bufferLength);
    this.delayRight = new Float32Array(this.bufferLength);

    // A monotonic deque tracks the maximum linked-stereo peak in the
    // lookahead window without scanning the entire window per audio frame.
    this.dequeCapacity = this.lookaheadFrames + 2;
    this.dequeFrames = new Float64Array(this.dequeCapacity);
    this.dequePeaks = new Float32Array(this.dequeCapacity);
    this.dequeHead = 0;
    this.dequeSize = 0;

    this.frame = 0;
    this.gain = 1;
    this.releaseCoefficient = 1 - Math.exp(
      -1 / (KATZ_MASTER_LIMITER_RELEASE_MS / 1000 * sampleRate),
    );
  }

  process(inputs, outputs) {
    const output = outputs[0];
    if (!output || !output[0]) return true;

    const input = inputs[0] || [];
    const inputLeft = input[0];
    const inputRight = input[1] || inputLeft;
    const outputLeft = output[0];
    const outputRight = output[1] || outputLeft;

    for (let index = 0; index < outputLeft.length; index += 1) {
      const left = inputLeft && Number.isFinite(inputLeft[index]) ? inputLeft[index] : 0;
      const right = inputRight && Number.isFinite(inputRight[index]) ? inputRight[index] : 0;
      const frame = this.frame;
      const slot = frame % this.bufferLength;
      this.delayLeft[slot] = left;
      this.delayRight[slot] = right;

      const peak = Math.max(Math.abs(left), Math.abs(right));
      while (this.dequeSize > 0) {
        const last = (this.dequeHead + this.dequeSize - 1) % this.dequeCapacity;
        if (this.dequePeaks[last] > peak) break;
        this.dequeSize -= 1;
      }
      const insert = (this.dequeHead + this.dequeSize) % this.dequeCapacity;
      this.dequeFrames[insert] = frame;
      this.dequePeaks[insert] = peak;
      this.dequeSize += 1;

      const oldestFrame = frame - this.lookaheadFrames;
      while (
        this.dequeSize > 0 &&
        this.dequeFrames[this.dequeHead] < oldestFrame
      ) {
        this.dequeHead = (this.dequeHead + 1) % this.dequeCapacity;
        this.dequeSize -= 1;
      }

      if (frame >= this.lookaheadFrames) {
        const futurePeak = this.dequeSize > 0 ? this.dequePeaks[this.dequeHead] : 0;
        const targetGain = futurePeak > KATZ_MASTER_LIMITER_CEILING
          ? KATZ_MASTER_LIMITER_CEILING / futurePeak
          : 1;

        if (targetGain < this.gain) {
          this.gain = targetGain;
        } else {
          this.gain += (targetGain - this.gain) * this.releaseCoefficient;
        }

        const delayedFrame = frame - this.lookaheadFrames;
        const delayedSlot = delayedFrame % this.bufferLength;
        outputLeft[index] = Math.max(
          -KATZ_MASTER_LIMITER_CEILING,
          Math.min(KATZ_MASTER_LIMITER_CEILING, this.delayLeft[delayedSlot] * this.gain),
        );
        if (outputRight !== outputLeft) {
          outputRight[index] = Math.max(
            -KATZ_MASTER_LIMITER_CEILING,
            Math.min(KATZ_MASTER_LIMITER_CEILING, this.delayRight[delayedSlot] * this.gain),
          );
        }
      } else {
        outputLeft[index] = 0;
        if (outputRight !== outputLeft) outputRight[index] = 0;
      }

      this.frame += 1;
    }

    return true;
  }
}

registerProcessor("katz-master-limiter", KatzMasterLimiterProcessor);
