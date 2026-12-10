import type {
  ClipTransitionType,
  WipeDirection,
  InheritedClipTransition
} from "./transitions";

type NestableAnimationFrame = {
  id: string;
  time?: number;
  x?: number;
  y?: number;
  scale?: number;
  opacity?: number;
  volume?: number;
  easing?: "linear" | "ease-in" | "ease-out" | "ease-in-out";
};

type NestableClipEffects = {
  brightness: number;
  contrast: number;
  saturation: number;
  blur: number;
  exposure: number;
  temperature: number;
  tint: number;
};

type NestableEffectKeyframe = NestableClipEffects & {
  id: string;
  time?: number;
  easing?: "linear" | "ease-in" | "ease-out" | "ease-in-out";
};

type NestableEffectAnimation = {
  offset: number;
  effects: NestableClipEffects;
  keyframes: NestableEffectKeyframe[];
};

type NestableClip = {
  effects?: NestableClipEffects;
  inheritedEffects?: NestableClipEffects[];
  effectKeyframes?: NestableEffectKeyframe[];
  inheritedEffectAnimations?: NestableEffectAnimation[];
  id: string;
  assetId: string;
  title?: {
    text: string;
    fontFamily: string;
    fontSize: number;
    color: string;
    align: "left" | "center" | "right";
    verticalAlign: "top" | "center" | "bottom";
    backgroundEnabled: boolean;
    backgroundColor: string;
  };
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
  inheritedCrossDissolves?: Array<{ offset: number; duration: number }>;
  inheritedClipTransitions?: InheritedClipTransition[];
  keyframes?: NestableAnimationFrame[];
  inheritedAnimations?: Array<{
    offset: number;
    keyframes: NestableAnimationFrame[];
  }>;
  inheritedVolumeScale?: number;
};

type NestableTrack = {
  id: number;
  name: string;
  kind: "visual" | "audio";
  locked?: boolean;
};

type NestedSequenceModel<C, T> = {
  id: string;
  name: string;
  duration: number;
  clips: C[];
  tracks: T[];
};

export function createNestedSequenceFromClips<
  C extends NestableClip,
  T extends NestableTrack
>(
  clips: C[],
  tracks: T[],
  selectedIds: string[],
  sequenceId: string,
  sequenceName: string,
  createId: () => string
): { sequence: NestedSequenceModel<C, T>; clips: C[] } | null {
  const selectedSet = new Set(selectedIds);
  const selected = clips.filter(clip => selectedSet.has(clip.id));

  if (
    selected.length < 2 ||
    !sequenceId ||
    !sequenceName.trim() ||
    selected.some(clip =>
      (!clip.assetId && !clip.title) ||
      !!clip.nestedSequenceId ||
      !Number.isFinite(clip.start) ||
      !Number.isFinite(clip.duration) ||
      clip.duration <= 0
    )
  ) return null;

  const trackById = new Map(tracks.map(track => [track.id, track]));
  if (selected.some(clip => {
    const track = trackById.get(clip.track);
    return !track || track.locked === true;
  })) return null;

  const selectedGroups = new Set(
    selected.filter(clip => clip.groupId).map(clip => clip.groupId as string)
  );

  if (clips.some(clip =>
    !!clip.groupId &&
    selectedGroups.has(clip.groupId) &&
    !selectedSet.has(clip.id)
  )) return null;

  const start = Math.min(...selected.map(clip => clip.start));
  const end = Math.max(...selected.map(clip => clip.start + clip.duration));
  const duration = end - start;

  if (!Number.isFinite(duration) || duration <= 0 || duration > 14400) {
    return null;
  }

  const visualAnchor = selected.find(clip =>
    trackById.get(clip.track)?.kind === "visual" && clip.role !== "audio"
  );
  const anchor = visualAnchor ?? selected[0];
  const sequenceTrackIds = new Set(selected.map(clip => clip.track));

  const sequenceTracks = tracks
    .filter(track => sequenceTrackIds.has(track.id))
    .map(track => ({ ...track, locked: false } as T));

  const remappedGroups = new Map<string, string>();
  const sequenceClips = selected.map(clip => {
    let groupId: string | undefined;

    if (clip.groupId) {
      groupId = remappedGroups.get(clip.groupId);
      if (!groupId) {
        groupId = createId();
        remappedGroups.set(clip.groupId, groupId);
      }
    }

    return {
      ...clip,
      id: createId(),
      start: clip.start - start,
      ...(groupId ? { groupId } : {}),
      keyframes: clip.keyframes?.map(frame => ({
        ...frame,
        id: createId()
      })),
      effectKeyframes: clip.effectKeyframes?.map(frame => ({
        ...frame,
        id: createId()
      })),
      inheritedEffectAnimations: clip.inheritedEffectAnimations?.map(layer => ({
        ...layer,
        effects: { ...layer.effects },
        keyframes: layer.keyframes.map(frame => ({ ...frame }))
      }))
    };
  }) as unknown as C[];

  const sequence: NestedSequenceModel<C, T> = {
    id: sequenceId,
    name: sequenceName.trim(),
    duration,
    clips: sequenceClips,
    tracks: sequenceTracks
  };

  const parentClip = {
    id: createId(),
    assetId: "",
    nestedSequenceId: sequenceId,
    start,
    duration,
    sourceStart: 0,
    track: anchor.track,
    role: anchor.role === "audio" ? "audio" : "visual",
    volume: 1,
    includeAudio: true
  } as unknown as C;

  const remaining = clips.filter(clip => !selectedSet.has(clip.id));
  const firstSelectedIndex = clips.findIndex(clip => selectedSet.has(clip.id));
  remaining.splice(Math.min(firstSelectedIndex, remaining.length), 0, parentClip);

  return { sequence, clips: remaining };
}


