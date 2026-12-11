import type { MusicAudioClip } from "./model";

/**
 * Creates a sampled linear gain envelope for a non-destructive audio clip.
 * Overlapping fades use the lower of the fade-in and fade-out curves.
 */
export function createMusicAudioClipGainEnvelope(
  clip: MusicAudioClip,
  sampleCount = 64,
): Float32Array {
  const duration = clip.sourceEndSeconds - clip.sourceStartSeconds;
  if (!Number.isFinite(duration) || duration <= 0) {
    return new Float32Array();
  }

  const count = Math.max(
    2,
    Math.min(256, Number.isFinite(sampleCount) ? Math.floor(sampleCount) : 64),
  );
  const gain = Number.isFinite(clip.gain) ? Math.max(0, clip.gain) : 0;
  const fadeIn = Number.isFinite(clip.fadeInSeconds)
    ? Math.max(0, Math.min(duration, clip.fadeInSeconds))
    : 0;
  const fadeOut = Number.isFinite(clip.fadeOutSeconds)
    ? Math.max(0, Math.min(duration, clip.fadeOutSeconds))
    : 0;

  const curve = new Float32Array(count);
  for (let index = 0; index < count; index += 1) {
    const elapsed = duration * index / (count - 1);
    const fadeInGain = fadeIn > 0
      ? Math.min(1, elapsed / fadeIn)
      : 1;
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
        // Continue clearing the remaining channels if one buffer is unavailable.
      }
    }
  }
}
