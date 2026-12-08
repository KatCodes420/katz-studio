import { STUDIO_ASSET_USE_EVENT, fetchStudioAssetFile, type StudioAssetUseRequest } from "../studioAssetEvents";
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { AudioLines, Circle, Minus, Play, Plus, RotateCcw, Square, Volume2, Undo2, Redo2 } from "lucide-react";
import "./MusicStudio.css";
import { createWavBlob, downloadAudio, encodeFlac } from "../music/export";
import { createStoredZip } from "../music/zip";
import {
  MUSIC_BARS,
  MUSIC_STEPS as STEPS,
  MUSIC_TRACKS as TRACKS,
  clampMusicBpm,
  clampMusicMasterVolume,
  clampMusicSwing,
  copyMusicBarGroup,
  pasteMusicBarGroup,
  duplicateMusicBarGroup,
  clearMusicBarGroup,
  createDefaultMusicPattern,
  createEmptyMusicPattern,
  createMusicStemMixer,
  getMusicNoteFrequency,
  getMusicNotesForStep,
  getMusicArrangementPlaybackStep,
  getMusicAutomationValue,
  upsertMusicAutomationPoint,
  getMusicSampleSliceBounds,
  getMusicStepDuration,
  getMusicStepTime,
  getMusicTapBpm,
  getMusicTracksForStep,
  parseMusicProject,
  toggleMusicBar,
  toggleMusicNote,
  toggleMusicStep,
  updateMusicNote,
  type MusicNote,
  type MusicDrumSampleSettings,
  type MusicMixer,
  type MusicMixerTrack,
  type MusicAutomation,
  type MusicProject as Project,
  type MusicTrack as Track,
} from "../music/model";
import {
  parseMusicStudioPreferences,
  type MusicStudioPreferences,
  type MusicAudioLatencyMode,
  type MusicExportSampleRate,
} from "../music/preferences";

const STORAGE_KEY = "katz-studio.music-project.v1";
const PREFERENCES_STORAGE_KEY = "katz-studio.music-studio-preferences.v1";
function loadProject(): Project {
  try {
    return parseMusicProject(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return parseMusicProject(null);
  }
}

function loadStudioPreferences(): MusicStudioPreferences {
  try {
    return parseMusicStudioPreferences(
      window.localStorage.getItem(PREFERENCES_STORAGE_KEY),
    );
  } catch {
    return parseMusicStudioPreferences(null);
  }
}

function makeNoise(context: BaseAudioContext): AudioBuffer {
  const length = Math.floor(context.sampleRate * 0.5);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) samples[i] = Math.random() * 2 - 1;
  return buffer;
}

type MixerNodes = {
  channels: Record<MusicMixerTrack, {
    gain: GainNode;
    pan: StereoPannerNode;
    analyser: AnalyserNode;
  }>;
  delay: DelayNode;
  delayFeedback: GainNode;
  delayWet: GainNode;
  reverb: ConvolverNode;
  reverbWet: GainNode;
  master: GainNode;
  masterAnalyser: AnalyserNode;
};

const MIXER_TRACKS: MusicMixerTrack[] = ["kick", "snare", "hat", "melody"];

function createReverbImpulse(context: BaseAudioContext): AudioBuffer {
  const length = Math.floor(context.sampleRate * 1.8);
  const buffer = context.createBuffer(2, length, context.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2.5);
    }
  }
  return buffer;
}

function createMixerNodes(context: BaseAudioContext): MixerNodes {
  const master = context.createGain();
  const masterAnalyser = context.createAnalyser();
  masterAnalyser.fftSize = 256;
  masterAnalyser.smoothingTimeConstant = 0.82;
  master.connect(masterAnalyser);
  masterAnalyser.connect(context.destination);
  const delay = context.createDelay(1.5);
  const delayFeedback = context.createGain();
  const delayWet = context.createGain();
  delay.connect(delayFeedback);
  delayFeedback.connect(delay);
  delay.connect(delayWet);
  delayWet.connect(master);

  const reverb = context.createConvolver();
  const reverbWet = context.createGain();
  reverb.buffer = createReverbImpulse(context);
  reverb.connect(reverbWet);
  reverbWet.connect(master);

  const channel = () => {
    const gain = context.createGain();
    const pan = context.createStereoPanner();
    const analyser = context.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.82;
    gain.connect(pan);
    pan.connect(analyser);
    analyser.connect(master);
    pan.connect(delay);
    pan.connect(reverb);
    return { gain, pan, analyser };
  };

  return {
    channels: { kick: channel(), snare: channel(), hat: channel(), melody: channel() },
    delay, delayFeedback, delayWet, reverb, reverbWet, master, masterAnalyser,
  };
}

function applyMasterVolumeSettings(nodes: MixerNodes, volume: number) {
  const now = nodes.master.context.currentTime;
  nodes.master.gain.setTargetAtTime(clampMusicMasterVolume(volume), now, 0.015);
}

function applyMixerSettings(nodes: MixerNodes, mixer: MusicMixer) {
  const hasSolo = MIXER_TRACKS.some((track) => mixer[track].solo);
  for (const track of MIXER_TRACKS) {
    const settings = mixer[track];
    const node = nodes.channels[track];
    const now = node.gain.context.currentTime;
    const audible = !settings.muted && (!hasSolo || settings.solo);
    node.gain.gain.setTargetAtTime(audible ? settings.volume : 0, now, 0.015);
    node.pan.pan.setTargetAtTime(settings.pan, now, 0.015);
  }
}

function applyMusicAutomationAtTime(
  nodes: MixerNodes,
  mixer: MusicMixer,
  automation: MusicAutomation,
  step: number,
  time: number,
) {
  const hasSolo = MIXER_TRACKS.some((track) => mixer[track].solo);
  for (const track of MIXER_TRACKS) {
    const settings = mixer[track];
    const channel = automation[track];
    const audible = !settings.muted && (!hasSolo || settings.solo);
    const volume = getMusicAutomationValue(channel.volume, step, settings.volume);
    const pan = getMusicAutomationValue(channel.pan, step, settings.pan);
    nodes.channels[track].gain.gain.setTargetAtTime(
      audible ? volume : 0, time, 0.015,
    );
    nodes.channels[track].pan.pan.setTargetAtTime(pan, time, 0.015);
  }
}

function applyEffectsSettings(nodes: MixerNodes, effects: Project["effects"]) {
  const now = nodes.delay.context.currentTime;
  nodes.delay.delayTime.setTargetAtTime(effects.delayTime, now, 0.02);
  nodes.delayFeedback.gain.setTargetAtTime(effects.delayFeedback, now, 0.02);
  nodes.delayWet.gain.setTargetAtTime(effects.delayMix, now, 0.02);
  nodes.reverbWet.gain.setTargetAtTime(effects.reverbMix, now, 0.02);
}

function kick(context: BaseAudioContext, time: number, output: AudioNode) {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(150, time);
  oscillator.frequency.exponentialRampToValueAtTime(45, time + 0.15);
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(0.85, time + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.28);
  oscillator.connect(gain);
  gain.connect(output);
  oscillator.start(time);
  oscillator.stop(time + 0.3);
}

function noiseHit(context: BaseAudioContext, noise: AudioBuffer, time: number, kind: "snare" | "hat", output: AudioNode) {
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  source.buffer = noise;
  filter.type = "highpass";
  filter.frequency.setValueAtTime(kind === "snare" ? 950 : 7200, time);
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(kind === "snare" ? 0.32 : 0.13, time + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + (kind === "snare" ? 0.17 : 0.055));
  source.connect(filter);
  filter.connect(gain);
  gain.connect(output);
  source.start(time);
  source.stop(time + (kind === "snare" ? 0.19 : 0.06));

  if (kind === "snare") {
    const body = context.createOscillator();
    const bodyGain = context.createGain();
    body.type = "triangle";
    body.frequency.setValueAtTime(185, time);
    bodyGain.gain.setValueAtTime(0.0001, time);
    bodyGain.gain.exponentialRampToValueAtTime(0.16, time + 0.002);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.1);
    body.connect(bodyGain);
    bodyGain.connect(output);
    body.start(time);
    body.stop(time + 0.12);
  }
}