export function cloneNestedSequences<
  C extends {
    keyframes?: Array<object>;
    effects?: object;
    inheritedEffects?: object[];
    effectKeyframes?: Array<object>;
    inheritedEffectAnimations?: Array<{
      offset: number;
      effects: object;
      keyframes: Array<object>;
    }>;
  },
  T extends object,
  S extends { clips: C[]; tracks: T[] }
>(sequences: S[] | undefined): S[] {
  return (sequences ?? []).map(sequence => ({
    ...sequence,
    clips: sequence.clips.map(clip => ({
      ...clip,
      effects: clip.effects ? { ...clip.effects } : undefined,
      inheritedEffects: clip.inheritedEffects?.map(effect => ({ ...effect })),
      effectKeyframes: clip.effectKeyframes?.map(frame => ({ ...frame })),
      inheritedEffectAnimations: clip.inheritedEffectAnimations?.map(layer => ({
        ...layer,
        effects: { ...layer.effects },
        keyframes: layer.keyframes.map(frame => ({ ...frame }))
      })),
      keyframes: clip.keyframes?.map(frame => ({ ...frame }))
    })) as C[],
    tracks: sequence.tracks.map(track => ({ ...track })) as T[]
  }));
}


/**
 * Resolve nested containers into ordinary media clips for preview/export.
 * Nested tracks retain their relative order inside a parent track block.
 * Each nested container exposes a source window; child clips are intersected
 * with that window and their media source offsets are advanced when trimmed.
 * Parent keyframes retain independent clocks through inherited animation layers.
 */
export function flattenNestedTimelineClips<
  C extends NestableClip,
  T extends NestableTrack
