import {
  MUSIC_STEPS,
  clampMusicSwing,
  getMusicStepDuration,
  getMusicStepTime,
  type MusicAudioClip,
} from "./model";
import {
  createMusicAudioClipGainEnvelope,
  getMusicAudioClipTempoRatio,
} from "./audioClipPlayback";

export type MusicAudioClipRenderWindow = {
  /** Start time relative to the exported render. */
  startTime: number;
  /** Offset into the playback buffer (stretched buffer for synced clips). */
  sourceOffset: number;
  /** Duration of the audible part of this clip in the render. */
  durationSeconds: number;
  /** Elapsed output time within the clip at the start of this window. */
  clipElapsedSeconds: number;
};

/** Resolve placement for a full-song or selected-bar render. */
export function getMusicAudioClipRenderWindow(
  clip: MusicAudioClip,
  assetDurationSeconds: number,
  bpm: number,
  swing: number,
  selectedBar?: number,
): MusicAudioClipRenderWindow | null {
  const requestedSourceDuration = clip.sourceEndSeconds - clip.sourceStartSeconds;
  const availableSourceDuration = assetDurationSeconds - clip.sourceStartSeconds;
  const actualSourceDuration = Math.min(requestedSourceDuration, availableSourceDuration);
  const tempoRatio = getMusicAudioClipTempoRatio(clip, bpm);
  const clipDuration = actualSourceDuration * tempoRatio;

  if (
    !Number.isFinite(clipDuration) ||
    clipDuration <= 0.005 ||
    !Number.isFinite(tempoRatio) ||
    tempoRatio <= 0 ||
    !Number.isInteger(clip.startStep) ||
    clip.startStep < 0 ||
    !Number.isFinite(bpm) ||
    bpm <= 0 ||
    !Number.isFinite(swing) ||
    !Number.isFinite(assetDurationSeconds)
  ) return null;

  if (
    selectedBar !== undefined &&
    (!Number.isInteger(selectedBar) || selectedBar < 0)
  ) return null;

  const stepDuration = getMusicStepDuration(bpm);
  const barDuration = MUSIC_STEPS * stepDuration;
  const clipBar = Math.floor(clip.startStep / MUSIC_STEPS);
  const clipStep = clip.startStep % MUSIC_STEPS;
  const clipStartTime =
    clipBar * barDuration + getMusicStepTime(0, clipStep, bpm, swing);
  const clipEndTime = clipStartTime + clipDuration;
  const renderOffset = selectedBar === undefined ? 0 : selectedBar * barDuration;
  const selectionEnd = selectedBar === undefined
    ? Number.POSITIVE_INFINITY
    : renderOffset +
      barDuration +
      stepDuration * clampMusicSwing(swing) / 300;

  if (clipStartTime >= selectionEnd || clipEndTime <= renderOffset) return null;

  const audibleStart = Math.max(clipStartTime, renderOffset);
  const elapsed = audibleStart - clipStartTime;
  const durationSeconds = clipEndTime - audibleStart;
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0.005) return null;

  return {
    startTime: audibleStart - renderOffset,
    sourceOffset: clip.tempoSync
      ? elapsed
      : clip.sourceStartSeconds + elapsed,
    durationSeconds,
    clipElapsedSeconds: elapsed,
  };
}

/** Sample the original fade curve at the audible output-time slice. */
export function createMusicAudioClipRenderEnvelope(
  clip: MusicAudioClip,
  elapsedStartSeconds: number,
  durationSeconds: number,
  sampleCount = 64,
  stretchRatio = 1,
): Float32Array {
  const sourceDuration = clip.sourceEndSeconds - clip.sourceStartSeconds;
  const clipDuration = sourceDuration * stretchRatio;
  if (
    !Number.isFinite(sourceDuration) ||
    sourceDuration <= 0 ||
    !Number.isFinite(stretchRatio) ||
    stretchRatio <= 0 ||
    !Number.isFinite(clipDuration) ||
    !Number.isFinite(elapsedStartSeconds) ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds <= 0
  ) return new Float32Array();

  const count = Math.max(
    2,
    Math.min(256, Number.isFinite(sampleCount) ? Math.floor(sampleCount) : 64),
  );
  const original = createMusicAudioClipGainEnvelope(clip, 256, stretchRatio);
  if (original.length < 2) return new Float32Array();

  const start = Math.max(0, Math.min(1, elapsedStartSeconds / clipDuration));
  const end = Math.max(
    start,
    Math.min(1, (elapsedStartSeconds + durationSeconds) / clipDuration),
  );
  const result = new Float32Array(count);

  for (let index = 0; index < count; index += 1) {
    const progress = start + (end - start) * index / (count - 1);
    const sourceIndex = progress * (original.length - 1);
    const lower = Math.floor(sourceIndex);
    const upper = Math.min(original.length - 1, lower + 1);
    const fraction = sourceIndex - lower;
    result[index] =
      original[lower] * (1 - fraction) + original[upper] * fraction;
  }
  return result;
}
