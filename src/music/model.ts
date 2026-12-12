export const MUSIC_STEPS = 16;
export const MUSIC_BARS = 8;
export const MAX_MUSIC_BARS = 128;
export const MUSIC_TRACKS = [
  { id: "kick", name: "Kick", hint: "Low-end punch" },
  { id: "snare", name: "Snare", hint: "Backbeat" },
  { id: "hat", name: "Closed Hat", hint: "High percussion" },
] as const;

export type MusicTrack = (typeof MUSIC_TRACKS)[number]["id"];
export type MusicPattern = Record<MusicTrack, boolean[]>;
export type MusicDrumSamples = Record<MusicTrack, string | null>;
export type MusicDrumSampleSettings = {
  start: number;
  end: number;
  volume: number;
  slices: number;
};
export type MusicDrumSampleSettingsMap =
  Record<MusicTrack, MusicDrumSampleSettings>;
export const MUSIC_PITCH_MIN = 60; // MIDI C4
export const MUSIC_PITCH_MAX = 83; // MIDI B5
export type MusicNote = {
  pitch: number;
  start: number;
  length: number;
  velocity: number;
};
export type MusicBar = { pattern: MusicPattern; notes: MusicNote[]; startStep: number; endStep: number };
export type MusicMixerTrack = "kick" | "snare" | "hat" | "melody" | "audioClips";
export type MusicMixerChannel = {
  volume: number;
  pan: number;
  muted: boolean;
  solo: boolean;
  delaySend: number;
  reverbSend: number;
};
export type MusicMixer = Record<MusicMixerTrack, MusicMixerChannel>;

export type MusicBuiltInAutomationTarget =
  | "masterVolume"
  | "kickVolume" | "snareVolume" | "hatVolume" | "melodyVolume" | "audioClipsVolume"
  | "kickPan" | "snarePan" | "hatPan" | "melodyPan" | "audioClipsPan"
  | "filterCutoff";

export type Vst3AutomationTarget = `vst3:${string}:${number}`;
export type MusicAutomationTarget =
  | MusicBuiltInAutomationTarget
  | Vst3AutomationTarget;

export type MusicAutomationPoint = { step: number; value: number };
export type MusicAutomationLane = {
  target: MusicAutomationTarget;
  points: MusicAutomationPoint[];
  pluginClassId?: string;
  pluginParameterId?: number;
  pluginParameterName?: string;
};

export function createVst3AutomationTarget(
  classId: string,
  parameterId: number,
): Vst3AutomationTarget | null {
  if (
    !/^[0-9a-f]{32}$/i.test(classId) ||
    !Number.isInteger(parameterId) ||
    parameterId < 0 ||
    parameterId > 0xffffffff
  ) return null;

  return `vst3:${classId.toLowerCase()}:${parameterId}`;
}

export function parseVst3AutomationTarget(value: unknown): {
  target: Vst3AutomationTarget;
  pluginClassId: string;
  pluginParameterId: number;
} | null {
  if (typeof value !== "string") return null;

  const match = /^vst3:([0-9a-f]{32}):([0-9]{1,10})$/i.exec(value);
  if (!match) return null;

  const pluginClassId = match[1].toLowerCase();
  const pluginParameterId = Number(match[2]);
  const target = createVst3AutomationTarget(pluginClassId, pluginParameterId);

  return target ? { target, pluginClassId, pluginParameterId } : null;
}

export const MAX_MUSIC_AUDIO_ASSETS = 512;
export const MAX_MUSIC_AUDIO_CLIPS = 2048;
export const MAX_MUSIC_AUDIO_ASSET_BYTES = 512 * 1024 * 1024;
export const MAX_MUSIC_AUDIO_DURATION_SECONDS = 24 * 60 * 60;
export const MAX_MUSIC_AUDIO_GAIN = 4;

/** Metadata for audio stored separately from the project JSON. */
export type MusicAudioAsset = {
  id: string;
  name: string;
  mimeType: string;
  byteLength: number;
  durationSeconds: number;
  sha256: string;
  encrypted: boolean;
  createdAt: number;
};

/** A non-destructive reference to a region of an audio asset. */
export type MusicAudioClip = {
  id: string;
  assetId: string;
  startStep: number;
  sourceStartSeconds: number;
  sourceEndSeconds: number;
  gain: number;
  fadeInSeconds: number;
  fadeOutSeconds: number;
  /** Original BPM of this audio region; omitted by legacy projects. */
  sourceBpm?: number;
  /** Stretch the clip to the current project BPM without changing pitch. */
  tempoSync?: boolean;
};

export type MusicProject = {
  bpm: number;
  swing: number;
  metronome: boolean;
  masterVolume: number;
  drumSamples: MusicDrumSamples;
  drumSampleSettings: MusicDrumSampleSettingsMap;
  pattern: MusicPattern;
  notes: MusicNote[];
  arrangement: boolean[];
  bars: MusicBar[];
  mixer: MusicMixer;
  instrument: MusicInstrument;
  effects: MusicEffects;
  automation: MusicAutomationLane[];
  audioAssets: MusicAudioAsset[];
  audioClips: MusicAudioClip[];
  vst3Sidechains: Record<string, Record<string, MusicMixerTrack>>;
};

export function createDefaultMusicMixer(): MusicMixer {
  const channel = (): MusicMixerChannel => ({
    volume: 0.8,
    pan: 0,
    muted: false,
    solo: false,
    delaySend: 1,
    reverbSend: 1,
  });
  return {
    kick: channel(), snare: channel(), hat: channel(), melody: channel(),
    audioClips: channel(),
  };
}

/** Creates a clean single-channel mixer for rendering an individual stem. */
export function createMusicStemMixer(
  mixer: MusicMixer,
  stemTrack: MusicMixerTrack,
): MusicMixer {
  return {
    kick: { ...mixer.kick, muted: stemTrack !== "kick", solo: false },
    snare: { ...mixer.snare, muted: stemTrack !== "snare", solo: false },
    hat: { ...mixer.hat, muted: stemTrack !== "hat", solo: false },
    melody: { ...mixer.melody, muted: stemTrack !== "melody", solo: false },
    audioClips: {
      ...mixer.audioClips,
      muted: stemTrack !== "audioClips",
      solo: false,
    },
  };
}

function parseMixerChannel(value: unknown): MusicMixerChannel {
  const fallback = {
    volume: 0.8, pan: 0, muted: false, solo: false,
    delaySend: 1, reverbSend: 1,
  };
  if (!isRecord(value)) return fallback;
  return {
    volume: typeof value.volume === "number" && Number.isFinite(value.volume)
      ? Math.min(1, Math.max(0, value.volume)) : fallback.volume,
    pan: typeof value.pan === "number" && Number.isFinite(value.pan)
      ? Math.min(1, Math.max(-1, value.pan)) : fallback.pan,
    muted: typeof value.muted === "boolean" ? value.muted : false,
    solo: typeof value.solo === "boolean" ? value.solo : false,
    delaySend: typeof value.delaySend === "number" && Number.isFinite(value.delaySend)
      ? Math.min(1, Math.max(0, value.delaySend)) : fallback.delaySend,
    reverbSend: typeof value.reverbSend === "number" && Number.isFinite(value.reverbSend)
      ? Math.min(1, Math.max(0, value.reverbSend)) : fallback.reverbSend,
  };
}

export function parseMusicMixer(value: unknown): MusicMixer {
  const raw = isRecord(value) ? value : {};
  return {
    kick: parseMixerChannel(raw.kick),
    snare: parseMixerChannel(raw.snare),
    hat: parseMixerChannel(raw.hat),
    melody: parseMixerChannel(raw.melody),
    audioClips: parseMixerChannel(raw.audioClips),
  };
}

const MUSIC_MIXER_TRACK_IDS = new Set<MusicMixerTrack>([
  "kick", "snare", "hat", "melody", "audioClips",
]);

