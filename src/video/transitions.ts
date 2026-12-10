export type ClipTransitionType =
  | "cross-dissolve"
  | "fade-through-black"
  | "wipe";

export type WipeDirection = "left" | "right" | "up" | "down";

export type InheritedClipTransition = {
  offset: number;
  duration: number;
  type: ClipTransitionType;
  direction?: WipeDirection;
  edge: "in" | "out";
};

export type CrossDissolveClip = {
  id: string;
  start: number;
  duration: number;
  sourceStart: number;
  track: number;
  role?: "visual" | "audio";
  crossDissolveIn?: number;
  crossDissolveSourceAdvance?: number;
  transitionInType?: ClipTransitionType;
  transitionDirection?: WipeDirection;
  transitionOutType?: ClipTransitionType;
  transitionOutDuration?: number;
  transitionOutClipId?: string;
  inheritedClipTransitions?: InheritedClipTransition[];
};

type TransitionContext = {
  incoming: CrossDissolveClip;
  outgoing: CrossDissolveClip;
  baseStart: number;
  baseSourceStart: number;
  baseDuration: number;
  existingDuration: number;
};

function getContext(
  clips: CrossDissolveClip[],
  incomingClipId: string,
  minimumClipDuration: number
): TransitionContext | null {
  const incoming = clips.find(clip => clip.id === incomingClipId);
  if (!incoming || incoming.role === "audio") return null;

  const existingDuration = Math.max(
    0,
    Math.min(
      incoming.duration,
      Number.isFinite(incoming.crossDissolveIn)
        ? incoming.crossDissolveIn ?? 0
        : 0
    )
  );
  const sourceAdvance = Number.isFinite(incoming.crossDissolveSourceAdvance)
    ? Math.max(0, incoming.crossDissolveSourceAdvance ?? 0)
    : existingDuration;

  const baseStart = incoming.start + existingDuration;
  const baseSourceStart = incoming.sourceStart + sourceAdvance;
  const baseDuration = incoming.duration - existingDuration;

  if (
    !Number.isFinite(baseStart) ||
    !Number.isFinite(baseSourceStart) ||
    !Number.isFinite(baseDuration) ||
    baseDuration < minimumClipDuration - 0.000001
  ) return null;

  const outgoingCandidates = clips.filter(clip =>
    clip.id !== incoming.id &&
    clip.track === incoming.track &&
    clip.role !== "audio" &&
    Math.abs(clip.start + clip.duration - baseStart) <= 0.001
  );

  if (outgoingCandidates.length !== 1) return null;

  return {
    incoming,
    outgoing: outgoingCandidates[0],
    baseStart,
    baseSourceStart,
    baseDuration,
    existingDuration
  };
}

export function getCrossDissolveInMaxDuration(
  clips: CrossDissolveClip[],
  incomingClipId: string,
  minimumClipDuration = 0.1,
  sourceIsStill = false
): number {
  const context = getContext(clips, incomingClipId, minimumClipDuration);
  if (!context) return 0;

  const { outgoing, baseSourceStart } = context;

  if (
    outgoing.duration < minimumClipDuration ||
    !Number.isFinite(minimumClipDuration) ||
    minimumClipDuration <= 0
  ) return 0;

  const maximum = Math.min(
    sourceIsStill ? Infinity : baseSourceStart,
    outgoing.duration - minimumClipDuration
  );
  if (maximum <= 0) return 0;

  const transitionStart = context.baseStart - maximum;
  const thirdClipOverlaps = clips.some(clip =>
    clip.id !== context.incoming.id &&
    clip.id !== outgoing.id &&
    clip.track === context.incoming.track &&
    clip.start < context.baseStart - 0.000001 &&
    clip.start + clip.duration > transitionStart + 0.000001
  );

  return thirdClipOverlaps ? 0 : maximum;
}

