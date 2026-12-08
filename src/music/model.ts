export const MUSIC_STEPS = 16;
export const MUSIC_BARS = 8;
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
export type MusicBar = { pattern: MusicPattern; notes: MusicNote[] };
export type MusicMixerTrack = "kick" | "snare" | "hat" | "melody";
export type MusicMixerChannel = {
  volume: number;
  pan: number;
  muted: boolean;
  solo: boolean;
};
export type MusicMixer = Record<MusicMixerTrack, MusicMixerChannel>;
export const MUSIC_AUTOMATION_STEPS = MUSIC_BARS * MUSIC_STEPS;
export type MusicAutomationPoint = { step: number; value: number };
export type MusicAutomationChannel = {
  volume: MusicAutomationPoint[];
  pan: MusicAutomationPoint[];
};
export type MusicAutomation = Record<MusicMixerTrack, MusicAutomationChannel>;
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
  automation: MusicAutomation;
  instrument: MusicInstrument;
  effects: MusicEffects;
};

export function createDefaultMusicMixer(): MusicMixer {
  const channel = (): MusicMixerChannel => ({
    volume: 0.8, pan: 0, muted: false, solo: false
  });
  return { kick: channel(), snare: channel(), hat: channel(), melody: channel() };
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
  };
}

function parseMixerChannel(value: unknown): MusicMixerChannel {
  const fallback = { volume: 0.8, pan: 0, muted: false, solo: false };
  if (!isRecord(value)) return fallback;
  return {
    volume: typeof value.volume === "number" && Number.isFinite(value.volume)
      ? Math.min(1, Math.max(0, value.volume)) : fallback.volume,
    pan: typeof value.pan === "number" && Number.isFinite(value.pan)
      ? Math.min(1, Math.max(-1, value.pan)) : fallback.pan,
    muted: typeof value.muted === "boolean" ? value.muted : false,
    solo: typeof value.solo === "boolean" ? value.solo : false,
  };
}

export function parseMusicMixer(value: unknown): MusicMixer {
  const raw = isRecord(value) ? value : {};
  return {
    kick: parseMixerChannel(raw.kick),
    snare: parseMixerChannel(raw.snare),
    hat: parseMixerChannel(raw.hat),
    melody: parseMixerChannel(raw.melody),
  };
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
  const settings = (): MusicDrumSampleSettings => ({ start: 0, end: 1, volume: 1 });
  return { kick: settings(), snare: settings(), hat: settings() };
}

export function parseMusicDrumSampleSettings(
  value: unknown,
): MusicDrumSampleSettingsMap {
  const raw = isRecord(value) ? value : {};
  const parse = (item: unknown): MusicDrumSampleSettings => {
    const fallback = { start: 0, end: 1, volume: 1 };
    if (!isRecord(item)) return fallback;
    const clamp = (v: unknown, min: number, max: number, defaultValue: number) =>
      typeof v === "number" && Number.isFinite(v)
        ? Math.min(max, Math.max(min, v)) : defaultValue;
    const start = clamp(item.start, 0, 0.99, 0);
    const requestedEnd = clamp(item.end, 0, 1, 1);
    return {
      start,
      end: Math.min(1, Math.max(start + 0.01, requestedEnd)),
      volume: clamp(item.volume, 0, 1, 1),
    };
  };
  return {
    kick: parse(raw.kick),
    snare: parse(raw.snare),
    hat: parse(raw.hat),
  };
}

export type MusicWaveform = "sine" | "triangle" | "square" | "sawtooth";
export type MusicInstrument = {
  waveform: MusicWaveform;
  filterCutoff: number;
  resonance: number;
};
export type MusicEffects = {
  delayMix: number;
  delayTime: number;
  delayFeedback: number;
  reverbMix: number;
};

export function createDefaultMusicInstrument(): MusicInstrument {
  return { waveform: "triangle", filterCutoff: 5200, resonance: 0.8 };
}

export function createDefaultMusicEffects(): MusicEffects {
  return { delayMix: 0, delayTime: 0.28, delayFeedback: 0.3, reverbMix: 0 };
}

export function parseMusicInstrument(value: unknown): MusicInstrument {
  const fallback = createDefaultMusicInstrument();
  if (!isRecord(value)) return fallback;
  const waveforms: MusicWaveform[] = ["sine", "triangle", "square", "sawtooth"];
  return {
    waveform: waveforms.includes(value.waveform as MusicWaveform)
      ? value.waveform as MusicWaveform : fallback.waveform,
    filterCutoff: typeof value.filterCutoff === "number" && Number.isFinite(value.filterCutoff)
      ? Math.min(12000, Math.max(100, value.filterCutoff)) : fallback.filterCutoff,
    resonance: typeof value.resonance === "number" && Number.isFinite(value.resonance)
      ? Math.min(12, Math.max(0.1, value.resonance)) : fallback.resonance,
  };
}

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
  };
}