function parseMusicVst3Sidechains(
  value: unknown,
): Record<string, Record<string, MusicMixerTrack>> {
  if (!isRecord(value)) return {};

  const parsed: Record<string, Record<string, MusicMixerTrack>> = {};
  for (const [rawClassId, rawBuses] of Object.entries(value).slice(0, 16)) {
    if (!/^[0-9a-f]{32}$/i.test(rawClassId) || !isRecord(rawBuses)) {
      continue;
    }

    const buses: Record<string, MusicMixerTrack> = {};
    for (const [rawBusIndex, rawTrack] of Object.entries(rawBuses)) {
      if (
        !/^(0|[1-9][0-9]?)$/.test(rawBusIndex) ||
        Number(rawBusIndex) > 15 ||
        typeof rawTrack !== "string" ||
        !MUSIC_MIXER_TRACK_IDS.has(rawTrack as MusicMixerTrack)
      ) continue;

      buses[rawBusIndex] = rawTrack as MusicMixerTrack;
    }

    if (Object.keys(buses).length > 0) {
      parsed[rawClassId.toLowerCase()] = buses;
    }
  }

  return parsed;
}

export function createDefaultMusicDrumSamples(): MusicDrumSamples {
  return { kick: null, snare: null, hat: null };
}

export function parseMusicDrumSamples(value: unknown): MusicDrumSamples {
  const raw = isRecord(value) ? value : {};
  const valid = (sample: unknown): sample is string =>
    typeof sample === "string" &&
    sample.length <= 720 * 1024 &&
    /^data:audio\/(?:wav|x-wav);base64,[A-Za-z0-9+/]+={0,2}$/.test(sample);

  const samples: MusicDrumSamples = {
    kick: valid(raw.kick) ? raw.kick : null,
    snare: valid(raw.snare) ? raw.snare : null,
    hat: valid(raw.hat) ? raw.hat : null,
  };

  const totalSize = Object.values(samples).reduce(
    (total, sample) => total + (sample?.length ?? 0), 0
  );
  return totalSize <= 2_200_000 ? samples : createDefaultMusicDrumSamples();
}

export function createDefaultMusicDrumSampleSettings(): MusicDrumSampleSettingsMap {
  const settings = (): MusicDrumSampleSettings => ({ start: 0, end: 1, volume: 1, slices: 1 });
  return { kick: settings(), snare: settings(), hat: settings() };
}

export function parseMusicDrumSampleSettings(
  value: unknown,
): MusicDrumSampleSettingsMap {
  const raw = isRecord(value) ? value : {};
  const parse = (item: unknown): MusicDrumSampleSettings => {
    const fallback = { start: 0, end: 1, volume: 1, slices: 1 };
    if (!isRecord(item)) return fallback;
    const clamp = (v: unknown, min: number, max: number, defaultValue: number) =>
      typeof v === "number" && Number.isFinite(v)
        ? Math.min(max, Math.max(min, v)) : defaultValue;
    const start = clamp(item.start, 0, 0.99, 0);
    const requestedEnd = clamp(item.end, 0, 1, 1);
    const requestedSlices = clamp(item.slices, 1, 16, 1);
    const sliceChoices = [1, 2, 4, 8, 16];
    const slices = sliceChoices.reduce((best, candidate) =>
      Math.abs(candidate - requestedSlices) < Math.abs(best - requestedSlices)
        ? candidate : best, 1);
    return {
      start,
      end: Math.min(1, Math.max(start + 0.01, requestedEnd)),
      volume: clamp(item.volume, 0, 1, 1),
      slices,
    };
  };
  return {
    kick: parse(raw.kick),
    snare: parse(raw.snare),
    hat: parse(raw.hat),
  };
}

export type MusicWaveform = "sine" | "triangle" | "square" | "sawtooth";
export type MusicVoiceMode = "classic" | "fm" | "pluck" | "organ" | "supersaw" | "sub" | "brass" | "reed" | "metallic";

export type MusicInstrumentSettings = {
  voice: MusicVoiceMode;
  waveform: MusicWaveform;
  filterCutoff: number;
  resonance: number;
  attack: number;
  decay: number;
  sustain: number;
  release: number;
  layerWaveform: MusicWaveform | "off";
  layerMix: number;
  layerDetune: number;
};

export type MusicInstrumentPreset = {
  name: string;
  settings: MusicInstrumentSettings;
};

export type MusicInstrument = MusicInstrumentSettings & {
  presets: MusicInstrumentPreset[];
};
export type MusicEffects = {
  delayMix: number;
  delayTime: number;
  delayFeedback: number;
  reverbMix: number;
  eqLow: number;
  eqMid: number;
  eqHigh: number;
  compressorEnabled: boolean;
  compressorThreshold: number;
  compressorRatio: number;
  compressorAttack: number;
  compressorRelease: number;
};

function createDefaultInstrumentSettings(): MusicInstrumentSettings {
  return {
    voice: "classic",
    waveform: "triangle",
    filterCutoff: 5200,
    resonance: 0.8,
    attack: 0.01,
    decay: 0.22,
    sustain: 0.68,
    release: 0.3,
    layerWaveform: "off",
    layerMix: 0.25,
    layerDetune: 0,
  };
}

export function createDefaultMusicInstrument(): MusicInstrument {
  return { ...createDefaultInstrumentSettings(), presets: [] };
}

export function createDefaultMusicEffects(): MusicEffects {
  return {
    delayMix: 0,
    delayTime: 0.28,
    delayFeedback: 0.3,
    reverbMix: 0,
    eqLow: 0,
    eqMid: 0,
    eqHigh: 0,
    compressorEnabled: false,
    compressorThreshold: -18,
    compressorRatio: 4,
    compressorAttack: 0.003,
    compressorRelease: 0.25,
  };
}

function parseInstrumentSettings(value: unknown): MusicInstrumentSettings {
  const fallback = createDefaultInstrumentSettings();
  const raw = isRecord(value) ? value : {};
  const waveforms: MusicWaveform[] = ["sine", "triangle", "square", "sawtooth"];
  const voices: MusicVoiceMode[] = ["classic", "fm", "pluck", "organ", "supersaw", "sub", "brass", "reed", "metallic"];
  const number = (key: string, min: number, max: number, defaultValue: number) => {
    const candidate = raw[key];
    return typeof candidate === "number" && Number.isFinite(candidate)
      ? Math.min(max, Math.max(min, candidate)) : defaultValue;
  };

  return {
    voice: voices.includes(raw.voice as MusicVoiceMode)
      ? raw.voice as MusicVoiceMode : fallback.voice,
    waveform: waveforms.includes(raw.waveform as MusicWaveform)
      ? raw.waveform as MusicWaveform : fallback.waveform,
    filterCutoff: number("filterCutoff", 100, 12000, fallback.filterCutoff),
    resonance: number("resonance", 0.1, 12, fallback.resonance),
    attack: number("attack", 0.001, 3, fallback.attack),
    decay: number("decay", 0.001, 3, fallback.decay),
    sustain: number("sustain", 0, 1, fallback.sustain),
    release: number("release", 0.005, 5, fallback.release),
    layerWaveform: raw.layerWaveform === "off" ||
      waveforms.includes(raw.layerWaveform as MusicWaveform)
      ? raw.layerWaveform as MusicWaveform | "off" : fallback.layerWaveform,
    layerMix: number("layerMix", 0, 1, fallback.layerMix),
    layerDetune: number("layerDetune", -100, 100, fallback.layerDetune),
  };
}

function parseInstrumentPresets(value: unknown): MusicInstrumentPreset[] {
  if (!Array.isArray(value)) return [];

  const presets: MusicInstrumentPreset[] = [];
  const names = new Set<string>();

  for (const item of value.slice(0, 32)) {
    if (!isRecord(item) || typeof item.name !== "string") continue;

    const name = item.name.trim().slice(0, 32);
    const key = name.toLowerCase();
    if (!name || names.has(key)) continue;

    names.add(key);
    presets.push({ name, settings: parseInstrumentSettings(item.settings) });
  }

  return presets;
}

export function parseMusicInstrument(value: unknown): MusicInstrument {
  if (!isRecord(value)) return createDefaultMusicInstrument();

  return {
    ...parseInstrumentSettings(value),
    presets: parseInstrumentPresets(value.presets),
  };
}

