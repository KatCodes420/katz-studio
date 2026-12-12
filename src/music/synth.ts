import type { MusicInstrumentSettings, MusicWaveform } from "./model";

export type MusicVoiceOscillator = {
  waveform: MusicWaveform;
  frequencyRatio: number;
  detuneCents: number;
  gain: number;
};

export type MusicVoicePlan = {
  oscillators: MusicVoiceOscillator[];
  fm: { frequencyRatio: number; modulationIndex: number } | null;
  envelope: "adsr" | "pluck";
  pluckDecaySeconds: number;
};

/** Describes the oscillator architecture for each built-in synthesizer voice. */
export function createMusicVoicePlan(
  settings: Pick<
    MusicInstrumentSettings,
    "voice" | "waveform" | "layerWaveform" | "layerMix" | "layerDetune"
  >,
): MusicVoicePlan {
  let oscillators: MusicVoiceOscillator[];
  let fm: MusicVoicePlan["fm"] = null;
  let envelope: MusicVoicePlan["envelope"] = "adsr";
  let pluckDecaySeconds = 0;

  switch (settings.voice) {
    case "fm":
      oscillators = [
        { waveform: "sine", frequencyRatio: 1, detuneCents: 0, gain: 1 },
      ];
      fm = { frequencyRatio: 2, modulationIndex: 1.4 };
      break;

    case "pluck":
      oscillators = [
        { waveform: settings.waveform, frequencyRatio: 1, detuneCents: 0, gain: 0.82 },
        { waveform: "sine", frequencyRatio: 2, detuneCents: 0, gain: 0.18 },
      ];
      envelope = "pluck";
      pluckDecaySeconds = 0.34;
      break;

    case "organ":
      oscillators = [
        { waveform: "sine", frequencyRatio: 1, detuneCents: 0, gain: 0.60 },
        { waveform: "sine", frequencyRatio: 2, detuneCents: 0, gain: 0.24 },
        { waveform: "sine", frequencyRatio: 3, detuneCents: 0, gain: 0.11 },
        { waveform: "sine", frequencyRatio: 4, detuneCents: 0, gain: 0.05 },
      ];
      break;

    case "supersaw":
      oscillators = [-16, -8, 0, 8, 16].map((detuneCents, index) => ({
        waveform: "sawtooth",
        frequencyRatio: 1,
        detuneCents,
        gain: [0.16, 0.21, 0.26, 0.21, 0.16][index],
      }));
      break;

    case "sub":
      oscillators = [
        { waveform: settings.waveform, frequencyRatio: 1, detuneCents: 0, gain: 0.72 },
        { waveform: "sine", frequencyRatio: 0.5, detuneCents: 0, gain: 0.28 },
      ];
      break;

    case "brass":
      oscillators = [
        { waveform: "sawtooth", frequencyRatio: 1, detuneCents: -7, gain: 0.28 },
        { waveform: "sawtooth", frequencyRatio: 1, detuneCents: 0, gain: 0.44 },
        { waveform: "sawtooth", frequencyRatio: 1, detuneCents: 7, gain: 0.28 },
      ];
      break;

    case "reed":
      oscillators = [
        { waveform: "square", frequencyRatio: 1, detuneCents: 0, gain: 0.68 },
        { waveform: "sine", frequencyRatio: 3, detuneCents: 0, gain: 0.22 },
        { waveform: "triangle", frequencyRatio: 5, detuneCents: 0, gain: 0.10 },
      ];
      break;

    case "metallic":
      oscillators = [
        { waveform: "sine", frequencyRatio: 1, detuneCents: 0, gain: 1 },
      ];
      fm = { frequencyRatio: 3.5, modulationIndex: 3.2 };
      envelope = "pluck";
      pluckDecaySeconds = 0.72;
      break;

    case "classic":
    default:
      oscillators = [
        { waveform: settings.waveform, frequencyRatio: 1, detuneCents: 0, gain: 1 },
      ];
      break;
  }

  // Preserve the existing optional oscillator layer for every voice mode.
  if (settings.layerWaveform !== "off" && settings.layerMix > 0) {
    oscillators.push({
      waveform: settings.layerWaveform,
      frequencyRatio: 1,
      detuneCents: settings.layerDetune,
      gain: settings.layerMix,
    });
  }

  return { oscillators, fm, envelope, pluckDecaySeconds };
}