function dataUrlToArrayBuffer(dataUrl: string): ArrayBuffer {
  const binary = atob(dataUrl.slice(dataUrl.indexOf(",") + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

type DecodedDrumSamples = Record<Track, AudioBuffer | null>;

async function decodeDrumSamples(
  context: BaseAudioContext,
  samples: Project["drumSamples"],
): Promise<DecodedDrumSamples> {
  const decoded: DecodedDrumSamples = { kick: null, snare: null, hat: null };
  for (const track of TRACKS) {
    const data = samples[track.id];
    if (!data) continue;
    try {
      decoded[track.id] = await context.decodeAudioData(dataUrlToArrayBuffer(data));
    } catch {
      decoded[track.id] = null;
    }
  }
  return decoded;
}

function createSampleSlice(
  context: BaseAudioContext,
  source: AudioBuffer,
  sliceCount: number,
  sliceIndex: number,
): AudioBuffer {
  const bounds = getMusicSampleSliceBounds(source.length, sliceCount, sliceIndex);
  if (!bounds) throw new Error("The selected sample slice is invalid.");
  const channels = Math.max(1, Math.min(2, source.numberOfChannels));
  const result = context.createBuffer(
    channels, bounds.end - bounds.start, source.sampleRate,
  );
  for (let channel = 0; channel < channels; channel += 1) {
    result.getChannelData(channel).set(
      source.getChannelData(channel).subarray(bounds.start, bounds.end),
    );
  }
  return result;
}

function playHit(
  context: BaseAudioContext,
  noise: AudioBuffer,
  track: Track,
  time: number,
  output: AudioNode,
  sample: AudioBuffer | null = null,
  settings: MusicDrumSampleSettings = { start: 0, end: 1, volume: 1 },
) {
  if (sample) {
    const source = context.createBufferSource();
    const gain = context.createGain();
    const offset = Math.min(sample.duration, sample.duration * settings.start);
    const end = Math.min(sample.duration, Math.max(offset + 0.001, sample.duration * settings.end));
    source.buffer = sample;
    gain.gain.setValueAtTime(settings.volume, time);
    source.connect(gain);
    gain.connect(output);
    source.start(time, offset, Math.max(0.001, end - offset));
    return;
  }
  if (track === "kick") kick(context, time, output);
  else noiseHit(context, noise, time, track, output);
}

function playMetronomeClick(
  context: BaseAudioContext,
  time: number,
  accent: boolean,
  output: AudioNode,
) {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(accent ? 1760 : 1320, time);
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(accent ? 0.14 : 0.085, time + 0.001);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.035);
  oscillator.connect(gain);
  gain.connect(output);
  oscillator.start(time);
  oscillator.stop(time + 0.04);
}

function playMelodyNote(context: BaseAudioContext, note: MusicNote, time: number, noteDuration: number, output: AudioNode, instrument: Project["instrument"]) {
  const oscillator = context.createOscillator();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  const duration = Math.max(0.06, noteDuration);
  const amplitude = Math.max(0.0001, (note.velocity / 127) * 0.22);

  oscillator.type = instrument.waveform;
  oscillator.frequency.setValueAtTime(getMusicNoteFrequency(note.pitch), time);
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(instrument.filterCutoff, time);
  filter.Q.setValueAtTime(instrument.resonance, time);
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(amplitude, time + 0.008);
  gain.gain.setTargetAtTime(0.0001, time + duration, 0.035);
  oscillator.connect(filter);
  filter.connect(gain);
  gain.connect(output);
  oscillator.start(time);
  oscillator.stop(time + duration + 0.14);
}


async function renderMusicProject(
  project: Project,
  preserveDuration = false,
  sampleRate: MusicExportSampleRate = 44100,
): Promise<AudioBuffer> {
  const stepDuration = getMusicStepDuration(project.bpm);
  const songDuration = MUSIC_BARS * STEPS * stepDuration + stepDuration * clampMusicSwing(project.swing) / 300;
  const context = new OfflineAudioContext(
    2, Math.ceil((songDuration + 6) * sampleRate), sampleRate
  );
  const noise = makeNoise(context);
  const nodes = createMixerNodes(context);
  const decodedSamples = await decodeDrumSamples(context, project.drumSamples);

  applyMixerSettings(nodes, project.mixer);
  applyMasterVolumeSettings(nodes, project.masterVolume);
  applyEffectsSettings(nodes, project.effects);

  for (let bar = 0; bar < MUSIC_BARS; bar++) {
    if (!project.arrangement[bar]) continue;

    for (let step = 0; step < STEPS; step++) {
      const barStartTime = bar * STEPS * stepDuration;
      const time = getMusicStepTime(barStartTime, step, project.bpm, project.swing);
      applyMusicAutomationAtTime(
        nodes, project.mixer, project.automation, bar * STEPS + step, time,
      );

      const clip = project.bars[bar] ?? { pattern: project.pattern, notes: project.notes };
      for (const track of getMusicTracksForStep(clip.pattern, step)) {
        playHit(context, noise, track, time, nodes.channels[track].gain, decodedSamples[track], project.drumSampleSettings[track]);
      }

      for (const note of getMusicNotesForStep(clip.notes, step)) {
        const noteEnd = getMusicStepTime(
          barStartTime, step + note.length, project.bpm, project.swing
        );
        playMelodyNote(
          context, note, time, noteEnd - time,
          nodes.channels.melody.gain, project.instrument
        );
      }
    }
  }

  const rendered = await context.startRendering();
  if (preserveDuration) return rendered;

  const channels = Array.from(
    { length: rendered.numberOfChannels },
    (_, index) => rendered.getChannelData(index)
  );

  let peak = 0;
  for (const channel of channels) {
    for (const sample of channel) peak = Math.max(peak, Math.abs(sample));
  }

  const threshold = Math.max(1e-7, peak * 0.0001);
  let lastAudibleSample = -1;

  for (let i = rendered.length - 1; i >= 0; i--) {
    if (channels.some((channel) => Math.abs(channel[i]) > threshold)) {
      lastAudibleSample = i;
      break;
    }
  }

  const padding = Math.floor(sampleRate * 0.25);
  const length = Math.min(
    rendered.length,
    Math.max(1, lastAudibleSample + 1 + padding)
  );

  if (length === rendered.length) return rendered;

  const trimmed = context.createBuffer(
    rendered.numberOfChannels, length, rendered.sampleRate
  );
  channels.forEach((channel, index) => {
    trimmed.copyToChannel(channel.subarray(0, length), index);
  });

  return trimmed;
}

import MusicPianoRoll from "./MusicPianoRoll";

export default function MusicStudio() {
  const [project, setProject] = useState<Project>(loadProject);
  const [preferences, setPreferences] = useState<MusicStudioPreferences>(loadStudioPreferences);
  const [selectedBar, setSelectedBar] = useState(0);
  const [selectedBars, setSelectedBars] = useState<number[]>([0]);
  const [selectionAnchor, setSelectionAnchor] = useState(0);
  const [clipClipboard, setClipClipboard] = useState<
    Array<{
      offset: number;
      clip: Project["bars"][number];
      active: boolean;
    }> | null
  >(null);
  const { bpm, swing, metronome, masterVolume, drumSamples, drumSampleSettings, arrangement, mixer, automation, instrument, effects } = project;
  const activeClip = useMemo(
    () => project.bars[selectedBar] ?? { pattern: project.pattern, notes: project.notes },
    [project.bars, selectedBar, project.pattern, project.notes],
  );
  const { pattern, notes } = activeClip;
  const [playing, setPlaying] = useState(false);
  const [loopEnabled, setLoopEnabled] = useState(false);
  const [loopStartBar, setLoopStartBar] = useState(0);
  const [loopEndBar, setLoopEndBar] = useState(MUSIC_BARS - 1);
  const [sampleSliceSource, setSampleSliceSource] = useState<AudioBuffer | null>(null);
  const [sampleSliceCount, setSampleSliceCount] = useState(4);
  const [sampleSliceIndex, setSampleSliceIndex] = useState(0);
  const [sampleSliceTarget, setSampleSliceTarget] = useState<Track>("kick");
  const [meterLevels, setMeterLevels] = useState<Record<MusicMixerTrack | "master", number>>({
    kick: 0, snare: 0, hat: 0, melody: 0, master: 0,
  });
  const [automationTrack, setAutomationTrack] = useState<MusicMixerTrack>("kick");
  const [automationParameter, setAutomationParameter] = useState<"volume" | "pan">("volume");
  const [automationStep, setAutomationStep] = useState(1);
  const [automationValue, setAutomationValue] = useState(0.8);
  const activeAutomationPoints =
    automation[automationTrack][automationParameter];
  const [playhead, setPlayhead] = useState(-1);
  const [playheadBar, setPlayheadBar] = useState(-1);
  const [audioError, setAudioError] = useState("");
  const [exporting, setExporting] = useState<"wav" | "flac" | "stems" | null>(null);
  const [exportError, setExportError] = useState("");
  const [recording, setRecording] = useState(false);
  const [historyAvailability, setHistoryAvailability] = useState({ canUndo: false, canRedo: false });
  const contextRef = useRef<AudioContext | null>(null);
  const noiseRef = useRef<AudioBuffer | null>(null);
  const drumSampleSettingsRef = useRef(project.drumSampleSettings);
  const drumSamplesRef = useRef<DecodedDrumSamples>({ kick: null, snare: null, hat: null });
  const mixerNodesRef = useRef<MixerNodes | null>(null);
  const mixerRef = useRef(mixer);
  const automationRef = useRef(automation);
  const effectsRef = useRef(effects);
  const bpmRef = useRef(bpm);
  const tapTimesRef = useRef<number[]>([]);
  const swingRef = useRef(swing);
  const metronomeRef = useRef(metronome);
  const barsRef = useRef(project.bars);
  const instrumentRef = useRef(instrument);
  const arrangementRef = useRef(arrangement);
  const loopSettingsRef = useRef({
    enabled: false, start: 0, end: MUSIC_BARS - 1,
  });
  const uiTimersRef = useRef(new Set<number>());
  const projectFileInputRef = useRef<HTMLInputElement | null>(null);
  const midiFileInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordDestinationRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const projectHistoryRef = useRef<Project[]>([project]);
  const historyIndexRef = useRef(0);

  const commitProject = useCallback((updater: (current: Project) => Project) => {
    const current = projectHistoryRef.current[historyIndexRef.current];
    if (!current) return;
    const next = updater(current);
    if (next === current) return;

    const history = projectHistoryRef.current.slice(0, historyIndexRef.current + 1);
    history.push(next);
    if (history.length > 101) history.shift();

    projectHistoryRef.current = history;
    historyIndexRef.current = history.length - 1;
    setProject(next);
    setHistoryAvailability({
      canUndo: historyIndexRef.current > 0,
      canRedo: historyIndexRef.current < projectHistoryRef.current.length - 1,
    });
  }, []);

  const undoProject = useCallback(() => {
    if (historyIndexRef.current <= 0) return;
    historyIndexRef.current -= 1;
    setProject(projectHistoryRef.current[historyIndexRef.current]);
    setHistoryAvailability({
      canUndo: historyIndexRef.current > 0,
      canRedo: historyIndexRef.current < projectHistoryRef.current.length - 1,
    });
  }, []);

  const redoProject = useCallback(() => {
    if (historyIndexRef.current >= projectHistoryRef.current.length - 1) return;
    historyIndexRef.current += 1;
    setProject(projectHistoryRef.current[historyIndexRef.current]);
    setHistoryAvailability({
      canUndo: historyIndexRef.current > 0,
      canRedo: historyIndexRef.current < projectHistoryRef.current.length - 1,
    });
  }, []);

  const { canUndo, canRedo } = historyAvailability;
  useEffect(() => {
    const handleHistoryShortcut = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;

      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
      ) return;

      const key = event.key.toLowerCase();
      if (key === "z") {
        event.preventDefault();
        if (recording || exporting) return;
        if (event.shiftKey) redoProject();
        else undoProject();
      } else if (key === "y") {
        event.preventDefault();
        if (!recording && !exporting) redoProject();
      }
    };

    window.addEventListener("keydown", handleHistoryShortcut);
    return () => window.removeEventListener("keydown", handleHistoryShortcut);
  }, [undoProject, redoProject, recording, exporting]);


  useEffect(() => {
    bpmRef.current = bpm;
    swingRef.current = swing;
    metronomeRef.current = metronome;
    barsRef.current = project.bars;
    instrumentRef.current = instrument;
    arrangementRef.current = arrangement;
    loopSettingsRef.current = {
      enabled: loopEnabled, start: loopStartBar, end: loopEndBar,
    };
  }, [
    bpm, swing, metronome, project.bars, arrangement, instrument,
    loopEnabled, loopStartBar, loopEndBar,
  ]);

  useEffect(() => {
    mixerRef.current = mixer;
    if (mixerNodesRef.current) applyMixerSettings(mixerNodesRef.current, mixer);
  }, [mixer]);

  useEffect(() => {
    automationRef.current = automation;
  }, [automation]);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let lastSample = 0;
    const buffers: Record<MusicMixerTrack | "master", Float32Array<ArrayBuffer>> = {
      kick: new Float32Array(256),
      snare: new Float32Array(256),
      hat: new Float32Array(256),
      melody: new Float32Array(256),
      master: new Float32Array(256),
    };
    const readLevel = (data: Float32Array) => {
      let squareSum = 0;
      for (let i = 0; i < data.length; i += 1) squareSum += data[i] * data[i];
      const rms = Math.sqrt(squareSum / data.length);
      if (rms <= 0.001) return 0;
      const decibels = 20 * Math.log10(rms);
      return Math.max(0, Math.min(1, (decibels + 60) / 60));
    };
    const sample = (time: number) => {
      if (time - lastSample >= 50) {
        lastSample = time;
        const nodes = mixerNodesRef.current;
        if (nodes) {
          const next: Record<MusicMixerTrack | "master", number> = {
            kick: 0, snare: 0, hat: 0, melody: 0, master: 0,
          };
          for (const track of MIXER_TRACKS) {
            nodes.channels[track].analyser.getFloatTimeDomainData(buffers[track]);
            next[track] = readLevel(buffers[track]);
          }
          nodes.masterAnalyser.getFloatTimeDomainData(buffers.master);
          next.master = readLevel(buffers.master);
          setMeterLevels((current) => {
            const smoothed = {} as Record<MusicMixerTrack | "master", number>;
            let changed = false;
            for (const key of [...MIXER_TRACKS, "master"] as const) {
              smoothed[key] = next[key] >= current[key]
                ? next[key]
                : Math.max(next[key], current[key] - 0.055);
              if (Math.abs(smoothed[key] - current[key]) >= 0.008) changed = true;
            }
            return changed ? smoothed : current;
          });
        }
      }
      frame = window.requestAnimationFrame(sample);
    };
    frame = window.requestAnimationFrame(sample);
    return () => window.cancelAnimationFrame(frame);
  }, [playing]);

  useEffect(() => {
    drumSampleSettingsRef.current = drumSampleSettings;
  }, [drumSampleSettings]);

  useEffect(() => {
    const context = contextRef.current;
    if (!context || context.state === "closed") return;
    let cancelled = false;
    void decodeDrumSamples(context, drumSamples).then((decoded) => {
      if (!cancelled) drumSamplesRef.current = decoded;
    });
    return () => { cancelled = true; };
  }, [drumSamples]);

  useEffect(() => {
    if (mixerNodesRef.current) {
      applyMasterVolumeSettings(mixerNodesRef.current, masterVolume);
    }
  }, [masterVolume]);

  useEffect(() => {
    effectsRef.current = effects;
    if (mixerNodesRef.current) applyEffectsSettings(mixerNodesRef.current, effects);
  }, [effects]);

  useEffect(() => {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(project)); }
    catch { /* Local storage is optional. */ }
  }, [project]);

  useEffect(() => {
    try {
      window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(preferences));
    } catch { /* Preferences storage is optional. */ }
  }, [preferences]);

  useEffect(() => {
    const context = contextRef.current;
    if (!context || context.state === "closed") return;
    contextRef.current = null;
    noiseRef.current = null;
    mixerNodesRef.current = null;
    drumSamplesRef.current = { kick: null, snare: null, hat: null };
    void context.close().catch(() => undefined);
  }, [preferences.latencyMode]);

  const setTempo = (value: number) =>
    commitProject((current) => ({ ...current, bpm: clampMusicBpm(value) }));

  const tapTempo = () => {
    const now = performance.now();
    const previous = tapTimesRef.current;
    const lastTap = previous[previous.length - 1];

    if (lastTap !== undefined && now - lastTap > 2000) {
      tapTimesRef.current = [now];
      return;
    }
    if (lastTap !== undefined && now - lastTap < 200) return;

    const taps = [...previous, now].slice(-5);
    tapTimesRef.current = taps;
    const tappedBpm = getMusicTapBpm(taps);
    if (tappedBpm !== null) setTempo(tappedBpm);
  };

  const setSwing = (value: number) =>
    commitProject((current) => ({ ...current, swing: clampMusicSwing(value) }));

  const setMetronome = (enabled: boolean) =>
    commitProject((current) => ({ ...current, metronome: enabled }));

  const setMasterVolume = (value: number) =>
    commitProject((current) => ({
      ...current, masterVolume: clampMusicMasterVolume(value),
    }));

  const updateMixer = (track: MusicMixerTrack, patch: Partial<MusicMixer["kick"]>) =>
    commitProject((current) => ({
      ...current,
      mixer: {
        ...current.mixer,
        [track]: { ...current.mixer[track], ...patch },
      },
    }));

  const selectAutomationLane = (
    track: MusicMixerTrack,
    parameter: "volume" | "pan",
  ) => {
    setAutomationTrack(track);
    setAutomationParameter(parameter);
    setAutomationValue(getMusicAutomationValue(
      automation[track][parameter], automationStep - 1, mixer[track][parameter],
    ));
  };

  const selectAutomationStep = (step: number) => {
    const nextStep = Math.min(128, Math.max(1, Math.trunc(step) || 1));
    setAutomationStep(nextStep);
    setAutomationValue(getMusicAutomationValue(
      automation[automationTrack][automationParameter],
      nextStep - 1,
      mixer[automationTrack][automationParameter],
    ));
  };

  const addAutomationPoint = () => {
    const min = automationParameter === "volume" ? 0 : -1;
    commitProject((current) => ({
      ...current,
      automation: {
        ...current.automation,
        [automationTrack]: {
          ...current.automation[automationTrack],
          [automationParameter]: upsertMusicAutomationPoint(
            current.automation[automationTrack][automationParameter],
            automationStep - 1, automationValue, min, 1,
          ),
        },
      },
    }));
  };

  const removeAutomationPoint = () => {
    commitProject((current) => ({
      ...current,
      automation: {
        ...current.automation,
        [automationTrack]: {
          ...current.automation[automationTrack],
          [automationParameter]: current.automation[automationTrack][automationParameter]
            .filter((point) => point.step !== automationStep - 1),
        },
      },
    }));
  };

  const updateInstrument = (patch: Partial<Project["instrument"]>) =>
    commitProject((current) => ({
      ...current,
      instrument: { ...current.instrument, ...patch },
    }));

  const updateEffects = (patch: Partial<Project["effects"]>) =>
    commitProject((current) => ({
      ...current,
      effects: { ...current.effects, ...patch },
    }));

  const updateSelectedBar = (
    updater: (bar: Project["bars"][number]) => Project["bars"][number],
  ) => commitProject((current) => {
    const bars = current.bars.map((bar, index) =>
      index === selectedBar ? updater(bar) : bar
    );
    return { ...current, bars, pattern: bars[0].pattern, notes: bars[0].notes };
  });

  const selectArrangementBar = (
    index: number,
    extendRange: boolean,
    additive: boolean,
  ) => {
    setSelectedBar(index);

    if (extendRange) {
      const first = Math.min(selectionAnchor, index);
      const last = Math.max(selectionAnchor, index);
      setSelectedBars(Array.from(
        { length: last - first + 1 },
        (_, offset) => first + offset,
      ));
      return;
    }

    if (additive) {
      setSelectedBars((current) =>
        current.includes(index)
          ? current.filter((item) => item !== index)
          : [...current, index].sort((a, b) => a - b)
      );
      setSelectionAnchor(index);
      return;
    }

    setSelectedBars([index]);
    setSelectionAnchor(index);
  };

  const copySelectedClip = useCallback(() => {
    setClipClipboard(
      copyMusicBarGroup(project.bars, project.arrangement, selectedBars)
    );
  }, [project.bars, project.arrangement, selectedBars]);

  const pasteClip = useCallback(() => {
    if (!clipClipboard?.length) return;

    const targets = clipClipboard.map((item) => selectedBar + item.offset);
    if (targets.some((index) => index < 0 || index >= MUSIC_BARS)) {
      setAudioError("The copied bar group does not fit at this position.");
      return;
    }

    const labels = targets.map((index) => index + 1).join(", ");
    if (!window.confirm(`Replace the content of bar(s) ${labels}?`)) return;

    let pastedTargets: number[] = [];
    commitProject((current) => {
      const result = pasteMusicBarGroup(
        current.bars,
        current.arrangement,
        clipClipboard,
        selectedBar,
      );
      if (!result) return current;

      pastedTargets = result.targetIndices;
      return {
        ...current,
        bars: result.bars,
        arrangement: result.arrangement,
        pattern: result.bars[0].pattern,
        notes: result.bars[0].notes,
      };
    });

    if (pastedTargets.length) {
      setSelectedBars(pastedTargets);
      setSelectedBar(pastedTargets[0]);
      setSelectionAnchor(pastedTargets[0]);
      setAudioError("");
    }
  }, [clipClipboard, selectedBar, commitProject]);

  const duplicateSelectedBars = () => {
    const sourceIndices = [...new Set(selectedBars)]
      .filter((index) => Number.isInteger(index) && index >= 0 && index < MUSIC_BARS)
      .sort((a, b) => a - b);
    if (!sourceIndices.length) return;

    const first = sourceIndices[0];
    const last = sourceIndices[sourceIndices.length - 1];
    const targets = sourceIndices.map((index) => last + 1 + index - first);

    if (targets[targets.length - 1] >= MUSIC_BARS) {
      setAudioError("There is not enough room after the selected bars to duplicate this group.");
      return;
    }

    const labels = targets.map((index) => index + 1).join(", ");
    if (!window.confirm(
      `Duplicate the selected bars into bar(s) ${labels}? Existing content will be replaced.`
    )) return;

    let duplicatedTargets: number[] = [];
    commitProject((current) => {
      const result = duplicateMusicBarGroup(
        current.bars,
        current.arrangement,
        sourceIndices,
      );
      if (!result) return current;

      duplicatedTargets = result.targetIndices;
      return {
        ...current,
        bars: result.bars,
        arrangement: result.arrangement,
        pattern: result.bars[0].pattern,
        notes: result.bars[0].notes,
      };
    });

    if (duplicatedTargets.length) {
      setSelectedBars(duplicatedTargets);
      setSelectedBar(duplicatedTargets[0]);
      setSelectionAnchor(duplicatedTargets[0]);
      setAudioError("");
    }
  };

  const clearSelectedBars = () => {
    const indices = [...new Set(selectedBars)]
      .filter((index) => Number.isInteger(index) && index >= 0 && index < MUSIC_BARS);
    if (!indices.length) return;

    const labels = [...indices].sort((a, b) => a - b)
      .map((index) => index + 1).join(", ");
    if (!window.confirm(
      `Clear all drum and melody content in bar(s) ${labels}?`
    )) return;

    commitProject((current) => {
      const bars = clearMusicBarGroup(current.bars, indices);
      return {
        ...current,
        bars,
        pattern: bars[0].pattern,
        notes: bars[0].notes,
      };
    });
    setAudioError("");
  };

  useEffect(() => {
    const handleClipShortcut = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;

      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
      ) return;

      if (recording || exporting) return;

      const key = event.key.toLowerCase();
      if (key === "c") {
        event.preventDefault();
        copySelectedClip();
      } else if (key === "v" && clipClipboard) {
        event.preventDefault();
        pasteClip();
      }
    };

    window.addEventListener("keydown", handleClipShortcut);
    return () => window.removeEventListener("keydown", handleClipShortcut);
  }, [copySelectedClip, pasteClip, clipClipboard, recording, exporting]);

  const toggleStep = (track: Track, index: number) => {
    updateSelectedBar((bar) => ({
      ...bar, pattern: toggleMusicStep(bar.pattern, track, index),
    }));
  };

  const toggleNote = (pitch: number, start: number) => {
    updateSelectedBar((bar) => ({
      ...bar, notes: toggleMusicNote(bar.notes, pitch, start),
    }));
  };

  const updateNote = (
    pitch: number,
    start: number,
    patch: Partial<Pick<MusicNote, "length" | "velocity">>,
  ) => updateSelectedBar((bar) => ({
    ...bar, notes: updateMusicNote(bar.notes, pitch, start, patch),
  }));

  const replaceNotes = (notes: MusicNote[]) => updateSelectedBar((bar) => ({
    ...bar, notes,
  }));

  const start = async () => {
    try {
      let context = contextRef.current;
      if (!context || context.state === "closed") {
        context = new AudioContext({ latencyHint: preferences.latencyMode });
        contextRef.current = context;
        noiseRef.current = makeNoise(context);
        mixerNodesRef.current = createMixerNodes(context);
      }
      if (!mixerNodesRef.current) mixerNodesRef.current = createMixerNodes(context);
      if (context.state === "suspended") await context.resume();
      drumSamplesRef.current = await decodeDrumSamples(context, project.drumSamples);
      applyMixerSettings(mixerNodesRef.current, mixerRef.current);
      applyMasterVolumeSettings(mixerNodesRef.current, masterVolume);
      applyEffectsSettings(mixerNodesRef.current, effectsRef.current);
      setAudioError("");
      setPlaying(true);
    } catch {
      setAudioError("Audio could not start. Check the system audio output and try again.");
    }
  };

  const stop = () => {
    setPlaying(false);
    const nodes = mixerNodesRef.current;
    if (nodes) {
      const now = nodes.master.context.currentTime;
      for (const track of MIXER_TRACKS) {
        nodes.channels[track].gain.gain.cancelScheduledValues(now);
        nodes.channels[track].pan.pan.cancelScheduledValues(now);
      }
      applyMixerSettings(nodes, mixerRef.current);
    }
    setMeterLevels({ kick: 0, snare: 0, hat: 0, melody: 0, master: 0 });
    setPlayhead(-1);
    setPlayheadBar(-1);
  };

  const importDrumSample = async (track: Track, file: File) => {
    try {
      const isWav = file.name.toLowerCase().endsWith(".wav") ||
        ["audio/wav", "audio/x-wav", "audio/wave"].includes(file.type);
      if (!isWav) throw new Error("Please choose a WAV audio file.");
      if (file.size === 0 || file.size > 512 * 1024) {
        throw new Error("Drum WAV files must be between 1 byte and 512 KB.");
      }

      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === "string"
          ? resolve(reader.result) : reject(new Error("Could not read WAV file."));
        reader.onerror = () => reject(new Error("Could not read WAV file."));
        reader.readAsDataURL(file);
      });

      const totalSize = Object.values(project.drumSamples).reduce(
        (total, sample) => total + (sample?.length ?? 0), 0
      ) - (project.drumSamples[track]?.length ?? 0) + dataUrl.length;
      if (totalSize > 2_200_000) {
        throw new Error("The combined drum samples exceed the project storage limit.");
      }

      const validationContext = contextRef.current ??
        new OfflineAudioContext(1, 1, 44100);
      await validationContext.decodeAudioData(dataUrlToArrayBuffer(dataUrl));

      commitProject((current) => ({
        ...current,
        drumSamples: { ...current.drumSamples, [track]: dataUrl },
      }));
      setAudioError("");
    } catch (error) {
      setAudioError(error instanceof Error ? error.message : "Could not load drum sample.");
    }
  };

  const loadDrumSample = async (
    track: Track,
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    try {
      await importDrumSample(track, file);
    } finally {
      input.value = "";
    }
  };

  const loadSampleSliceSource = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const isWav = file.name.toLowerCase().endsWith(".wav") ||
        ["audio/wav", "audio/x-wav", "audio/wave"].includes(file.type);
      if (!isWav) throw new Error("Please choose a WAV source file.");
      if (file.size === 0 || file.size > 8 * 1024 * 1024) {
        throw new Error("Slicer source WAV files must be between 1 byte and 8 MB.");
      }
      const context = contextRef.current && contextRef.current.state !== "closed"
        ? contextRef.current : new OfflineAudioContext(1, 1, 44100);
      const decoded = await context.decodeAudioData(await file.arrayBuffer());
      if (decoded.duration > 60 || decoded.length < 16) {
        throw new Error("Choose a WAV between 16 samples and 60 seconds long.");
      }
      setSampleSliceSource(decoded);
      setSampleSliceCount(4);
      setSampleSliceIndex(0);
      setAudioError("");
    } catch (error) {
      setAudioError(error instanceof Error ? error.message : "Could not decode source WAV.");
    } finally {
      input.value = "";
    }
  };

  const getCurrentSampleSlice = () => {
    if (!sampleSliceSource) return null;
    const context = contextRef.current && contextRef.current.state !== "closed"
      ? contextRef.current
      : new OfflineAudioContext(2, 1, sampleSliceSource.sampleRate);
    return createSampleSlice(
      context, sampleSliceSource, sampleSliceCount, sampleSliceIndex,
    );
  };

  const previewSampleSlice = async () => {
    try {
      if (!sampleSliceSource) return;
      let context = contextRef.current;
      if (!context || context.state === "closed") {
        context = new AudioContext({ latencyHint: preferences.latencyMode });
        contextRef.current = context;
        noiseRef.current = makeNoise(context);
        mixerNodesRef.current = createMixerNodes(context);
      }
      if (!noiseRef.current) noiseRef.current = makeNoise(context);
      if (!mixerNodesRef.current) mixerNodesRef.current = createMixerNodes(context);
      if (context.state === "suspended") await context.resume();
      applyMixerSettings(mixerNodesRef.current, mixer);
      applyMasterVolumeSettings(mixerNodesRef.current, masterVolume);
      applyEffectsSettings(mixerNodesRef.current, effects);
      const slice = createSampleSlice(
        context, sampleSliceSource, sampleSliceCount, sampleSliceIndex,
      );
      playHit(
        context, noiseRef.current, sampleSliceTarget, context.currentTime + 0.02,
        mixerNodesRef.current.channels[sampleSliceTarget].gain,
        slice, { start: 0, end: 1, volume: 1 },
      );
      setAudioError("");
    } catch (error) {
      setAudioError(error instanceof Error ? error.message : "Could not preview sample slice.");
    }
  };

  const downloadSampleSlice = () => {
    try {
      const slice = getCurrentSampleSlice();
      if (!slice) return;
      downloadAudio(createWavBlob(slice), `katz-slice-${sampleSliceIndex + 1}.wav`);
    } catch (error) {
      setAudioError(error instanceof Error ? error.message : "Could not export sample slice.");
    }
  };

  const assignSampleSlice = async () => {
    try {
      if (!sampleSliceSource) return;
      const slice = getCurrentSampleSlice();
      if (!slice) return;
      const blob = createWavBlob(slice);
      if (blob.size > 512 * 1024) {
        throw new Error("This slice exceeds the 512 KB drum sample limit. Download it instead.");
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === "string"
          ? resolve(reader.result) : reject(new Error("Could not encode WAV slice."));
        reader.onerror = () => reject(new Error("Could not encode WAV slice."));
        reader.readAsDataURL(blob);
      });
      const totalSize = Object.values(project.drumSamples).reduce(
        (total, sample) => total + (sample?.length ?? 0), 0
      ) - (project.drumSamples[sampleSliceTarget]?.length ?? 0) + dataUrl.length;
      if (totalSize > 2_200_000) {
        throw new Error("The combined drum samples exceed the project storage limit.");
      }
      commitProject((current) => ({
        ...current,
        drumSamples: { ...current.drumSamples, [sampleSliceTarget]: dataUrl },
        drumSampleSettings: {
          ...current.drumSampleSettings,
          [sampleSliceTarget]: { start: 0, end: 1, volume: 1 },
        },
      }));
      drumSamplesRef.current = {
        ...drumSamplesRef.current, [sampleSliceTarget]: slice,
      };
      setAudioError("");
    } catch (error) {
      setAudioError(error instanceof Error ? error.message : "Could not assign sample slice.");
    }
  };

  const importDrumSampleRef = useRef(importDrumSample);
  useEffect(() => {
    importDrumSampleRef.current = importDrumSample;
  });
  useEffect(() => {
    const handleSharedAsset = (event: Event) => {
      const request = (event as CustomEvent<StudioAssetUseRequest>).detail;
      if (
        !request ||
        request.workspace !== "music" ||
        request.asset.kind !== "audio" ||
        !request.track
      ) {
        return;
      }

      void fetchStudioAssetFile(request.asset)
        .then((file) => importDrumSampleRef.current(request.track!, file))
        .catch((error) => {
          setAudioError(
            error instanceof Error ? error.message : "Could not load shared drum sample."
          );
        });
    };

    window.addEventListener(STUDIO_ASSET_USE_EVENT, handleSharedAsset);
    return () => window.removeEventListener(STUDIO_ASSET_USE_EVENT, handleSharedAsset);
  }, []);

  const previewDrum = async (track: Track) => {
    try {
      let context = contextRef.current;
      if (!context || context.state === "closed") {
        context = new AudioContext({ latencyHint: preferences.latencyMode });
        contextRef.current = context;
        noiseRef.current = makeNoise(context);
        mixerNodesRef.current = createMixerNodes(context);
      }

      if (!noiseRef.current) noiseRef.current = makeNoise(context);
      if (!mixerNodesRef.current) mixerNodesRef.current = createMixerNodes(context);
      if (context.state === "suspended") await context.resume();

      applyMixerSettings(mixerNodesRef.current, mixer);
      applyMasterVolumeSettings(mixerNodesRef.current, masterVolume);
      applyEffectsSettings(mixerNodesRef.current, effects);

      let sample = drumSamplesRef.current[track];
      const sampleData = project.drumSamples[track];

      if (sampleData && !sample) {
        sample = await context.decodeAudioData(dataUrlToArrayBuffer(sampleData));
        drumSamplesRef.current = { ...drumSamplesRef.current, [track]: sample };
      }

      playHit(
        context,
        noiseRef.current,
        track,
        context.currentTime + 0.02,
        mixerNodesRef.current.channels[track].gain,
        sample,
        project.drumSampleSettings[track],
      );
      setAudioError("");
    } catch (error) {
      setAudioError(error instanceof Error ? error.message : "Could not preview drum sound.");
    }
  };

  const updateDrumSampleSettings = (
    track: Track,
    patchValues: Partial<MusicDrumSampleSettings>,
  ) => commitProject((current) => {
    const previous = current.drumSampleSettings[track];
    const next = { ...previous, ...patchValues };

    if (patchValues.start !== undefined) {
      next.start = Math.min(0.99, Math.max(0, Math.min(patchValues.start, previous.end - 0.01)));
    }
    if (patchValues.end !== undefined) {
      next.end = Math.min(1, Math.max(patchValues.end, previous.start + 0.01));
    }
    if (patchValues.volume !== undefined) {
      next.volume = Math.min(1, Math.max(0, patchValues.volume));
    }

    return {
      ...current,
      drumSampleSettings: { ...current.drumSampleSettings, [track]: next },
    };
  });

  const clearDrumSample = (track: Track) => {
    commitProject((current) => ({
      ...current,
      drumSamples: { ...current.drumSamples, [track]: null },
    }));
    setAudioError("");
  };

  const saveProjectFile = () => {
    const file = {
      format: "katz-studio-project",
      version: 1,
      ...project,
    };
    downloadAudio(
      new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }),
      "katz-studio-project.json"
    );
  };

  const loadProjectFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (
        !parsed || typeof parsed !== "object" || Array.isArray(parsed) ||
        (parsed as Record<string, unknown>).format !== "katz-studio-project" ||
        (parsed as Record<string, unknown>).version !== 1
      ) {
        throw new Error("Not a supported KatZ Studio project file.");
      }

      stop();
      const nextProject = parseMusicProject(JSON.stringify(parsed));
      projectHistoryRef.current = [nextProject];
      historyIndexRef.current = 0;
      setHistoryAvailability({ canUndo: false, canRedo: false });
      setProject(nextProject);
      setSelectedBar(0);
      setExportError("");
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "Could not load project.");
    } finally {
      input.value = "";
    }
  };

  const saveMidiFile = async () => {
    const { exportMusicMidi } = await import("../music/midi");
    const bytes = exportMusicMidi(project);
    const buffer = bytes.slice().buffer as ArrayBuffer;
    downloadAudio(
      new Blob([buffer], { type: "audio/midi" }),
      "katz-studio-pattern.mid"
    );
  };

  const loadMidiFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    try {
      const { importMusicMidi } = await import("../music/midi");
      const imported = importMusicMidi(await file.arrayBuffer());
      const nextProject: Project = {
        ...project,
        bpm: imported.bpm,
        pattern: imported.pattern,
        notes: imported.notes,
        bars: imported.bars,
        arrangement: Array.from({ length: MUSIC_BARS }, () => true),
      };

      stop();
      projectHistoryRef.current = [nextProject];
      historyIndexRef.current = 0;
      setHistoryAvailability({ canUndo: false, canRedo: false });
      setProject(nextProject);
      setExportError("");
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "Could not import MIDI file.");
    } finally {
      input.value = "";
    }
  };

  const exportAudio = async (format: "wav" | "flac") => {
    if (exporting) return;
    setExporting(format);
    setExportError("");
    try {
      const rendered = await renderMusicProject(
        project, false, preferences.exportSampleRate,
      );
      const blob = format === "wav"
        ? createWavBlob(rendered)
        : await encodeFlac(rendered);
      downloadAudio(blob, `katz-studio-mix.${format}`);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "Audio export failed.");
    } finally {
      setExporting(null);
    }
  };

  const exportAllStems = async () => {
    if (exporting || recording) return;
    setExporting("stems");
    setExportError("");
    try {
      const tracks: MusicMixerTrack[] = ["kick", "snare", "hat", "melody"];
      const entries = [];
      for (const track of tracks) {
        const stemProject = {
          ...project,
          mixer: createMusicStemMixer(project.mixer, track),
        };
        const rendered = await renderMusicProject(
          stemProject, true, preferences.exportSampleRate,
        );
        const wav = createWavBlob(rendered);
        entries.push({
          name: `${track}.wav`,
          data: new Uint8Array(await wav.arrayBuffer()),
        });
      }
      const archive = createStoredZip(entries);
      downloadAudio(
        new Blob([archive.buffer as ArrayBuffer], { type: "application/zip" }),
        "katz-studio-stems.zip",
      );
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "Stem export failed.");
    } finally {
      setExporting(null);
    }
  };

  const startRecording = async () => {
    if (recording || exporting) return;

    let destination: MediaStreamAudioDestinationNode | null = null;

    try {
      await start();

      const context = contextRef.current;
      const mixerNodes = mixerNodesRef.current;
      if (!context || context.state !== "running" || !mixerNodes) {
        throw new Error("Audio playback must be running to record.");
      }
      if (typeof MediaRecorder === "undefined") {
        throw new Error("Live recording is not supported in this environment.");
      }

      destination = context.createMediaStreamDestination();
      const captureDestination = destination;
      mixerNodes.master.connect(captureDestination);

      const mimeType = [
        "audio/webm;codecs=opus",
        "audio/ogg;codecs=opus",
      ].find((type) => MediaRecorder.isTypeSupported(type));

      const recorder = mimeType
        ? new MediaRecorder(captureDestination.stream, { mimeType })
        : new MediaRecorder(captureDestination.stream);

      const chunks: Blob[] = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };

      recorder.onstop = async () => {
        try {
          const blob = new Blob(chunks, {
            type: recorder.mimeType || mimeType || "audio/webm",
          });
          if (!blob.size) throw new Error("No audio was captured.");

          const audio = await context.decodeAudioData(await blob.arrayBuffer());
          downloadAudio(createWavBlob(audio), "katz-studio-recording.wav");
          setExportError("");
        } catch (error) {
          setExportError(error instanceof Error
            ? `Recording conversion failed: ${error.message}`
            : "Recording conversion failed.");
        } finally {
          try { mixerNodes.master.disconnect(captureDestination); } catch { /* Already disconnected. */ }
          captureDestination.stream.getTracks().forEach((track) => track.stop());
          if (recordDestinationRef.current === captureDestination) recordDestinationRef.current = null;
          if (recorderRef.current === recorder) recorderRef.current = null;
          setRecording(false);
        }
      };

      recorder.onerror = () => {
        setExportError("Live recording failed.");
        if (recorder.state === "recording") recorder.stop();
      };

      recorderRef.current = recorder;
      recordDestinationRef.current = captureDestination;
      recorder.start(250);
      setRecording(true);
      setExportError("");
    } catch (error) {
      if (destination) {
        try { mixerNodesRef.current?.master.disconnect(destination); } catch { /* Already disconnected. */ }
        destination.stream.getTracks().forEach((track) => track.stop());
      }
      setRecording(false);
      setExportError(error instanceof Error ? error.message : "Could not start recording.");
    }
  };

  const stopRecording = () => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") recorder.stop();
  };

  useEffect(() => {
    if (!playing) return;
    const context = contextRef.current;
    const noise = noiseRef.current;
    const mixerNodes = mixerNodesRef.current;
    if (!context || !noise || !mixerNodes || context.state === "closed") return;

    const uiTimers = uiTimersRef.current;
    const initialLoop = loopSettingsRef.current;
    let songStep = initialLoop.enabled ? initialLoop.start * STEPS : 0;
    let nextTime = context.currentTime + 0.05;
    const scheduleAhead = () => {
      while (nextTime < context.currentTime + 0.12) {
        const loop = loopSettingsRef.current;
        const playbackStep = getMusicArrangementPlaybackStep(
          songStep, loop.enabled, loop.start, loop.end,
        );
        songStep = playbackStep.step;
        const currentBar = Math.floor(songStep / STEPS);
        const currentStep = songStep % STEPS;
        const stepDuration = getMusicStepDuration(bpmRef.current);
        const barStartTime = nextTime - currentStep * stepDuration;
        const scheduledTime = getMusicStepTime(
          barStartTime, currentStep, bpmRef.current, swingRef.current
        );
        applyMusicAutomationAtTime(
          mixerNodes, mixerRef.current, automationRef.current,
          songStep, scheduledTime,
        );

        if (metronomeRef.current && currentStep % 4 === 0) {
          playMetronomeClick(
            context, scheduledTime, currentStep === 0, mixerNodes.master
          );
        }

        if (arrangementRef.current[currentBar]) {
          const clip = barsRef.current[currentBar];
          for (const track of getMusicTracksForStep(clip.pattern, currentStep)) {
            playHit(context, noise, track, scheduledTime, mixerNodes.channels[track].gain, drumSamplesRef.current[track], drumSampleSettingsRef.current[track]);
          }
          for (const note of getMusicNotesForStep(clip.notes, currentStep)) {
            const noteEnd = getMusicStepTime(
              barStartTime, currentStep + note.length, bpmRef.current, swingRef.current
            );
            playMelodyNote(
              context, note, scheduledTime, noteEnd - scheduledTime,
              mixerNodes.channels.melody.gain, instrumentRef.current
            );
          }
        }

        const delay = Math.max(0, (scheduledTime - context.currentTime) * 1000);
        let timer = 0;
        timer = window.setTimeout(() => {
          setPlayheadBar(currentBar);
          setPlayhead(currentStep);
          uiTimersRef.current.delete(timer);
        }, delay);
        uiTimersRef.current.add(timer);

        nextTime += stepDuration;
        const updatedLoop = loopSettingsRef.current;
        songStep = getMusicArrangementPlaybackStep(
          songStep, updatedLoop.enabled, updatedLoop.start, updatedLoop.end,
        ).nextStep;
      }
    };
    const interval = window.setInterval(scheduleAhead, 25);
    scheduleAhead();

    return () => {
      window.clearInterval(interval);
      uiTimers.forEach((timer) => window.clearTimeout(timer));
      uiTimers.clear();
    };
  }, [playing]);

  useEffect(() => {
    const uiTimers = uiTimersRef.current;
    return () => {
      uiTimers.forEach((timer) => window.clearTimeout(timer));
      uiTimers.clear();
      if (contextRef.current && contextRef.current.state !== "closed") {
        void contextRef.current.close();
      }
    };
  }, []);

  const clearPattern = () => updateSelectedBar((bar) => ({
    ...bar, pattern: createEmptyMusicPattern(),
  }));

  const resetPattern = () => updateSelectedBar((bar) => ({
    ...bar, pattern: createDefaultMusicPattern(),
  }));

  return (
    <main className="music-studio">
      <header className="music-toolbar">
        <div className="music-heading">
          <div className="music-mark"><AudioLines size={22} /></div>
          <div><span className="music-eyebrow">KATZ STUDIO / PRODUCTION</span><h1>Music Studio</h1></div>
        </div>

        <div className="music-transport">
          <button className={`music-play-button ${playing ? "is-playing" : ""}`} onClick={playing ? stop : start} type="button" aria-label={playing ? "Stop playback" : "Start playback"}>
            {playing ? <Square size={14} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
            {playing ? "Stop" : "Play"}
          </button>

          <div className="music-tempo">
            <span className="music-control-label">TEMPO</span>
            <div className="music-tempo-input">
              <button type="button" aria-label="Decrease tempo" onClick={() => setTempo(bpm - 1)} disabled={bpm <= 60}><Minus size={13} /></button>
              <input aria-label="Tempo in beats per minute" type="number" min="60" max="200" value={bpm}
                onChange={(event) => { if (event.target.value !== "" && Number.isFinite(Number(event.target.value))) setTempo(Number(event.target.value)); }}
                onBlur={() => setTempo(bpm)} />
              <button type="button" aria-label="Increase tempo" onClick={() => setTempo(bpm + 1)} disabled={bpm >= 200}><Plus size={13} /></button>
            </div>
            <button type="button" className="music-tempo-tap" onClick={tapTempo}
              title="Tap the beat; tempo averages the last four intervals">TAP TEMPO</button>
          </div>

          <div className="music-swing">
            <label className="music-control-label" htmlFor="music-swing">SWING <strong>{swing}%</strong></label>
            <input id="music-swing" type="range" min="0" max="100" step="1"
              value={swing} aria-label="Swing amount"
              onChange={(event) => setSwing(Number(event.target.value))} />
          </div>

          <div className="music-metronome">
            <span className="music-control-label">METRONOME</span>
            <button type="button" aria-pressed={metronome}
              className={metronome ? "is-enabled" : ""}
              onClick={() => setMetronome(!metronome)}>
              {metronome ? "ON" : "OFF"}
            </button>
          </div>

          <div className="music-meter"><span className="music-control-label">TIME</span><strong>4/4</strong></div>
        </div>
      </header>

      <div className="music-export-controls">
        <span className="music-control-label">EDIT</span>
        <button type="button" disabled={!canUndo || exporting !== null || recording}
          onClick={undoProject} title="Undo">
          <Undo2 size={12} /> Undo
        </button>
        <button type="button" disabled={!canRedo || exporting !== null || recording}
          onClick={redoProject} title="Redo">
          <Redo2 size={12} /> Redo
        </button>
        <span className="music-control-label">PROJECT</span>
        <button type="button" disabled={exporting !== null || recording}
          onClick={saveProjectFile}>Save Project</button>
        <button type="button" disabled={exporting !== null || recording}
          onClick={() => projectFileInputRef.current?.click()}>Load Project</button>
        <input ref={projectFileInputRef} type="file" accept=".json,application/json"
          hidden onChange={(event) => void loadProjectFile(event)} />
        <span className="music-control-label">MIDI</span>
        <button type="button" disabled={exporting !== null || recording}
          onClick={saveMidiFile}>Export MIDI</button>
        <button type="button" disabled={exporting !== null || recording}
          onClick={() => midiFileInputRef.current?.click()}>Import MIDI</button>
        <input ref={midiFileInputRef} type="file" accept=".mid,.midi,audio/midi,audio/x-midi"
          hidden onChange={(event) => void loadMidiFile(event)} />
        <span className="music-control-label">EXPORT MIX</span>
        <button type="button" disabled={exporting !== null}
          onClick={() => recording ? stopRecording() : void startRecording()}>
          {recording ? <><Square size={12} /> Stop Recording</> : <><Circle size={12} /> Record WAV</>}
        </button>
        <button type="button" disabled={exporting !== null}
          onClick={() => void exportAudio("wav")}>
          {exporting === "wav" ? "Rendering WAV..." : "Export WAV"}
        </button>
        <button type="button" disabled={exporting !== null}
          onClick={() => void exportAudio("flac")}>
          {exporting === "flac" ? "Rendering FLAC..." : "Export FLAC"}
        </button>
        <button type="button" disabled={exporting !== null || recording}
          onClick={() => void exportAllStems()}>
          {exporting === "stems" ? "Rendering Stems..." : "Export All Stems"}
        </button>
        {exportError && <span className="music-export-error" role="alert">{exportError}</span>}
      </div>

      <div className="music-content">
        <div className="music-main-column">
        <section className="music-rack">
          <div className="music-rack-header">
            <div><span className="music-eyebrow">STEP SEQUENCER</span><h2>Channel Rack</h2></div>
            <span className="music-pattern-tag"><i /> PATTERN 01</span>
          </div>

          <div className="music-step-header">
            <span>CHANNEL</span>
            <div className="music-step-numbers">
              {Array.from({ length: STEPS }, (_, i) => <span key={i}>{i % 4 === 0 ? i / 4 + 1 : ""}</span>)}
            </div>
          </div>

          <div className="music-tracks">
            {TRACKS.map((track) => {
              const sampleSettings = drumSampleSettings[track.id];
              return (
              <div className="music-track-row" key={track.id}>
                <div className="music-track-name">
                  <i className={`music-track-color color-${track.id}`} />
                  <div>
                    <strong>{track.name}</strong>
                    <small>{track.hint}</small>
                    <div className="music-sample-actions">
                      <span>{drumSamples[track.id] ? "CUSTOM WAV" : "SYNTH"}</span>
                      <button
                        type="button"
                        onClick={() => void previewDrum(track.id)}
                        title={`Preview ${track.name}`}
                      >
                        <Play size={9} /> Preview
                      </button>
                      <label htmlFor={`drum-sample-${track.id}`}>
                        {drumSamples[track.id] ? "Replace" : "Load WAV"}
                      </label>
                      {drumSamples[track.id] && (
                        <button type="button" onClick={() => clearDrumSample(track.id)}>
                          Reset
                        </button>
                      )}
                      <input
                        id={`drum-sample-${track.id}`}
                        className="music-sample-file"
                        type="file"
                        accept=".wav,audio/wav,audio/x-wav"
                        onChange={(event) => void loadDrumSample(track.id, event)}
                      />
                    </div>
                    {drumSamples[track.id] && (
                      <div className="music-sample-settings">
                        <label>
                          <span>START</span>
                          <input type="range" min="0"
                            max={Math.max(0, sampleSettings.end - 0.01)} step="0.01"
                            value={sampleSettings.start}
                            onChange={(event) => updateDrumSampleSettings(track.id, { start: Number(event.currentTarget.value) })} />
                          <output>{Math.round(sampleSettings.start * 100)}%</output>
                        </label>
                        <label>
                          <span>END</span>
                          <input type="range" min={Math.min(1, sampleSettings.start + 0.01)}
                            max="1" step="0.01" value={sampleSettings.end}
                            onChange={(event) => updateDrumSampleSettings(track.id, { end: Number(event.currentTarget.value) })} />
                          <output>{Math.round(sampleSettings.end * 100)}%</output>
                        </label>
                        <label>
                          <span>VOLUME</span>
                          <input type="range" min="0" max="1" step="0.01"
                            value={sampleSettings.volume}
                            onChange={(event) => updateDrumSampleSettings(track.id, { volume: Number(event.currentTarget.value) })} />
                          <output>{Math.round(sampleSettings.volume * 100)}%</output>
                        </label>
                      </div>
                    )}
                  </div>
                </div>
                <div className="music-steps">
                  {pattern[track.id].map((enabled, index) => (
                    <button
                      key={index}
                      type="button"
                      className={`music-step color-step-${track.id} ${enabled ? "is-on" : ""} ${playhead === index ? "is-playhead" : ""}`}
                      onClick={() => toggleStep(track.id, index)}
                      aria-label={`${track.name}, step ${index + 1}, ${enabled ? "on" : "off"}`}
                      aria-pressed={enabled}
                      title={`${track.name} · Step ${index + 1}`}
                    />
                  ))}
                </div>
              </div>
              );
            })}
          </div>

          <section className="music-slicer">
            <div className="music-slicer-heading">
              <div><span className="music-eyebrow">SAMPLE LAB</span><h3>WAV Slicer</h3></div>
              <span>{sampleSliceSource ? `${sampleSliceSource.duration.toFixed(2)}s SOURCE` : "NO SOURCE"}</span>
            </div>
            <div className="music-slicer-controls">
              <label className="music-slicer-load">
                LOAD SOURCE WAV
                <input type="file" accept=".wav,audio/wav,audio/x-wav"
                  onChange={(event) => void loadSampleSliceSource(event)} />
              </label>
              <label>
                <span>DIVISIONS</span>
                <select value={sampleSliceCount}
                  onChange={(event) => {
                    setSampleSliceCount(Number(event.currentTarget.value));
                    setSampleSliceIndex(0);
                  }}>
                  {[2, 4, 8, 16].map((count) =>
                    <option key={count} value={count}>{count} SLICES</option>)}
                </select>
              </label>
              <label>
                <span>SLICE</span>
                <select value={sampleSliceIndex}
                  onChange={(event) => setSampleSliceIndex(Number(event.currentTarget.value))}>
                  {Array.from({ length: sampleSliceCount }, (_, index) =>
                    <option key={index} value={index}>Slice {index + 1}</option>)}
                </select>
              </label>
              <label>
                <span>ASSIGN TO</span>
                <select value={sampleSliceTarget}
                  onChange={(event) => setSampleSliceTarget(event.currentTarget.value as Track)}>
                  {TRACKS.map((track) =>
                    <option key={track.id} value={track.id}>{track.name}</option>)}
                </select>
              </label>
            </div>
            <div className="music-slicer-grid">
              {Array.from({ length: sampleSliceCount }, (_, index) => (
                <button type="button" key={index}
                  className={sampleSliceIndex === index ? "is-selected" : ""}
                  aria-pressed={sampleSliceIndex === index}
                  onClick={() => setSampleSliceIndex(index)}>
                  {String(index + 1).padStart(2, "0")}
                </button>
              ))}
            </div>
            <div className="music-slicer-actions">
              <button type="button" disabled={!sampleSliceSource}
                onClick={() => void previewSampleSlice()}>Preview slice</button>
              <button type="button" disabled={!sampleSliceSource}
                onClick={downloadSampleSlice}>Download WAV</button>
              <button type="button" disabled={!sampleSliceSource}
                onClick={() => void assignSampleSlice()}>Assign to {sampleSliceTarget}</button>
            </div>
          </section>

          <div className="music-rack-footer">
            <div className="music-legend"><i /> Active step <span /> Playback position</div>
            <div className="music-pattern-actions">
              <button type="button" onClick={clearPattern}>Clear</button>
              <button type="button" onClick={resetPattern}><RotateCcw size={12} /> Reset</button>
            </div>
          </div>
        </section>

        <MusicPianoRoll
          notes={notes}
          playhead={playhead}
          onToggleNote={toggleNote}
          onUpdateNote={updateNote}
          onReplaceNotes={replaceNotes}
        />

        <section className="music-playlist">
          <div className="music-playlist-header">
            <div><span className="music-eyebrow">ARRANGEMENT</span><h2>Playlist</h2></div>
            <div className="music-loop-controls">
              <button type="button" className={`music-loop-toggle ${loopEnabled ? "is-active" : ""}`}
                aria-pressed={loopEnabled} onClick={() => setLoopEnabled((value) => !value)}>
                LOOP {loopEnabled ? "ON" : "OFF"}
              </button>
              <span>BARS {loopStartBar + 1}–{loopEndBar + 1}</span>
            </div>
            <div className="music-playlist-actions">
              <button type="button" className="music-playlist-action" onClick={copySelectedClip} disabled={!selectedBars.length} title="Copy selected bars (Ctrl/Cmd+C)">Copy {selectedBars.length > 1 ? `(${selectedBars.length})` : ""}</button>
              <button type="button" className="music-playlist-action" onClick={pasteClip} disabled={!clipClipboard?.length} title="Paste copied bar group (Ctrl/Cmd+V)">Paste group</button>
              <button type="button" className="music-playlist-action" onClick={duplicateSelectedBars} disabled={!selectedBars.length}>Duplicate group →</button>
              <button type="button" className="music-playlist-action" onClick={clearSelectedBars} disabled={!selectedBars.length}>Clear selected</button>
            </div>
          </div>
          <div className="music-playlist-grid">
            {arrangement.map((active, index) => (
              <div className="music-playlist-item" key={index}>
                <button
                  type="button"
                  className={`music-playlist-bar ${active ? "is-active" : ""} ${selectedBars.includes(index) ? "is-selected" : ""} ${selectedBars.length > 1 && selectedBars.includes(index) ? "is-multi-selected" : ""} ${selectedBar === index ? "is-editing" : ""} ${playing && playheadBar === index ? "is-playhead" : ""} ${loopEnabled && index >= loopStartBar && index <= loopEndBar ? "is-loop-range" : ""}`}
                  onClick={(event) => selectArrangementBar(index, event.shiftKey, event.ctrlKey || event.metaKey)}
                  aria-pressed={selectedBars.includes(index)}
                  aria-label={`Select bar ${index + 1}. Shift-click to select a range; Control or Command-click to add or remove a bar.`}
                >
                  <span>BAR {String(index + 1).padStart(2, "0")}</span>
                  <strong>{selectedBar === index ? "Editing" : selectedBars.includes(index) ? "Selected" : `Clip ${String(index + 1).padStart(2, "0")}`}</strong>
                </button>
                <div className="music-playlist-loop-markers">
                  <button type="button" className={loopStartBar === index ? "is-active" : ""}
                    aria-pressed={loopStartBar === index}
                    onClick={() => {
                      setLoopStartBar(index);
                      setLoopEndBar((current) => Math.max(current, index));
                    }}>IN</button>
                  <button type="button" className={loopEndBar === index ? "is-active" : ""}
                    aria-pressed={loopEndBar === index}
                    onClick={() => {
                      setLoopEndBar(index);
                      setLoopStartBar((current) => Math.min(current, index));
                    }}>OUT</button>
                </div>
                <button
                  type="button"
                  className={`music-playlist-mute ${active ? "" : "is-muted"}`}
                  onClick={() => commitProject((current) => ({
                    ...current,
                    arrangement: toggleMusicBar(current.arrangement, index),
                  }))}
                  aria-pressed={!active}
                  aria-label={`${active ? "Mute" : "Unmute"} bar ${index + 1}`}
                >
                  {active ? "Mute" : "Muted"}
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="music-control-panel">
          <div className="music-playlist-header">
            <div><span className="music-eyebrow">SOUND DESIGN</span><h2>Instrument</h2></div>
            <span className="music-playlist-count">MELODY SYNTH</span>
          </div>
          <div className="music-control-grid">
            <label className="music-control-field">
              <span>WAVEFORM</span>
              <select value={instrument.waveform}
                onChange={(event) => updateInstrument({ waveform: event.currentTarget.value as Project["instrument"]["waveform"] })}>
                <option value="sine">Sine</option>
                <option value="triangle">Triangle</option>
                <option value="square">Square</option>
                <option value="sawtooth">Sawtooth</option>
              </select>
            </label>
            <label className="music-control-field">
              <span>FILTER CUTOFF <output>{instrument.filterCutoff} Hz</output></span>
              <input type="range" min="100" max="12000" step="50"
                value={instrument.filterCutoff}
                onChange={(event) => updateInstrument({ filterCutoff: Number(event.currentTarget.value) })} />
            </label>
            <label className="music-control-field">
              <span>RESONANCE <output>{instrument.resonance.toFixed(1)}</output></span>
              <input type="range" min="0.1" max="12" step="0.1"
                value={instrument.resonance}
                onChange={(event) => updateInstrument({ resonance: Number(event.currentTarget.value) })} />
            </label>
          </div>
        </section>

        <section className="music-control-panel">
          <div className="music-playlist-header">
            <div><span className="music-eyebrow">AUDIO PROCESSING</span><h2>Effects</h2></div>
            <span className="music-playlist-count">GLOBAL BUS</span>
          </div>
          <div className="music-control-grid">
            <label className="music-control-field">
              <span>DELAY MIX <output>{Math.round(effects.delayMix * 100)}%</output></span>
              <input type="range" min="0" max="1" step="0.01" value={effects.delayMix}
                onChange={(event) => updateEffects({ delayMix: Number(event.currentTarget.value) })} />
            </label>
            <label className="music-control-field">
              <span>DELAY TIME <output>{Math.round(effects.delayTime * 1000)} ms</output></span>
              <input type="range" min="0.05" max="1" step="0.01" value={effects.delayTime}
                onChange={(event) => updateEffects({ delayTime: Number(event.currentTarget.value) })} />
            </label>
            <label className="music-control-field">
              <span>FEEDBACK <output>{Math.round(effects.delayFeedback * 100)}%</output></span>
              <input type="range" min="0" max="0.85" step="0.01" value={effects.delayFeedback}
                onChange={(event) => updateEffects({ delayFeedback: Number(event.currentTarget.value) })} />
            </label>
            <label className="music-control-field">
              <span>REVERB MIX <output>{Math.round(effects.reverbMix * 100)}%</output></span>
              <input type="range" min="0" max="1" step="0.01" value={effects.reverbMix}
                onChange={(event) => updateEffects({ reverbMix: Number(event.currentTarget.value) })} />
            </label>
          </div>
        </section>

        <section className="music-mixer">
          <div className="music-playlist-header">
            <div><span className="music-eyebrow">AUDIO CONTROL</span><h2>Mixer</h2></div>
            <span className="music-playlist-count">4 CHANNELS</span>
          </div>
          <div className="music-master-volume">
            <div className="music-master-heading">
              <label htmlFor="music-master-volume">MASTER VOLUME</label>
              <strong>{Math.round(masterVolume * 100)}%</strong>
            </div>
            <input id="music-master-volume" type="range" min="0" max="1" step="0.01"
              value={masterVolume} aria-label="Master volume"
              onChange={(event) => setMasterVolume(Number(event.currentTarget.value))} />
            <div className="music-meter music-meter-master" role="meter"
              aria-label="Master output level" aria-valuemin={0} aria-valuemax={100}
              aria-valuenow={Math.round(meterLevels.master * 100)}>
              <div className="music-meter-fill"
                style={{ width: `${Math.round(meterLevels.master * 100)}%` }} />
            </div>
            <span className="music-meter-caption">OUTPUT LEVEL</span>
          </div>
          <div className="music-mixer-grid">
            {MIXER_TRACKS.map((track) => {
              const settings = mixer[track];
              return (
                <div className="music-mixer-channel" key={track}>
                  <div className="music-mixer-channel-title">
                    <strong>{track === "hat" ? "Closed Hat" : track[0].toUpperCase() + track.slice(1)}</strong>
                    <span>{Math.round(settings.volume * 100)}%</span>
                  </div>
                  <div className="music-meter" role="meter"
                    aria-label={`${track} signal level`} aria-valuemin={0} aria-valuemax={100}
                    aria-valuenow={Math.round(meterLevels[track] * 100)}>
                    <div className="music-meter-fill"
                      style={{ width: `${Math.round(meterLevels[track] * 100)}%` }} />
                  </div>
                  <label className="music-mixer-control">
                    <span>VOLUME</span>
                    <input type="range" min="0" max="1" step="0.01"
                      value={settings.volume}
                      onChange={(event) => updateMixer(track, { volume: Number(event.currentTarget.value) })}
                    />
                  </label>
                  <label className="music-mixer-control">
                    <span>PAN</span>
                    <input type="range" min="-1" max="1" step="0.01"
                      value={settings.pan}
                      onChange={(event) => updateMixer(track, { pan: Number(event.currentTarget.value) })}
                    />
                  </label>
                  <div className="music-mixer-buttons">
                    <button type="button" className={settings.muted ? "is-active" : ""}
                      aria-pressed={settings.muted}
                      onClick={() => updateMixer(track, { muted: !settings.muted })}>MUTE</button>
                    <button type="button" className={settings.solo ? "is-active" : ""}
                      aria-pressed={settings.solo}
                      onClick={() => updateMixer(track, { solo: !settings.solo })}>SOLO</button>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="music-automation">
            <div className="music-automation-heading">
              <strong>TRACK AUTOMATION</strong>
              <span>8-BAR TIMELINE · 128 STEPS</span>
            </div>
            <div className="music-automation-controls">
              <label>
                <span>TRACK</span>
                <select value={automationTrack}
                  onChange={(event) => selectAutomationLane(
                    event.currentTarget.value as MusicMixerTrack,
                    automationParameter,
                  )}>
                  <option value="kick">Kick</option>
                  <option value="snare">Snare</option>
                  <option value="hat">Closed Hat</option>
                  <option value="melody">Melody</option>
                </select>
              </label>
              <label>
                <span>PARAMETER</span>
                <select value={automationParameter}
                  onChange={(event) => selectAutomationLane(
                    automationTrack,
                    event.currentTarget.value as "volume" | "pan",
                  )}>
                  <option value="volume">Volume</option>
                  <option value="pan">Pan</option>
                </select>
              </label>
              <label>
                <span>POSITION <output>
                  BAR {Math.floor((automationStep - 1) / STEPS) + 1}
                  · STEP {(automationStep - 1) % STEPS + 1}
                </output></span>
                <input type="range" min="1" max="128" step="1"
                  value={automationStep}
                  onChange={(event) => selectAutomationStep(Number(event.currentTarget.value))} />
              </label>
              <label>
                <span>VALUE <output>
                  {automationParameter === "volume"
                    ? `${Math.round(automationValue * 100)}%`
                    : automationValue.toFixed(2)}
                </output></span>
                <input type="range"
                  min={automationParameter === "volume" ? 0 : -1}
                  max="1" step="0.01" value={automationValue}
                  onChange={(event) => setAutomationValue(Number(event.currentTarget.value))} />
              </label>
            </div>
            <div className="music-automation-actions">
              <button type="button" onClick={addAutomationPoint}>Set / Update Point</button>
              <button type="button"
                disabled={!activeAutomationPoints.some((point) => point.step === automationStep - 1)}
                onClick={removeAutomationPoint}>Remove Point</button>
              <span>{activeAutomationPoints.length} POINTS</span>
            </div>
            <div className={`music-automation-lane ${automationParameter === "pan" ? "is-pan" : ""}`}
              role="group" aria-label={`${automationTrack} ${automationParameter} automation points`}>
              {activeAutomationPoints.length === 0 && (
                <span className="music-automation-empty">No points yet — choose a position and set a point</span>
              )}
              {activeAutomationPoints.map((point) => (
                <button type="button" key={point.step}
                  className={`music-automation-point ${point.step === automationStep - 1 ? "is-selected" : ""}`}
                  style={{
                    left: `${point.step / 127 * 100}%`,
                    bottom: `${(automationParameter === "volume"
                      ? point.value : (point.value + 1) / 2) * 100}%`,
                  }}
                  title={`Step ${point.step + 1}: ${point.value.toFixed(2)}`}
                  aria-label={`Select automation point at step ${point.step + 1}`}
                  aria-pressed={point.step === automationStep - 1}
                  onClick={() => {
                    selectAutomationStep(point.step + 1);
                    setAutomationValue(point.value);
                  }}
                />
              ))}
              <span className="music-automation-midline" />
            </div>
            <p className="music-automation-hint">
              Click a point to edit it. Values interpolate smoothly between points;
              before the first and after the last point, the nearest value is held.
            </p>
          </div>
        </section>
        </div>

        <aside className="music-sidebar">
          <section className="music-side-section">
            <span className="music-eyebrow">PROJECT</span>
            <h2>Untitled beat</h2>
            <p>Each Playlist bar has its own drum and melody clip. Select a bar to edit it.</p>
            <div className="music-stats">
              <div><small>LENGTH</small><strong>8 BARS</strong></div>
              <div><small>METER</small><strong>4 / 4</strong></div>
            </div>
          </section>

          <section className="music-side-section">
            <span className="music-eyebrow">SOUND ENGINE</span>
            <div className="music-synth-label"><Volume2 size={15} /><strong>Built-in drum synth</strong></div>
            <p>Kick, snare, hi-hat and a melodic synth are generated in real time. No external samples are required.</p>
          </section>

          <section className="music-side-section music-settings">
            <span className="music-eyebrow">PREFERENCES</span>
            <h2>Settings</h2>
            <label className="music-settings-field">
              <span>PLAYBACK LATENCY</span>
              <select value={preferences.latencyMode}
                disabled={playing}
                onChange={(event) => {
                  const latencyMode = event.currentTarget.value as MusicAudioLatencyMode;
                  setPreferences((current) => ({ ...current, latencyMode }));
                }}>
                <option value="interactive">Interactive — lowest latency</option>
                <option value="balanced">Balanced</option>
                <option value="playback">Playback — relaxed latency</option>
              </select>
            </label>
            <label className="music-settings-field">
              <span>EXPORT SAMPLE RATE</span>
              <select value={preferences.exportSampleRate}
                onChange={(event) => {
                  const exportSampleRate =
                    Number(event.currentTarget.value) as MusicExportSampleRate;
                  setPreferences((current) => ({ ...current, exportSampleRate }));
                }}>
                <option value="44100">44.1 kHz</option>
                <option value="48000">48 kHz</option>
              </select>
            </label>
            <small className="music-settings-note">
              Applies to rendered WAV, FLAC and stems. Live recording uses the audio device's sample rate.
            </small>
            <div className="music-settings-autosave">
              <strong>PROJECT AUTOSAVE · ON</strong>
              <p>Changes are saved to this browser automatically. Preferences are stored separately from your project.</p>
            </div>
          </section>

          <section className="music-side-section music-modules">
            <span className="music-eyebrow">WORKSPACE MODULES</span>
            <div><i>01</i><strong>Step Sequencer</strong><em>Ready</em></div>
            <div><i>02</i><strong>Piano Roll</strong><em>Ready</em></div>
            <div><i>03</i><strong>Playlist</strong><em>Ready</em></div>
            <div><i>04</i><strong>Mixer</strong><em>Ready</em></div>
          </section>
        </aside>
      </div>

      <footer className="music-statusbar">
        <span className="music-engine-state"><i className={playing ? "is-running" : ""} />{playing ? "Audio engine running" : "Audio engine ready"}</span>
        <span>{bpm} BPM <b>·</b> 4/4 <b>·</b> 8 bars <b>·</b> 16 steps <b>·</b> {notes.length} notes</span>
        {audioError && <span className="music-error" role="alert">{audioError}</span>}
      </footer>
    </main>
  );
}