export const MUSIC_BUILT_IN_PRESETS: MusicInstrumentPreset[] = [
  {
    name: "Clean Keys",
    settings: {
      ...createDefaultInstrumentSettings(),
      waveform: "sine",
      filterCutoff: 7400,
      attack: 0.008,
      decay: 0.22,
      sustain: 0.34,
      release: 0.28,
      layerWaveform: "triangle",
      layerMix: 0.16,
    },
  },
  {
    name: "Glass Pluck",
    settings: {
      ...createDefaultInstrumentSettings(),
      waveform: "triangle",
      filterCutoff: 10000,
      resonance: 1.2,
      attack: 0.002,
      decay: 0.32,
      sustain: 0.08,
      release: 0.22,
      layerWaveform: "sine",
      layerMix: 0.38,
      layerDetune: 7,
    },
  },
  {
    name: "Warm Pad",
    settings: {
      ...createDefaultInstrumentSettings(),
      waveform: "sawtooth",
      filterCutoff: 3400,
      resonance: 1,
      attack: 0.42,
      decay: 0.7,
      sustain: 0.72,
      release: 1.2,
      layerWaveform: "triangle",
      layerMix: 0.34,
      layerDetune: -7,
    },
  },
  {
    name: "Mono Bass",
    settings: {
      ...createDefaultInstrumentSettings(),
      waveform: "square",
      filterCutoff: 900,
      resonance: 1.5,
      attack: 0.004,
      decay: 0.14,
      sustain: 0.8,
      release: 0.12,
      layerWaveform: "sine",
      layerMix: 0.18,
    },
  },
  {
    name: "FM Bell",
    settings: {
      ...createDefaultInstrumentSettings(),
      voice: "fm",
      waveform: "sine",
      filterCutoff: 11000,
      attack: 0.002,
      decay: 0.7,
      sustain: 0.025,
      release: 0.8,
      layerWaveform: "off",
    },
  },
  {
    name: "Mallet Pluck",
    settings: {
      ...createDefaultInstrumentSettings(),
      voice: "pluck",
      waveform: "triangle",
      filterCutoff: 7600,
      attack: 0.001,
      decay: 0.18,
      sustain: 0.04,
      release: 0.18,
      layerWaveform: "sine",
      layerMix: 0.12,
    },
  },
  {
    name: "Drawbar Organ",
    settings: {
      ...createDefaultInstrumentSettings(),
      voice: "organ",
      waveform: "sine",
      filterCutoff: 10000,
      attack: 0.008,
      decay: 0.08,
      sustain: 0.94,
      release: 0.08,
      layerWaveform: "off",
    },
  },
  {
    name: "Supersaw Lead",
    settings: {
      ...createDefaultInstrumentSettings(),
      voice: "supersaw",
      waveform: "sawtooth",
      filterCutoff: 6200,
      resonance: 0.7,
      attack: 0.015,
      decay: 0.2,
      sustain: 0.78,
      release: 0.25,
      layerWaveform: "off",
    },
  },

  {
    name: "Deep Sub",
    settings: {
      ...createDefaultInstrumentSettings(),
      voice: "sub",
      waveform: "square",
      filterCutoff: 850,
      resonance: 1.1,
      attack: 0.003,
      decay: 0.16,
      sustain: 0.82,
      release: 0.14,
      layerWaveform: "off",
    },
  },
  {
    name: "Analog Brass",
    settings: {
      ...createDefaultInstrumentSettings(),
      voice: "brass",
      waveform: "sawtooth",
      filterCutoff: 4400,
      resonance: 1.3,
      attack: 0.025,
      decay: 0.28,
      sustain: 0.78,
      release: 0.22,
      layerWaveform: "triangle",
      layerMix: 0.12,
      layerDetune: 4,
    },
  },
  {
    name: "Reed Organ",
    settings: {
      ...createDefaultInstrumentSettings(),
      voice: "reed",
      waveform: "square",
      filterCutoff: 3400,
      resonance: 1.8,
      attack: 0.01,
      decay: 0.16,
      sustain: 0.86,
      release: 0.16,
      layerWaveform: "sine",
      layerMix: 0.08,
    },
  },
  {
    name: "Metallic Chime",
    settings: {
      ...createDefaultInstrumentSettings(),
      voice: "metallic",
      waveform: "sine",
      filterCutoff: 11500,
      resonance: 0.6,
      attack: 0.001,
      decay: 0.9,
      sustain: 0.01,
      release: 1.2,
      layerWaveform: "off",
    },
  },
  {
    name: "Acid Bass",
    settings: {
      ...createDefaultInstrumentSettings(),
      voice: "classic",
      waveform: "sawtooth",
      filterCutoff: 1450,
      resonance: 6,
      attack: 0.003,
      decay: 0.2,
      sustain: 0.22,
      release: 0.12,
      layerWaveform: "square",
      layerMix: 0.18,
      layerDetune: 5,
    },
  },
  {
    name: "Soft Flute",
    settings: {
      ...createDefaultInstrumentSettings(),
      voice: "classic",
      waveform: "sine",
      filterCutoff: 8200,
      resonance: 0.5,
      attack: 0.055,
      decay: 0.2,
      sustain: 0.75,
      release: 0.26,
      layerWaveform: "off",
    },
  },
];

export function parseMusicEffects(value: unknown): MusicEffects {
  const fallback = createDefaultMusicEffects();
  if (!isRecord(value)) return fallback;
  const clamp = (v: unknown, min: number, max: number, defaultValue: number) =>
    typeof v === "number" && Number.isFinite(v)
      ? Math.min(max, Math.max(min, v)) : defaultValue;
  return {
    delayMix: clamp(value.delayMix, 0, 1, fallback.delayMix),
    delayTime: clamp(value.delayTime, 0.05, 1, fallback.delayTime),
    delayFeedback: clamp(value.delayFeedback, 0, 0.85, fallback.delayFeedback),
    reverbMix: clamp(value.reverbMix, 0, 1, fallback.reverbMix),
    eqLow: clamp(value.eqLow, -18, 18, fallback.eqLow),
    eqMid: clamp(value.eqMid, -18, 18, fallback.eqMid),
    eqHigh: clamp(value.eqHigh, -18, 18, fallback.eqHigh),
    compressorEnabled: typeof value.compressorEnabled === "boolean"
      ? value.compressorEnabled : fallback.compressorEnabled,
    compressorThreshold: clamp(value.compressorThreshold, -60, 0, fallback.compressorThreshold),
    compressorRatio: clamp(value.compressorRatio, 1, 20, fallback.compressorRatio),
    compressorAttack: clamp(value.compressorAttack, 0.001, 0.2, fallback.compressorAttack),
    compressorRelease: clamp(value.compressorRelease, 0.01, 1, fallback.compressorRelease),
  };
}

const AUTOMATION_RANGES: Record<
  MusicBuiltInAutomationTarget,
  { min: number; max: number }
> = {
  masterVolume: { min: 0, max: 1 },
  kickVolume: { min: 0, max: 1 },
  snareVolume: { min: 0, max: 1 },
  hatVolume: { min: 0, max: 1 },
  melodyVolume: { min: 0, max: 1 },
  audioClipsVolume: { min: 0, max: 1 },
  kickPan: { min: -1, max: 1 },
  snarePan: { min: -1, max: 1 },
  hatPan: { min: -1, max: 1 },
  melodyPan: { min: -1, max: 1 },
  audioClipsPan: { min: -1, max: 1 },
  filterCutoff: { min: 100, max: 12000 },
};

const MAX_MUSIC_AUTOMATION_LANES = 256;

