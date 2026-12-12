import {useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent} from "react";
import { AudioLines, Circle, Minus, Play, Plus, RotateCcw, Square, Volume2, Undo2, Redo2 } from "lucide-react";
import "./MusicStudio.css";
import { Vst3Panel, type Vst3SavedState } from "./Vst3Panel";
import { MusicLevelMeters } from "./MusicLevelMeters";
import { createWavBlob, downloadAudio, encodeFlac } from "../music/export";
import { createStoredZip } from "../music/zip";
import {
  MAX_MUSIC_BARS,
  MAX_MUSIC_AUDIO_ASSETS,
  MAX_MUSIC_AUDIO_CLIPS,
  MUSIC_STEPS as STEPS,
  MUSIC_TRACKS as TRACKS,
  appendMusicBar,
  clampMusicBpm,
  clampMusicMasterVolume,
  clampMusicSwing,
  cloneMusicBar,
  copyMusicBarGroup,
  pasteMusicBarGroup,
  duplicateMusicBarGroup,
  clearMusicBarGroup,
  createDefaultMusicPattern,
  createMusicStemMixer,
  createEmptyMusicPattern,
  getMusicNoteFrequency,
  MUSIC_BUILT_IN_PRESETS,
  getMusicAutomationValue,
  getMusicArrangementPlaybackStep,
  getMusicNotesForStep,
  getMusicStepDuration,
  getMusicStepTime,
  moveMusicAudioClip,
  trimMusicAudioClip,
  splitMusicAudioClip,
  setMusicAudioClipGain,
  setMusicAudioClipFades,
  setMusicAudioClipTempoSync,
  setMusicAudioClipSourceBpm,
  getMusicTapBpm,
  getMusicTracksForStep,
  getMusicSampleSliceBounds,
  parseMusicProject,
  removeMusicBarAt,
  toggleMusicBar,
  toggleMusicNote,
  moveMusicNote,
  placeMusicNoteGroup,
  quantizeMusicNote,
  toggleMusicStep,
  updateMusicNote,
  type MusicAudioAsset,
  type MusicAudioClip,
  type MusicNote,
  type MusicBarClipboardItem,
  createVst3AutomationTarget,
  type MusicAutomationLane,
  type MusicAutomationPoint,
  type MusicAutomationTarget,
  type MusicDrumSampleSettings,
  type MusicMixer,
  type MusicMixerTrack,
  type MusicProject as Project,
  type MusicTrack as Track,
} from "../music/model";
import {
  createMusicAudioAssetStore,
  MUSIC_AUDIO_ASSET_MAX_BYTES,
  MUSIC_AUDIO_ASSET_MAX_DURATION_SECONDS,
} from "../music/audioAssets";
import { recordMusicAutomationValue } from "../music/automationRecording";
import {
  clearMusicAudioClipBuffers,
  createMusicAudioClipGainEnvelope,
  getMusicAudioClipTempoRatio,
  isMusicAudioClipTempoRatioSupported,
} from "../music/audioClipPlayback";
import {
  createMusicAudioClipTempoSyncedBuffer,
  getMusicAudioClipTempoCacheKey,
} from "../music/audioTimeStretch";
import { createMusicAudioClipRenderEnvelope, getMusicAudioClipRenderWindow } from "../music/audioClipRender";
import { limitMusicStereoSamples } from "../music/masterLimiter";
import { createMusicVoicePlan } from "../music/synth";
import {
  getMusicAudioLatencyMetrics,
  summarizeMusicSchedulerSamples,
  MUSIC_PERFORMANCE_REPORT_INTERVAL_MS,
  MUSIC_SCHEDULER_INTERVAL_MS,
  MUSIC_SCHEDULER_LOOKAHEAD_SECONDS,
  type MusicAudioPerformanceSnapshot,
} from "../music/performance";
import {
  parseMusicStudioPreferences,
  type MusicStudioPreferences,
} from "../music/preferences";
import { STUDIO_COMMAND_EVENT, type StudioCommandRequest } from "../shortcuts/registry";
import { selectRange, toggleSelection } from "../shared/selection";
import { appendIndexedHistory, stepIndexedHistory } from "../shared/history";
import { loadRecoverySnapshot, saveRecoverySnapshot } from "../storage/recovery";
import { isRecoveryNewer } from "../storage/recoveryModel";

import {
  STUDIO_ASSET_USE_EVENT,
  fetchStudioAssetFile,
  type StudioAssetUseRequest,
} from "../studioAssetEvents";

const PREFERENCES_STORAGE_KEY = "katz-studio.music-studio-preferences.v1";
const STORAGE_KEY = "katz-studio.music-project.v1";
const RECOVERY_KEY = "katz-studio.music-project.recovery.v1";
const SESSION_KEY = "katz-studio.music-project.session.v1";
const PRIMARY_SAVED_AT_KEY = "katz-studio.music-project.saved-at.v1";

type MusicRecoveryPayload = {
  project: Project;
  vst3States: Vst3SavedState[];
};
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

function parseSavedVst3States(value: unknown): Vst3SavedState[] {
  const entries = value == null ? [] : Array.isArray(value) ? value : [value];
  if (entries.length > 16) return [];

  const states: Vst3SavedState[] = [];
  let total = 0;

  for (const item of entries) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const state = item as Record<string, unknown>;
    const valid = (v: unknown): v is string =>
      typeof v === "string" && v.length > 0 && v.length <= 90000000 &&
      (v === "-" || (v.length % 4 === 0 && /^[A-Za-z0-9+/]*={0,2}$/.test(v)));

    if (state.version !== 1 || typeof state.classId !== "string" ||
        !state.classId || !valid(state.component) || !valid(state.controller) ||
        states.some(saved => saved.classId === state.classId)) return [];

    total += state.component.length + state.controller.length;
    if (total > 90000000) return [];

    states.push({
      version: 1,
      classId: state.classId,
      component: state.component,
      controller: state.controller,
    });
  }
  return states;
}

function loadVst3ProjectStates(): Vst3SavedState[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return [];
    const record = parsed as Record<string, unknown>;
    return parseSavedVst3States(record.vst3States ?? record.vst3);
  } catch {
    return [];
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
    delaySend: GainNode;
    reverbSend: GainNode;
    analyser: AnalyserNode;
    masterSend: GainNode;
  }>;
  delay: DelayNode;
  delayFeedback: GainNode;
  delayWet: GainNode;
  reverb: ConvolverNode;
  reverbWet: GainNode;
  eqLow: BiquadFilterNode;
  eqMid: BiquadFilterNode;
  eqHigh: BiquadFilterNode;
  compressor: DynamicsCompressorNode;
  vst3Input: GainNode;
  vst3Output: GainNode;
  vst3Worklet: AudioWorkletNode | null;
  vst3WorkletPromise: Promise<void> | null;
  vst3Enabled: boolean;
  vst3Instrument: boolean;
  vst3InputBuses: Vst3InputBus[];
  vst3SidechainSources: Set<AnalyserNode>;
  masterLimiterInput: GainNode;
  masterLimiterOutput: GainNode;
  masterLimiterWorklet: AudioWorkletNode | null;
  masterLimiterWorkletPromise: Promise<void> | null;
  master: GainNode;
  masterAnalyser: AnalyserNode;
};

type MusicMeterSources = {
  channels: Record<MusicMixerTrack, AnalyserNode>;
  master: AnalyserNode;
};

const INSTRUMENT_MIXER_TRACKS: MusicMixerTrack[] = [
  "kick", "snare", "hat", "melody",
];
const MIXER_TRACKS: MusicMixerTrack[] = [
  ...INSTRUMENT_MIXER_TRACKS, "audioClips",
];

const AUTOMATION_TARGETS: {
  value: MusicAutomationTarget;
  label: string;
  min: number;
  max: number;
}[] = [
  { value: "masterVolume", label: "Master Volume", min: 0, max: 1 },
  { value: "kickVolume", label: "Kick Volume", min: 0, max: 1 },
  { value: "snareVolume", label: "Snare Volume", min: 0, max: 1 },
  { value: "hatVolume", label: "Closed Hat Volume", min: 0, max: 1 },
  { value: "melodyVolume", label: "Melody Volume", min: 0, max: 1 },
  { value: "audioClipsVolume", label: "Audio Clips Volume", min: 0, max: 1 },
  { value: "kickPan", label: "Kick Pan", min: -1, max: 1 },
  { value: "snarePan", label: "Snare Pan", min: -1, max: 1 },
  { value: "hatPan", label: "Closed Hat Pan", min: -1, max: 1 },
  { value: "melodyPan", label: "Melody Pan", min: -1, max: 1 },
  { value: "audioClipsPan", label: "Audio Clips Pan", min: -1, max: 1 },
  { value: "filterCutoff", label: "Synth Filter Cutoff", min: 100, max: 12000 },
];

type MusicStarterTemplate = {
  id: string;
  name: string;
  bpm: number;
  kick: number[];
  snare: number[];
  hat: number[];
  notes: MusicNote[];
  waveform: Project["instrument"]["waveform"];
  filterCutoff: number;
};

const MUSIC_STARTER_TEMPLATES: MusicStarterTemplate[] = [
  {
    id: "hip-hop", name: "Hip-Hop", bpm: 92,
    kick: [0, 7, 10], snare: [4, 12],
    hat: [0, 2, 4, 6, 8, 10, 12, 14],
    notes: [
      { pitch: 60, start: 0, length: 3, velocity: 92 },
      { pitch: 67, start: 8, length: 2, velocity: 78 },
      { pitch: 70, start: 11, length: 1, velocity: 84 },
      { pitch: 67, start: 14, length: 2, velocity: 76 },
    ],
    waveform: "triangle", filterCutoff: 4200,
  },
  {
    id: "trap", name: "Trap", bpm: 140,
    kick: [0, 6, 10, 14], snare: [4, 12],
    hat: [0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15],
    notes: [
      { pitch: 60, start: 0, length: 1, velocity: 100 },
      { pitch: 63, start: 6, length: 1, velocity: 84 },
      { pitch: 67, start: 10, length: 1, velocity: 92 },
      { pitch: 70, start: 14, length: 2, velocity: 86 },
    ],
    waveform: "square", filterCutoff: 1600,
  },
  {
    id: "house", name: "House", bpm: 124,
    kick: [0, 4, 8, 12], snare: [4, 12],
    hat: [2, 6, 10, 14],
    notes: [
      { pitch: 67, start: 0, length: 2, velocity: 82 },
      { pitch: 72, start: 4, length: 2, velocity: 88 },
      { pitch: 74, start: 8, length: 2, velocity: 82 },
      { pitch: 72, start: 12, length: 2, velocity: 88 },
    ],
    waveform: "sawtooth", filterCutoff: 3800,
  },
  {
    id: "techno", name: "Techno", bpm: 132,
    kick: [0, 4, 8, 12], snare: [4, 12],
    hat: [0, 2, 4, 6, 8, 10, 12, 14],
    notes: [
      { pitch: 60, start: 0, length: 4, velocity: 96 },
      { pitch: 60, start: 8, length: 4, velocity: 86 },
    ],
    waveform: "sawtooth", filterCutoff: 2500,
  },
  {
    id: "blank", name: "Blank", bpm: 110,
    kick: [], snare: [], hat: [], notes: [],
    waveform: "triangle", filterCutoff: 5200,
  },
];

function createStarterPattern(template: MusicStarterTemplate): Project["pattern"] {
  return {
    kick: Array.from({ length: STEPS }, (_, step) => template.kick.includes(step)),
    snare: Array.from({ length: STEPS }, (_, step) => template.snare.includes(step)),
    hat: Array.from({ length: STEPS }, (_, step) => template.hat.includes(step)),
  };
}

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
  masterAnalyser.fftSize = 1024;

  const eqLow = context.createBiquadFilter();
  eqLow.type = "lowshelf";
  eqLow.frequency.setValueAtTime(120, context.currentTime);

  const eqMid = context.createBiquadFilter();
  eqMid.type = "peaking";
  eqMid.frequency.setValueAtTime(1000, context.currentTime);
  eqMid.Q.setValueAtTime(0.9, context.currentTime);

  const eqHigh = context.createBiquadFilter();
  eqHigh.type = "highshelf";
  eqHigh.frequency.setValueAtTime(8000, context.currentTime);

  const compressor = context.createDynamicsCompressor();
  compressor.knee.setValueAtTime(24, context.currentTime);

  const vst3Input = context.createGain();
  const vst3Output = context.createGain();
  const masterLimiterInput = context.createGain();
  const masterLimiterOutput = context.createGain();

  master.connect(eqLow);
  eqLow.connect(eqMid);
  eqMid.connect(eqHigh);
  eqHigh.connect(compressor);
  compressor.connect(vst3Input);
  vst3Input.connect(vst3Output);
  vst3Output.connect(masterLimiterInput);
  // The live AudioWorklet is inserted between these two pass-through gains.
  // Offline renders use the matching sample-accurate limiter after VST3 processing.
  masterLimiterInput.connect(masterLimiterOutput);
  masterLimiterOutput.connect(masterAnalyser);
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
    const delaySend = context.createGain();
    const reverbSend = context.createGain();
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    const masterSend = context.createGain();

    gain.connect(pan);
    pan.connect(analyser);
    analyser.connect(masterSend);
    masterSend.connect(master);

    pan.connect(delaySend);
    delaySend.connect(delay);

    pan.connect(reverbSend);
    reverbSend.connect(reverb);

    return { gain, pan, delaySend, reverbSend, analyser, masterSend };
  };

  return {
    channels: {
      kick: channel(), snare: channel(), hat: channel(), melody: channel(),
      audioClips: channel(),
    },
    delay, delayFeedback, delayWet, reverb, reverbWet,
    eqLow, eqMid, eqHigh, compressor,
    vst3Input, vst3Output, vst3Worklet: null,
    vst3WorkletPromise: null, vst3Enabled: false,
    vst3Instrument: false, vst3InputBuses: [],
    vst3SidechainSources: new Set(),
    masterLimiterInput, masterLimiterOutput,
    masterLimiterWorklet: null, masterLimiterWorkletPromise: null,
    master, masterAnalyser,
  };
}


function getMusicMeterSources(nodes: MixerNodes): MusicMeterSources {
  return {
    channels: {
      kick: nodes.channels.kick.analyser,
      snare: nodes.channels.snare.analyser,
      hat: nodes.channels.hat.analyser,
      melody: nodes.channels.melody.analyser,
      audioClips: nodes.channels.audioClips.analyser,
    },
    master: nodes.masterAnalyser,
  };
}

function applyVst3SidechainRouting(
  nodes: MixerNodes,
  routing: Partial<Record<string, MusicMixerTrack>> = {},
) {
  const worklet = nodes.vst3Worklet;
  if (!worklet) return;

  // Remove the previous assignments before rebuilding the aux connections.
  for (const source of nodes.vst3SidechainSources) {
    try {
      source.disconnect(worklet);
    } catch {
      // The source may already have been disconnected during teardown.
    }
  }
  nodes.vst3SidechainSources.clear();

  nodes.vst3InputBuses.forEach((bus, auxIndex) => {
    const track = routing[String(bus.index)];
    if (!track) return;

    const source = nodes.channels[track]?.analyser;
    if (!source) return;

    source.connect(worklet, 0, auxIndex + 1);
    nodes.vst3SidechainSources.add(source);
  });
}


async function ensureMusicMasterLimiter(
  context: AudioContext,
  nodes: MixerNodes,
): Promise<void> {
  if (nodes.masterLimiterWorklet) return;
  if (nodes.masterLimiterWorkletPromise) return nodes.masterLimiterWorkletPromise;

  const pending = (async () => {
    if (!context.audioWorklet) {
      throw new Error("This audio environment does not support the master output limiter.");
    }

    const limiterUrl = new URL("music-master-limiter.js", window.location.href);
    await context.audioWorklet.addModule(limiterUrl.href);
    if (nodes.masterLimiterWorklet) return;

    const limiter = new AudioWorkletNode(context, "katz-master-limiter", {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      channelCount: 2,
      channelCountMode: "explicit",
    });

    nodes.masterLimiterInput.disconnect(nodes.masterLimiterOutput);
    nodes.masterLimiterInput.connect(limiter);
    limiter.connect(nodes.masterLimiterOutput);
    nodes.masterLimiterWorklet = limiter;
  })();

  nodes.masterLimiterWorkletPromise = pending;
  try {
    await pending;
  } finally {
    if (nodes.masterLimiterWorkletPromise === pending) {
      nodes.masterLimiterWorkletPromise = null;
    }
  }
}

async function connectVst3Processor(
  context: AudioContext,
  nodes: MixerNodes,
  onProcessingError?: (message: string) => void,
  sidechainRouting: Partial<Record<string, MusicMixerTrack>> = {},
) {
  let processingFailureReported = false;
  const reportProcessingFailure = (error: unknown) => {
    if (processingFailureReported) return;
    processingFailureReported = true;
    const detail = error instanceof Error ? error.message : String(error);
    onProcessingError?.(
      `VST3 processing failed; dry audio fallback is active: ${detail}`
    );
  };
  if (nodes.vst3Worklet) {
    applyVst3SidechainRouting(nodes, sidechainRouting);
    return;
  }

  const bridge = window.katzVst3;
  if (!bridge) return;

  const status = await bridge.getStatus();
  if (!status.loaded) return;
  nodes.vst3Instrument = status.instrument;
  if (!status.audioReady) {
    throw new Error("The loaded VST3 plugin has no active audio processor.");
  }
  if (context.sampleRate !== 48000) {
    throw new Error("VST3 audio processing currently requires a 48 kHz audio device.");
  }
  if (!context.audioWorklet) {
    throw new Error("This audio environment does not support AudioWorklet.");
  }

  nodes.vst3Enabled = true;

  if (!nodes.vst3WorkletPromise) {
    nodes.vst3WorkletPromise = (async () => {
      const workletUrl = new URL("vst3-audio-processor.js", window.location.href);
      await context.audioWorklet.addModule(workletUrl.href);

      const latestStatus = await bridge.getStatus();
      if (!nodes.vst3Enabled || !latestStatus.loaded || !latestStatus.audioReady) return;
      nodes.vst3Instrument = latestStatus.instrument;
      nodes.vst3InputBuses = (latestStatus.inputBuses ?? [])
        .filter(bus => bus.type === "aux")
        .sort((left, right) => left.index - right.index);
      const auxBusCount = nodes.vst3InputBuses.length;

      const worklet = new AudioWorkletNode(context, "katz-vst3-processor", {
        numberOfInputs: 1 + auxBusCount,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        channelCount: 2,
        channelCountMode: "explicit",
        processorOptions: { auxBusCount },
      });

      worklet.port.onmessage = ({ data }: MessageEvent<{
        type: string;
        id: number;
        left: ArrayBuffer;
        right: ArrayBuffer;
        sidechains?: Vst3SidechainAudio[];
        events?: Array<{
          sampleOffset: number;
          type: "noteOn" | "noteOff";
          channel: number;
          pitch: number;
          velocity: number;
        }>;
        transport: Vst3TransportContext;
      }>) => {
        if (data?.type !== "process") return;

        const sendBack = (left: ArrayBuffer, right: ArrayBuffer) => {
          try {
            worklet.port.postMessage(
              { type: "processed", id: data.id, left, right },
              [left, right],
            );
          } catch {
            // The worklet may have closed while a block was processing.
          }
        };

        const audioBridge = window.katzVst3;
        if (!audioBridge) {
          reportProcessingFailure(new Error("The Electron VST3 audio bridge is unavailable."));
          sendBack(data.left, data.right);
          return;
        }

        void audioBridge.processAudioBlock(
          data.left,
          data.right,
          data.transport,
          data.events ?? [],
          data.sidechains ?? [],
        ).then(result => {
            if (!result.ok || !result.left || !result.right) {
              throw new Error(result.error || "VST3 audio processing failed.");
            }
            sendBack(result.left, result.right);
          })
          .catch(error => {
            reportProcessingFailure(error);
            sendBack(data.left, data.right);
          });
      };

      if (!nodes.vst3Enabled) {
        worklet.port.close();
        worklet.disconnect();
        return;
      }

      nodes.vst3Input.disconnect();
      nodes.vst3Input.connect(worklet);
      worklet.connect(nodes.vst3Output);
      nodes.vst3Worklet = worklet;
      applyVst3SidechainRouting(nodes, sidechainRouting);
    })();
  }

  const pending = nodes.vst3WorkletPromise;
  try {
    await pending;
  } finally {
    if (nodes.vst3WorkletPromise === pending) {
      nodes.vst3WorkletPromise = null;
    }
  }
}

function disconnectVst3Processor(nodes: MixerNodes) {
  nodes.vst3Enabled = false;
  nodes.vst3Instrument = false;
                    const worklet = nodes.vst3Worklet;
                    if (worklet) {
                      for (const source of nodes.vst3SidechainSources) {
                        try {
                          source.disconnect(worklet);
                        } catch {
                          // The source may already have been disconnected.
                        }
                      }
                    }
                    nodes.vst3SidechainSources.clear();
                    nodes.vst3InputBuses = [];
  if (!worklet) return;

  nodes.vst3Worklet = null;
  worklet.port.onmessage = null;
  worklet.port.close();
  worklet.disconnect();

  nodes.vst3Input.disconnect();
  nodes.vst3Input.connect(nodes.vst3Output);
}

function applyMasterVolumeSettings(nodes: MixerNodes, volume: number) {
  const now = nodes.master.context.currentTime;
  nodes.master.gain.setTargetAtTime(clampMusicMasterVolume(volume), now, 0.015);
}

function applyMixerSettings(
  nodes: MixerNodes,
  mixer: MusicMixer,
  sidechainOnlyTracks: ReadonlySet<MusicMixerTrack> = new Set(),
  sidechainSourceMixer?: MusicMixer,
) {
  const hasSolo = MIXER_TRACKS.some((track) => mixer[track].solo);
  const sidechainHasSolo = sidechainSourceMixer
    ? MIXER_TRACKS.some((track) => sidechainSourceMixer[track].solo)
    : false;

  for (const track of MIXER_TRACKS) {
    const sidechainOnly = sidechainOnlyTracks.has(track);
    const settings = sidechainOnly && sidechainSourceMixer
      ? sidechainSourceMixer[track]
      : mixer[track];
    const node = nodes.channels[track];
    const now = node.gain.context.currentTime;
    const audible = sidechainOnly
      ? !settings.muted && (!sidechainHasSolo || settings.solo)
      : !settings.muted && (!hasSolo || settings.solo);

    node.gain.gain.setTargetAtTime(audible ? settings.volume : 0, now, 0.015);
    node.pan.pan.setTargetAtTime(settings.pan, now, 0.015);
    node.masterSend.gain.setTargetAtTime(sidechainOnly ? 0 : 1, now, 0.015);
    node.delaySend.gain.setTargetAtTime(
      sidechainOnly ? 0 : settings.delaySend, now, 0.015
    );
    node.reverbSend.gain.setTargetAtTime(
      sidechainOnly ? 0 : settings.reverbSend, now, 0.015
    );
  }
}

function applyEffectsSettings(nodes: MixerNodes, effects: Project["effects"]) {
  const now = nodes.delay.context.currentTime;
  nodes.delay.delayTime.setTargetAtTime(effects.delayTime, now, 0.02);
  nodes.delayFeedback.gain.setTargetAtTime(effects.delayFeedback, now, 0.02);
  nodes.delayWet.gain.setTargetAtTime(effects.delayMix, now, 0.02);
  nodes.reverbWet.gain.setTargetAtTime(effects.reverbMix, now, 0.02);

  nodes.eqLow.gain.setTargetAtTime(effects.eqLow, now, 0.025);
  nodes.eqMid.gain.setTargetAtTime(effects.eqMid, now, 0.025);
  nodes.eqHigh.gain.setTargetAtTime(effects.eqHigh, now, 0.025);

  const compressor = nodes.compressor;
  compressor.threshold.setTargetAtTime(effects.compressorThreshold, now, 0.025);
  compressor.ratio.setTargetAtTime(
    effects.compressorEnabled ? effects.compressorRatio : 1,
    now,
    0.025,
  );
  compressor.attack.setTargetAtTime(effects.compressorAttack, now, 0.025);
  compressor.release.setTargetAtTime(effects.compressorRelease, now, 0.025);
}

