export const MIN_SQUASH_STRETCH = 0.5;
export const MAX_SQUASH_STRETCH = 2;

export interface SquashStretch {
  /**
   * Scale along the primary deformation axis.
   * Values below 1 squash; values above 1 stretch.
   */
  amount: number;
  /** Primary deformation axis, in degrees. */
  angle: number;
}

export interface SquashStretchScales {
  scaleX: number;
  scaleY: number;
}

export const DEFAULT_SQUASH_STRETCH: SquashStretch = {
  amount: 1,
  angle: 0
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function normalizeDeformationAngle(angle: number): number {
  if (!Number.isFinite(angle)) return 0;
  return ((angle + 180) % 360 + 360) % 360 - 180;
}

export function normalizeSquashStretch(value: unknown): SquashStretch {
  if (!isRecord(value)) return { ...DEFAULT_SQUASH_STRETCH };

  const amount = typeof value.amount === "number" && Number.isFinite(value.amount)
    ? clamp(value.amount, MIN_SQUASH_STRETCH, MAX_SQUASH_STRETCH)
    : DEFAULT_SQUASH_STRETCH.amount;

  const angle = typeof value.angle === "number" && Number.isFinite(value.angle)
    ? normalizeDeformationAngle(value.angle)
    : DEFAULT_SQUASH_STRETCH.angle;

  return { amount, angle };
}

/**
 * Returns area-preserving deformation scales.
 * The product of the two scales is always 1.
 */
export function getSquashStretchScales(
  value: unknown
): SquashStretchScales {
  const deformation = normalizeSquashStretch(value);

  return {
    scaleX: deformation.amount,
    scaleY: 1 / deformation.amount
  };
}

export function interpolateSquashStretch(
  from: unknown,
  to: unknown,
  progress: number
): SquashStretch {
  const start = normalizeSquashStretch(from);
  const end = normalizeSquashStretch(to);
  const t = Number.isFinite(progress) ? clamp(progress, 0, 1) : 0;

  // Interpolate across the shortest angular path to avoid full rotations
  // when moving between equivalent orientations such as 179° and -179°.
  const angleDelta = normalizeDeformationAngle(end.angle - start.angle);

  return {
    amount: start.amount + (end.amount - start.amount) * t,
    angle: normalizeDeformationAngle(start.angle + angleDelta * t)
  };
}


export interface SquashStretchKeyframe {
  time: number;
  easing?: string;
  squashStretch?: unknown;
}

/**
 * Evaluate deformation independently from position and dimensions.
 * The supplied easing function keeps deformation timing consistent with
 * the animation segment's existing easing curve.
 */
export function evaluateSquashStretchKeyframes(
  keyframes: readonly SquashStretchKeyframe[],
  time: number,
  easeProgress: (progress: number, easing?: string) => number = progress => progress
): SquashStretch {
  const frames = keyframes
    .filter(frame => Number.isFinite(frame.time))
    .slice()
    .sort((a, b) => a.time - b.time);

  if (frames.length === 0) return { ...DEFAULT_SQUASH_STRETCH };

  const currentTime = Number.isFinite(time) ? time : 0;
  const value = (frame: SquashStretchKeyframe) =>
    normalizeSquashStretch(frame.squashStretch);

  if (currentTime <= frames[0].time) return value(frames[0]);

  const last = frames[frames.length - 1];
  if (currentTime >= last.time) return value(last);

  const rightIndex = frames.findIndex(frame => frame.time >= currentTime);
  const left = frames[rightIndex - 1];
  const right = frames[rightIndex];

  if (!left || !right) return { ...DEFAULT_SQUASH_STRETCH };

  const span = right.time - left.time;
  if (span <= 0) return value(right);

  const rawProgress = (currentTime - left.time) / span;
  const easedProgress = easeProgress(rawProgress, left.easing);

  return interpolateSquashStretch(
    value(left),
    value(right),
    Number.isFinite(easedProgress) ? easedProgress : rawProgress
  );
}


export interface CartoonMotionProfile {
  anticipation: number;
  overshoot: number;
  followThrough: number;
}

export interface CartoonMotionPose {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
}

export interface CartoonMotionSample {
  progress: number;
  offsetX: number;
  offsetY: number;
  rotationOffset: number;
}

export const DEFAULT_CARTOON_MOTION: CartoonMotionProfile = {
  anticipation: 0,
  overshoot: 0,
  followThrough: 0
};

export function normalizeCartoonMotion(value: unknown): CartoonMotionProfile {
  if (!isRecord(value)) return { ...DEFAULT_CARTOON_MOTION };

  const readStrength = (candidate: unknown): number =>
    typeof candidate === "number" && Number.isFinite(candidate)
      ? clamp(candidate, 0, 1)
      : 0;

  return {
    anticipation: readStrength(value.anticipation),
    overshoot: readStrength(value.overshoot),
    followThrough: readStrength(value.followThrough)
  };
}

export function evaluateCartoonMotion(
  from: CartoonMotionPose,
  to: CartoonMotionPose,
  progress: number,
  profileValue: unknown
): CartoonMotionSample {
  const profile = normalizeCartoonMotion(profileValue);
  const t = Number.isFinite(progress) ? clamp(progress, 0, 1) : 0;

  const startX = from.x + from.width / 2;
  const startY = from.y + from.height / 2;
  const endX = to.x + to.width / 2;
  const endY = to.y + to.height / 2;

  const dx = endX - startX;
  const dy = endY - startY;
  const distance = Math.hypot(dx, dy);
  const directionX = distance > 0.0001 ? dx / distance : 0;
  const directionY = distance > 0.0001 ? dy / distance : 0;

  const size = Math.max(
    1,
    Math.min(
      Math.abs(from.width),
      Math.abs(from.height),
      Math.abs(to.width),
      Math.abs(to.height)
    )
  );

  const anticipationWindow = profile.anticipation * 0.2;
  let travelProgress = t;
  let offsetX = 0;
  let offsetY = 0;

  if (anticipationWindow > 0 && t < anticipationWindow) {
    const windUp = Math.sin(Math.PI * t / anticipationWindow);
    const distanceBack = size * 0.18 * profile.anticipation * windUp;

    offsetX -= directionX * distanceBack;
    offsetY -= directionY * distanceBack;
    travelProgress = 0;
  } else if (anticipationWindow > 0) {
    travelProgress = (t - anticipationWindow) / (1 - anticipationWindow);
  }

  if (profile.overshoot > 0 && travelProgress > 0.78) {
    const phase = clamp((travelProgress - 0.78) / 0.22, 0, 1);
    const envelope = Math.sin(Math.PI * phase);
    const extension = size * 0.18 * profile.overshoot * envelope;

    offsetX += directionX * extension;
    offsetY += directionY * extension;
  }

  let rotationOffset = 0;

  if (profile.followThrough > 0 && travelProgress > 0.65) {
    const phase = clamp((travelProgress - 0.65) / 0.35, 0, 1);
    const envelope = Math.sin(Math.PI * phase);

    const rotationDelta = normalizeDeformationAngle(
      (Number.isFinite(to.rotation) ? to.rotation : 0) -
      (Number.isFinite(from.rotation) ? from.rotation : 0)
    );

    const movementAngle = Math.atan2(dy, dx) * 180 / Math.PI;
    const swing = rotationDelta !== 0
      ? rotationDelta * 0.2
      : -movementAngle * 0.08;

    offsetX += -directionY * size * 0.035 *
      profile.followThrough * envelope;
    offsetY += directionX * size * 0.035 *
      profile.followThrough * envelope;

    rotationOffset = swing * profile.followThrough * envelope;
  }

  return { progress: travelProgress, offsetX, offsetY, rotationOffset };
}