export function parseMusicAutomation(
  value: unknown,
  barCount = MUSIC_BARS,
): MusicAutomationLane[] {
  const maxSteps = MUSIC_STEPS * Math.min(
    MAX_MUSIC_BARS,
    Math.max(1, Math.trunc(barCount) || MUSIC_BARS),
  );
  if (!Array.isArray(value)) return [];

  const result: MusicAutomationLane[] = [];
  const seen = new Set<MusicAutomationTarget>();

  for (const item of value.slice(0, MAX_MUSIC_AUTOMATION_LANES)) {
    if (!isRecord(item) || !Array.isArray(item.points)) continue;

    let target: MusicAutomationTarget;
    let range: { min: number; max: number };
    let pluginMetadata: Pick<
      MusicAutomationLane,
      "pluginClassId" | "pluginParameterId" | "pluginParameterName"
    > = {};

    if (
      typeof item.target === "string" &&
      Object.prototype.hasOwnProperty.call(AUTOMATION_RANGES, item.target)
    ) {
      target = item.target as MusicBuiltInAutomationTarget;
      range = AUTOMATION_RANGES[target];
    } else {
      const parsed = parseVst3AutomationTarget(item.target);
      if (!parsed) continue;

      if (
        item.pluginClassId !== undefined &&
        (typeof item.pluginClassId !== "string" ||
          item.pluginClassId.toLowerCase() !== parsed.pluginClassId)
      ) continue;

      if (
        item.pluginParameterId !== undefined &&
        item.pluginParameterId !== parsed.pluginParameterId
      ) continue;

      if (
        item.pluginParameterName !== undefined &&
        (typeof item.pluginParameterName !== "string" ||
          item.pluginParameterName.length > 128)
      ) continue;

      target = parsed.target;
      range = { min: 0, max: 1 };
      pluginMetadata = {
        pluginClassId: parsed.pluginClassId,
        pluginParameterId: parsed.pluginParameterId,
        ...(typeof item.pluginParameterName === "string" &&
            item.pluginParameterName.trim()
          ? { pluginParameterName: item.pluginParameterName.trim() }
          : {}),
      };
    }

    if (seen.has(target)) continue;
    seen.add(target);

    const byStep = new Map<number, number>();
    for (const point of item.points.slice(0, maxSteps)) {
      if (!isRecord(point) ||
        typeof point.step !== "number" || !Number.isInteger(point.step) ||
        point.step < 0 || point.step >= maxSteps ||
        typeof point.value !== "number" || !Number.isFinite(point.value)) continue;

      byStep.set(point.step, Math.min(range.max, Math.max(range.min, point.value)));
    }

    const points = [...byStep.entries()]
      .map(([step, pointValue]) => ({ step, value: pointValue }))
      .sort((a, b) => a.step - b.step);

    if (points.length) result.push({ target, points, ...pluginMetadata });
  }
  return result;
}

export function getMusicAutomationValue(
  lanes: MusicAutomationLane[],
  target: MusicAutomationTarget,
  step: number,
  fallback: number,
): number {
  const points = lanes.find((lane) => lane.target === target)?.points;
  if (!points?.length || step < points[0].step) return fallback;

  for (let i = 0; i < points.length - 1; i += 1) {
    const left = points[i];
    const right = points[i + 1];
    if (step <= right.step) {
      const progress = (step - left.step) / (right.step - left.step);
      return left.value + (right.value - left.value) * progress;
    }
  }
  return points[points.length - 1].value;
}

export function createDefaultMusicArrangement(
  barCount = MUSIC_BARS,
): boolean[] {
  const count = Number.isInteger(barCount)
    ? Math.min(MAX_MUSIC_BARS, Math.max(1, barCount))
    : MUSIC_BARS;
  return Array(count).fill(true);
}

export function isMusicArrangement(
  value: unknown,
  barCount?: number,
): value is boolean[] {
  return Array.isArray(value) &&
    value.length >= 1 &&
    value.length <= MAX_MUSIC_BARS &&
    (barCount === undefined || value.length === barCount) &&
    value.every((bar) => typeof bar === "boolean");
}

export function toggleMusicBar(arrangement: boolean[], index: number): boolean[] {
  if (!isMusicArrangement(arrangement) || !Number.isInteger(index) || index < 0 || index >= arrangement.length) return arrangement;
  return arrangement.map((active, bar) => bar === index ? !active : active);
}

export function createDefaultMusicPattern(): MusicPattern {
  return {
    kick:  [true, false, false, false, false, false, false, false, true, false, false, false, false, false, false, false],
    snare: [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false],
    hat:   [true, false, true, false, true, false, true, false, true, false, true, false, true, false, true, false],
  };
}

export function createEmptyMusicPattern(): MusicPattern {
  return {
    kick: Array(MUSIC_STEPS).fill(false),
    snare: Array(MUSIC_STEPS).fill(false),
    hat: Array(MUSIC_STEPS).fill(false),
  };
}

export type MusicBarClipboardItem = {
  offset: number;
  clip: MusicBar;
  active: boolean;
};

export type MusicBarGroupEdit = {
  bars: MusicBar[];
  arrangement: boolean[];
  targetIndices: number[];
};

export function copyMusicBarGroup(
  bars: MusicBar[],
  arrangement: boolean[],
  indices: number[],
): MusicBarClipboardItem[] {
  const selected = [...new Set(indices)]
    .filter((index) =>
      Number.isInteger(index) && index >= 0 &&
      index < bars.length && Boolean(bars[index])
    )
    .sort((a, b) => a - b);

  if (!selected.length) return [];

  const first = selected[0];
  return selected.map((index) => ({
    offset: index - first,
    clip: cloneMusicBar(bars[index]),
    active: arrangement[index] ?? true,
  }));
}

export function pasteMusicBarGroup(
  bars: MusicBar[],
  arrangement: boolean[],
  clipboard: MusicBarClipboardItem[],
  targetStart: number,
): MusicBarGroupEdit | null {
  if (
    !clipboard.length ||
    !Number.isInteger(targetStart) ||
    targetStart < 0 ||
    targetStart >= bars.length ||
    !isMusicArrangement(arrangement, bars.length)
  ) return null;

  const targets = clipboard.map((item) => targetStart + item.offset);
  if (
    clipboard.some((item) => !Number.isInteger(item.offset) || item.offset < 0) ||
    targets.some((index) => index < 0 || index >= bars.length) ||
    new Set(targets).size !== targets.length
  ) return null;

  const nextBars = [...bars];
  const nextArrangement = [...arrangement];

  clipboard.forEach((item, index) => {
    nextBars[targets[index]] = cloneMusicBar(item.clip);
    nextArrangement[targets[index]] = item.active;
  });

  return { bars: nextBars, arrangement: nextArrangement, targetIndices: targets };
}

export function duplicateMusicBarGroup(
  bars: MusicBar[],
  arrangement: boolean[],
  indices: number[],
): MusicBarGroupEdit | null {
  const selected = [...new Set(indices)]
    .filter((index) =>
      Number.isInteger(index) && index >= 0 &&
      index < bars.length && Boolean(bars[index])
    )
    .sort((a, b) => a - b);

  const clipboard = copyMusicBarGroup(bars, arrangement, selected);
  if (!clipboard.length) return null;

  return pasteMusicBarGroup(
    bars,
    arrangement,
    clipboard,
    selected[selected.length - 1] + 1,
  );
}

export function clearMusicBarGroup(
  bars: MusicBar[],
  indices: number[],
): MusicBar[] {
  const nextBars = [...bars];
  const selected = new Set(
    indices.filter(
      (index) => Number.isInteger(index) && index >= 0 && index < bars.length,
    ),
  );

  for (const index of selected) {
    const existing = nextBars[index];
    nextBars[index] = {
      pattern: createEmptyMusicPattern(),
      notes: [],
      startStep: existing?.startStep ?? 0,
      endStep: existing?.endStep ?? MUSIC_STEPS,
    };
  }

  return nextBars;
}

export type MusicBarLengthEdit = {
  bars: MusicBar[];
  arrangement: boolean[];
  automation: MusicAutomationLane[];
};

/** Appends a blank, enabled bar without changing existing clips or automation. */
export function appendMusicBar(
  bars: MusicBar[],
  arrangement: boolean[],
): Pick<MusicBarLengthEdit, "bars" | "arrangement"> | null {
  if (
    !Array.isArray(bars) ||
    bars.length < 1 ||
    bars.length >= MAX_MUSIC_BARS ||
    !isMusicArrangement(arrangement, bars.length)
  ) return null;

  return {
    bars: [
      ...bars,
      {
        pattern: createEmptyMusicPattern(),
        notes: [],
        startStep: 0,
        endStep: MUSIC_STEPS,
      },
    ],
    arrangement: [...arrangement, true],
  };
}

/**
 * Removes one bar, discards automation in that bar and shifts later points
 * left by one bar so automation remains aligned with the moved clips.
 */
