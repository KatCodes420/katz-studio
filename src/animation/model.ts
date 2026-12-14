import {
  evaluateCartoonMotion,
  type CartoonMotionProfile,
  type SquashStretch
} from "./cartoon";

export type AnimationObjectKind = "rect" | "ellipse" | "text" | "image";

export type AnimationTransform = {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
};

export type AnimationEasing =
  | "linear"
  | "ease-in"
  | "ease-out"
  | "ease-in-out"
  | "hold";

export type AnimationMotionPath = {
  control1X: number;
  control1Y: number;
  control2X: number;
  control2Y: number;
};

export type AnimationPathPoint = { x: number; y: number };
export type AnimationMotionPathHandle = "control1" | "control2";

export type AnimationKeyframe = AnimationTransform & {
  time: number;
  easing?: AnimationEasing;
  motionPath?: AnimationMotionPath;
  squashStretch?: SquashStretch;
  /** Cartoon accents applied from this keyframe toward the next. */
  cartoonMotion?: CartoonMotionProfile;
};

export type AnimationObject = AnimationTransform & {
  id: string;
  name: string;
  kind: AnimationObjectKind;
  fill: string;
  text: string;
  fontSize: number;
  imageData?: string;
  imageWidth?: number;
  imageHeight?: number;
  visible: boolean;
  locked: boolean;
  orientToPath?: boolean;
  keyframes: AnimationKeyframe[];
};

export type AnimationObjectPatch =
  Partial<Omit<AnimationObject, "id" | "keyframes">>;

export const ANIMATION_WIDTH = 1200;
export const ANIMATION_HEIGHT = 800;

export const ANIMATION_MAX_DIMENSION = 4096;
export const ANIMATION_MAX_PIXELS = 16777216;

export function isValidAnimationCanvasSize(width: number, height: number): boolean {
  return (
    Number.isInteger(width) &&
    Number.isInteger(height) &&
    width >= 16 &&
    height >= 16 &&
    width <= ANIMATION_MAX_DIMENSION &&
    height <= ANIMATION_MAX_DIMENSION &&
    width * height <= ANIMATION_MAX_PIXELS
  );
}

const COLORS = [
  "#818cf8",
  "#22c55e",
  "#f59e0b",
  "#ec4899",
  "#06b6d4",
  "#a78bfa"
];

export function createAnimationObject(
  id: string,
  kind: AnimationObjectKind,
  index: number
): AnimationObject {
  const number = index + 1;
  const name =
    kind === "rect" ? `Rectangle ${number}` :
    kind === "ellipse" ? `Ellipse ${number}` :
    kind === "image" ? `Image ${number}` :
    `Text ${number}`;

  return {
    id,
    name,
    kind,
    x: 300 + (index % 8) * 24,
    y: 200 + (index % 8) * 22,
    width: kind === "text" ? 360 : 240,
    height: kind === "text" ? 100 : 150,
    rotation: 0,
    opacity: 1,
    fill: COLORS[index % COLORS.length],
    text: kind === "text" ? "Your text" : "",
    fontSize: 64,
    visible: true,
    locked: false,
    orientToPath: false,
    keyframes: []
  };
}


export function createAnimationImageObject(
  id: string,
  name: string,
  imageData: string,
  naturalWidth: number,
  naturalHeight: number,
  index: number,
  canvasWidth = ANIMATION_WIDTH,
  canvasHeight = ANIMATION_HEIGHT
): AnimationObject {
  const sourceWidth = Math.max(1, naturalWidth);
  const sourceHeight = Math.max(1, naturalHeight);
  const scale = Math.min(
    1,
    480 / sourceWidth,
    360 / sourceHeight,
    Math.sqrt(16000000 / (sourceWidth * sourceHeight))
  );
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));

  return {
    ...createAnimationObject(id, "image", index),
    name: name.trim() || `Image ${index + 1}`,
    x: Math.round((canvasWidth - width) / 2),
    y: Math.round((canvasHeight - height) / 2),
    width,
    height,
    imageData,
    imageWidth: sourceWidth,
    imageHeight: sourceHeight,
    fill: "#ffffff",
    text: ""
  };
}

export function easeAnimationProgress(
  progress: number,
  easing: AnimationEasing = "linear"
): number {
  const t = Math.max(0, Math.min(1, progress));

  switch (easing) {
    case "ease-in":
      return t * t;
    case "ease-out":
      return 1 - (1 - t) * (1 - t);
    case "ease-in-out":
      return t < 0.5
        ? 2 * t * t
        : 1 - Math.pow(-2 * t + 2, 2) / 2;
    case "hold":
      return 0;
    case "linear":
    default:
      return t;
  }
}

