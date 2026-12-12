export const MUSIC_MASTER_LIMITER_CEILING_DB = -1;
export const MUSIC_MASTER_LIMITER_CEILING = Math.pow(10, MUSIC_MASTER_LIMITER_CEILING_DB / 20);
export const MUSIC_MASTER_LIMITER_LOOKAHEAD_MS = 5;
export const MUSIC_MASTER_LIMITER_RELEASE_MS = 60;

export type MusicMasterLimiterStats = {
  inputPeak: number;
  outputPeak: number;
  maxGainReductionDb: number;
  limitedFrames: number;
};

/**
 * Applies a stereo-linked, lookahead sample-peak limiter in place.
 * The future-window peak detector gives the gain envelope time to act before
 * each transient, while the shared gain preserves the stereo image.
 */
export function limitMusicStereoSamples(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number,
): MusicMasterLimiterStats {
  if (left.length !== right.length) {
    throw new Error("Master limiter channels must have matching frame counts.");
  }
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
    throw new Error("Master limiter sample rate must be a positive finite number.");
  }

  const length = left.length;
  const lookaheadFrames = Math.max(
    1,
    Math.round(sampleRate * MUSIC_MASTER_LIMITER_LOOKAHEAD_MS / 1000),
  );
  const releaseCoefficient = 1 - Math.exp(
    -1 / (MUSIC_MASTER_LIMITER_RELEASE_MS / 1000 * sampleRate),
  );
  const futurePeaks = new Float32Array(length);
  const deque = new Int32Array(length);
  let inputPeak = 0;

  for (let frame = 0; frame < length; frame += 1) {
    const leftSample = Number.isFinite(left[frame]) ? left[frame] : 0;
    const rightSample = Number.isFinite(right[frame]) ? right[frame] : 0;
    const peak = Math.max(Math.abs(leftSample), Math.abs(rightSample));
    futurePeaks[frame] = peak;
    inputPeak = Math.max(inputPeak, peak);
  }

  let head = 0;
  let tail = 0;
  let rightEdge = -1;
  let gain = 1;
  let minimumGain = 1;
  let outputPeak = 0;
  let limitedFrames = 0;

  for (let frame = 0; frame < length; frame += 1) {
    const windowEnd = Math.min(length - 1, frame + lookaheadFrames);
    while (rightEdge < windowEnd) {
      rightEdge += 1;
      while (tail > head && futurePeaks[deque[tail - 1]] <= futurePeaks[rightEdge]) {
        tail -= 1;
      }
      deque[tail] = rightEdge;
      tail += 1;
    }

    while (head < tail && deque[head] < frame) head += 1;
    const windowPeak = head < tail ? futurePeaks[deque[head]] : 0;
    const targetGain = windowPeak > MUSIC_MASTER_LIMITER_CEILING
      ? MUSIC_MASTER_LIMITER_CEILING / windowPeak
      : 1;

    if (targetGain < gain) {
      gain = targetGain;
    } else {
      gain += (targetGain - gain) * releaseCoefficient;
    }

    minimumGain = Math.min(minimumGain, gain);
    if (gain < 0.999999) limitedFrames += 1;

    const inputLeft = Number.isFinite(left[frame]) ? left[frame] : 0;
    const inputRight = Number.isFinite(right[frame]) ? right[frame] : 0;
    const outputLeft = Math.max(
      -MUSIC_MASTER_LIMITER_CEILING,
      Math.min(MUSIC_MASTER_LIMITER_CEILING, inputLeft * gain),
    );
    const outputRight = Math.max(
      -MUSIC_MASTER_LIMITER_CEILING,
      Math.min(MUSIC_MASTER_LIMITER_CEILING, inputRight * gain),
    );

    left[frame] = outputLeft;
    right[frame] = outputRight;
    outputPeak = Math.max(outputPeak, Math.abs(outputLeft), Math.abs(outputRight));
  }

  return {
    inputPeak,
    outputPeak,
    maxGainReductionDb: minimumGain > 0 ? 20 * Math.log10(minimumGain) : Number.NEGATIVE_INFINITY,
    limitedFrames,
  };
}