export function removeMusicBarAt(
  bars: MusicBar[],
  arrangement: boolean[],
  automation: MusicAutomationLane[],
  index: number,
): MusicBarLengthEdit | null {
  if (
    !Array.isArray(bars) ||
    bars.length <= 1 ||
    !isMusicArrangement(arrangement, bars.length) ||
    !Number.isInteger(index) ||
    index < 0 ||
    index >= bars.length
  ) return null;

  const firstRemovedStep = index * MUSIC_STEPS;
  const afterRemovedStep = firstRemovedStep + MUSIC_STEPS;
  const nextAutomation = automation
    .map((lane) => ({
      ...lane,
      points: lane.points
        .filter((point) =>
          point.step < firstRemovedStep || point.step >= afterRemovedStep
        )
        .map((point) => point.step >= afterRemovedStep
          ? { ...point, step: point.step - MUSIC_STEPS }
          : point),
    }))
    .filter((lane) => lane.points.length > 0);

  return {
    bars: bars.filter((_, barIndex) => barIndex !== index),
    arrangement: arrangement.filter((_, barIndex) => barIndex !== index),
    automation: nextAutomation,
  };
}

export function clampMusicSwing(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}

export function clampMusicMasterVolume(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(1, Math.max(0, value));
}

export function clampMusicBpm(value: number): number {
  if (!Number.isFinite(value)) return 110;
  return Math.min(200, Math.max(60, Math.round(value)));
}

export function getMusicTapBpm(timestamps: number[]): number | null {
  const taps = timestamps.slice(-5);
  if (taps.length < 2 || taps.some((time) => !Number.isFinite(time))) return null;

  const intervals = taps.slice(1).map((time, index) => time - taps[index]);
  if (intervals.some((interval) => interval < 200 || interval > 2000)) return null;

  const average = intervals.reduce((sum, interval) => sum + interval, 0) / intervals.length;
  return clampMusicBpm(60000 / average);
}