export function getAnimationMotionPathControls(
  startFrame: AnimationKeyframe,
  endFrame: AnimationKeyframe
) {
  const start = {
    x: startFrame.x + startFrame.width / 2,
    y: startFrame.y + startFrame.height / 2
  };
  const end = {
    x: endFrame.x + endFrame.width / 2,
    y: endFrame.y + endFrame.height / 2
  };
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const path = startFrame.motionPath;

  return {
    start,
    control1: {
      x: start.x + (path?.control1X ?? dx / 3),
      y: start.y + (path?.control1Y ?? dy / 3)
    },
    control2: {
      x: end.x + (path?.control2X ?? -dx / 3),
      y: end.y + (path?.control2Y ?? -dy / 3)
    },
    end
  };
}

function cubicBezier(p0: number, p1: number, p2: number, p3: number, t: number) {
  const u = 1 - t;
  return u * u * u * p0 +
    3 * u * u * t * p1 +
    3 * u * t * t * p2 +
    t * t * t * p3;
}

function cubicBezierDerivative(p0: number, p1: number, p2: number, p3: number, t: number) {
  const u = 1 - t;
  return 3 * (
    u * u * (p1 - p0) +
    2 * u * t * (p2 - p1) +
    t * t * (p3 - p2)
  );
}

export function updateAnimationMotionPath(
  object: AnimationObject,
  time: number,
  handle: AnimationMotionPathHandle,
  point: AnimationPathPoint
): AnimationObject {
  if (!Number.isFinite(time) || !Number.isFinite(point.x) || !Number.isFinite(point.y)) {
    return object;
  }

  const sorted = [...object.keyframes].sort((a, b) => a.time - b.time);
  const index = sorted.findIndex(frame => Math.abs(frame.time - time) <= 0.001);

  if (index < 0 || index >= sorted.length - 1) return object;

  const startFrame = sorted[index];
  const endFrame = sorted[index + 1];
  const controls = getAnimationMotionPathControls(startFrame, endFrame);

  const motionPath: AnimationMotionPath = {
    control1X: startFrame.motionPath?.control1X ?? controls.control1.x - controls.start.x,
    control1Y: startFrame.motionPath?.control1Y ?? controls.control1.y - controls.start.y,
    control2X: startFrame.motionPath?.control2X ?? controls.control2.x - controls.end.x,
    control2Y: startFrame.motionPath?.control2Y ?? controls.control2.y - controls.end.y
  };

  if (handle === "control1") {
    motionPath.control1X = point.x - controls.start.x;
    motionPath.control1Y = point.y - controls.start.y;
  } else {
    motionPath.control2X = point.x - controls.end.x;
    motionPath.control2Y = point.y - controls.end.y;
  }

  return {
    ...object,
    keyframes: object.keyframes.map(frame =>
      Math.abs(frame.time - startFrame.time) <= 0.001
        ? { ...frame, motionPath }
        : frame
    )
  };
}