function applyMusicAutomation(
  nodes: MixerNodes,
  lanes: Project["automation"],
  mixer: MusicMixer,
  masterVolume: number,
  instrument: Project["instrument"],
  time: number,
  step: number,
): number {
  const master = getMusicAutomationValue(lanes, "masterVolume", step, masterVolume);
  nodes.master.gain.setTargetAtTime(master, time, 0.01);

  const hasSolo = MIXER_TRACKS.some((track) => mixer[track].solo);
  for (const track of MIXER_TRACKS) {
    const settings = mixer[track];
    const channel = nodes.channels[track];
    const volume = getMusicAutomationValue(
      lanes, `${track}Volume` as MusicAutomationTarget, step, settings.volume
    );
    const pan = getMusicAutomationValue(
      lanes, `${track}Pan` as MusicAutomationTarget, step, settings.pan
    );

    const audible = !settings.muted && (!hasSolo || settings.solo);
    channel.gain.gain.setTargetAtTime(audible ? volume : 0, time, 0.01);
    channel.pan.pan.setTargetAtTime(pan, time, 0.01);
  }

  return getMusicAutomationValue(lanes, "filterCutoff", step, instrument.filterCutoff);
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
  settings: MusicDrumSampleSettings = { start: 0, end: 1, volume: 1, slices: 1 },
  step = 0,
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
    const sliceCount = Math.max(1, Math.min(16, Math.round(settings.slices)));
    const sliceIndex = ((step % sliceCount) + sliceCount) % sliceCount;
    const sliceDuration = (end - offset) / sliceCount;
    const sliceStart = offset + sliceDuration * sliceIndex;
    const sliceEnd = sliceIndex === sliceCount - 1
      ? end : Math.min(end, sliceStart + sliceDuration);
    source.start(time, sliceStart, Math.max(0.001, sliceEnd - sliceStart));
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

function playMelodyNote(
  context: BaseAudioContext,
  note: MusicNote,
  time: number,
  noteDuration: number,
  output: AudioNode,
  instrument: Project["instrument"],
) {
  const voicePlan = createMusicVoicePlan(instrument);
  const oscillators: OscillatorNode[] = [];
  let fmCarrier: OscillatorNode | null = null;
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  const duration = Math.max(0.06, noteDuration);
  const frequency = getMusicNoteFrequency(note.pitch);
  const amplitude = Math.max(0.0001, (note.velocity / 127) * 0.22);

  for (const voiceOscillator of voicePlan.oscillators) {
    const oscillator = context.createOscillator();
    const voiceGain = context.createGain();

    oscillator.type = voiceOscillator.waveform;
    oscillator.frequency.setValueAtTime(
      frequency * voiceOscillator.frequencyRatio,
      time,
    );
    oscillator.detune.setValueAtTime(voiceOscillator.detuneCents, time);
    voiceGain.gain.setValueAtTime(voiceOscillator.gain, time);

    oscillator.connect(voiceGain);
    voiceGain.connect(filter);
    if (fmCarrier === null) {
      fmCarrier = oscillator;
    }
    oscillators.push(oscillator);
  }

  if (voicePlan.fm !== null && fmCarrier !== null) {
    const modulator = context.createOscillator();
    const modulationGain = context.createGain();

    modulator.type = "sine";
    modulator.frequency.setValueAtTime(
      frequency * voicePlan.fm.frequencyRatio,
      time,
    );
    modulationGain.gain.setValueAtTime(
      frequency * voicePlan.fm.modulationIndex,
      time,
    );
    modulator.connect(modulationGain);
    modulationGain.connect(fmCarrier.frequency);
    oscillators.push(modulator);
  }

  filter.type = "lowpass";
  if (voicePlan.envelope === "pluck") {
    const pluckDecayTime = Math.min(
      voicePlan.pluckDecaySeconds,
      Math.max(0.01, duration * 0.8),
    );
    const filterStart = Math.min(
      12000,
      Math.max(instrument.filterCutoff, frequency * 4),
    );
    const filterEnd = Math.max(
      100,
      Math.min(instrument.filterCutoff, frequency * 1.5),
    );

    filter.frequency.setValueAtTime(filterStart, time);
    filter.frequency.exponentialRampToValueAtTime(
      filterEnd,
      time + pluckDecayTime,
    );
  } else {
    filter.frequency.setValueAtTime(instrument.filterCutoff, time);
  }
  filter.Q.setValueAtTime(instrument.resonance, time);

  const attackTime = Math.min(instrument.attack, duration * 0.35);
  const decayTime = Math.min(instrument.decay, duration * 0.35);
  const sustainLevel = Math.max(0.0001, amplitude * instrument.sustain);
  const releaseEnd = time + duration + instrument.release;

  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.linearRampToValueAtTime(amplitude, time + attackTime);

  if (voicePlan.envelope === "pluck") {
    const pluckDecayTime = Math.min(
      voicePlan.pluckDecaySeconds,
      Math.max(0.01, duration * 0.8),
    );
    const pluckSustainLevel = Math.max(
      0.0001,
      amplitude * Math.min(instrument.sustain, 0.08),
    );

    gain.gain.exponentialRampToValueAtTime(
      pluckSustainLevel,
      time + Math.max(attackTime + 0.001, pluckDecayTime),
    );
    gain.gain.setValueAtTime(pluckSustainLevel, time + duration);
  } else {
    gain.gain.linearRampToValueAtTime(
      sustainLevel,
      time + attackTime + decayTime,
    );
    gain.gain.setValueAtTime(sustainLevel, time + duration);
  }

  gain.gain.exponentialRampToValueAtTime(0.0001, releaseEnd);
  filter.connect(gain);
  gain.connect(output);

  oscillators.forEach((source) => {
    source.start(time);
    source.stop(releaseEnd + 0.04);
  });
}

type Vst3OfflineRenderSession = {
  sessionId: string;
  classId: string;
  instrument: boolean;
  sampleRate: number;
  maxBlock: number;
  inputBuses: Vst3InputBus[];
};

type Vst3OfflineEvent =
  | {
      type: "noteOn" | "noteOff";
      channel: number;
      pitch: number;
      velocity: number;
    }
  | {
      type: "parameter";
      id: number;
      value: number;
    };

type ScheduledVst3OfflineEvent = {
  sample: number;
  event: Vst3OfflineEvent;
};

type MusicRenderOptions = {
  sampleRate?: number;
  stemTrack?: MusicMixerTrack;
  barIndex?: number;
  audioClipsOnly?: boolean;
  audioClipAssetBytes?: Map<string, Uint8Array>;
  vst3Session?: Vst3OfflineRenderSession | null;
};

async function processOfflineVst3Buffer(
  rendered: AudioBuffer,
  project: Project,
  options: MusicRenderOptions,
  session: Vst3OfflineRenderSession,
  scheduledEvents: ScheduledVst3OfflineEvent[],
): Promise<void> {
  const bridge = window.katzVst3;
  if (!bridge) {
    throw new Error("The Electron VST3 offline-render bridge is unavailable.");
  }

  const auxiliaryBuses = (session.inputBuses ?? [])
    .filter(bus => bus.type === "aux")
    .sort((left, right) => left.index - right.index);
  const requiredChannels = 2 + auxiliaryBuses.length * 2;

  if (
    rendered.numberOfChannels < requiredChannels ||
    rendered.sampleRate !== session.sampleRate ||
    !Number.isInteger(session.maxBlock) ||
    session.maxBlock < 1 ||
    session.maxBlock > 4096
  ) {
    throw new Error("The offline VST3 session does not match the rendered audio format.");
  }

  const leftChannel = rendered.getChannelData(0);
  const rightChannel = rendered.getChannelData(1);
  const auxiliaryLeftChannels = auxiliaryBuses.map(
    (_, index) => rendered.getChannelData(2 + index * 2)
  );
  const auxiliaryRightChannels = auxiliaryBuses.map(
    (_, index) => rendered.getChannelData(3 + index * 2)
  );
  const stepDuration = getMusicStepDuration(project.bpm);
  const baseProjectSamples = Math.round(
    (options.barIndex ?? 0) * STEPS * stepDuration * rendered.sampleRate
  );
  const events = [...scheduledEvents].sort((a, b) => a.sample - b.sample);
  let eventIndex = 0;

  for (
    let blockStart = 0;
    blockStart < rendered.length;
    blockStart += session.maxBlock
  ) {
    const blockEnd = Math.min(rendered.length, blockStart + session.maxBlock);
    const frames = blockEnd - blockStart;
    const leftBlock = leftChannel.slice(blockStart, blockEnd);
    const rightBlock = rightChannel.slice(blockStart, blockEnd);
    const sidechains = auxiliaryBuses.map((_, index) => {
      const sidechainLeft = auxiliaryLeftChannels[index].slice(blockStart, blockEnd);
      const sidechainRight = auxiliaryRightChannels[index].slice(blockStart, blockEnd);
      return {
        left: sidechainLeft.buffer as ArrayBuffer,
        right: sidechainRight.buffer as ArrayBuffer,
      };
    });
    const blockEvents: Vst3AudioEvent[] = [];

    while (
      eventIndex < events.length &&
      events[eventIndex].sample < blockEnd
    ) {
      const scheduled = events[eventIndex++];
      if (scheduled.sample < blockStart) continue;

      blockEvents.push({
        ...scheduled.event,
        sampleOffset: scheduled.sample - blockStart,
      });
    }

    if (blockEvents.length > 2048) {
      throw new Error("Too many VST3 MIDI or automation events occur in one audio block.");
    }

    const projectTimeSamples = baseProjectSamples + blockStart;
    const projectTimeMusic =
      (projectTimeSamples / rendered.sampleRate) * (project.bpm / 60);

    const result = await bridge.processOfflineAudioBlock(
      session.sessionId,
      leftBlock.buffer as ArrayBuffer,
      rightBlock.buffer as ArrayBuffer,
      {
        playing: true,
        projectTimeSamples,
        projectTimeMusic,
        barPositionMusic: Math.floor(projectTimeMusic / 4) * 4,
        tempo: project.bpm,
        timeSigNumerator: 4,
        timeSigDenominator: 4,
      },
      blockEvents,
      sidechains,
    );

    if (!result.ok || !result.left || !result.right) {
      throw new Error(result.error || "Offline VST3 audio processing failed.");
    }

    const processedLeft = new Float32Array(result.left);
    const processedRight = new Float32Array(result.right);

    if (processedLeft.length !== frames || processedRight.length !== frames) {
      throw new Error("The offline VST3 host returned an invalid audio block.");
    }

    leftChannel.set(processedLeft, blockStart);
    rightChannel.set(processedRight, blockStart);
  }
}

function configureOfflineVst3Capture(
  context: OfflineAudioContext,
  nodes: MixerNodes,
  sidechainTracks: Array<MusicMixerTrack | null>,
) {
  const channelCount = 2 + sidechainTracks.length * 2;
  if (channelCount > 32) {
    throw new Error("Offline VST3 capture exceeds the 32-channel audio limit.");
  }

  const merger = context.createChannelMerger(channelCount);
  const masterSplitter = context.createChannelSplitter(2);

  nodes.masterAnalyser.disconnect(context.destination);
  nodes.masterAnalyser.connect(masterSplitter);
  masterSplitter.connect(merger, 0, 0);
  masterSplitter.connect(merger, 1, 1);

  sidechainTracks.forEach((track, index) => {
    if (!track) return;

    const splitter = context.createChannelSplitter(2);
    nodes.channels[track].analyser.connect(splitter);
    splitter.connect(merger, 0, 2 + index * 2);
    splitter.connect(merger, 1, 3 + index * 2);
  });

  // Capture-only channels never become part of the exported stereo mix.
  merger.connect(context.destination);
}


async function renderMusicProject(
  project: Project,
  options: MusicRenderOptions = {},
): Promise<AudioBuffer> {
  const sampleRate = options.sampleRate ?? 44100;
  const renderBarCount = options.barIndex === undefined ? project.bars.length : 1;
  const stepDuration = getMusicStepDuration(project.bpm);
  const barDuration = STEPS * stepDuration;
  const baseSongDuration =
    renderBarCount * barDuration +
    stepDuration * clampMusicSwing(project.swing) / 300;

  const auxiliaryBuses = (options.vst3Session?.inputBuses ?? [])
    .filter(bus => bus.type === "aux")
    .sort((left, right) => left.index - right.index);
  const vst3ClassId = options.vst3Session?.classId.toLowerCase();
  const sidechainRouting = vst3ClassId
    ? project.vst3Sidechains[vst3ClassId] ?? {}
    : {};
  const sidechainTracks: Array<MusicMixerTrack | null> = auxiliaryBuses.map(
    bus => sidechainRouting[String(bus.index)] ?? null,
  );
  const outputStemTrack: MusicMixerTrack | undefined = options.audioClipsOnly
    ? "audioClips"
    : options.stemTrack;
  const isStemRender = Boolean(options.stemTrack || options.audioClipsOnly);
  const sidechainOnlyTracks = new Set<MusicMixerTrack>(
    isStemRender
      ? sidechainTracks.filter(
          (track): track is MusicMixerTrack =>
            track !== null && track !== outputStemTrack,
        )
      : [],
  );
  const captureChannelCount = 2 + auxiliaryBuses.length * 2;

  if (captureChannelCount > 32) {
    throw new Error("Offline VST3 capture exceeds the 32-channel audio limit.");
  }
  if (options.vst3Session?.instrument && sidechainTracks.includes("melody")) {
    throw new Error(
      "The Melody sidechain source is unavailable while a VST3 instrument replaces the built-in synth. Choose another sidechain source."
    );
  }

  const audioAssetsById = new Map(
    project.audioAssets.map((asset) => [asset.id, asset]),
  );
  const shouldRenderAudioClips =
    !options.stemTrack ||
    options.stemTrack === "audioClips" ||
    options.audioClipsOnly ||
    sidechainTracks.includes("audioClips");
  const audioClipRenderWindows = shouldRenderAudioClips
    ? project.audioClips.flatMap((clip) => {
        const asset = audioAssetsById.get(clip.assetId);
        if (!asset) {
          throw new Error(`Audio clip references missing asset "${clip.assetId}".`);
        }
        const renderWindow = getMusicAudioClipRenderWindow(
          clip, asset.durationSeconds, project.bpm, project.swing, options.barIndex
        );
        return renderWindow ? [{ clip, renderWindow }] : [];
      })
    : [];
  const audioClipRenderEnd = audioClipRenderWindows.reduce(
    (end, item) => Math.max(
      end,
      item.renderWindow.startTime + item.renderWindow.durationSeconds,
    ),
    0,
  );
  const songDuration = Math.max(baseSongDuration, audioClipRenderEnd);
  const context = new OfflineAudioContext(
    captureChannelCount,
    Math.ceil((songDuration + 6) * sampleRate),
    sampleRate,
  );
  const noise = makeNoise(context);
  const nodes = createMixerNodes(context);
  if (auxiliaryBuses.length > 0) {
    configureOfflineVst3Capture(context, nodes, sidechainTracks);
  }
  const decodedSamples = await decodeDrumSamples(context, project.drumSamples);
  const audioClipBuffers = new Map<string, AudioBuffer>();
  const audioClipTempoBuffers = new Map<string, AudioBuffer>();
  for (const [assetId, bytes] of options.audioClipAssetBytes ?? []) {
    let decodeBuffer: ArrayBuffer | null = new ArrayBuffer(bytes.byteLength);
    try {
      new Uint8Array(decodeBuffer).set(bytes);
      const decoded = await context.decodeAudioData(decodeBuffer);
      decodeBuffer = null;
      audioClipBuffers.set(assetId, decoded);
    } finally {
      bytes.fill(0);
      if (decodeBuffer?.byteLength) {
        new Uint8Array(decodeBuffer).fill(0);
      }
    }
  }

  const renderMixer: MusicMixer = options.audioClipsOnly ||
    options.stemTrack === "audioClips"
    ? createMusicStemMixer(project.mixer, "audioClips")
    : options.stemTrack
      ? createMusicStemMixer(project.mixer, options.stemTrack)
      : project.mixer;
  const vst3Events: ScheduledVst3OfflineEvent[] = [];

  applyMixerSettings(
    nodes,
    renderMixer,
    sidechainOnlyTracks,
    project.mixer,
  );
  applyMasterVolumeSettings(nodes, project.masterVolume);
  applyEffectsSettings(nodes, project.effects);

  for (let outputBar = 0; outputBar < renderBarCount; outputBar++) {
    const bar = options.barIndex ?? outputBar;
    if (options.barIndex === undefined && !project.arrangement[bar]) continue;

    for (let step = 0; step < STEPS; step++) {
      const barStartTime = outputBar * STEPS * stepDuration;
      const time = getMusicStepTime(barStartTime, step, project.bpm, project.swing);

      if (vst3ClassId) {
        const songStep = bar * STEPS + step;
        for (const lane of project.automation) {
          const parameterId = lane.pluginParameterId;
          if (
            lane.pluginClassId?.toLowerCase() !== vst3ClassId ||
            typeof parameterId !== "number" ||
            !Number.isInteger(parameterId) ||
            parameterId < 0 ||
            parameterId > 0xffffffff ||
            !lane.points.length ||
            songStep < lane.points[0].step
          ) continue;

          const value = getMusicAutomationValue(
            project.automation,
            lane.target,
            songStep,
            lane.points[0].value,
          );

          vst3Events.push({
            sample: Math.max(0, Math.round(time * sampleRate)),
            event: { type: "parameter", id: parameterId, value },
          });
        }
      }

      const filterCutoff = applyMusicAutomation(
        nodes, project.automation, renderMixer, project.masterVolume,
        project.instrument, time, bar * STEPS + step
      );

      const clip = project.bars[bar] ?? {
        pattern: project.pattern, notes: project.notes,
        startStep: 0, endStep: STEPS,
      };
      const isClipStep = step >= clip.startStep && step < clip.endStep;
      for (const track of isClipStep && !options.audioClipsOnly ? getMusicTracksForStep(clip.pattern, step) : []) {
        playHit(context, noise, track, time, nodes.channels[track].gain, decodedSamples[track], project.drumSampleSettings[track], step);
      }

      for (const note of isClipStep && !options.audioClipsOnly ? getMusicNotesForStep(clip.notes, step) : []) {
        const noteEnd = getMusicStepTime(
          barStartTime, Math.min(clip.endStep, step + note.length), project.bpm, project.swing
        );

        if (options.vst3Session?.instrument) {
          // A VST3 instrument replaces the built-in synth. For non-melody
          // stems, omit MIDI so the instrument cannot leak into drum stems.
          if (!options.stemTrack || options.stemTrack === "melody") {
            vst3Events.push({
              sample: Math.max(0, Math.round(time * sampleRate)),
              event: {
                type: "noteOn",
                channel: 0,
                pitch: note.pitch,
                velocity: Math.max(0, Math.min(1, note.velocity / 127)),
              },
            });
            vst3Events.push({
              sample: Math.max(0, Math.round(noteEnd * sampleRate)),
              event: {
                type: "noteOff",
                channel: 0,
                pitch: note.pitch,
                velocity: 0,
              },
            });
          }
        } else {
          playMelodyNote(
            context, note, time, noteEnd - time,
            nodes.channels.melody.gain,
            { ...project.instrument, filterCutoff }
          );
        }
      }
    }
  }

  if (
    !options.stemTrack ||
    options.stemTrack === "audioClips" ||
    options.audioClipsOnly ||
    sidechainTracks.includes("audioClips")
  ) {
    for (const { clip } of audioClipRenderWindows) {
      const sourceBuffer = audioClipBuffers.get(clip.assetId);
      if (!sourceBuffer) {
        throw new Error(`Audio clip asset "${clip.assetId}" could not be decoded for export.`);
      }

      const requestedDuration = clip.sourceEndSeconds - clip.sourceStartSeconds;
      const availableDuration = Math.max(0, sourceBuffer.duration - clip.sourceStartSeconds);
      const actualDuration = Math.min(requestedDuration, availableDuration);
      if (!Number.isFinite(actualDuration) || actualDuration <= 0.005) continue;

      const effectiveClip = actualDuration < requestedDuration
        ? {
            ...clip,
            sourceEndSeconds: clip.sourceStartSeconds + actualDuration,
            fadeInSeconds: Math.min(clip.fadeInSeconds, actualDuration),
            fadeOutSeconds: Math.min(clip.fadeOutSeconds, actualDuration),
          }
        : clip;
      const tempoRatio = getMusicAudioClipTempoRatio(effectiveClip, project.bpm);
      const renderWindow = getMusicAudioClipRenderWindow(
        effectiveClip,
        sourceBuffer.duration,
        project.bpm,
        project.swing,
        options.barIndex,
      );
      if (!renderWindow) continue;

      let playbackBuffer = sourceBuffer;
      if (effectiveClip.tempoSync) {
        const cacheKey = getMusicAudioClipTempoCacheKey(
          effectiveClip, project.bpm, context.sampleRate,
        );
        playbackBuffer = audioClipTempoBuffers.get(cacheKey) ??
          await createMusicAudioClipTempoSyncedBuffer(
            context, sourceBuffer, effectiveClip, project.bpm,
          );
        audioClipTempoBuffers.set(cacheKey, playbackBuffer);
      }

      const remainingRenderTime =
        context.length / context.sampleRate - renderWindow.startTime;
      const availablePlaybackDuration = Math.max(
        0, playbackBuffer.duration - renderWindow.sourceOffset,
      );
      const duration = Math.min(
        renderWindow.durationSeconds,
        remainingRenderTime,
        availablePlaybackDuration,
      );
      if (!Number.isFinite(duration) || duration <= 0.005) continue;

      const source = context.createBufferSource();
      const gainNode = context.createGain();
      source.buffer = playbackBuffer;
      source.connect(gainNode);
      gainNode.connect(nodes.channels.audioClips.gain);

      if (effectiveClip.fadeInSeconds > 0 || effectiveClip.fadeOutSeconds > 0) {
        const envelope = createMusicAudioClipRenderEnvelope(
          effectiveClip,
          renderWindow.clipElapsedSeconds,
          duration,
          64,
          tempoRatio,
        );
        if (envelope.length >= 2) {
          gainNode.gain.setValueCurveAtTime(
            envelope,
            renderWindow.startTime,
            duration,
          );
        } else {
          gainNode.gain.setValueAtTime(effectiveClip.gain, renderWindow.startTime);
        }
      } else {
        gainNode.gain.setValueAtTime(effectiveClip.gain, renderWindow.startTime);
      }

      source.onended = () => {
        source.disconnect();
        gainNode.disconnect();
      };
      try {
        source.start(
          renderWindow.startTime,
          renderWindow.sourceOffset,
          duration,
        );
      } catch (error) {
        source.disconnect();
        gainNode.disconnect();
        throw error;
      }
    }
  }

  const rendered = await context.startRendering();

  // Process the complete buffer, including its six-second tail, before
  // measuring silence and trimming the final export.
  if (options.vst3Session) {
    await processOfflineVst3Buffer(
      rendered,
      project,
      options,
      options.vst3Session,
      vst3Events,
    );
  }

  // Apply the same linked-stereo ceiling after the offline VST3 insert and
  // before tail detection, stem trimming, WAV encoding or FLAC encoding.
  limitMusicStereoSamples(
    rendered.getChannelData(0),
    rendered.getChannelData(1),
    rendered.sampleRate,
  );

  const channels = [
    rendered.getChannelData(0),
    rendered.getChannelData(1),
  ];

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

  if (length === rendered.length && rendered.numberOfChannels === 2) {
    return rendered;
  }

  const trimmed = context.createBuffer(2, length, rendered.sampleRate);
  channels.forEach((channel, index) => {
    trimmed.copyToChannel(channel.subarray(0, length), index);
  });

  return trimmed;
}

async function beginMusicVst3OfflineRender(
  project: Project,
  sampleRate: number,
): Promise<Vst3OfflineRenderSession | null> {
  const hasVst3Automation = project.automation.some(
    lane => lane.target.startsWith("vst3:")
  );
  const bridge = window.katzVst3;

  if (!bridge) {
    if (hasVst3Automation) {
      throw new Error("Load the matching VST3 plugin in the desktop app before exporting its automation.");
    }
    return null;
  }

  const status = await bridge.getStatus();
  if (!status.loaded) {
    if (hasVst3Automation) {
      throw new Error("Load the VST3 plugin used by this project's automation before exporting.");
    }
    return null;
  }

  if (!status.audioReady || !status.classId) {
    throw new Error("The loaded VST3 plugin does not have a ready audio processor.");
  }

  const hasMatchingAutomation = project.automation.some(
    lane =>
      lane.target.startsWith("vst3:") &&
      lane.pluginClassId?.toLowerCase() === status.classId?.toLowerCase()
  );
  if (hasVst3Automation && !hasMatchingAutomation) {
    throw new Error("The loaded VST3 plugin does not match this project's automation lanes.");
  }

  const result = await bridge.beginOfflineRender(
    sampleRate as 44100 | 48000 | 96000
  );

  if (
    !result.ok ||
    !result.sessionId ||
    !result.classId ||
    result.classId.toLowerCase() !== status.classId.toLowerCase() ||
    result.sampleRate !== sampleRate ||
    !Number.isInteger(result.maxBlock) ||
    result.maxBlock < 1
  ) {
    throw new Error(result.error || "Could not start the VST3 offline-render session.");
  }

  return {
    sessionId: result.sessionId,
    classId: result.classId,
    instrument: result.instrument,
    sampleRate: result.sampleRate,
    maxBlock: result.maxBlock,
    inputBuses: result.inputBuses ?? [],
  };
}

async function endMusicVst3OfflineRender(
  session: Vst3OfflineRenderSession | null,
): Promise<void> {
  if (!session || !window.katzVst3) return;

  try {
    await window.katzVst3.endOfflineRender(session.sessionId);
  } catch (error) {
    console.error("[KatZ Studio] Could not close offline VST3 session:", error);
  }
}

import MusicPianoRoll from "./MusicPianoRoll";
import MusicAutomationEditor from "./MusicAutomationEditor";

function updateMusicPlayhead(root: HTMLElement | null, bar: number, step: number) {
  if (!root) return;
  root.querySelectorAll(".is-playhead").forEach((el) => el.classList.remove("is-playhead"));
  if (bar < 0 || step < 0) return;
  root.querySelectorAll(`[data-step="${step}"]`).forEach((el) => el.classList.add("is-playhead"));
  root.querySelector(`[data-bar="${bar}"]`)?.classList.add("is-playhead");
}

const IS_ELECTRON_RUNTIME =
  typeof navigator !== "undefined" && /\bElectron\//.test(navigator.userAgent);

export default function MusicStudio() {
  const [project, setProject] = useState<Project>(loadProject);
  const audioAssetStore = useMemo(
    () => createMusicAudioAssetStore({
      requireEncryption: IS_ELECTRON_RUNTIME || Boolean(window.katzMusicVault),
    }),
    [],
  );
  const [vaultGate, setVaultGate] = useState<
    "checking" | "setup" | "locked" | "unlocked" | "unavailable" | "error"
  >(window.katzMusicVault ? "checking" : (IS_ELECTRON_RUNTIME ? "error" : "unavailable"));
  const [vaultPassphrase, setVaultPassphrase] = useState("");
  const [vaultPassphraseConfirm, setVaultPassphraseConfirm] = useState("");
  const [vaultBusy, setVaultBusy] = useState(false);
  const [vaultError, setVaultError] = useState("");
  const [recoveryReady, setRecoveryReady] = useState(false);
  const [preferences, setPreferences] = useState<MusicStudioPreferences>(loadStudioPreferences);
  const exportSampleRate = preferences.exportSampleRate;
  const [selectedBar, setSelectedBar] = useState(0);
  const [selectedBars, setSelectedBars] = useState<number[]>([0]);
  const selectionAnchorRef = useRef(0);
  const [selectedTemplateId, setSelectedTemplateId] = useState("hip-hop");
  const [selectedAutomationTarget, setSelectedAutomationTarget] =
    useState<MusicAutomationTarget>("masterVolume");
  const [automationWriteArmed, setAutomationWriteArmed] = useState(false);
  const [dropTargetBar, setDropTargetBar] = useState<number | null>(null);
  const [clipClipboard, setClipClipboard] = useState<MusicBarClipboardItem[] | null>(null);
  const [selectedInstrumentPreset, setSelectedInstrumentPreset] = useState("manual");
  const [newInstrumentPresetName, setNewInstrumentPresetName] = useState("My Preset");
  const { bpm, swing, metronome, masterVolume, drumSamples, drumSampleSettings, arrangement, mixer, instrument, effects } = project;
  const activeClip = useMemo(
    () => project.bars[selectedBar] ?? { pattern: project.pattern, notes: project.notes, startStep: 0, endStep: STEPS },
    [project.bars, selectedBar, project.pattern, project.notes],
  );
  const { pattern, notes } = activeClip;
  const [playing, setPlaying] = useState(false);
  const [loopEnabled, setLoopEnabled] = useState(false);
  const [loopStartBar, setLoopStartBar] = useState(0);
  const [loopEndBar, setLoopEndBar] = useState(project.bars.length - 1);
  const [sampleSliceSource, setSampleSliceSource] = useState<AudioBuffer | null>(null);
  const [sampleSliceSourceName, setSampleSliceSourceName] = useState("");
  const [sampleSliceCount, setSampleSliceCount] = useState(4);
  const [sampleSliceIndex, setSampleSliceIndex] = useState(0);
  const [sampleSliceTarget, setSampleSliceTarget] = useState<Track>("kick");

  const [audioError, setAudioError] = useState("");
  const [audioAssetBusy, setAudioAssetBusy] = useState(false);
  const [audioClipLoading, setAudioClipLoading] = useState(false);
  const [selectedAudioAssetId, setSelectedAudioAssetId] = useState(
    () => project.audioAssets[0]?.id ?? ""
  );
  const [selectedAudioClipId, setSelectedAudioClipId] = useState("");
  const selectedAudioClip = project.audioClips.find(
    (clip) => clip.id === selectedAudioClipId
  );
  const selectedAudioClipAsset = selectedAudioClip
    ? project.audioAssets.find((asset) => asset.id === selectedAudioClip.assetId)
    : undefined;
  const selectedAudioClipTempoRatio = selectedAudioClip
    ? getMusicAudioClipTempoRatio(selectedAudioClip, bpm)
    : 1;
  const selectedAudioClipTempoSupported =
    isMusicAudioClipTempoRatioSupported(selectedAudioClipTempoRatio);
  const audioTimelineSteps = Math.max(1, project.bars.length * STEPS);
  const [exporting, setExporting] = useState<"wav" | "flac" | "stem" | "stems" | "bar" | null>(null);
  const [exportBitDepth, setExportBitDepth] = useState<16 | 24 | 32>(16);
  const [exportStemTrack, setExportStemTrack] = useState<MusicMixerTrack>("kick");
  const [exportError, setExportError] = useState("");
  const [recording, setRecording] = useState(false);
  const [meterSources, setMeterSources] = useState<MusicMeterSources | null>(null);
  const [audioPerformance, setAudioPerformance] =
    useState<MusicAudioPerformanceSnapshot | null>(null);
  const [historyAvailability, setHistoryAvailability] = useState({ canUndo: false, canRedo: false });
  const contextRef = useRef<AudioContext | null>(null);
  const audioClipsRef = useRef<MusicAudioClip[]>(project.audioClips);
  const audioClipBuffersRef = useRef(new Map<string, AudioBuffer>());
  const audioClipTempoBuffersRef = useRef(new Map<string, AudioBuffer>());
  const audioClipSourcesRef = useRef(new Set<AudioBufferSourceNode>());
  const activeAudioClipSourcesRef = useRef(
    new Map<string, AudioBufferSourceNode>()
  );
  const audioClipLoadGenerationRef = useRef(0);
  const audioClipStartInFlightRef = useRef(false);
  const studioRef = useRef<HTMLElement | null>(null);
  const noiseRef = useRef<AudioBuffer | null>(null);
  const drumSampleSettingsRef = useRef(project.drumSampleSettings);
  const drumSamplesRef = useRef<DecodedDrumSamples>({ kick: null, snare: null, hat: null });
  const mixerNodesRef = useRef<MixerNodes | null>(null);
  const [initialVst3States] = useState<Vst3SavedState[]>(loadVst3ProjectStates);
  const [vst3AutomationParameters, setVst3AutomationParameters] = useState<{
    classId: string;
    parameters: Vst3Parameter[];
  } | null>(null);
  const vst3ProjectStatesRef = useRef<Vst3SavedState[]>(initialVst3States);
  const [vst3StateRevision, setVst3StateRevision] = useState(0);
  const mixerRef = useRef(mixer);
  const vst3SidechainsRef = useRef(project.vst3Sidechains);
  const effectsRef = useRef(effects);
  const automationRef = useRef(project.automation);
  const activeVst3ClassIdRef = useRef<string | null>(null);
  useEffect(() => {
    vst3SidechainsRef.current = project.vst3Sidechains;
    const classId = activeVst3ClassIdRef.current;
    const nodes = mixerNodesRef.current;
    if (!classId || !nodes?.vst3Worklet) return;

    applyVst3SidechainRouting(
      nodes,
      project.vst3Sidechains[classId] ?? {},
    );
  }, [project.vst3Sidechains]);

  const vst3ParametersRef = useRef<Vst3Parameter[]>([]);
  const automationWriteArmedRef = useRef(false);
  const selectedAutomationTargetRef = useRef(selectedAutomationTarget);
  const playingRef = useRef(false);
  const playheadStepRef = useRef(-1);
  const masterVolumeRef = useRef(masterVolume);
  const bpmRef = useRef(bpm);
  const tapTimesRef = useRef<number[]>([]);
  const swingRef = useRef(swing);
  const metronomeRef = useRef(metronome);
  const barsRef = useRef(project.bars);
  const instrumentRef = useRef(instrument);
  const arrangementRef = useRef(arrangement);
  const loopSettingsRef = useRef({ enabled: false, start: 0, end: project.bars.length - 1 });
  const uiTimersRef = useRef(new Set<number>());
  const projectFileInputRef = useRef<HTMLInputElement | null>(null);
  const midiFileInputRef = useRef<HTMLInputElement | null>(null);
  const audioAssetFileInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordDestinationRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const projectHistoryRef = useRef<Project[]>([project]);
  const historyIndexRef = useRef(0);
  const autosaveRevisionRef = useRef(0);
  const autosaveQueueRef = useRef<Promise<void>>(Promise.resolve());

  const reconcileBarNavigation = useCallback((
    previousBarCount: number,
    nextBarCount: number,
  ) => {
    if (previousBarCount === nextBarCount) return;

    const previousLastBar = previousBarCount - 1;
    const lastBar = nextBarCount - 1;

    selectionAnchorRef.current = Math.min(selectionAnchorRef.current, lastBar);
    setSelectedBar((current) => Math.min(current, lastBar));
    setSelectedBars((current) => {
      const valid = current.filter((index) => index >= 0 && index <= lastBar);
      return valid.length ? valid : [selectionAnchorRef.current];
    });
    setLoopStartBar((current) => Math.min(current, lastBar));
    setLoopEndBar((current) => {
      if (current === previousLastBar && nextBarCount > previousBarCount) {
        return lastBar;
      }
      return Math.min(current, lastBar);
    });
    setDropTargetBar((current) =>
      current !== null && current > lastBar ? null : current
    );
  }, []);

  const resetBarNavigation = (barCount: number) => {
    setSelectedBar(0);
    setSelectedBars([0]);
    selectionAnchorRef.current = 0;
    setLoopStartBar(0);
    setLoopEndBar(Math.max(0, barCount - 1));
    setDropTargetBar(null);
  };

  const commitProject = useCallback((updater: (current: Project) => Project) => {
    const current = projectHistoryRef.current[historyIndexRef.current];
    if (!current) return;
    const next = updater(current);
    if (next === current) return;

    const history = appendIndexedHistory(
      { entries: projectHistoryRef.current, index: historyIndexRef.current },
      next,
    );

    projectHistoryRef.current = history.entries;
    historyIndexRef.current = history.index;
    setProject(next);
    setHistoryAvailability({
      canUndo: historyIndexRef.current > 0,
      canRedo: historyIndexRef.current < projectHistoryRef.current.length - 1,
    });
  }, []);

  const undoProject = useCallback(() => {
    const result = stepIndexedHistory(
      { entries: projectHistoryRef.current, index: historyIndexRef.current },
      -1,
    );
    if (result.snapshot === null) return;

    const previousBarCount =
      projectHistoryRef.current[historyIndexRef.current]?.bars.length ??
      result.snapshot.bars.length;
    historyIndexRef.current = result.history.index;
    reconcileBarNavigation(previousBarCount, result.snapshot.bars.length);
    setProject(result.snapshot);
    setHistoryAvailability({
      canUndo: historyIndexRef.current > 0,
      canRedo: historyIndexRef.current < projectHistoryRef.current.length - 1,
    });
  }, [reconcileBarNavigation]);

  const redoProject = useCallback(() => {
    const result = stepIndexedHistory(
      { entries: projectHistoryRef.current, index: historyIndexRef.current },
      1,
    );
    if (result.snapshot === null) return;

    const previousBarCount =
      projectHistoryRef.current[historyIndexRef.current]?.bars.length ??
      result.snapshot.bars.length;
    historyIndexRef.current = result.history.index;
    reconcileBarNavigation(previousBarCount, result.snapshot.bars.length);
    setProject(result.snapshot);
    setHistoryAvailability({
      canUndo: historyIndexRef.current > 0,
      canRedo: historyIndexRef.current < projectHistoryRef.current.length - 1,
    });
  }, [reconcileBarNavigation]);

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
    audioClipsRef.current = project.audioClips;
    loopSettingsRef.current = {
      enabled: loopEnabled,
      start: loopStartBar,
      end: loopEndBar,
    };
    automationRef.current = project.automation;
    masterVolumeRef.current = masterVolume;
  }, [
    bpm, swing, metronome, project.bars, arrangement, instrument,
    project.audioClips, project.automation, masterVolume,
    loopEnabled, loopStartBar, loopEndBar,
  ]);

  useEffect(() => {
    mixerRef.current = mixer;
    if (mixerNodesRef.current) applyMixerSettings(mixerNodesRef.current, mixer);
  }, [mixer]);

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
    const bridge = window.katzMusicVault;
    if (!bridge) return;

    let active = true;
    void bridge.getStatus().then((status) => {
      if (!active) return;
      setVaultGate(status.configured
        ? (status.unlocked ? "unlocked" : "locked")
        : "setup");
    }).catch((error) => {
      if (!active) return;
      setVaultError(error instanceof Error ? error.message : "Could not read vault status.");
      setVaultGate("error");
    });

    return () => { active = false; };
  }, []);

  // Detect an interrupted session and offer a newer IndexedDB recovery snapshot.
  useEffect(() => {
    if ((IS_ELECTRON_RUNTIME || window.katzMusicVault) && vaultGate !== "unlocked") return;
    let active = true;
    let previousSessionWasActive = false;

    try {
      previousSessionWasActive =
        window.localStorage.getItem(SESSION_KEY) === "active";
      window.localStorage.setItem(SESSION_KEY, "active");
    } catch {
      // Session markers are optional.
    }

    const markSessionClosed = () => {
      try {
        window.localStorage.setItem(SESSION_KEY, "closed");
      } catch {
        // Ignore storage failures during shutdown.
      }
    };

    window.addEventListener("beforeunload", markSessionClosed);

    void (async () => {
      try {
        if (previousSessionWasActive) {
          let recovery = await loadRecoverySnapshot<
            MusicRecoveryPayload | { encryptedEnvelope: string }
          >(RECOVERY_KEY);
          let recoveryPayload: MusicRecoveryPayload | null = null;

          // Migrate recovery snapshots written by older versions to localStorage.
          if (!recovery) {
            const rawLegacy = window.localStorage.getItem(RECOVERY_KEY);
            if (rawLegacy) {
              try {
                const legacy: unknown = JSON.parse(rawLegacy);
                if (
                  legacy &&
                  typeof legacy === "object" &&
                  "project" in legacy &&
                  legacy.project &&
                  typeof legacy.project === "object"
                ) {
                  const legacyRecord = legacy as Record<string, unknown>;
                  const legacyProject = legacy.project as Record<string, unknown>;
                  const parsedTime = typeof legacyRecord.savedAt === "string"
                    ? Date.parse(legacyRecord.savedAt)
                    : typeof legacyRecord.savedAt === "number"
                      ? legacyRecord.savedAt
                      : Date.now();
                  const savedAt = Number.isFinite(parsedTime) && parsedTime > 0
                    ? parsedTime
                    : Date.now();

                  const payload: MusicRecoveryPayload = {
                    project: parseMusicProject(JSON.stringify(legacy.project)),
                    vst3States: parseSavedVst3States(
                      legacyRecord.vst3States ??
                      legacyProject.vst3States ??
                      legacyProject.vst3,
                    ),
                  };

                  const bridge = window.katzMusicVault;
                  const storedData = bridge
                    ? { encryptedEnvelope: await bridge.encryptText(JSON.stringify(payload)) }
                    : payload;
                  await saveRecoverySnapshot(RECOVERY_KEY, storedData, savedAt);
                  recovery = {
                    version: 1,
                    savedAt,
                    data: storedData,
                  };
                  recoveryPayload = payload;
                }
              } catch {
                // Leave an unreadable legacy snapshot untouched.
              }
            }
          }

          if (recovery?.data) {
            if ("encryptedEnvelope" in recovery.data) {
              const bridge = window.katzMusicVault;
              if (!bridge) throw new Error("The native vault is required for encrypted recovery.");

              const decoded: unknown = JSON.parse(
                await bridge.decryptText(recovery.data.encryptedEnvelope),
              );
              if (
                !decoded || typeof decoded !== "object" || Array.isArray(decoded) ||
                !("project" in decoded) || !decoded.project ||
                typeof decoded.project !== "object"
              ) {
                throw new Error("The encrypted recovery snapshot is invalid.");
              }

              const record = decoded as Record<string, unknown>;
              recoveryPayload = {
                project: parseMusicProject(JSON.stringify(record.project)),
                vst3States: parseSavedVst3States(record.vst3States),
              };
            } else if ("project" in recovery.data) {
              recoveryPayload = recovery.data;

              // Upgrade older plaintext IndexedDB snapshots after the vault is unlocked.
              const bridge = window.katzMusicVault;
              if (bridge) {
                const encryptedEnvelope = await bridge.encryptText(
                  JSON.stringify(recoveryPayload),
                );
                const storedData = { encryptedEnvelope };
                await saveRecoverySnapshot(
                  RECOVERY_KEY,
                  storedData,
                  recovery.savedAt,
                );
                recovery = {
                  version: 1,
                  savedAt: recovery.savedAt,
                  data: storedData,
                };
              }
            }
          }

          if (active && recovery && recoveryPayload?.project) {
            const primaryTime = Number(
              window.localStorage.getItem(PRIMARY_SAVED_AT_KEY) ?? 0,
            );
            const primarySavedAt = Number.isFinite(primaryTime)
              ? Math.max(0, primaryTime)
              : 0;

            if (isRecoveryNewer(recovery, primarySavedAt)) {
              const recovered = parseMusicProject(
                JSON.stringify(recoveryPayload.project),
              );
              const savedAt = new Date(recovery.savedAt).toLocaleString();

              const shouldRecover = window.confirm(
                `KatZ Studio did not close normally.\\n\\n` +
                `A recovery snapshot from ${savedAt} is available.\\n\\n` +
                `Restore the recovered project?`,
              );

              if (shouldRecover) {
                projectHistoryRef.current = [recovered];
                historyIndexRef.current = 0;

                const recoveryProject = recoveryPayload.project as unknown as
                  Record<string, unknown>;
                vst3ProjectStatesRef.current = parseSavedVst3States(
                  recoveryPayload.vst3States ??
                  recoveryProject.vst3States ??
                  recoveryProject.vst3,
                );

                setProject(recovered);
                resetBarNavigation(recovered.bars.length);
                setVst3StateRevision(revision => revision + 1);
              }
            }
          }
        }
      } catch {
        console.warn("Music recovery check failed.");
      } finally {
        if (active) setRecoveryReady(true);
      }
    })();

    return () => {
      active = false;
      window.removeEventListener("beforeunload", markSessionClosed);
      markSessionClosed();
    };
  }, [vaultGate]);

  // Maintain the primary localStorage save and an independent IndexedDB recovery copy.
  useEffect(() => {
    const bridge = window.katzMusicVault;
    if (!recoveryReady || ((IS_ELECTRON_RUNTIME || bridge) && vaultGate !== "unlocked")) return;

    const revision = ++autosaveRevisionRef.current;
    const vst3States = [...vst3ProjectStatesRef.current];
    const savedAt = Date.now();
    const serialized = JSON.stringify({ ...project, vst3States });
    const recoveryPayload: MusicRecoveryPayload = { project, vst3States };

    const persist = async () => {
      if (revision !== autosaveRevisionRef.current) return;

      if (bridge) {
        const encryptedEnvelope = await bridge.encryptText(serialized);
        if (revision !== autosaveRevisionRef.current) return;

        try {
          window.localStorage.setItem(STORAGE_KEY, encryptedEnvelope);
          window.localStorage.setItem(PRIMARY_SAVED_AT_KEY, String(savedAt));
        } catch {
          // The independent IndexedDB recovery copy may still succeed.
        }

        await saveRecoverySnapshot(
          RECOVERY_KEY,
          { encryptedEnvelope },
          savedAt,
        );
      } else {
        await saveRecoverySnapshot(RECOVERY_KEY, recoveryPayload, savedAt);
        if (revision !== autosaveRevisionRef.current) return;

        try {
          window.localStorage.setItem(STORAGE_KEY, serialized);
          window.localStorage.setItem(PRIMARY_SAVED_AT_KEY, String(savedAt));
        } catch {
          // The independent IndexedDB recovery copy may still succeed.
        }
      }

      if (revision === autosaveRevisionRef.current) {
        try {
          window.localStorage.removeItem(RECOVERY_KEY);
        } catch {
          // Ignore optional legacy cleanup failures.
        }
      }
    };

    autosaveQueueRef.current = autosaveQueueRef.current
      .then(persist, persist)
      .catch(() => {
        console.warn("Music project autosave failed.");
      });

    return () => {
      if (autosaveRevisionRef.current === revision) {
        autosaveRevisionRef.current += 1;
      }
    };
  }, [project, vst3StateRevision, recoveryReady, vaultGate]);


  useEffect(() => {
    try {
      window.localStorage.setItem(
        PREFERENCES_STORAGE_KEY,
        JSON.stringify(preferences),
      );
    } catch {
      // Preferences storage is optional.
    }
  }, [preferences]);

  useEffect(() => {
    const context = contextRef.current;
    if (!context || context.state === "closed") return;

    const nodes = mixerNodesRef.current;
    if (nodes) disconnectVst3Processor(nodes);

    contextRef.current = null;
    noiseRef.current = null;
    mixerNodesRef.current = null;
    setMeterSources(null);
    setAudioPerformance(null);
    drumSamplesRef.current = { kick: null, snare: null, hat: null };

    void context.close().catch(() => undefined);
  }, [preferences.latencyMode]);

  useEffect(() => {
    const context = contextRef.current;
    if (!meterSources || !context || context.state === "closed") {
      setAudioPerformance(null);
      return;
    }

    const updateContextDiagnostics = () => {
      setAudioPerformance({
        ...getMusicAudioLatencyMetrics(context),
        contextState: context.state,
        scheduler: null,
      });
    };

    updateContextDiagnostics();
    context.addEventListener("statechange", updateContextDiagnostics);
    return () => {
      context.removeEventListener("statechange", updateContextDiagnostics);
    };
  }, [meterSources]);

  const setTempo = (value: number) => {
    if (
      playingRef.current &&
      audioClipsRef.current.some((clip) => clip.tempoSync === true)
    ) return;
    commitProject((current) => ({ ...current, bpm: clampMusicBpm(value) }));
  };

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

  const vst3AutomationTargets = (() => {
    const options = new Map<MusicAutomationTarget, {
      value: MusicAutomationTarget;
      label: string;
    }>();

    for (const lane of project.automation) {
      if (
        !lane.pluginClassId ||
        typeof lane.pluginParameterId !== "number"
      ) continue;

      const value = createVst3AutomationTarget(
        lane.pluginClassId,
        lane.pluginParameterId,
      );
      if (!value || value !== lane.target) continue;

      const name = lane.pluginParameterName || `Parameter ${lane.pluginParameterId}`;
      options.set(value, {
        value,
        label: `Saved VST3 · ${name} · ${lane.pluginClassId.slice(0, 8)}`,
      });
    }

    if (vst3AutomationParameters) {
      for (const parameter of vst3AutomationParameters.parameters) {
        if (parameter.readOnly) continue;

        const value = createVst3AutomationTarget(
          vst3AutomationParameters.classId,
          parameter.id,
        );
        if (!value) continue;

        options.set(value, {
          value,
          label: `VST3 · ${parameter.name}`,
        });
      }
    }

    return [...options.values()];
  })();

  const selectAutomationTarget = (target: MusicAutomationTarget) => {
    selectedAutomationTargetRef.current = target;
    setSelectedAutomationTarget(target);
  };

  const toggleAutomationWrite = () => {
    const armed = !automationWriteArmedRef.current;
    automationWriteArmedRef.current = armed;
    setAutomationWriteArmed(armed);
  };

  const recordAutomationForControl = (
    current: Project,
    target: MusicAutomationTarget,
    value: number,
    metadata?: Pick<
      MusicAutomationLane,
      "pluginClassId" | "pluginParameterId" | "pluginParameterName"
    >,
  ): Project => {
    if (selectedAutomationTargetRef.current !== target) return current;

    const automation = recordMusicAutomationValue(
      current.automation,
      {
        armed: automationWriteArmedRef.current,
        playing: playingRef.current,
        step: playheadStepRef.current,
      },
      target,
      value,
      metadata,
    );

    return automation === current.automation
      ? current
      : { ...current, automation };
  };

  const setMasterVolume = (value: number) =>
    commitProject((current) => {
      const masterVolume = clampMusicMasterVolume(value);
      const next = { ...current, masterVolume };
      return recordAutomationForControl(next, "masterVolume", masterVolume);
    });

  const updateMixer = (track: MusicMixerTrack, patch: Partial<MusicMixer["kick"]>) =>
    commitProject((current) => {
      const next = {
        ...current,
        mixer: {
          ...current.mixer,
          [track]: { ...current.mixer[track], ...patch },
        },
      };

      if (typeof patch.volume === "number") {
        return recordAutomationForControl(
          next, `${track}Volume` as MusicAutomationTarget, patch.volume,
        );
      }
      if (typeof patch.pan === "number") {
        return recordAutomationForControl(
          next, `${track}Pan` as MusicAutomationTarget, patch.pan,
        );
      }
      return next;
    });

  const updateAutomationPoint = useCallback((
    target: MusicAutomationTarget,
    previousStep: number | null,
    point: MusicAutomationPoint,
  ) => commitProject((current) => {
    const lane = current.automation.find((item) => item.target === target);
    const points = (lane?.points ?? []).filter(
      (item) => item.step !== previousStep && item.step !== point.step
    );
    points.push(point);
    points.sort((a, b) => a.step - b.step);

    const automation = current.automation.filter((item) => item.target !== target);
    const pluginMatch = /^vst3:([0-9a-f]{32}):([0-9]{1,10})$/i.exec(target);
    let pluginMetadata: Pick<
      MusicAutomationLane,
      "pluginClassId" | "pluginParameterId" | "pluginParameterName"
    > = {};

    if (pluginMatch) {
      const pluginClassId = pluginMatch[1].toLowerCase();
      const pluginParameterId = Number(pluginMatch[2]);
      const liveName = activeVst3ClassIdRef.current === pluginClassId
        ? vst3ParametersRef.current.find(
            parameter => parameter.id === pluginParameterId
          )?.name
        : undefined;
      const pluginParameterName = liveName ?? lane?.pluginParameterName;

      pluginMetadata = {
        pluginClassId,
        pluginParameterId,
        ...(pluginParameterName
          ? { pluginParameterName: pluginParameterName.slice(0, 128) }
          : {}),
      };
    }

    automation.push({ ...(lane ?? {}), ...pluginMetadata, target, points });
    return { ...current, automation };
  }), [commitProject]);

  const deleteAutomationPoint = useCallback((
    target: MusicAutomationTarget,
    step: number,
  ) => commitProject((current) => {
    const lane = current.automation.find((item) => item.target === target);
    if (!lane) return current;

    const points = lane.points.filter((point) => point.step !== step);
    const automation = current.automation.filter((item) => item.target !== target);
    if (points.length) automation.push({ ...lane, points });
    return { ...current, automation };
  }), [commitProject]);

  const clearAutomationLane = useCallback((target: MusicAutomationTarget) =>
    commitProject((current) => {
      const automation = current.automation.filter((item) => item.target !== target);
      return automation.length === current.automation.length
        ? current : { ...current, automation };
    }), [commitProject]);

  const applySelectedTemplate = () => {
    const template = MUSIC_STARTER_TEMPLATES.find(
      (item) => item.id === selectedTemplateId
    );
    if (!template) return;

    const pattern = createStarterPattern(template);
    const notes = template.notes.map((note) => ({ ...note }));

    commitProject((current) => {
      const bars = Array.from({ length: current.bars.length }, () =>
        cloneMusicBar({ pattern, notes, startStep: 0, endStep: STEPS })
      );

      return {
        ...current,
        bpm: template.bpm,
        pattern: bars[0].pattern,
        notes: bars[0].notes,
        bars,
        arrangement: Array(current.bars.length).fill(true),
        instrument: {
          ...current.instrument,
          waveform: template.waveform,
          filterCutoff: template.filterCutoff,
        },
        automation: [],
      };
    });

    setSelectedBar(0);
    setSelectedInstrumentPreset("manual");
  };

  const updateInstrument = (patch: Partial<Project["instrument"]>) => {
    setSelectedInstrumentPreset("manual");
    commitProject((current) => {
      const next = {
        ...current,
        instrument: { ...current.instrument, ...patch },
      };
      return typeof patch.filterCutoff === "number"
        ? recordAutomationForControl(next, "filterCutoff", patch.filterCutoff)
        : next;
    });
  };

  const applyInstrumentPreset = (id: string) => {
    if (id === "manual") {
      setSelectedInstrumentPreset("manual");
      return;
    }

    const isBuiltIn = id.startsWith("builtin:");
    const name = id.slice(id.indexOf(":") + 1);
    const preset = isBuiltIn
      ? MUSIC_BUILT_IN_PRESETS.find((item) => item.name === name)
      : instrument.presets.find((item) => item.name === name);

    if (!preset) return;

    commitProject((current) => ({
      ...current,
      instrument: { ...current.instrument, ...preset.settings },
    }));
    setSelectedInstrumentPreset(id);
  };

  const saveInstrumentPreset = () => {
    const name = newInstrumentPresetName.trim().slice(0, 32);
    if (!name) return;

    const { presets, ...settings } = instrument;
    const nextPresets = [
      ...presets.filter((preset) => preset.name.toLowerCase() !== name.toLowerCase()),
      { name, settings },
    ].slice(-32);

    updateInstrument({ presets: nextPresets });
    setSelectedInstrumentPreset(`custom:${name}`);
  };

  const deleteSelectedInstrumentPreset = () => {
    if (!selectedInstrumentPreset.startsWith("custom:")) return;
    const name = selectedInstrumentPreset.slice("custom:".length);
    updateInstrument({
      presets: instrument.presets.filter((preset) => preset.name !== name),
    });
  };

  const updateEffects = (patch: Partial<Project["effects"]>) =>
    commitProject((current) => ({
      ...current,
      effects: { ...current.effects, ...patch },
    }));

  const updateSelectedBar = useCallback((
    updater: (bar: Project["bars"][number]) => Project["bars"][number],
  ) => commitProject((current) => {
    const currentBar = current.bars[selectedBar];
    if (!currentBar) return current;
    const updatedBar = updater(currentBar);
    if (updatedBar === currentBar) return current;
    const bars = [...current.bars];
    bars[selectedBar] = updatedBar;
    return { ...current, bars, pattern: bars[0].pattern, notes: bars[0].notes };
  }), [selectedBar, commitProject]);

  const cloneClip = (clip: Project["bars"][number]): Project["bars"][number] =>
    cloneMusicBar(clip);

  const copySelectedClip = useCallback(() => {
    setClipClipboard(
      copyMusicBarGroup(project.bars, project.arrangement, selectedBars)
    );
  }, [project.bars, project.arrangement, selectedBars]);

  const pasteClip = useCallback(() => {
    if (!clipClipboard?.length) return;

    const targets = clipClipboard.map((item) => selectedBar + item.offset);
    if (targets.some((index) => index < 0 || index >= project.bars.length)) {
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
      setAudioError("");
    }
  }, [clipClipboard, selectedBar, project.bars.length, commitProject]);

  const addArrangementBar = () => {
    if (recording || exporting) return;

    const previousLastBar = project.bars.length - 1;
    let addedIndex: number | null = null;
    commitProject((current) => {
      const result = appendMusicBar(current.bars, current.arrangement);
      if (!result) return current;

      addedIndex = result.bars.length - 1;
      return {
        ...current,
        bars: result.bars,
        arrangement: result.arrangement,
      };
    });

    if (addedIndex === null) return;
    setSelectedBar(addedIndex);
    setSelectedBars([addedIndex]);
    selectionAnchorRef.current = addedIndex;
    if (loopEndBar === previousLastBar) setLoopEndBar(addedIndex);
    setAudioError("");
  };

  const removeSelectedArrangementBar = () => {
    if (recording || exporting || project.bars.length <= 1) return;

    const removedIndex = selectedBar;
    if (!window.confirm(
      `Remove bar ${removedIndex + 1}? Its clip and automation points will be deleted. Later bars will move left.`
    )) return;

    let removed = false;
    commitProject((current) => {
      const result = removeMusicBarAt(
        current.bars,
        current.arrangement,
        current.automation,
        removedIndex,
      );
      if (!result) return current;

      removed = true;
      return {
        ...current,
        bars: result.bars,
        arrangement: result.arrangement,
        automation: result.automation,
        pattern: result.bars[0].pattern,
        notes: result.bars[0].notes,
      };
    });

    if (!removed) return;

    const nextLastBar = project.bars.length - 2;
    const nextSelectedBar = Math.min(removedIndex, nextLastBar);
    setSelectedBar(nextSelectedBar);
    setSelectedBars([nextSelectedBar]);
    selectionAnchorRef.current = nextSelectedBar;
    setLoopStartBar((current) =>
      current > removedIndex ? current - 1 : Math.min(current, nextLastBar)
    );
    setLoopEndBar((current) =>
      current > removedIndex ? current - 1 : Math.min(current, nextLastBar)
    );
    setAudioError("");
  };

  const moveClipBetweenBars = (sourceIndex: number, destinationIndex: number) => {
    if (
      sourceIndex === destinationIndex ||
      sourceIndex < 0 || sourceIndex >= project.bars.length ||
      destinationIndex < 0 || destinationIndex >= project.bars.length
    ) return;

    commitProject((current) => {
      const bars = [...current.bars];
      if (!bars[sourceIndex] || !bars[destinationIndex]) return current;

      [bars[sourceIndex], bars[destinationIndex]] =
        [bars[destinationIndex], bars[sourceIndex]];

      return { ...current, bars, pattern: bars[0].pattern, notes: bars[0].notes };
    });
    setSelectedBar(destinationIndex);
  };

  const clearSelectedClip = useCallback(() => {
    updateSelectedBar((bar) => {
      const hasDrums = Object.values(bar.pattern).some((steps) =>
        steps.some(Boolean)
      );
      if (!hasDrums && bar.notes.length === 0 &&
          bar.startStep === 0 && bar.endStep === STEPS) return bar;

      return {
        ...bar,
        pattern: createEmptyMusicPattern(),
        notes: [],
        startStep: 0,
        endStep: STEPS,
      };
    });
  }, [updateSelectedBar]);

  const updateClipTrim = (
    index: number,
    values: { startStep?: number; endStep?: number },
  ) => commitProject((current) => {
    const clip = current.bars[index];
    if (!clip) return current;
    const startStep = values.startStep === undefined
      ? clip.startStep
      : Math.min(clip.endStep - 1, Math.max(0, Math.round(values.startStep)));
    const endStep = values.endStep === undefined
      ? clip.endStep
      : Math.max(startStep + 1, Math.min(STEPS, Math.round(values.endStep)));
    const bars = [...current.bars];
    bars[index] = { ...clip, startStep, endStep };
    return { ...current, bars };
  });

  const updateClipTrimFromPointer = (
    index: number,
    edge: "startStep" | "endStep",
    clientX: number,
    track: HTMLElement | null,
  ) => {
    const bounds = track?.getBoundingClientRect();
    if (!bounds || bounds.width <= 0) return;

    const progress = Math.max(0, Math.min(1, (clientX - bounds.left) / bounds.width));
    const step = Math.round(progress * STEPS);
    updateClipTrim(index, edge === "startStep"
      ? { startStep: step }
      : { endStep: step });
  };

  const adjustClipTrimFromKey = (
    index: number,
    edge: "startStep" | "endStep",
    key: string,
  ) => {
    const clip = project.bars[index];
    if (!clip) return;
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(key)) return;

    const isStart = edge === "startStep";
    const current = isStart ? clip.startStep : clip.endStep;
    const minimum = isStart ? 0 : clip.startStep + 1;
    const maximum = isStart ? clip.endStep - 1 : STEPS;
    const next = key === "Home" ? minimum
      : key === "End" ? maximum
      : key === "ArrowLeft" ? current - 1
      : current + 1;

    updateClipTrim(index, isStart
      ? { startStep: next }
      : { endStep: next });
  };

  const clearSelectedClips = () => {
    const indices = [...new Set(selectedBars)]
      .filter((index) => Number.isInteger(index) && index >= 0 && index < project.bars.length);
    if (!indices.length) return;

    const labels = [...indices].sort((a, b) => a - b)
      .map((index) => index + 1).join(", ");
    if (!window.confirm(`Clear all drum and melody content in bar(s) ${labels}?`)) {
      return;
    }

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

  const updateSelectedClipsMute = (muted: boolean) => {
    const selected = new Set(selectedBars);
    if (!selected.size) return;
    commitProject((current) => ({
      ...current,
      arrangement: current.arrangement.map((active, index) =>
        selected.has(index) ? !muted : active
      ),
    }));
  };

  const duplicateClipToNextBar = () => {
    const nextBar = selectedBar + 1;
    if (nextBar >= project.bars.length) return;

    commitProject((current) => {
      const source = current.bars[selectedBar] ?? activeClip;
      const bars = current.bars.map((bar, index) =>
        index === nextBar ? cloneClip(source) : bar
      );
      return { ...current, bars, pattern: bars[0].pattern, notes: bars[0].notes };
    });
    setSelectedBar(nextBar);
  };

  const duplicateSelectedBars = () => {
    const sourceIndices = [...new Set(selectedBars)]
      .filter((index) => Number.isInteger(index) && index >= 0 && index < project.bars.length)
      .sort((a, b) => a - b);
    if (!sourceIndices.length) return;

    const first = sourceIndices[0];
    const last = sourceIndices[sourceIndices.length - 1];
    const targets = sourceIndices.map((index) => last + 1 + index - first);

    if (targets[targets.length - 1] >= project.bars.length) {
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
      setAudioError("");
    }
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

  const toggleNote = useCallback((pitch: number, start: number) => {
    updateSelectedBar((bar) => ({
      ...bar, notes: toggleMusicNote(bar.notes, pitch, start),
    }));
  }, [updateSelectedBar]);

  const updateNote = useCallback((
    pitch: number,
    start: number,
    patch: Partial<Pick<MusicNote, "length" | "velocity">>,
  ) => updateSelectedBar((bar) => {
    const notes = updateMusicNote(bar.notes, pitch, start, patch);
    return notes === bar.notes ? bar : { ...bar, notes };
  }), [updateSelectedBar]);

  const moveNote = useCallback((
    pitch: number,
    start: number,
    nextPitch: number,
    nextStart: number,
  ): boolean => {
    let moved = false;
    commitProject((current) => {
      const currentBar = current.bars[selectedBar];
      if (!currentBar) return current;
      const notes = moveMusicNote(currentBar.notes, pitch, start, nextPitch, nextStart);
      if (notes === currentBar.notes) return current;
      moved = true;
      const bars = [...current.bars];
      bars[selectedBar] = { ...currentBar, notes };
      return { ...current, bars, pattern: bars[0].pattern, notes: bars[0].notes };
    });
    return moved;
  }, [selectedBar, commitProject]);

  const quantizeNote = useCallback((
    pitch: number, start: number, gridSteps: number,
  ): number | null => {
    let resultStart: number | null = null;

    commitProject(current => {
      const currentBar = current.bars[selectedBar];
      if (!currentBar) return current;

      const notes = quantizeMusicNote(currentBar.notes, pitch, start, gridSteps);
      if (notes === currentBar.notes) return current;

      const expectedStart = Math.max(
        0, Math.min(15, Math.round(start / gridSteps) * gridSteps)
      );
      const result = notes.find(n => n.pitch === pitch && n.start === expectedStart);
      if (!result) return current;

      resultStart = result.start;
      const bars = [...current.bars];
      bars[selectedBar] = { ...currentBar, notes };
      return { ...current, bars, pattern: bars[0].pattern, notes: bars[0].notes };
    });

    return resultStart;
  }, [selectedBar, commitProject]);

  const deleteNotes = useCallback((
    targets: Array<Pick<MusicNote, "pitch" | "start">>,
  ) => {
    const keys = new Set(targets.map(({ pitch, start }) => `${pitch}:${start}`));
    updateSelectedBar((bar) => {
      const remaining = bar.notes.filter(
        (note) => !keys.has(`${note.pitch}:${note.start}`)
      );
      return remaining.length === bar.notes.length
        ? bar : { ...bar, notes: remaining };
    });
  }, [updateSelectedBar]);

  const duplicateNotes = useCallback((
    targets: MusicNote[],
  ): Array<{ pitch: number; start: number }> | null => {
    let created: Array<{ pitch: number; start: number }> | null = null;

    commitProject((current) => {
      const bar = current.bars[selectedBar];
      if (!bar || !targets.length) return current;

      const keys = new Set(targets.map(({ pitch, start }) => `${pitch}:${start}`));
      const source = bar.notes.filter(
        (note) => keys.has(`${note.pitch}:${note.start}`)
      );
      if (source.length !== keys.size) return current;

      const placement = placeMusicNoteGroup(bar.notes, source);
      if (!placement) return current;

      created = placement.created;
      const bars = [...current.bars];
      bars[selectedBar] = { ...bar, notes: placement.notes };
      return { ...current, bars, pattern: bars[0].pattern, notes: bars[0].notes };
    });

    return created;
  }, [selectedBar, commitProject]);

  const pasteNotes = useCallback((
    sourceNotes: MusicNote[],
  ): Array<{ pitch: number; start: number }> | null => {
    let created: Array<{ pitch: number; start: number }> | null = null;

    commitProject((current) => {
      const bar = current.bars[selectedBar];
      if (!bar || !sourceNotes.length) return current;

      const placement = placeMusicNoteGroup(bar.notes, sourceNotes);
      if (!placement) return current;

      created = placement.created;
      const bars = [...current.bars];
      bars[selectedBar] = { ...bar, notes: placement.notes };
      return { ...current, bars, pattern: bars[0].pattern, notes: bars[0].notes };
    });

    return created;
  }, [selectedBar, commitProject]);

  const transposeNotes = useCallback((
    targets: MusicNote[],
    semitones: number,
  ): Array<{ pitch: number; start: number }> | null => {
    let movedKeys: Array<{ pitch: number; start: number }> | null = null;
    if (!Number.isInteger(semitones) || semitones === 0) return null;

    const keys = new Set(targets.map(({ pitch, start }) => `${pitch}:${start}`));
    commitProject((current) => {
      const bar = current.bars[selectedBar];
      if (!bar || !keys.size) return current;

      const moving = bar.notes.filter((note) => keys.has(`${note.pitch}:${note.start}`));
      if (moving.length !== keys.size) return current;

      const moved = moving.map((note) => ({ ...note, pitch: note.pitch + semitones }));
      if (moved.some((note) => note.pitch < 60 || note.pitch > 83)) return current;

      const remaining = bar.notes.filter(
        (note) => !keys.has(`${note.pitch}:${note.start}`)
      );
      const collision = moved.some((candidate) =>
        remaining.some((existing) =>
          existing.pitch === candidate.pitch &&
          candidate.start < existing.start + existing.length &&
          candidate.start + candidate.length > existing.start
        )
      );
      if (collision) return current;

      const notes = [...remaining, ...moved].sort(
        (a, b) => a.start - b.start || a.pitch - b.pitch
      );
      movedKeys = moved.map(({ pitch, start }) => ({ pitch, start }));
      const bars = [...current.bars];
      bars[selectedBar] = { ...bar, notes };
      return { ...current, bars, pattern: bars[0].pattern, notes: bars[0].notes };
    });

    return movedKeys;
  }, [selectedBar, commitProject]);

  const ensureAudioClipBuffers = async (
    context: AudioContext,
    targetProject: Project,
    generation: number,
  ) => {
    const assetsById = new Map(
      targetProject.audioAssets.map((asset) => [asset.id, asset])
    );
    const requiredIds = [...new Set(
      targetProject.audioClips.map((clip) => clip.assetId)
    )];
    const bridge = window.katzMusicVault;
    const vault = bridge ? {
      encryptAudioChunk: (
        id: string, index: number, count: number, bytes: Uint8Array
      ) => bridge.encryptAudioChunk(id, index, count, bytes),
      decryptAudioChunk: (
        id: string, index: number, count: number, envelope: string
      ) => bridge.decryptAudioChunk(id, index, count, envelope),
    } : undefined;

    for (const assetId of requiredIds) {
      if (generation !== audioClipLoadGenerationRef.current) return;

      const asset = assetsById.get(assetId);
      if (!asset) {
        throw new Error(`Audio clip references missing asset ${assetId}.`);
      }
      if (
        (IS_ELECTRON_RUNTIME || Boolean(bridge) || asset.encrypted) &&
        vaultGate !== "unlocked"
      ) {
        throw new Error("Unlock the Music Studio vault before playing encrypted audio clips.");
      }
      if (audioClipBuffersRef.current.has(assetId)) continue;

      const bytes = await audioAssetStore.getAssetBytes(
        assetId,
        vault ? { vault } : {},
      );
      let decodeBuffer: ArrayBuffer | null = new ArrayBuffer(bytes.byteLength);

      try {
        if (generation !== audioClipLoadGenerationRef.current) return;
        new Uint8Array(decodeBuffer).set(bytes);

        const decoded = await context.decodeAudioData(decodeBuffer);
        decodeBuffer = null;

        if (generation !== audioClipLoadGenerationRef.current) return;
        if (
          !Number.isFinite(decoded.duration) ||
          decoded.duration <= 0 ||
          decoded.duration + 0.05 < asset.durationSeconds
        ) {
          throw new Error(`Decoded audio duration does not match "${asset.name}".`);
        }

        audioClipBuffersRef.current.set(assetId, decoded);
      } finally {
        bytes.fill(0);
        if (decodeBuffer?.byteLength) {
          new Uint8Array(decodeBuffer).fill(0);
        }
      }
    }

    // Prepare synced clip regions before playback begins.
    for (const clip of targetProject.audioClips) {
      if (!clip.tempoSync) continue;
      if (generation !== audioClipLoadGenerationRef.current) return;

      const cacheKey = getMusicAudioClipTempoCacheKey(
        clip, targetProject.bpm, context.sampleRate,
      );
      if (audioClipTempoBuffersRef.current.has(cacheKey)) continue;

      const sourceBuffer = audioClipBuffersRef.current.get(clip.assetId);
      if (!sourceBuffer) {
        throw new Error(`Audio clip asset "${clip.assetId}" could not be decoded.`);
      }

      const stretched = await createMusicAudioClipTempoSyncedBuffer(
        context, sourceBuffer, clip, targetProject.bpm,
      );
      if (generation !== audioClipLoadGenerationRef.current) return;
      audioClipTempoBuffersRef.current.set(cacheKey, stretched);
    }
  };

  const clearAudioClipPlayback = () => {
    audioClipLoadGenerationRef.current += 1;

    const sources = new Set([
      ...audioClipSourcesRef.current,
      ...activeAudioClipSourcesRef.current.values(),
    ]);
    for (const source of sources) {
      try { source.stop(); } catch { /* Already stopped. */ }
      try { source.disconnect(); } catch { /* Already disconnected. */ }
    }

    audioClipSourcesRef.current.clear();
    activeAudioClipSourcesRef.current.clear();
    clearMusicAudioClipBuffers(audioClipBuffersRef.current);
    clearMusicAudioClipBuffers(audioClipTempoBuffersRef.current);
  };

  const start = async () => {
    if (audioClipStartInFlightRef.current || playingRef.current) return;
    audioClipStartInFlightRef.current = true;
    const generation = ++audioClipLoadGenerationRef.current;
    setAudioClipLoading(project.audioClips.length > 0);

    try {
      let context = contextRef.current;
      if (!context || context.state === "closed") {
        context = new AudioContext({ latencyHint: preferences.latencyMode });
        contextRef.current = context;
        noiseRef.current = makeNoise(context);
        mixerNodesRef.current = createMixerNodes(context);
      }
      if (!mixerNodesRef.current) mixerNodesRef.current = createMixerNodes(context);

      if (project.audioClips.length) {
        await ensureAudioClipBuffers(context, project, generation);
        if (generation !== audioClipLoadGenerationRef.current) return;
      }

      const meterNodes = mixerNodesRef.current;
      if (meterNodes) setMeterSources(getMusicMeterSources(meterNodes));
      if (context.state === "suspended") await context.resume();
      await ensureMusicMasterLimiter(context, mixerNodesRef.current!);
      await connectVst3Processor(
        context,
        mixerNodesRef.current!,
        setAudioError,
        activeVst3ClassIdRef.current
          ? vst3SidechainsRef.current[activeVst3ClassIdRef.current] ?? {}
          : {},
      );
      drumSamplesRef.current = await decodeDrumSamples(context, project.drumSamples);
      applyMixerSettings(mixerNodesRef.current, mixerRef.current);
      applyMasterVolumeSettings(mixerNodesRef.current, masterVolume);
      applyEffectsSettings(mixerNodesRef.current, effectsRef.current);
      setAudioError("");
      playheadStepRef.current = -1;
      playingRef.current = true;
      setPlaying(true);
    } catch (error) {
      setAudioError(error instanceof Error
        ? `Audio could not start: ${error.message}`
        : "Audio could not start. Check the system audio output and try again.");
    } finally {
      audioClipStartInFlightRef.current = false;
      setAudioClipLoading(false);
    }
  };

  const handleVst3ParameterChange = useCallback((
    classId: string,
    id: number,
    name: string,
    value: number,
  ) => {
    const target = createVst3AutomationTarget(classId, id);
    if (
      !target ||
      activeVst3ClassIdRef.current !== classId.toLowerCase() ||
      selectedAutomationTargetRef.current !== target
    ) return;

    commitProject(current => {
      const automation = recordMusicAutomationValue(
        current.automation,
        {
          armed: automationWriteArmedRef.current,
          playing: playingRef.current,
          step: playheadStepRef.current,
        },
        target,
        value,
        {
          pluginClassId: classId.toLowerCase(),
          pluginParameterId: id,
          pluginParameterName: name.slice(0, 128),
        },
      );

      return automation === current.automation
        ? current
        : { ...current, automation };
    });
  }, [commitProject]);

  const handleVst3PluginParametersChange = useCallback((
    classId: string | null,
    parameters: Vst3Parameter[],
  ) => {
    const normalizedClassId = classId?.toLowerCase() ?? null;
    activeVst3ClassIdRef.current = normalizedClassId;
    vst3ParametersRef.current = parameters;
    setVst3AutomationParameters(
      normalizedClassId
        ? { classId: normalizedClassId, parameters }
        : null
    );
  }, []);

  const handleVst3PluginStateSave = useCallback((saved: Vst3SavedState) => {
    const current = vst3ProjectStatesRef.current;
    const index = current.findIndex(state => state.classId === saved.classId);
    const next = [...current];

    if (index >= 0) next[index] = saved;
    else next.push(saved);

    if (next.length > 16) {
      throw new Error("A project can store state for up to 16 VST3 plugins.");
    }
    const totalSize = next.reduce(
      (sum, state) => sum + state.component.length + state.controller.length, 0
    );
    if (totalSize > 90000000) {
      throw new Error("Saved VST3 states exceed the project size limit.");
    }

    vst3ProjectStatesRef.current = next;
    setVst3StateRevision(revision => revision + 1);
  }, []);

  const handleVst3SidechainRouteChange = useCallback((
    busIndex: number,
    track: MusicMixerTrack | null,
  ) => {
    const classId = activeVst3ClassIdRef.current;
    if (!classId || !Number.isInteger(busIndex) || busIndex < 0) return;

    commitProject(current => {
      const currentRouting = current.vst3Sidechains[classId] ?? {};
      const key = String(busIndex);

      if (track && currentRouting[key] === track) return current;
      if (!track && !(key in currentRouting)) return current;

      const nextRouting = { ...currentRouting };
      if (track && MIXER_TRACKS.includes(track)) {
        nextRouting[key] = track;
      } else {
        delete nextRouting[key];
      }

      const nextSidechains = { ...current.vst3Sidechains };
      if (Object.keys(nextRouting).length > 0) {
        nextSidechains[classId] = nextRouting;
      } else {
        delete nextSidechains[classId];
      }

      return { ...current, vst3Sidechains: nextSidechains };
    });
  }, [commitProject]);

  const handleVst3PluginChange = useCallback(async (
    loaded: boolean,
    audioReady: boolean,
    instrument: boolean,
    classId: string | null
  ) => {
    activeVst3ClassIdRef.current = loaded && classId
      ? classId.toLowerCase()
      : null;
    if (!loaded) {
      vst3ParametersRef.current = [];
      setVst3AutomationParameters(null);
      const nodes = mixerNodesRef.current;
      if (nodes) disconnectVst3Processor(nodes);
      return;
    }

    const nodes = mixerNodesRef.current;

    const savedStates = vst3ProjectStatesRef.current;
    const pendingState = savedStates.find(state => state.classId === classId);
    const stateMismatch = savedStates.length > 0 && !pendingState;
    if (pendingState) {
      const bridge = window.katzVst3;
      if (!bridge) return;
      const restored = await bridge.sendCommand({
        action: "loadState",
        component: pendingState.component,
        controller: pendingState.controller,
      });
      if (!restored.ok) {
        throw new Error(restored.error || "Could not restore the saved VST3 state.");
      }
      // Retain the restored snapshot for future autosaves and recovery.
    }

    if (!nodes) return;
    nodes.vst3Instrument = instrument;

    const context = contextRef.current;
    if (!context || context.state === "closed") return;
    if (!audioReady) {
      nodes.vst3Instrument = false;
      setAudioError("The loaded VST3 plugin does not have an active audio processor.");
      return;
    }

    try {
      await connectVst3Processor(
        context,
        nodes,
        setAudioError,
        activeVst3ClassIdRef.current
          ? vst3SidechainsRef.current[activeVst3ClassIdRef.current] ?? {}
          : {},
      );
      setAudioError(stateMismatch
        ? "The project has saved settings for a different VST3 plugin."
        : "");
    } catch (error) {
      setAudioError(error instanceof Error
        ? error.message : "Could not connect the VST3 audio processor.");
    }
  }, []);

  const stop = () => {
    audioClipLoadGenerationRef.current += 1;
    setAudioClipLoading(false);

    const context = contextRef.current;
    const stopTime = context && context.state !== "closed"
      ? context.currentTime
      : 0;

    for (const source of audioClipSourcesRef.current) {
      try { source.stop(stopTime); } catch { /* Already stopped. */ }
    }
    audioClipSourcesRef.current.clear();
    activeAudioClipSourcesRef.current.clear();
    const worklet = mixerNodesRef.current?.vst3Worklet;
    if (context && worklet) {
      worklet.port.postMessage({
        type: "transport",
        time: context.currentTime,
        step: Math.max(0, playheadStepRef.current),
        tempo: bpmRef.current,
        timeSigNumerator: 4,
        timeSigDenominator: 4,
        playing: false,
      });
    }

    playingRef.current = false;
    playheadStepRef.current = -1;
    setPlaying(false);
    updateMusicPlayhead(studioRef.current, -1, -1);
  };

  // Capture Space before the focused control handles it.
  useEffect(() => {
    const handlePlaybackShortcut = (event: KeyboardEvent) => {
      if (
        (event.code !== "Space" && event.key !== " ") ||
        event.repeat ||
        event.defaultPrevented ||
        event.shiftKey ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey
      ) return;

      const target = event.target;
      if (target instanceof Element) {
        const editing = target.closest(
          'input, textarea, select, [role="textbox"], ' +
          "[contenteditable]:not([contenteditable='false'])"
        );
        const playButton = target.closest(".music-play-button");
        const otherControl = target.closest(
          "button, a[href], [role='button'], [role='slider'], " +
          "[role='checkbox'], [role='switch']"
        );

        if (editing || (otherControl && !playButton)) return;
      }

      event.preventDefault();
      event.stopPropagation();

      if (playing) stop();
      else void start();
    };

    document.addEventListener("keydown", handlePlaybackShortcut, true);
    return () => {
      document.removeEventListener("keydown", handlePlaybackShortcut, true);
    };
  });

  const studioCommandActionsRef = useRef({
    undoProject, redoProject, copySelectedClip, pasteClip,
    recording, exporting, playing, stop, start,
  });
  useEffect(() => {
    studioCommandActionsRef.current = {
      undoProject, redoProject, copySelectedClip, pasteClip,
      recording, exporting, playing, stop, start,
    };
  });

  useEffect(() => {
    const handleStudioCommand = (event: Event) => {
      const request = (event as CustomEvent<StudioCommandRequest>).detail;
      if (!request) return;

      const actions = studioCommandActionsRef.current;
      switch (request.id) {
        case "music.undo":
          if (!actions.recording && !actions.exporting) actions.undoProject();
          break;
        case "music.redo":
        case "music.redo-y":
          if (!actions.recording && !actions.exporting) actions.redoProject();
          break;
        case "music.copy":
          if (!actions.recording && !actions.exporting) actions.copySelectedClip();
          break;
        case "music.paste":
          if (!actions.recording && !actions.exporting) actions.pasteClip();
          break;
        case "music.playback":
          if (actions.playing) actions.stop();
          else void actions.start();
          break;
      }
    };

    window.addEventListener(STUDIO_COMMAND_EVENT, handleStudioCommand);
    return () => window.removeEventListener(STUDIO_COMMAND_EVENT, handleStudioCommand);
  }, []);

  const importAudioAsset = async (file: File) => {
    if (audioAssetBusy) return;

    setAudioAssetBusy(true);
    let sourceBytes: Uint8Array | null = null;
    let decodeBuffer: ArrayBuffer | null = null;

    try {
      const isWav = file.name.toLowerCase().endsWith(".wav") ||
        ["audio/wav", "audio/x-wav", "audio/wave"].includes(file.type.toLowerCase());
      if (!isWav) throw new Error("Please choose a WAV audio file.");
      if (file.size < 1 || file.size > MUSIC_AUDIO_ASSET_MAX_BYTES) {
        throw new Error("Audio files must be between 1 byte and 512 MiB.");
      }
      if (project.audioAssets.length >= MAX_MUSIC_AUDIO_ASSETS) {
        throw new Error(`A project can contain at most ${MAX_MUSIC_AUDIO_ASSETS} audio assets.`);
      }

      const bridge = window.katzMusicVault;
      if ((IS_ELECTRON_RUNTIME || bridge) && vaultGate !== "unlocked") {
        throw new Error("Unlock the Music Studio vault before importing audio.");
      }

      const fileBuffer = await file.arrayBuffer();
      sourceBytes = new Uint8Array(fileBuffer);
      decodeBuffer = fileBuffer.slice(0);

      const decodeContext = contextRef.current && contextRef.current.state !== "closed"
        ? contextRef.current
        : new OfflineAudioContext(1, 1, 44100);
      const decoded = await decodeContext.decodeAudioData(decodeBuffer);
      decodeBuffer = null; // decodeAudioData may detach its input buffer.

      if (
        !Number.isFinite(decoded.duration) ||
        decoded.duration <= 0 ||
        decoded.duration > MUSIC_AUDIO_ASSET_MAX_DURATION_SECONDS
      ) {
        throw new Error("Audio duration must be greater than 0 and no more than 24 hours.");
      }

      const assetId = `audio_${globalThis.crypto.randomUUID()}`;
      const vault = bridge ? {
        encryptAudioChunk: (
          id: string,
          chunkIndex: number,
          chunkCount: number,
          bytes: Uint8Array,
        ) => bridge.encryptAudioChunk(id, chunkIndex, chunkCount, bytes),
        decryptAudioChunk: (
          id: string,
          chunkIndex: number,
          chunkCount: number,
          envelope: string,
        ) => bridge.decryptAudioChunk(id, chunkIndex, chunkCount, envelope),
      } : undefined;

      const stored = await audioAssetStore.putAsset(
        {
          assetId,
          name: file.name,
          mimeType: "audio/wav",
          durationSeconds: decoded.duration,
          bytes: sourceBytes,
        },
        vault ? { vault, requireEncryption: true } : {},
      );

      const audioAsset: MusicAudioAsset = {
        id: stored.id,
        name: stored.name,
        mimeType: stored.mimeType,
        byteLength: stored.byteLength,
        durationSeconds: stored.durationSeconds,
        sha256: stored.sha256,
        encrypted: stored.encrypted,
        createdAt: stored.createdAt,
      };

      commitProject((current) =>
        current.audioAssets.some((asset) => asset.id === audioAsset.id)
          ? current
          : { ...current, audioAssets: [...current.audioAssets, audioAsset] }
      );
      setSelectedAudioAssetId(audioAsset.id);
      setAudioError("");
    } catch (error) {
      setAudioError(error instanceof Error ? error.message : "Could not import audio file.");
    } finally {
      sourceBytes?.fill(0);
      if (decodeBuffer?.byteLength) new Uint8Array(decodeBuffer).fill(0);
      setAudioAssetBusy(false);
    }
  };

  const loadAudioAsset = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    try {
      await importAudioAsset(file);
    } finally {
      input.value = "";
    }
  };

  const addAudioClipToTimeline = () => {
    const asset = project.audioAssets.find(
      (item) => item.id === selectedAudioAssetId
    );
    if (!asset || project.audioClips.length >= MAX_MUSIC_AUDIO_CLIPS) return;

    const id = `clip_${globalThis.crypto.randomUUID()}`;
    const startStep = Math.min(selectedBar * STEPS, audioTimelineSteps - 1);

    const clip: MusicAudioClip = {
      id,
      assetId: asset.id,
      startStep,
      sourceStartSeconds: 0,
      sourceEndSeconds: asset.durationSeconds,
      gain: 1,
      fadeInSeconds: 0,
      fadeOutSeconds: 0,
      sourceBpm: project.bpm,
      tempoSync: false,
    };

    commitProject((current) => ({
      ...current,
      audioClips: [...current.audioClips, clip],
    }));
    setSelectedAudioClipId(id);
  };

  const splitSelectedAudioClip = () => {
    if (!selectedAudioClip) return;

    const sourceDuration = selectedAudioClip.sourceEndSeconds -
      selectedAudioClip.sourceStartSeconds;
    const timelineDuration = sourceDuration *
      getMusicAudioClipTempoRatio(selectedAudioClip, project.bpm);
    const midpointOffset = Math.max(
      1,
      Math.round(timelineDuration / 2 / getMusicStepDuration(project.bpm))
    );
    const splitAtStep = selectedAudioClip.startStep + midpointOffset;
    const nextId = `clip_${globalThis.crypto.randomUUID()}`;
    let didSplit = false;

    commitProject((current) => {
      const next = splitMusicAudioClip(
        current.audioClips,
        selectedAudioClip.id,
        splitAtStep,
        current.bpm,
        nextId,
      );
      if (next === current.audioClips) return current;
      didSplit = true;
      return { ...current, audioClips: next };
    });

    if (didSplit) setSelectedAudioClipId(nextId);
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

  const importDrumSampleRef = useRef(importDrumSample);
  useEffect(() => {
    importDrumSampleRef.current = importDrumSample;
  });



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

  const loadSampleSliceFile = useCallback(async (file: File) => {
    try {
      const isWav = file.name.toLowerCase().endsWith(".wav") ||
        ["audio/wav", "audio/x-wav", "audio/wave"].includes(file.type);
      if (!isWav) throw new Error("Please choose a WAV source file.");
      if (file.size === 0 || file.size > 8 * 1024 * 1024) {
        throw new Error("Slicer source WAV files must be between 1 byte and 8 MB.");
      }

      const context = contextRef.current && contextRef.current.state !== "closed"
        ? contextRef.current
        : new OfflineAudioContext(1, 1, 44100);
      const decoded = await context.decodeAudioData(await file.arrayBuffer());
      if (decoded.duration > 60 || decoded.length < 16) {
        throw new Error("Choose a WAV between 16 samples and 60 seconds long.");
      }

      setSampleSliceSource(decoded);
      setSampleSliceSourceName(file.name);
      setSampleSliceCount(4);
      setSampleSliceIndex(0);
      setAudioError("");
    } catch (error) {
      setAudioError(error instanceof Error ? error.message : "Could not decode source WAV.");
    }
  }, []);

  useEffect(() => {
    const handleSharedAsset = (event: Event) => {
      const request = (event as CustomEvent<StudioAssetUseRequest>).detail;
      if (!request || request.workspace !== "music") return;

      if (request.musicAction === "slicer") {
        if (request.asset.kind !== "audio") {
          setAudioError("Choose an audio WAV asset for the slicer.");
          return;
        }

        void fetchStudioAssetFile(request.asset)
          .then((file) => loadSampleSliceFile(file))
          .catch((error) => {
            setAudioError(
              error instanceof Error ? error.message : "Could not load shared WAV source."
            );
          });
        return;
      }

      if (request.asset.kind !== "audio" || !request.track) {
        setAudioError("Choose an audio WAV asset and a drum lane.");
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
  }, [loadSampleSliceFile]);

  const loadSampleSliceSource = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    try {
      await loadSampleSliceFile(file);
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
      const meterNodes = mixerNodesRef.current;
      if (meterNodes) setMeterSources(getMusicMeterSources(meterNodes));
      if (context.state === "suspended") await context.resume();
      await ensureMusicMasterLimiter(context, mixerNodesRef.current!);
      await connectVst3Processor(
        context,
        mixerNodesRef.current,
        setAudioError,
        activeVst3ClassIdRef.current
          ? vst3SidechainsRef.current[activeVst3ClassIdRef.current] ?? {}
          : {},
      );

      applyMixerSettings(mixerNodesRef.current, mixer);
      applyMasterVolumeSettings(mixerNodesRef.current, masterVolume);
      applyEffectsSettings(mixerNodesRef.current, effects);

      const slice = createSampleSlice(
        context, sampleSliceSource, sampleSliceCount, sampleSliceIndex,
      );
      playHit(
        context, noiseRef.current, sampleSliceTarget, context.currentTime + 0.02,
        mixerNodesRef.current.channels[sampleSliceTarget].gain,
        slice, { start: 0, end: 1, volume: 1, slices: 1 },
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
          ? resolve(reader.result)
          : reject(new Error("Could not encode WAV slice."));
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
          [sampleSliceTarget]: { start: 0, end: 1, volume: 1, slices: 1 },
        },
      }));
      drumSamplesRef.current = {
        ...drumSamplesRef.current,
        [sampleSliceTarget]: slice,
      };
      setAudioError("");
    } catch (error) {
      setAudioError(error instanceof Error ? error.message : "Could not assign sample slice.");
    }
  };

  const previewDrum = async (track: Track, sliceIndex = 0) => {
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
      const meterNodes = mixerNodesRef.current;
      if (meterNodes) setMeterSources(getMusicMeterSources(meterNodes));
      if (context.state === "suspended") await context.resume();
      await ensureMusicMasterLimiter(context, mixerNodesRef.current!);
      await connectVst3Processor(
        context,
        mixerNodesRef.current!,
        setAudioError,
        activeVst3ClassIdRef.current
          ? vst3SidechainsRef.current[activeVst3ClassIdRef.current] ?? {}
          : {},
      );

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
        sliceIndex,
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
    if (patchValues.slices !== undefined) {
      const choices = [1, 2, 4, 8, 16];
      next.slices = choices.reduce((best, candidate) =>
        Math.abs(candidate - patchValues.slices!) < Math.abs(best - patchValues.slices!)
          ? candidate : best, 1);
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


  const handleVaultBackup = async () => {
    const bridge = window.katzMusicVault;
    if (!bridge) return;

    setVaultBusy(true);
    setVaultError("");
    try {
      const result = await bridge.exportBackup();
      if (result.ok) {
        setVaultError("");
      }
    } catch (error) {
      setVaultError(error instanceof Error ? error.message : "Could not back up the vault.");
    } finally {
      setVaultBusy(false);
    }
  };

  const handleVaultRestore = async () => {
    const bridge = window.katzMusicVault;
    if (!bridge) return;

    setVaultBusy(true);
    setVaultError("");
    try {
      stop();
      clearAudioClipPlayback();
      // Prevent an autosave using the old vault key from finishing
      // after a replacement vault has been restored.
      autosaveRevisionRef.current += 1;
      await autosaveQueueRef.current;

      const result = await bridge.restoreBackup();
      if (!result.ok || result.cancelled || !result.status) return;

      stop();
      const emptyProject = parseMusicProject(null);
      projectHistoryRef.current = [emptyProject];
      historyIndexRef.current = 0;
      vst3ProjectStatesRef.current = [];
      setProject(emptyProject);
      resetBarNavigation(emptyProject.bars.length);
      setHistoryAvailability({ canUndo: false, canRedo: false });
      setVst3StateRevision(revision => revision + 1);
      setRecoveryReady(false);
      setVaultPassphrase("");
      setVaultPassphraseConfirm("");
      setVaultGate("locked");
      setVaultError("");
    } catch (error) {
      setVaultError(error instanceof Error ? error.message : "Could not restore the vault backup.");
    } finally {
      if (vaultGate === "unlocked") {
        setVst3StateRevision(revision => revision + 1);
      }
      setVaultBusy(false);
    }
  };

  const handleVaultSetupOrUnlock = async () => {
    const bridge = window.katzMusicVault;
    if (!bridge) {
      setVaultError("The native Music Studio vault is unavailable.");
      return;
    }

    const creatingVault = vaultGate === "setup";
    if (creatingVault && vaultPassphrase !== vaultPassphraseConfirm) {
      setVaultError("The passphrases do not match.");
      return;
    }

    setVaultBusy(true);
    setVaultError("");

    try {
      if (creatingVault) {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          let existing: unknown;
          try {
            existing = JSON.parse(raw);
          } catch {
            throw new Error("The existing project save is unreadable. Preserve a copy before creating a vault.");
          }
          if (
            existing && typeof existing === "object" &&
            (existing as Record<string, unknown>).format === "katz-studio-encrypted-project"
          ) {
            throw new Error(
              "An encrypted save exists but its vault key file is missing. Restore the original vault file first.",
            );
          }
        }

        const priorRecovery = await loadRecoverySnapshot<unknown>(RECOVERY_KEY);
        if (
          priorRecovery?.data && typeof priorRecovery.data === "object" &&
          "encryptedEnvelope" in priorRecovery.data
        ) {
          throw new Error(
            "An encrypted recovery snapshot exists but its vault key file is missing. Restore the original vault file first.",
          );
        }

        await bridge.setup(vaultPassphrase);
      } else {
        await bridge.unlock(vaultPassphrase);

        let nextProject = project;
        let nextVst3States = initialVst3States;
        const raw = window.localStorage.getItem(STORAGE_KEY);

        if (raw) {
          let serialized = raw;
          const savedValue: unknown = JSON.parse(raw);
          if (
            savedValue && typeof savedValue === "object" && !Array.isArray(savedValue) &&
            (savedValue as Record<string, unknown>).format === "katz-studio-encrypted-project"
          ) {
            serialized = await bridge.decryptText(raw);
          }

          const savedRecord: unknown = JSON.parse(serialized);
          if (!savedRecord || typeof savedRecord !== "object" || Array.isArray(savedRecord)) {
            throw new Error("The saved Music Studio project is invalid.");
          }

          const record = savedRecord as Record<string, unknown>;
          nextProject = parseMusicProject(serialized);
          nextVst3States = parseSavedVst3States(record.vst3States ?? record.vst3);
        }

        stop();
        projectHistoryRef.current = [nextProject];
        historyIndexRef.current = 0;
        setHistoryAvailability({ canUndo: false, canRedo: false });
        vst3ProjectStatesRef.current = nextVst3States;
        setVst3StateRevision((revision) => revision + 1);
        setProject(nextProject);
        resetBarNavigation(nextProject.bars.length);
        setSelectedBar(0);
        setSelectedBars([0]);
      }

      setRecoveryReady(false);
      setVaultPassphrase("");
      setVaultPassphraseConfirm("");
      setVaultGate("unlocked");
    } catch (error) {
      setVaultError(error instanceof Error ? error.message : "Vault operation failed.");
    } finally {
      setVaultBusy(false);
    }
  };

  const handleVaultLock = async () => {
    const bridge = window.katzMusicVault;
    if (!bridge || vaultGate !== "unlocked") return;

    setVaultBusy(true);
    setVaultError("");
    try {
      stop();
      clearAudioClipPlayback();
      autosaveRevisionRef.current += 1;
      await autosaveQueueRef.current;

      const vst3States = [...vst3ProjectStatesRef.current];
      const serialized = JSON.stringify({ ...project, vst3States });
      const encryptedEnvelope = await bridge.encryptText(serialized);
      const savedAt = Date.now();

      try {
        window.localStorage.setItem(STORAGE_KEY, encryptedEnvelope);
        window.localStorage.setItem(PRIMARY_SAVED_AT_KEY, String(savedAt));
      } catch {
        // IndexedDB remains an independent encrypted copy.
      }

      await saveRecoverySnapshot(
        RECOVERY_KEY,
        { encryptedEnvelope },
        savedAt,
      );

      stop();
      await bridge.lock();

      const emptyProject = parseMusicProject(null);
      projectHistoryRef.current = [emptyProject];
      historyIndexRef.current = 0;
      vst3ProjectStatesRef.current = [];
      setProject(emptyProject);
      resetBarNavigation(emptyProject.bars.length);
      setHistoryAvailability({ canUndo: false, canRedo: false });
      setVst3StateRevision((revision) => revision + 1);
      setRecoveryReady(false);
      setVaultPassphrase("");
      setVaultGate("locked");
    } catch (error) {
      setVaultError(error instanceof Error ? error.message : "Could not lock the vault.");
    } finally {
      setVaultBusy(false);
    }
  };

  const saveProjectFile = async () => {
    setExportError("");
    try {
      const vst3States = [...vst3ProjectStatesRef.current];
      let activeVst3State: Vst3SavedState | undefined;
      const bridge = window.katzVst3;

      if (bridge) {
        const status = await bridge.getStatus();
        if (status.loaded) {
          if (!status.classId) {
            throw new Error("The loaded VST3 plugin has no class ID.");
          }
          const state = await bridge.sendCommand({ action: "saveState" });
          if (!state.ok || typeof state.component !== "string" ||
              typeof state.controller !== "string") {
            throw new Error(state.error || "Could not save VST3 plugin state.");
          }
          activeVst3State = {
            version: 1,
            classId: status.classId,
            component: state.component,
            controller: state.controller,
          };
          const index = vst3States.findIndex(
            saved => saved.classId === activeVst3State!.classId
          );
          if (index >= 0) vst3States[index] = activeVst3State;
          else vst3States.push(activeVst3State);
        }
      }

      const totalStateSize = vst3States.reduce(
        (sum, state) => sum + state.component.length + state.controller.length, 0
      );
      if (vst3States.length > 16 || totalStateSize > 90000000) {
        throw new Error("VST3 plugin states exceed the project storage limit.");
      }

      const file = {
        format: "katz-studio-project",
        version: 1,
        ...project,
        ...(vst3States.length ? { vst3States } : {}),
        ...(activeVst3State ? { vst3: activeVst3State } : {}),
      };
      const vault = window.katzMusicVault;
      const serialized = vault && vaultGate === "unlocked"
        ? await vault.encryptText(JSON.stringify(file))
        : JSON.stringify(file, null, 2);

      downloadAudio(
        new Blob([serialized], { type: "application/json" }),
        vault && vaultGate === "unlocked"
          ? "katz-studio-project.encrypted.json"
          : "katz-studio-project.json"
      );
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "Could not save project.");
    }
  };

  const loadProjectFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    try {
      const fileText = await file.text();
      if (fileText.length > 230 * 1024 * 1024) {
        throw new Error("Project file exceeds the import size limit.");
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(fileText);
      } catch {
        throw new Error("Project file is not valid JSON.");
      }

      if (
        parsed && typeof parsed === "object" && !Array.isArray(parsed) &&
        (parsed as Record<string, unknown>).format === "katz-studio-encrypted-project"
      ) {
        const vault = window.katzMusicVault;
        if (!vault || vaultGate !== "unlocked") {
          throw new Error("Unlock the Music Studio vault before importing this encrypted project.");
        }

        try {
          parsed = JSON.parse(await vault.decryptText(fileText));
        } catch {
          throw new Error("Could not decrypt this project. Check that the correct vault is unlocked.");
        }
      }

      if (
        !parsed || typeof parsed !== "object" || Array.isArray(parsed) ||
        (parsed as Record<string, unknown>).format !== "katz-studio-project" ||
        (parsed as Record<string, unknown>).version !== 1
      ) {
        throw new Error("Not a supported KatZ Studio project file.");
      }

      const projectRecord = parsed as Record<string, unknown>;
      const rawStates = projectRecord.vst3States;
      const rawEntries: unknown[] = rawStates === undefined
        ? projectRecord.vst3 === undefined ? [] : [projectRecord.vst3]
        : Array.isArray(rawStates) ? rawStates : [];

      if (rawStates !== undefined && !Array.isArray(rawStates)) {
        throw new Error("Invalid VST3 state list in project file.");
      }
      if (rawEntries.length > 16) {
        throw new Error("Project contains too many VST3 plugin states.");
      }

      const validBase64 = (value: unknown): value is string =>
        typeof value === "string" &&
        value.length > 0 &&
        value.length <= 90000000 &&
        (value === "-" ||
          (value.length % 4 === 0 &&
           /^[A-Za-z0-9+/]*={0,2}$/.test(value)));

      const importedVst3States: Vst3SavedState[] = [];
      let totalImportedStateSize = 0;

      for (const rawState of rawEntries) {
        if (!rawState || typeof rawState !== "object" || Array.isArray(rawState)) {
          throw new Error("Invalid VST3 state in project file.");
        }
        const state = rawState as Record<string, unknown>;
        if (
          state.version !== 1 ||
          typeof state.classId !== "string" || !state.classId ||
          !validBase64(state.component) ||
          !validBase64(state.controller)
        ) {
          throw new Error("Invalid VST3 state in project file.");
        }

        totalImportedStateSize += state.component.length + state.controller.length;
        if (totalImportedStateSize > 90000000) {
          throw new Error("VST3 states exceed the project size limit.");
        }

        if (importedVst3States.some(saved => saved.classId === state.classId)) {
          throw new Error("Project contains duplicate VST3 plugin states.");
        }

        importedVst3States.push({
          version: 1,
          classId: state.classId,
          component: state.component,
          controller: state.controller,
        });
      }

      stop();
      vst3ProjectStatesRef.current = importedVst3States;
      setVst3StateRevision(revision => revision + 1);
      const nextProject = parseMusicProject(JSON.stringify(parsed));
      projectHistoryRef.current = [nextProject];
      historyIndexRef.current = 0;
      setHistoryAvailability({ canUndo: false, canRedo: false });
      setProject(nextProject);
      resetBarNavigation(nextProject.bars.length);
      setSelectedBar(0);
      setExportError("");

      if (importedVst3States.length && window.katzVst3) {
        const status = await window.katzVst3.getStatus();
        if (status.loaded) {
          try {
            await handleVst3PluginChange(
              status.loaded, status.audioReady, status.instrument, status.classId
            );
          } catch (restoreError) {
            setAudioError(
              restoreError instanceof Error
                ? restoreError.message
                : "Could not restore the project's VST3 state."
            );
          }
        }
      }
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
        arrangement: Array.from({ length: imported.bars.length }, () => true),
      };

      stop();
      projectHistoryRef.current = [nextProject];
      historyIndexRef.current = 0;
      setHistoryAvailability({ canUndo: false, canRedo: false });
      setProject(nextProject);
      resetBarNavigation(nextProject.bars.length);
      setSelectedBar(0);
      setSelectedBars([0]);
      selectionAnchorRef.current = 0;
      setLoopStartBar(0);
      setLoopEndBar(imported.bars.length - 1);
      setExportError("");
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "Could not import MIDI file.");
    } finally {
      input.value = "";
    }
  };

  const renderProjectForExport = async (
    renderOptions: Omit<MusicRenderOptions, "vst3Session" | "audioClipAssetBytes">,
  ): Promise<AudioBuffer> => {
    const assetMetadataById = new Map(
      project.audioAssets.map((asset) => [asset.id, asset]),
    );
    const audioAssetIds = new Set<string>();

    let audioClipsUsedAsSidechain = false;
    if (
      renderOptions.stemTrack &&
      renderOptions.stemTrack !== "audioClips" &&
      !renderOptions.audioClipsOnly &&
      window.katzVst3
    ) {
      const status = await window.katzVst3.getStatus();
      const classId = status.loaded && status.classId
        ? status.classId.toLowerCase()
        : null;
      if (classId) {
        const routing = project.vst3Sidechains[classId] ?? {};
        const auxiliaryBusIndices = new Set(
          (status.inputBuses ?? [])
            .filter(bus => bus.type === "aux")
            .map(bus => String(bus.index)),
        );
        audioClipsUsedAsSidechain = Object.entries(routing).some(
          ([busIndex, track]) =>
            track === "audioClips" && auxiliaryBusIndices.has(busIndex),
        );
      }
    }

    const includeAudioClips =
      !renderOptions.stemTrack ||
      renderOptions.stemTrack === "audioClips" ||
      renderOptions.audioClipsOnly ||
      audioClipsUsedAsSidechain;

    if (includeAudioClips) {
      for (const clip of project.audioClips) {
        const asset = assetMetadataById.get(clip.assetId);
        if (!asset) {
          throw new Error(`Audio clip references missing asset "${clip.assetId}".`);
        }
        const renderWindow = getMusicAudioClipRenderWindow(
          clip,
          asset.durationSeconds,
          project.bpm,
          project.swing,
          renderOptions.barIndex,
        );
        if (renderWindow) audioAssetIds.add(asset.id);
      }
    }

    const bridge = window.katzMusicVault;
    const assetsToRead = project.audioAssets.filter((asset) =>
      audioAssetIds.has(asset.id)
    );
    if (
      assetsToRead.length > 0 &&
      (IS_ELECTRON_RUNTIME || Boolean(bridge) || assetsToRead.some((asset) => asset.encrypted)) &&
      vaultGate !== "unlocked"
    ) {
      throw new Error("Unlock the Music Studio vault before exporting audio clips.");
    }

    const vault = bridge ? {
      encryptAudioChunk: (
        id: string, index: number, count: number, bytes: Uint8Array
      ) => bridge.encryptAudioChunk(id, index, count, bytes),
      decryptAudioChunk: (
        id: string, index: number, count: number, envelope: string
      ) => bridge.decryptAudioChunk(id, index, count, envelope),
    } : undefined;

    const audioClipAssetBytes = new Map<string, Uint8Array>();
    let session: Vst3OfflineRenderSession | null = null;

    try {
      for (const assetId of audioAssetIds) {
        audioClipAssetBytes.set(
          assetId,
          await audioAssetStore.getAssetBytes(
            assetId,
            vault ? { vault } : {},
          ),
        );
      }

      session = renderOptions.audioClipsOnly
        ? null
        : await beginMusicVst3OfflineRender(
            project,
            renderOptions.sampleRate ?? 44100,
          );

      return await renderMusicProject(project, {
        ...renderOptions,
        audioClipAssetBytes,
        vst3Session: session,
      });
    } finally {
      try {
        if (session) await endMusicVst3OfflineRender(session);
      } finally {
        for (const bytes of audioClipAssetBytes.values()) bytes.fill(0);
        audioClipAssetBytes.clear();
      }
    }
  };

  const exportAudio = async (format: "wav" | "flac") => {
    if (exporting) return;
    setExporting(format);
    setExportError("");
    try {
      const rendered = await renderProjectForExport({
        sampleRate: exportSampleRate,
      });
      const blob = format === "wav"
        ? createWavBlob(rendered, exportBitDepth)
        : await encodeFlac(rendered);
      downloadAudio(blob, `katz-studio-mix.${format}`);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "Audio export failed.");
    } finally {
      setExporting(null);
    }
  };

  const exportStem = async () => {
    if (exporting) return;
    setExporting("stem");
    setExportError("");
    try {
      const audioClipsOnly = exportStemTrack === "audioClips";
      const rendered = await renderProjectForExport({
        sampleRate: exportSampleRate,
        ...(audioClipsOnly
          ? { audioClipsOnly: true }
          : { stemTrack: exportStemTrack }),
      });
      const stemName = audioClipsOnly ? "audio-clips" : exportStemTrack;
      downloadAudio(
        createWavBlob(rendered, exportBitDepth),
        `katz-studio-${stemName}-stem.wav`,
      );
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "Stem export failed.");
    } finally {
      setExporting(null);
    }
  };

  const exportAllStems = async () => {
    if (exporting || recording) return;
    setExporting("stems");
    setExportError("");

    try {
      const tracks = INSTRUMENT_MIXER_TRACKS;
      const entries: Array<{ name: string; data: Uint8Array }> = [];

      for (const track of tracks) {
        const rendered = await renderProjectForExport({
          sampleRate: exportSampleRate,
          stemTrack: track,
        });
        const wav = createWavBlob(rendered, exportBitDepth);
        entries.push({
          name: `${track}.wav`,
          data: new Uint8Array(await wav.arrayBuffer()),
        });
      }

      if (project.audioClips.length > 0) {
        const rendered = await renderProjectForExport({
          sampleRate: exportSampleRate,
          audioClipsOnly: true,
        });
        const wav = createWavBlob(rendered, exportBitDepth);
        entries.push({
          name: "audio-clips.wav",
          data: new Uint8Array(await wav.arrayBuffer()),
        });
      }

      const archive = createStoredZip(entries);
      const blob = new Blob(
        [archive.buffer as ArrayBuffer],
        { type: "application/zip" },
      );
      downloadAudio(blob, "katz-studio-stems.zip");
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "Stem export failed.");
    } finally {
      setExporting(null);
    }
  };

  const exportSelectedBar = async () => {
    if (exporting) return;
    setExporting("bar");
    setExportError("");
    try {
      const rendered = await renderProjectForExport({
        sampleRate: exportSampleRate,
        barIndex: selectedBar,
      });
      downloadAudio(
        createWavBlob(rendered, exportBitDepth),
        `katz-studio-bar-${String(selectedBar + 1).padStart(2, "0")}.wav`,
      );
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "Bar export failed.");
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
      mixerNodes.masterAnalyser.connect(captureDestination);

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
          try { mixerNodes.masterAnalyser.disconnect(captureDestination); } catch { /* Already disconnected. */ }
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
        try { mixerNodesRef.current?.masterAnalyser.disconnect(destination); } catch { /* Already disconnected. */ }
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
    const audioClipSources = audioClipSourcesRef.current;
    const activeAudioClipSources = activeAudioClipSourcesRef.current;
    const initialLoop = loopSettingsRef.current;
    let songStep = initialLoop.enabled ? initialLoop.start * STEPS : 0;
    let nextTime = context.currentTime + 0.05;
    const schedulerSamples: number[] = [];
    let lastPerformanceReportAt = performance.now();
    const audioClipsByStep = new Map<number, MusicAudioClip[]>();

    for (const clip of audioClipsRef.current) {
      const startingHere = audioClipsByStep.get(clip.startStep) ?? [];
      startingHere.push(clip);
      audioClipsByStep.set(clip.startStep, startingHere);
    }

    const scheduleAhead = () => {
      const schedulerPassStartedAt = performance.now();
      while (nextTime < context.currentTime + MUSIC_SCHEDULER_LOOKAHEAD_SECONDS) {
        const loop = loopSettingsRef.current;
        const playbackStep = getMusicArrangementPlaybackStep(
          songStep, loop.enabled, loop.start, loop.end,
          barsRef.current.length,
        );
        songStep = playbackStep.step;
        const currentBar = Math.floor(songStep / STEPS);
        const currentStep = songStep % STEPS;
        const stepDuration = getMusicStepDuration(bpmRef.current);
        const barStartTime = nextTime - currentStep * stepDuration;
        const scheduledTime = getMusicStepTime(
          barStartTime, currentStep, bpmRef.current, swingRef.current
        );

        // The DAW transport follows the unswung step grid. Audio events may
        // be swung, but musical PPQ remains continuous between grid steps.
        if (mixerNodes.vst3Worklet) {
          mixerNodes.vst3Worklet.port.postMessage({
            type: "transport",
            time: nextTime,
            step: songStep,
            tempo: bpmRef.current,
            timeSigNumerator: 4,
            timeSigDenominator: 4,
            playing: true,
          });

          const activePluginClassId = activeVst3ClassIdRef.current;
          if (activePluginClassId) {
            const lanes = automationRef.current;
            for (const lane of lanes) {
              const parameterId = lane.pluginParameterId;
              if (
                lane.pluginClassId !== activePluginClassId ||
                typeof parameterId !== "number" ||
                !Number.isInteger(parameterId) ||
                parameterId < 0 ||
                parameterId > 0xffffffff ||
                !lane.points.length ||
                songStep < lane.points[0].step
              ) continue;

              const value = getMusicAutomationValue(
                lanes,
                lane.target,
                songStep,
                lane.points[0].value,
              );

              mixerNodes.vst3Worklet.port.postMessage({
                type: "parameterAutomation",
                time: scheduledTime,
                id: parameterId,
                value,
              });
            }
          }
        }

        const filterCutoff = applyMusicAutomation(
          mixerNodes,
          automationRef.current,
          mixerRef.current,
          masterVolumeRef.current,
          instrumentRef.current,
          scheduledTime,
          songStep,
        );

        if (metronomeRef.current && currentStep % 4 === 0) {
          playMetronomeClick(
            context, scheduledTime, currentStep === 0, mixerNodes.master
          );
        }

        // The audio lane is independent of the drum/pattern bar mute state.
        // Each clip is scheduled once, at its musical start step.
        const startingAudioClips = audioClipsByStep.get(songStep) ?? [];

        for (const audioClip of startingAudioClips) {
          const tempoSynced = audioClip.tempoSync === true;
          const tempoRatio = getMusicAudioClipTempoRatio(audioClip, bpmRef.current);
          const cacheKey = tempoSynced
            ? getMusicAudioClipTempoCacheKey(
                audioClip, bpmRef.current, context.sampleRate,
              )
            : "";
          const buffer = tempoSynced
            ? audioClipTempoBuffersRef.current.get(cacheKey)
            : audioClipBuffersRef.current.get(audioClip.assetId);
          if (!buffer) continue;

          const sourceOffset = tempoSynced ? 0 : audioClip.sourceStartSeconds;
          const availableDuration = Math.max(0, buffer.duration - sourceOffset);
          const clipDuration = tempoSynced
            ? (audioClip.sourceEndSeconds - audioClip.sourceStartSeconds) * tempoRatio
            : audioClip.sourceEndSeconds - sourceOffset;
          const duration = Math.min(clipDuration, availableDuration);

          if (!Number.isFinite(duration) || duration <= 0.005) continue;

          const source = context.createBufferSource();
          const gainNode = context.createGain();
          source.buffer = buffer;
          source.connect(gainNode);
          gainNode.connect(mixerNodes.channels.audioClips.gain);

          const effectiveClip = !tempoSynced && duration < clipDuration
            ? {
                ...audioClip,
                sourceEndSeconds: sourceOffset + duration,
                fadeInSeconds: Math.min(audioClip.fadeInSeconds, duration),
                fadeOutSeconds: Math.min(audioClip.fadeOutSeconds, duration),
              }
            : audioClip;

          if (effectiveClip.fadeInSeconds > 0 || effectiveClip.fadeOutSeconds > 0) {
            gainNode.gain.setValueCurveAtTime(
              createMusicAudioClipGainEnvelope(effectiveClip, 64, tempoRatio),
              scheduledTime,
              duration,
            );
          } else {
            gainNode.gain.setValueAtTime(audioClip.gain, scheduledTime);
          }

          source.onended = () => {
            audioClipSourcesRef.current.delete(source);
            if (activeAudioClipSourcesRef.current.get(audioClip.id) === source) {
              activeAudioClipSourcesRef.current.delete(audioClip.id);
            }
            source.disconnect();
            gainNode.disconnect();
          };

          try {
            const previous = activeAudioClipSourcesRef.current.get(audioClip.id);
            if (previous) {
              try { previous.stop(scheduledTime); } catch { /* Already stopped. */ }
            }

            source.start(scheduledTime, sourceOffset, duration);
            audioClipSourcesRef.current.add(source);
            activeAudioClipSourcesRef.current.set(audioClip.id, source);
          } catch (error) {
            source.disconnect();
            gainNode.disconnect();
            setAudioError(
              error instanceof Error
                ? `Audio clip could not play: ${error.message}`
                : "Audio clip could not play."
            );
          }
        }

        if (arrangementRef.current[currentBar]) {
          const clip = barsRef.current[currentBar];
          const isClipStep = currentStep >= clip.startStep && currentStep < clip.endStep;

          if (isClipStep) {
            const pattern = clip.pattern;

            // Inspect the three fixed drum lanes directly. This avoids
            // allocating filtered track arrays on every scheduler step.
            if (pattern.kick[currentStep]) {
              playHit(
                context, noise, "kick", scheduledTime,
                mixerNodes.channels.kick.gain,
                drumSamplesRef.current.kick,
                drumSampleSettingsRef.current.kick,
                currentStep,
              );
            }
            if (pattern.snare[currentStep]) {
              playHit(
                context, noise, "snare", scheduledTime,
                mixerNodes.channels.snare.gain,
                drumSamplesRef.current.snare,
                drumSampleSettingsRef.current.snare,
                currentStep,
              );
            }
            if (pattern.hat[currentStep]) {
              playHit(
                context, noise, "hat", scheduledTime,
                mixerNodes.channels.hat.gain,
                drumSamplesRef.current.hat,
                drumSampleSettingsRef.current.hat,
                currentStep,
              );
            }

            // Iterate the clip's notes without creating a filtered array.
            for (const note of clip.notes) {
              if (note.start !== currentStep) continue;

              const noteEnd = getMusicStepTime(
                barStartTime,
                Math.min(clip.endStep, currentStep + note.length),
                bpmRef.current,
                swingRef.current,
              );

              if (mixerNodes.vst3Instrument && mixerNodes.vst3Worklet) {
                const port = mixerNodes.vst3Worklet.port;
                port.postMessage({
                  type: "midi",
                  eventType: "noteOn",
                  time: scheduledTime,
                  pitch: note.pitch,
                  velocity: Math.max(0, Math.min(1, note.velocity / 127)),
                  channel: 0,
                });
                port.postMessage({
                  type: "midi",
                  eventType: "noteOff",
                  time: noteEnd,
                  pitch: note.pitch,
                  velocity: 0,
                  channel: 0,
                });
              } else {
                playMelodyNote(
                  context,
                  note,
                  scheduledTime,
                  noteEnd - scheduledTime,
                  mixerNodes.channels.melody.gain,
                  { ...instrumentRef.current, filterCutoff },
                );
              }
            }
          }
        }

        const delay = Math.max(0, (scheduledTime - context.currentTime) * 1000);
        let timer = 0;
        timer = window.setTimeout(() => {
          playheadStepRef.current = currentBar * STEPS + currentStep;
          updateMusicPlayhead(studioRef.current, currentBar, currentStep);
          if (currentStep === 0) setSelectedBar(currentBar);
          uiTimersRef.current.delete(timer);
        }, delay);
        uiTimersRef.current.add(timer);

        nextTime += stepDuration;
        const updatedLoop = loopSettingsRef.current;
        songStep = getMusicArrangementPlaybackStep(
          songStep, updatedLoop.enabled, updatedLoop.start, updatedLoop.end,
          barsRef.current.length,
        ).nextStep;
      }

      // Publish diagnostics at a relaxed cadence, not on every audio step.
      const reportTime = performance.now();
      schedulerSamples.push(reportTime - schedulerPassStartedAt);
      if (reportTime - lastPerformanceReportAt >= MUSIC_PERFORMANCE_REPORT_INTERVAL_MS) {
        setAudioPerformance({
          ...getMusicAudioLatencyMetrics(context),
          contextState: context.state,
          scheduler: summarizeMusicSchedulerSamples(
            schedulerSamples,
            MUSIC_SCHEDULER_INTERVAL_MS,
          ),
        });
        schedulerSamples.length = 0;
        lastPerformanceReportAt = reportTime;
      }
    };
    const interval = window.setInterval(scheduleAhead, MUSIC_SCHEDULER_INTERVAL_MS);
    scheduleAhead();

    return () => {
      window.clearInterval(interval);
      uiTimers.forEach((timer) => window.clearTimeout(timer));
      uiTimers.clear();

      for (const source of audioClipSources) {
        try { source.stop(context.currentTime); } catch { /* Already stopped. */ }
      }
      audioClipSources.clear();
      activeAudioClipSources.clear();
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

  if (
    vaultGate === "checking" ||
    vaultGate === "setup" ||
    vaultGate === "locked" ||
    vaultGate === "error"
  ) {
    const creatingVault = vaultGate === "setup";
    return (
      <main className="music-studio music-vault-gate">
        <section className="music-vault-card">
          <div className="music-mark"><AudioLines size={24} /></div>
          <span className="music-eyebrow">KATZ STUDIO / POST-QUANTUM SECURITY</span>
          <h1>
            {vaultGate === "checking" ? "Checking Music Studio vault"
              : vaultGate === "error" ? "Vault unavailable"
              : creatingVault ? "Create your Music Studio vault"
              : "Unlock Music Studio"}
          </h1>
          <p>
            {vaultGate === "checking"
              ? "Checking the encrypted project vault..."
              : creatingVault
                ? "Create a passphrase to protect Music Studio projects and recovery snapshots."
                : vaultGate === "locked"
                  ? "Your Music Studio projects are encrypted. Enter your passphrase to continue."
                  : "The native vault could not be reached. Project editing is paused to protect saved work."}
          </p>
          {vaultError && <p className="music-vault-error" role="alert">{vaultError}</p>}
          {(vaultGate === "setup" || vaultGate === "locked") && (
            <>
              <label className="music-vault-field">
                <span>{creatingVault ? "NEW PASSPHRASE" : "PASSPHRASE"}</span>
                <input
                  type="password"
                  autoComplete={creatingVault ? "new-password" : "current-password"}
                  value={vaultPassphrase}
                  onChange={(event) => setVaultPassphrase(event.currentTarget.value)}
                  minLength={12}
                  maxLength={1024}
                  placeholder="At least 12 characters"
                />
              </label>
              {creatingVault && (
                <label className="music-vault-field">
                  <span>CONFIRM PASSPHRASE</span>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={vaultPassphraseConfirm}
                    onChange={(event) => setVaultPassphraseConfirm(event.currentTarget.value)}
                    minLength={12}
                    maxLength={1024}
                    placeholder="Enter it again"
                  />
                </label>
              )}
              <button
                type="button"
                disabled={vaultBusy || vaultPassphrase.length < 12 ||
                  (creatingVault && vaultPassphrase !== vaultPassphraseConfirm)}
                onClick={() => void handleVaultSetupOrUnlock()}
              >
                {vaultBusy ? "Please wait..." : creatingVault ? "Create encrypted vault" : "Unlock vault"}
              </button>
            </>
          )}
          {window.katzMusicVault && vaultGate !== "checking" && (
            <button
              type="button"
              disabled={vaultBusy}
              onClick={() => void handleVaultRestore()}
            >Restore vault backup</button>
          )}
          {vaultGate === "error" && window.katzMusicVault && (
            <button
              type="button"
              disabled={vaultBusy}
              onClick={() => {
                const bridge = window.katzMusicVault;
                if (!bridge) return;
                setVaultBusy(true);
                void bridge.getStatus().then((status) => {
                  setVaultGate(status.configured
                    ? (status.unlocked ? "unlocked" : "locked")
                    : "setup");
                  setVaultError("");
                }).catch((error) => {
                  setVaultError(error instanceof Error ? error.message : "Vault status failed.");
                }).finally(() => setVaultBusy(false));
              }}
            >Retry vault connection</button>
          )}
          <div className="music-vault-algorithms">
            <strong>Encryption stack</strong>
            <span>ML-KEM-1024 · HKDF-SHA-512 · AES-256-GCM</span>
            <span>Passphrase protection: scrypt</span>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="music-studio" ref={studioRef}>
      <header className="music-toolbar">
        <div className="music-heading">
          <div className="music-mark"><AudioLines size={22} /></div>
          <div><span className="music-eyebrow">KATZ STUDIO / PRODUCTION</span><h1>Music Studio</h1></div>
        </div>

        <div className="music-transport">
          <button className={`music-play-button ${playing ? "is-playing" : ""}`} onClick={playing || audioClipLoading ? stop : start} type="button" aria-label={playing ? "Stop playback" : audioClipLoading ? "Cancel audio loading" : "Start playback"} title="Play / Stop (Space)">
            {playing ? <Square size={14} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
            {playing ? "Stop" : "Play"}
          </button>

          <div className="music-tempo">
            <span className="music-control-label">TEMPO</span>
            <div className="music-tempo-input">
              <button type="button" aria-label="Decrease tempo" onClick={() => setTempo(bpm - 1)} disabled={bpm <= 60 || (playing && project.audioClips.some((clip) => clip.tempoSync === true))}><Minus size={13} /></button>
              <input aria-label="Tempo in beats per minute" type="number" min="60" max="200" value={bpm}
                disabled={playing && project.audioClips.some((clip) => clip.tempoSync === true)}
                onChange={(event) => { if (event.target.value !== "" && Number.isFinite(Number(event.target.value))) setTempo(Number(event.target.value)); }}
                onBlur={() => setTempo(bpm)} />
              <button type="button" aria-label="Increase tempo" onClick={() => setTempo(bpm + 1)} disabled={bpm >= 200 || (playing && project.audioClips.some((clip) => clip.tempoSync === true))}><Plus size={13} /></button>
            </div>
            <button type="button" className="music-tempo-tap" onClick={tapTempo}
              disabled={playing && project.audioClips.some((clip) => clip.tempoSync === true)}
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
        <label className="music-template-picker">
          <span>STARTER</span>
          <select
            value={selectedTemplateId}
            onChange={(event) => setSelectedTemplateId(event.currentTarget.value)}
            aria-label="Starter project template"
          >
            {MUSIC_STARTER_TEMPLATES.map((template) => (
              <option key={template.id} value={template.id}>{template.name}</option>
            ))}
          </select>
        </label>
        <button type="button" disabled={exporting !== null || recording}
          onClick={applySelectedTemplate}>Apply Template</button>
        <button type="button" disabled={exporting !== null || recording}
          onClick={saveProjectFile}>Save Project</button>
        <button type="button" disabled={exporting !== null || recording}
          onClick={() => projectFileInputRef.current?.click()}>Load Project</button>
        {vaultGate === "unlocked" && (
          <>
            <button type="button" disabled={vaultBusy || exporting !== null || recording}
              onClick={() => void handleVaultBackup()}>Backup Vault</button>
            <button type="button" disabled={vaultBusy || exporting !== null || recording}
              onClick={() => void handleVaultRestore()}>Restore Backup</button>
            <button type="button" disabled={vaultBusy || exporting !== null || recording}
              onClick={() => void handleVaultLock()}>Lock Vault</button>
          </>
        )}
        {vaultGate === "unavailable" && (
          <span className="music-vault-warning">
            Native vault unavailable — local Music Studio saves are unencrypted
          </span>
        )}
        <input ref={projectFileInputRef} type="file" accept=".json,application/json"
          hidden onChange={(event) => void loadProjectFile(event)} />
        <span className="music-control-label">MIDI</span>
        <button type="button" disabled={exporting !== null || recording}
          onClick={saveMidiFile}>Export MIDI</button>
        <button type="button" disabled={exporting !== null || recording}
          onClick={() => midiFileInputRef.current?.click()}>Import MIDI</button>
        <input ref={midiFileInputRef} type="file" accept=".mid,.midi,audio/midi,audio/x-midi"
          hidden onChange={(event) => void loadMidiFile(event)} />
        <span className="music-control-label">RENDER</span>
        <label className="music-template-picker">
          <span>RATE</span>
          <select
            value={exportSampleRate}
            onChange={(event) => setPreferences((current) => ({
              ...current,
              exportSampleRate: Number(event.currentTarget.value) as MusicStudioPreferences["exportSampleRate"],
            }))}
            aria-label="Export sample rate"
          >
            <option value={44100}>44.1 kHz</option>
            <option value={48000}>48 kHz</option>
            <option value={96000}>96 kHz</option>
          </select>
        </label>
        <label className="music-template-picker">
          <span>WAV</span>
          <select
            value={exportBitDepth}
            onChange={(event) => setExportBitDepth(Number(event.currentTarget.value) as 16 | 24 | 32)}
            aria-label="WAV bit depth"
          >
            <option value={16}>16-bit</option>
            <option value={24}>24-bit</option>
            <option value={32}>32-bit</option>
          </select>
        </label>
        <label className="music-template-picker">
          <span>STEM</span>
          <select
            value={exportStemTrack}
            onChange={(event) => setExportStemTrack(event.currentTarget.value as MusicMixerTrack)}
            aria-label="Stem track"
          >
            {INSTRUMENT_MIXER_TRACKS.map((track) => (
              <option key={track} value={track}>
                {track.charAt(0).toUpperCase() + track.slice(1)}
              </option>
            ))}
            <option value="audioClips" disabled={!project.audioClips.length}>
              Audio Clips
            </option>
          </select>
        </label>
        <button type="button" disabled={exporting !== null || recording}
          onClick={() => void exportStem()}>
          {exporting === "stem" ? "Rendering Stem..." : "Export Stem"}
        </button>
        <button type="button" disabled={exporting !== null || recording}
          onClick={() => void exportAllStems()}>
          {exporting === "stems" ? "Rendering Stems..." : "Export All Stems (ZIP)"}
        </button>
        <button type="button" disabled={exporting !== null || recording}
          onClick={() => void exportSelectedBar()}>
          {exporting === "bar" ? "Rendering Bar..." : "Export Selected Bar"}
        </button>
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
                      <>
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
                      <div className="music-slice-browser">
                        <label className="music-slice-count">
                          <span>SLICES</span>
                          <select
                            value={sampleSettings.slices}
                            onChange={(event) => updateDrumSampleSettings(track.id, {
                              slices: Number(event.currentTarget.value),
                            })}
                          >
                            {[1, 2, 4, 8, 16].map((count) => (
                              <option key={count} value={count}>{count}</option>
                            ))}
                          </select>
                        </label>
                        <div className="music-slice-buttons">
                          {Array.from({ length: sampleSettings.slices }, (_, sliceIndex) => (
                            <button
                              key={sliceIndex}
                              type="button"
                              title={`Preview slice ${sliceIndex + 1}`}
                              onClick={() => void previewDrum(track.id, sliceIndex)}
                            >
                              {String(sliceIndex + 1).padStart(2, "0")}
                            </button>
                          ))}
                        </div>
                        <small>Sequencer steps cycle through slices in order</small>
                      </div>
                      </>
                    )}
                  </div>
                </div>
                <div className="music-steps">
                  {pattern[track.id].map((enabled, index) => (
                    <button
                      key={index}
                      type="button"
                      className={`music-step color-step-${track.id} ${enabled ? "is-on" : ""}`} data-step={index}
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

          <section className="music-slicer music-audio-library">
            <div className="music-slicer-heading">
              <div>
                <span className="music-eyebrow">AUDIO LIBRARY</span>
                <h3>Audio Assets</h3>
              </div>
              <div className="music-audio-library-actions">
                <span>{project.audioAssets.length} ASSETS</span>
                <button
                  type="button"
                  className="music-slicer-load"
                  disabled={
                    audioAssetBusy || vaultBusy || exporting !== null || recording ||
                    ((IS_ELECTRON_RUNTIME || Boolean(window.katzMusicVault)) && vaultGate !== "unlocked")
                  }
                  onClick={() => audioAssetFileInputRef.current?.click()}
                >
                  {audioAssetBusy ? "IMPORTING…" : "IMPORT WAV"}
                </button>
              </div>
            </div>
            <input
              ref={audioAssetFileInputRef}
              type="file"
              accept=".wav,audio/wav,audio/x-wav"
              hidden
              onChange={(event) => void loadAudioAsset(event)}
            />
            {project.audioAssets.length === 0 ? (
              <p className="music-audio-library-empty">
                No audio assets yet. Import a WAV to add it to this project’s library.
              </p>
            ) : (
              <div className="music-audio-library-list">
                {project.audioAssets.map((asset) => (
                  <div className="music-audio-library-item" key={asset.id}>
                    <div>
                      <strong>{asset.name}</strong>
                      <small>
                        {asset.mimeType.toUpperCase()} · {(asset.byteLength / (1024 * 1024)).toFixed(2)} MiB · {asset.encrypted ? "VAULT ENCRYPTED" : "LOCAL · UNENCRYPTED"}
                      </small>
                    </div>
                    <span>{asset.durationSeconds.toFixed(2)} s</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="music-slicer">
            <div className="music-slicer-heading">
              <div>
                <span className="music-eyebrow">SAMPLE LAB</span>
                <h3>WAV Slicer</h3>
              </div>
              <span>
                {sampleSliceSource
                  ? `${sampleSliceSourceName || "WAV"} · ${sampleSliceSource.duration.toFixed(2)}s`
                  : "NO SOURCE"}
              </span>
            </div>

            <div className="music-slicer-controls">
              <label className="music-slicer-load">
                LOAD SOURCE WAV
                <input
                  type="file"
                  accept=".wav,audio/wav,audio/x-wav"
                  onChange={(event) => void loadSampleSliceSource(event)}
                />
              </label>
              <label>
                <span>DIVISIONS</span>
                <select
                  value={sampleSliceCount}
                  onChange={(event) => {
                    setSampleSliceCount(Number(event.currentTarget.value));
                    setSampleSliceIndex(0);
                  }}
                >
                  {[2, 4, 8, 16].map((count) => (
                    <option key={count} value={count}>{count} SLICES</option>
                  ))}
                </select>
              </label>
              <label>
                <span>SLICE</span>
                <select
                  value={sampleSliceIndex}
                  onChange={(event) => setSampleSliceIndex(Number(event.currentTarget.value))}
                >
                  {Array.from({ length: sampleSliceCount }, (_, index) => (
                    <option key={index} value={index}>Slice {index + 1}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>ASSIGN TO</span>
                <select
                  value={sampleSliceTarget}
                  onChange={(event) => setSampleSliceTarget(event.currentTarget.value as Track)}
                >
                  {TRACKS.map((track) => (
                    <option key={track.id} value={track.id}>{track.name}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="music-slicer-grid">
              {Array.from({ length: sampleSliceCount }, (_, index) => (
                <button
                  type="button"
                  key={index}
                  className={sampleSliceIndex === index ? "is-selected" : ""}
                  aria-pressed={sampleSliceIndex === index}
                  aria-label={`Select slice ${index + 1}`}
                  onClick={() => setSampleSliceIndex(index)}
                >
                  {String(index + 1).padStart(2, "0")}
                </button>
              ))}
            </div>

            <div className="music-slicer-actions">
              <button
                type="button"
                disabled={!sampleSliceSource}
                onClick={() => void previewSampleSlice()}
              >Preview slice</button>
              <button
                type="button"
                disabled={!sampleSliceSource}
                onClick={downloadSampleSlice}
              >Download WAV</button>
              <button
                type="button"
                disabled={!sampleSliceSource || exporting !== null || recording}
                onClick={() => void assignSampleSlice()}
              >Assign to {sampleSliceTarget}</button>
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
          onToggleNote={toggleNote}
          onUpdateNote={updateNote}
          onMoveNote={moveNote}
          onQuantizeNote={quantizeNote}
          onDeleteNotes={deleteNotes}
          onDuplicateNotes={duplicateNotes}
          onPasteNotes={pasteNotes}
          onTransposeNotes={transposeNotes}
        />

        <section className="music-playlist">
          <div className="music-playlist-header">
            <div><span className="music-eyebrow">ARRANGEMENT · {project.bars.length} BARS</span><h2>Playlist</h2></div>
            <div className="music-loop-controls">
              <button
                type="button"
                className={`music-loop-toggle ${loopEnabled ? "is-active" : ""}`}
                aria-pressed={loopEnabled}
                onClick={() => setLoopEnabled((value) => !value)}
              >
                LOOP {loopEnabled ? "ON" : "OFF"}
              </button>
              <span>BARS {loopStartBar + 1}–{loopEndBar + 1}</span>
            </div>
            <div className="music-playlist-actions">
              <button
                type="button"
                className="music-playlist-action"
                onClick={addArrangementBar}
                disabled={project.bars.length >= MAX_MUSIC_BARS || recording || Boolean(exporting)}
                title={`Append an empty bar (maximum ${MAX_MUSIC_BARS})`}
              >+ Add bar</button>
              <button
                type="button"
                className="music-playlist-action"
                onClick={removeSelectedArrangementBar}
                disabled={project.bars.length <= 1 || recording || Boolean(exporting)}
                title="Remove the selected bar and shift later bars left"
              >− Remove bar</button>
              <button type="button" className="music-playlist-action" onClick={copySelectedClip} disabled={!selectedBars.length} title="Copy selected bars (Ctrl/Cmd+C)">Copy {selectedBars.length > 1 ? `(${selectedBars.length})` : ""}</button>
              <button type="button" className="music-playlist-action" onClick={pasteClip} disabled={!clipClipboard?.length} title="Paste copied bar group (Ctrl/Cmd+V)">Paste group</button>
              <button type="button" className="music-playlist-action" onClick={clearSelectedClip} title="Clear selected clip (undo available)">Clear clip</button>
              <button type="button" className="music-playlist-action" onClick={duplicateClipToNextBar} disabled={selectedBar >= project.bars.length - 1}>Duplicate →</button>
              <button type="button" className="music-playlist-action" onClick={duplicateSelectedBars} disabled={!selectedBars.length}>Duplicate group →</button>
              <button type="button" className="music-playlist-action" onClick={() => setSelectedBars(Array.from({ length: project.bars.length }, (_, i) => i))}>Select all</button>
              <button type="button" className="music-playlist-action" onClick={clearSelectedClips} disabled={selectedBars.length === 0}>Clear selected</button>
              <button type="button" className="music-playlist-action" onClick={() => updateSelectedClipsMute(true)} disabled={selectedBars.length === 0}>Mute selected</button>
              <button type="button" className="music-playlist-action" onClick={() => updateSelectedClipsMute(false)} disabled={selectedBars.length === 0}>Unmute selected</button>
            </div>
          </div>
          <div className="music-playlist-grid">
            {arrangement.map((active, index) => (
              <div
                className={`music-playlist-item ${dropTargetBar === index ? "is-drop-target" : ""} ${selectedBars.includes(index) ? "is-multi-selected" : ""}`}
                key={index}
                onDragOver={(event) => {
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "move";
                  setDropTargetBar(index);
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  setDropTargetBar(null);
                  const source = Number.parseInt(event.dataTransfer.getData("text/plain"), 10);
                  if (Number.isInteger(source)) moveClipBetweenBars(source, index);
                }}
              >
                <button
                  type="button"
                  className={`music-playlist-bar ${active ? "is-active" : ""} ${selectedBar === index ? "is-selected" : ""} ${loopEnabled && index >= loopStartBar && index <= loopEndBar ? "is-loop-range" : ""}`} data-bar={index}
                  onClick={(event) => {
                    setSelectedBar(index);
                    const additive = event.ctrlKey || event.metaKey;
                    if (event.shiftKey) {
                      setSelectedBars((current) =>
                        selectRange(
                          Array.from({ length: project.bars.length }, (_, barIndex) => barIndex),
                          selectionAnchorRef.current,
                          index,
                          current,
                          additive,
                        ).sort((a, b) => a - b)
                      );
                    } else if (additive) {
                      selectionAnchorRef.current = index;
                      setSelectedBars((current) =>
                        toggleSelection(current, index).sort((a, b) => a - b)
                      );
                    } else {
                      selectionAnchorRef.current = index;
                      setSelectedBars([index]);
                    }
                  }}
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = "move";
                    event.dataTransfer.setData("text/plain", String(index));
                  }}
                  onDragEnd={() => setDropTargetBar(null)}
                  aria-pressed={selectedBars.includes(index)}
                  aria-label={`Select bar ${index + 1}`}
                >
                  <span>BAR {String(index + 1).padStart(2, "0")}</span>
                  <strong>{selectedBar === index ? "Editing" : `Clip ${String(index + 1).padStart(2, "0")}`}</strong>
                </button>
                <div
                  className="music-clip-trim-visual"
                  role="group"
                  aria-label={`Bar ${index + 1} clip trim`}
                >
                  <div className="music-clip-trim-track" aria-hidden="true">
                    <div
                      className="music-clip-trim-fill"
                      style={{
                        left: `${(project.bars[index].startStep / STEPS) * 100}%`,
                        width: `${((project.bars[index].endStep - project.bars[index].startStep) / STEPS) * 100}%`,
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    className="music-clip-trim-handle is-start"
                    role="slider"
                    aria-label={`Bar ${index + 1} trim start`}
                    aria-orientation="horizontal"
                    aria-valuemin={0}
                    aria-valuemax={project.bars[index].endStep - 1}
                    aria-valuenow={project.bars[index].startStep}
                    aria-valuetext={`Starts at step ${project.bars[index].startStep + 1}`}
                    title="Drag to trim clip start"
                    style={{ left: `${(project.bars[index].startStep / STEPS) * 100}%` }}
                    onPointerDown={(event) => {
                      event.preventDefault();
                      event.currentTarget.setPointerCapture(event.pointerId);
                      updateClipTrimFromPointer(index, "startStep", event.clientX, event.currentTarget.parentElement);
                    }}
                    onPointerMove={(event) => {
                      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                        updateClipTrimFromPointer(index, "startStep", event.clientX, event.currentTarget.parentElement);
                      }
                    }}
                    onKeyDown={(event) => {
                      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
                      event.preventDefault();
                      adjustClipTrimFromKey(index, "startStep", event.key);
                    }}
                  />
                  <button
                    type="button"
                    className="music-clip-trim-handle is-end"
                    role="slider"
                    aria-label={`Bar ${index + 1} trim end`}
                    aria-orientation="horizontal"
                    aria-valuemin={project.bars[index].startStep + 1}
                    aria-valuemax={STEPS}
                    aria-valuenow={project.bars[index].endStep}
                    aria-valuetext={`Ends at step ${project.bars[index].endStep}`}
                    title="Drag to trim clip end"
                    style={{ left: `${(project.bars[index].endStep / STEPS) * 100}%` }}
                    onPointerDown={(event) => {
                      event.preventDefault();
                      event.currentTarget.setPointerCapture(event.pointerId);
                      updateClipTrimFromPointer(index, "endStep", event.clientX, event.currentTarget.parentElement);
                    }}
                    onPointerMove={(event) => {
                      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                        updateClipTrimFromPointer(index, "endStep", event.clientX, event.currentTarget.parentElement);
                      }
                    }}
                    onKeyDown={(event) => {
                      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
                      event.preventDefault();
                      adjustClipTrimFromKey(index, "endStep", event.key);
                    }}
                  />
                </div>
                <div className="music-playlist-loop-markers">
                  <button
                    type="button"
                    className={loopStartBar === index ? "is-active" : ""}
                    aria-pressed={loopStartBar === index}
                    aria-label={`Set loop start to bar ${index + 1}`}
                    onClick={() => {
                      setLoopStartBar(index);
                      setLoopEndBar((current) => Math.max(current, index));
                    }}
                  >IN</button>
                  <button
                    type="button"
                    className={loopEndBar === index ? "is-active" : ""}
                    aria-pressed={loopEndBar === index}
                    aria-label={`Set loop end to bar ${index + 1}`}
                    onClick={() => {
                      setLoopEndBar(index);
                      setLoopStartBar((current) => Math.min(current, index));
                    }}
                  >OUT</button>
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
                <div className="music-clip-trim">
                  <label>
                    <span>IN</span>
                    <input
                      type="range" min="0" max={project.bars[index].endStep - 1}
                      value={project.bars[index].startStep}
                      aria-label={`Bar ${index + 1} trim start`}
                      onChange={(event) => updateClipTrim(index, { startStep: Number(event.currentTarget.value) })}
                    />
                    <output>{project.bars[index].startStep + 1}</output>
                  </label>
                  <label>
                    <span>OUT</span>
                    <input
                      type="range" min={project.bars[index].startStep + 1} max={STEPS}
                      value={project.bars[index].endStep}
                      aria-label={`Bar ${index + 1} trim end`}
                      onChange={(event) => updateClipTrim(index, { endStep: Number(event.currentTarget.value) })}
                    />
                    <output>{project.bars[index].endStep}</output>
                  </label>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="music-slicer music-audio-timeline">
          <div className="music-slicer-heading">
            <div>
              <span className="music-eyebrow">ARRANGEMENT · AUDIO LANE</span>
              <h3>Audio Clips</h3>
            </div>
            <div className="music-audio-timeline-toolbar">
              <select
                value={selectedAudioAssetId}
                onChange={(event) => setSelectedAudioAssetId(event.currentTarget.value)}
                aria-label="Choose an audio asset"
              >
                <option value="">Choose audio asset…</option>
                {project.audioAssets.map((asset) => (
                  <option value={asset.id} key={asset.id}>{asset.name}</option>
                ))}
              </select>
              <button
                type="button"
                className="music-slicer-load"
                disabled={
                  !selectedAudioAssetId ||
                  project.audioClips.length >= MAX_MUSIC_AUDIO_CLIPS ||
                  playing || audioClipLoading || audioAssetBusy
                }
                onClick={addAudioClipToTimeline}
              >
                ADD AT BAR {selectedBar + 1}
              </button>
            </div>
          </div>

          {project.audioAssets.length === 0 ? (
            <p className="music-audio-library-empty">
              Import a WAV in Audio Assets before adding timeline clips.
            </p>
          ) : project.audioClips.length === 0 ? (
            <p className="music-audio-library-empty">
              Choose an asset and add it to the selected bar to create your first clip.
            </p>
          ) : (
            <div className="music-audio-timeline-scroll">
              <div
                className="music-audio-timeline-track"
                style={{
                  minWidth: `${Math.max(720, project.bars.length * 56)}px`,
                  backgroundSize: `${100 / project.bars.length}% 100%`,
                }}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  if (playing || audioClipLoading) return;

                  const clipId = event.dataTransfer.getData("text/plain");
                  const rect = event.currentTarget.getBoundingClientRect();
                  const fraction = Math.max(
                    0,
                    Math.min(1, (event.clientX - rect.left) / rect.width)
                  );
                  const step = Math.max(
                    0,
                    Math.min(audioTimelineSteps - 1, Math.round(fraction * audioTimelineSteps))
                  );

                  commitProject((current) => {
                    const next = moveMusicAudioClip(current.audioClips, clipId, step);
                    return next === current.audioClips
                      ? current
                      : { ...current, audioClips: next };
                  });
                }}
              >
                {project.audioClips.map((clip) => {
                  const asset = project.audioAssets.find(
                    (item) => item.id === clip.assetId
                  );
                  const durationSteps =
                    (clip.sourceEndSeconds - clip.sourceStartSeconds) *
                    getMusicAudioClipTempoRatio(clip, bpm) /
                    getMusicStepDuration(bpm);
                  const left = clip.startStep / audioTimelineSteps * 100;
                  const width = Math.max(
                    0.8,
                    Math.min(
                      durationSteps,
                      Math.max(0, audioTimelineSteps - clip.startStep)
                    ) / audioTimelineSteps * 100
                  );

                  return (
                    <button
                      type="button"
                      key={clip.id}
                      draggable={!playing && !audioClipLoading}
                      className={`music-audio-timeline-clip ${selectedAudioClipId === clip.id ? "is-selected" : ""}`}
                      style={{ left: `${left}%`, width: `${width}%` }}
                      title={`${asset?.name ?? "Missing asset"} · ${clip.sourceStartSeconds.toFixed(2)}–${clip.sourceEndSeconds.toFixed(2)} s · Drag to move`}
                      aria-pressed={selectedAudioClipId === clip.id}
                      onClick={() => setSelectedAudioClipId(clip.id)}
                      onDragStart={(event) => {
                        event.dataTransfer.effectAllowed = "move";
                        event.dataTransfer.setData("text/plain", clip.id);
                      }}
                    >
                      <span>{asset?.name ?? "Missing audio asset"}</span>
                      <small>
                        {((clip.sourceEndSeconds - clip.sourceStartSeconds) *
                          getMusicAudioClipTempoRatio(clip, bpm)).toFixed(2)} s
                        {clip.tempoSync ? " · SYNC" : ""}
                      </small>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {selectedAudioClip && selectedAudioClipAsset && (
            <div className="music-audio-clip-inspector">
              <div className="music-audio-clip-inspector-heading">
                <strong>{selectedAudioClipAsset.name}</strong>
                <span>
                  BAR {Math.floor(selectedAudioClip.startStep / STEPS) + 1}
                  {" · "}
                  STEP {selectedAudioClip.startStep % STEPS + 1}
                </span>
              </div>

              <label>
                <span>Timeline position</span>
                <input
                  type="range"
                  min="0"
                  max={audioTimelineSteps - 1}
                  step="1"
                  value={Math.min(selectedAudioClip.startStep, audioTimelineSteps - 1)}
                  disabled={playing || audioClipLoading}
                  onChange={(event) => {
                    const step = Number(event.currentTarget.value);
                    commitProject((current) => {
                      const next = moveMusicAudioClip(current.audioClips, selectedAudioClip.id, step);
                      return next === current.audioClips
                        ? current
                        : { ...current, audioClips: next };
                    });
                  }}
                />
              </label>

              <label className="music-audio-clip-sync-toggle">
                <span>Tempo sync (pitch preserved)</span>
                <input
                  type="checkbox"
                  checked={selectedAudioClip.tempoSync === true}
                  disabled={playing || audioClipLoading}
                  onChange={(event) => {
                    const enabled = event.currentTarget.checked;
                    commitProject((current) => ({
                      ...current,
                      audioClips: setMusicAudioClipTempoSync(
                        current.audioClips,
                        selectedAudioClip.id,
                        enabled,
                        current.bpm,
                      ),
                    }));
                  }}
                />
              </label>

              <label>
                <span>Source BPM</span>
                <input
                  type="number"
                  min="60"
                  max="200"
                  step="1"
                  value={selectedAudioClip.sourceBpm ?? bpm}
                  disabled={playing || audioClipLoading}
                  onChange={(event) => {
                    const sourceBpm = event.currentTarget.valueAsNumber;
                    if (!Number.isFinite(sourceBpm)) return;
                    commitProject((current) => ({
                      ...current,
                      audioClips: setMusicAudioClipSourceBpm(
                        current.audioClips,
                        selectedAudioClip.id,
                        sourceBpm,
                      ),
                    }));
                  }}
                />
              </label>

              {selectedAudioClip.tempoSync && !selectedAudioClipTempoSupported && (
                <p className="music-audio-clip-tempo-warning">
                  This BPM combination needs a {selectedAudioClipTempoRatio.toFixed(2)}× stretch.
                  Tempo Sync supports 0.50×–2.00×. Adjust the source BPM or project BPM.
                </p>
              )}

              <label>
                <span>Trim start <output>{selectedAudioClip.sourceStartSeconds.toFixed(2)} s</output></span>
                <input
                  type="range"
                  min="0"
                  max={Math.max(0, selectedAudioClip.sourceEndSeconds - 0.01)}
                  step="0.01"
                  value={selectedAudioClip.sourceStartSeconds}
                  disabled={playing || audioClipLoading}
                  onChange={(event) => {
                    const startSeconds = Number(event.currentTarget.value);
                    commitProject((current) => {
                      const next = trimMusicAudioClip(
                        current.audioClips,
                        selectedAudioClip.id,
                        startSeconds,
                        selectedAudioClip.sourceEndSeconds,
                        selectedAudioClipAsset.durationSeconds,
                        current.bpm,
                      );
                      return next === current.audioClips
                        ? current
                        : { ...current, audioClips: next };
                    });
                  }}
                />
              </label>

              <label>
                <span>Trim end <output>{selectedAudioClip.sourceEndSeconds.toFixed(2)} s</output></span>
                <input
                  type="range"
                  min={selectedAudioClip.sourceStartSeconds + 0.01}
                  max={selectedAudioClipAsset.durationSeconds}
                  step="0.01"
                  value={selectedAudioClip.sourceEndSeconds}
                  disabled={playing || audioClipLoading}
                  onChange={(event) => {
                    const endSeconds = Number(event.currentTarget.value);
                    commitProject((current) => {
                      const next = trimMusicAudioClip(
                        current.audioClips,
                        selectedAudioClip.id,
                        selectedAudioClip.sourceStartSeconds,
                        endSeconds,
                        selectedAudioClipAsset.durationSeconds,
                        current.bpm,
                      );
                      return next === current.audioClips
                        ? current
                        : { ...current, audioClips: next };
                    });
                  }}
                />
              </label>

              <label>
                <span>Clip gain <output>{selectedAudioClip.gain.toFixed(2)}×</output></span>
                <input
                  type="range"
                  min="0"
                  max="4"
                  step="0.01"
                  value={selectedAudioClip.gain}
                  disabled={playing || audioClipLoading}
                  onChange={(event) => {
                    const gain = Number(event.currentTarget.value);
                    commitProject((current) => ({
                      ...current,
                      audioClips: setMusicAudioClipGain(
                        current.audioClips, selectedAudioClip.id, gain
                      ),
                    }));
                  }}
                />
              </label>

              <label>
                <span>Fade in <output>{selectedAudioClip.fadeInSeconds.toFixed(2)} s</output></span>
                <input
                  type="range"
                  min="0"
                  max={selectedAudioClip.sourceEndSeconds - selectedAudioClip.sourceStartSeconds}
                  step="0.01"
                  value={selectedAudioClip.fadeInSeconds}
                  disabled={playing || audioClipLoading}
                  onChange={(event) => {
                    const fade = Number(event.currentTarget.value);
                    commitProject((current) => ({
                      ...current,
                      audioClips: setMusicAudioClipFades(
                        current.audioClips,
                        selectedAudioClip.id,
                        fade,
                        selectedAudioClip.fadeOutSeconds,
                      ),
                    }));
                  }}
                />
              </label>

              <label>
                <span>Fade out <output>{selectedAudioClip.fadeOutSeconds.toFixed(2)} s</output></span>
                <input
                  type="range"
                  min="0"
                  max={selectedAudioClip.sourceEndSeconds - selectedAudioClip.sourceStartSeconds}
                  step="0.01"
                  value={selectedAudioClip.fadeOutSeconds}
                  disabled={playing || audioClipLoading}
                  onChange={(event) => {
                    const fade = Number(event.currentTarget.value);
                    commitProject((current) => ({
                      ...current,
                      audioClips: setMusicAudioClipFades(
                        current.audioClips,
                        selectedAudioClip.id,
                        selectedAudioClip.fadeInSeconds,
                        fade,
                      ),
                    }));
                  }}
                />
              </label>

              <div className="music-audio-clip-actions">
                <button
                  type="button"
                  className="music-playlist-action"
                  disabled={playing || audioClipLoading}
                  onClick={splitSelectedAudioClip}
                >
                  SPLIT AT MIDPOINT
                </button>
                <button
                  type="button"
                  className="music-playlist-action"
                  disabled={playing || audioClipLoading}
                  onClick={() => {
                    const id = selectedAudioClip.id;
                    commitProject((current) => ({
                      ...current,
                      audioClips: current.audioClips.filter((clip) => clip.id !== id),
                    }));
                    setSelectedAudioClipId("");
                  }}
                >
                  REMOVE CLIP
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="music-control-panel music-automation-panel">
          <div className="music-playlist-header">
            <div><span className="music-eyebrow">TIMELINE CONTROL</span><h2>Automation</h2></div>
            <span className="music-playlist-count">{project.bars.length} BARS</span>
          </div>
          <div className="music-automation-toolbar">
            <label className="music-control-field">
              <span>AUTOMATION TARGET</span>
              <select
                value={selectedAutomationTarget}
                onChange={(event) => selectAutomationTarget(
                  event.currentTarget.value as MusicAutomationTarget
                )}
              >
                {AUTOMATION_TARGETS.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
                {vst3AutomationTargets.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className={`music-automation-write ${automationWriteArmed ? "is-armed" : ""}`}
              aria-label="Arm automation write recording"
              aria-pressed={automationWriteArmed}
              onClick={toggleAutomationWrite}
            >{automationWriteArmed ? "WRITE ARMED" : "WRITE"}</button>
            <span className="music-automation-write-status" role="status">
              {automationWriteArmed
                ? (playing ? "RECORDING" : "ARMED · PLAY TO WRITE")
                : "READ MODE"}
            </span>
            <span className="music-automation-point-count">
              {project.automation.find((lane) => lane.target === selectedAutomationTarget)?.points.length ?? 0} points
            </span>
            <button
              type="button"
              className="music-playlist-action"
              disabled={!project.automation.some((lane) => lane.target === selectedAutomationTarget)}
              onClick={() => clearAutomationLane(selectedAutomationTarget)}
            >Clear lane</button>
          </div>
          <MusicAutomationEditor
            barCount={project.bars.length}
            points={project.automation.find((lane) => lane.target === selectedAutomationTarget)?.points ?? []}
            min={AUTOMATION_TARGETS.find((item) => item.value === selectedAutomationTarget)?.min ?? 0}
            max={AUTOMATION_TARGETS.find((item) => item.value === selectedAutomationTarget)?.max ?? 1}
            onAddPoint={(point) => updateAutomationPoint(selectedAutomationTarget, null, point)}
            onMovePoint={(previousStep, point) =>
              updateAutomationPoint(selectedAutomationTarget, previousStep, point)
            }
            onDeletePoint={(step) => deleteAutomationPoint(selectedAutomationTarget, step)}
          />
          <p className="music-automation-help">
            Click the lane to add a point. Drag points to shape automation.
            Right-click a point to remove it. Values interpolate between points.
          </p>
        </section>

        <section className="music-control-panel">
          <div className="music-playlist-header">
            <div><span className="music-eyebrow">SOUND DESIGN</span><h2>Instrument</h2></div>
            <span className="music-playlist-count">MELODY SYNTH</span>
          </div>

          <div className="music-instrument-preset-toolbar">
            <label className="music-control-field">
              <span>PRESET</span>
              <select
                value={selectedInstrumentPreset}
                onChange={(event) => applyInstrumentPreset(event.currentTarget.value)}
              >
                <option value="manual">Manual / Current</option>
                <optgroup label="Built-in">
                  {MUSIC_BUILT_IN_PRESETS.map((preset) => (
                    <option key={preset.name} value={`builtin:${preset.name}`}>{preset.name}</option>
                  ))}
                </optgroup>
                <optgroup label="Saved presets">
                  {instrument.presets.map((preset) => (
                    <option key={preset.name} value={`custom:${preset.name}`}>{preset.name}</option>
                  ))}
                </optgroup>
              </select>
            </label>
            <label className="music-control-field">
              <span>PRESET NAME</span>
              <input
                type="text"
                maxLength={32}
                value={newInstrumentPresetName}
                onChange={(event) => setNewInstrumentPresetName(event.currentTarget.value)}
              />
            </label>
            <button
              type="button"
              className="music-playlist-action"
              disabled={!newInstrumentPresetName.trim()}
              onClick={saveInstrumentPreset}
            >Save preset</button>
            {selectedInstrumentPreset.startsWith("custom:") && (
              <button
                type="button"
                className="music-playlist-action"
                onClick={deleteSelectedInstrumentPreset}
              >Delete preset</button>
            )}
          </div>

          <div className="music-control-grid">
            <label className="music-control-field">
              <span>VOICE MODE</span>
              <select
                value={instrument.voice}
                onChange={(event) =>
                  updateInstrument({
                    voice: event.currentTarget.value as Project["instrument"]["voice"],
                  })
                }
              >
                <option value="classic">Classic</option>
                <option value="fm">FM Synth</option>
                <option value="pluck">Pluck</option>
                <option value="organ">Organ</option>
                <option value="supersaw">Supersaw</option>
                <option value="sub">Sub Bass</option>
                <option value="brass">Brass</option>
                <option value="reed">Reed</option>
                <option value="metallic">Metallic FM</option>
              </select>
            </label>
            <label className="music-control-field">
              <span>BASE WAVEFORM</span>
              <select value={instrument.waveform}
                onChange={(event) => updateInstrument({ waveform: event.currentTarget.value as Project["instrument"]["waveform"] })}>
                <option value="sine">Sine</option>
                <option value="triangle">Triangle</option>
                <option value="square">Square</option>
                <option value="sawtooth">Sawtooth</option>
              </select>
            </label>
            <label className="music-control-field">
              <span>LAYER WAVEFORM</span>
              <select value={instrument.layerWaveform}
                onChange={(event) => updateInstrument({ layerWaveform: event.currentTarget.value as Project["instrument"]["layerWaveform"] })}>
                <option value="off">Off</option>
                <option value="sine">Sine</option>
                <option value="triangle">Triangle</option>
                <option value="square">Square</option>
                <option value="sawtooth">Sawtooth</option>
              </select>
            </label>
            <label className="music-control-field">
              <span>LAYER MIX <output>{Math.round(instrument.layerMix * 100)}%</output></span>
              <input type="range" min="0" max="1" step="0.01"
                value={instrument.layerMix}
                disabled={instrument.layerWaveform === "off"}
                onChange={(event) => updateInstrument({ layerMix: Number(event.currentTarget.value) })} />
            </label>
            <label className="music-control-field">
              <span>LAYER DETUNE <output>{instrument.layerDetune} cents</output></span>
              <input type="range" min="-100" max="100" step="1"
                value={instrument.layerDetune}
                disabled={instrument.layerWaveform === "off"}
                onChange={(event) => updateInstrument({ layerDetune: Number(event.currentTarget.value) })} />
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
            <label className="music-control-field">
              <span>ATTACK <output>{instrument.attack.toFixed(2)} s</output></span>
              <input type="range" min="0.001" max="2" step="0.001"
                value={instrument.attack}
                onChange={(event) => updateInstrument({ attack: Number(event.currentTarget.value) })} />
            </label>
            <label className="music-control-field">
              <span>DECAY <output>{instrument.decay.toFixed(2)} s</output></span>
              <input type="range" min="0.001" max="2" step="0.001"
                value={instrument.decay}
                onChange={(event) => updateInstrument({ decay: Number(event.currentTarget.value) })} />
            </label>
            <label className="music-control-field">
              <span>SUSTAIN <output>{Math.round(instrument.sustain * 100)}%</output></span>
              <input type="range" min="0" max="1" step="0.01"
                value={instrument.sustain}
                onChange={(event) => updateInstrument({ sustain: Number(event.currentTarget.value) })} />
            </label>
            <label className="music-control-field">
              <span>RELEASE <output>{instrument.release.toFixed(2)} s</output></span>
              <input type="range" min="0.005" max="3" step="0.005"
                value={instrument.release}
                onChange={(event) => updateInstrument({ release: Number(event.currentTarget.value) })} />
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
              <span>LOW EQ <output>{effects.eqLow > 0 ? "+" : ""}{effects.eqLow.toFixed(1)} dB</output></span>
              <input type="range" min="-18" max="18" step="0.5" value={effects.eqLow}
                onChange={(event) => updateEffects({ eqLow: Number(event.currentTarget.value) })} />
            </label>
            <label className="music-control-field">
              <span>MID EQ <output>{effects.eqMid > 0 ? "+" : ""}{effects.eqMid.toFixed(1)} dB</output></span>
              <input type="range" min="-18" max="18" step="0.5" value={effects.eqMid}
                onChange={(event) => updateEffects({ eqMid: Number(event.currentTarget.value) })} />
            </label>
            <label className="music-control-field">
              <span>HIGH EQ <output>{effects.eqHigh > 0 ? "+" : ""}{effects.eqHigh.toFixed(1)} dB</output></span>
              <input type="range" min="-18" max="18" step="0.5" value={effects.eqHigh}
                onChange={(event) => updateEffects({ eqHigh: Number(event.currentTarget.value) })} />
            </label>
            <label className="music-control-field music-effect-toggle">
              <span>COMPRESSOR</span>
              <input type="checkbox" checked={effects.compressorEnabled}
                onChange={(event) => updateEffects({ compressorEnabled: event.currentTarget.checked })} />
            </label>
            <label className="music-control-field">
              <span>THRESHOLD <output>{effects.compressorThreshold} dB</output></span>
              <input type="range" min="-60" max="0" step="1" value={effects.compressorThreshold}
                disabled={!effects.compressorEnabled}
                onChange={(event) => updateEffects({ compressorThreshold: Number(event.currentTarget.value) })} />
            </label>
            <label className="music-control-field">
              <span>RATIO <output>{effects.compressorRatio.toFixed(1)}:1</output></span>
              <input type="range" min="1" max="20" step="0.5" value={effects.compressorRatio}
                disabled={!effects.compressorEnabled}
                onChange={(event) => updateEffects({ compressorRatio: Number(event.currentTarget.value) })} />
            </label>
            <label className="music-control-field">
              <span>ATTACK <output>{Math.round(effects.compressorAttack * 1000)} ms</output></span>
              <input type="range" min="0.001" max="0.2" step="0.001" value={effects.compressorAttack}
                disabled={!effects.compressorEnabled}
                onChange={(event) => updateEffects({ compressorAttack: Number(event.currentTarget.value) })} />
            </label>
            <label className="music-control-field">
              <span>RELEASE <output>{Math.round(effects.compressorRelease * 1000)} ms</output></span>
              <input type="range" min="0.01" max="1" step="0.01" value={effects.compressorRelease}
                disabled={!effects.compressorEnabled}
                onChange={(event) => updateEffects({ compressorRelease: Number(event.currentTarget.value) })} />
            </label>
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
            <span className="music-playlist-count">{MIXER_TRACKS.length} CHANNELS</span>
          </div>
          <div className="music-master-volume">
            <div className="music-master-heading">
              <label htmlFor="music-master-volume">MASTER VOLUME</label>
              <strong>{Math.round(masterVolume * 100)}%</strong>
            </div>
            <input id="music-master-volume" type="range" min="0" max="1" step="0.01"
              value={masterVolume} aria-label="Master volume"
              onChange={(event) => setMasterVolume(Number(event.currentTarget.value))} />
          </div>
          <MusicLevelMeters
            channels={meterSources?.channels ?? null}
            master={meterSources?.master ?? null}
            active={meterSources !== null}
          />
          <div className="music-mixer-grid">
            {MIXER_TRACKS.map((track) => {
              const settings = mixer[track];
              return (
                <div className="music-mixer-channel" key={track}>
                  <div className="music-mixer-channel-title">
                    <strong>{track === "hat" ? "Closed Hat" : track === "audioClips" ? "Audio Clips" : track[0].toUpperCase() + track.slice(1)}</strong>
                    <span>{Math.round(settings.volume * 100)}%</span>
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
                  <label className="music-mixer-control">
                    <span>DELAY SEND <output>{Math.round(settings.delaySend * 100)}%</output></span>
                    <input type="range" min="0" max="1" step="0.01"
                      value={settings.delaySend}
                      onChange={(event) => updateMixer(track, { delaySend: Number(event.currentTarget.value) })}
                    />
                  </label>
                  <label className="music-mixer-control">
                    <span>REVERB SEND <output>{Math.round(settings.reverbSend * 100)}%</output></span>
                    <input type="range" min="0" max="1" step="0.01"
                      value={settings.reverbSend}
                      onChange={(event) => updateMixer(track, { reverbSend: Number(event.currentTarget.value) })}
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
        </section>
        </div>

        <aside className="music-sidebar">
          <section className="music-side-section">
            <span className="music-eyebrow">PROJECT</span>
            <h2>Untitled beat</h2>
            <p>Each Playlist bar has its own drum and melody clip. Select a bar to edit it.</p>
            <div className="music-stats">
              <div><small>LENGTH</small><strong>{project.bars.length} BARS</strong></div>
              <div><small>METER</small><strong>4 / 4</strong></div>
            </div>
          </section>

          <section className="music-side-section">
            <span className="music-eyebrow">SOUND ENGINE</span>
            <div className="music-synth-label"><Volume2 size={15} /><strong>Built-in drum synth</strong></div>
            <p>Kick, snare, hi-hat and a melodic synth are generated in real time. No external samples are required.</p>
          </section>

          <Vst3Panel
            sidechainRouting={
              vst3AutomationParameters?.classId
                ? project.vst3Sidechains[vst3AutomationParameters.classId] ?? {}
                : {}
            }
            onSidechainRouteChange={handleVst3SidechainRouteChange}
            onPluginChange={handleVst3PluginChange}
            onPluginStateSave={handleVst3PluginStateSave}
            onPluginParametersChange={handleVst3PluginParametersChange}
            onParameterChange={handleVst3ParameterChange}
          />

          <section className="music-side-section music-settings">
            <span className="music-eyebrow">PREFERENCES</span>
            <h2>Settings</h2>
            <label className="music-settings-field">
              <span>PLAYBACK LATENCY</span>
              <select
                value={preferences.latencyMode}
                disabled={playing || recording}
                onChange={(event) => setPreferences((current) => ({
                  ...current,
                  latencyMode: event.currentTarget.value as MusicStudioPreferences["latencyMode"],
                }))}
              >
                <option value="interactive">Interactive — lowest latency</option>
                <option value="balanced">Balanced</option>
                <option value="playback">Playback — relaxed latency</option>
              </select>
            </label>
            <small className="music-settings-note">
              Export sample rate is controlled in the Render toolbar. Live recording uses the audio device sample rate.
            </small>
            <div className="music-settings-autosave">
              <strong>PREFERENCES · SAVED</strong>
              <p>Audio settings are stored separately from your project.</p>
            </div>

            <div className="music-settings-autosave music-performance-panel" aria-live="polite">
              <strong>SCHEDULER & AUDIO DIAGNOSTICS</strong>
              <div className="music-performance-grid">
                <div>
                  <span>AUDIO CONTEXT</span>
                  <strong>{audioPerformance?.contextState ?? "Not initialized"}</strong>
                </div>
                <div>
                  <span>SAMPLE RATE</span>
                  <strong>
                    {audioPerformance?.sampleRateHz
                      ? `${audioPerformance.sampleRateHz.toLocaleString()} Hz`
                      : "N/A"}
                  </strong>
                </div>
                <div>
                  <span>BASE LATENCY</span>
                  <strong>
                    {audioPerformance?.baseLatencyMs == null
                      ? "N/A"
                      : `${audioPerformance.baseLatencyMs.toFixed(1)} ms`}
                  </strong>
                </div>
                <div>
                  <span>OUTPUT LATENCY</span>
                  <strong>
                    {audioPerformance?.outputLatencyMs == null
                      ? "N/A"
                      : `${audioPerformance.outputLatencyMs.toFixed(1)} ms`}
                  </strong>
                </div>
                <div>
                  <span>SCHEDULER LOAD</span>
                  <strong>
                    {audioPerformance?.scheduler
                      ? `${audioPerformance.scheduler.loadPercent.toFixed(1)}%`
                      : "—"}
                  </strong>
                </div>
                <div>
                  <span>AVERAGE PASS</span>
                  <strong>
                    {audioPerformance?.scheduler
                      ? `${audioPerformance.scheduler.averagePassMs.toFixed(2)} ms`
                      : "—"}
                  </strong>
                </div>
                <div>
                  <span>MAXIMUM PASS</span>
                  <strong>
                    {audioPerformance?.scheduler
                      ? `${audioPerformance.scheduler.maxPassMs.toFixed(2)} ms`
                      : "—"}
                  </strong>
                </div>
                <div>
                  <span>OVERRUNS / WINDOW</span>
                  <strong>{audioPerformance?.scheduler?.overrunCount ?? "—"}</strong>
                </div>
                <div>
                  <span>SAMPLES / WINDOW</span>
                  <strong>{audioPerformance?.scheduler?.passCount ?? "—"}</strong>
                </div>
              </div>
              <p className="music-performance-note">
                Scheduler load measures main-thread scheduling time against the 25 ms
                polling interval. It is not total system CPU or audio-render-thread usage.
                Latency figures are browser estimates and may be unavailable.
              </p>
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
        <span>{bpm} BPM <b>·</b> 4/4 <b>·</b> {project.bars.length} bars <b>·</b> 16 steps <b>·</b> {notes.length} notes</span>
        {audioError && <span className="music-error" role="alert">{audioError}</span>}
      </footer>
    </main>
  );
}