>(
  clips: C[],
  tracks: T[],
  sequences: Array<NestedSequenceModel<C, T>>,
  options: { strict?: boolean } = {}
): C[] {
  const strict = options.strict === true;
  const byId = new Map(sequences.map(sequence => [sequence.id, sequence]));
  const flattened: C[] = [];
  const maximumDepth = 4;
  const maximumClips = 10000;

  const reject = (message: string) => {
    if (strict) throw new Error(message);
  };

  const resolveTrackOrder = (trackPath: number[], rank: number): number => {
    if (trackPath.length === 0) return rank;

    let order = trackPath[0];
    for (let index = 1; index < trackPath.length; index++) {
      order += (trackPath[index] + 1) / (1000 ** index);
    }
    return order + (rank + 1) / (1000 ** trackPath.length);
  };

  const walk = (
    sourceClips: C[],
    sourceTracks: T[],
    timelineOffset: number,
    trackPath: number[],
    volumeScale: number,
    audioAllowed: boolean,
    ancestry: Set<string>,
    depth: number,
    namespace: string,
    parentAnimationLayers: Array<{
      start: number;
      keyframes: NestableAnimationFrame[];
    }>,
    parentCrossDissolveLayers: Array<{ start: number; duration: number }>,
    parentClipTransitionLayers: Array<{
      start: number;
      duration: number;
      type: ClipTransitionType;
      direction?: WipeDirection;
      edge: "in" | "out";
    }>,
    parentEffectLayers: NestableClipEffects[],
    parentEffectAnimationLayers: Array<{
      start: number;
      effects: NestableClipEffects;
      keyframes: NestableEffectKeyframe[];
    }>,
    sourceWindowStart: number,
    sourceWindowEnd: number
  ): void => {
    if (depth > maximumDepth) {
      reject("Nested sequence depth exceeds the supported limit.");
      return;
    }

    const orderedTracks = [...sourceTracks].sort((a, b) => a.id - b.id);
    const trackRanks = new Map(
      orderedTracks.map((track, index) => [track.id, index])
    );

    for (const clip of sourceClips) {
      if (
        !Number.isFinite(clip.start) ||
        !Number.isFinite(clip.duration) ||
        clip.duration <= 0 ||
        !Number.isFinite(clip.sourceStart)
      ) {
        reject("Nested timeline clip has invalid timing.");
        continue;
      }

      // Intersect this clip with the source window exposed by its parent.
      // A start trim advances the clip source offset; an end trim shortens
      // the visible duration. Clips outside the window do not get flattened.
      const visibleStart = Math.max(clip.start, sourceWindowStart);
      const visibleEnd = Math.min(
        clip.start + clip.duration,
        sourceWindowEnd
      );
      const visibleDuration = visibleEnd - visibleStart;

      if (visibleDuration <= 0.000001) continue;

      const consumed = visibleStart - clip.start;
      const localStart = visibleStart - sourceWindowStart;
      const absoluteStart = timelineOffset + localStart;
      const visibleSourceStart = clip.sourceStart + consumed;

      const trackRank = trackRanks.get(clip.track);
      if (trackRank === undefined) {
        reject("Nested timeline clip references a missing track.");
        continue;
      }

      if (clip.nestedSequenceId) {
        const sequence = byId.get(clip.nestedSequenceId);
        if (!sequence) {
          reject(`Nested sequence ${clip.nestedSequenceId} is missing.`);
          continue;
        }
        if (ancestry.has(sequence.id)) {
          reject(`Nested sequence cycle detected at ${sequence.id}.`);
          continue;
        }
        if (
          !Number.isFinite(sequence.duration) ||
          sequence.duration <= 0 ||
          sequence.duration > 14400
        ) {
          reject(`Nested sequence ${sequence.id} has an invalid duration.`);
          continue;
        }

        const requestedWindowEnd = visibleSourceStart + visibleDuration;
        if (
          visibleSourceStart < -0.001 ||
          requestedWindowEnd > sequence.duration + 0.001
        ) {
          reject(
            `Nested sequence ${sequence.id} source window exceeds its duration.`
          );
          continue;
        }

        // Clamp tiny floating-point tolerance at the sequence boundaries.
        const nestedWindowStart = Math.max(0, visibleSourceStart);
        const nestedWindowEnd = Math.min(
          sequence.duration,
          requestedWindowEnd
        );
        if (nestedWindowEnd - nestedWindowStart <= 0.000001) continue;

        const nextAncestry = new Set(ancestry);
        nextAncestry.add(sequence.id);
        const nextNamespace = namespace
          ? `${namespace}/${clip.id}:${sequence.id}`
          : `${clip.id}:${sequence.id}`;

        const nextParentAnimationLayers = clip.keyframes?.length
          ? [
              ...parentAnimationLayers,
              {
                start: absoluteStart,
                keyframes: clip.keyframes.map(frame => ({ ...frame }))
              }
            ]
          : parentAnimationLayers;
        const incomingTransitionDuration = Math.max(
          0,
          Math.min(clip.duration, clip.crossDissolveIn ?? 0)
        );
        const incomingTransitionType =
          clip.transitionInType ?? "cross-dissolve";
        const nextParentCrossDissolveLayers =
          incomingTransitionDuration > 0 &&
          incomingTransitionType === "cross-dissolve"
            ? [
                ...parentCrossDissolveLayers,
                {
                  start: timelineOffset + clip.start - sourceWindowStart,
                  duration: incomingTransitionDuration
                }
              ]
            : parentCrossDissolveLayers;

        const nextParentClipTransitionLayers = [
          ...parentClipTransitionLayers
        ];
        if (
          incomingTransitionDuration > 0 &&
          incomingTransitionType !== "cross-dissolve"
        ) {
          nextParentClipTransitionLayers.push({
            start: timelineOffset + clip.start - sourceWindowStart,
            duration: incomingTransitionDuration,
            type: incomingTransitionType,
            direction: clip.transitionDirection,
            edge: "in"
          });
        }

        const outgoingTransitionDuration = Math.max(
          0,
          Math.min(clip.duration, clip.transitionOutDuration ?? 0)
        );
        if (
          outgoingTransitionDuration > 0 &&
          clip.transitionOutType === "fade-through-black"
        ) {
          nextParentClipTransitionLayers.push({
            start:
              timelineOffset + clip.start + clip.duration -
              outgoingTransitionDuration - sourceWindowStart,
            duration: outgoingTransitionDuration,
            type: "fade-through-black",
            edge: "out"
          });
        }

        const nextParentEffectLayers = [
          ...parentEffectLayers.map(effect => ({ ...effect })),
          ...(clip.inheritedEffects ?? []).map(effect => ({ ...effect })),
          ...(clip.effects && !clip.effectKeyframes?.length
            ? [{ ...clip.effects }]
            : [])
        ];

        const nextParentEffectAnimationLayers = [
          ...parentEffectAnimationLayers.map(layer => ({
            ...layer,
            effects: { ...layer.effects },
            keyframes: layer.keyframes.map(frame => ({ ...frame }))
          })),
          ...(clip.inheritedEffectAnimations ?? []).map(layer => ({
            start: absoluteStart - layer.offset,
            effects: { ...layer.effects },
            keyframes: layer.keyframes.map(frame => ({ ...frame }))
          })),
          ...(clip.effectKeyframes?.length ? [{
            start: absoluteStart,
            effects: {
              brightness: 0, contrast: 100, saturation: 100, blur: 0, exposure: 0, temperature: 0, tint: 0,
              ...clip.effects
            },
            keyframes: clip.effectKeyframes.map(frame => ({ ...frame }))
          }] : [])
        ];

        walk(
          sequence.clips,
          sequence.tracks,
          absoluteStart,
          [...trackPath, trackRank],
          volumeScale * (clip.keyframes?.length ? 1 : clip.volume),
          audioAllowed && clip.includeAudio,
          nextAncestry,
          depth + 1,
          nextNamespace,
          nextParentAnimationLayers,
          nextParentCrossDissolveLayers,
          nextParentClipTransitionLayers,
          nextParentEffectLayers,
          nextParentEffectAnimationLayers,
          nestedWindowStart,
          nestedWindowEnd
        );
        continue;
      }

      if (!clip.assetId && !clip.title) {
        reject(`Timeline clip ${clip.id} has no media asset or title data.`);
        continue;
      }
      if (flattened.length >= maximumClips) {
        reject("Nested sequence expansion exceeds the 10,000-clip safety limit.");
        return;
      }

      const inheritedAnimations = parentAnimationLayers.map(layer => ({
        offset: absoluteStart - layer.start,
        keyframes: layer.keyframes.map(frame => ({ ...frame }))
      }));
      const inheritedCrossDissolves = [
        ...(clip.inheritedCrossDissolves ?? []),
        ...parentCrossDissolveLayers.map(layer => ({
          offset: absoluteStart - layer.start,
          duration: layer.duration
        }))
      ];
      const inheritedClipTransitions = [
        ...(clip.inheritedClipTransitions ?? []),
        ...parentClipTransitionLayers.map(layer => ({
          offset: absoluteStart - layer.start,
          duration: layer.duration,
          type: layer.type,
          direction: layer.direction,
          edge: layer.edge
        }))
      ];
      const inheritedEffects = [
        ...parentEffectLayers.map(effect => ({ ...effect })),
        ...(clip.inheritedEffects ?? []).map(effect => ({ ...effect }))
      ];

      const inheritedEffectAnimations = [
        ...(clip.inheritedEffectAnimations ?? []).map(layer => ({
          ...layer,
          effects: { ...layer.effects },
          keyframes: layer.keyframes.map(frame => ({ ...frame }))
        })),
        ...parentEffectAnimationLayers.map(layer => ({
          offset: absoluteStart - layer.start,
          effects: { ...layer.effects },
          keyframes: layer.keyframes.map(frame => ({ ...frame }))
        }))
      ];

      flattened.push({
        ...clip,
        id: namespace ? `${namespace}/${clip.id}` : clip.id,
        start: absoluteStart,
        duration: visibleDuration,
        sourceStart: visibleSourceStart,
        track: resolveTrackOrder(trackPath, trackRank),
        volume: clip.volume * volumeScale,
        includeAudio: clip.includeAudio && audioAllowed,
        ...(depth > 0 ? { inheritedVolumeScale: volumeScale } : {}),
        ...(inheritedAnimations.length > 0 ? { inheritedAnimations } : {}),
        ...(inheritedCrossDissolves.length > 0 ? { inheritedCrossDissolves } : {}),
        ...(inheritedClipTransitions.length > 0
          ? { inheritedClipTransitions }
          : {}),
        ...(inheritedEffects.length > 0 ? { inheritedEffects } : {}),
        ...(inheritedEffectAnimations.length > 0
          ? { inheritedEffectAnimations }
          : {})
      } as C);
    }
  };

  walk(clips, tracks, 0, [], 1, true, new Set(), 0, "", [], [], [], [], [], 0, Infinity);
  return flattened;
}