export function createDefaultMusicArrangement(): boolean[] {
  return Array(MUSIC_BARS).fill(true);
}

export function isMusicArrangement(value: unknown): value is boolean[] {
  return Array.isArray(value) && value.length === MUSIC_BARS && value.every((bar) => typeof bar === "boolean");
}

export function toggleMusicBar(arrangement: boolean[], index: number): boolean[] {
  if (!isMusicArrangement(arrangement) || !Number.isInteger(index) || index < 0 || index >= MUSIC_BARS) return arrangement;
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
  if (length === current.length && velocity === current.velocity) return notes;
  return notes.map((note, noteIndex) => noteIndex === index
    ? { ...note, length, velocity }
    : note);
}

export function pasteMusicNotes(
  existingNotes: MusicNote[],
  clipboardNotes: MusicNote[],
  targetStart: number,
): MusicNote[] {
  const copies = parseMusicNotes(clipboardNotes);
  if (!copies.length) return existingNotes;

  const sourceStart = Math.min(...copies.map((note) => note.start));
  const sourceEnd = Math.max(...copies.map((note) => note.start + note.length));
  const span = sourceEnd - sourceStart;
  if (span < 1 || span > MUSIC_STEPS) return existingNotes;

  const requestedStart = Number.isFinite(targetStart)
    ? Math.round(targetStart)
    : sourceStart;
  const preferredStart = Math.max(
    0,
    Math.min(MUSIC_STEPS - span, requestedStart),
  );

  // Try the requested location first, then later positions, then earlier ones.
  const candidates = [
    ...Array.from(
      { length: MUSIC_STEPS - span - preferredStart + 1 },
      (_, index) => preferredStart + index,
    ),
    ...Array.from(
      { length: preferredStart },
      (_, index) => index,
    ),
  ];

  for (const destinationStart of candidates) {
    const offset = destinationStart - sourceStart;
    const pasted = copies.map((note) => ({
      ...note,
      start: note.start + offset,
    }));

    const overlapsExisting = pasted.some((copy) =>
      existingNotes.some((existing) =>
        existing.pitch === copy.pitch &&
        copy.start < existing.start + existing.length &&
        existing.start < copy.start + copy.length
      )
    );

    if (!overlapsExisting) {
      return [...existingNotes, ...pasted].sort(
        (a, b) => a.start - b.start || a.pitch - b.pitch,
      );
    }
  }

  return existingNotes;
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
): MusicBar[] {
  return Array.from({ length: MUSIC_BARS }, () => ({
    pattern: copyMusicPattern(pattern),
    notes: notes.map((note) => ({ ...note })),
  }));
}

export function cloneMusicBar(bar: MusicBar): MusicBar {
  return {
    pattern: copyMusicPattern(bar.pattern),
    notes: bar.notes.map((note) => ({ ...note })),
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
      Number.isInteger(index) && index >= 0 && index < MUSIC_BARS && Boolean(bars[index])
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
    targetStart >= MUSIC_BARS
  ) return null;

  const targets = clipboard.map((item) => targetStart + item.offset);
  if (
    clipboard.some((item) => !Number.isInteger(item.offset) || item.offset < 0) ||
    targets.some((index) => index < 0 || index >= MUSIC_BARS) ||
    new Set(targets).size !== targets.length
  ) return null;

  const nextBars = [...bars];
  const nextArrangement = Array.from(
    { length: MUSIC_BARS },
    (_, index) => arrangement[index] ?? true,
  );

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
      Number.isInteger(index) && index >= 0 && index < MUSIC_BARS && Boolean(bars[index])
    )
    .sort((a, b) => a - b);
  const clipboard = copyMusicBarGroup(bars, arrangement, selected);
  if (!clipboard.length) return null;

  const lastSource = selected[selected.length - 1];
  return pasteMusicBarGroup(bars, arrangement, clipboard, lastSource + 1);
}

export function clearMusicBarGroup(
  bars: MusicBar[],
  indices: number[],
): MusicBar[] {
  const nextBars = [...bars];
  const selected = new Set(indices.filter(
    (index) => Number.isInteger(index) && index >= 0 && index < MUSIC_BARS,
  ));

  for (const index of selected) {
    nextBars[index] = {
      pattern: createEmptyMusicPattern(),
      notes: [],
    };
  }

  return nextBars;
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
  if (!Array.isArray(value) || value.length !== MUSIC_BARS) {
    return createMusicBars(fallbackPattern, fallbackNotes);
  }

  return value.map((item) => {
    const raw = isRecord(item) ? item : {};
    return {
      pattern: parseMusicPattern(raw.pattern, fallbackPattern),
      notes: raw.notes === undefined
        ? fallbackNotes.map((note) => ({ ...note }))
        : parseMusicNotes(raw.notes),
    };
  });
}

