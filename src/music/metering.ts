export const MUSIC_METER_FLOOR_DB = -60;
export const MUSIC_METER_CLIP_THRESHOLD = 0.999;
export const MUSIC_METER_INTERVAL_MS = 50;
export const MUSIC_METER_HOLD_MS = 1000;

export type MusicAudioLevel = {
  peak: number;
  rms: number;
  peakDb: number;
  rmsDb: number;
  clipped: boolean;
};

export type MusicMeterReading = {
  peakDb: number;
  rmsDb: number;
  peakHoldDb: number;
  clipped: boolean;
};

export const SILENT_MUSIC_METER_READING: MusicMeterReading = {
  peakDb: MUSIC_METER_FLOOR_DB,
  rmsDb: MUSIC_METER_FLOOR_DB,
  peakHoldDb: MUSIC_METER_FLOOR_DB,
  clipped: false,
};

export function linearAmplitudeToDb(amplitude: number): number {
  if (!Number.isFinite(amplitude) || amplitude <= 0) {
    return MUSIC_METER_FLOOR_DB;
  }

  return Math.max(MUSIC_METER_FLOOR_DB, 20 * Math.log10(amplitude));
}

export function musicMeterDbToPercent(db: number): number {
  if (!Number.isFinite(db)) return 0;

  return Math.max(
    0,
    Math.min(100, ((db - MUSIC_METER_FLOOR_DB) / 60) * 100),
  );
}

export function measureMusicAudioLevel(
  samples: ArrayLike<number>,
): MusicAudioLevel {
  let peak = 0;
  let sumSquares = 0;

  for (let index = 0; index < samples.length; index += 1) {
    const raw = samples[index];
    const sample = Number.isFinite(raw) ? raw : 0;
    const absolute = Math.abs(sample);

    peak = Math.max(peak, absolute);
    sumSquares += sample * sample;
  }

  const rms = samples.length > 0
    ? Math.sqrt(sumSquares / samples.length)
    : 0;

  return {
    peak,
    rms,
    peakDb: linearAmplitudeToDb(peak),
    rmsDb: linearAmplitudeToDb(rms),
    clipped: peak >= MUSIC_METER_CLIP_THRESHOLD,
  };
}

export type MusicMeterAnalyser = Pick<
  AnalyserNode,
  "fftSize" | "context" | "getFloatTimeDomainData"
>;

export type MusicMeterScheduler = {
  now(): number;
  setInterval(callback: () => void, milliseconds: number): number;
  clearInterval(handle: number): void;
};

export type MusicMeterSampler = {
  stop(): void;
  clearClip(): void;
};

export function startMusicMeterSampling(
  analyser: MusicMeterAnalyser,
  onReading: (reading: MusicMeterReading) => void,
  scheduler: MusicMeterScheduler,
): MusicMeterSampler {
  const samples = new Float32Array(analyser.fftSize);
  let peakHoldDb = MUSIC_METER_FLOOR_DB;
  let peakHoldUntil = 0;
  let clipped = false;
  let stopped = false;

  const sample = () => {
    if (stopped) return;

    if (analyser.context.state !== "running") {
      onReading(SILENT_MUSIC_METER_READING);
      return;
    }

    try {
      analyser.getFloatTimeDomainData(samples);

      const measured = measureMusicAudioLevel(samples);
      const timestamp = scheduler.now();

      if (measured.peakDb >= peakHoldDb || timestamp >= peakHoldUntil) {
        peakHoldDb = measured.peakDb;
        peakHoldUntil = timestamp + MUSIC_METER_HOLD_MS;
      }

      if (measured.clipped) clipped = true;

      onReading({
        peakDb: measured.peakDb,
        rmsDb: measured.rmsDb,
        peakHoldDb,
        clipped,
      });
    } catch {
      onReading(SILENT_MUSIC_METER_READING);
    }
  };

  const timer = scheduler.setInterval(sample, MUSIC_METER_INTERVAL_MS);

  return {
    stop() {
      if (stopped) return;
      stopped = true;
      scheduler.clearInterval(timer);
    },
    clearClip() {
      clipped = false;
    },
  };
}