export function isMusicSteps(value: unknown): value is boolean[] {
  return Array.isArray(value) &&
    value.length === MUSIC_STEPS &&
    value.every((step) => typeof step === "boolean");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isMusicNote(value: unknown): value is MusicNote {
  if (!isRecord(value)) return false;
  return Number.isInteger(value.pitch) &&
    (value.pitch as number) >= MUSIC_PITCH_MIN &&
    (value.pitch as number) <= MUSIC_PITCH_MAX &&
    Number.isInteger(value.start) &&
    (value.start as number) >= 0 &&
    (value.start as number) < MUSIC_STEPS &&
    Number.isInteger(value.length) &&
    (value.length as number) >= 1 &&
    (value.length as number) <= MUSIC_STEPS - (value.start as number) &&
    Number.isInteger(value.velocity) &&
    (value.velocity as number) >= 1 &&
    (value.velocity as number) <= 127;
}

export function parseMusicNotes(value: unknown): MusicNote[] {
  if (!Array.isArray(value)) return [];
  const notes: MusicNote[] = [];
  const occupied = new Set<string>();
  for (const candidate of value) {
    if (!isMusicNote(candidate)) continue;
    const key = `${candidate.pitch}:${candidate.start}`;
    if (occupied.has(key)) continue;
    occupied.add(key);
    notes.push({ ...candidate });
  }
  return notes.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
}

export function toggleMusicNote(notes: MusicNote[], pitch: number, start: number): MusicNote[] {
  if (!Number.isInteger(pitch) || pitch < MUSIC_PITCH_MIN || pitch > MUSIC_PITCH_MAX ||
      !Number.isInteger(start) || start < 0 || start >= MUSIC_STEPS) return notes;
  const existing = notes.some((note) => note.pitch === pitch && note.start === start);
  if (existing) return notes.filter((note) => note.pitch !== pitch || note.start !== start);
  return [...notes, { pitch, start, length: 1, velocity: 100 }]
    .sort((a, b) => a.start - b.start || a.pitch - b.pitch);
}

export type MusicNotePlacement = {
  notes: MusicNote[];
  created: Array<Pick<MusicNote, "pitch" | "start">>;
  offset: number;
};

/**
 * Places a copied note group at the first available position after its source
 * range. Note identity remains the existing pitch/start pair; no project
 * schema change is required.
 */
export function placeMusicNoteGroup(
  existingNotes: MusicNote[],
  sourceNotes: MusicNote[],
): MusicNotePlacement | null {
  if (!Array.isArray(existingNotes) || !Array.isArray(sourceNotes) ||
      sourceNotes.length === 0 || sourceNotes.some((note) => !isMusicNote(note))) {
    return null;
  }

  const sourceKeys = new Set(
    sourceNotes.map((note) => `${note.pitch}:${note.start}`),
  );
  if (sourceKeys.size !== sourceNotes.length) return null;

  const firstStart = Math.min(...sourceNotes.map((note) => note.start));
  const lastEnd = Math.max(...sourceNotes.map((note) => note.start + note.length));
  const span = lastEnd - firstStart;
  if (span <= 0) return null;

  for (let offset = span; offset <= MUSIC_STEPS - lastEnd; offset += 1) {
    const copies = sourceNotes.map((note) => ({
      ...note,
      start: note.start + offset,
    }));

    const collision = copies.some((copy) =>
      existingNotes.some((existing) =>
        existing.pitch === copy.pitch &&
        copy.start < existing.start + existing.length &&
        copy.start + copy.length > existing.start
      )
    );
    if (collision) continue;

    const nextNotes = [...existingNotes, ...copies].sort(
      (a, b) => a.start - b.start || a.pitch - b.pitch,
    );

    return {
      notes: nextNotes,
      created: copies.map(({ pitch, start }) => ({ pitch, start })),
      offset,
    };
  }

  return null;
}

export function moveMusicNote(
  notes: MusicNote[],
  pitch: number,
  start: number,
  nextPitch: number,
  nextStart: number,
): MusicNote[] {
  const index = notes.findIndex((note) => note.pitch === pitch && note.start === start);
  if (index < 0 || !Number.isInteger(nextPitch) ||
      nextPitch < MUSIC_PITCH_MIN || nextPitch > MUSIC_PITCH_MAX ||
      !Number.isInteger(nextStart) || nextStart < 0 || nextStart >= MUSIC_STEPS) return notes;

  const moving = notes[index];
  if (nextStart + moving.length > MUSIC_STEPS) return notes;
  if (nextPitch === pitch && nextStart === start) return notes;

  const overlaps = notes.some((note, noteIndex) =>
    noteIndex !== index &&
    note.pitch === nextPitch &&
    nextStart < note.start + note.length &&
    nextStart + moving.length > note.start
  );
  if (overlaps) return notes;

  return notes.map((note, noteIndex) =>
    noteIndex === index ? { ...note, pitch: nextPitch, start: nextStart } : note
  ).sort((a, b) => a.start - b.start || a.pitch - b.pitch);
}

export function quantizeMusicNote(
  notes: MusicNote[],
  pitch: number,
  start: number,
  gridSteps: number,
): MusicNote[] {
  if (![1, 2, 4, 8].includes(gridSteps)) return notes;

  const index = notes.findIndex(n => n.pitch === pitch && n.start === start);
  if (index < 0) return notes;

  const current = notes[index];
  const nextStart = Math.max(0, Math.min(15, Math.round(start / gridSteps) * gridSteps));
  const nextEnd = Math.max(
    nextStart + 1,
    Math.min(MUSIC_STEPS, Math.round((start + current.length) / gridSteps) * gridSteps)
  );
  const nextLength = nextEnd - nextStart;

  const overlap = notes.some((n, i) =>
    i !== index && n.pitch === pitch &&
    nextStart < n.start + n.length &&
    nextStart + nextLength > n.start
  );
  if (overlap) return notes;
  if (nextStart === start && nextLength === current.length) return notes;

  return notes.map((n, i) => i === index
    ? { ...n, start: nextStart, length: nextLength } : n
  ).sort((a, b) => a.start - b.start || a.pitch - b.pitch);
}

export function updateMusicNote(
  notes: MusicNote[],
  pitch: number,
  start: number,
  patch: Partial<Pick<MusicNote, "length" | "velocity">>,
): MusicNote[] {
  const index = notes.findIndex((note) => note.pitch === pitch && note.start === start);
  if (index < 0) return notes;
  const current = notes[index];
  const requestedLength = patch.length;
  const requestedVelocity = patch.velocity;
  const length = requestedLength === undefined || !Number.isFinite(requestedLength)
    ? current.length
    : Math.min(MUSIC_STEPS - start, Math.max(1, Math.round(requestedLength)));
  const velocity = requestedVelocity === undefined || !Number.isFinite(requestedVelocity)
    ? current.velocity
    : Math.min(127, Math.max(1, Math.round(requestedVelocity)));

  const overlaps = notes.some((note, noteIndex) =>
    noteIndex !== index &&
    note.pitch === pitch &&
    start < note.start + note.length &&
    start + length > note.start
  );
  if (overlaps) return notes;
  if (length === current.length && velocity === current.velocity) return notes;
  return notes.map((note, noteIndex) => noteIndex === index
    ? { ...note, length, velocity }
    : note);
}

export function getMusicNotesForStep(notes: MusicNote[], stepIndex: number): MusicNote[] {
  if (!Number.isInteger(stepIndex) || stepIndex < 0 || stepIndex >= MUSIC_STEPS) return [];
  return notes.filter((note) => note.start === stepIndex);
}

export function getMusicNoteFrequency(pitch: number): number {
  return 440 * Math.pow(2, (pitch - 69) / 12);
}

function copyMusicPattern(pattern: MusicPattern): MusicPattern {
  return {
    kick: [...pattern.kick],
    snare: [...pattern.snare],
    hat: [...pattern.hat],
  };
}

export function createMusicBars(
  pattern: MusicPattern,
  notes: MusicNote[] = [],
  barCount = MUSIC_BARS,
): MusicBar[] {
  const count = Number.isInteger(barCount)
    ? Math.min(MAX_MUSIC_BARS, Math.max(1, barCount))
    : MUSIC_BARS;
  return Array.from({ length: count }, () => ({
    pattern: copyMusicPattern(pattern),
    notes: notes.map((note) => ({ ...note })),
    startStep: 0,
    endStep: MUSIC_STEPS,
  }));
}

export function cloneMusicBar(bar: MusicBar): MusicBar {
  return {
    pattern: copyMusicPattern(bar.pattern),
    notes: bar.notes.map((note) => ({ ...note })),
    startStep: bar.startStep,
    endStep: bar.endStep,
  };
}

function parseMusicPattern(value: unknown, fallback: MusicPattern): MusicPattern {
  const raw = isRecord(value) ? value : {};
  return {
    kick: isMusicSteps(raw.kick) ? [...raw.kick] : [...fallback.kick],
    snare: isMusicSteps(raw.snare) ? [...raw.snare] : [...fallback.snare],
    hat: isMusicSteps(raw.hat) ? [...raw.hat] : [...fallback.hat],
  };
}

function parseMusicBars(
  value: unknown,
  fallbackPattern: MusicPattern,
  fallbackNotes: MusicNote[],
): MusicBar[] {
  if (
    !Array.isArray(value) ||
    value.length < 1 ||
    value.length > MAX_MUSIC_BARS
  ) {
    return createMusicBars(fallbackPattern, fallbackNotes);
  }

  return value.map((item) => {
    const raw = isRecord(item) ? item : {};
    const rawStart = typeof raw.startStep === "number" && Number.isFinite(raw.startStep)
      ? Math.floor(raw.startStep) : 0;
    const startStep = Math.min(MUSIC_STEPS - 1, Math.max(0, rawStart));
    const rawEnd = typeof raw.endStep === "number" && Number.isFinite(raw.endStep)
      ? Math.floor(raw.endStep) : MUSIC_STEPS;
    const endStep = Math.max(startStep + 1, Math.min(MUSIC_STEPS, rawEnd));
    return {
      pattern: parseMusicPattern(raw.pattern, fallbackPattern),
      notes: raw.notes === undefined
        ? fallbackNotes.map((note) => ({ ...note }))
        : parseMusicNotes(raw.notes),
      startStep,
      endStep,
    };
  });
}

/** Moves an audio clip to another sixteenth-note timeline step. */
export function moveMusicAudioClip(
  clips: MusicAudioClip[],
  clipId: string,
  startStep: number,
): MusicAudioClip[] {
  if (
    !Number.isInteger(startStep) ||
    startStep < 0 ||
    startStep >= MUSIC_STEPS * MAX_MUSIC_BARS
  ) return clips;

  const clip = clips.find((item) => item.id === clipId);
  if (!clip || clip.startStep === startStep) return clips;

  return clips.map((item) =>
    item.id === clipId ? { ...item, startStep } : item
  );
}

/**
 * Changes the source region of a clip.
 * Trimming its leading edge also moves its timeline start by the nearest
 * sixteenth-note step, preserving the approximate musical position of the
 * remaining source audio.
 */
export function trimMusicAudioClip(
  clips: MusicAudioClip[],
  clipId: string,
  sourceStartSeconds: number,
  sourceEndSeconds: number,
  assetDurationSeconds: number,
  bpm: number,
): MusicAudioClip[] {
  const clip = clips.find((item) => item.id === clipId);
  if (!clip) return clips;

  if (
    !Number.isFinite(sourceStartSeconds) ||
    !Number.isFinite(sourceEndSeconds) ||
    !Number.isFinite(assetDurationSeconds) ||
    !Number.isFinite(bpm) ||
    bpm <= 0 ||
    sourceStartSeconds < 0 ||
    sourceEndSeconds <= sourceStartSeconds ||
    sourceEndSeconds > assetDurationSeconds
  ) return clips;

  const stepDuration = getMusicStepDuration(bpm);
  const tempoRatio = clip.tempoSync
    ? (clip.sourceBpm ?? bpm) / bpm
    : 1;
  const stepShift = Math.round(
    (sourceStartSeconds - clip.sourceStartSeconds) * tempoRatio / stepDuration,
  );
  const startStep = clip.startStep + stepShift;

  if (
    startStep < 0 ||
    startStep >= MUSIC_STEPS * MAX_MUSIC_BARS
  ) return clips;

  const duration = sourceEndSeconds - sourceStartSeconds;
  const next = {
    ...clip,
    startStep,
    sourceStartSeconds,
    sourceEndSeconds,
    fadeInSeconds: Math.min(clip.fadeInSeconds, duration),
    fadeOutSeconds: Math.min(clip.fadeOutSeconds, duration),
  };

  if (
    next.startStep === clip.startStep &&
    next.sourceStartSeconds === clip.sourceStartSeconds &&
    next.sourceEndSeconds === clip.sourceEndSeconds &&
    next.fadeInSeconds === clip.fadeInSeconds &&
    next.fadeOutSeconds === clip.fadeOutSeconds
  ) return clips;

  return clips.map((item) => item.id === clipId ? next : item);
}

/**
 * Splits a clip at a musical step. The new right-hand clip receives a new ID.
 * Both sides retain their source positions and outer fades; the split itself
 * does not introduce a fade.
 */
export function splitMusicAudioClip(
  clips: MusicAudioClip[],
  clipId: string,
  splitAtStep: number,
  bpm: number,
  newClipId: string,
): MusicAudioClip[] {
  const index = clips.findIndex((item) => item.id === clipId);
  if (index < 0 || clips.length >= MAX_MUSIC_AUDIO_CLIPS) return clips;

  const clip = clips[index];
  if (
    !Number.isInteger(splitAtStep) ||
    splitAtStep <= clip.startStep ||
    !Number.isFinite(bpm) ||
    bpm <= 0 ||
    typeof newClipId !== "string" ||
    !/^[A-Za-z0-9_-]{1,128}$/.test(newClipId) ||
    clips.some((item) => item.id === newClipId)
  ) return clips;

  const timelineOffsetSeconds =
    (splitAtStep - clip.startStep) * getMusicStepDuration(bpm);
  const tempoRatio = clip.tempoSync
    ? (clip.sourceBpm ?? bpm) / bpm
    : 1;
  const splitOffsetSeconds = timelineOffsetSeconds / tempoRatio;
  const sourceDuration = clip.sourceEndSeconds - clip.sourceStartSeconds;

  if (
    splitOffsetSeconds <= 0 ||
    splitOffsetSeconds >= sourceDuration ||
    splitAtStep >= MUSIC_STEPS * MAX_MUSIC_BARS
  ) return clips;

  const splitSourceSeconds = clip.sourceStartSeconds + splitOffsetSeconds;
  const leftDuration = splitOffsetSeconds;
  const rightDuration = sourceDuration - splitOffsetSeconds;

  const left: MusicAudioClip = {
    ...clip,
    sourceEndSeconds: splitSourceSeconds,
    fadeInSeconds: Math.min(clip.fadeInSeconds, leftDuration),
    fadeOutSeconds: 0,
  };

  const right: MusicAudioClip = {
    ...clip,
    id: newClipId,
    startStep: splitAtStep,
    sourceStartSeconds: splitSourceSeconds,
    fadeInSeconds: 0,
    fadeOutSeconds: Math.min(clip.fadeOutSeconds, rightDuration),
  };

  return [
    ...clips.slice(0, index),
    left,
    right,
    ...clips.slice(index + 1),
  ];
}

/** Sets a clip's linear gain, from silence through four times unity. */
export function setMusicAudioClipGain(
  clips: MusicAudioClip[],
  clipId: string,
  gain: number,
): MusicAudioClip[] {
  if (
    !Number.isFinite(gain) ||
    gain < 0 ||
    gain > MAX_MUSIC_AUDIO_GAIN
  ) return clips;

  const clip = clips.find((item) => item.id === clipId);
  if (!clip || clip.gain === gain) return clips;

  return clips.map((item) => item.id === clipId ? { ...item, gain } : item);
}

/** Sets fade lengths in seconds, constrained to the clip's source duration. */
export function setMusicAudioClipFades(
  clips: MusicAudioClip[],
  clipId: string,
  fadeInSeconds: number,
  fadeOutSeconds: number,
): MusicAudioClip[] {
  const clip = clips.find((item) => item.id === clipId);
  if (!clip) return clips;

  const duration = clip.sourceEndSeconds - clip.sourceStartSeconds;
  if (
    !Number.isFinite(fadeInSeconds) ||
    !Number.isFinite(fadeOutSeconds) ||
    fadeInSeconds < 0 ||
    fadeOutSeconds < 0 ||
    fadeInSeconds > duration ||
    fadeOutSeconds > duration
  ) return clips;

  if (
    clip.fadeInSeconds === fadeInSeconds &&
    clip.fadeOutSeconds === fadeOutSeconds
  ) return clips;

  return clips.map((item) =>
    item.id === clipId
      ? { ...item, fadeInSeconds, fadeOutSeconds }
      : item
  );
}

/** Enables or disables tempo sync, capturing project BPM when source BPM is unset. */
export function setMusicAudioClipTempoSync(
  clips: MusicAudioClip[],
  clipId: string,
  enabled: boolean,
  projectBpm: number,
): MusicAudioClip[] {
  const clip = clips.find((item) => item.id === clipId);
  if (
    !clip ||
    typeof enabled !== "boolean" ||
    !Number.isFinite(projectBpm) ||
    projectBpm < 60 ||
    projectBpm > 200
  ) return clips;

  const sourceBpm = clip.sourceBpm ?? clampMusicBpm(projectBpm);
  if (clip.tempoSync === enabled && clip.sourceBpm === sourceBpm) return clips;

  return clips.map((item) =>
    item.id === clipId
      ? { ...item, sourceBpm, tempoSync: enabled }
      : item
  );
}

/** Sets the original BPM of an audio clip. */
export function setMusicAudioClipSourceBpm(
  clips: MusicAudioClip[],
  clipId: string,
  sourceBpm: number,
): MusicAudioClip[] {
  if (
    !Number.isFinite(sourceBpm) ||
    sourceBpm < 60 ||
    sourceBpm > 200
  ) return clips;

  const normalized = clampMusicBpm(sourceBpm);
  const clip = clips.find((item) => item.id === clipId);
  if (!clip || clip.sourceBpm === normalized) return clips;

  return clips.map((item) =>
    item.id === clipId
      ? { ...item, sourceBpm: normalized }
      : item
  );
}

export function parseMusicAudioAssets(value: unknown): MusicAudioAsset[] {
  if (!Array.isArray(value)) return [];

  const assets: MusicAudioAsset[] = [];
  const seen = new Set<string>();

  for (const candidate of value.slice(0, MAX_MUSIC_AUDIO_ASSETS)) {
    if (!isRecord(candidate)) continue;

    const {
      id,
      name,
      mimeType,
      byteLength,
      durationSeconds,
      sha256,
      encrypted,
      createdAt,
    } = candidate;

    if (
      typeof id !== "string" ||
      !/^[A-Za-z0-9_-]{1,128}$/.test(id) ||
      seen.has(id) ||
      typeof name !== "string" ||
      !name.trim() ||
      name.length > 255 ||
      typeof mimeType !== "string" ||
      !mimeType.startsWith("audio/") ||
      mimeType.length > 100 ||
      !Number.isInteger(byteLength) ||
      (byteLength as number) < 1 ||
      (byteLength as number) > MAX_MUSIC_AUDIO_ASSET_BYTES ||
      typeof durationSeconds !== "number" ||
      !Number.isFinite(durationSeconds) ||
      durationSeconds <= 0 ||
      durationSeconds > MAX_MUSIC_AUDIO_DURATION_SECONDS ||
      typeof sha256 !== "string" ||
      !/^[a-f0-9]{64}$/i.test(sha256) ||
      typeof encrypted !== "boolean" ||
      typeof createdAt !== "number" ||
      !Number.isFinite(createdAt) ||
      createdAt < 0
    ) {
      continue;
    }

    seen.add(id);
    assets.push({
      id,
      name: name.trim(),
      mimeType: mimeType.toLowerCase(),
      byteLength: byteLength as number,
      durationSeconds,
      sha256: sha256.toLowerCase(),
      encrypted,
      createdAt,
    });
  }

  return assets;
}

export function parseMusicAudioClips(
  value: unknown,
  assets: MusicAudioAsset[],
): MusicAudioClip[] {
  if (!Array.isArray(value)) return [];

  const assetsById = new Map(assets.map((asset) => [asset.id, asset]));
  const clips: MusicAudioClip[] = [];
  const seen = new Set<string>();
  const maxStartStep = MUSIC_STEPS * MAX_MUSIC_BARS;

  for (const candidate of value.slice(0, MAX_MUSIC_AUDIO_CLIPS)) {
    if (!isRecord(candidate)) continue;

    const {
      id,
      assetId,
      startStep,
      sourceStartSeconds,
      sourceEndSeconds,
    } = candidate;

    const asset = typeof assetId === "string"
      ? assetsById.get(assetId)
      : undefined;

    const gain = candidate.gain ?? 1;
    const fadeInSeconds = candidate.fadeInSeconds ?? 0;
    const fadeOutSeconds = candidate.fadeOutSeconds ?? 0;
    const sourceBpm = candidate.sourceBpm;
    const tempoSync = candidate.tempoSync;

    if (
      typeof id !== "string" ||
      !/^[A-Za-z0-9_-]{1,128}$/.test(id) ||
      seen.has(id) ||
      !asset ||
      !Number.isInteger(startStep) ||
      (startStep as number) < 0 ||
      (startStep as number) >= maxStartStep ||
      typeof sourceStartSeconds !== "number" ||
      !Number.isFinite(sourceStartSeconds) ||
      sourceStartSeconds < 0 ||
      typeof sourceEndSeconds !== "number" ||
      !Number.isFinite(sourceEndSeconds) ||
      sourceEndSeconds <= sourceStartSeconds ||
      sourceEndSeconds > asset.durationSeconds ||
      typeof gain !== "number" ||
      !Number.isFinite(gain) ||
      gain < 0 ||
      gain > MAX_MUSIC_AUDIO_GAIN ||
      typeof fadeInSeconds !== "number" ||
      !Number.isFinite(fadeInSeconds) ||
      fadeInSeconds < 0 ||
      fadeInSeconds > sourceEndSeconds - sourceStartSeconds ||
      typeof fadeOutSeconds !== "number" ||
      !Number.isFinite(fadeOutSeconds) ||
      fadeOutSeconds < 0 ||
      fadeOutSeconds > sourceEndSeconds - sourceStartSeconds ||
      (sourceBpm !== undefined &&
        (typeof sourceBpm !== "number" ||
          !Number.isFinite(sourceBpm) ||
          sourceBpm < 60 ||
          sourceBpm > 200)) ||
      (tempoSync !== undefined && typeof tempoSync !== "boolean")
    ) {
      continue;
    }

    seen.add(id);
    const parsedClip: MusicAudioClip = {
      id,
      assetId: asset.id,
      startStep: startStep as number,
      sourceStartSeconds,
      sourceEndSeconds,
      gain,
      fadeInSeconds,
      fadeOutSeconds,
    };
    if (typeof sourceBpm === "number") {
      parsedClip.sourceBpm = clampMusicBpm(sourceBpm);
    }
    if (tempoSync === true) parsedClip.tempoSync = true;
    clips.push(parsedClip);
  }

  return clips;
}

export function parseMusicProject(serialized: string | null): MusicProject {
  const defaults = () => {
    const pattern = createDefaultMusicPattern();
    const bars = createMusicBars(pattern);
    return {
      bpm: 110,
      swing: 0,
      metronome: false,
      masterVolume: 1,
      drumSamples: createDefaultMusicDrumSamples(),
      drumSampleSettings: createDefaultMusicDrumSampleSettings(),
      pattern,
      notes: [],
      arrangement: createDefaultMusicArrangement(),
      bars,
      mixer: createDefaultMusicMixer(),
      instrument: createDefaultMusicInstrument(),
      effects: createDefaultMusicEffects(),
      automation: [],
      audioAssets: [],
      audioClips: [],
      vst3Sidechains: {},
    };
  };

  if (!serialized) return defaults();

  try {
    const parsed: unknown = JSON.parse(serialized);
    if (!isRecord(parsed)) return defaults();

    const fallbackPattern = createDefaultMusicPattern();
    const legacyPattern = parseMusicPattern(parsed.pattern, fallbackPattern);
    const legacyNotes = parseMusicNotes(parsed.notes);
    const bars = parseMusicBars(parsed.bars, legacyPattern, legacyNotes);
    const bpm = typeof parsed.bpm === "number" && Number.isFinite(parsed.bpm)
      ? clampMusicBpm(parsed.bpm) : 110;
    const swing = typeof parsed.swing === "number"
      ? clampMusicSwing(parsed.swing) : 0;
    const metronome = typeof parsed.metronome === "boolean"
      ? parsed.metronome : false;
    const masterVolume = typeof parsed.masterVolume === "number"
      ? clampMusicMasterVolume(parsed.masterVolume) : 1;
    const drumSamples = parseMusicDrumSamples(parsed.drumSamples);
    const drumSampleSettings = parseMusicDrumSampleSettings(parsed.drumSampleSettings);
    const audioAssets = parseMusicAudioAssets(parsed.audioAssets);
    const audioClips = parseMusicAudioClips(parsed.audioClips, audioAssets);

    return {
      bpm,
      swing,
      metronome,
      masterVolume,
      drumSamples,
      drumSampleSettings,
      pattern: copyMusicPattern(bars[0].pattern),
      notes: bars[0].notes.map((note) => ({ ...note })),
      arrangement: isMusicArrangement(parsed.arrangement, bars.length)
        ? [...parsed.arrangement] : createDefaultMusicArrangement(bars.length),
      bars,
      mixer: parseMusicMixer(parsed.mixer),
      instrument: parseMusicInstrument(parsed.instrument),
      effects: parseMusicEffects(parsed.effects),
      automation: parseMusicAutomation(parsed.automation, bars.length),
      audioAssets,
      audioClips,
      vst3Sidechains: parseMusicVst3Sidechains(parsed.vst3Sidechains),
    };
  } catch {
    return defaults();
  }
}

/** Duration of one sixteenth-note step in a 4/4 pattern. */
export function getMusicStepDuration(bpm: number): number {
  return 60 / clampMusicBpm(bpm) / 4;
}

/** Duration of one 4/4 bar in seconds. */
export function getMusicBarDuration(bpm: number): number {
  return 60 / clampMusicBpm(bpm) * 4;
}

export function getMusicStepTime(
  barStartTime: number,
  stepIndex: number,
  bpm: number,
  swing = 0,
): number {
  const duration = getMusicStepDuration(bpm);
  const step = Math.trunc(stepIndex);
  const swingDelay = Math.abs(step) % 2 === 1
    ? duration * clampMusicSwing(swing) / 300
    : 0;
  return barStartTime + step * duration + swingDelay;
}

export function getMusicStepIndex(stepNumber: number): number {
  if (!Number.isFinite(stepNumber)) return 0;
  return ((Math.trunc(stepNumber) % MUSIC_STEPS) + MUSIC_STEPS) % MUSIC_STEPS;
}

/** Returns sample-frame boundaries for an equal-sized WAV slice. */
export function getMusicSampleSliceBounds(
  totalSamples: number,
  sliceCount: number,
  sliceIndex: number,
): { start: number; end: number } | null {
  if (
    !Number.isInteger(totalSamples) ||
    totalSamples <= 0 ||
    ![2, 4, 8, 16].includes(sliceCount) ||
    !Number.isInteger(sliceIndex) ||
    sliceIndex < 0 ||
    sliceIndex >= sliceCount ||
    totalSamples < sliceCount
  ) return null;

  return {
    start: Math.floor(totalSamples * sliceIndex / sliceCount),
    end: Math.floor(totalSamples * (sliceIndex + 1) / sliceCount),
  };
}

/** Returns the current and next arrangement steps, respecting optional loop markers. */
export function getMusicArrangementPlaybackStep(
  songStep: number,
  loopEnabled: boolean,
  loopStartBar: number,
  loopEndBar: number,
  barCount = MUSIC_BARS,
): { step: number; nextStep: number } {
  const safeBarCount = Number.isInteger(barCount)
    ? Math.min(MAX_MUSIC_BARS, Math.max(1, barCount))
    : MUSIC_BARS;
  const totalSteps = safeBarCount * MUSIC_STEPS;
  const rawStep = Number.isFinite(songStep) ? Math.trunc(songStep) : 0;
  const normalizedStep = ((rawStep % totalSteps) + totalSteps) % totalSteps;

  if (!loopEnabled) {
    return {
      step: normalizedStep,
      nextStep: (normalizedStep + 1) % totalSteps,
    };
  }

  const start = Number.isFinite(loopStartBar)
    ? Math.max(0, Math.min(safeBarCount - 1, Math.trunc(loopStartBar)))
    : 0;
  const end = Number.isFinite(loopEndBar)
    ? Math.max(start, Math.min(safeBarCount - 1, Math.trunc(loopEndBar)))
    : safeBarCount - 1;
  const firstStep = start * MUSIC_STEPS;
  const afterLastStep = (end + 1) * MUSIC_STEPS;
  const step = normalizedStep < firstStep || normalizedStep >= afterLastStep
    ? firstStep
    : normalizedStep;

  return {
    step,
    nextStep: step + 1 >= afterLastStep ? firstStep : step + 1,
  };
}

export function getMusicTracksForStep(pattern: MusicPattern, stepIndex: number): MusicTrack[] {
  if (!Number.isInteger(stepIndex) || stepIndex < 0 || stepIndex >= MUSIC_STEPS) return [];
  return MUSIC_TRACKS
    .filter((track) => pattern[track.id][stepIndex])
    .map((track) => track.id);
}

export function toggleMusicStep(
  pattern: MusicPattern,
  track: MusicTrack,
  stepIndex: number,
): MusicPattern {
  if (!MUSIC_TRACKS.some((item) => item.id === track) ||
      !Number.isInteger(stepIndex) || stepIndex < 0 || stepIndex >= MUSIC_STEPS) {
    return pattern;
  }

  return {
    ...pattern,
    [track]: pattern[track].map((enabled, index) => index === stepIndex ? !enabled : enabled),
  };
}
