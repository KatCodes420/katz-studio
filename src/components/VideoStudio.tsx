import { STUDIO_ASSET_USE_EVENT, type StudioAssetUseRequest } from "../studioAssetEvents";
import { STUDIO_COMMAND_EVENT, type StudioCommandRequest } from "../shortcuts/registry";
import { toggleSelection, toggleSelectionGroup } from "../shared/selection";
import { cloneClipboardData } from "../shared/clipboard";
import {
  cloneNestedSequences,
  createNestedSequenceFromClips,
  flattenNestedTimelineClips
} from "../video/nesting";
import { applyClipTransitionDrag, applyClipTransitionIn, getCrossDissolveInMaxDuration, type ClipTransitionType, type WipeDirection } from "../video/transitions";
import { recordHistorySnapshot, undoHistorySnapshot, redoHistorySnapshot } from "../shared/history";
import { useEffect, useMemo, useRef, useState } from "react";
import { createRenderSnapshot } from "../video/renderQueue";
import {
  clampVideoTimelineHeight,
  readVideoWorkspacePreferences,
  saveVideoWorkspacePreferences,
  type VideoScopeVisibility
} from "../video/workspacePreferences";
import { combineColorCorrectionGains, colorCorrectionMatrixValues } from "../video/color";
import { VideoScopes } from "./VideoScopes";
import type { DragEvent, PointerEvent as ReactPointerEvent } from "react";
import {
  Video, Music, Image as ImageIcon, Upload, Download,
  Trash2, Play, Pause, Scissors, Copy, FolderOpen,
  Volume2, Film, Loader2, Plus, RefreshCw, Save, Lock, Unlock, Flag, Type, ZoomIn, ZoomOut, Maximize2, Minimize2
} from "lucide-react";
import "./VideoStudio.css";

const API = "";

type MediaKind = "video" | "audio" | "image";
type MediaSort = "name" | "size" | "duration" | "kind";
type RippleScope = "track" | "all";

type Asset = {
  id: string;
  name: string;
  mime: string;
  kind: MediaKind;
  size: number;
  duration: number;
  width: number;
  height: number;
  hasAudio: boolean;
  url: string;
  sourceFps?: number;
  videoCodec?: string;
  videoBitrate?: number;
  audioCodec?: string;
  audioBitrate?: number;
  audioSampleRate?: number;
  audioChannels?: number;
  audioChannelLayout?: string;
  formatBitrate?: number;
  available?: boolean;
  sha256?: string;
  proxyStatus?: "none" | "generating" | "ready";
  proxyUrl?: string | null;
  proxyProgress?: number;
};

type ProjectAssetReference = Pick<
  Asset,
  "id" | "name" | "mime" | "kind" | "size" |
  "duration" | "width" | "height" | "hasAudio" | "sha256"
>;

type AnimationValues = {
  x: number;
  y: number;
  scale: number;
  opacity: number;
  volume: number;
};

type PreviewAnimationValues = AnimationValues & {
  clipPath?: string;
};

type AnimationProperty = keyof AnimationValues;

type KeyframeEasing = "linear" | "ease-in" | "ease-out" | "ease-in-out";

const KEYFRAME_EASINGS: { value: KeyframeEasing; label: string }[] = [
  { value: "linear", label: "Linear" },
  { value: "ease-in", label: "Ease In" },
  { value: "ease-out", label: "Ease Out" },
  { value: "ease-in-out", label: "Ease In-Out" }
];

type Keyframe = AnimationValues & {
  easing?: KeyframeEasing;
  id: string;
  time: number;
};

type TitleClipSettings = {
  text: string;
  fontFamily: "DejaVu Sans" | "DejaVu Serif" | "DejaVu Sans Mono";
  fontSize: number;
  color: string;
  align: "left" | "center" | "right";
  verticalAlign: "top" | "center" | "bottom";
  backgroundEnabled: boolean;
  backgroundColor: string;
};

type ClipEffectSettings = {
  brightness: number;
  contrast: number;
  saturation: number;
  blur: number;
  exposure: number;
  temperature: number;
  tint: number;
};

const DEFAULT_CLIP_EFFECTS: ClipEffectSettings = {
  brightness: 0,
  contrast: 100,
  saturation: 100,
  blur: 0,
  exposure: 0,
  temperature: 0,
  tint: 0
};

type EffectKeyframe = ClipEffectSettings & {
  id: string;
  time: number;
  easing?: KeyframeEasing;
};

type InheritedEffectAnimation = {
  offset: number;
  effects: ClipEffectSettings;
  keyframes: EffectKeyframe[];
};

type Clip = {
  id: string;
  assetId: string;
  title?: TitleClipSettings;
  effects?: ClipEffectSettings;
  inheritedEffects?: ClipEffectSettings[];
  effectKeyframes?: EffectKeyframe[];
  inheritedEffectAnimations?: InheritedEffectAnimation[];
  start: number;
  duration: number;
  sourceStart: number;
  track: number;
  groupId?: string;
  nestedSequenceId?: string;
  role?: "visual" | "audio";
  volume: number;
  includeAudio: boolean;
  fadeIn?: number;
  fadeOut?: number;
  crossDissolveIn?: number;
  crossDissolveSourceAdvance?: number;
  transitionInType?: ClipTransitionType;
  transitionDirection?: WipeDirection;
  transitionOutType?: ClipTransitionType;
  transitionOutDuration?: number;
  transitionOutClipId?: string;
  inheritedCrossDissolves?: Array<{ offset: number; duration: number }>;
  inheritedClipTransitions?: Array<{
    offset: number;
    duration: number;
    type: ClipTransitionType;
    direction?: WipeDirection;
    edge: "in" | "out";
  }>;
  keyframes?: Keyframe[];
  inheritedAnimations?: Array<{
    offset: number;
    keyframes: Keyframe[];
  }>;
  inheritedVolumeScale?: number;
};
function clampClipEffects(effect: ClipEffectSettings): ClipEffectSettings {
  return {
    brightness: Math.max(-100, Math.min(100, effect.brightness ?? 0)),
    contrast: Math.max(0, Math.min(200, effect.contrast ?? 100)),
    saturation: Math.max(0, Math.min(200, effect.saturation ?? 100)),
    blur: Math.max(0, Math.min(20, effect.blur ?? 0)),
    exposure: Math.max(-5, Math.min(5, effect.exposure ?? 0)),
    temperature: Math.max(-100, Math.min(100, effect.temperature ?? 0)),
    tint: Math.max(-100, Math.min(100, effect.tint ?? 0))
  };
}

function evaluateEffectKeyframes(
  base: ClipEffectSettings,
  keyframes: EffectKeyframe[] | undefined,
  localTime: number
): ClipEffectSettings {
  const frames = [...(keyframes ?? [])].sort((a, b) => a.time - b.time);
  const initial = clampClipEffects({ ...DEFAULT_CLIP_EFFECTS, ...base });
  if (!frames.length) return initial;

  const values = (frame: EffectKeyframe) =>
    clampClipEffects({ ...DEFAULT_CLIP_EFFECTS, ...frame });

  const time = Math.max(0, localTime);
  if (time <= frames[0].time) return values(frames[0]);

  for (let i = 0; i < frames.length - 1; i++) {
    const a = frames[i];
    const b = frames[i + 1];
    if (time > b.time) continue;

    const linear = Math.max(
      0,
      Math.min(1, (time - a.time) / Math.max(0.0001, b.time - a.time))
    );
    const ratio = applyKeyframeEasing(linear, a.easing);
    const from = values(a);
    const to = values(b);

    return clampClipEffects({
      brightness: from.brightness + (to.brightness - from.brightness) * ratio,
      contrast: from.contrast + (to.contrast - from.contrast) * ratio,
      saturation: from.saturation + (to.saturation - from.saturation) * ratio,
      blur: from.blur + (to.blur - from.blur) * ratio,
      exposure: from.exposure + (to.exposure - from.exposure) * ratio,
      temperature: from.temperature + (to.temperature - from.temperature) * ratio,
      tint: from.tint + (to.tint - from.tint) * ratio
    });
  }

  return values(frames[frames.length - 1]);
}

function clipEffectLayers(
  clip: Pick<Clip, "effects" | "inheritedEffects" | "effectKeyframes" | "inheritedEffectAnimations">,
  localTime = 0
): ClipEffectSettings[] {
  const ownBase = { ...DEFAULT_CLIP_EFFECTS, ...clip.effects };
  return [
    ...(clip.inheritedEffects ?? []).map(effect =>
      clampClipEffects({ ...DEFAULT_CLIP_EFFECTS, ...effect })
    ),
    ...(clip.inheritedEffectAnimations ?? []).map(layer =>
      evaluateEffectKeyframes(layer.effects, layer.keyframes, localTime + layer.offset)
    ),
    evaluateEffectKeyframes(ownBase, clip.effectKeyframes, localTime)
  ];
}

function clipEffectsCss(
  clip: Pick<Clip, "effects" | "inheritedEffects" | "effectKeyframes" | "inheritedEffectAnimations">,
  localTime = 0
): string {
  const filters = clipEffectLayers(clip, localTime).flatMap(effect => {
    const layerFilters: string[] = [];
    if (effect.brightness !== 0) layerFilters.push("brightness(" + (1 + effect.brightness / 100) + ")");
    if (effect.contrast !== 100) layerFilters.push("contrast(" + (effect.contrast / 100) + ")");
    if (effect.saturation !== 100) layerFilters.push("saturate(" + (effect.saturation / 100) + ")");
    if (effect.blur > 0) layerFilters.push("blur(" + effect.blur + "px)");
    return layerFilters;
  });
  return filters.join(" ");
}

function clipColorMatrix(
  clip: Pick<Clip, "effects" | "inheritedEffects" | "effectKeyframes" | "inheritedEffectAnimations">,
  localTime = 0
): string {
  return colorCorrectionMatrixValues(
    combineColorCorrectionGains(clipEffectLayers(clip, localTime))
  );
}

function colorFilterId(clipId: string): string {
  return "vs-color-" + clipId.replace(/[^a-zA-Z0-9_-]/g, "");
}


type NestedSequence = {
  id: string;
  name: string;
  duration: number;
  clips: Clip[];
  tracks: TimelineTrack[];
};

type ExportSettings = {
  width: number;
  height: number;
  fps: number;
  codec: "h264" | "hevc";
  bitrate: number;
  hardware: boolean;
};

type Health = {
  ok: boolean;
  hardware: { h264: boolean; hevc: boolean };
  ffmpegVersion: string;
};

type TrackKind = "visual" | "audio";

type TimelineTrack = {
  id: number;
  name: string;
  kind: TrackKind;
  locked?: boolean;
};

type TimelineMarker = {
  id: string;
  time: number;
  name: string;
  color: string;
};

const TIMELINE_MARKER_COLORS = [
  { name: "Gold", value: "#f5c451" },
  { name: "Mint", value: "#61c9a8" },
  { name: "Sky Blue", value: "#69a9ff" },
  { name: "Lavender", value: "#d58cff" },
  { name: "Coral", value: "#ff8b8b" }
] as const;

function findAdjacentTimelineMarker(
  markers: TimelineMarker[],
  playhead: number,
  direction: number
): TimelineMarker | undefined {
  const ordered = [...markers].sort((a, b) => a.time - b.time);
  if (direction >= 0) {
    return ordered.find(marker => marker.time > playhead + 0.001);
  }
  return [...ordered].reverse().find(marker => marker.time < playhead - 0.001);
}

function trackIsLocked(trackId: number, tracks: TimelineTrack[]): boolean {
  return tracks.some(track => track.id === trackId && track.locked === true);
}

function moveClipGroup(clips: Clip[], ids: string[], delta: number): Clip[] {
  if (!Number.isFinite(delta) || ids.length === 0) return clips;
  const selected = new Set(ids);
  const items = clips.filter(clip => selected.has(clip.id));
  if (items.length === 0) return clips;
  const earliest = Math.min(...items.map(clip => clip.start));
  const boundedDelta = Math.max(-earliest, delta);
  if (Math.abs(boundedDelta) <= 0.000001) return clips;
  return clips.map(clip =>
    selected.has(clip.id)
      ? { ...clip, start: clip.start + boundedDelta }
      : clip
  );
}

function expandClipGroupSelection(clips: Clip[], ids: string[]): string[] {
  const requested = new Set(ids);
  const groups = new Set(
    clips
      .filter(clip => requested.has(clip.id) && clip.groupId)
      .map(clip => clip.groupId as string)
  );

  return clips
    .filter(clip => requested.has(clip.id) || (!!clip.groupId && groups.has(clip.groupId)))
    .map(clip => clip.id);
}

function getClipGroupIds(clips: Clip[], clipId: string): string[] {
  const clip = clips.find(item => item.id === clipId);
  if (!clip) return [];
  if (!clip.groupId) return [clip.id];

  return clips
    .filter(item => item.groupId === clip.groupId)
    .map(item => item.id);
}

function groupTimelineClips(clips: Clip[], ids: string[], groupId: string): Clip[] {
  const selected = new Set(ids);
  if (selected.size < 2 || !groupId) return clips;

  return clips.map(clip =>
    selected.has(clip.id) ? { ...clip, groupId } : clip
  );
}

function ungroupTimelineClips(clips: Clip[], ids: string[]): Clip[] {
  const selected = new Set(ids);
  const groupIds = new Set(
    clips
      .filter(clip => selected.has(clip.id) && clip.groupId)
      .map(clip => clip.groupId as string)
  );
  if (groupIds.size === 0) return clips;

  return clips.map(clip => {
    if (!clip.groupId || !groupIds.has(clip.groupId)) return clip;
    const ungrouped = { ...clip };
    delete ungrouped.groupId;
    return ungrouped;
  });
}

function remapPastedClipGroupId(
  groupId: string | undefined,
  groupIds: Map<string, string>,
  createId: () => string
): string | undefined {
  if (!groupId) return undefined;

  const existing = groupIds.get(groupId);
  if (existing) return existing;

  const next = createId();
  groupIds.set(groupId, next);
  return next;
}

function cloneProjectClips(clips: Clip[]): Clip[] {
  return clips.map(clip => ({
    ...clip,
    title: clip.title ? { ...clip.title } : undefined,
    effects: clip.effects ? { ...clip.effects } : undefined,
    inheritedEffects: clip.inheritedEffects?.map(effect => ({ ...effect })),
    effectKeyframes: clip.effectKeyframes?.map(frame => ({ ...frame })),
    inheritedEffectAnimations: clip.inheritedEffectAnimations?.map(layer => ({
      ...layer,
      effects: { ...layer.effects },
      keyframes: layer.keyframes.map(frame => ({ ...frame }))
    })),
    keyframes: clip.keyframes?.map(frame => ({ ...frame })),
    inheritedCrossDissolves: clip.inheritedCrossDissolves?.map(layer => ({ ...layer })),
    inheritedClipTransitions: clip.inheritedClipTransitions?.map(layer => ({ ...layer }))
  }));
}

function toggleTimelineClipSelection(
  selectedIds: string[],
  clipId: string,
  clips: Clip[] = []
): { selectedClipIds: string[]; primaryId: string } {
  const clicked = clips.find(clip => clip.id === clipId);
  const groupIds = clicked?.groupId
    ? clips.filter(clip => clip.groupId === clicked.groupId).map(clip => clip.id)
    : [clipId];

  const isGroupSelected = groupIds.some(id => selectedIds.includes(id));
  const next = isGroupSelected
    ? selectedIds.filter(id => !groupIds.includes(id))
    : [...selectedIds.filter(id => !groupIds.includes(id)), ...groupIds];

  return {
    selectedClipIds: next,
    primaryId: next.includes(clipId)
      ? clipId
      : next[next.length - 1] ?? ""
  };
}

function findAdjacentClipPairs(
  clips: Clip[],
  tolerance = 0.001
): { left: Clip; right: Clip }[] {
  const ordered = [...clips].sort(
    (a, b) =>
      a.track - b.track ||
      a.start - b.start ||
      (a.start + a.duration) - (b.start + b.duration)
  );
  const pairs: { left: Clip; right: Clip }[] = [];

  for (let index = 0; index < ordered.length - 1; index++) {
    const left = ordered[index];
    const right = ordered[index + 1];

    if (
      left.track === right.track &&
      Math.abs(left.start + left.duration - right.start) <= tolerance
    ) {
      pairs.push({ left, right });
    }
  }

  return pairs;
}

function applyRollEdit(
  clips: Clip[],
  leftClipId: string,
  rightClipId: string,
  requestedDelta: number,
  leftSourceDuration: number,
  rightSourceDuration: number,
  minimumDuration = 0.1
): Clip[] | null {
  const left = clips.find(clip => clip.id === leftClipId);
  const right = clips.find(clip => clip.id === rightClipId);
  const epsilon = 0.000001;

  if (
    !left ||
    !right ||
    left.id === right.id ||
    left.track !== right.track ||
    !Number.isFinite(requestedDelta) ||
    !Number.isFinite(minimumDuration) ||
    minimumDuration <= 0 ||
    Math.abs(left.start + left.duration - right.start) > 0.001
  ) {
    return null;
  }

  const leftSourceEnd = left.sourceStart + left.duration;
  const rightSourceEnd = right.sourceStart + right.duration;

  if (
    left.duration < minimumDuration - epsilon ||
    right.duration < minimumDuration - epsilon ||
    left.sourceStart < -epsilon ||
    right.sourceStart < -epsilon ||
    (leftSourceDuration > 0 &&
      leftSourceEnd > leftSourceDuration + epsilon) ||
    (rightSourceDuration > 0 &&
      rightSourceEnd > rightSourceDuration + epsilon)
  ) {
    return null;
  }

  const minimumDelta = Math.max(
    minimumDuration - left.duration,
    -right.sourceStart
  );
  const maximumDelta = Math.min(
    right.duration - minimumDuration,
    leftSourceDuration > 0
      ? leftSourceDuration - left.sourceStart - left.duration
      : Infinity
  );

  if (maximumDelta < minimumDelta - epsilon) return null;

  const delta = Math.max(
    minimumDelta,
    Math.min(maximumDelta, requestedDelta)
  );

  if (Math.abs(delta) <= epsilon) return null;

  const updatedLeft: Clip = {
    ...left,
    duration: left.duration + delta
  };
  const updatedRight: Clip = {
    ...right,
    start: right.start + delta,
    sourceStart: right.sourceStart + delta,
    duration: right.duration - delta
  };

  return clips.map(clip => {
    if (clip.id === leftClipId) return updatedLeft;
    if (clip.id === rightClipId) return updatedRight;
    return clip;
  });
}

function findAdjacentSlideTriplet(
  clips: Clip[],
  middleClipId: string,
  tolerance = 0.001
): { left: Clip; middle: Clip; right: Clip } | null {
  const middle = clips.find(clip => clip.id === middleClipId);
  if (!middle) return null;

  const sameTrack = clips.filter(
    clip => clip.track === middle.track && clip.id !== middle.id
  );
  const leftCandidates = sameTrack.filter(
    clip => Math.abs(clip.start + clip.duration - middle.start) <= tolerance
  );
  const rightCandidates = sameTrack.filter(
    clip =>
      Math.abs(middle.start + middle.duration - clip.start) <= tolerance
  );

  if (leftCandidates.length !== 1 || rightCandidates.length !== 1) {
    return null;
  }

  return {
    left: leftCandidates[0],
    middle,
    right: rightCandidates[0]
  };
}

function applySlipEdit(
  clips: Clip[],
  clipId: string,
  requestedDelta: number,
  sourceDuration: number
): Clip[] | null {
  const clip = clips.find(item => item.id === clipId);
  const epsilon = 0.000001;

  if (
    !clip ||
    !Number.isFinite(requestedDelta) ||
    !Number.isFinite(sourceDuration) ||
    clip.duration <= 0 ||
    clip.sourceStart < 0 ||
    (sourceDuration > 0 &&
      clip.sourceStart + clip.duration > sourceDuration + epsilon)
  ) {
    return null;
  }

  const maximumSourceStart = sourceDuration > 0
    ? Math.max(0, sourceDuration - clip.duration)
    : Infinity;

  const nextSourceStart = Math.max(
    0,
    Math.min(maximumSourceStart, clip.sourceStart + requestedDelta)
  );

  if (Math.abs(nextSourceStart - clip.sourceStart) <= epsilon) {
    return null;
  }

  return clips.map(item =>
    item.id === clipId
      ? { ...item, sourceStart: nextSourceStart }
      : item
  );
}

function applySlideEdit(
  clips: Clip[],
  middleClipId: string,
  requestedDelta: number,
  leftSourceDuration: number,
  rightSourceDuration: number,
  minimumDuration = 0.1
): Clip[] | null {
  const triplet = findAdjacentSlideTriplet(clips, middleClipId);
  const epsilon = 0.000001;

  if (
    !triplet ||
    !Number.isFinite(requestedDelta) ||
    !Number.isFinite(leftSourceDuration) ||
    !Number.isFinite(rightSourceDuration) ||
    !Number.isFinite(minimumDuration) ||
    minimumDuration <= 0
  ) {
    return null;
  }

  const { left, middle, right } = triplet;
  const leftSourceEnd = left.sourceStart + left.duration;
  const rightSourceEnd = right.sourceStart + right.duration;

  if (
    left.duration < minimumDuration - epsilon ||
    right.duration < minimumDuration - epsilon ||
    left.sourceStart < 0 ||
    right.sourceStart < 0 ||
    (leftSourceDuration > 0 &&
      leftSourceEnd > leftSourceDuration + epsilon) ||
    (rightSourceDuration > 0 &&
      rightSourceEnd > rightSourceDuration + epsilon)
  ) {
    return null;
  }

  const minimumDelta = Math.max(
    minimumDuration - left.duration,
    -right.sourceStart
  );
  const maximumDelta = Math.min(
    right.duration - minimumDuration,
    leftSourceDuration > 0
      ? leftSourceDuration - left.sourceStart - left.duration
      : Infinity
  );

  if (maximumDelta < minimumDelta - epsilon) return null;

  const delta = Math.max(
    minimumDelta,
    Math.min(maximumDelta, requestedDelta)
  );

  if (Math.abs(delta) <= epsilon) return null;

  const updatedLeft: Clip = {
    ...left,
    duration: left.duration + delta
  };
  const updatedMiddle: Clip = {
    ...middle,
    start: middle.start + delta
  };
  const updatedRight: Clip = {
    ...right,
    start: right.start + delta,
    sourceStart: right.sourceStart + delta,
    duration: right.duration - delta
  };

  return clips.map(clip => {
    if (clip.id === left.id) return updatedLeft;
    if (clip.id === middle.id) return updatedMiddle;
    if (clip.id === right.id) return updatedRight;
    return clip;
  });
}

function preserveLockedTrackClips(
  snapshot: Clip[],
  current: Clip[],
  tracks: TimelineTrack[]
): Clip[] {
  const lockedIds = new Set(
    tracks.filter(track => track.locked === true).map(track => track.id)
  );
  return [
    ...snapshot.filter(clip => !lockedIds.has(clip.track)),
    ...current.filter(clip => lockedIds.has(clip.track))
  ];
}

type ProjectDocument = {
  schemaVersion: 1;
  id: string;
  name: string;
  createdAt: string;
  updatedAt?: string;
  assetIds: string[];
  assetRefs?: ProjectAssetReference[];
  clips: Clip[];
  nestedSequences?: NestedSequence[];
  tracks: TimelineTrack[];
  markers?: TimelineMarker[];
  activeTrackId: number;
  selectedClipId: string;
  selectedAssetId: string;
  playhead: number;
  preset: Preset;
  settings: ExportSettings;
};

type ProjectSummary = {
  id: string;
  name: string;
  updatedAt: string;
  clipCount: number;
};

type ProjectVersion = {
  file: string;
  name: string;
  updatedAt: string;
  clipCount: number;
};

type Preset = "tiktok" | "shorts" | "youtube" | "youtube4k" | "youtube8k" | "original" | "custom";

type CustomExportPreset = {
  id: string;
  name: string;
  settings: ExportSettings;
};

type RenderQueueStatus =
  | "queued" | "running" | "cancelling" | "completed" | "failed" | "cancelled";

type RenderQueueItem = {
  id: string;
  name: string;
  settings: ExportSettings;
  clips: Record<string, unknown>[];
  status: RenderQueueStatus;
  progress: number;
  jobId?: string;
  download?: string;
  error?: string;
  cancelRequested?: boolean;
};

const CUSTOM_EXPORT_PRESETS_KEY = "katz-studio.video.custom-export-presets.v1";

function isCustomExportPreset(value: unknown): value is CustomExportPreset {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<CustomExportPreset>;
  const settings = candidate.settings as Partial<ExportSettings> | undefined;
  return typeof candidate.id === "string" &&
    typeof candidate.name === "string" &&
    !!settings &&
    Number.isFinite(settings.width) &&
    Number.isFinite(settings.height) &&
    Number.isFinite(settings.fps) &&
    (settings.codec === "h264" || settings.codec === "hevc") &&
    Number.isFinite(settings.bitrate) &&
    typeof settings.hardware === "boolean";
}

const PRESETS: Record<Exclude<Preset, "custom" | "original">, ExportSettings> = {
  tiktok:   { width: 1080, height: 1920, fps: 30, codec: "h264", bitrate: 16, hardware: true },
  shorts:   { width: 1080, height: 1920, fps: 30, codec: "h264", bitrate: 16, hardware: true },
  youtube:  { width: 1920, height: 1080, fps: 30, codec: "h264", bitrate: 16, hardware: true },
  youtube4k:{ width: 3840, height: 2160, fps: 60, codec: "hevc", bitrate: 65, hardware: true },
  youtube8k:{ width: 7680, height: 4320, fps: 60, codec: "hevc", bitrate: 160, hardware: true },
};

const uid = () => crypto.randomUUID();
const assetUrl = (asset: Asset, preferProxy = false) =>
  `${API}${preferProxy && asset.kind === "video" &&
    asset.proxyStatus === "ready" && asset.proxyUrl
      ? asset.proxyUrl
      : asset.url}`;