export function evaluateAnimationTransform(
  object: AnimationObject,
  time: number
): AnimationTransform {
  const base: AnimationTransform = {
    x: object.x,
    y: object.y,
    width: object.width,
    height: object.height,
    rotation: object.rotation,
    opacity: object.opacity
  };

  const frames = object.keyframes
    .filter(frame => Number.isFinite(frame.time))
    .slice()
    .sort((a, b) => a.time - b.time);

  if (frames.length === 0) return base;

  const values = (frame: AnimationKeyframe): AnimationTransform => ({
    x: frame.x,
    y: frame.y,
    width: frame.width,
    height: frame.height,
    rotation: frame.rotation,
    opacity: frame.opacity
  });

  if (time <= frames[0].time) return values(frames[0]);
  if (time >= frames[frames.length - 1].time) {
    return values(frames[frames.length - 1]);
  }

  const rightIndex = frames.findIndex(frame => frame.time >= time);
  const left = frames[rightIndex - 1];
  const right = frames[rightIndex];

  if (!left || !right) return base;

  const span = right.time - left.time;
  if (span <= 0 || time >= right.time) return values(right);

  const easedProgress = easeAnimationProgress(
    (time - left.time) / span,
    left.easing ?? "linear"
  );
  const a = values(left);
  const b = values(right);
  const motion = evaluateCartoonMotion(
    a,
    b,
    easedProgress,
    left.cartoonMotion
  );
  const progress = motion.progress;
  const controls = getAnimationMotionPathControls(left, right);

  const centerX = cubicBezier(
    controls.start.x, controls.control1.x,
    controls.control2.x, controls.end.x, progress
  ) + motion.offsetX;
  const centerY = cubicBezier(
    controls.start.y, controls.control1.y,
    controls.control2.y, controls.end.y, progress
  ) + motion.offsetY;

  const width = a.width + (b.width - a.width) * progress;
  const height = a.height + (b.height - a.height) * progress;
  let rotation = a.rotation + (b.rotation - a.rotation) * progress + motion.rotationOffset;

  if (object.orientToPath) {
    const dx = cubicBezierDerivative(
      controls.start.x, controls.control1.x,
      controls.control2.x, controls.end.x, progress
    );
    const dy = cubicBezierDerivative(
      controls.start.y, controls.control1.y,
      controls.control2.y, controls.end.y, progress
    );

    if (Math.hypot(dx, dy) > 0.0001) {
      rotation += Math.atan2(dy, dx) * 180 / Math.PI;
    }
  }

  return {
    x: centerX - width / 2,
    y: centerY - height / 2,
    width,
    height,
    rotation,
    opacity: a.opacity + (b.opacity - a.opacity) * progress
  };
}

export function upsertAnimationKeyframe(
  object: AnimationObject,
  time: number,
  override?: AnimationTransform
): AnimationObject {
  const safeTime = Number.isFinite(time) ? Math.max(0, time) : 0;
  const transform = override ?? evaluateAnimationTransform(object, safeTime);

  const existingFrame = object.keyframes.find(
    item => Math.abs(item.time - safeTime) <= 0.001
  );
  const previousFrame = object.keyframes
    .filter(item => item.time < safeTime - 0.001)
    .sort((a, b) => a.time - b.time)
    .pop();
  const cartoonMotion =
    existingFrame?.cartoonMotion ?? previousFrame?.cartoonMotion;

  const frame: AnimationKeyframe = {
    time: safeTime,
    ...transform,
    easing: existingFrame?.easing ?? "linear",
    motionPath: existingFrame?.motionPath,
    ...(existingFrame?.squashStretch
      ? { squashStretch: existingFrame.squashStretch }
      : {}),
    ...(cartoonMotion ? { cartoonMotion } : {})
  };

  const keyframes = [
    ...object.keyframes.filter(item => Math.abs(item.time - safeTime) > 0.001),
    frame
  ].sort((a, b) => a.time - b.time);

  return { ...object, keyframes };
}

export function updateAnimationKeyframeEasing(
  object: AnimationObject,
  time: number,
  easing: AnimationEasing
): AnimationObject {
  if (!Number.isFinite(time)) return object;

  const index = object.keyframes.findIndex(
    frame => Math.abs(frame.time - time) <= 0.001
  );

  if (index < 0) return object;

  return {
    ...object,
    keyframes: object.keyframes.map((frame, frameIndex) =>
      frameIndex === index ? { ...frame, easing } : frame
    )
  };
}

export function updateAnimationObject(
  object: AnimationObject,
  patch: AnimationObjectPatch,
  time: number
): AnimationObject {
  const transformFields = [
    "x", "y", "width", "height", "rotation", "opacity"
  ] as const;

  const transformPatch: Partial<AnimationTransform> = {};
  const staticPatch: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(patch)) {
    if (transformFields.includes(key as typeof transformFields[number])) {
      (transformPatch as Record<string, number>)[key] = value as number;
    } else {
      staticPatch[key] = value;
    }
  }

  if (object.keyframes.length > 0 && Object.keys(transformPatch).length > 0) {
    const current = evaluateAnimationTransform(object, time);
    const nextTransform = { ...current, ...transformPatch };

    return upsertAnimationKeyframe(
      { ...object, ...staticPatch } as AnimationObject,
      time,
      nextTransform
    );
  }

  return { ...object, ...patch };
}

export function clampAnimationTime(time: number, duration: number): number {
  const safeDuration = Number.isFinite(duration)
    ? Math.max(0, duration)
    : 0;
  const safeTime = Number.isFinite(time) ? time : 0;

  return Math.max(0, Math.min(safeDuration, safeTime));
}