export function applyCrossDissolveIn<T extends CrossDissolveClip>(
  clips: T[],
  incomingClipId: string,
  requestedDuration: number,
  minimumClipDuration = 0.1,
  sourceIsStill = false
): T[] | null {
  if (!Number.isFinite(requestedDuration)) return null;

  // Removal must work even when the outgoing clip has since been deleted.
  if (requestedDuration <= 0) {
    const incoming = clips.find(clip => clip.id === incomingClipId);
    if (!incoming) return null;

    const existingDuration = Math.max(
      0,
      Math.min(incoming.duration, incoming.crossDissolveIn ?? 0)
    );
    if (existingDuration <= 0) return null;

    const sourceAdvance = Number.isFinite(incoming.crossDissolveSourceAdvance)
      ? Math.max(0, incoming.crossDissolveSourceAdvance ?? 0)
      : existingDuration;

    const restored = { ...incoming };
    delete restored.crossDissolveIn;
    delete restored.crossDissolveSourceAdvance;
    delete restored.transitionOutClipId;
    restored.start = incoming.start + existingDuration;
    restored.sourceStart = incoming.sourceStart + sourceAdvance;
    restored.duration = incoming.duration - existingDuration;

    return clips.map(clip =>
      clip.id === incomingClipId ? restored as T : clip
    );
  }

  const context = getContext(clips, incomingClipId, minimumClipDuration);
  if (!context) return null;

  const {
    incoming, baseStart, baseSourceStart, baseDuration
  } = context;

  const maximum = getCrossDissolveInMaxDuration(
    clips,
    incomingClipId,
    minimumClipDuration,
    sourceIsStill
  );

  if (
    requestedDuration < 0.000001 ||
    requestedDuration > maximum + 0.000001
  ) return null;

  const duration = Math.min(requestedDuration, maximum);
  const sourceAdvance = sourceIsStill ? 0 : duration;

  const updated = {
    ...incoming,
    start: baseStart - duration,
    sourceStart: baseSourceStart - sourceAdvance,
    duration: baseDuration + duration,
    crossDissolveIn: duration,
    crossDissolveSourceAdvance: sourceAdvance,
    transitionOutClipId: context.outgoing.id
  } as T;

  return clips.map(clip =>
    clip.id === incoming.id ? updated : clip
  );
}


/**
 * Resize an existing incoming dissolve from a pointer delta.
 * Negative horizontal movement lengthens the transition; positive movement
 * shortens it. Every result is calculated from the original clip snapshot.
 */
export function applyCrossDissolveDrag<T extends CrossDissolveClip>(
  clips: T[],
  incomingClipId: string,
  originalDuration: number,
  deltaPixels: number,
  pixelsPerSecond = 48,
  minimumClipDuration = 0.1,
  sourceIsStill = false
): T[] | null {
  if (
    !Number.isFinite(originalDuration) ||
    !Number.isFinite(deltaPixels) ||
    !Number.isFinite(pixelsPerSecond) ||
    pixelsPerSecond <= 0
  ) return null;

  const requestedDuration = Math.max(
    0,
    originalDuration - deltaPixels / pixelsPerSecond
  );

  const maximum = getCrossDissolveInMaxDuration(
    clips,
    incomingClipId,
    minimumClipDuration,
    sourceIsStill
  );

  if (requestedDuration > 0 && maximum <= 0) return null;

  return applyCrossDissolveIn(
    clips,
    incomingClipId,
    requestedDuration > 0
      ? Math.min(requestedDuration, maximum)
      : 0,
    minimumClipDuration,
    sourceIsStill
  );
}


/**
 * Apply one of the supported visual transition styles to an adjacent cut.
 * The existing cross-dissolve geometry remains the canonical overlap model.
 */