function timeLabel(value: number) {
  const total = Math.max(0, value);
  const minutes = Math.floor(total / 60);
  const seconds = Math.floor(total % 60);
  const hundredths = Math.floor((total % 1) * 100);
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(hundredths).padStart(2, "0")}`;
}

function sizeLabel(value: number) {
  if (value >= 1024 ** 3) return `${(value / 1024 ** 3).toFixed(2)} GB`;
  if (value >= 1024 ** 2) return `${(value / 1024 ** 2).toFixed(1)} MB`;
  return `${(value / 1024).toFixed(0)} KB`;
}

const DEFAULT_ANIMATION: AnimationValues = {
  x: 0, y: 0, scale: 1, opacity: 1, volume: 1
};

function applyKeyframeEasing(
  progress: number,
  easing: KeyframeEasing = "linear"
): number {
  const t = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));

  switch (easing) {
    case "ease-in":
      return t * t * t;
    case "ease-out":
      return 1 - Math.pow(1 - t, 3);
    case "ease-in-out":
      return t < 0.5
        ? 4 * t * t * t
        : 1 - Math.pow(-2 * t + 2, 3) / 2;
    default:
      return t;
  }
}

function evaluateClipAnimation(clip: Clip, localTime: number): PreviewAnimationValues {
  const evaluateKeyframes = (
    keyframes: Keyframe[] | undefined,
    fallbackVolume: number,
    timeValue: number
  ): AnimationValues => {
    const frames = [...(keyframes || [])].sort((a, b) => a.time - b.time);

    if (!frames.length) {
      return { ...DEFAULT_ANIMATION, volume: fallbackVolume };
    }

    const values = (frame: Keyframe): AnimationValues => ({
      x: frame.x,
      y: frame.y,
      scale: frame.scale,
      opacity: frame.opacity,
      volume: frame.volume
    });

    const time = Math.max(0, timeValue);
    if (time <= frames[0].time) return values(frames[0]);

    for (let i = 0; i < frames.length - 1; i++) {
      const a = frames[i];
      const b = frames[i + 1];

      if (time <= b.time) {
        const linearRatio = Math.max(
          0,
          Math.min(1, (time - a.time) / Math.max(0.0001, b.time - a.time))
        );
        const ratio = applyKeyframeEasing(linearRatio, a.easing);
        return {
          x: a.x + (b.x - a.x) * ratio,
          y: a.y + (b.y - a.y) * ratio,
          scale: a.scale + (b.scale - a.scale) * ratio,
          opacity: a.opacity + (b.opacity - a.opacity) * ratio,
          volume: a.volume + (b.volume - a.volume) * ratio
        };
      }
    }

    return values(frames[frames.length - 1]);
  };

  const result: PreviewAnimationValues = evaluateKeyframes(
    clip.keyframes,
    clip.volume,
    localTime
  );

  // A child's own animated volume replaces its base clip volume. Restore
  // the static volume contributed by its enclosing nested containers.
  if (clip.keyframes?.length) {
    result.volume *= clip.inheritedVolumeScale ?? 1;
  }

  // Parent animation clocks are relative to each parent, not the child.
  for (const layer of clip.inheritedAnimations ?? []) {
    const inherited = evaluateKeyframes(
      layer.keyframes,
      1,
      localTime + layer.offset
    );

    result.x += inherited.x;
    result.y += inherited.y;
    result.scale *= inherited.scale;
    result.opacity *= inherited.opacity;
    result.volume *= inherited.volume;
  }

  const fadeIn = Math.max(0, Math.min(clip.duration, clip.fadeIn ?? 0));
  const fadeOut = Math.max(0, Math.min(clip.duration, clip.fadeOut ?? 0));

  if (fadeIn > 0) {
    result.opacity *= Math.max(0, Math.min(1, localTime / fadeIn));
  }
  if (fadeOut > 0) {
    result.opacity *= Math.max(
      0,
      Math.min(1, (clip.duration - localTime) / fadeOut)
    );
  }

  const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
  const crossDissolveIn = Math.max(
    0,
    Math.min(clip.duration, clip.crossDissolveIn ?? 0)
  );
  const transitionInType = clip.transitionInType ?? "cross-dissolve";
  const wipeInsets = { top: 0, right: 0, bottom: 0, left: 0 };
  let hasWipe = false;

  const addWipe = (direction: WipeDirection | undefined, progressValue: number) => {
    const hidden = 100 * (1 - clamp01(progressValue));
    hasWipe = true;
    switch (direction ?? "left") {
      case "left":
        wipeInsets.right = Math.max(wipeInsets.right, hidden);
        break;
      case "right":
        wipeInsets.left = Math.max(wipeInsets.left, hidden);
        break;
      case "up":
        wipeInsets.bottom = Math.max(wipeInsets.bottom, hidden);
        break;
      case "down":
        wipeInsets.top = Math.max(wipeInsets.top, hidden);
        break;
    }
  };

  if (crossDissolveIn > 0) {
    const progress = clamp01(localTime / crossDissolveIn);
    if (transitionInType === "fade-through-black") {
      result.opacity *= clamp01(progress * 2 - 1);
    } else if (transitionInType === "wipe") {
      addWipe(clip.transitionDirection, progress);
    } else {
      result.opacity *= progress;
    }
  }

  const transitionOutDuration = Math.max(
    0,
    Math.min(clip.duration, clip.transitionOutDuration ?? 0)
  );
  if (
    transitionOutDuration > 0 &&
    clip.transitionOutType === "fade-through-black"
  ) {
    result.opacity *= clamp01(
      2 * (clip.duration - localTime) / transitionOutDuration - 1
    );
  }

  for (const layer of clip.inheritedCrossDissolves ?? []) {
    if (layer.duration <= 0) continue;
    result.opacity *= clamp01(
      (localTime + layer.offset) / layer.duration
    );
  }

  for (const layer of clip.inheritedClipTransitions ?? []) {
    if (layer.duration <= 0) continue;
    const progress = clamp01(
      (localTime + layer.offset) / layer.duration
    );

    if (layer.type === "fade-through-black") {
      result.opacity *= layer.edge === "out"
        ? clamp01(1 - progress * 2)
        : clamp01(progress * 2 - 1);
    } else if (layer.type === "cross-dissolve" && layer.edge === "in") {
      result.opacity *= progress;
    } else if (layer.type === "wipe" && layer.edge === "in") {
      addWipe(layer.direction, progress);
    }
  }

  if (hasWipe) {
    result.clipPath =
      `inset(${wipeInsets.top}% ${wipeInsets.right}% ` +
      `${wipeInsets.bottom}% ${wipeInsets.left}%)`;
  }

  return result;
}

function MediaIcon({ kind }: { kind: MediaKind }) {
  if (kind === "video") return <Video size={16} />;
  if (kind === "audio") return <Music size={16} />;
  return <ImageIcon size={16} />;
}

function resolveTimelinePlaybackTime(
  videoTime: number | null,
  audioTime: number | null,
  elapsedTime: number,
  totalDuration: number
): number {
  const candidate = [
    videoTime,
    audioTime,
    elapsedTime
  ].find(
    (time): time is number =>
      typeof time === "number" && Number.isFinite(time)
  ) ?? 0;

  const safeDuration = Number.isFinite(totalDuration)
    ? Math.max(0, totalDuration)
    : 0;

  return Math.max(0, Math.min(safeDuration, candidate));
}

function findActivePreviewVisualClips(
  clips: Clip[],
  assetsById: Map<string, Asset>,
  playhead: number
): Clip[] {
  return clips
    .filter(clip =>
      playhead >= clip.start &&
      playhead < clip.start + clip.duration
    )
    .filter(clip => {
      if (clip.role === "audio") return false;
      if (clip.title) return true;
      const asset = assetsById.get(clip.assetId);
      return !!asset && (asset.kind === "video" || asset.kind === "image");
    })
    .sort((a, b) =>
      a.track - b.track ||
      a.start - b.start
    );
}

function findActivePreviewClips(
  clips: Clip[],
  assetsById: Map<string, Asset>,
  playhead: number
): { visual?: Clip; audio?: Clip } {
  let visual: Clip | undefined;
  let audio: Clip | undefined;

  for (const clip of clips) {
    if (!(playhead >= clip.start && playhead < clip.start + clip.duration)) {
      continue;
    }

    const asset = assetsById.get(clip.assetId);
    if (!asset) continue;

    if (clip.role === "audio" || asset.kind === "audio") {
      if (!audio || clip.start >= audio.start) {
        audio = clip;
      }
    } else if (!visual || clip.start >= visual.start) {
      visual = clip;
    }
  }

  return { visual, audio };
}

function allocateVideoAudioTrack(
  tracks: TimelineTrack[],
  clips: Clip[]
): { track: TimelineTrack; created: boolean } {
  const availableTrack = tracks.find(track =>
    track.kind === "audio" &&
    !track.locked &&
    !clips.some(clip => clip.track === track.id)
  );

  if (availableTrack) {
    return { track: availableTrack, created: false };
  }

  const id = Math.max(-1, ...tracks.map(track => track.id)) + 1;
  let nameNumber = 1;

  while (tracks.some(track =>
    track.kind === "audio" && track.name === `Audio ${nameNumber}`
  )) {
    nameNumber++;
  }

  const track: TimelineTrack = {
    id,
    name: `Audio ${nameNumber}`,
    kind: "audio",
    locked: false
  };

  return { track, created: true };
}

function calculateTimelineCanvasWidth(totalDuration: number): number {
  const safeDuration = Number.isFinite(totalDuration)
    ? Math.max(0, totalDuration)
    : 0;

  return Math.max(900, 112 + safeDuration * 48);
}

export default function VideoStudio() {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [libraryRefreshKey, setLibraryRefreshKey] = useState(0);
  const [mediaSearch, setMediaSearch] = useState("");
  const [mediaSort, setMediaSort] = useState<MediaSort>("name");
  const [selectedMediaIdsState, setSelectedMediaIds] = useState<string[]>([]);
  const existingAssetIds = useMemo(
    () => new Set(assets.map(asset => asset.id)),
    [assets]
  );
  const selectedMediaIds = useMemo(
    () => selectedMediaIdsState.filter(id => existingAssetIds.has(id)),
    [selectedMediaIdsState, existingAssetIds]
  );
  const [clips, setClips] = useState<Clip[]>([]);
  const [nestedSequences, setNestedSequences] = useState<NestedSequence[]>([]);
  const [editingNestedSequenceId, setEditingNestedSequenceId] = useState<string | null>(null);
  const [tracks, setTracks] = useState<TimelineTrack[]>([
    { id: 0, name: "Visual 1", kind: "visual" },
    { id: 1, name: "Audio 1", kind: "audio" }
  ]);
  const [activeTrackId, setActiveTrackId] = useState(0);
  const [selectedAssetId, setSelectedAssetId] = useState("");
  const [selectedClipId, setSelectedClipId] = useState("");
  const [selectedClipIds, setSelectedClipIds] = useState<string[]>([]);
  const [hasCopiedClip, setHasCopiedClip] = useState(false);
  const [playhead, setPlayhead] = useState(0);
  const [markers, setMarkers] = useState<TimelineMarker[]>([]);
  const [selectedMarkerId, setSelectedMarkerId] = useState("");
  const [playing, setPlaying] = useState(false);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [snapGuideTime, setSnapGuideTime] = useState<number | null>(null);
  const [timelineEditMode, setTimelineEditMode] =
    useState<"select" | "slip" | "slide">("select");
  const [rippleEnabled, setRippleEnabled] = useState(false);
  const [rippleScope, setRippleScope] = useState<RippleScope>("track");
  const [previewVolume, setPreviewVolume] = useState(1);
  const [workspacePreferences] = useState(readVideoWorkspacePreferences);
  const [previewZoom, setPreviewZoom] = useState(workspacePreferences.previewZoom);
  const [previewMaximized, setPreviewMaximized] = useState(false);
  const [scopeVisibility, setScopeVisibility] = useState<VideoScopeVisibility>(
    workspacePreferences.scopes
  );

  useEffect(() => {
    if (!previewMaximized) return;

    const handlePreviewEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreviewMaximized(false);
    };

    window.addEventListener("keydown", handlePreviewEscape);
    return () => window.removeEventListener("keydown", handlePreviewEscape);
  }, [previewMaximized]);

  const [timelineHeight, setTimelineHeight] = useState(workspacePreferences.timelineHeight);
  const editAreaRef = useRef<HTMLElement | null>(null);
  const timelineResizeRef = useRef<{
    pointerId: number;
    startY: number;
    startHeight: number;
  } | null>(null);

  useEffect(() => {
    const editArea = editAreaRef.current;
    if (!editArea) return;

    const clampTimelineHeight = () => {
      const availableHeight = editArea.clientHeight;
      if (availableHeight <= 0) return;

      setTimelineHeight(current =>
        clampVideoTimelineHeight(current, availableHeight)
      );
    };

    clampTimelineHeight();

    if (typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(clampTimelineHeight);
    observer.observe(editArea);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      saveVideoWorkspacePreferences({
        previewZoom,
        timelineHeight,
        scopes: scopeVisibility
      });
    }, 180);

    return () => window.clearTimeout(timeout);
  }, [previewZoom, timelineHeight, scopeVisibility]);

  const beginTimelineResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;

    event.preventDefault();
    event.stopPropagation();

    timelineResizeRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startHeight: timelineHeight,
    };

    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const updateTimelineResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = timelineResizeRef.current;
    if (!drag) return;

    // WSLg/Electron can report captured mouse movement as a pen pointer.
    const isPrimaryPenFallback =
      event.pointerType === "pen" && (event.buttons & 1) === 1;
    if (drag.pointerId !== event.pointerId && !isPrimaryPenFallback) return;

    event.preventDefault();

    const availableHeight =
      event.currentTarget.parentElement?.clientHeight ?? window.innerHeight;
    const maxHeight = Math.max(190, availableHeight - 188);
    const nextHeight = drag.startHeight - (event.clientY - drag.startY);

    setTimelineHeight(Math.min(maxHeight, Math.max(190, nextHeight)));
  };

  const endTimelineResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = timelineResizeRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    timelineResizeRef.current = null;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };
  const [health, setHealth] = useState<Health | null>(null);
  const [status, setStatus] = useState("Connecting to local video service…");
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportMessage, setExportMessage] = useState("");
  const [preset, setPreset] = useState<Preset>("youtube");
  const [settings, setSettings] = useState<ExportSettings>(PRESETS.youtube);
  const [savedExportPresets, setSavedExportPresets] = useState<CustomExportPreset[]>(() => {
    try {
      const stored = JSON.parse(
        window.localStorage.getItem(CUSTOM_EXPORT_PRESETS_KEY) || "[]"
      );
      return Array.isArray(stored) ? stored.filter(isCustomExportPreset) : [];
    } catch {
      return [];
    }
  });
  const [selectedSavedPresetId, setSelectedSavedPresetId] = useState("");
  const [renderQueue, setRenderQueue] = useState<RenderQueueItem[]>([]);
  const renderQueueRef = useRef<RenderQueueItem[]>([]);
  const renderQueueRunningRef = useRef(false);

  const [projectId, setProjectId] = useState<string>(() => crypto.randomUUID());
  const [projectName, setProjectName] = useState("Untitled project");
  const [projectCreatedAt, setProjectCreatedAt] = useState(() => new Date().toISOString());
  const [projectList, setProjectList] = useState<ProjectSummary[]>([]);
  const [projectVersions, setProjectVersions] = useState<ProjectVersion[]>([]);
  const [showProjectHistory, setShowProjectHistory] = useState(false);
  const [projectAssetRefs, setProjectAssetRefs] = useState<ProjectAssetReference[]>([]);
  const [relinkTargetId, setRelinkTargetId] = useState("");
  const [proxyGeneratingIds, setProxyGeneratingIds] = useState<string[]>([]);
  const [projectReady, setProjectReady] = useState(false);
  const [projectSaveState, setProjectSaveState] = useState("Loading local projects…");

  const fileInput = useRef<HTMLInputElement>(null);
  const relinkFileInput = useRef<HTMLInputElement>(null);
  const makeProjectDocumentRef = useRef(makeProjectDocument);
  const applyProjectDocumentRef = useRef(applyProjectDocument);

  useEffect(() => {
    makeProjectDocumentRef.current = makeProjectDocument;
    applyProjectDocumentRef.current = applyProjectDocument;
  });
  const playheadRef = useRef(0);
  const clipRenderFrameRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      const frame = clipRenderFrameRef.current;
      if (frame !== null) {
        window.cancelAnimationFrame(frame);
        clipRenderFrameRef.current = null;
      }
    };
  }, []);

  const clipsRef = useRef<Clip[]>([]);
  const clipHistoryRef = useRef<{ past: Clip[][]; future: Clip[][] }>({
    past: [],
    future: []
  });
  const nestedEditorSnapshotRef = useRef<{
    clips: Clip[];
    tracks: TimelineTrack[];
    activeTrackId: number;
    selectedClipId: string;
    selectedClipIds: string[];
    selectedAssetId: string;
    playhead: number;
    markers: TimelineMarker[];
    selectedMarkerId: string;
    history: { past: Clip[][]; future: Clip[][] };
  } | null>(null);
  const gestureRef = useRef<{
    pointerId: number;
    clipId: string;
    selectedClipIds?: string[];
    mode: "move" | "trim-start" | "trim-end" | "volume" | "roll" | "slip" | "slide" | "transition";
    rollRightClipId?: string;
    slideLeftClipId?: string;
    slideRightClipId?: string;
    startX: number;
    startY: number;
    original: Clip;
    before: Clip[];
    beforeById: Map<string, Clip>;
    didMove: boolean;
    volumeLineTop: number;
    volumeLineHeight: number;
  } | null>(null);
  const suppressClipClickRef = useRef(false);
  const playheadScrubRef = useRef(false);
  const videoPreviewElementsRef = useRef(
    new Map<string, HTMLVideoElement>()
  );
  const videoPreviewRefCallbacks = useRef(
    new Map<string, (element: HTMLVideoElement | null) => void>()
  );
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const previewStageRef = useRef<HTMLDivElement | null>(null);
  const audioPreviewRef = useRef<HTMLAudioElement | null>(null);

  function getVideoPreviewRef(clipId: string) {
    let callback = videoPreviewRefCallbacks.current.get(clipId);
    if (!callback) {
      callback = element => {
        if (element) {
          videoPreviewElementsRef.current.set(clipId, element);
        } else {
          videoPreviewElementsRef.current.delete(clipId);
        }
      };
      videoPreviewRefCallbacks.current.set(clipId, callback);
    }
    return callback;
  }
  const clipClipboardRef = useRef<Clip[] | null>(null);
  const clipClipboardPasteCursorRef = useRef<number | null>(null);
  const timelineKeyboardActionsRef = useRef<{
    undo: () => void;
    redo: () => void;
    split: () => void;
    group: () => boolean;
    ungroup: () => boolean;
    copy: () => boolean;
    cut: () => boolean;
    paste: () => boolean;
    delete: () => boolean;
    togglePlayback: () => void;
    toggleSnap: () => void;
    toggleRipple: () => void;
    rippleDelete: () => void;
    stepFrames: (direction: number, count: number) => void;
  }>({
    undo: () => {},
    redo: () => {},
    split: () => {},
    group: () => false,
    ungroup: () => false,
    copy: () => false,
    cut: () => false,
    paste: () => false,
    delete: () => false,
    togglePlayback: () => {},
    toggleSnap: () => {},
    toggleRipple: () => {},
    rippleDelete: () => {},
    stepFrames: () => {}
  });

  const selectedClip = clips.find(clip => clip.id === selectedClipId);
  const selectedClipLocked = selectedClip
    ? trackIsLocked(selectedClip.track, tracks)
    : false;
  const selectedTimelineClipIds = new Set(
    [...selectedClipIds, selectedClipId].filter(Boolean)
  );
  const selectedTimelineClips = clips.filter(clip =>
    selectedTimelineClipIds.has(clip.id)
  );
  const selectedTimelineClipsLocked = selectedTimelineClips.some(clip =>
    trackIsLocked(clip.track, tracks)
  );
  const selectedTimelineHasGroup = selectedTimelineClips.some(clip =>
    !!clip.groupId
  );
  const selectedAsset = assets.find(asset => asset.id === selectedAssetId);
  const selectedClipAsset = selectedClip
    ? assets.find(asset => asset.id === selectedClip.assetId) ??
      (selectedClip.title ? {
        id: selectedClip.id,
        name: selectedClip.title.text.trim().split("\n")[0] || "Title clip",
        mime: "text/plain",
        kind: "image" as const,
        size: 0,
        duration: selectedClip.duration,
        width: 0,
        height: 0,
        hasAudio: false,
        url: ""
      } : undefined)
    : undefined;

  const filteredAssets = useMemo(() => {
    const query = mediaSearch.trim().toLocaleLowerCase();

    return assets
      .filter(asset => {
        if (!query) return true;
        return (
          asset.name.toLocaleLowerCase().includes(query) ||
          asset.kind.toLocaleLowerCase().includes(query) ||
          asset.mime.toLocaleLowerCase().includes(query)
        );
      })
      .sort((a, b) => {
        switch (mediaSort) {
          case "size":
            return (b.size || 0) - (a.size || 0) ||
              a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
          case "duration":
            return (b.duration || 0) - (a.duration || 0) ||
              a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
          case "kind":
            return a.kind.localeCompare(b.kind) ||
              a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
          default:
            return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
        }
      });
  }, [assets, mediaSearch, mediaSort]);

  const totalStorageBytes = assets.reduce(
    (total, asset) => total +
      (asset.available === false ? 0 : Math.max(0, asset.size || 0)),
    0
  );

  const allVisibleMediaSelected =
    filteredAssets.length > 0 &&
    filteredAssets.every(asset => selectedMediaIds.includes(asset.id));

  const assetsById = useMemo(
    () => new Map(assets.map(asset => [asset.id, asset] as const)),
    [assets]
  );

  const tracksById = useMemo(
    () => new Map(tracks.map(track => [track.id, track] as const)),
    [tracks]
  );

  const clipsByTrack = useMemo(() => {
    const grouped = new Map<number, Clip[]>();

    for (const clip of clips) {
      const trackClips = grouped.get(clip.track);

      if (trackClips) {
        trackClips.push(clip);
      } else {
        grouped.set(clip.track, [clip]);
      }
    }

    return grouped;
  }, [clips]);


  const timelineActionRefs = useRef({
    beginClipGesture,
    beginRollGesture,
    toggleTrackLock,
    setClipCrossDissolve
  });

  timelineActionRefs.current = {
    beginClipGesture,
    beginRollGesture,
    toggleTrackLock,
    setClipCrossDissolve
  };

  const timelineRows = useMemo(
    () => tracks.map(track => (
                  <div className={`vs-track vs-track-${track.kind} ${track.locked ? "locked" : ""}`} key={track.id} data-track-id={track.id}>
                    <div className="vs-track-header">
                      <button
                        type="button"
                        className={`vs-track-label ${activeTrackId === track.id && !track.locked ? "active" : ""}`}
                        aria-pressed={activeTrackId === track.id && !track.locked}
                        title={track.locked ? `${track.name} is locked` : `Select ${track.name} as destination`}
                        onClick={() => {
                          if (track.locked) {
                            setStatus(`${track.name} is locked. Unlock it before using it as a destination.`);
                            return;
                          }
                          setActiveTrackId(track.id);
                          setStatus(`${track.name} selected for new media.`);
                        }}
                      >
                        {track.kind === "visual" ? <Video size={14}/> : <Volume2 size={14}/>}
                        <span>{track.name}</span>
                      </button>
                      <button
                        type="button"
                        className={`vs-track-lock ${track.locked ? "locked" : ""}`}
                        aria-label={track.locked ? `Unlock ${track.name}` : `Lock ${track.name}`}
                        aria-pressed={track.locked === true}
                        title={track.locked ? `Unlock ${track.name}` : `Lock ${track.name}`}
                        onClick={event => {
                          event.stopPropagation();
                          timelineActionRefs.current.toggleTrackLock(track.id);
                        }}
                      >
                        {track.locked ? <Lock size={13}/> : <Unlock size={13}/>}
                      </button>
                    </div>

                    <div className={`vs-track-lane ${track.locked ? "locked" : ""}`}>
                      {(clipsByTrack.get(track.id) ?? []).map(clip => {
                        const nestedSequence = clip.nestedSequenceId
                          ? nestedSequences.find(sequence => sequence.id === clip.nestedSequenceId)
                          : undefined;
                        const asset = clip.assetId
                          ? assetsById.get(clip.assetId)
                          : undefined;
                        if (!asset && !nestedSequence && !clip.title) return null;

                        const clipKind: MediaKind =
                          asset?.kind ?? (clip.title ? "image" : clip.role === "audio" ? "audio" : "video");
                        const isAudioClip = clipKind === "audio" || clip.role === "audio";
                        const clipName = nestedSequence
                          ? `Sequence: ${nestedSequence.name}`
                          : clip.title
                            ? clip.title.text.trim().replace(/\s+/g, " ").slice(0, 34) || "Title"
                            : asset!.name;

                        return (
                          <button
                            key={clip.id}
                            className={`vs-clip ${clipKind} ${clip.title ? "title" : ""} ${isAudioClip ? "audio" : ""} ${clip.nestedSequenceId ? "vs-nested-clip" : ""} ${selectedClipIds.includes(clip.id) ? "selected" : ""}`}
                            style={{
                              left: clip.start * 48,
                              width: Math.max(30, clip.duration * 48)
                            }}
                            onPointerDown={(event) => timelineActionRefs.current.beginClipGesture(event, clip)}
                            onClick={(event) => {
                              if (suppressClipClickRef.current) {
                                suppressClipClickRef.current = false;
                                return;
                              }
                              if (event.ctrlKey || event.metaKey) {
                                const selection = toggleTimelineClipSelection(
                                  selectedClipIds,
                                  clip.id,
                                  clipsRef.current
                                );
                                const primary = selection.primaryId;
                                const focused = clipsRef.current.find(item => item.id === primary);
                                setSelectedClipIds(selection.selectedClipIds);
                                setSelectedClipId(primary);
                                if (focused) {
                                  setSelectedAssetId(focused.assetId);
                                  setActiveTrackId(focused.track);
                                  setPlayhead(focused.start);
                                } else {
                                  setSelectedAssetId("");
                                }
                                return;
                              }
                              if (!selectedClipIds.includes(clip.id)) {
                                setSelectedClipIds(
                                  getClipGroupIds(clipsRef.current, clip.id)
                                );
                              }
                              setSelectedClipId(clip.id);
                              setSelectedAssetId(asset?.id ?? "");
                              setActiveTrackId(track.id);
                              setPlayhead(clip.start);
                            }}
                            title={nestedSequence ? `${clipName} · Open to edit its internal timeline` : isAudioClip ? `${clipName} · ${Math.round(clip.volume * 100)}% volume` : `${clipName} · ${timeLabel(clip.duration)}` }
                          >
                            <span className="vs-clip-trim-edge left" data-trim-edge="start" aria-hidden="true" />
                            {isAudioClip && !nestedSequence && (
                              <span
                                className="vs-audio-volume-line"
                                data-volume-line="true"
                                style={{
                                  top: `${7 + (1 - Math.max(0, Math.min(1, clip.volume))) * 32}px`
                                }}
                                title={`Volume ${Math.round(clip.volume * 100)}% · Drag this line up or down`}
                                aria-label={`Audio volume ${Math.round(clip.volume * 100)} percent. Drag vertically to change volume.`}
                              />
                            )}
                            {clip.crossDissolveIn && clip.crossDissolveIn > 0 && (
                              <>
                                <span
                                  className={`vs-clip-transition ${clip.transitionInType ?? "cross-dissolve"}`}
                                  style={{ width: clip.crossDissolveIn * 48 }}
                                  aria-hidden="true"
                                />
                                <span
                                  className="vs-clip-transition-handle"
                                  data-transition-handle="true"
                                  style={{ left: clip.crossDissolveIn * 48 }}
                                  role="slider"
                                  tabIndex={track.locked ? -1 : 0}
                                  aria-label={`Cross-dissolve duration for ${clipName}`}
                                  aria-valuemin={0}
                                  aria-valuemax={Math.max(
                                    clip.crossDissolveIn,
                                    getCrossDissolveInMaxDuration(
                                      clipsRef.current,
                                      clip.id,
                                      0.1,
                                      (!!clip.title || assetsById.get(clip.assetId)?.kind === "image")
                                    )
                                  )}
                                  aria-valuenow={clip.crossDissolveIn}
                                  aria-valuetext={`${clip.crossDissolveIn.toFixed(2)} seconds`}
                                  aria-disabled={track.locked}
                                  title={`Drag to resize ${clip.transitionInType ?? "cross-dissolve"} · ${clip.crossDissolveIn.toFixed(2)} seconds`}
                                  onKeyDown={event => {
                                    if (
                                      track.locked ||
                                      (event.key !== "ArrowLeft" &&
                                        event.key !== "ArrowRight")
                                    ) return;

                                    event.preventDefault();
                                    event.stopPropagation();

                                    const currentDuration = clip.crossDissolveIn ?? 0;
                                    const frameStep = event.shiftKey
                                      ? 0.1
                                      : 1 / Math.max(1, Number(settings.fps) || 30);
                                    const maximum = Math.max(
                                      currentDuration,
                                      getCrossDissolveInMaxDuration(
                                        clipsRef.current,
                                        clip.id,
                                        0.1,
                                        (!!clip.title || assetsById.get(clip.assetId)?.kind === "image")
                                      )
                                    );
                                    const nextDuration =
                                      event.key === "ArrowRight"
                                        ? Math.min(maximum, currentDuration + frameStep)
                                        : Math.max(0, currentDuration - frameStep);

                                    timelineActionRefs.current.setClipCrossDissolve(clip.id, nextDuration);
                                  }}
                                />
                              </>
                            )}
                            {clip.title ? <Type size={16}/> : <MediaIcon kind={clipKind}/>}
                            <span>{clipName}</span>
                            {(clip.keyframes || []).map(frame => (
                              <span
                                key={frame.id}
                                className="vs-keyframe-marker"
                                style={{ left: frame.time * 48 }}
                                title={`Keyframe at ${timeLabel(frame.time)}`}
                              />
                            ))}
                            <span className="vs-clip-trim-edge right" data-trim-edge="end" aria-hidden="true" />
                          </button>
                        );
                      })}
                      {!track.locked && findAdjacentClipPairs(
                        (clipsByTrack.get(track.id) ?? []).filter(clip =>
                          assetsById.has(clip.assetId)
                        )
                      ).map(({ left, right }) => (
                        <button
                          key={`roll-${left.id}-${right.id}`}
                          type="button"
                          className="vs-roll-handle"
                          data-roll-handle="true"
                          style={{ left: (left.start + left.duration) * 48 }}
                          onPointerDown={event => timelineActionRefs.current.beginRollGesture(event, left, right)}
                          aria-label={`Roll edit cut between ${assetsById.get(left.assetId)?.name ?? "clip"} and ${assetsById.get(right.assetId)?.name ?? "clip"}`}
                          title="Roll Edit · Drag to move the cut without changing the combined duration"
                        >
                          <span aria-hidden="true">↔</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )),
    [tracks, clipsByTrack, assetsById, nestedSequences, selectedClipIds, activeTrackId, settings.fps]
  );

  const missingProjectAssets = useMemo(() => [...new Set([
    ...clips,
    ...nestedSequences.flatMap(sequence => sequence.clips)
  ].map(clip => clip.assetId).filter(Boolean))]
    .map(id => {
      const asset = assetsById.get(id);
      const reference = projectAssetRefs.find(item => item.id === id);

      return {
        id,
        name: reference?.name || asset?.name || `Missing media ${id.slice(0, 8)}`,
        kind: reference?.kind || asset?.kind,
        available: Boolean(asset && asset.available !== false)
      };
    })
    .filter(item => !item.available), [clips, nestedSequences, assetsById, projectAssetRefs]);

  const sourceVideoForTemplate =
    selectedAsset?.kind === "video" ? selectedAsset :
    selectedClipAsset?.kind === "video" ? selectedClipAsset :
    assets.find(asset => asset.kind === "video");

  const totalDuration = useMemo(
    () => Math.max(
      15,
      ...clips.map(clip => clip.start + clip.duration),
      ...markers.map(marker => marker.time)
    ),
    [clips, markers]
  );
  const timelineWidth = calculateTimelineCanvasWidth(totalDuration);
  const selectedTimelineMarker =
    markers.find(marker => marker.id === selectedMarkerId) || null;
  const tickStep = totalDuration > 600 ? 60 : totalDuration > 180 ? 15 : 5;
  const ticks = useMemo(
    () => Array.from(
      { length: Math.floor(totalDuration / tickStep) + 1 },
      (_, index) => index * tickStep
    ),
    [totalDuration, tickStep]
  );

  const previewTimelineClips = useMemo(
    () => flattenNestedTimelineClips(clips, tracks, nestedSequences),
    [clips, tracks, nestedSequences]
  );

  const activeVisualClips = useMemo(
    () => findActivePreviewVisualClips(
      previewTimelineClips,
      assetsById,
      playhead
    ),
    [assetsById, previewTimelineClips, playhead]
  );

  // Higher track numbers render above lower track numbers.
  const activeVisual = activeVisualClips.at(-1);

  // Use the topmost active video as the master playback clock.
  const activeVideoForClock = useMemo(
    () => [...activeVisualClips].reverse().find(
      clip => assetsById.get(clip.assetId)?.kind === "video"
    ),
    [activeVisualClips, assetsById]
  );

  const activeAudio = useMemo(
    () => findActivePreviewClips(
      previewTimelineClips,
      assetsById,
      playhead
    ).audio,
    [assetsById, previewTimelineClips, playhead]
  );

  const activeAudioAsset = activeAudio
    ? assetsById.get(activeAudio.assetId)
    : undefined;

  const activeNestedPreviewClip = clips
    .filter(clip =>
      !!clip.nestedSequenceId &&
      playhead >= clip.start &&
      playhead < clip.start + clip.duration
    )
    .sort((a, b) => a.start - b.start)
    .at(-1);

  const activeNestedPreviewSequence = activeNestedPreviewClip
    ? nestedSequences.find(sequence =>
        sequence.id === activeNestedPreviewClip.nestedSequenceId
      )
    : undefined;

  const previewClip = activeVisual || (
    selectedClip &&
    !selectedClip.nestedSequenceId &&
    selectedClipAsset?.kind !== "audio"
      ? selectedClip
      : undefined
  );
  const previewAsset = previewClip
    ? assetsById.get(previewClip.assetId)
    : activeAudioAsset || selectedAsset || selectedClipAsset;

  const previewAnimation = previewClip
    ? evaluateClipAnimation(previewClip, playhead - previewClip.start)
    : DEFAULT_ANIMATION;
  const previewColorFilterClips = activeVisualClips.length > 0
    ? activeVisualClips
    : previewClip ? [previewClip] : [];

  const selectedClipLocalTime = selectedClip
    ? Math.max(0, Math.min(selectedClip.duration, playhead - selectedClip.start))
    : 0;

  const selectedAnimation = selectedClip
    ? evaluateClipAnimation(selectedClip, selectedClipLocalTime)
    : DEFAULT_ANIMATION;

  const selectedKeyframe = selectedClip?.keyframes?.find(
    frame => Math.abs(frame.time - selectedClipLocalTime) < 0.04
  );

  const selectedEffectValues = selectedClip
    ? evaluateEffectKeyframes(
        { ...DEFAULT_CLIP_EFFECTS, ...selectedClip.effects },
        selectedClip.effectKeyframes,
        selectedClipLocalTime
      )
    : DEFAULT_CLIP_EFFECTS;

  const selectedEffectKeyframe = selectedClip?.effectKeyframes?.find(
    frame => Math.abs(frame.time - selectedClipLocalTime) < 0.04
  );

  useEffect(() => {
    playheadRef.current = playhead;
  }, [playhead]);

  useEffect(() => {
    clipsRef.current = clips;
  }, [clips]);

  useEffect(() => {
    let alive = true;

    async function initializeProjects() {
      try {
        await refreshProjectList();

        const response = await fetch(
          `${API}/api/projects/autosave`,
          { cache: "no-store" }
        );

        if (response.ok) {
          const recovery = await response.json();

          if (recovery.schemaVersion === 1) {
            applyProjectDocumentRef.current(recovery as ProjectDocument);
            if (alive) {
              setProjectSaveState("Recovered last autosave");
              setStatus("Recovered your last locally autosaved project.");
            }
          }
        } else if (response.status !== 404) {
          throw new Error("Could not read local autosave.");
        }

        if (alive && response.status === 404) {
          setProjectSaveState("New local project");
        }
      } catch (error) {
        if (alive) {
          setProjectSaveState("Project storage unavailable");
          setStatus(
            error instanceof Error
              ? error.message
              : "Could not initialize local projects."
          );
        }
      } finally {
        if (alive) setProjectReady(true);
      }
    }

    void initializeProjects();
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!projectReady || playing) return;

    const document = makeProjectDocumentRef.current(projectId, projectName);

    const timer = window.setTimeout(async () => {
      try {
        setProjectSaveState("Autosaving…");
        const response = await fetch(`${API}/api/projects/autosave`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(document)
        });
        if (!response.ok) throw new Error("Local autosave failed.");
        setProjectSaveState("Autosaved locally");
      } catch {
        setProjectSaveState("Autosave failed");
      }
    }, 1100);

    return () => window.clearTimeout(timer);
  }, [
    projectReady,
    projectId,
    projectName,
    projectCreatedAt,
    projectAssetRefs,
    clips,
    nestedSequences,
    editingNestedSequenceId,
    tracks,
    markers,
    activeTrackId,
    selectedClipId,
    selectedAssetId,
    playhead,
    playing,
    preset,
    settings
  ]);

  timelineKeyboardActionsRef.current = {
    undo: undoClips,
    redo: redoClips,
    split: splitSelectedClip,
    group: groupSelectedClips,
    ungroup: ungroupSelectedClips,
    copy: copySelectedClip,
    cut: cutSelectedClip,
    paste: pasteCopiedClip,
    delete: deleteSelectedClip,
    togglePlayback: () => setPlaying(current => !current),
    toggleSnap: () => setSnapEnabled(current => !current),
    toggleRipple: () => setRippleEnabled(current => !current),
    rippleDelete: rippleDeleteSelectedClip,
    stepFrames: (direction, count) => {
      const step = count / Math.max(1, Number(settings.fps) || 30);
      setPlaying(false);
      setPlayhead(current =>
        Math.max(0, Math.min(totalDuration, current + direction * step))
      );
    }
  };

  useEffect(() => {
    function handleTimelineKeys(event: KeyboardEvent) {
      const target = event.target instanceof Element ? event.target : null;

      if (
        target?.closest("input, textarea, select, [contenteditable='true']") ||
        (target instanceof HTMLElement && target.isContentEditable)
      ) return;

      const actions = timelineKeyboardActionsRef.current;

      // Preserve standard undo/redo shortcuts.
      if ((event.ctrlKey || event.metaKey) && !event.altKey) {
        const key = event.key.toLowerCase();

        // Do not hijack copy when the user has selected ordinary page text.
        if (
          (key === "c" || key === "x" || key === "v") &&
          !event.shiftKey &&
          window.getSelection()?.toString()
        ) return;

        if (key === "z" && event.shiftKey) {
          event.preventDefault();
          actions.redo();
        } else if (key === "z") {
          event.preventDefault();
          actions.undo();
        } else if (key === "y") {
          event.preventDefault();
          actions.redo();
        } else if (key === "c" && !event.shiftKey) {
          if (actions.copy()) event.preventDefault();
        } else if (key === "x" && !event.shiftKey) {
          if (actions.cut()) event.preventDefault();
        } else if (key === "v" && !event.shiftKey) {
          if (actions.paste()) event.preventDefault();
        }
        return;
      }

      if (event.ctrlKey || event.metaKey || event.altKey) return;

      // Let ordinary toolbar and media-library buttons keep their native keys.
      const button = target?.closest("button");
      if (button && !button.classList.contains("vs-clip")) return;

      if (
        event.repeat &&
        !["ArrowLeft", "ArrowRight"].includes(event.code)
      ) return;

      switch (event.code) {
        case "Space":
          event.preventDefault();
          actions.togglePlayback();
          break;
        case "KeyS":
          event.preventDefault();
          actions.split();
          break;
        case "KeyN":
          event.preventDefault();
          actions.toggleSnap();
          break;
        case "KeyR":
          event.preventDefault();
          actions.toggleRipple();
          break;
        case "Delete":
        case "Backspace":
          event.preventDefault();
          if (event.shiftKey) {
            actions.rippleDelete();
          } else {
            actions.delete();
          }
          break;
        case "ArrowLeft":
        case "ArrowRight":
          event.preventDefault();
          actions.stepFrames(
            event.code === "ArrowLeft" ? -1 : 1,
            event.shiftKey ? 10 : 1
          );
          break;
      }
    }

    window.addEventListener("keydown", handleTimelineKeys);
    return () => window.removeEventListener("keydown", handleTimelineKeys);
  }, []);

  useEffect(() => {
    const handleStudioCommand = (event: Event) => {
      const request = (event as CustomEvent<StudioCommandRequest>).detail;
      if (!request) return;

      const actions = timelineKeyboardActionsRef.current;
      switch (request.id) {
        case "video.undo": actions.undo(); break;
        case "video.redo":
        case "video.redo-y": actions.redo(); break;
        case "video.copy": actions.copy(); break;
        case "video.cut": actions.cut(); break;
        case "video.paste": actions.paste(); break;
        case "video.playback": actions.togglePlayback(); break;
        case "video.split": actions.split(); break;
        case "video.group": actions.group(); break;
        case "video.ungroup": actions.ungroup(); break;
        case "video.snap": actions.toggleSnap(); break;
        case "video.ripple": actions.toggleRipple(); break;
        case "video.delete": actions.delete(); break;
        case "video.ripple-delete": actions.rippleDelete(); break;
        case "video.previous-frame": actions.stepFrames(-1, 1); break;
        case "video.next-frame": actions.stepFrames(1, 1); break;
      }
    };

    window.addEventListener(STUDIO_COMMAND_EVENT, handleStudioCommand);
    return () => window.removeEventListener(STUDIO_COMMAND_EVENT, handleStudioCommand);
  }, []);

  useEffect(() => {
    let alive = true;

    async function connect() {
      try {
        const [healthResponse, mediaResponse] = await Promise.all([
          fetch(`${API}/api/health`, { cache: "no-store" }),
          fetch(`${API}/api/media`, { cache: "no-store" })
        ]);

        if (!healthResponse.ok || !mediaResponse.ok) {
          throw new Error("Video service returned an error.");
        }

        const healthData = await healthResponse.json() as Health;
        const mediaData = await mediaResponse.json() as Asset[];

        if (!alive) return;

        if (!Array.isArray(mediaData)) {
          throw new Error("Invalid media library response.");
        }

        setHealth(healthData);
        setAssets(mediaData);

        setStatus(previous =>
          previous.startsWith("Connecting") ||
          previous.startsWith("Cannot reach")
            ? `Connected · ${mediaData.length} media item(s) loaded.`
            : previous
        );
      } catch (error) {
        if (!alive) return;
        setHealth(null);
        setStatus(
          error instanceof Error
            ? `Video service unavailable: ${error.message}`
            : "Cannot reach video service."
        );
      }
    }

    void connect();

    const timer = window.setInterval(() => {
      void connect();
    }, 3000);

    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [libraryRefreshKey]);

  useEffect(() => {
    if (!playing) return;

    let frameId = 0;
    let lastPublishAt = 0;

    const fallbackStart = playheadRef.current;
    const fallbackStartedAt = performance.now();

    const tick = (now: number) => {
      const clockVideo = activeVideoForClock
        ? videoPreviewElementsRef.current.get(activeVideoForClock.id)
        : undefined;

      const videoTime =
        activeVideoForClock &&
        clockVideo &&
        !clockVideo.paused &&
        !clockVideo.ended &&
        clockVideo.readyState >= 2
          ? activeVideoForClock.start +
            Math.max(
              0,
              clockVideo.currentTime - activeVideoForClock.sourceStart
            )
          : null;

      const audio = audioPreviewRef.current;

      const audioTime =
        videoTime === null &&
        activeAudio &&
        audio &&
        !audio.paused &&
        !audio.ended &&
        audio.readyState >= 2
          ? activeAudio.start +
            Math.max(0, audio.currentTime - activeAudio.sourceStart)
          : null;

      const elapsedTime =
        fallbackStart + (now - fallbackStartedAt) / 1000;

      const clamped = resolveTimelinePlaybackTime(
        videoTime,
        audioTime,
        elapsedTime,
        totalDuration
      );

      // Publish at a controlled rate to avoid unnecessary React rendering.
      if (
        now - lastPublishAt >= 1000 / 30 ||
        clamped >= totalDuration
      ) {
        lastPublishAt = now;

        if (Math.abs(playheadRef.current - clamped) >= 0.001) {
          playheadRef.current = clamped;
          setPlayhead(clamped);
        }

        if (clamped >= totalDuration) {
          setPlaying(false);
          return;
        }
      }

      frameId = window.requestAnimationFrame(tick);
    };

    frameId = window.requestAnimationFrame(tick);

    return () => window.cancelAnimationFrame(frameId);
  }, [
    playing,
    totalDuration,
    activeVideoForClock?.id,
    activeVideoForClock?.start,
    activeVideoForClock?.sourceStart,
    activeAudio?.id,
    activeAudio?.start,
    activeAudio?.sourceStart,
    activeVideoForClock,
    activeAudio
  ]);

  useEffect(() => {
    const activeVideos = activeVisualClips.filter(
      clip => assetsById.get(clip.assetId)?.kind === "video"
    );
    const activeIds = new Set(activeVideos.map(clip => clip.id));

    for (const [id, video] of videoPreviewElementsRef.current) {
      if (!activeIds.has(id)) video.pause();
    }

    for (const clip of activeVideos) {
      const video = videoPreviewElementsRef.current.get(clip.id);
      if (!video) continue;

      const target = clip.sourceStart +
        Math.max(0, playhead - clip.start);

      const seekTolerance = playing ? 0.12 : 0.001;
      if (Math.abs(video.currentTime - target) > seekTolerance) {
        video.currentTime = target;
      }

      if (playing && video.paused) {
        void video.play().catch(() => {
          setPlaying(false);
          setStatus("Video playback failed. Check the media codec.");
        });
      } else if (!playing && !video.paused) {
        video.pause();
      }
    }
  }, [activeVisualClips, assetsById, playhead, playing]);
  useEffect(() => {
    const audio = audioPreviewRef.current;
    if (!audio) return;

    const animation = activeAudio
      ? evaluateClipAnimation(activeAudio, playhead - activeAudio.start)
      : DEFAULT_ANIMATION;

    audio.volume = Math.max(
      0,
      Math.min(1, previewVolume * animation.volume)
    );
  }, [
    activeAudio?.id,
    activeAudio?.start,
    activeAudio?.keyframes,
    activeAudio?.volume,
    playhead,
    previewVolume,
    previewAsset?.id,
    activeAudio
  ]);

  useEffect(() => {
    const audio = audioPreviewRef.current;
    if (!audio) return;

    if (!activeAudio || !playing) {
      audio.pause();
      return;
    }

    const target = activeAudio.sourceStart +
      Math.max(0, playhead - activeAudio.start);

    // Avoid frequent hard seeks during audio playback.
    // Keep precise synchronization when paused or manually seeking.
    const seekTolerance = playing ? 0.4 : 0.001;
    if (Math.abs(audio.currentTime - target) > seekTolerance) {
      audio.currentTime = target;
    }

    if (audio.paused) {
      void audio.play().catch(() => {
        setPlaying(false);
        setStatus("Audio playback failed. Check the audio format.");
      });
    }
  }, [
    activeAudio?.id,
    activeAudio?.start,
    activeAudio?.sourceStart,
    activeAudioAsset?.id,
    playhead,
    playing,
    activeAudio
  ]);

  async function importFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList);
    if (!files.length) return;

    setBusy(true);
    setStatus(`Importing ${files.length} file(s)…`);

    for (const file of files) {
      try {
        const response = await fetch(
          `${API}/api/media?name=${encodeURIComponent(file.name)}`,
          {
            method: "POST",
            headers: { "X-File-Type": file.type },
            body: file
          }
        );

        const data = await response.json();
        if (!response.ok) throw new Error(data.error || `Could not import ${file.name}`);

        setAssets(previous =>
          previous.some(item => item.id === data.id)
            ? previous
            : [...previous, data as Asset]
        );

        setProjectAssetRefs(previous => [
          ...previous.filter(item => item.id !== data.id),
          {
            id: data.id,
            name: data.name,
            mime: data.mime,
            kind: data.kind,
            size: data.size,
            duration: data.duration,
            width: data.width,
            height: data.height,
            hasAudio: data.hasAudio,
            ...(data.sha256 ? { sha256: data.sha256 } : {})
          }
        ]);

        setSelectedAssetId(data.id);
        addToTimeline(data as Asset);
        setStatus(`Imported ${file.name} and added it to the timeline.`);
      } catch (error) {
        setStatus(error instanceof Error ? error.message : "Import failed.");
      }
    }

    setBusy(false);
  }

  function toggleMediaSelection(id: string) {
    setSelectedMediaIds(current =>
      toggleSelection(current, id, existingAssetIds)
    );
  }

  function toggleVisibleMediaSelection() {
    const visibleIds = filteredAssets.map(asset => asset.id);
    if (!visibleIds.length) return;

    setSelectedMediaIds(current =>
      toggleSelectionGroup(current, visibleIds, existingAssetIds)
    );
  }
  async function removeSelectedMedia() {
    const targets = assets.filter(asset => selectedMediaIds.includes(asset.id));
    if (!targets.length || busy) return;

    const preview = targets.slice(0, 5).map(asset => `• ${asset.name}`).join("\n");
    const extra = targets.length > 5
      ? `\n… and ${targets.length - 5} more`
      : "";

    const confirmed = window.confirm(
      `Remove ${targets.length} selected media item(s) and delete their stored files?\n\n` +
      `${preview}${extra}\n\n` +
      "Timeline clips and project references will be preserved. " +
      "Removed media can be reconnected later using Relink."
    );
    if (!confirmed) return;

    setBusy(true);
    setStatus(`Removing ${targets.length} selected item(s) from local storage…`);

    const removedIds: string[] = [];
    const failedNames: string[] = [];

    try {
      for (const asset of targets) {
        try {
          const response = await fetch(
            `${API}/api/media/${encodeURIComponent(asset.id)}`,
            { method: "DELETE" }
          );

          const result = await response.json().catch(() => null) as
            { error?: string } | null;

          if (!response.ok) {
            throw new Error(result?.error || `HTTP ${response.status}`);
          }

          removedIds.push(asset.id);
        } catch {
          failedNames.push(asset.name);
        }
      }

      if (removedIds.length) {
        const removedSet = new Set(removedIds);

        setAssets(current => current.filter(asset => !removedSet.has(asset.id)));
        setSelectedMediaIds(current =>
          current.filter(id => !removedSet.has(id))
        );
        setSelectedAssetId(current =>
          removedSet.has(current) ? "" : current
        );
      }

      if (failedNames.length) {
        const examples = failedNames.slice(0, 3).join(", ");
        setStatus(
          `Removed ${removedIds.length} item(s). ` +
          `Could not remove ${failedNames.length}: ${examples}` +
          (failedNames.length > 3 ? ", and others." : ".")
        );
      } else {
        setStatus(
          `Removed ${removedIds.length} media item(s). ` +
          "Project timeline references were preserved for relinking."
        );
      }
    } finally {
      setBusy(false);
    }
  }

  async function removeMedia(id: string) {
    const asset = assets.find(item => item.id === id);
    if (!asset) return;

    const confirmed = window.confirm(
      `Remove "${asset.name}" from the local media library and delete its stored file?\n\n` +
      "Any timeline clips using it will remain in your project and be marked as missing. " +
      "You can reconnect the media later using Relink."
    );
    if (!confirmed) return;

    setBusy(true);
    setStatus(`Removing ${asset.name} from local storage…`);

    try {
      const response = await fetch(
        `${API}/api/media/${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Could not remove media.");
      }

      setAssets(previous => previous.filter(item => item.id !== id));
      setSelectedAssetId(current => current === id ? "" : current);

      // Keep projectAssetRefs and timeline clips so the item can be relinked.
      setStatus(
        `Removed ${asset.name}. Project timeline references were preserved for relinking.`
      );
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Media removal failed.");
    } finally {
      setBusy(false);
    }
  }

  async function relinkMedia(id: string, file: File) {
    const reference = projectAssetRefs.find(item => item.id === id);
    const currentAsset = assets.find(item => item.id === id);
    const expectedKind = reference?.kind || currentAsset?.kind;

    setBusy(true);
    setStatus(`Relinking ${file.name} locally…`);

    try {
      const response = await fetch(
        `${API}/api/media/${encodeURIComponent(id)}?name=${encodeURIComponent(file.name)}`,
        {
          method: "PUT",
          headers: {
            "X-File-Type": file.type,
            "X-Asset-Kind": expectedKind || "",
            "X-Asset-Name": reference?.name || currentAsset?.name || file.name,
            "X-Asset-Size": String(reference?.size ?? currentAsset?.size ?? ""),
            "X-Asset-Duration": String(reference?.duration ?? currentAsset?.duration ?? ""),
            "X-Asset-Width": String(reference?.width ?? currentAsset?.width ?? ""),
            "X-Asset-Height": String(reference?.height ?? currentAsset?.height ?? ""),
            "X-Asset-Sha256": reference?.sha256 || currentAsset?.sha256 || ""
          },
          body: file
        }
      );

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Could not relink media.");
      }

      setAssets(previous =>
        previous.some(item => item.id === id)
          ? previous.map(item => item.id === id ? data as Asset : item)
          : [...previous, data as Asset]
      );

      setProjectAssetRefs(previous => [
        ...previous.filter(item => item.id !== id),
        {
          id: data.id,
          name: data.name,
          mime: data.mime,
          kind: data.kind,
          size: data.size,
          duration: data.duration,
          width: data.width,
          height: data.height,
          hasAudio: data.hasAudio,
          ...(data.sha256 ? { sha256: data.sha256 } : {})
        }
      ]);

      setSelectedAssetId(id);
      setStatus(`Relinked ${file.name}. Existing timeline clips and keyframes were preserved.`);
      setLibraryRefreshKey(value => value + 1);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Media relinking failed.");
    } finally {
      setBusy(false);
      setRelinkTargetId("");
    }
  }

  async function generateProxy(asset: Asset) {
    if (
      asset.kind !== "video" ||
      proxyGeneratingIds.includes(asset.id)
    ) return;

    setProxyGeneratingIds(current => [...current, asset.id]);
    setAssets(current => current.map(item =>
      item.id === asset.id
        ? { ...item, proxyStatus: "generating", proxyProgress: 0 }
        : item
    ));
    setStatus(`Generating a preview proxy for ${asset.name}…`);

    try {
      const startResponse = await fetch(
        `${API}/api/media/${encodeURIComponent(asset.id)}/proxy`,
        { method: "POST" }
      );
      const startData = await startResponse.json();

      if (!startResponse.ok) {
        throw new Error(startData.error || "Could not start proxy generation.");
      }

      let completedData = startData;

      if (startData.status !== "completed") {
        if (!startData.id) {
          throw new Error("The proxy job did not return an ID.");
        }

        const deadline = Date.now() + 10 * 60 * 1000;
        let completed = false;

        while (Date.now() < deadline) {
          await new Promise(resolve => setTimeout(resolve, 500));

          const response = await fetch(
            `${API}/api/proxy-jobs/${encodeURIComponent(startData.id)}`,
            { cache: "no-store" }
          );
          const job = await response.json();

          if (!response.ok) {
            throw new Error(job.error || "Could not read proxy job status.");
          }

          setAssets(current => current.map(item =>
            item.id === asset.id
              ? {
                  ...item,
                  proxyStatus: job.status === "running"
                    ? "generating"
                    : item.proxyStatus,
                  proxyProgress: Number(job.progress) || 0
                }
              : item
          ));

          if (job.status === "failed") {
            throw new Error(job.error || "FFmpeg proxy generation failed.");
          }

          if (job.status === "completed") {
            completedData = job;
            completed = true;
            break;
          }
        }

        if (!completed) throw new Error("Proxy generation timed out.");
      }

      setAssets(current => current.map(item =>
        item.id === asset.id
          ? {
              ...item,
              proxyStatus: "ready",
              proxyProgress: 100,
              proxyUrl: completedData.proxyUrl || `/api/proxies/${asset.id}`
            }
          : item
      ));
      setStatus(
        `Proxy ready for ${asset.name}. Preview uses the proxy; exports use the original.`
      );
    } catch (error) {
      setAssets(current => current.map(item =>
        item.id === asset.id
          ? {
              ...item,
              proxyStatus: "none",
              proxyProgress: undefined,
              proxyUrl: null
            }
          : item
      ));
      setStatus(
        `Proxy generation failed for ${asset.name}: ${
          error instanceof Error ? error.message : "Unknown error"
        }. Original media remains available.`
      );
    } finally {
      setProxyGeneratingIds(current =>
        current.filter(id => id !== asset.id)
      );
    }
  }

  function addToTimeline(asset: Asset) {
    const kind: TrackKind = asset.kind === "audio" ? "audio" : "visual";

    const destination =
      tracks.find(track => track.id === activeTrackId && track.kind === kind && !track.locked) ||
      tracks.find(track => track.kind === kind && !track.locked);

    if (!destination) {
      setStatus(`Create or unlock a ${kind} track before adding this media.`);
      return;
    }

    const start = Math.max(
      0,
      ...clipsRef.current
        .filter(clip => clip.track === destination.id)
        .map(clip => clip.start + clip.duration)
    );

    const clip: Clip = {
      id: uid(),
      assetId: asset.id,
      start,
      duration: Math.max(0.1, asset.duration || 5),
      sourceStart: 0,
      track: destination.id,
      role: kind,
      volume: 1,
      includeAudio: asset.kind === "audio"
    };

    const clipsToAdd: Clip[] = [clip];
    let separatedAudioName = "";

    // Give each video with embedded audio its own audio lane.
    // Reuse an empty unlocked lane, but never stack another clip on an
    // audio lane that is already in use.
    if (asset.kind === "video" && asset.hasAudio) {
      const audioAllocation = allocateVideoAudioTrack(tracks, clipsRef.current);
      const audioTrack = audioAllocation.track;

      if (audioAllocation.created) {
        setTracks(previous => [...previous, audioTrack]);
      }

      clipsToAdd.push({
        ...clip,
        id: uid(),
        track: audioTrack.id,
        role: "audio",
        includeAudio: true
      });

      separatedAudioName = audioTrack.name;
    }

    commitClips([...clipsRef.current, ...clipsToAdd]);
    setActiveTrackId(destination.id);
    setSelectedClipId(clip.id);
    setSelectedClipIds([clip.id]);
    setSelectedAssetId(asset.id);
    setPlayhead(start);

    setStatus(
      separatedAudioName
        ? `Added ${asset.name} to ${destination.name}; audio separated to ${separatedAudioName}.`
        : `Added ${asset.name} to ${destination.name}.`
    );
  }

  function addTitleClip() {
    const destination =
      tracks.find(track =>
        track.id === activeTrackId &&
        track.kind === "visual" &&
        !track.locked
      ) ||
      tracks.find(track => track.kind === "visual" && !track.locked);

    if (!destination) {
      setStatus("Create or unlock a visual track before adding a title.");
      return;
    }

    const start = Math.max(0, playhead);
    const title: TitleClipSettings = {
      text: "Your title",
      fontFamily: "DejaVu Sans",
      fontSize: 8,
      color: "#ffffff",
      align: "center",
      verticalAlign: "center",
      backgroundEnabled: false,
      backgroundColor: "#000000"
    };

    const clip: Clip = {
      id: uid(),
      assetId: "",
      title,
      start,
      duration: 5,
      sourceStart: 0,
      track: destination.id,
      role: "visual",
      volume: 1,
      includeAudio: false
    };

    commitClips([...clipsRef.current, clip]);
    setActiveTrackId(destination.id);
    setSelectedClipId(clip.id);
    setSelectedClipIds([clip.id]);
    setSelectedAssetId("");
    setPlayhead(start);
    setStatus("Title clip added. Edit its text and appearance in the Clip Inspector.");
  }

  const addToTimelineRef = useRef(addToTimeline);
  const sharedAssetsRef = useRef(assets);
  useEffect(() => {
    addToTimelineRef.current = addToTimeline;
    sharedAssetsRef.current = assets;
  });
  useEffect(() => {
    const handleSharedAsset = (event: Event) => {
      const request = (event as CustomEvent<StudioAssetUseRequest>).detail;
      if (!request || request.workspace !== "video") return;

      const asset = sharedAssetsRef.current.find((item) => item.id === request.asset.id);
      if (!asset) {
        setStatus("The shared asset is not loaded in Video Studio yet. Refresh the media library and try again.");
        return;
      }

      addToTimelineRef.current(asset);
    };

    window.addEventListener(STUDIO_ASSET_USE_EVENT, handleSharedAsset);
    return () => window.removeEventListener(STUDIO_ASSET_USE_EVENT, handleSharedAsset);
  }, []);

  function createTrack(kind: TrackKind) {
    const id = Math.max(-1, ...tracks.map(track => track.id)) + 1;
    const count = tracks.filter(track => track.kind === kind).length + 1;
    const name = `${kind === "visual" ? "Visual" : "Audio"} ${count}`;
    const track: TimelineTrack = { id, name, kind, locked: false };

    setTracks(previous => [...previous, track]);
    setActiveTrackId(id);
    setStatus(`${name} created. New ${kind} media will be added here.`);
  }

  function toggleTrackLock(trackId: number) {
    const track = tracks.find(item => item.id === trackId);
    if (!track) return;

    const nextLocked = track.locked !== true;
    setTracks(previous => previous.map(item =>
      item.id === trackId ? { ...item, locked: nextLocked } : item
    ));

    if (nextLocked && activeTrackId === trackId) {
      const fallback =
        tracks.find(item => item.id !== trackId && item.kind === track.kind && !item.locked) ||
        tracks.find(item => item.id !== trackId && !item.locked);
      if (fallback) setActiveTrackId(fallback.id);
    }

    setStatus(
      `${track.name} ${nextLocked ? "locked" : "unlocked"}. ` +
      (nextLocked ? "Playback and selection remain available." : "Track editing is available again.")
    );
  }

  function recordClipHistory(snapshot: Clip[]) {
    clipHistoryRef.current = recordHistorySnapshot(
      clipHistoryRef.current,
      cloneClipboardData(snapshot),
    );
  }

  function commitClips(next: Clip[]) {
    recordClipHistory(clipsRef.current);
    clipsRef.current = next;
    setClips(next);
  }

  function undoClips() {
    const result = undoHistorySnapshot(
      clipHistoryRef.current,
      cloneClipboardData(clipsRef.current),
    );
    if (result.snapshot === null) {
      setStatus("Nothing to undo.");
      return;
    }

    clipHistoryRef.current = result.history;
    const restored = preserveLockedTrackClips(
      result.snapshot,
      clipsRef.current,
      tracks,
    );
    clipsRef.current = restored;
    setClips(restored);
    setStatus("Timeline edit undone.");
  }

  function redoClips() {
    const result = redoHistorySnapshot(
      clipHistoryRef.current,
      cloneClipboardData(clipsRef.current),
    );
    if (result.snapshot === null) {
      setStatus("Nothing to redo.");
      return;
    }

    clipHistoryRef.current = result.history;
    const restored = preserveLockedTrackClips(
      result.snapshot,
      clipsRef.current,
      tracks,
    );
    clipsRef.current = restored;
    setClips(restored);
    setStatus("Timeline edit restored.");
  }

  function updateClip(id: string, changes: Partial<Clip>) {
    const current = clipsRef.current.find(clip => clip.id === id);
    if (!current) return;

    const destinationTrackId = changes.track ?? current.track;
    if (
      trackIsLocked(current.track, tracks) ||
      trackIsLocked(destinationTrackId, tracks)
    ) {
      setStatus("Unlock the source and destination tracks before editing this clip.");
      return;
    }

    commitClips(clipsRef.current.map(clip =>
      clip.id === id ? { ...clip, ...changes } : clip
    ));
  }

  function updateClipEffect(
    id: string,
    property: keyof ClipEffectSettings,
    value: number
  ) {
    const current = clipsRef.current.find(clip => clip.id === id);
    if (!current || !Number.isFinite(value)) return;

    const limits: Record<keyof ClipEffectSettings, [number, number]> = {
      brightness: [-100, 100],
      contrast: [0, 200],
      saturation: [0, 200],
      blur: [0, 20],
      exposure: [-5, 5],
      temperature: [-100, 100],
      tint: [-100, 100]
    };
    const [minimum, maximum] = limits[property];
    const boundedValue = Math.max(minimum, Math.min(maximum, value));

    if (current.effectKeyframes?.length && selectedClip?.id === id) {
      upsertSelectedEffectKeyframe({ [property]: boundedValue });
      return;
    }

    updateClip(id, {
      effects: {
        ...DEFAULT_CLIP_EFFECTS,
        ...current.effects,
        [property]: boundedValue
      }
    });
  }

  function resetClipEffects(id: string) {
    updateClip(id, { effects: undefined, effectKeyframes: undefined });
  }

  function upsertSelectedEffectKeyframe(
    changes: Partial<ClipEffectSettings> = {}
  ) {
    if (!selectedClip) return;
    if (trackIsLocked(selectedClip.track, tracks)) {
      setStatus("This track is locked. Unlock it before editing effect keyframes.");
      return;
    }

    const time = selectedClipLocalTime;
    const current = evaluateEffectKeyframes(
      { ...DEFAULT_CLIP_EFFECTS, ...selectedClip.effects },
      selectedClip.effectKeyframes,
      time
    );
    const frames = [...(selectedClip.effectKeyframes ?? [])];
    const existing = frames.findIndex(frame => Math.abs(frame.time - time) < 0.04);
    const values = { ...current, ...changes };

    if (existing >= 0) {
      frames[existing] = { ...frames[existing], ...values, time };
    } else {
      frames.push({ id: uid(), time, ...values });
    }

    frames.sort((a, b) => a.time - b.time);
    commitClips(clipsRef.current.map(clip =>
      clip.id === selectedClip.id ? { ...clip, effectKeyframes: frames } : clip
    ));
    setStatus("Effect keyframe set at " + time.toFixed(2) + " seconds.");
  }

  function updateSelectedEffectKeyframeEasing(easing: KeyframeEasing) {
    if (!selectedClip || !selectedEffectKeyframe) return;
    if (trackIsLocked(selectedClip.track, tracks)) return;
    if (!KEYFRAME_EASINGS.some(option => option.value === easing)) return;

    const frames = (selectedClip.effectKeyframes ?? []).map(frame =>
      frame.id === selectedEffectKeyframe.id ? { ...frame, easing } : frame
    );
    commitClips(clipsRef.current.map(clip =>
      clip.id === selectedClip.id ? { ...clip, effectKeyframes: frames } : clip
    ));
    setStatus("Effect keyframe easing updated.");
  }

  function removeSelectedEffectKeyframe(keyframeId?: string) {
    if (!selectedClip) return;
    const targetId = keyframeId ?? selectedEffectKeyframe?.id;
    if (!targetId || trackIsLocked(selectedClip.track, tracks)) return;

    const frames = (selectedClip.effectKeyframes ?? []).filter(
      frame => frame.id !== targetId
    );
    commitClips(clipsRef.current.map(clip =>
      clip.id === selectedClip.id ? { ...clip, effectKeyframes: frames } : clip
    ));
    setStatus("Effect keyframe removed.");
  }

  function setClipCrossDissolve(
    id: string,
    duration: number,
    requestedType?: ClipTransitionType,
    requestedDirection?: WipeDirection
  ) {
    const current = clipsRef.current.find(clip => clip.id === id);
    if (!current) return;
    if (trackIsLocked(current.track, tracks)) {
      setStatus("Unlock this track before editing its transition.");
      return;
    }

    const transitionType =
      requestedType ?? current.transitionInType ?? "cross-dissolve";
    const direction =
      requestedDirection ?? current.transitionDirection ?? "left";

    if (duration <= 0 && !(current.crossDissolveIn && current.crossDissolveIn > 0)) {
      commitClips(clipsRef.current.map(clip =>
        clip.id === id
          ? {
              ...clip,
              transitionInType: transitionType,
              transitionDirection: transitionType === "wipe" ? direction : undefined
            }
          : clip
      ));
      setStatus("Transition style selected. Set a duration to apply it.");
      return;
    }

    const sourceIsStill = !!current.title || assetsById.get(current.assetId)?.kind === "image";
    const next = applyClipTransitionIn(
      clipsRef.current,
      id,
      duration,
      transitionType,
      direction,
      0.1,
      sourceIsStill
    );
    if (!next) {
      setStatus("A transition needs an adjacent visual clip and enough unused source at the incoming clip head.");
      return;
    }

    commitClips(next);
    if (duration <= 0) {
      setStatus("Transition removed.");
    } else {
      const label = transitionType === "fade-through-black"
        ? "Fade through black"
        : transitionType === "wipe"
          ? `Wipe from ${direction}`
          : "Cross-dissolve";
      setStatus(`${label} set to ${duration.toFixed(2)} seconds.`);
    }
  }

  function groupSelectedClips(): boolean {
    const ids = expandClipGroupSelection(
      clipsRef.current,
      [...selectedClipIds, selectedClipId].filter(Boolean)
    );
    const selected = clipsRef.current.filter(clip => ids.includes(clip.id));
    if (selected.length < 2) {
      setStatus("Select at least two clips to create a group.");
      return false;
    }
    if (selected.some(clip => trackIsLocked(clip.track, tracks))) {
      setStatus("The selection includes a locked track. Unlock it before grouping clips.");
      return false;
    }

    commitClips(groupTimelineClips(clipsRef.current, ids, uid()));
    setSelectedClipIds(ids);
    setStatus(`Grouped ${selected.length} clips.`);
    return true;
  }

  function ungroupSelectedClips(): boolean {
    const ids = expandClipGroupSelection(
      clipsRef.current,
      [...selectedClipIds, selectedClipId].filter(Boolean)
    );
    const selected = clipsRef.current.filter(clip => ids.includes(clip.id));
    const grouped = selected.filter(clip => !!clip.groupId);
    if (grouped.length === 0) {
      setStatus("The selection does not contain a clip group.");
      return false;
    }
    if (selected.some(clip => trackIsLocked(clip.track, tracks))) {
      setStatus("The selection includes a locked track. Unlock it before ungrouping clips.");
      return false;
    }

    commitClips(ungroupTimelineClips(clipsRef.current, ids));
    setSelectedClipIds(ids);
    setStatus(`Ungrouped ${grouped.length} grouped clips.`);
    return true;
  }


  function createNestedSequence(): boolean {
    if (editingNestedSequenceId) {
      setStatus("Return to the parent timeline before creating another nested sequence.");
      return false;
    }

    const ids = expandClipGroupSelection(
      clipsRef.current,
      [...selectedClipIds, selectedClipId].filter(Boolean)
    );

    if (ids.length < 2) {
      setStatus("Select at least two clips to create a nested sequence.");
      return false;
    }

    const name = window.prompt("Nested sequence name:", "Nested Sequence");
    if (name === null) return false;

    const id = uid();
    const result = createNestedSequenceFromClips(
      clipsRef.current,
      tracks,
      ids,
      id,
      name,
      uid
    );

    if (!result) {
      setStatus("Could not create the nested sequence. Check clip selection and track locks.");
      return false;
    }

    const parentClip = result.clips.find(clip => clip.nestedSequenceId === id);
    if (!parentClip) return false;

    setNestedSequences(previous => [...previous, result.sequence]);
    commitClips(result.clips);
    setSelectedClipId(parentClip.id);
    setSelectedClipIds([parentClip.id]);
    setSelectedAssetId("");
    setActiveTrackId(parentClip.track);
    setPlayhead(parentClip.start);
    setStatus(`Created nested sequence "${result.sequence.name}". Open it to edit its contents.`);
    return true;
  }

  function openNestedSequence(sequenceId: string): boolean {
    if (editingNestedSequenceId) return false;

    const sequence = nestedSequences.find(item => item.id === sequenceId);
    const parentClip = clipsRef.current.find(
      clip => clip.nestedSequenceId === sequenceId
    );

    if (!sequence || !parentClip) {
      setStatus("Nested sequence or its parent clip could not be found.");
      return false;
    }

    nestedEditorSnapshotRef.current = {
      clips: cloneProjectClips(clipsRef.current),
      tracks: tracks.map(track => ({ ...track })),
      activeTrackId,
      selectedClipId,
      selectedClipIds: [...selectedClipIds],
      selectedAssetId,
      playhead,
      markers: markers.map(marker => ({ ...marker })),
      selectedMarkerId,
      history: {
        past: clipHistoryRef.current.past.map(cloneProjectClips),
        future: clipHistoryRef.current.future.map(cloneProjectClips)
      }
    };

    const childClips = cloneProjectClips(sequence.clips);
    clipsRef.current = childClips;
    clipHistoryRef.current = { past: [], future: [] };

    setClips(childClips);
    setTracks(sequence.tracks.map(track => ({ ...track, locked: false })));
    setActiveTrackId(sequence.tracks[0]?.id ?? 0);
    setSelectedClipId("");
    setSelectedClipIds([]);
    setSelectedAssetId("");
    setMarkers([]);
    setSelectedMarkerId("");
    setPlayhead(0);
    setPlaying(false);
    setEditingNestedSequenceId(sequenceId);
    setStatus(`Editing nested sequence "${sequence.name}". Return to the parent timeline when finished.`);
    return true;
  }

  function returnToParentSequence(): boolean {
    const snapshot = nestedEditorSnapshotRef.current;
    const sequenceId = editingNestedSequenceId;
    if (!snapshot || !sequenceId) return false;

    const currentSequence = nestedSequences.find(item => item.id === sequenceId);
    if (!currentSequence) {
      setStatus("The parent sequence reference is missing; project state was not switched.");
      return false;
    }

    const childClips = cloneProjectClips(clipsRef.current);
    const childDuration = Math.max(
      0.1,
      ...childClips.map(clip => clip.start + clip.duration)
    );
    const nextDuration = Math.max(currentSequence.duration, childDuration);

    setNestedSequences(previous => previous.map(sequence =>
      sequence.id === sequenceId
        ? {
            ...sequence,
            duration: nextDuration,
            clips: childClips,
            tracks: tracks.map(track => ({ ...track }))
          }
        : sequence
    ));

    const parentClips = snapshot.clips.map(clip =>
      clip.nestedSequenceId === sequenceId && nextDuration > clip.duration
        ? { ...clip, duration: nextDuration }
        : clip
    );

    clipsRef.current = parentClips;
    clipHistoryRef.current = {
      past: snapshot.history.past.map(cloneProjectClips),
      future: snapshot.history.future.map(cloneProjectClips)
    };

    if (parentClips.some((clip, index) =>
      clip.duration !== snapshot.clips[index]?.duration
    )) {
      recordClipHistory(snapshot.clips);
    }

    const parentClip = parentClips.find(
      clip => clip.nestedSequenceId === sequenceId
    );

    setClips(parentClips);
    setTracks(snapshot.tracks.map(track => ({ ...track })));
    setActiveTrackId(parentClip?.track ?? snapshot.activeTrackId);
    setSelectedClipId(parentClip?.id ?? snapshot.selectedClipId);
    setSelectedClipIds(parentClip ? [parentClip.id] : snapshot.selectedClipIds);
    setSelectedAssetId(parentClip ? "" : snapshot.selectedAssetId);
    setMarkers(snapshot.markers.map(marker => ({ ...marker })));
    setSelectedMarkerId(snapshot.selectedMarkerId);
    setPlayhead(parentClip?.start ?? snapshot.playhead);
    setPlaying(false);
    setEditingNestedSequenceId(null);
    nestedEditorSnapshotRef.current = null;

    setStatus(`Returned to the parent timeline. Updated "${currentSequence.name}".`);
    return true;
  }

  function deleteSelectedClip(): boolean {
    const requestedIds = new Set(
      [...selectedClipIds, selectedClipId].filter(Boolean)
    );
    const selected = clipsRef.current.filter(clip =>
      requestedIds.has(clip.id)
    );
    if (selected.length === 0) return false;

    if (selected.some(clip => trackIsLocked(clip.track, tracks))) {
      setStatus("The selection includes a locked track. Unlock it before deleting clips.");
      return false;
    }

    const deletedIds = new Set(selected.map(clip => clip.id));
    commitClips(clipsRef.current.filter(clip => !deletedIds.has(clip.id)));
    setSelectedClipId("");
    setSelectedClipIds([]);
    setStatus(
      selected.length === 1
        ? "Clip deleted."
        : `Deleted ${selected.length} clips.`
    );
    return true;
  }

  function rippleDeleteSelectedClip(): boolean {
    const requestedIds = new Set(
      [...selectedClipIds, selectedClipId].filter(Boolean)
    );
    const selected = clipsRef.current.filter(clip =>
      requestedIds.has(clip.id)
    );
    if (selected.length === 0) return false;

    if (selected.some(clip => trackIsLocked(clip.track, tracks))) {
      setStatus("The selection includes a locked track. Unlock it before ripple deleting.");
      return false;
    }

    const epsilon = 0.0001;
    type TimeRange = { start: number; end: number };

    function mergeRanges(ranges: TimeRange[]): TimeRange[] {
      const ordered = ranges
        .filter(range =>
          Number.isFinite(range.start) &&
          Number.isFinite(range.end) &&
          range.end > range.start + epsilon
        )
        .sort((a, b) => a.start - b.start || a.end - b.end);
      const merged: TimeRange[] = [];

      for (const range of ordered) {
        const previous = merged[merged.length - 1];
        if (previous && range.start <= previous.end + epsilon) {
          previous.end = Math.max(previous.end, range.end);
        } else {
          merged.push({ ...range });
        }
      }
      return merged;
    }

    const rangesByTrack = new Map<number, TimeRange[]>();
    for (const clip of selected) {
      const ranges = rangesByTrack.get(clip.track) ?? [];
      ranges.push({ start: clip.start, end: clip.start + clip.duration });
      rangesByTrack.set(clip.track, ranges);
    }
    for (const [trackId, ranges] of rangesByTrack) {
      rangesByTrack.set(trackId, mergeRanges(ranges));
    }

    const allRanges = mergeRanges(
      selected.map(clip => ({
        start: clip.start,
        end: clip.start + clip.duration
      }))
    );
    const selectedIds = new Set(selected.map(clip => clip.id));
    const primary = selected.find(clip => clip.id === selectedClipId) ?? selected[0];
    const playheadRanges = rippleScope === "all"
      ? allRanges
      : rangesByTrack.get(primary.track) ?? [];

    function mapTimeAfterCuts(time: number, ranges: TimeRange[]): number {
      let removedBefore = 0;
      for (const range of ranges) {
        if (time < range.start - epsilon) break;
        if (time < range.end - epsilon) {
          return Math.max(0, range.start - removedBefore);
        }
        removedBefore += range.end - range.start;
      }
      return Math.max(0, time - removedBefore);
    }

    let shifted = 0;
    let adjusted = 0;
    let split = 0;
    let removed = 0;

    function makeSegment(
      original: Clip,
      offset: number,
      duration: number,
      start: number,
      id: string
    ): Clip {
      let keyframes: Keyframe[] | undefined;

      if (original.keyframes?.length) {
        const orderedFrames = [...original.keyframes].sort(
          (a, b) => a.time - b.time
        );
        const easingAt = (time: number): KeyframeEasing => {
          let easing: KeyframeEasing = "linear";
          for (const frame of orderedFrames) {
            if (frame.time <= time + epsilon) {
              easing = frame.easing ?? "linear";
            } else {
              break;
            }
          }
          return easing;
        };
        const interior = orderedFrames
          .filter(frame =>
            frame.time > offset + epsilon &&
            frame.time < offset + duration - epsilon
          )
          .map(frame => ({
            ...frame,
            id: uid(),
            time: frame.time - offset
          }));

        keyframes = [
          {
            ...evaluateClipAnimation(original, offset),
            id: uid(),
            time: 0,
            easing: easingAt(offset)
          },
          ...interior,
          {
            ...evaluateClipAnimation(original, offset + duration),
            id: uid(),
            time: duration,
            easing: easingAt(offset + duration)
          }
        ];
      }

      return {
        ...original,
        id,
        start,
        sourceStart: original.sourceStart + offset,
        duration,
        ...(keyframes ? { keyframes } : {})
      };
    }

    const next: Clip[] = [];

    for (const item of clipsRef.current) {
      if (selectedIds.has(item.id)) continue;

      const itemRanges = rippleScope === "all"
        ? allRanges
        : rangesByTrack.get(item.track) ?? [];

      if (trackIsLocked(item.track, tracks) || itemRanges.length === 0) {
        next.push(item);
        continue;
      }

      const itemStart = item.start;
      const itemEnd = item.start + item.duration;
      const pieces: { offset: number; duration: number; originalStart: number }[] = [];
      let cursor = itemStart;

      for (const range of itemRanges) {
        if (range.end <= cursor + epsilon) continue;
        if (range.start >= itemEnd - epsilon) break;

        const overlapStart = Math.max(itemStart, range.start);
        const overlapEnd = Math.min(itemEnd, range.end);

        if (overlapStart > cursor + epsilon) {
          pieces.push({
            offset: cursor - itemStart,
            duration: overlapStart - cursor,
            originalStart: cursor
          });
        }

        cursor = Math.max(cursor, overlapEnd);
        if (cursor >= itemEnd - epsilon) break;
      }

      if (cursor < itemEnd - epsilon) {
        pieces.push({
          offset: cursor - itemStart,
          duration: itemEnd - cursor,
          originalStart: cursor
        });
      }

      const unchanged =
        pieces.length === 1 &&
        pieces[0].offset <= epsilon &&
        Math.abs(pieces[0].duration - item.duration) <= epsilon;

      if (unchanged) {
        const nextStart = mapTimeAfterCuts(itemStart, itemRanges);
        if (Math.abs(nextStart - itemStart) > epsilon) {
          next.push({ ...item, start: nextStart });
          shifted++;
        } else {
          next.push(item);
        }
        continue;
      }

      if (pieces.length === 0) {
        removed++;
        continue;
      }

      if (pieces.length > 1) {
        split++;
      }
      adjusted++;

      pieces.forEach((piece, index) => {
        next.push(makeSegment(
          item,
          piece.offset,
          piece.duration,
          mapTimeAfterCuts(piece.originalStart, itemRanges),
          index === 0 ? item.id : uid()
        ));
      });
    }

    commitClips(next);
    setSelectedClipId("");
    setSelectedClipIds([]);

    setPlayhead(current => mapTimeAfterCuts(current, playheadRanges));

    setStatus(
      `Ripple delete complete. Removed ${selected.length} selected clip(s), ` +
      `shifted ${shifted}, adjusted ${adjusted}, split ${split}, ` +
      `removed ${removed} overlapping clip(s) on ` +
      `${rippleScope === "all" ? "all tracks" : "selected tracks"}.`
    );
    return true;
  }

  function copySelectedClip(): boolean {
    const requestedIds = new Set(
      [...selectedClipIds, selectedClipId].filter(Boolean)
    );
    const copied = clipsRef.current.filter(clip =>
      requestedIds.has(clip.id)
    );
    if (copied.length === 0) return false;

    clipClipboardRef.current = cloneClipboardData(copied);
    clipClipboardPasteCursorRef.current = null;
    setHasCopiedClip(true);

    if (copied.length === 1) {
      const assetName = assets.find(
        asset => asset.id === copied[0].assetId
      )?.name || "clip";
      setStatus(`Copied ${assetName}. Press Ctrl/Cmd+V to paste.`);
    } else {
      setStatus(
        `Copied ${copied.length} clips together. Press Ctrl/Cmd+V to paste.`
      );
    }
    return true;
  }

  function cutSelectedClip(): boolean {
    const requestedIds = new Set(
      [...selectedClipIds, selectedClipId].filter(Boolean)
    );
    const selected = clipsRef.current.filter(clip =>
      requestedIds.has(clip.id)
    );
    if (selected.length === 0) return false;

    if (selected.some(clip => trackIsLocked(clip.track, tracks))) {
      setStatus("The selection includes a locked track. Unlock it before cutting clips.");
      return false;
    }

    if (!copySelectedClip()) return false;
    if (!deleteSelectedClip()) return false;

    setStatus(
      selected.length === 1
        ? "Clip cut. Press Ctrl/Cmd+V to paste."
        : `${selected.length} clips cut together. Press Ctrl/Cmd+V to paste.`
    );
    return true;
  }

  function pasteCopiedClip(): boolean {
    const copied = clipClipboardRef.current;
    if (!copied || copied.length === 0) return false;

    const groupStart = Math.min(...copied.map(clip => clip.start));
    const groupEnd = Math.max(
      ...copied.map(clip => clip.start + clip.duration)
    );
    const groupDuration = groupEnd - groupStart;

    const playheadIsOnSource =
      playhead >= groupStart - 0.0001 &&
      playhead < groupEnd - 0.0001;

    const continuingPasteSequence =
      clipClipboardPasteCursorRef.current !== null &&
      Math.abs(playhead - clipClipboardPasteCursorRef.current) < 0.02;

    let targetStart: number;
    if (continuingPasteSequence) {
      targetStart = clipClipboardPasteCursorRef.current as number;
    } else if (playheadIsOnSource) {
      targetStart = groupEnd;
    } else {
      targetStart = playhead;
    }

    const destinationTracks = copied.map(clip => {
      const sourceTrack = tracks.find(track => track.id === clip.track);
      const kind: TrackKind = sourceTrack?.kind ??
        (clip.role === "audio" ? "audio" : "visual");

      return (
        tracks.find(track =>
          track.id === clip.track && track.kind === kind && !track.locked
        ) ||
        tracks.find(track =>
          track.id === activeTrackId && track.kind === kind && !track.locked
        ) ||
        tracks.find(track => track.kind === kind && !track.locked)
      );
    });

    const missingDestination = destinationTracks.findIndex(
      track => !track
    );
    if (missingDestination !== -1) {
      const clip = copied[missingDestination];
      const sourceTrack = tracks.find(track => track.id === clip.track);
      const kind: TrackKind = sourceTrack?.kind ??
        (clip.role === "audio" ? "audio" : "visual");
      setStatus(`No unlocked ${kind} track is available for pasting.`);
      return false;
    }

    const anchorIndex = copied.reduce(
      (best, clip, index) =>
        clip.start < copied[best].start ? index : best,
      0
    );
    const anchorTrack = destinationTracks[anchorIndex];
    if (!anchorTrack) return false;

    const sourceIds = copied.map(clip => clip.id);
    const snappedStart = snapTimelineTime(
      Math.max(0, targetStart),
      anchorTrack.id,
      sourceIds[0],
      ...sourceIds.slice(1)
    );

    const pasted: Clip[] = [];
    const pastedGroupIds = new Map<string, string>();
    for (let index = 0; index < copied.length; index += 1) {
      const clip = copied[index];
      const destinationTrack = destinationTracks[index];
      if (!destinationTrack) return false;

      const snapshot = cloneClipboardData(clip);
      const pastedGroupId = remapPastedClipGroupId(
        snapshot.groupId,
        pastedGroupIds,
        uid
      );
      pasted.push({
        ...snapshot,
        ...(pastedGroupId ? { groupId: pastedGroupId } : {}),
        id: uid(),
        track: destinationTrack.id,
        start: Math.max(0, snappedStart + clip.start - groupStart),
        keyframes: snapshot.keyframes?.map(frame => ({
          ...frame,
          id: uid()
        }))
      });
    }

    commitClips([...clipsRef.current, ...pasted]);

    const primary = pasted[anchorIndex];
    const nextPastePosition = snappedStart + groupDuration;
    clipClipboardPasteCursorRef.current = nextPastePosition;

    setSelectedClipId(primary.id);
    setSelectedClipIds(pasted.map(clip => clip.id));
    setSelectedAssetId(primary.assetId);
    setActiveTrackId(primary.track);
    setPlayhead(nextPastePosition);

    setStatus(
      pasted.length === 1
        ? "Clip pasted. Press Ctrl/Cmd+V again to paste another copy."
        : `${pasted.length} clips pasted together. Press Ctrl/Cmd+V again to paste another copy.`
    );
    return true;
  }

  function splitSelectedClip() {
    if (!selectedClip) return;
    if (trackIsLocked(selectedClip.track, tracks)) {
      setStatus("This track is locked. Unlock it before splitting clips.");
      return;
    }
    const splitAt = playhead;
    const firstDuration = splitAt - selectedClip.start;

    if (firstDuration < 0.1 || firstDuration > selectedClip.duration - 0.1) {
      setStatus("Move the playhead inside the selected clip before splitting.");
      return;
    }

    const second: Clip = {
      ...selectedClip,
      id: uid(),
      start: splitAt,
      sourceStart: selectedClip.sourceStart + firstDuration,
      duration: selectedClip.duration - firstDuration
    };

    const next = clipsRef.current.flatMap(clip =>
      clip.id === selectedClip.id
        ? [{ ...clip, duration: firstDuration }, second]
        : [clip]
    );

    commitClips(next);
    setSelectedClipId(second.id);
    setSelectedClipIds([second.id]);
  }

  function upsertSelectedKeyframe(changes: Partial<AnimationValues> = {}) {
    if (!selectedClip) return;
    if (trackIsLocked(selectedClip.track, tracks)) {
      setStatus("This track is locked. Unlock it before editing keyframes.");
      return;
    }

    const time = selectedClipLocalTime;
    const current = evaluateClipAnimation(selectedClip, time);
    const frames = [...(selectedClip.keyframes || [])];

    if (!frames.length && time > 0.02) {
      frames.push({
        id: uid(), time: 0,
        x: 0, y: 0, scale: 1, opacity: 1,
        volume: selectedClip.volume
      });
    }

    const existing = frames.findIndex(frame => Math.abs(frame.time - time) < 0.04);

    if (existing >= 0) {
      frames[existing] = {
        ...frames[existing],
        ...current,
        ...changes,
        time
      };
    } else {
      frames.push({ id: uid(), time, ...current, ...changes });
    }

    frames.sort((a, b) => a.time - b.time);

    commitClips(clipsRef.current.map(clip =>
      clip.id === selectedClip.id ? { ...clip, keyframes: frames } : clip
    ));

    setStatus(`Keyframe set at ${time.toFixed(2)} seconds.`);
  }

  function setSelectedAnimationValue(property: AnimationProperty, raw: number) {
    if (!Number.isFinite(raw) || !selectedClip) return;

    const limits: Record<AnimationProperty, [number, number]> = {
      x: [-100, 100],
      y: [-100, 100],
      scale: [0.1, 3],
      opacity: [0, 1],
      volume: [0, 3]
    };

    const value = Math.max(limits[property][0], Math.min(limits[property][1], raw));
    const changes: Partial<AnimationValues> = {};

    switch (property) {
      case "x": changes.x = value; break;
      case "y": changes.y = value; break;
      case "scale": changes.scale = value; break;
      case "opacity": changes.opacity = value; break;
      case "volume": changes.volume = value; break;
    }

    upsertSelectedKeyframe(changes);
  }

  function updateSelectedKeyframeEasing(easing: KeyframeEasing) {
    if (!selectedClip || !selectedKeyframe) return;
    if (trackIsLocked(selectedClip.track, tracks)) {
      setStatus("This track is locked. Unlock it before editing keyframes.");
      return;
    }

    if (!KEYFRAME_EASINGS.some(option => option.value === easing)) return;

    const frames = (selectedClip.keyframes || []).map(frame =>
      frame.id === selectedKeyframe.id ? { ...frame, easing } : frame
    );

    commitClips(clipsRef.current.map(clip =>
      clip.id === selectedClip.id ? { ...clip, keyframes: frames } : clip
    ));

    const label = KEYFRAME_EASINGS.find(option => option.value === easing)?.label;
    setStatus(`${label} easing set for the segment after this keyframe.`);
  }

  function removeKeyframe(clipId: string, keyframeId: string) {
    const clip = clipsRef.current.find(item => item.id === clipId);
    if (!clip) return;
    if (trackIsLocked(clip.track, tracks)) {
      setStatus("This track is locked. Unlock it before removing keyframes.");
      return;
    }

    const frames = (clip.keyframes || []).filter(frame => frame.id !== keyframeId);
    commitClips(clipsRef.current.map(item =>
      item.id === clipId ? { ...item, keyframes: frames } : item
    ));
    setStatus("Keyframe removed.");
  }

  function makeProjectDocument(
    id: string,
    name: string
  ): ProjectDocument {
    const parent = editingNestedSequenceId
      ? nestedEditorSnapshotRef.current
      : null;

    const projectClips = parent?.clips ?? clips;
    const projectTracks = parent?.tracks ?? tracks;
    const projectMarkers = parent?.markers ?? markers;
    const projectNestedSequences = nestedSequences.map(sequence => {
      if (!parent || sequence.id !== editingNestedSequenceId) return sequence;

      return {
        ...sequence,
        duration: Math.max(
          sequence.duration,
          0.1,
          ...clips.map(clip => clip.start + clip.duration)
        ),
        clips: cloneProjectClips(clips),
        tracks: tracks.map(track => ({ ...track }))
      };
    });

    const allProjectClips = [
      ...projectClips,
      ...projectNestedSequences.flatMap(sequence => sequence.clips)
    ];

    return {
      schemaVersion: 1,
      id,
      name,
      createdAt: projectCreatedAt,
      assetIds: [...new Set(
        allProjectClips.map(clip => clip.assetId).filter(Boolean)
      )],
      assetRefs: projectAssetRefs.filter(reference =>
        allProjectClips.some(clip => clip.assetId === reference.id)
      ),
      clips: cloneProjectClips(projectClips),
      nestedSequences: cloneNestedSequences(projectNestedSequences),
      tracks: projectTracks.map(track => ({ ...track })),
      markers: projectMarkers.map(marker => ({ ...marker })),
      activeTrackId: parent?.activeTrackId ?? activeTrackId,
      selectedClipId: parent?.selectedClipId ?? selectedClipId,
      selectedAssetId: parent?.selectedAssetId ?? selectedAssetId,
      playhead: parent?.playhead ?? playhead,
      preset,
      settings: { ...settings }
    };
  }

  function applyProjectDocument(document: ProjectDocument) {
    if (
      document.schemaVersion !== 1 ||
      !Array.isArray(document.clips) ||
      !Array.isArray(document.tracks) ||
      !document.settings
    ) {
      throw new Error("Unsupported or damaged KatZ Studio project file.");
    }

    nestedEditorSnapshotRef.current = null;
    setEditingNestedSequenceId(null);
    const nextClips = cloneProjectClips(document.clips);
    setNestedSequences(cloneNestedSequences(document.nestedSequences));

    clipsRef.current = nextClips;
    clipHistoryRef.current = { past: [], future: [] };

    setClips(nextClips);
    setTracks(document.tracks.map(track => ({
      ...track,
      locked: track.locked === true
    })));
    setMarkers(Array.isArray(document.markers) ? document.markers : []);
    setSelectedMarkerId("");
    setActiveTrackId(document.activeTrackId ?? document.tracks[0]?.id ?? 0);
    setSelectedClipId(document.selectedClipId || "");
    setSelectedClipIds(document.selectedClipId ? [document.selectedClipId] : []);
    setSelectedAssetId(document.selectedAssetId || "");
    setPlayhead(Math.max(0, Number(document.playhead) || 0));
    setPlaying(false);

    setPreset(document.preset || "youtube");
    setSettings({ ...document.settings });

    setProjectId(document.id || crypto.randomUUID());
    setProjectName(document.name || "Untitled project");
    setProjectCreatedAt(document.createdAt || new Date().toISOString());

    const restoredRefs: ProjectAssetReference[] = [];

    if (Array.isArray(document.assetRefs)) {
      for (const reference of document.assetRefs) {
        const asset = assets.find(item => item.id === reference.id);
        const sha256 = reference.sha256 || asset?.sha256;
        restoredRefs.push({
          ...reference,
          ...(sha256 ? { sha256 } : {})
        });
      }
    } else {
      for (const id of document.assetIds || []) {
        const asset = assets.find(item => item.id === id);
        if (!asset) continue;

        restoredRefs.push({
          id: asset.id,
          name: asset.name,
          mime: asset.mime,
          kind: asset.kind,
          size: asset.size,
          duration: asset.duration,
          width: asset.width,
          height: asset.height,
          hasAudio: asset.hasAudio,
          ...(asset.sha256 ? { sha256: asset.sha256 } : {})
        });
      }
    }

    setProjectAssetRefs(restoredRefs);
  }

  async function refreshProjectList() {
    const response = await fetch(`${API}/api/projects`, { cache: "no-store" });
    if (!response.ok) throw new Error("Could not load local project list.");
    const data = await response.json();
    setProjectList(Array.isArray(data.projects) ? data.projects : []);
  }

  async function loadProjectVersions() {
    const id = projectId;
    setShowProjectHistory(true);
    setProjectVersions([]);

    try {
      const response = await fetch(
        `${API}/api/projects/${encodeURIComponent(id)}/versions`,
        { cache: "no-store" }
      );
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Could not load project history.");
      }

      const versions = Array.isArray(data.versions) ? data.versions : [];
      setProjectVersions(versions);

      if (!versions.length) {
        setStatus("No previous saved versions yet. Save this project again after making changes to create one.");
      }
    } catch (error) {
      setShowProjectHistory(false);
      setStatus(error instanceof Error ? error.message : "Could not load project history.");
    }
  }

  async function restoreProjectVersion(file: string) {
    const version = projectVersions.find(item => item.file === file);
    if (!version) return;

    const date = new Date(version.updatedAt).toLocaleString();
    const confirmed = window.confirm(
      `Restore the version from ${date}? Your current saved project will first be kept as a backup.`
    );
    if (!confirmed) return;

    const id = projectId;
    setProjectSaveState("Restoring version…");

    try {
      const response = await fetch(
        `${API}/api/projects/${encodeURIComponent(id)}/restore`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ file })
        }
      );

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Could not restore project version.");
      }

      applyProjectDocument(result.project as ProjectDocument);

      await refreshProjectList();

      const historyResponse = await fetch(
        `${API}/api/projects/${encodeURIComponent(id)}/versions`,
        { cache: "no-store" }
      );
      if (historyResponse.ok) {
        const historyData = await historyResponse.json();
        setProjectVersions(
          Array.isArray(historyData.versions) ? historyData.versions : []
        );
      }

      setProjectSaveState("Version restored");
      setStatus(`Restored project version from ${date}. Previous current version was preserved.`);
    } catch (error) {
      setProjectSaveState("Restore failed");
      setStatus(error instanceof Error ? error.message : "Project restore failed.");
    }
  }

  async function saveProject(asNew = false) {
    let nextId = projectId;
    let nextName = projectName;

    if (asNew) {
      const entered = window.prompt("Project name:", projectName);
      if (entered === null) return;
      nextName = entered.trim() || "Untitled project";
      nextId = crypto.randomUUID();
    }

    setProjectSaveState("Saving locally…");

    try {
      const document = makeProjectDocument(nextId, nextName);
      const response = await fetch(
        `${API}/api/projects/${encodeURIComponent(nextId)}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(document)
        }
      );

      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save project.");

      setProjectId(nextId);
      setProjectName(nextName);
      setProjectSaveState("Saved locally");

      await refreshProjectList();
      setStatus(`Project "${nextName}" saved locally.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Project save failed.";
      setProjectSaveState("Save failed");
      setStatus(message);
    }
  }

  async function openLocalProject(id: string) {
    if (!id) return;
    if (editingNestedSequenceId) {
      setStatus("Return to the parent timeline before opening another project.");
      return;
    }

    try {
      const response = await fetch(
        `${API}/api/projects/${encodeURIComponent(id)}`,
        { cache: "no-store" }
      );

      const document = await response.json();
      if (!response.ok) throw new Error(document.error || "Could not open project.");

      applyProjectDocument(document as ProjectDocument);

      const missing = (document.assetIds || []).filter(
        (assetId: string) =>
          !assets.some(asset => asset.id === assetId && asset.available !== false)
      );

      setProjectSaveState("Project opened");
      setStatus(
        missing.length
          ? `Project opened. ${missing.length} local media reference(s) are missing.`
          : `Project "${document.name}" opened.`
      );
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Project open failed.");
    }
  }

  async function newLocalProject() {
    if (editingNestedSequenceId) {
      setStatus("Return to the parent timeline before creating a new project.");
      return;
    }

    const confirmed = window.confirm(
      "Create a new project? Your current project will be saved locally first."
    );
    if (!confirmed) return;

    if (clips.length > 0 || projectName !== "Untitled project") {
      try {
        setProjectSaveState("Saving current project…");
        const document = makeProjectDocument(projectId, projectName);
        const response = await fetch(
          `${API}/api/projects/${encodeURIComponent(projectId)}`,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(document)
          }
        );
        if (!response.ok) throw new Error("Could not save the current project.");
        await refreshProjectList();
      } catch (error) {
        setProjectSaveState("Save failed");
        setStatus(error instanceof Error ? error.message : "Could not save current project.");
        return;
      }
    }

    const now = new Date().toISOString();
    clipsRef.current = [];
    clipHistoryRef.current = { past: [], future: [] };

    setClips([]);
    setNestedSequences([]);
    setTracks([
      { id: 0, name: "Visual 1", kind: "visual" },
      { id: 1, name: "Audio 1", kind: "audio" }
    ]);
    setActiveTrackId(0);
    setSelectedClipId("");
    setSelectedClipIds([]);
    setSelectedAssetId("");
    setMarkers([]);
    setSelectedMarkerId("");
    setPlayhead(0);
    setPlaying(false);
    setPreset("youtube");
    setSettings({ ...PRESETS.youtube });

    setProjectId(crypto.randomUUID());
    setProjectName("Untitled project");
    setProjectCreatedAt(now);
    setProjectAssetRefs([]);
    setProjectSaveState("New project · Autosaving");
    setStatus("New local project created.");
  }

  function addTimelineMarker() {
    const time = Number(Math.max(0, Math.min(totalDuration, playhead)).toFixed(3));
    const existing = markers.find(marker => Math.abs(marker.time - time) <= 0.01);

    if (existing) {
      setSelectedMarkerId(existing.id);
      setStatus(`Marker "${existing.name}" already exists at ${timeLabel(time)}.`);
      return;
    }

    const marker: TimelineMarker = {
      id: crypto.randomUUID(),
      time,
      name: `Marker ${markers.length + 1}`,
      color: TIMELINE_MARKER_COLORS[markers.length % TIMELINE_MARKER_COLORS.length].value
    };

    setMarkers(current =>
      [...current, marker].sort((a, b) => a.time - b.time)
    );
    setSelectedMarkerId(marker.id);
    setStatus(`Added ${marker.name} at ${timeLabel(time)}.`);
  }

  function navigateTimelineMarker(direction: -1 | 1) {
    const marker = findAdjacentTimelineMarker(markers, playhead, direction);
    if (!marker) {
      setStatus(direction > 0 ? "No next timeline marker." : "No previous timeline marker.");
      return;
    }

    setPlaying(false);
    setPlayhead(marker.time);
    setSelectedMarkerId(marker.id);
    setStatus(`Moved to "${marker.name}" at ${timeLabel(marker.time)}.`);
  }

  function renameSelectedTimelineMarker() {
    if (!selectedTimelineMarker) return;

    const entered = window.prompt("Marker name:", selectedTimelineMarker.name);
    if (entered === null) return;

    const name = entered.trim().slice(0, 80);
    if (!name) {
      setStatus("Marker name cannot be empty.");
      return;
    }

    setMarkers(current => current.map(marker =>
      marker.id === selectedTimelineMarker.id ? { ...marker, name } : marker
    ));
    setStatus(`Marker renamed to "${name}".`);
  }

  function changeSelectedTimelineMarkerColor(color: string) {
    if (!TIMELINE_MARKER_COLORS.some(option => option.value === color)) return;
    if (!selectedTimelineMarker) return;

    setMarkers(current => current.map(marker =>
      marker.id === selectedTimelineMarker.id ? { ...marker, color } : marker
    ));
    setStatus(`Marker "${selectedTimelineMarker.name}" colour updated.`);
  }

  function deleteSelectedTimelineMarker() {
    if (!selectedTimelineMarker) return;

    const name = selectedTimelineMarker.name;
    setMarkers(current =>
      current.filter(marker => marker.id !== selectedTimelineMarker.id)
    );
    setSelectedMarkerId("");
    setStatus(`Removed marker "${name}".`);
  }

  function saveCurrentExportPreset() {
    const name = window.prompt(
      "Name this export preset",
      `${settings.width}x${settings.height} ${settings.codec.toUpperCase()}`
    );
    if (!name?.trim()) return;

    const entry: CustomExportPreset = {
      id: uid(),
      name: name.trim().slice(0, 48),
      settings: { ...settings }
    };
    const next = [...savedExportPresets, entry];
    try {
      window.localStorage.setItem(
        CUSTOM_EXPORT_PRESETS_KEY,
        JSON.stringify(next)
      );
      setSavedExportPresets(next);
      setSelectedSavedPresetId(entry.id);
      setPreset("custom");
      setExportMessage(`Saved export preset "${entry.name}".`);
    } catch {
      setExportMessage("Could not save this preset. Browser storage may be unavailable or full.");
    }
  }

  function deleteSelectedExportPreset() {
    const selected = savedExportPresets.find(
      item => item.id === selectedSavedPresetId
    );
    if (!selected) return;

    const next = savedExportPresets.filter(item => item.id !== selected.id);
    try {
      window.localStorage.setItem(
        CUSTOM_EXPORT_PRESETS_KEY,
        JSON.stringify(next)
      );
      setSavedExportPresets(next);
      setSelectedSavedPresetId("");
      setPreset("custom");
      setExportMessage(`Deleted export preset "${selected.name}".`);
    } catch {
      setExportMessage("Could not update saved presets in browser storage.");
    }
  }

  function selectExportPreset(value: string) {
    if (value.startsWith("saved:")) {
      const saved = savedExportPresets.find(
        item => item.id === value.slice(6)
      );
      if (!saved) return;
      setSelectedSavedPresetId(saved.id);
      setPreset("custom");
      setSettings({ ...saved.settings });
      setExportMessage(`Loaded export preset "${saved.name}".`);
      return;
    }
    choosePreset(value as Preset);
  }

  function choosePreset(value: Preset) {
    setSelectedSavedPresetId("");
    if (value === "original") {
      const source = sourceVideoForTemplate;

      if (!source) {
        setStatus("Import or select a video before choosing Original source.");
        return;
      }

      const rawWidth = Math.max(16, Number(source.width) || settings.width);
      const rawHeight = Math.max(16, Number(source.height) || settings.height);

      // Match the source where possible, respecting the export renderer's limits.
      const fit = Math.min(
        1,
        7680 / rawWidth,
        7680 / rawHeight,
        Math.sqrt((7680 * 4320) / (rawWidth * rawHeight))
      );

      const width = Math.max(16, Math.floor(rawWidth * fit / 2) * 2);
      const height = Math.max(16, Math.floor(rawHeight * fit / 2) * 2);

      const rawFps = Number(source.sourceFps) || settings.fps;
      const fps = Math.max(1, Math.min(60, rawFps));

      const sourceCodec = (source.videoCodec || "").toLowerCase();
      const codec: "h264" | "hevc" =
        sourceCodec === "hevc" || sourceCodec === "h265" ? "hevc" : "h264";

      const sourceBitrate =
        Number(source.videoBitrate) ||
        Number(source.formatBitrate) ||
        settings.bitrate * 1000000;

      const bitrate = Math.max(1, Math.min(300, sourceBitrate / 1000000));

      const notes = [];
      if (width !== rawWidth || height !== rawHeight) {
        notes.push("Resolution was fitted to the exporter's maximum dimensions.");
      }
      if (fps !== rawFps) {
        notes.push("Frame rate was limited to the supported 1–60 fps range.");
      }
      if (sourceCodec && !["h264", "hevc", "h265"].includes(sourceCodec)) {
        notes.push(`Source codec ${sourceCodec} is not available for export; H.264 will be used.`);
      }
      if (!source.videoBitrate) {
        notes.push("Video bitrate is estimated from available container metadata.");
      }

      setPreset("original");
      setSettings(previous => ({
        ...previous,
        width,
        height,
        fps,
        codec,
        bitrate
      }));

      setStatus(
        `Original-source settings loaded from ${source.name}. ` +
        (notes.length ? notes.join(" ") : "Source resolution, frame rate, codec family and bitrate matched where supported.")
      );
      return;
    }

    setPreset(value);
    if (value !== "custom") {
      setSettings({ ...PRESETS[value] });
    }
  }

  function snapTimelineTime(
    value: number,
    trackId: number,
    excludeClipId: string,
    additionallyExcludeClipId?: string,
    thirdExcludeClipId?: string,
    ...additionalExcludeClipIds: string[]
  ) {
    const hasActiveGesture = gestureRef.current !== null;

    if (!snapEnabled) {
      if (hasActiveGesture) setSnapGuideTime(null);
      return value;
    }

    const frameRate = Math.max(1, Number(settings.fps) || 30);
    const frameAligned = Math.round(value * frameRate) / frameRate;

    const movingClip = clipsRef.current.find(
      clip => clip.id === excludeClipId
    );

    const excluded = new Set([
      excludeClipId,
      additionallyExcludeClipId,
      thirdExcludeClipId,
      ...additionalExcludeClipIds
    ].filter((id): id is string => typeof id === "string"));
    const otherClips = clipsRef.current.filter(clip => !excluded.has(clip.id));

    // Prefer the matching separated audio/video clip when aligning edges.
    // These paired clips share an assetId but have opposite roles.
    const matchingAvEdges = movingClip?.role
      ? otherClips
          .filter(
            clip =>
              clip.assetId === movingClip.assetId &&
              clip.role &&
              clip.role !== movingClip.role
          )
          .flatMap(clip => [clip.start, clip.start + clip.duration])
      : [];

    if (matchingAvEdges.length > 0) {
      const nearestMatchingEdge = matchingAvEdges.reduce((best, candidate) =>
        Math.abs(candidate - value) < Math.abs(best - value)
          ? candidate
          : best
      , matchingAvEdges[0]);

      if (Math.abs(nearestMatchingEdge - value) <= 18 / 48) {
        if (hasActiveGesture) setSnapGuideTime(nearestMatchingEdge);
        return nearestMatchingEdge;
      }
    }

    const sameTrackEdges = otherClips
      .filter(clip => clip.track === trackId)
      .flatMap(clip => [clip.start, clip.start + clip.duration]);
    const otherTrackEdges = otherClips
      .filter(clip => clip.track !== trackId)
      .flatMap(clip => [clip.start, clip.start + clip.duration]);

    const timelineTargets = [
      0,
      playhead,
      ...sameTrackEdges,
      ...otherTrackEdges
    ];

    const candidates = [
      0,
      playhead,
      frameAligned,
      ...sameTrackEdges,
      ...otherTrackEdges
    ];

    const nearest = candidates.reduce((best, candidate) =>
      Math.abs(candidate - value) < Math.abs(best - value) ? candidate : best
    , candidates[0]);

    const didSnap = Math.abs(nearest - value) <= 9 / 48;
    const alignsToTimelineTarget = timelineTargets.some(
      candidate => Math.abs(candidate - nearest) < 0.000001
    );

    if (hasActiveGesture) {
      setSnapGuideTime(
        didSnap && alignsToTimelineTarget ? nearest : null
      );
    }

    return didSnap ? nearest : value;
  }

  function beginClipGesture(
    event: ReactPointerEvent<HTMLButtonElement>,
    clip: Clip
  ) {
    if (event.button !== 0) return;
    if (event.ctrlKey || event.metaKey) return;
    if (trackIsLocked(clip.track, tracks)) {
      setStatus("This track is locked. Unlock it before editing its clips.");
      return;
    }

    const target = event.target instanceof HTMLElement ? event.target : null;
    const transitionHandle = target?.closest<HTMLElement>("[data-transition-handle]");
    const volumeLine = target?.closest<HTMLElement>("[data-volume-line]");
    const edge = target?.closest<HTMLElement>("[data-trim-edge]");

    const mode = transitionHandle
      ? "transition"
      : volumeLine
        ? "volume"
        : edge?.dataset.trimEdge === "start"
          ? "trim-start"
          : edge?.dataset.trimEdge === "end"
            ? "trim-end"
            : timelineEditMode === "slip"
              ? "slip"
              : timelineEditMode === "slide"
                ? "slide"
                : "move";

    if (
      clip.nestedSequenceId &&
      mode !== "move" &&
      mode !== "trim-start" &&
      mode !== "trim-end" &&
      mode !== "transition"
    ) {
      setStatus("Move or trim nested clips on the parent timeline. Open the sequence to edit its contents.");
      return;
    }

    const before = clipsRef.current.map(item => ({ ...item }));
    const requested = selectedClipIds.includes(clip.id)
      ? expandClipGroupSelection(
          before,
          selectedClipIds.filter(id => before.some(item => item.id === id))
        )
      : getClipGroupIds(before, clip.id);
    const gestureClipIds =
      mode === "move" || mode === "trim-start" || mode === "trim-end"
        ? requested
        : [clip.id];
    const selectedForGesture = before.filter(item => gestureClipIds.includes(item.id));
    if (
      (mode === "move" || mode === "trim-start" || mode === "trim-end") &&
      selectedForGesture.some(item => trackIsLocked(item.track, tracks))
    ) {
      setStatus("The selection includes a locked track. Unlock it before editing the group.");
      return;
    }
    const slideTriplet = mode === "slide"
      ? findAdjacentSlideTriplet(before, clip.id)
      : null;

    if (mode === "slide" && !slideTriplet) {
      setStatus(
        "Slide Edit needs a clip with adjacent clips on both sides of the same track."
      );
      return;
    }

    const bounds = event.currentTarget.getBoundingClientRect();
    event.currentTarget.setPointerCapture(event.pointerId);

    gestureRef.current = {
      pointerId: event.pointerId,
      clipId: clip.id,
      selectedClipIds: gestureClipIds,
      mode,
      startX: event.clientX,
      startY: event.clientY,
      original: { ...clip },
      before,
      beforeById: new Map(before.map(item => [item.id, item])),
      slideLeftClipId: slideTriplet?.left.id,
      slideRightClipId: slideTriplet?.right.id,
      didMove: false,
      volumeLineTop: bounds.top,
      volumeLineHeight: Math.max(1, bounds.height)
    };

    setSnapGuideTime(null);
    setSelectedClipId(clip.id);
    setSelectedClipIds(gestureClipIds);
    setSelectedAssetId(clip.assetId);
    setActiveTrackId(clip.track);
  }

  function beginRollGesture(
    event: ReactPointerEvent<HTMLButtonElement>,
    left: Clip,
    right: Clip
  ) {
    if (event.button !== 0) return;

    if (
      left.track !== right.track ||
      Math.abs(left.start + left.duration - right.start) > 0.001
    ) {
      setStatus("These clips no longer share an editable cut.");
      return;
    }

    if (
      trackIsLocked(left.track, tracks) ||
      trackIsLocked(right.track, tracks)
    ) {
      setStatus("This track is locked. Unlock it before editing its clips.");
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    const bounds = event.currentTarget.getBoundingClientRect();
    event.currentTarget.setPointerCapture(event.pointerId);

    const before = clipsRef.current.map(item => ({ ...item }));

    gestureRef.current = {
      pointerId: event.pointerId,
      clipId: left.id,
      mode: "roll",
      rollRightClipId: right.id,
      startX: event.clientX,
      startY: event.clientY,
      original: { ...left },
      before,
      beforeById: new Map(before.map(item => [item.id, item])),
      didMove: false,
      volumeLineTop: bounds.top,
      volumeLineHeight: Math.max(1, bounds.height)
    };

    setSnapGuideTime(null);
    setSelectedClipId(left.id);
    setSelectedClipIds([left.id]);
    setSelectedAssetId(left.assetId);
    setActiveTrackId(left.track);
  }

  // Keep the latest clip data immediately available to gesture logic,
  // but limit React renders to one update per animation frame.
  function queueTimelineClipRender(next: Clip[]) {
    clipsRef.current = next;

    if (clipRenderFrameRef.current !== null) return;

    clipRenderFrameRef.current = window.requestAnimationFrame(() => {
      clipRenderFrameRef.current = null;
      setClips(clipsRef.current);
    });
  }

  // Ensure the latest drag position reaches React before history is recorded.
  function flushTimelineClipRender() {
    const frame = clipRenderFrameRef.current;
    if (frame === null) return;

    window.cancelAnimationFrame(frame);
    clipRenderFrameRef.current = null;
    setClips(clipsRef.current);
  }

  // Discard pending visual updates and restore the requested clip snapshot.
  function cancelTimelineClipRender(next: Clip[]) {
    const frame = clipRenderFrameRef.current;
    if (frame !== null) {
      window.cancelAnimationFrame(frame);
      clipRenderFrameRef.current = null;
    }

    clipsRef.current = next;
    setClips(next);
  }

  function handleTimelinePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const gesture = gestureRef.current;
    if (!gesture) return;

    // WSLg/Electron can report captured mouse movement as a pen pointer.
    // Accept that fallback only while the primary button remains held.
    const isPrimaryPenFallback =
      event.pointerType === "pen" && (event.buttons & 1) === 1;
    if (gesture.pointerId !== event.pointerId && !isPrimaryPenFallback) return;

    const protectedGestureIds =
      gesture.mode === "move" ||
      gesture.mode === "trim-start" ||
      gesture.mode === "trim-end"
        ? gesture.selectedClipIds ?? [gesture.clipId]
        : [gesture.clipId];
    const newlyLocked = gesture.before.find(clip =>
      protectedGestureIds.includes(clip.id) &&
      trackIsLocked(clip.track, tracks)
    );
    if (newlyLocked) {
      gestureRef.current = null;
      setSnapGuideTime(null);
      cancelTimelineClipRender(gesture.before);
      setStatus("A selected track was locked; the group gesture was cancelled.");
      return;
    }

    const deltaX = event.clientX - gesture.startX;
    const deltaY = event.clientY - gesture.startY;

    if (!gesture.didMove && Math.hypot(deltaX, deltaY) < 3) return;
    gesture.didMove = true;

    const original = gesture.original;
    const deltaSeconds = deltaX / 48;

    if (gesture.mode === "transition") {
      const transitionOriginal = gesture.beforeById.get(gesture.clipId);
      if (!transitionOriginal) return;

      const sourceIsStill =
        (!!transitionOriginal.title || assetsById.get(transitionOriginal.assetId)?.kind === "image");

      const next = applyClipTransitionDrag(
        gesture.before,
        gesture.clipId,
        transitionOriginal.crossDissolveIn ?? 0,
        deltaX,
        48,
        0.1,
        sourceIsStill,
        transitionOriginal.transitionInType ?? "cross-dissolve",
        transitionOriginal.transitionDirection ?? "left"
      );

      if (next) queueTimelineClipRender(next);
      return;
    }

    if (gesture.mode === "roll") {
      const rightOriginal = gesture.beforeById.get(gesture.rollRightClipId!);
      if (!rightOriginal) return;

      const leftAsset = assetsById.get(original.assetId);
      const rightAsset = assetsById.get(rightOriginal.assetId);
      const originalCut = original.start + original.duration;
      const snappedCut = snapTimelineTime(
        originalCut + deltaSeconds,
        original.track,
        original.id,
        rightOriginal.id
      );

      const rolled = applyRollEdit(
        gesture.before,
        original.id,
        rightOriginal.id,
        snappedCut - originalCut,
        leftAsset?.duration ?? 0,
        rightAsset?.duration ?? 0
      );

      const next = rolled ?? gesture.before;
      queueTimelineClipRender(next);
      return;
    }

    if (gesture.mode === "slip") {
      const asset = assetsById.get(original.assetId);
      const frameRate = Math.max(1, Number(settings.fps) || 30);
      const sourceDelta = snapEnabled
        ? Math.round(deltaSeconds * frameRate) / frameRate
        : deltaSeconds;

      const slipped = applySlipEdit(
        gesture.before,
        original.id,
        sourceDelta,
        asset?.duration ?? 0
      );

      const next = slipped ?? gesture.before;
      queueTimelineClipRender(next);
      return;
    }

    if (gesture.mode === "slide") {
      const leftOriginal = gesture.beforeById.get(gesture.slideLeftClipId!);
      const rightOriginal = gesture.beforeById.get(gesture.slideRightClipId!);
      if (!leftOriginal || !rightOriginal) return;

      const leftAsset = assetsById.get(leftOriginal.assetId);
      const rightAsset = assetsById.get(rightOriginal.assetId);
      const snappedStart = snapTimelineTime(
        original.start + deltaSeconds,
        original.track,
        original.id,
        leftOriginal.id,
        rightOriginal.id
      );

      const slided = applySlideEdit(
        gesture.before,
        original.id,
        snappedStart - original.start,
        leftAsset?.duration ?? 0,
        rightAsset?.duration ?? 0
      );

      const next = slided ?? gesture.before;
      queueTimelineClipRender(next);
      return;
    }

    if (gesture.mode === "move" && (gesture.selectedClipIds?.length ?? 0) > 1) {
      const ids = gesture.selectedClipIds!;
      const selected = gesture.before.filter(clip => ids.includes(clip.id));
      if (selected.length > 1) {
        const earliest = Math.min(...selected.map(clip => clip.start));
        const bounded = Math.max(-earliest, deltaSeconds);
        const snapped = snapTimelineTime(
          original.start + bounded,
          original.track,
          original.id,
          undefined,
          undefined,
          ...ids.filter(id => id !== original.id)
        );
        const delta = Math.max(-earliest, snapped - original.start);
        queueTimelineClipRender(moveClipGroup(gesture.before, ids, delta));
        return;
      }
    }

    if (
      gesture.mode === "trim-start" &&
      (gesture.selectedClipIds?.length ?? 0) > 1
    ) {
      const ids = gesture.selectedClipIds ?? [];
      const selected = gesture.before.filter(clip => ids.includes(clip.id));
      if (selected.length < 2) return;

      const snappedStart = snapTimelineTime(
        original.start + deltaSeconds,
        original.track,
        original.id,
        ...ids.filter(id => id !== original.id)
      );
      const requestedDelta = snappedStart - original.start;

      const minimumDelta = Math.max(
        ...selected.map(clip => rippleEnabled
          ? -clip.sourceStart
          : Math.max(-clip.start, -clip.sourceStart))
      );
      const maximumDelta = Math.min(
        ...selected.map(clip => {
          const nestedSequence = clip.nestedSequenceId
            ? nestedSequences.find(sequence => sequence.id === clip.nestedSequenceId)
            : undefined;
          const nestedSourceRemaining = clip.nestedSequenceId
            ? nestedSequence && Number.isFinite(nestedSequence.duration)
              ? Math.max(0, nestedSequence.duration - clip.sourceStart - 0.1)
              : 0
            : Infinity;
          return Math.min(clip.duration - 0.1, nestedSourceRemaining);
        })
      );

      if (maximumDelta < minimumDelta) {
        queueTimelineClipRender(gesture.before);
        return;
      }

      const sharedDelta = Math.max(
        minimumDelta,
        Math.min(maximumDelta, requestedDelta)
      );
      const selectedIds = new Set(selected.map(clip => clip.id));
      const epsilon = 0.0001;
      const endsByTrack = new Map<number, number[]>();

      for (const clip of selected) {
        const ends = endsByTrack.get(clip.track) ?? [];
        ends.push(clip.start + clip.duration);
        endsByTrack.set(clip.track, ends);
      }

      const uniqueEnds = (values: number[]) =>
        values
          .sort((a, b) => a - b)
          .filter((value, index, ordered) =>
            index === 0 || Math.abs(value - ordered[index - 1]) > epsilon
          );

      for (const [trackId, ends] of endsByTrack) {
        endsByTrack.set(trackId, uniqueEnds(ends));
      }
      const allEnds = uniqueEnds(
        selected.map(clip => clip.start + clip.duration)
      );

      const next = gesture.before.map(clip => {
        if (selectedIds.has(clip.id)) {
          return {
            ...clip,
            ...(!rippleEnabled
              ? { start: Math.max(0, clip.start + sharedDelta) }
              : {}),
            sourceStart: Math.max(0, clip.sourceStart + sharedDelta),
            duration: Math.max(0.1, clip.duration - sharedDelta)
          };
        }

        if (!rippleEnabled || trackIsLocked(clip.track, tracks)) return clip;

        const boundaries = rippleScope === "all"
          ? allEnds
          : endsByTrack.get(clip.track) ?? [];
        const shifts = boundaries.filter(
          end => clip.start >= end - epsilon
        ).length;

        return shifts > 0
          ? { ...clip, start: Math.max(0, clip.start - sharedDelta * shifts) }
          : clip;
      });

      queueTimelineClipRender(next);
      return;
    }

    if (
      gesture.mode === "trim-end" &&
      (gesture.selectedClipIds?.length ?? 0) > 1
    ) {
      const ids = gesture.selectedClipIds ?? [];
      const selected = gesture.before.filter(clip => ids.includes(clip.id));
      if (selected.length < 2) return;

      const originalEnd = original.start + original.duration;
      const proposedEnd = originalEnd + deltaSeconds;
      const snappedEnd = snapTimelineTime(
        proposedEnd,
        original.track,
        ids.filter(id => id !== original.id)[0],
        ids.filter(id => id !== original.id)[1],
        ...ids.filter(id => id !== original.id).slice(2)
      );
      const requestedDelta = snappedEnd - originalEnd;

      const minimumDelta = Math.max(
        ...selected.map(clip => 0.1 - clip.duration)
      );
      const maximumDelta = Math.min(
        ...selected.map(clip => {
          const asset = assetsById.get(clip.assetId);
          const nestedSequence = clip.nestedSequenceId
            ? nestedSequences.find(sequence => sequence.id === clip.nestedSequenceId)
            : undefined;
          const maximumDuration = clip.nestedSequenceId
            ? nestedSequence && Number.isFinite(nestedSequence.duration)
              ? Math.max(0.1, nestedSequence.duration - clip.sourceStart)
              : clip.duration
            : asset && asset.duration > 0
              ? Math.max(0.1, asset.duration - clip.sourceStart)
              : Infinity;
          return maximumDuration - clip.duration;
        })
      );

      if (maximumDelta < minimumDelta) {
        queueTimelineClipRender(gesture.before);
        return;
      }

      const sharedDelta = Math.max(
        minimumDelta,
        Math.min(maximumDelta, requestedDelta)
      );
      const epsilon = 0.0001;
      const selectedIds = new Set(selected.map(clip => clip.id));
      const endsByTrack = new Map<number, number[]>();

      for (const clip of selected) {
        const ends = endsByTrack.get(clip.track) ?? [];
        ends.push(clip.start + clip.duration);
        endsByTrack.set(clip.track, ends);
      }

      const uniqueEnds = (values: number[]) =>
        values
          .sort((a, b) => a - b)
          .filter((value, index, ordered) =>
            index === 0 || Math.abs(value - ordered[index - 1]) > epsilon
          );

      for (const [trackId, ends] of endsByTrack) {
        endsByTrack.set(trackId, uniqueEnds(ends));
      }
      const allEnds = uniqueEnds(
        selected.map(clip => clip.start + clip.duration)
      );

      const next = gesture.before.map(clip => {
        if (selectedIds.has(clip.id)) {
          return {
            ...clip,
            duration: Math.max(0.1, clip.duration + sharedDelta)
          };
        }

        if (!rippleEnabled || trackIsLocked(clip.track, tracks)) {
          return clip;
        }

        const boundaries = rippleScope === "all"
          ? allEnds
          : endsByTrack.get(clip.track) ?? [];
        const shifts = boundaries.filter(
          end => clip.start >= end - epsilon
        ).length;

        return shifts > 0
          ? { ...clip, start: Math.max(0, clip.start + sharedDelta * shifts) }
          : clip;
      });

      queueTimelineClipRender(next);
      return;
    }

    let updated: Clip = { ...original };

    if (gesture.mode === "volume") {
      // The envelope line maps the clip's full vertical range:
      // top = 100%, bottom = 0%.
      const volumeRangeTop = gesture.volumeLineTop + 7;
      const volumeRangeHeight = Math.max(1, gesture.volumeLineHeight - 14);
      const position = (event.clientY - volumeRangeTop) / volumeRangeHeight;
      const nextVolume = Math.max(0, Math.min(1, 1 - position));

      // Keep existing volume automation in proportion to the new clip gain.
      const oldVolume = Math.max(0, original.volume);
      const ratio = oldVolume > 0.001 ? nextVolume / oldVolume : 0;
      const keyframes = original.keyframes?.map(frame => ({
        ...frame,
        volume: oldVolume > 0.001
          ? Math.max(0, Math.min(3, frame.volume * ratio))
          : nextVolume
      }));

      updated = {
        ...original,
        volume: nextVolume,
        ...(original.keyframes ? { keyframes } : {})
      };
    } else if (gesture.mode === "move") {
      const row = document.elementFromPoint(event.clientX, event.clientY)
        ?.closest<HTMLElement>("[data-track-id]");

      const candidateTrackId = row ? Number(row.dataset.trackId) : original.track;
      const targetTrack = tracksById.get(candidateTrackId);
      const originalTrack = tracksById.get(original.track);
      const destinationId = targetTrack && targetTrack.kind === originalTrack?.kind && !targetTrack.locked
        ? candidateTrackId
        : original.track;

      updated = {
        ...original,
        start: snapTimelineTime(
          Math.max(0, original.start + deltaSeconds),
          destinationId,
          original.id
        ),
        track: destinationId
      };

      setActiveTrackId(destinationId);
    } else if (gesture.mode === "trim-start") {
      const fixedEnd = original.start + original.duration;
      const nestedSequence = original.nestedSequenceId
        ? nestedSequences.find(sequence => sequence.id === original.nestedSequenceId)
        : undefined;
      const maximumSourceAdvance = original.nestedSequenceId
        ? nestedSequence && Number.isFinite(nestedSequence.duration)
          ? Math.max(0, nestedSequence.duration - original.sourceStart - 0.1)
          : 0
        : Infinity;
      const maximumStart = Math.min(
        fixedEnd - 0.1,
        original.start + maximumSourceAdvance
      );
      const proposed = Math.max(
        0,
        Math.min(maximumStart, original.start + deltaSeconds)
      );
      const snapped = snapTimelineTime(proposed, original.track, original.id);
      const newStart = Math.max(0, Math.min(maximumStart, snapped));
      const consumed = newStart - original.start;

      updated = {
        ...original,
        start: newStart,
        sourceStart: Math.max(0, original.sourceStart + consumed),
        duration: fixedEnd - newStart
      };
    } else {
      const asset = assetsById.get(original.assetId);
      const nestedSequence = original.nestedSequenceId
        ? nestedSequences.find(sequence => sequence.id === original.nestedSequenceId)
        : undefined;
      const sourceRemaining = original.nestedSequenceId
        ? nestedSequence && Number.isFinite(nestedSequence.duration)
          ? Math.max(0.1, nestedSequence.duration - original.sourceStart)
          : original.duration
        : asset && asset.duration > 0
          ? Math.max(0.1, asset.duration - original.sourceStart)
          : Infinity;

      const proposedEnd = original.start + original.duration + deltaSeconds;
      const snappedEnd = snapTimelineTime(
        proposedEnd,
        original.track,
        original.id
      );
      const newDuration = Math.max(
        0.1,
        Math.min(sourceRemaining, snappedEnd - original.start)
      );

      updated = { ...original, duration: newDuration };
    }

    const rippleDelta = updated.duration - original.duration;
    const originalEnd = original.start + original.duration;
    const applyRipple =
      rippleEnabled &&
      gesture.mode === "trim-end" &&
      Math.abs(rippleDelta) > 0.000001;

    // Always calculate from the gesture's original snapshot. This prevents
    // repeated pointer-move events from accumulating the same ripple offset.
    const next = gesture.before.map(clip => {
      if (clip.id === original.id) return updated;

      const inScope =
        !trackIsLocked(clip.track, tracks) &&
        (rippleScope === "all" || clip.track === original.track);
      const followsOriginalEnd = clip.start >= originalEnd - 0.0001;

      if (applyRipple && inScope && followsOriginalEnd) {
        return {
          ...clip,
          start: Math.max(0, clip.start + rippleDelta)
        };
      }

      return clip;
    });

    queueTimelineClipRender(next);
  }

  function finishTimelineGesture(event: ReactPointerEvent<HTMLDivElement>) {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;

    flushTimelineClipRender();
    gestureRef.current = null;
    setSnapGuideTime(null);

    if (gesture.didMove) {
      const constrainedEditChanged =
        !["roll", "slip", "slide", "transition"].includes(gesture.mode) ||
        gesture.before.some(beforeClip => {
          const afterClip = clipsRef.current.find(
            clip => clip.id === beforeClip.id
          );
          return (
            !!afterClip &&
            (
              Math.abs(afterClip.start - beforeClip.start) > 0.000001 ||
              Math.abs(afterClip.duration - beforeClip.duration) > 0.000001 ||
              Math.abs(afterClip.sourceStart - beforeClip.sourceStart) > 0.000001
            )
          );
        });

      if (!constrainedEditChanged) return;

      recordClipHistory(gesture.before);
      suppressClipClickRef.current = true;

      const updated = clipsRef.current.find(clip => clip.id === gesture.clipId);
      if (updated) {
        setActiveTrackId(updated.track);
        if (gesture.mode === "roll") {
          setPlayhead(updated.start + updated.duration);
        } else if (gesture.mode !== "volume" && gesture.mode !== "slip") {
          setPlayhead(updated.start);
        }

        if (gesture.mode === "volume") {
          setStatus(`Audio clip volume: ${Math.round(updated.volume * 100)}%.`);
        } else if (gesture.mode === "roll") {
          setStatus("Roll edit applied. The combined duration is unchanged.");
        } else if (gesture.mode === "slip") {
          setStatus("Slip edit applied. Timeline position and duration are unchanged.");
        } else if (gesture.mode === "slide") {
          setStatus("Slide edit applied. The outer sequence boundaries are unchanged.");
        } else if (gesture.mode === "transition") {
          setStatus("Cross-dissolve duration adjusted.");
        } else if (
          (gesture.mode === "trim-start" || gesture.mode === "trim-end") &&
          rippleEnabled
        ) {
          setStatus(
            `Ripple trim applied to later clips on ` +
            `${rippleScope === "all" ? "all tracks" : "the current track"}.`
          );
        } else {
          setStatus("Timeline clip edited.");
        }
      }
      window.setTimeout(() => {
        suppressClipClickRef.current = false;
      }, 0);
    }
  }

  function cancelTimelineGesture() {
    const gesture = gestureRef.current;
    if (!gesture) return;

    gestureRef.current = null;
    setSnapGuideTime(null);
    cancelTimelineClipRender(gesture.before);
  }

  function updateRenderQueue(
    update: (items: RenderQueueItem[]) => RenderQueueItem[]
  ) {
    const next = update(renderQueueRef.current);
    renderQueueRef.current = next;
    setRenderQueue(next);
  }

  async function runRenderQueue() {
    if (renderQueueRunningRef.current) return;

    renderQueueRunningRef.current = true;
    setExporting(true);

    try {
      while (true) {
        const item = renderQueueRef.current.find(
          entry => entry.status === "queued"
        );
        if (!item) break;

        updateRenderQueue(current => current.map(entry =>
          entry.id === item.id
            ? {
                ...entry,
                status: "running",
                progress: 0,
                error: undefined,
                jobId: undefined,
                cancelRequested: false
              }
            : entry
        ));
        setExportProgress(0);
        setExportMessage(`Starting ${item.name}…`);

        try {
          const response = await fetch(`${API}/api/export`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              clips: item.clips,
              settings: item.settings
            })
          });
          const created = await response.json();
          if (!response.ok) {
            throw new Error(created.error || "Could not start export.");
          }

          updateRenderQueue(current => current.map(entry =>
            entry.id === item.id
              ? { ...entry, jobId: created.id }
              : entry
          ));

          const latest = renderQueueRef.current.find(
            entry => entry.id === item.id
          );
          if (latest?.cancelRequested) {
            const cancelResponse = await fetch(
              `${API}/api/jobs/${encodeURIComponent(created.id)}/cancel`,
              { method: "POST" }
            );
            if (!cancelResponse.ok) {
              throw new Error("Could not cancel the active export.");
            }
          }

          while (true) {
            await new Promise(resolve => window.setTimeout(resolve, 800));

            const jobResponse = await fetch(
              `${API}/api/jobs/${encodeURIComponent(created.id)}`
            );
            const job = await jobResponse.json();
            if (!jobResponse.ok) {
              throw new Error(job.error || "Export status unavailable.");
            }

            const progress = Number(job.progress) || 0;
            setExportProgress(progress);

            if (job.status === "completed") {
              updateRenderQueue(current => current.map(entry =>
                entry.id === item.id
                  ? {
                      ...entry,
                      status: "completed",
                      progress: 100,
                      download: `${API}${job.download}`,
                      error: undefined
                    }
                  : entry
              ));
              setExportMessage(`${item.name} completed.`);
              break;
            }

            if (job.status === "cancelled") {
              updateRenderQueue(current => current.map(entry =>
                entry.id === item.id
                  ? {
                      ...entry,
                      status: "cancelled",
                      error: undefined
                    }
                  : entry
              ));
              setExportMessage(`${item.name} was cancelled.`);
              break;
            }

            if (job.status === "failed") {
              throw new Error(job.error || "FFmpeg export failed.");
            }

            setExportMessage(
              job.status === "cancelling"
                ? `Cancelling ${item.name}…`
                : `Rendering ${item.name}… ${progress}%`
            );
            updateRenderQueue(current => current.map(entry =>
              entry.id === item.id
                ? { ...entry, progress }
                : entry
            ));
          }
        } catch (error) {
          const message = error instanceof Error
            ? error.message
            : "Export failed.";
          const latest = renderQueueRef.current.find(
            entry => entry.id === item.id
          );
          updateRenderQueue(current => current.map(entry =>
            entry.id === item.id
              ? {
                  ...entry,
                  status: latest?.status === "cancelling" ||
                    latest?.cancelRequested ? "cancelled" : "failed",
                  error: latest?.status === "cancelling" ||
                    latest?.cancelRequested ? undefined : message
                }
              : entry
          ));
          setExportMessage(
            latest?.status === "cancelling"
              ? `${item.name} was cancelled.`
              : `${item.name} failed: ${message}`
          );
        }
      }
    } finally {
      renderQueueRunningRef.current = false;
      setExporting(false);
      setExportProgress(0);
      if (!renderQueueRef.current.some(entry => entry.status === "queued")) {
        setExportMessage("Render queue is idle.");
      }
    }
  }

  function addExportToQueue() {
    if (editingNestedSequenceId) {
      setExportMessage("Return to the parent timeline before exporting the complete project.");
      return;
    }

    if (!clips.length) {
      setExportMessage("Add clips to the timeline before exporting.");
      return;
    }

    const exportClips = flattenNestedTimelineClips(
      clips,
      tracks,
      nestedSequences,
      { strict: true }
    );
    if (!exportClips.length) {
      setExportMessage("The current timeline contains no exportable media clips.");
      return;
    }

    const clipPayload = exportClips.map(clip => ({
      assetId: clip.assetId,
      start: clip.start,
      duration: clip.duration,
      sourceStart: clip.sourceStart,
      track: clip.track,
      volume: clip.volume,
      includeAudio: clip.includeAudio,
      role: clip.role,
      title: clip.title,
      effects: clip.effects,
      inheritedEffects: clip.inheritedEffects || [],
      effectKeyframes: clip.effectKeyframes || [],
      inheritedEffectAnimations: clip.inheritedEffectAnimations || [],
      fadeIn: clip.fadeIn ?? 0,
      fadeOut: clip.fadeOut ?? 0,
      crossDissolveIn: clip.crossDissolveIn ?? 0,
      transitionInType: clip.transitionInType ?? "cross-dissolve",
      transitionDirection: clip.transitionDirection ?? "left",
      transitionOutType: clip.transitionOutType,
      transitionOutDuration: clip.transitionOutDuration ?? 0,
      inheritedCrossDissolves: clip.inheritedCrossDissolves || [],
      inheritedClipTransitions: clip.inheritedClipTransitions || [],
      keyframes: clip.keyframes || [],
      inheritedAnimations: clip.inheritedAnimations || [],
      inheritedVolumeScale: clip.inheritedVolumeScale ?? 1
    }));

    const savedName = savedExportPresets.find(
      item => item.id === selectedSavedPresetId
    )?.name;
    const name = savedName
      ? `${savedName} · ${settings.width}×${settings.height}`
      : `${settings.width}×${settings.height} · ${settings.fps} fps · ${settings.codec.toUpperCase()}`;

    const snapshot = createRenderSnapshot(clipPayload, settings);
    const item: RenderQueueItem = {
      id: uid(),
      name,
      ...snapshot,
      status: "queued",
      progress: 0
    };

    updateRenderQueue(current => [...current, item]);
    setExportMessage(`Added ${item.name} to the render queue.`);
    void runRenderQueue();
  }

  async function cancelRenderQueueItem(itemId: string) {
    const item = renderQueueRef.current.find(entry => entry.id === itemId);
    if (!item) return;

    if (item.status === "queued") {
      updateRenderQueue(current => current.map(entry =>
        entry.id === itemId
          ? { ...entry, status: "cancelled" }
          : entry
      ));
      return;
    }

    if (item.status !== "running" && item.status !== "cancelling") return;

    updateRenderQueue(current => current.map(entry =>
      entry.id === itemId
        ? { ...entry, status: "cancelling", cancelRequested: true }
        : entry
    ));

    if (item.jobId) {
      try {
        const response = await fetch(
          `${API}/api/jobs/${encodeURIComponent(item.jobId)}/cancel`,
          { method: "POST" }
        );
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || "Could not cancel export.");
        }
      } catch (error) {
        setExportMessage(
          error instanceof Error ? error.message : "Could not cancel export."
        );
      }
    }
  }

  function retryRenderQueueItem(itemId: string) {
    updateRenderQueue(current => current.map(entry =>
      entry.id === itemId
        ? {
            ...entry,
            status: "queued",
            progress: 0,
            jobId: undefined,
            download: undefined,
            error: undefined,
            cancelRequested: false
          }
        : entry
    ));
    void runRenderQueue();
  }

  function removeRenderQueueItem(itemId: string) {
    const item = renderQueueRef.current.find(entry => entry.id === itemId);
    if (!item || ["running", "cancelling"].includes(item.status)) return;
    updateRenderQueue(current => current.filter(entry => entry.id !== itemId));
  }

  function clearFinishedRenderQueue() {
    updateRenderQueue(current => current.filter(entry =>
      !["completed", "failed", "cancelled"].includes(entry.status)
    ));
  }

  function seekFromRuler(event: ReactPointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const scale = Number(
      event.currentTarget.closest(".app-shell")?.getAttribute("data-ui-scale")
    ) || 1;

    const localX = (event.clientX - bounds.left) / scale;
    const seconds = (localX - 112) / 48;

    setPlaying(false);
    setPlayhead(Math.max(0, Math.min(totalDuration, seconds)));
  }

  function handleDrop(event: DragEvent) {
    event.preventDefault();
    const files = event.dataTransfer.files;
    if (files.length) {
      void importFiles(files);
      return;
    }

    const assetId = event.dataTransfer.getData("application/x-katz-studio-asset");
    const asset = assets.find(item => item.id === assetId);
    if (asset) addToTimeline(asset);
  }

  return (
    <div
      className="video-studio"
      onDragOver={event => event.preventDefault()}
      onDrop={handleDrop}
    >
      <header className="vs-toolbar">
        <div className="vs-brand">
          <Film size={21} />
          <div>
            <strong>Video Studio</strong>
            <span>Local multitrack editor</span>
          </div>
        </div>

        <div className="vs-toolbar-actions">
          <div className="vs-project-actions">
            <button
              type="button"
              className="vs-button"
              title="Create a new local project"
              onClick={() => void newLocalProject()}
            >
              <Plus size={14}/> New
            </button>

            <select
              aria-label="Open local project"
              defaultValue=""
              title="Open a saved local project"
              onChange={event => {
                const id = event.currentTarget.value;
                event.currentTarget.value = "";
                if (id) void openLocalProject(id);
              }}
            >
              <option value="">Open project…</option>
              {projectList.map(project => (
                <option key={project.id} value={project.id}>
                  {project.name} · {project.clipCount} clips
                </option>
              ))}
            </select>

            <button
              type="button"
              className="vs-button"
              title="Save current project locally"
              onClick={() => void saveProject(false)}
              disabled={!projectReady}
            >
              <Save size={14}/> Save
            </button>

            <button
              type="button"
              className="vs-button"
              title="Save as a new local project"
              onClick={() => void saveProject(true)}
              disabled={!projectReady}
            >
              Save As
            </button>

            <button
              type="button"
              className="vs-button"
              title="View saved project versions"
              aria-expanded={showProjectHistory}
              onClick={() => void loadProjectVersions()}
              disabled={!projectReady}
            >
              History
            </button>

            <span className="vs-project-save-state" title={projectName}>
              {projectName} · {projectSaveState}
            </span>

            {showProjectHistory && (
              <div className="vs-project-history" role="dialog" aria-label="Project version history">
                <div className="vs-project-history-heading">
                  <strong>Saved versions</strong>
                  <button
                    type="button"
                    className="vs-button"
                    onClick={() => setShowProjectHistory(false)}
                  >
                    Close
                  </button>
                </div>

                {projectVersions.length === 0 ? (
                  <p className="vs-project-history-empty">
                    No previous saved versions yet. Make changes and use Save to create a version.
                  </p>
                ) : (
                  <div className="vs-project-version-list">
                    {projectVersions.map(version => (
                      <div className="vs-project-version" key={version.file}>
                        <div className="vs-project-version-info">
                          <strong>{new Date(version.updatedAt).toLocaleString()}</strong>
                          <span>{version.name} · {version.clipCount} clips</span>
                        </div>
                        <button
                          type="button"
                          className="vs-button"
                          onClick={() => void restoreProjectVersion(version.file)}
                        >
                          Restore
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <span className={`vs-connection ${health?.ok ? "online" : "offline"}`}>
            <span /> {health?.ok ? "FFmpeg connected" : "Service offline"}
          </span>
          <button
            className="vs-button"
            onClick={addTitleClip}
            title="Add an editable text title at the playhead"
          >
            <Type size={16}/>
            Title
          </button>
          <button className="vs-button" onClick={() => fileInput.current?.click()} disabled={busy}>
            {busy ? <Loader2 className="vs-spin" size={16} /> : <Upload size={16} />}
            Import media
          </button>
          <button
            className="vs-button vs-primary"
            onClick={addExportToQueue}
            disabled={!clips.length || !!editingNestedSequenceId}
          >
            <Download size={16} />
            Queue export
          </button>
          <input
            ref={fileInput}
            type="file"
            multiple
            accept="video/*,audio/*,image/*,.mkv,.mov,.flac,.wav,.mp3,.m4a,.aac,.webm,.ogg,.opus"
            hidden
            onChange={event => {
              if (event.currentTarget.files) void importFiles(event.currentTarget.files);
              event.currentTarget.value = "";
            }}
          />
          <input
            ref={relinkFileInput}
            type="file"
            accept="video/*,audio/*,image/*,.mkv,.mov,.flac,.wav,.mp3,.m4a,.aac,.webm,.ogg,.opus"
            hidden
            onChange={event => {
              const file = event.currentTarget.files?.[0];
              const targetId = relinkTargetId;
              if (file && targetId) void relinkMedia(targetId, file);
              event.currentTarget.value = "";
            }}
          />
        </div>
      </header>

      <div className="vs-statusbar">
        <span>{status}</span>
        <span>
          H.264 NVENC: {health?.hardware.h264 ? "Available" : "Unavailable"}
          {" · "}
          HEVC NVENC: {health?.hardware.hevc ? "Available" : "Unavailable"}
        </span>
      </div>

      <div className="vs-layout">
        <aside className="vs-library">
          <div className="vs-panel-heading">
            <span><FolderOpen size={15} /> Media library</span>
            <div style={{ display: "flex", gap: 3 }}>
              <button
                type="button"
                title="Refresh media library"
                aria-label="Refresh media library"
                onClick={() => setLibraryRefreshKey(value => value + 1)}
              >
                <RefreshCw size={15}/>
              </button>
              <button
                type="button"
                title="Import media"
                aria-label="Import media"
                onClick={() => fileInput.current?.click()}
              >
                <Plus size={16}/>
              </button>
            </div>
          </div>
          <div className="vs-library-hint">Video, audio and image files · Drag onto the timeline or use Add.</div>

          {assets.length > 0 && (
            <div className="vs-library-tools">
              <input
                className="vs-media-search"
                type="search"
                placeholder="Search name, type or format…"
                aria-label="Search media library"
                value={mediaSearch}
                onChange={event => setMediaSearch(event.target.value)}
              />

              <div className="vs-media-controls">
                <select
                  className="vs-media-sort"
                  aria-label="Sort media"
                  value={mediaSort}
                  onChange={event => setMediaSort(event.target.value as MediaSort)}
                >
                  <option value="name">Name · A to Z</option>
                  <option value="size">Largest file</option>
                  <option value="duration">Longest duration</option>
                  <option value="kind">Media type</option>
                </select>
                <button
                  type="button"
                  className="vs-select-visible"
                  disabled={filteredAssets.length === 0 || busy}
                  onClick={toggleVisibleMediaSelection}
                >
                  {allVisibleMediaSelected ? "Deselect visible" : "Select visible"}
                </button>
              </div>

              {selectedMediaIds.length > 0 && (
                <div className="vs-media-bulkbar">
                  <span>{selectedMediaIds.length} selected</span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setSelectedMediaIds([])}
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    className="vs-bulk-remove"
                    disabled={busy}
                    onClick={() => void removeSelectedMedia()}
                  >
                    <Trash2 size={13} />
                    Remove selected
                  </button>
                </div>
              )}

              <div className="vs-media-summary">
                <span>Showing {filteredAssets.length} of {assets.length}</span>
                <span>{sizeLabel(totalStorageBytes)} managed locally</span>
              </div>
            </div>
          )}

          {missingProjectAssets.length > 0 && (
            <div className="vs-missing-media">
              <strong>Missing media ({missingProjectAssets.length})</strong>
              <span>Reconnect the original file or choose a replacement. Timeline edits stay intact.</span>
              {missingProjectAssets.map(item => (
                <div className="vs-missing-media-item" key={item.id}>
                  <div className="vs-missing-media-info">
                    <b title={item.name}>{item.name}</b>
                    <small>{item.kind ? item.kind.toUpperCase() : "MEDIA"} · Unavailable</small>
                  </div>
                  <button
                    type="button"
                    className="vs-button"
                    disabled={busy}
                    onClick={() => {
                      setRelinkTargetId(item.id);
                      relinkFileInput.current?.click();
                    }}
                  >
                    Relink
                  </button>
                </div>
              ))}
            </div>
          )}

          {assets.length === 0 ? (
            <button className="vs-empty-library" onClick={() => fileInput.current?.click()}>
              <Upload size={25}/>
              <strong>Import your media</strong>
              <span>MP4, MOV, MKV, MP3, WAV, PNG, JPG and more</span>
            </button>
          ) : (
            <div className="vs-media-list">
              {filteredAssets.length === 0 ? (
                <div className="vs-media-empty-filter">
                  No media matches this search.
                </div>
              ) : filteredAssets.map(asset => (
                <div
                  key={asset.id}
                  className={`vs-media-item ${selectedAssetId === asset.id ? "selected" : ""} ${selectedMediaIds.includes(asset.id) ? "bulk-selected" : ""}`}
                  draggable
                  onDragStart={event => event.dataTransfer.setData("application/x-katz-studio-asset", asset.id)}
                  onClick={() => setSelectedAssetId(asset.id)}
                  onDoubleClick={() => addToTimeline(asset)}
                >
                  <label
                    className="vs-media-select"
                    title="Select for bulk actions"
                    onClick={event => event.stopPropagation()}
                  >
                    <input
                      type="checkbox"
                      checked={selectedMediaIds.includes(asset.id)}
                      disabled={busy}
                      aria-label={`Select ${asset.name}`}
                      onChange={() => toggleMediaSelection(asset.id)}
                    />
                  </label>
                  <div className={`vs-media-icon ${asset.kind}`}>
                    <MediaIcon kind={asset.kind}/>
                  </div>
                  <div className="vs-media-info">
                    <strong title={asset.name}>{asset.name}</strong>
                    <span>
                      {asset.kind.toUpperCase()} · {asset.duration ? timeLabel(asset.duration) : "Duration unknown"}
                    </span>
                    <span>{sizeLabel(asset.size)}{asset.width ? ` · ${asset.width}×${asset.height}` : ""}</span>
                  </div>
                  {asset.kind === "video" && (
                    <button
                      type="button"
                      className="vs-proxy-button"
                      title="Generate a smaller H.264 preview copy"
                      aria-label={`Generate preview proxy for ${asset.name}`}
                      disabled={
                        busy ||
                        asset.proxyStatus === "ready" ||
                        proxyGeneratingIds.includes(asset.id)
                      }
                      onClick={event => {
                        event.stopPropagation();
                        void generateProxy(asset);
                      }}
                    >
                      {asset.proxyStatus === "ready"
                        ? "Proxy ready"
                        : proxyGeneratingIds.includes(asset.id)
                          ? `${Math.round(asset.proxyProgress ?? 0)}%`
                          : asset.proxyStatus === "generating"
                            ? "Resume proxy"
                            : "Make proxy"}
                    </button>
                  )}
                  <button
                    className="vs-remove-media"
                    title={`Remove ${asset.name} from local media storage`}
                    aria-label={`Remove ${asset.name}`}
                    disabled={busy}
                    onClick={event => {
                      event.stopPropagation();
                      void removeMedia(asset.id);
                    }}
                  ><Trash2 size={14}/></button>
                  <button
                    className="vs-add-media"
                    title="Add to timeline"
                    aria-label={`Add ${asset.name} to timeline`}
                    onClick={event => { event.stopPropagation(); addToTimeline(asset); }}
                  ><Plus size={16}/></button>
                </div>
              ))}
            </div>
          )}
          <div className="vs-library-footer">{assets.length} media item(s) · {sizeLabel(totalStorageBytes)} managed locally</div>
        </aside>

        <section ref={editAreaRef} className={`vs-edit-area${previewMaximized ? " vs-preview-maximized" : ""}`}>
          <div className="vs-preview-panel">
            <div className="vs-panel-heading vs-preview-heading">
              <span>Preview</span>
              <div className="vs-preview-heading-tools">
                <span className="vs-timecode">{timeLabel(playhead)}</span>
                <div className="vs-preview-zoom-controls">
                  <button
                    type="button"
                    title="Zoom out"
                    aria-label="Zoom out"
                    disabled={previewZoom <= 25}
                    onClick={() => setPreviewZoom(value => Math.max(25, value - 25))}
                  >
                    <ZoomOut size={14}/>
                  </button>
                  <input
                    className="vs-preview-zoom-slider"
                    type="range"
                    min="25"
                    max="200"
                    step="25"
                    value={previewZoom}
                    aria-label="Preview zoom"
                    aria-valuetext={`${previewZoom}%`}
                    onChange={event => setPreviewZoom(Number(event.target.value))}
                  />
                  <span className="vs-preview-zoom-value">{previewZoom}%</span>
                  <button
                    type="button"
                    title="Zoom in"
                    aria-label="Zoom in"
                    disabled={previewZoom >= 200}
                    onClick={() => setPreviewZoom(value => Math.min(200, value + 25))}
                  >
                    <ZoomIn size={14}/>
                  </button>
                  <button
                    type="button"
                    className="vs-preview-fit-button"
                    title="Fit preview to panel"
                    onClick={() => setPreviewZoom(100)}
                  >
                    Fit
                  </button>
                </div>
                <button
                  type="button"
                  className="vs-preview-maximize-button"
                  title={previewMaximized ? "Restore editing layout (Esc)" : "Maximize preview"}
                  aria-label={previewMaximized ? "Restore editing layout" : "Maximize preview"}
                  aria-pressed={previewMaximized}
                  onClick={() => setPreviewMaximized(value => !value)}
                >
                  {previewMaximized
                    ? <Minimize2 size={15}/>
                    : <Maximize2 size={15}/>}
                </button>
              </div>
            </div>
            <div className="vs-preview-stage" ref={previewStageRef}>
              <svg className="vs-color-filter-defs" aria-hidden="true" focusable="false">
                <defs>
                  {previewColorFilterClips.map(clip => {
                    const localTime = Math.max(
                      0,
                      Math.min(clip.duration, playhead - clip.start)
                    );
                    return (
                      <filter
                        key={clip.id}
                        id={colorFilterId(clip.id)}
                        colorInterpolationFilters="sRGB"
                        x="-15%"
                        y="-15%"
                        width="130%"
                        height="130%"
                      >
                        <feColorMatrix
                          type="matrix"
                          values={clipColorMatrix(clip, localTime)}
                        />
                      </filter>
                    );
                  })}
                </defs>
              </svg>
              <div
                className="vs-preview-zoom-viewport"
                style={{ transform: `scale(${previewZoom / 100})` }}
              >
              {!health?.ok ? (
                <div className="vs-preview-empty">
                  <Film size={35}/>
                  <strong>Video service not connected</strong>
                  <span>Start the FFmpeg service in Terminal 1.</span>
                </div>
              ) : activeNestedPreviewSequence && !activeVisual && !activeAudio ? (
                <div className="vs-preview-empty">
                  <Film size={35}/>
                  <strong>{activeNestedPreviewSequence.name}</strong>
                  <span>No child media is active at this playhead position, or this nested clip uses an effect or trim that is not supported in preview yet.</span>
                </div>
              ) : activeVisualClips.length > 0 ? (
                <div className="vs-preview-composite">
                  {activeVisualClips.map((clip, index) => {
                    const layerAsset = assetsById.get(clip.assetId);
                    if (!clip.title && (
                      !layerAsset ||
                      (layerAsset.kind !== "video" && layerAsset.kind !== "image")
                    )) return null;

                    const localTime = Math.max(
                      0,
                      Math.min(clip.duration, playhead - clip.start)
                    );
                    const animation = evaluateClipAnimation(clip, localTime);

                    const layerStyle = {
                      zIndex: index + 1,
                      transform: `translate(${animation.x}%, ${animation.y}%) scale(${animation.scale})`,
                      opacity: animation.opacity,
                      filter: `${clipEffectsCss(clip, localTime)} url(#${colorFilterId(clip.id)})`,
                      clipPath: animation.clipPath,
                      transformOrigin: "center center" as const
                    };

                    if (clip.title) {
                      const title = clip.title;
                      return (
                        <div
                          key={clip.id}
                          className="vs-title-layer"
                          style={{
                            ...layerStyle,
                            justifyContent: title.align === "left"
                              ? "flex-start"
                              : title.align === "right" ? "flex-end" : "center",
                            alignItems: title.verticalAlign === "top"
                              ? "flex-start"
                              : title.verticalAlign === "bottom" ? "flex-end" : "center"
                          }}
                        >
                          <div
                            className="vs-title-text"
                            style={{
                              color: title.color,
                              fontFamily: title.fontFamily,
                              fontSize: `${Math.max(14, title.fontSize * 4.2)}px`,
                              textAlign: title.align,
                              backgroundColor: title.backgroundEnabled
                                ? title.backgroundColor
                                : "transparent"
                            }}
                          >
                            {title.text}
                          </div>
                        </div>
                      );
                    }

                    if (!layerAsset) return null;

                    return layerAsset.kind === "video" ? (
                      <video
                        key={clip.id}
                        ref={getVideoPreviewRef(clip.id)}
                        src={assetUrl(layerAsset, true)}
                        style={layerStyle}
                        data-scope-color-matrix={clipColorMatrix(clip, localTime)}
                        muted
                        playsInline
                        preload="auto"
                        onPlay={() => setPlaying(true)}
                      />
                    ) : (
                      <img
                        key={clip.id}
                        src={assetUrl(layerAsset)}
                        alt={layerAsset.name}
                        style={layerStyle}
                        data-scope-color-matrix={clipColorMatrix(clip, localTime)}
                      />
                    );
                  })}
                </div>
              ) : previewAsset?.kind === "video" ? (
                <video
                  ref={videoPreviewRef}
                  key={previewAsset.id}
                  src={assetUrl(previewAsset, true)}
                  style={{
                    transform: `translate(${previewAnimation.x}%, ${previewAnimation.y}%) scale(${previewAnimation.scale})`,
                    opacity: previewAnimation.opacity,
                    filter: previewClip
                      ? `${clipEffectsCss(previewClip, playhead - previewClip.start)} url(#${colorFilterId(previewClip.id)})`
                      : "none",
                    transformOrigin: "center center"
                  }}
                  data-scope-color-matrix={
                    previewClip
                      ? clipColorMatrix(previewClip, playhead - previewClip.start)
                      : undefined
                  }
                  muted
                  playsInline
                  preload="auto"
                  onPlay={() => setPlaying(true)}
                />
              ) : previewAsset?.kind === "image" ? (
                <img
                  src={assetUrl(previewAsset)}
                  alt={previewAsset.name}
                  style={{
                    transform: `translate(${previewAnimation.x}%, ${previewAnimation.y}%) scale(${previewAnimation.scale})`,
                    opacity: previewAnimation.opacity,
                    filter: previewClip
                      ? `${clipEffectsCss(previewClip, playhead - previewClip.start)} url(#${colorFilterId(previewClip.id)})`
                      : "none",
                    transformOrigin: "center center"
                  }}
                  data-scope-color-matrix={
                    previewClip
                      ? clipColorMatrix(previewClip, playhead - previewClip.start)
                      : undefined
                  }
                />
              ) : previewAsset?.kind === "audio" ? (
                <div className="vs-audio-preview">
                  <Music size={42}/>
                  <strong>{previewAsset.name}</strong>
                                    <audio
                    ref={audioPreviewRef}
                    key={previewAsset.id}
                    src={assetUrl(previewAsset)}
                    controls={!activeAudio}
                    preload="auto"
                  />
                </div>
              ) : (
                <div className="vs-preview-empty">
                  <Film size={35}/>
                  <strong>Your video preview</strong>
                  <span>Import media and add it to the timeline.</span>
                </div>
              )}
              {activeAudioAsset && previewAsset?.kind !== "audio" && (
                <audio
                  ref={audioPreviewRef}
                  key={activeAudioAsset.id}
                  src={assetUrl(activeAudioAsset)}
                  preload="auto"
                  style={{ display: "none" }}
                />
              )}
              </div>
            </div>
            <VideoScopes
              stageRef={previewStageRef}
              playing={playing}
              visibility={scopeVisibility}
              onVisibilityChange={setScopeVisibility}
            />
            <div className="vs-play-controls">
              <button onClick={() => setPlayhead(0)} title="Go to start"><RefreshCw size={15}/></button>
              <button onClick={() => setPlaying(value => !value)} title={playing ? "Pause timeline" : "Play timeline"}>
                {playing ? <Pause size={17}/> : <Play size={17}/>}
              </button>
              <span>{timeLabel(playhead)} / {timeLabel(totalDuration)}</span>
              <input
                type="range"
                min="0"
                max={totalDuration}
                step="0.05"
                value={Math.min(playhead, totalDuration)}
                onChange={event => { setPlaying(false); setPlayhead(Number(event.target.value)); }}
              />
              <label className="vs-master-volume" title="Preview volume">
                <Volume2 size={15}/>
                <input
                  aria-label="Master preview volume"
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={previewVolume}
                  onChange={event => setPreviewVolume(Number(event.target.value))}
                />
                <span>{Math.round(previewVolume * 100)}%</span>
              </label>
            </div>
            <div className="vs-preview-note">Preview displays the selected visual clip. The export renderer composites the timeline.</div>
          </div>

          <div
            className="vs-timeline-resize-handle"
            role="separator"
            aria-label="Resize preview and timeline panels"
            title="Drag to resize the preview and timeline"
            aria-orientation="horizontal"
            aria-valuemin={190}
            aria-valuenow={timelineHeight}
            aria-valuetext={`${timelineHeight} pixels`}
            tabIndex={0}
            onPointerDown={beginTimelineResize}
            onPointerMove={updateTimelineResize}
            onPointerUp={endTimelineResize}
            onPointerCancel={endTimelineResize}
            onKeyDown={event => {
              const delta =
                event.key === "ArrowUp" ? 24 :
                event.key === "ArrowDown" ? -24 : 0;

              if (delta === 0) return;

              event.preventDefault();

              const availableHeight =
                event.currentTarget.parentElement?.clientHeight ?? window.innerHeight;
              const maxHeight = Math.max(190, availableHeight - 188);

              setTimelineHeight(current =>
                Math.min(maxHeight, Math.max(190, current + delta))
              );
            }}
          />

          <div
            className="vs-timeline-panel"
            style={{ flex: `0 0 ${timelineHeight}px` }}
          >
            <div className="vs-panel-heading">
              <span>{editingNestedSequenceId
                ? `Nested: ${nestedSequences.find(sequence => sequence.id === editingNestedSequenceId)?.name ?? "Sequence"}`
                : "Timeline"}</span>
              <div className="vs-timeline-actions">
                <button
                  type="button"
                  className={`vs-edit-mode-toggle ${timelineEditMode === "select" ? "active" : ""}`}
                  aria-pressed={timelineEditMode === "select"}
                  onClick={() => setTimelineEditMode("select")}
                  title="Select · Drag clips to move them normally"
                >
                  Select
                </button>
                <button
                  type="button"
                  className={`vs-edit-mode-toggle ${timelineEditMode === "slip" ? "active" : ""}`}
                  aria-pressed={timelineEditMode === "slip"}
                  onClick={() => setTimelineEditMode("slip")}
                  title="Slip Edit · Change the source footage inside a clip without moving or resizing it"
                >
                  Slip
                </button>
                <button
                  type="button"
                  className={`vs-edit-mode-toggle ${timelineEditMode === "slide" ? "active" : ""}`}
                  aria-pressed={timelineEditMode === "slide"}
                  onClick={() => setTimelineEditMode("slide")}
                  title="Slide Edit · Move a clip between contiguous neighbors while preserving the outer boundaries"
                >
                  Slide
                </button>
                <button
                  type="button"
                  className={`vs-snap-toggle ${snapEnabled ? "active" : ""}`}
                  aria-pressed={snapEnabled}
                  onClick={() => setSnapEnabled(value => !value)}
                  title={`Timeline snapping ${snapEnabled ? "on" : "off"} · Shortcut: N`}
                >
                  Snap {snapEnabled ? "On" : "Off"}
                </button>
                <button
                  type="button"
                  className={`vs-ripple-toggle ${rippleEnabled ? "active" : ""}`}
                  aria-pressed={rippleEnabled}
                  onClick={() => setRippleEnabled(value => !value)}
                  title={`Ripple trim ${rippleEnabled ? "on" : "off"} · Shortcut: R`}
                >
                  Ripple Trim {rippleEnabled ? "On" : "Off"}
                </button>
                <select
                  className="vs-ripple-scope"
                  aria-label="Ripple editing scope"
                  title="Choose which tracks ripple edits affect"
                  value={rippleScope}
                  onChange={event => setRippleScope(event.target.value as RippleScope)}
                >
                  <option value="track">Current Track</option>
                  <option value="all">All Tracks</option>
                </select>
                <button
                  type="button"
                  className="vs-ripple-delete"
                  disabled={!selectedClip || selectedClipLocked}
                  onClick={rippleDeleteSelectedClip}
                  title="Delete selected clip and close the gap · Shift+Delete"
                >
                  <Trash2 size={14}/> Ripple Delete
                </button>
                <button
                  type="button"
                  className="vs-marker-action"
                  disabled={markers.length === 0}
                  onClick={() => navigateTimelineMarker(-1)}
                  title="Go to previous marker"
                >
                  Prev
                </button>
                <button
                  type="button"
                  className="vs-marker-action"
                  disabled={markers.length === 0}
                  onClick={() => navigateTimelineMarker(1)}
                  title="Go to next marker"
                >
                  Next
                </button>
                <button
                  type="button"
                  className="vs-marker-action"
                  onClick={addTimelineMarker}
                  title="Add a marker at the playhead"
                >
                  <Flag size={13}/> Marker
                </button>
                <button
                  type="button"
                  className="vs-marker-action"
                  disabled={!selectedTimelineMarker}
                  onClick={renameSelectedTimelineMarker}
                  title="Rename selected marker"
                >
                  Rename
                </button>
                <select
                  className="vs-marker-color"
                  aria-label="Selected marker colour"
                  title="Change selected marker colour"
                  value={selectedTimelineMarker?.color || ""}
                  disabled={!selectedTimelineMarker}
                  onChange={event => changeSelectedTimelineMarkerColor(event.target.value)}
                >
                  <option value="">Colour</option>
                  {TIMELINE_MARKER_COLORS.map(color => (
                    <option key={color.value} value={color.value}>{color.name}</option>
                  ))}
                </select>
                <button
                  type="button"
                  className="vs-marker-action"
                  disabled={!selectedTimelineMarker}
                  onClick={deleteSelectedTimelineMarker}
                  title="Remove selected marker"
                >
                  Remove
                </button>
                <button type="button" onClick={() => createTrack("visual")} title="Add visual track">
                  <Plus size={14}/> Visual
                </button>
                <button type="button" onClick={() => createTrack("audio")} title="Add audio track">
                  <Plus size={14}/> Audio
                </button>
                <button
                  type="button"
                  disabled={selectedTimelineClips.length < 2 || selectedTimelineClipsLocked}
                  onClick={groupSelectedClips}
                  title="Group selected clips"
                >
                  Group
                </button>
                <button
                  type="button"
                  disabled={!selectedTimelineHasGroup || selectedTimelineClipsLocked}
                  onClick={ungroupSelectedClips}
                  title="Ungroup selected clips"
                >
                  Ungroup
                </button>
                <button
                  type="button"
                  disabled={!!editingNestedSequenceId || selectedTimelineClips.length < 2 || selectedTimelineClipsLocked}
                  onClick={createNestedSequence}
                  title="Replace the selected clips with one editable nested sequence"
                >
                  Make Nested
                </button>
                <button
                  type="button"
                  disabled={!!editingNestedSequenceId || !selectedClip?.nestedSequenceId}
                  onClick={() => {
                    if (selectedClip?.nestedSequenceId) {
                      openNestedSequence(selectedClip.nestedSequenceId);
                    }
                  }}
                  title="Open the selected nested sequence for editing"
                >
                  Open Nested
                </button>
                <button
                  type="button"
                  disabled={!editingNestedSequenceId}
                  onClick={returnToParentSequence}
                  title="Save nested edits and return to the parent timeline"
                >
                  Return to Parent
                </button>
                <button disabled={!selectedClip || selectedClipLocked} onClick={splitSelectedClip} title="Split selected clip at playhead · S"><Scissors size={15}/> Split</button>
                <button
                  type="button"
                  disabled={!selectedClip}
                  onClick={copySelectedClip}
                  title="Copy selected clip · Ctrl/Cmd+C"
                >
                  <Copy size={15}/> Copy
                </button>
                <button
                  type="button"
                  disabled={!selectedClip || selectedTimelineClipsLocked}
                  onClick={cutSelectedClip}
                  title="Cut selected clips · Ctrl/Cmd+X"
                >
                  <Scissors size={15}/> Cut
                </button>
                <button
                  type="button"
                  disabled={!selectedClip || selectedTimelineClipsLocked}
                  onClick={deleteSelectedClip}
                  title="Delete selected clips · Delete/Backspace"
                >
                  <Trash2 size={15}/> Delete
                </button>
                <button
                  type="button"
                  disabled={!hasCopiedClip}
                  onClick={pasteCopiedClip}
                  title="Paste copied clip · Ctrl/Cmd+V"
                >
                  <Plus size={15}/> Paste
                </button>
                <button disabled={!selectedClip || selectedClipLocked} onClick={deleteSelectedClip} title="Delete selected clip · Delete"><Trash2 size={15}/></button>
              </div>
            </div>

            <div
              className="vs-timeline-scroll"
              onPointerMove={handleTimelinePointerMove}
              onPointerUp={finishTimelineGesture}
              onPointerCancel={cancelTimelineGesture}
            >
              <div className="vs-timeline-canvas" style={{ width: timelineWidth }}>
                <div
                  className="vs-ruler"
                  onPointerDown={event => {
                    if (event.button !== 0) return;
                    playheadScrubRef.current = true;
                    event.currentTarget.setPointerCapture(event.pointerId);
                    seekFromRuler(event);
                  }}
                  onPointerMove={event => {
                    if (playheadScrubRef.current) seekFromRuler(event);
                  }}
                  onPointerUp={event => {
                    playheadScrubRef.current = false;
                    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                      event.currentTarget.releasePointerCapture(event.pointerId);
                    }
                  }}
                  onPointerCancel={() => {
                    playheadScrubRef.current = false;
                  }}
                >
                  {ticks.map(tick => (
                    <div key={tick} className="vs-tick" style={{ left: 112 + tick * 48 }}>
                      <span>{timeLabel(tick).slice(0, 5)}</span>
                    </div>
                  ))}
                  {markers.map(marker => (
                    <button
                      key={marker.id}
                      type="button"
                      className={`vs-ruler-marker ${selectedMarkerId === marker.id ? "selected" : ""}`}
                      style={{
                        left: 112 + marker.time * 48,
                        borderLeftColor: marker.color
                      }}
                      title={`${marker.name} · ${timeLabel(marker.time)}`}
                      aria-label={`Go to marker ${marker.name} at ${timeLabel(marker.time)}`}
                      onPointerDown={event => event.stopPropagation()}
                      onClick={event => {
                        event.stopPropagation();
                        setPlaying(false);
                        setSelectedMarkerId(marker.id);
                        setPlayhead(marker.time);
                        setStatus(`Selected marker "${marker.name}".`);
                      }}
                    >
                      <span style={{ backgroundColor: marker.color }}/>
                    </button>
                  ))}
                  <div className="vs-playhead" style={{ left: 112 + playhead * 48 }}/>
                </div>

{timelineRows}
                {snapGuideTime !== null && (
                  <div
                    className="vs-timeline-snap-guide"
                    style={{ left: 112 + snapGuideTime * 48 }}
                    aria-hidden="true"
                  />
                )}
                <div className="vs-ruler-playhead" style={{ left: 112 + playhead * 48 }}/>
              </div>
            </div>
            <div className="vs-timeline-footer">
              <span>Drag the audio envelope line up/down for volume · Drag clips to move · Drag edges to trim · Click ruler to seek</span>
              <span>{clips.length} clip(s)</span>
            </div>
          </div>
        </section>

        <aside className="vs-inspector">
          <div className="vs-panel-heading">Clip inspector</div>
          {selectedClip && selectedClipAsset ? (
            <div className="vs-inspector-content">
              <div className="vs-inspector-name">
                {selectedClip.title ? <Type size={16}/> : <MediaIcon kind={selectedClipAsset.kind}/>}
                <strong title={selectedClipAsset.name}>{selectedClipAsset.name}</strong>
              </div>

              <label>Track
                <select
                  disabled={selectedClipLocked}
                  value={selectedClip.track}
                  onChange={event => {
                    const nextTrack = Number(event.currentTarget.value);
                    updateClip(selectedClip.id, { track: nextTrack });
                    setActiveTrackId(nextTrack);
                  }}
                >
                  {tracks
                    .filter(track =>
                      track.kind === (selectedClip.role === "audio" || selectedClipAsset.kind === "audio" ? "audio" : "visual") &&
                      (!track.locked || track.id === selectedClip.track)
                    )
                    .map(track => (
                      <option key={track.id} value={track.id}>{track.name}</option>
                    ))}
                </select>
              </label>
              <label>Timeline position (seconds)
                <input type="number" min="0" step="0.1" disabled={selectedClipLocked} value={selectedClip.start}
                  onChange={event => updateClip(selectedClip.id, { start: Math.max(0, Number(event.target.value) || 0) })}/>
              </label>
              <label>Clip duration (seconds)
                <input type="number" min="0.1" step="0.1" disabled={selectedClipLocked} value={selectedClip.duration}
                  onChange={event => updateClip(selectedClip.id, { duration: Math.max(0.1, Number(event.target.value) || 0.1) })}/>
              </label>
              {selectedClip.title && (
                <div className="vs-title-inspector">
                  <label>Title text
                    <textarea
                      rows={4}
                      maxLength={2000}
                      disabled={selectedClipLocked}
                      value={selectedClip.title.text}
                      onChange={event => updateClip(selectedClip.id, {
                        title: { ...selectedClip.title!, text: event.target.value }
                      })}
                    />
                  </label>
                  <label>Font
                    <select
                      disabled={selectedClipLocked}
                      value={selectedClip.title.fontFamily}
                      onChange={event => updateClip(selectedClip.id, {
                        title: {
                          ...selectedClip.title!,
                          fontFamily: event.target.value as TitleClipSettings["fontFamily"]
                        }
                      })}
                    >
                      <option value="DejaVu Sans">DejaVu Sans</option>
                      <option value="DejaVu Serif">DejaVu Serif</option>
                      <option value="DejaVu Sans Mono">DejaVu Sans Mono</option>
                    </select>
                  </label>
                  <label>Text size (% of frame height)
                    <input
                      type="number"
                      min="2"
                      max="35"
                      step="0.5"
                      disabled={selectedClipLocked}
                      value={selectedClip.title.fontSize}
                      onChange={event => updateClip(selectedClip.id, {
                        title: {
                          ...selectedClip.title!,
                          fontSize: Math.max(2, Math.min(35, Number(event.target.value) || 2))
                        }
                      })}
                    />
                  </label>
                  <label>Text color
                    <input
                      type="color"
                      disabled={selectedClipLocked}
                      value={selectedClip.title.color}
                      onChange={event => updateClip(selectedClip.id, {
                        title: { ...selectedClip.title!, color: event.target.value }
                      })}
                    />
                  </label>
                  <label>Horizontal alignment
                    <select
                      disabled={selectedClipLocked}
                      value={selectedClip.title.align}
                      onChange={event => updateClip(selectedClip.id, {
                        title: {
                          ...selectedClip.title!,
                          align: event.target.value as TitleClipSettings["align"]
                        }
                      })}
                    >
                      <option value="left">Left</option>
                      <option value="center">Center</option>
                      <option value="right">Right</option>
                    </select>
                  </label>
                  <label>Vertical position
                    <select
                      disabled={selectedClipLocked}
                      value={selectedClip.title.verticalAlign}
                      onChange={event => updateClip(selectedClip.id, {
                        title: {
                          ...selectedClip.title!,
                          verticalAlign: event.target.value as TitleClipSettings["verticalAlign"]
                        }
                      })}
                    >
                      <option value="top">Top</option>
                      <option value="center">Center</option>
                      <option value="bottom">Bottom</option>
                    </select>
                  </label>
                  <label className="vs-checkbox">
                    <input
                      type="checkbox"
                      disabled={selectedClipLocked}
                      checked={selectedClip.title.backgroundEnabled}
                      onChange={event => updateClip(selectedClip.id, {
                        title: {
                          ...selectedClip.title!,
                          backgroundEnabled: event.target.checked
                        }
                      })}
                    />
                    Background box
                  </label>
                  {selectedClip.title.backgroundEnabled && (
                    <label>Background color
                      <input
                        type="color"
                        disabled={selectedClipLocked}
                        value={selectedClip.title.backgroundColor}
                        onChange={event => updateClip(selectedClip.id, {
                          title: { ...selectedClip.title!, backgroundColor: event.target.value }
                        })}
                      />
                    </label>
                  )}
                </div>
              )}
              {selectedClipAsset.kind !== "audio" && selectedClip.role !== "audio" && (
                <div className="vs-effects-inspector">
                  <div className="vs-effects-heading">
                    <strong>Clip effects</strong>
                    <button
                      type="button"
                      disabled={
                        selectedClipLocked ||
                        (!selectedClip.effects && !selectedClip.effectKeyframes?.length)
                      }
                      onClick={() => resetClipEffects(selectedClip.id)}
                    >
                      Reset
                    </button>
                  </div>
                  <div className="vs-keyframe-toolbar">
                    <button
                      type="button"
                      disabled={selectedClipLocked}
                      onClick={() => upsertSelectedEffectKeyframe()}
                    >◆ Add / update effect keyframe</button>
                    <button
                      type="button"
                      disabled={!selectedEffectKeyframe || selectedClipLocked}
                      onClick={() => removeSelectedEffectKeyframe()}
                    >Remove current</button>
                    <label className="vs-keyframe-easing">
                      <span>Effect easing</span>
                      <select
                        value={selectedEffectKeyframe?.easing ?? "linear"}
                        disabled={!selectedEffectKeyframe || selectedClipLocked}
                        onChange={event =>
                          updateSelectedEffectKeyframeEasing(
                            event.target.value as KeyframeEasing
                          )
                        }
                      >
                        {KEYFRAME_EASINGS.map(option => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <label>Brightness (-100 to 100)
                    <input type="number" min="-100" max="100" step="1"
                      disabled={selectedClipLocked}
                      value={Number(selectedEffectValues.brightness.toFixed(2))}
                      onChange={event => updateClipEffect(
                        selectedClip.id, "brightness", Number(event.currentTarget.value)
                      )}
                    />
                  </label>
                  <label>Contrast (0 to 200%)
                    <input type="number" min="0" max="200" step="1"
                      disabled={selectedClipLocked}
                      value={Number(selectedEffectValues.contrast.toFixed(2))}
                      onChange={event => updateClipEffect(
                        selectedClip.id, "contrast", Number(event.currentTarget.value)
                      )}
                    />
                  </label>
                  <label>Saturation (0 to 200%)
                    <input type="number" min="0" max="200" step="1"
                      disabled={selectedClipLocked}
                      value={Number(selectedEffectValues.saturation.toFixed(2))}
                      onChange={event => updateClipEffect(
                        selectedClip.id, "saturation", Number(event.currentTarget.value)
                      )}
                    />
                  </label>
                  <div className="vs-color-correction-group">
                    <div className="vs-color-correction-heading">Color correction</div>
                    <label>Exposure (-5 to +5 stops)
                      <input type="number" min="-5" max="5" step="0.1"
                        disabled={selectedClipLocked}
                        value={Number(selectedEffectValues.exposure.toFixed(2))}
                        onChange={event => updateClipEffect(
                          selectedClip.id, "exposure", Number(event.currentTarget.value)
                        )}
                      />
                    </label>
                    <label>Temperature (cool to warm)
                      <input type="number" min="-100" max="100" step="1"
                        disabled={selectedClipLocked}
                        value={Number(selectedEffectValues.temperature.toFixed(0))}
                        onChange={event => updateClipEffect(
                          selectedClip.id, "temperature", Number(event.currentTarget.value)
                        )}
                      />
                    </label>
                    <label>Tint (green to magenta)
                      <input type="number" min="-100" max="100" step="1"
                        disabled={selectedClipLocked}
                        value={Number(selectedEffectValues.tint.toFixed(0))}
                        onChange={event => updateClipEffect(
                          selectedClip.id, "tint", Number(event.currentTarget.value)
                        )}
                      />
                    </label>
                  </div>
                  <label>Blur (0 to 20 pixels)
                    <input type="number" min="0" max="20" step="0.5"
                      disabled={selectedClipLocked}
                      value={Number(selectedEffectValues.blur.toFixed(2))}
                      onChange={event => updateClipEffect(
                        selectedClip.id, "blur", Number(event.currentTarget.value)
                      )}
                    />
                  </label>
                  <div className="vs-keyframe-list">
                    {(selectedClip.effectKeyframes || [])
                      .slice()
                      .sort((a, b) => a.time - b.time)
                      .map((frame, index) => (
                        <div className="vs-keyframe-row" key={frame.id}>
                          <button
                            type="button"
                            className="vs-keyframe-seek"
                            onClick={() => {
                              setPlaying(false);
                              setPlayhead(selectedClip.start + frame.time);
                            }}
                          >◆ {timeLabel(frame.time)}</button>
                          <span>
                            B {frame.brightness.toFixed(0)} · C {frame.contrast.toFixed(0)}
                            {" "}· S {frame.saturation.toFixed(0)}
                            {" "}· EV {frame.exposure.toFixed(1)}
                            {" "}· Temp {frame.temperature.toFixed(0)}
                            {" "}· Tint {frame.tint.toFixed(0)}
                            {" "}· Blur {frame.blur.toFixed(1)}
                          </span>
                          <button
                            type="button"
                            className="vs-keyframe-delete"
                            aria-label={"Delete effect keyframe " + (index + 1)}
                            disabled={selectedClipLocked}
                            onClick={() => removeSelectedEffectKeyframe(frame.id)}
                          >×</button>
                        </div>
                      ))}
                    {(!selectedClip.effectKeyframes || selectedClip.effectKeyframes.length === 0) && (
                      <div className="vs-keyframe-empty">
                        Move the playhead and add an effect keyframe to animate these values.
                      </div>
                    )}
                  </div>
                </div>
              )}
              {!selectedClip.title && (
                <label>Source in-point (seconds)
                  <input type="number" min="0" step="0.1" disabled={selectedClipLocked} value={selectedClip.sourceStart}
                    onChange={event => updateClip(selectedClip.id, { sourceStart: Math.max(0, Number(event.target.value) || 0) })}/>
                </label>
              )}
              {selectedClipAsset.kind !== "audio" && selectedClip.role !== "audio" && (
                <>
                  <label>Fade in (seconds)
                    <input
                      type="number"
                      min="0"
                      max={selectedClip.duration}
                      step="0.05"
                      disabled={selectedClipLocked}
                      value={selectedClip.fadeIn ?? 0}
                      onChange={event => updateClip(selectedClip.id, {
                        fadeIn: Math.max(
                          0,
                          Math.min(selectedClip.duration, Number(event.target.value) || 0)
                        )
                      })}
                    />
                  </label>
                  <label>Fade out (seconds)
                    <input
                      type="number"
                      min="0"
                      max={selectedClip.duration}
                      step="0.05"
                      disabled={selectedClipLocked}
                      value={selectedClip.fadeOut ?? 0}
                      onChange={event => updateClip(selectedClip.id, {
                        fadeOut: Math.max(
                          0,
                          Math.min(selectedClip.duration, Number(event.target.value) || 0)
                        )
                      })}
                    />
                  </label>
                  <label>Transition type
                    <select
                      disabled={selectedClipLocked}
                      value={selectedClip.transitionInType ?? "cross-dissolve"}
                      onChange={event => setClipCrossDissolve(
                        selectedClip.id,
                        selectedClip.crossDissolveIn ?? 0,
                        event.target.value as ClipTransitionType,
                        selectedClip.transitionDirection ?? "left"
                      )}
                    >
                      <option value="cross-dissolve">Cross-dissolve</option>
                      <option value="fade-through-black">Fade through black</option>
                      <option value="wipe">Directional wipe</option>
                    </select>
                  </label>
                  <label>Wipe direction
                    <select
                      disabled={selectedClipLocked || selectedClip.transitionInType !== "wipe"}
                      value={selectedClip.transitionDirection ?? "left"}
                      onChange={event => setClipCrossDissolve(
                        selectedClip.id,
                        selectedClip.crossDissolveIn ?? 0,
                        "wipe",
                        event.target.value as WipeDirection
                      )}
                    >
                      <option value="left">From left</option>
                      <option value="right">From right</option>
                      <option value="up">From top</option>
                      <option value="down">From bottom</option>
                    </select>
                  </label>
                  <label>Transition duration (seconds)
                    <input
                      type="number"
                      min="0"
                      max={Math.max(
                        selectedClip.crossDissolveIn ?? 0,
                        getCrossDissolveInMaxDuration(
                          clipsRef.current,
                          selectedClip.id,
                          0.1,
                          selectedClipAsset.kind === "image"
                        )
                      )}
                      step="0.05"
                      disabled={selectedClipLocked || (
                        (selectedClip.crossDissolveIn ?? 0) <= 0 &&
                        getCrossDissolveInMaxDuration(
                          clipsRef.current,
                          selectedClip.id,
                          0.1,
                          selectedClipAsset.kind === "image"
                        ) <= 0
                      )}
                      value={selectedClip.crossDissolveIn ?? 0}
                      onChange={event => setClipCrossDissolve(
                        selectedClip.id,
                        Math.max(0, Number(event.target.value) || 0),
                        selectedClip.transitionInType ?? "cross-dissolve",
                        selectedClip.transitionDirection ?? "left"
                      )}
                    />
                  </label>
                </>
              )}
              {selectedClipAsset.kind === "video" && (
                <label className="vs-checkbox">
                  <input type="checkbox" disabled={selectedClipLocked} checked={selectedClip.includeAudio}
                    onChange={event => updateClip(selectedClip.id, { includeAudio: event.target.checked })}/>
                  Include clip audio
                </label>
              )}

              <div className="vs-keyframe-panel">
                <strong className="vs-keyframe-heading">Animation keyframes</strong>
                <div className="vs-keyframe-toolbar">
                  <button type="button" disabled={selectedClipLocked} onClick={() => upsertSelectedKeyframe()}>
                    ◆ Add / update at playhead
                  </button>
                  <button
                    type="button"
                    disabled={!selectedKeyframe || selectedClipLocked}
                    onClick={() => selectedKeyframe && removeKeyframe(selectedClip.id, selectedKeyframe.id)}
                  >Remove current</button>
                  <label className="vs-keyframe-easing">
                    <span>Outgoing segment easing</span>
                    <select
                      value={selectedKeyframe?.easing ?? "linear"}
                      disabled={!selectedKeyframe || selectedClipLocked}
                      onChange={event =>
                        updateSelectedKeyframeEasing(event.target.value as KeyframeEasing)
                      }
                      title="Controls the interpolation from the selected keyframe to the next"
                    >
                      {KEYFRAME_EASINGS.map(option => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {selectedClipAsset.kind !== "audio" && selectedClip.role !== "audio" && (
                  <div className="vs-keyframe-grid">
                    <label>X offset (%)
                      <input type="number" min="-100" max="100" step="1"
                        value={Number(selectedAnimation.x.toFixed(2))} disabled={selectedClipLocked}
                        onChange={event => setSelectedAnimationValue("x", Number(event.target.value))}/>
                    </label>
                    <label>Y offset (%)
                      <input type="number" min="-100" max="100" step="1"
                        value={Number(selectedAnimation.y.toFixed(2))} disabled={selectedClipLocked}
                        onChange={event => setSelectedAnimationValue("y", Number(event.target.value))}/>
                    </label>
                    <label>Scale
                      <input type="number" min="0.1" max="3" step="0.05"
                        value={Number(selectedAnimation.scale.toFixed(2))} disabled={selectedClipLocked}
                        onChange={event => setSelectedAnimationValue("scale", Number(event.target.value))}/>
                    </label>
                    <label>Opacity
                      <input type="number" min="0" max="1" step="0.05"
                        value={Number(selectedAnimation.opacity.toFixed(2))} disabled={selectedClipLocked}
                        onChange={event => setSelectedAnimationValue("opacity", Number(event.target.value))}/>
                    </label>
                  </div>
                )}

                <label className="vs-keyframe-volume">Animated volume
                  <input type="number" min="0" max="3" step="0.05"
                    value={Number(selectedAnimation.volume.toFixed(2))} disabled={selectedClipLocked}
                    onChange={event => setSelectedAnimationValue("volume", Number(event.target.value))}/>
                </label>

                <div className="vs-keyframe-list">
                  {(selectedClip.keyframes || []).slice().sort((a, b) => a.time - b.time).map((frame, index) => (
                    <div className="vs-keyframe-row" key={frame.id}>
                      <button
                        type="button"
                        className="vs-keyframe-seek"
                        onClick={() => {
                          setPlaying(false);
                          setPlayhead(selectedClip.start + frame.time);
                        }}
                      >◆ {timeLabel(frame.time)}</button>
                      <span>{`X ${frame.x.toFixed(0)} · Y ${frame.y.toFixed(0)} · S ${frame.scale.toFixed(2)} · O ${frame.opacity.toFixed(2)}`}</span>
                      <button
                        type="button"
                        className="vs-keyframe-delete"
                        aria-label={`Delete keyframe ${index + 1}`}
                        disabled={selectedClipLocked}
                        onClick={() => removeKeyframe(selectedClip.id, frame.id)}
                      >×</button>
                    </div>
                  ))}
                  {(!selectedClip.keyframes || selectedClip.keyframes.length === 0) && (
                    <div className="vs-keyframe-empty">Move the playhead and add your first keyframe.</div>
                  )}
                </div>
              </div>

              <button className="vs-danger-button" disabled={selectedClipLocked} onClick={deleteSelectedClip}><Trash2 size={15}/> Remove clip</button>
            </div>
          ) : (
            <div className="vs-inspector-empty">Select a timeline clip to edit its position, duration, in-point and volume.</div>
          )}

          <div className="vs-export-panel">
            <div className="vs-panel-heading">Export settings</div>
            <label>Platform template
              <select
                value={selectedSavedPresetId ? `saved:${selectedSavedPresetId}` : preset}
                onChange={event => selectExportPreset(event.target.value)}
              >
                <option value="tiktok">TikTok · Vertical 1080p</option>
                <option value="shorts">YouTube Shorts · Vertical 1080p</option>
                <option value="youtube">YouTube · 1080p</option>
                <option value="youtube4k">YouTube · 4K 60fps</option>
                <option value="youtube8k">YouTube · 8K 60fps</option>
                <option value="original">Original source · selected video</option>
                <option value="custom">Custom settings</option>
                {savedExportPresets.length > 0 && (
                  <optgroup label="Saved presets">
                    {savedExportPresets.map(item => (
                      <option key={item.id} value={`saved:${item.id}`}>
                        {item.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </label>
            <div className="vs-export-preset-actions">
              <button type="button" onClick={saveCurrentExportPreset}>
                <Save size={13}/> Save preset
              </button>
              <button
                type="button"
                onClick={deleteSelectedExportPreset}
                disabled={!selectedSavedPresetId}
              >
                Delete saved
              </button>
            </div>
            <div className="vs-setting-grid">
              <label>Width<input type="number" min="16" max="7680" value={settings.width}
                onChange={event => { setSelectedSavedPresetId(""); setPreset("custom"); setSettings({ ...settings, width: Number(event.target.value) }); }}/></label>
              <label>Height<input type="number" min="16" max="7680" value={settings.height}
                onChange={event => { setSelectedSavedPresetId(""); setPreset("custom"); setSettings({ ...settings, height: Number(event.target.value) }); }}/></label>
              <label>FPS<select value={settings.fps}
                onChange={event => { setSelectedSavedPresetId(""); setPreset("custom"); setSettings({ ...settings, fps: Number(event.target.value) }); }}>
                {Array.from(new Set([24,25,30,50,59.94,60,settings.fps])).sort((a,b) => a-b).map(fps => <option key={fps} value={fps}>{fps}</option>)}
              </select></label>
              <label>Codec<select value={settings.codec}
                onChange={event => { setSelectedSavedPresetId(""); setPreset("custom"); setSettings({ ...settings, codec: event.target.value as "h264" | "hevc" }); }}>
                <option value="h264">H.264</option><option value="hevc">H.265 / HEVC</option>
              </select></label>
            </div>
            <label>Video bitrate (Mbps)
              <input type="number" min="1" max="300" value={settings.bitrate}
                onChange={event => { setSelectedSavedPresetId(""); setPreset("custom"); setSettings({ ...settings, bitrate: Number(event.target.value) }); }}/>
            </label>
            {settings.width >= 7680 || settings.height >= 4320 ? (
              <div className="vs-export-warning">8K export is demanding. Available GPU memory, source media and render filters affect performance.</div>
            ) : null}
            <button
              className="vs-button vs-primary vs-export-button"
              onClick={addExportToQueue}
              disabled={!clips.length || !!editingNestedSequenceId}
            >
              <Plus size={16}/> Add to render queue
            </button>
            {exporting && (
              <div className="vs-progress">
                <div style={{ width: `${exportProgress}%` }}/>
              </div>
            )}
            {exportMessage && <p className="vs-export-message">{exportMessage}</p>}

            <div className="vs-render-queue">
              <div className="vs-render-queue-heading">
                <strong>Render queue</strong>
                <span>{renderQueue.length} item(s)</span>
                <button
                  type="button"
                  onClick={clearFinishedRenderQueue}
                  disabled={!renderQueue.some(item =>
                    ["completed", "failed", "cancelled"].includes(item.status)
                  )}
                >Clear finished</button>
              </div>
              {renderQueue.length === 0 ? (
                <div className="vs-render-queue-empty">
                  Add an export above. Renders are processed one at a time.
                </div>
              ) : (
                <div className="vs-render-queue-list">
                  {renderQueue.map(item => (
                    <div className={`vs-render-queue-item is-${item.status}`} key={item.id}>
                      <div className="vs-render-queue-item-heading">
                        <strong title={item.name}>{item.name}</strong>
                        <span>{{
                          queued: "Queued",
                          running: "Rendering",
                          cancelling: "Cancelling",
                          completed: "Complete",
                          failed: "Failed",
                          cancelled: "Cancelled"
                        }[item.status]}</span>
                      </div>
                      {(item.status === "running" || item.status === "cancelling") && (
                        <div className="vs-progress">
                          <div style={{ width: `${item.progress}%` }}/>
                        </div>
                      )}
                      {item.error && <p className="vs-render-queue-error">{item.error}</p>}
                      <div className="vs-render-queue-actions">
                        {item.status === "completed" && item.download && (
                          <a
                            href={item.download}
                            download={`KatZ-Studio-${item.id}.mp4`}
                          ><Download size={12}/> Download MP4</a>
                        )}
                        {(item.status === "failed" || item.status === "cancelled") && (
                          <button type="button" onClick={() => retryRenderQueueItem(item.id)}>
                            Retry
                          </button>
                        )}
                        {(item.status === "queued" ||
                          item.status === "running" ||
                          item.status === "cancelling") && (
                          <button
                            type="button"
                            onClick={() => void cancelRenderQueueItem(item.id)}
                            disabled={item.status === "cancelling"}
                          >
                            {item.status === "queued" ? "Remove from queue" : "Cancel"}
                          </button>
                        )}
                        {["completed", "failed", "cancelled"].includes(item.status) && (
                          <button type="button" onClick={() => removeRenderQueueItem(item.id)}>
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