export function createDefaultMusicAutomation(): MusicAutomation {
  const channel = (): MusicAutomationChannel => ({ volume: [], pan: [] });
  return { kick: channel(), snare: channel(), hat: channel(), melody: channel() };
}

function parseMusicAutomationPoints(
  value: unknown,
  min: number,
  max: number,
): MusicAutomationPoint[] {
  if (!Array.isArray(value)) return [];
  const points = new Map<number, MusicAutomationPoint>();
  for (const item of value) {
    if (!isRecord(item) || typeof item.step !== "number" ||
        !Number.isInteger(item.step) || item.step < 0 ||
        item.step >= MUSIC_AUTOMATION_STEPS ||
        typeof item.value !== "number" || !Number.isFinite(item.value)) continue;
    points.set(item.step, {
      step: item.step,
      value: Math.min(max, Math.max(min, item.value)),
    });
  }
  return [...points.values()].sort((a, b) => a.step - b.step);
}

export function parseMusicAutomation(value: unknown): MusicAutomation {
  const raw = isRecord(value) ? value : {};
  const channel = (item: unknown): MusicAutomationChannel => {
    const settings = isRecord(item) ? item : {};
    return {
      volume: parseMusicAutomationPoints(settings.volume, 0, 1),
      pan: parseMusicAutomationPoints(settings.pan, -1, 1),
    };
  };
  return {
    kick: channel(raw.kick),
    snare: channel(raw.snare),
    hat: channel(raw.hat),
    melody: channel(raw.melody),
  };
}

export function getMusicAutomationValue(
  points: MusicAutomationPoint[],
  step: number,
  fallback: number,
): number {
  if (points.length === 0) return fallback;
  if (step <= points[0].step) return points[0].value;
  for (let index = 1; index < points.length; index += 1) {
    const next = points[index];
    if (step <= next.step) {
      const previous = points[index - 1];
      const progress = (step - previous.step) / (next.step - previous.step);
      return previous.value + (next.value - previous.value) * progress;
    }
  }
  return points[points.length - 1].value;
}

export function upsertMusicAutomationPoint(
  points: MusicAutomationPoint[],
  step: number,
  value: number,
  min: number,
  max: number,
): MusicAutomationPoint[] {
  const safeStep = Number.isFinite(step)
    ? Math.min(MUSIC_AUTOMATION_STEPS - 1, Math.max(0, Math.trunc(step))) : 0;
  const safeValue = Number.isFinite(value)
    ? Math.min(max, Math.max(min, value)) : min;
  return [
    ...points.filter((point) => point.step !== safeStep),
    { step: safeStep, value: safeValue },
  ].sort((a, b) => a.step - b.step);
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
      automation: createDefaultMusicAutomation(),
      instrument: createDefaultMusicInstrument(),
      effects: createDefaultMusicEffects(),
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

    return {
      bpm,
      swing,
      metronome,
      masterVolume,
      drumSamples,
      drumSampleSettings,
      pattern: copyMusicPattern(bars[0].pattern),
      notes: bars[0].notes.map((note) => ({ ...note })),
      arrangement: isMusicArrangement(parsed.arrangement)
        ? [...parsed.arrangement] : createDefaultMusicArrangement(),
      bars,
      mixer: parseMusicMixer(parsed.mixer),
      automation: parseMusicAutomation(parsed.automation),
      instrument: parseMusicInstrument(parsed.instrument),
      effects: parseMusicEffects(parsed.effects),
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
  if (!Number.isInteger(totalSamples) || totalSamples <= 0 ||
      ![2, 4, 8, 16].includes(sliceCount) ||
      !Number.isInteger(sliceIndex) || sliceIndex < 0 ||
      sliceIndex >= sliceCount || totalSamples < sliceCount) return null;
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
): { step: number; nextStep: number } {
  const totalSteps = MUSIC_BARS * MUSIC_STEPS;
  const rawStep = Number.isFinite(songStep) ? Math.trunc(songStep) : 0;
  const normalizedStep = ((rawStep % totalSteps) + totalSteps) % totalSteps;

  if (!loopEnabled) {
    return {
      step: normalizedStep,
      nextStep: (normalizedStep + 1) % totalSteps,
    };
  }

  const start = Number.isFinite(loopStartBar)
    ? Math.max(0, Math.min(MUSIC_BARS - 1, Math.trunc(loopStartBar))) : 0;
  const end = Number.isFinite(loopEndBar)
    ? Math.max(start, Math.min(MUSIC_BARS - 1, Math.trunc(loopEndBar)))
    : MUSIC_BARS - 1;
  const firstStep = start * MUSIC_STEPS;
  const afterLastStep = (end + 1) * MUSIC_STEPS;
  const step = normalizedStep < firstStep || normalizedStep >= afterLastStep
    ? firstStep : normalizedStep;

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
