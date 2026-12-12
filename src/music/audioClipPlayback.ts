import type { MusicAudioClip } from "./model";

export const MIN_MUSIC_AUDIO_CLIP_TEMPO_RATIO = 0.5;
export const MAX_MUSIC_AUDIO_CLIP_TEMPO_RATIO = 2;

/** Output duration divided by source duration. */
export function getMusicAudioClipTempoRatio(
  clip: MusicAudioClip,
  projectBpm: number,
): number {
  if (!clip.tempoSync) return 1;
  if (!Number.isFinite(projectBpm) || projectBpm <= 0) return Number.NaN;

  const sourceBpm = clip.sourceBpm ?? projectBpm;
  if (!Number.isFinite(sourceBpm) || sourceBpm <= 0) return Number.NaN;
  return sourceBpm / projectBpm;
}

export function isMusicAudioClipTempoRatioSupported(ratio: number): boolean {
  return Number.isFinite(ratio) &&
    ratio >= MIN_MUSIC_AUDIO_CLIP_TEMPO_RATIO &&
    ratio <= MAX_MUSIC_AUDIO_CLIP_TEMPO_RATIO;
}

/**
 * Fade lengths are stored in source seconds and scaled to output seconds
 * for tempo-synced clips.
 */
export function createMusicAudioClipGainEnvelope(
  clip: MusicAudioClip,
  sampleCount = 64,
  stretchRatio = 1,
): Float32Array {
  const sourceDuration = clip.sourceEndSeconds - clip.sourceStartSeconds;
  if (
    !Number.isFinite(sourceDuration) ||
    sourceDuration <= 0 ||
    !Number.isFinite(stretchRatio) ||
    stretchRatio <= 0
  ) return new Float32Array();

  const duration = sourceDuration * stretchRatio;
  const count = Math.max(
    2,
    Math.min(256, Number.isFinite(sampleCount) ? Math.floor(sampleCount) : 64),
  );
  const gain = Number.isFinite(clip.gain) ? Math.max(0, clip.gain) : 0;
  const fadeIn = Number.isFinite(clip.fadeInSeconds)
    ? Math.max(0, Math.min(sourceDuration, clip.fadeInSeconds)) * stretchRatio
    : 0;
  const fadeOut = Number.isFinite(clip.fadeOutSeconds)
    ? Math.max(0, Math.min(sourceDuration, clip.fadeOutSeconds)) * stretchRatio
    : 0;

  const curve = new Float32Array(count);
  for (let index = 0; index < count; index += 1) {
    const elapsed = duration * index / (count - 1);
    const fadeInGain = fadeIn > 0 ? Math.min(1, elapsed / fadeIn) : 1;
    const remaining = duration - elapsed;
    const fadeOutGain = fadeOut > 0
      ? Math.min(1, Math.max(0, remaining / fadeOut))
      : 1;
    curve[index] = gain * Math.min(fadeInGain, fadeOutGain);
  }
  return curve;
}

/** Zero decoded PCM samples before releasing cached audio buffers. */
export function clearMusicAudioClipBuffers(
  buffers: Map<string, AudioBuffer>,
): void {
  const cachedBuffers = [...buffers.values()];
  buffers.clear();

  for (const buffer of cachedBuffers) {
    for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
      try {
        buffer.getChannelData(channel).fill(0);
      } catch {
        // Continue clearing other channels if one buffer is unavailable.
      }
    }
  }
}
