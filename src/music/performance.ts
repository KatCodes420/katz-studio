export const MUSIC_SCHEDULER_INTERVAL_MS = 25;
export const MUSIC_SCHEDULER_LOOKAHEAD_SECONDS = 0.12;
export const MUSIC_PERFORMANCE_REPORT_INTERVAL_MS = 500;

export type MusicSchedulerMetrics = {
  averagePassMs: number;
  maxPassMs: number;
  loadPercent: number;
  overrunCount: number;
  passCount: number;
};

export type MusicAudioLatencyMetrics = {
  sampleRateHz: number | null;
  baseLatencyMs: number | null;
  outputLatencyMs: number | null;
};

export type MusicAudioPerformanceSnapshot = MusicAudioLatencyMetrics & {
  contextState: string;
  scheduler: MusicSchedulerMetrics | null;
};

export type MusicAudioContextMetricsSource = {
  sampleRate: number;
  baseLatency?: number;
  outputLatency?: number;
};

/** Summarizes one diagnostics window of scheduler callback durations. */
export function summarizeMusicSchedulerSamples(
  samples: readonly number[],
  intervalMs = MUSIC_SCHEDULER_INTERVAL_MS,
): MusicSchedulerMetrics {
  const safeIntervalMs = Number.isFinite(intervalMs) && intervalMs > 0
    ? intervalMs
    : MUSIC_SCHEDULER_INTERVAL_MS;

  let totalMs = 0;
  let maxPassMs = 0;
  let overrunCount = 0;
  let passCount = 0;

  for (const sample of samples) {
    if (!Number.isFinite(sample) || sample < 0) continue;

    passCount += 1;
    totalMs += sample;
    maxPassMs = Math.max(maxPassMs, sample);
    if (sample > safeIntervalMs) overrunCount += 1;
  }

  const averagePassMs = passCount > 0 ? totalMs / passCount : 0;

  return {
    averagePassMs,
    maxPassMs,
    loadPercent: (averagePassMs / safeIntervalMs) * 100,
    overrunCount,
    passCount,
  };
}

/** Converts browser AudioContext latency estimates from seconds to milliseconds. */
export function getMusicAudioLatencyMetrics(
  context: MusicAudioContextMetricsSource,
): MusicAudioLatencyMetrics {
  const sampleRateHz = Number.isFinite(context.sampleRate) && context.sampleRate > 0
    ? context.sampleRate
    : null;

  const toMilliseconds = (seconds: number | undefined): number | null =>
    typeof seconds === "number" && Number.isFinite(seconds) && seconds >= 0
      ? seconds * 1000
      : null;

  return {
    sampleRateHz,
    baseLatencyMs: toMilliseconds(context.baseLatency),
    outputLatencyMs: toMilliseconds(context.outputLatency),
  };
}