export function applyClipTransitionIn<T extends CrossDissolveClip>(
  clips: T[],
  incomingClipId: string,
  requestedDuration: number,
  transitionType: ClipTransitionType = "cross-dissolve",
  direction: WipeDirection = "left",
  minimumClipDuration = 0.1,
  sourceIsStill = false
): T[] | null {
  const originalIncoming = clips.find(clip => clip.id === incomingClipId);
  if (!originalIncoming) return null;

  const oldDuration = Math.max(
    0,
    Math.min(
      originalIncoming.duration,
      originalIncoming.crossDissolveIn ?? 0
    )
  );

  const oldOutgoingId =
    originalIncoming.transitionOutClipId ??
    (oldDuration > 0
      ? clips.find(clip =>
          clip.id !== incomingClipId &&
          clip.track === originalIncoming.track &&
          clip.role !== "audio" &&
          Math.abs(
            clip.start + clip.duration -
            (originalIncoming.start + oldDuration)
          ) <= 0.001
        )?.id
      : undefined);

  const geometry = applyCrossDissolveIn(
    clips,
    incomingClipId,
    requestedDuration,
    minimumClipDuration,
    sourceIsStill
  );
  if (!geometry) return null;

  if (requestedDuration <= 0) {
    return geometry.map(clip => {
      if (clip.id === incomingClipId) {
        const restored = { ...clip };
        delete restored.transitionInType;
        delete restored.transitionDirection;
        delete restored.transitionOutClipId;
        return restored as T;
      }
      if (clip.id === oldOutgoingId) {
        const restored = { ...clip };
        delete restored.transitionOutType;
        delete restored.transitionOutDuration;
        return restored as T;
      }
      return clip;
    });
  }

  const updatedIncoming = geometry.find(
    clip => clip.id === incomingClipId
  );
  if (!updatedIncoming) return null;

  const newOutgoingId = updatedIncoming.transitionOutClipId;
  return geometry.map(clip => {
    if (clip.id === incomingClipId) {
      return {
        ...clip,
        transitionInType: transitionType,
        ...(transitionType === "wipe"
          ? { transitionDirection: direction }
          : { transitionDirection: undefined })
      } as T;
    }

    if (clip.id === newOutgoingId) {
      if (transitionType === "fade-through-black") {
        return {
          ...clip,
          transitionOutType: "fade-through-black",
          transitionOutDuration: requestedDuration
        } as T;
      }
      const restored = { ...clip };
      delete restored.transitionOutType;
      delete restored.transitionOutDuration;
      return restored as T;
    }

    if (clip.id === oldOutgoingId && oldOutgoingId !== newOutgoingId) {
      const restored = { ...clip };
      delete restored.transitionOutType;
      delete restored.transitionOutDuration;
      return restored as T;
    }

    return clip;
  });
}

/**
 * Resize any supported transition from the original gesture snapshot.
 * Negative pointer movement lengthens the transition; positive shortens it.
 */
export function applyClipTransitionDrag<T extends CrossDissolveClip>(
  clips: T[],
  incomingClipId: string,
  originalDuration: number,
  deltaPixels: number,
  pixelsPerSecond = 48,
  minimumClipDuration = 0.1,
  sourceIsStill = false,
  transitionType: ClipTransitionType = "cross-dissolve",
  direction: WipeDirection = "left"
): T[] | null {
  if (
    !Number.isFinite(originalDuration) ||
    !Number.isFinite(deltaPixels) ||
    !Number.isFinite(pixelsPerSecond) ||
    pixelsPerSecond <= 0
  ) return null;

  const requestedDuration = Math.max(
    0,
    originalDuration - deltaPixels / pixelsPerSecond
  );
  const maximum = getCrossDissolveInMaxDuration(
    clips,
    incomingClipId,
    minimumClipDuration,
    sourceIsStill
  );

  if (requestedDuration > 0 && maximum <= 0) return null;

  return applyClipTransitionIn(
    clips,
    incomingClipId,
    requestedDuration > 0
      ? Math.min(requestedDuration, maximum)
      : 0,
    transitionType,
    direction,
    minimumClipDuration,
    sourceIsStill
  );
}
