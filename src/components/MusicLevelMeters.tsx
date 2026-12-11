import { memo, useEffect, useRef, useState } from "react";
import type { MusicMixerTrack } from "../music/model";
import {
  MUSIC_METER_FLOOR_DB,
  SILENT_MUSIC_METER_READING,
  musicMeterDbToPercent,
  startMusicMeterSampling,
  type MusicMeterReading,
  type MusicMeterSampler,
} from "../music/metering";

type Props = {
  channels: Record<MusicMixerTrack, AnalyserNode> | null;
  master: AnalyserNode | null;
  active: boolean;
};

const CHANNELS: { track: MusicMixerTrack; label: string }[] = [
  { track: "kick", label: "KICK" },
  { track: "snare", label: "SNARE" },
  { track: "hat", label: "HI-HAT" },
  { track: "melody", label: "MELODY" },
  { track: "audioClips", label: "AUDIO CLIPS" },
];

function formatDb(db: number): string {
  if (db <= MUSIC_METER_FLOOR_DB) return "−∞";
  return `${db > 0 ? "+" : ""}${db.toFixed(1)}`;
}

const MusicLevelMeter = memo(function MusicLevelMeter({
  label,
  analyser,
  active,
}: {
  label: string;
  analyser: AnalyserNode | null;
  active: boolean;
}) {
  const [reading, setReading] = useState<MusicMeterReading>(
    SILENT_MUSIC_METER_READING,
  );
  const samplerRef = useRef<MusicMeterSampler | null>(null);

  useEffect(() => {
    if (!active || !analyser) return;

    const sampler = startMusicMeterSampling(
      analyser,
      (nextReading) => {
        setReading((current) => {
          const sameLevel =
            Math.round(current.peakDb * 10) === Math.round(nextReading.peakDb * 10) &&
            Math.round(current.rmsDb * 10) === Math.round(nextReading.rmsDb * 10);
          const sameHold = current.peakHoldDb === nextReading.peakHoldDb;

          return sameLevel && sameHold && current.clipped === nextReading.clipped
            ? current
            : nextReading;
        });
      },
      {
        now: () => performance.now(),
        setInterval: (callback, milliseconds) =>
          window.setInterval(callback, milliseconds),
        clearInterval: (handle) => window.clearInterval(handle),
      },
    );

    samplerRef.current = sampler;

    return () => {
      sampler.stop();
      if (samplerRef.current === sampler) samplerRef.current = null;
    };
  }, [active, analyser]);

  const displayReading = active && analyser
    ? reading
    : SILENT_MUSIC_METER_READING;

  const clearClip = () => {
    samplerRef.current?.clearClip();
    setReading((current) => ({ ...current, clipped: false }));
  };

  const levelPercent = musicMeterDbToPercent(displayReading.peakDb);
  const holdPercent = musicMeterDbToPercent(displayReading.peakHoldDb);

  return (
    <div className="music-level-meter">
      <div className="music-level-meter-heading">
        <strong>{label}</strong>
        <span>
          PK {formatDb(displayReading.peakDb)} / RMS {formatDb(displayReading.rmsDb)}
        </span>
      </div>

      <div
        className="music-level-meter-track"
        role="meter"
        aria-label={`${label} peak level`}
        aria-valuemin={-60}
        aria-valuemax={0}
        aria-valuenow={Math.max(-60, Math.min(0, displayReading.peakDb))}
        aria-valuetext={`${formatDb(displayReading.peakDb)} dBFS`}
      >
        <div
          className="music-level-meter-fill"
          style={{ width: `${levelPercent}%` }}
        />
        <span
          className="music-level-meter-hold"
          title="Peak hold"
          style={{ left: `${holdPercent}%` }}
        />
      </div>

      <div className="music-level-meter-footer">
        <span>−60</span>
        <button
          type="button"
          className={`music-level-meter-clip ${displayReading.clipped ? "is-clipping" : ""}`}
          disabled={!displayReading.clipped}
          aria-label={`Clear ${label} clipping indicator`}
          aria-pressed={displayReading.clipped}
          onClick={clearClip}
        >
          CLIP
        </button>
        <span>0 dBFS</span>
      </div>
    </div>
  );
});

export function MusicLevelMeters({ channels, master, active }: Props) {
  return (
    <div className="music-level-monitor" aria-label="Live audio level monitoring">
      <div className="music-level-monitor-heading">
        <strong>LIVE LEVELS</strong>
        <span>PEAK / dBFS</span>
      </div>

      <div className="music-level-meter-grid">
        <MusicLevelMeter label="MASTER" analyser={master} active={active} />
        {CHANNELS.map(({ track, label }) => (
          <MusicLevelMeter
            key={track}
            label={label}
            analyser={channels?.[track] ?? null}
            active={active}
          />
        ))}
      </div>
    </div>
  );
}
