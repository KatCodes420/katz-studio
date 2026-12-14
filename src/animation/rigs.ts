export const RIG_LIBRARY_VERSION = 1;
export const MAX_CHARACTER_RIGS = 100;
export const MAX_RIG_BONES = 128;
export const MAX_RIG_BINDINGS = 512;
export const MAX_RIG_KEYFRAMES = 2000;
export const MAX_RIG_IK_CONSTRAINTS = 128;
export const MAX_RIG_IK_KEYFRAMES = 2000;

export type RigEasing = "linear" | "ease-in" | "ease-out" | "ease-in-out" | "hold";
export type RigBindingTarget = "object" | "cel-drawing";

export interface RigBone {
  id: string;
  name: string;
  parentId: string | null;
  /**
   * Root coordinates are canvas coordinates.
   * Child coordinates are offsets from the parent's endpoint,
   * expressed in the parent's local coordinate system.
   */
  x: number;
  y: number;
  length: number;
  rotation: number;
  color: string;
}

export interface RigBonePose {
  boneId: string;
  rotation: number;
  lengthScale: number;
  /** Local translation from the bone's authored attachment point. */
  x?: number;
  y?: number;
  /** Independent local-axis scale multipliers. */
  scaleX?: number;
  scaleY?: number;
  /** Pivot in the bone's authored local coordinate frame. */
  pivotX?: number;
  pivotY?: number;
}

export interface RigFacialPose {
  leftEyeOpen: number;
  rightEyeOpen: number;
  mouthOpen: number;
  smile: number;
  mouthAssetId: string | null;
}

export type RigFacialSlotName = "leftEye" | "rightEye" | "mouth";

export interface RigFacialSlot {
  assetId: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RigFacialSetup {
  characterSheetId: string | null;
  leftEye: RigFacialSlot;
  rightEye: RigFacialSlot;
  mouth: RigFacialSlot;
}

export interface RigPoseKeyframe {
  id: string;
  time: number;
  easing: RigEasing;
  bones: RigBonePose[];
  facial?: RigFacialPose;
}

export interface RigBinding {
  id: string;
  boneId: string;
  targetType: RigBindingTarget;
  targetId: string;
  offsetX: number;
  offsetY: number;
  rotationOffset: number;
  scale: number;
}

export interface RigIKTargetKeyframe {
  id: string;
  time: number;
  x: number;
  y: number;
  easing: RigEasing;
}

export interface TwoBoneIKConstraint {
  id: string;
  rootBoneId: string;
  middleBoneId: string;
  endBoneId: string;
  targetX: number;
  targetY: number;
  targetKeyframes?: RigIKTargetKeyframe[];
  bendDirection: 1 | -1;
  enabled: boolean;
}

export interface RigBoneMirrorPair {
  leftBoneId: string;
  rightBoneId: string;
}

export interface CharacterRig {
  id: string;
  name: string;
  bones: RigBone[];
  bindings: RigBinding[];
  keyframes: RigPoseKeyframe[];
  constraints: TwoBoneIKConstraint[];
  /** Optional for compatibility with rigs saved before weight mirroring. */
  mirrorBonePairs?: RigBoneMirrorPair[];
  facialSetup?: RigFacialSetup;
}

export interface RigLibrary {
  version: 1;
  rigs: CharacterRig[];
}

export interface RigBoneWorldTransform {
  boneId: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  rotation: number;
  length: number;
  /** World-space pivot position. */
  worldPivotX: number;
  worldPivotY: number;
  /** Local-to-world linear transform: x' = a*x + c*y, y' = b*x + d*y. */
  matrixA: number;
  matrixB: number;
  matrixC: number;
  matrixD: number;
  /** Evaluated local pose values, retained for lossless pose editing. */
  poseRotation: number;
  poseLengthScale: number;
  poseX: number;
  poseY: number;
  poseScaleX: number;
  poseScaleY: number;
  posePivotX: number;
  posePivotY: number;
}

export interface RigBindingTransform {
  x: number;
  y: number;
  rotation: number;
  scale: number;
  scaleX: number;
  scaleY: number;
  a: number;
  b: number;
  c: number;
  d: number;
}

export interface TwoBoneIKSolution {
  rootRotation: number;
  middleRotation: number;
  elbowX: number;
  elbowY: number;
  endX: number;
  endY: number;
  reachable: boolean;
}

const RIG_EASINGS: readonly RigEasing[] = [
  "linear",
  "ease-in",
  "ease-out",
  "ease-in-out",
  "hold"
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validId(value: unknown): value is string {
  return typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= 160;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function finite(
  value: unknown,
  fallback: number,
  min = -100000,
  max = 100000
): number {
  return typeof value === "number" && Number.isFinite(value)
    ? clamp(value, min, max)
    : fallback;
}

function cleanText(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  return value.trim().slice(0, 160) || fallback;
}

export function createDefaultRigFacialSetup(): RigFacialSetup {
  return {
    characterSheetId: null,
    leftEye: { assetId: null, x: 390, y: 280, width: 160, height: 100 },
    rightEye: { assetId: null, x: 650, y: 280, width: 160, height: 100 },
    mouth: { assetId: null, x: 500, y: 430, width: 200, height: 120 }
  };
}

export const DEFAULT_RIG_FACIAL_POSE: RigFacialPose = {
  leftEyeOpen: 1,
  rightEyeOpen: 1,
  mouthOpen: 0,
  smile: 0,
  mouthAssetId: null
};

function normalizeRigFacialPose(value: unknown): RigFacialPose {
  const raw = isRecord(value) ? value : {};
  return {
    leftEyeOpen: finite(raw.leftEyeOpen, 1, 0, 1),
    rightEyeOpen: finite(raw.rightEyeOpen, 1, 0, 1),
    mouthOpen: finite(raw.mouthOpen, 0, 0, 1),
    smile: finite(raw.smile, 0, -1, 1),
    mouthAssetId: validId(raw.mouthAssetId) ? raw.mouthAssetId : null
  };
}

function normalizeRigFacialSetup(value: unknown): RigFacialSetup {
  const raw = isRecord(value) ? value : {};
  const defaults = createDefaultRigFacialSetup();

  function normalizeSlot(
    key: RigFacialSlotName,
    fallback: RigFacialSlot
  ): RigFacialSlot {
    const slot = isRecord(raw[key]) ? raw[key] : {};
    return {
      assetId: validId(slot.assetId) ? slot.assetId : null,
      x: finite(slot.x, fallback.x, -10000, 10000),
      y: finite(slot.y, fallback.y, -10000, 10000),
      width: finite(slot.width, fallback.width, 1, 8192),
      height: finite(slot.height, fallback.height, 1, 8192)
    };
  }

  return {
    characterSheetId: validId(raw.characterSheetId)
      ? raw.characterSheetId
      : null,
    leftEye: normalizeSlot("leftEye", defaults.leftEye),
    rightEye: normalizeSlot("rightEye", defaults.rightEye),
    mouth: normalizeSlot("mouth", defaults.mouth)
  };
}

export function normalizeRigAngle(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return ((value + 180) % 360 + 360) % 360 - 180;
}

const RIG_BONE_COLORS = [
  "#60A5FA", "#F472B6", "#34D399", "#FBBF24",
  "#A78BFA", "#FB7185", "#22D3EE", "#A3E635",
  "#C084FC", "#F97316", "#2DD4BF", "#E879F9",
  "#818CF8", "#4ADE80", "#F87171", "#38BDF8"
] as const;

function defaultRigBoneColor(id: string): string {
  let hash = 2166136261;
  for (let index = 0; index < id.length; index++) {
    hash = Math.imul(hash ^ id.charCodeAt(index), 16777619);
  }
  return RIG_BONE_COLORS[(hash >>> 0) % RIG_BONE_COLORS.length];
}

function normalizeRigBoneColor(value: unknown, id: string): string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)
    ? value.toUpperCase()
    : defaultRigBoneColor(id);
}

function uniqueRigBoneColor(
  existing: readonly RigBone[],
  requested: unknown,
  id: string
): string {
  const used = new Set(existing.map(bone => bone.color.toUpperCase()));
  const desired = normalizeRigBoneColor(requested, id);
  if (!used.has(desired)) return desired;

  return RIG_BONE_COLORS.find(color => !used.has(color)) ?? desired;
}

export function createRigLibrary(): RigLibrary {
  return { version: RIG_LIBRARY_VERSION, rigs: [] };
}

export function createCharacterRig(
  id: string,
  name = "Character Rig"
): CharacterRig {
  return {
    id,
    name: cleanText(name, "Character Rig"),
    bones: [],
    bindings: [],
    keyframes: [],
    constraints: [],
    mirrorBonePairs: [],
    facialSetup: createDefaultRigFacialSetup()
  };
}

/** Stores valid, non-overlapping left/right bone pairs. */
export function setRigFacialSetup(
  rig: CharacterRig,
  setup: RigFacialSetup
): CharacterRig {
  return { ...rig, facialSetup: normalizeRigFacialSetup(setup) };
}

export function setRigBoneMirrorPairs(
  rig: CharacterRig,
  pairs: readonly RigBoneMirrorPair[]
): CharacterRig {
  const validBoneIds = new Set(rig.bones.map(bone => bone.id));
  const usedBoneIds = new Set<string>();
  const mirrorBonePairs: RigBoneMirrorPair[] = [];

  for (const pair of pairs.slice(0, Math.floor(MAX_RIG_BONES / 2))) {
    if (
      !pair ||
      !validId(pair.leftBoneId) ||
      !validId(pair.rightBoneId) ||
      pair.leftBoneId === pair.rightBoneId ||
      !validBoneIds.has(pair.leftBoneId) ||
      !validBoneIds.has(pair.rightBoneId) ||
      usedBoneIds.has(pair.leftBoneId) ||
      usedBoneIds.has(pair.rightBoneId)
    ) {
      continue;
    }

    mirrorBonePairs.push({
      leftBoneId: pair.leftBoneId,
      rightBoneId: pair.rightBoneId
    });
    usedBoneIds.add(pair.leftBoneId);
    usedBoneIds.add(pair.rightBoneId);
  }

  return { ...rig, mirrorBonePairs };
}

export function createRigBone(
  id: string,
  name: string,
  parentId: string | null = null,
  x = 0,
  y = 0,
  length = 100,
  rotation = 0,
  color?: string
): RigBone {
  return {
    id,
    name: cleanText(name, "Bone"),
    parentId: validId(parentId) ? parentId : null,
    x: finite(x, 0),
    y: finite(y, 0),
    length: finite(length, 100, 1, 8192),
    rotation: normalizeRigAngle(finite(rotation, 0)),
    color: normalizeRigBoneColor(color, id)
  };
}

export function createRigPoseKeyframe(
  id: string,
  time: number,
  bones: RigBonePose[] = [],
  easing: RigEasing = "linear",
  facial?: RigFacialPose
): RigPoseKeyframe {
  return {
    id,
    time: finite(time, 0, 0, 1200),
    easing: RIG_EASINGS.includes(easing) ? easing : "linear",
    bones: bones.map(pose => ({
      boneId: pose.boneId,
      rotation: normalizeRigAngle(finite(pose.rotation, 0)),
      lengthScale: finite(pose.lengthScale, 1, 0.1, 10),
      x: finite(pose.x, 0, -8192, 8192),
      y: finite(pose.y, 0, -8192, 8192),
      scaleX: finite(pose.scaleX, 1, 0.1, 10),
      scaleY: finite(pose.scaleY, 1, 0.1, 10),
      pivotX: finite(pose.pivotX, 0, -8192, 8192),
      pivotY: finite(pose.pivotY, 0, -8192, 8192)
    })),
    ...(facial ? { facial: normalizeRigFacialPose(facial) } : {})
  };
}

export function createRigBinding(
  id: string,
  boneId: string,
  targetType: RigBindingTarget,
  targetId: string,
  offsetX = 0,
  offsetY = 0,
  rotationOffset = 0,
  scale = 1
): RigBinding {
  return {
    id,
    boneId,
    targetType,
    targetId,
    offsetX: finite(offsetX, 0),
    offsetY: finite(offsetY, 0),
    rotationOffset: normalizeRigAngle(finite(rotationOffset, 0)),
    scale: finite(scale, 1, 0.01, 100)
  };
}

export function createTwoBoneIKConstraint(
  id: string,
  rootBoneId: string,
  middleBoneId: string,
  endBoneId: string,
  targetX: number,
  targetY: number,
  bendDirection: 1 | -1 = 1
): TwoBoneIKConstraint {
  return {
    id,
    rootBoneId,
    middleBoneId,
    endBoneId,
    targetX: finite(targetX, 0),
    targetY: finite(targetY, 0),
    targetKeyframes: [],
    bendDirection: bendDirection === -1 ? -1 : 1,
    enabled: true
  };
}

export function addRigBone(
  rig: CharacterRig,
  bone: RigBone
): CharacterRig {
  if (
    !validId(bone.id) ||
    rig.bones.length >= MAX_RIG_BONES ||
    rig.bones.some(item => item.id === bone.id) ||
    (bone.parentId !== null &&
      !rig.bones.some(item => item.id === bone.parentId)) ||
    !Number.isFinite(bone.x) ||
    !Number.isFinite(bone.y) ||
    !Number.isFinite(bone.length) ||
    bone.length <= 0 ||
    !Number.isFinite(bone.rotation)
  ) {
    return rig;
  }

  return {
    ...rig,
    bones: [...rig.bones, createRigBone(
      bone.id,
      bone.name,
      bone.parentId,
      bone.x,
      bone.y,
      bone.length,
      bone.rotation,
      uniqueRigBoneColor(rig.bones, bone.color, bone.id)
    )]
  };
}

export function setRigKeyframe(
  rig: CharacterRig,
  keyframe: RigPoseKeyframe
): CharacterRig {
  if (
    !validId(keyframe.id) ||
    !Number.isFinite(keyframe.time) ||
    keyframe.time < 0 ||
    !Array.isArray(keyframe.bones)
  ) {
    return rig;
  }

  const boneIds = new Set(rig.bones.map(bone => bone.id));
  const usedBones = new Set<string>();
  const bones: RigBonePose[] = [];

  for (const pose of keyframe.bones) {
    if (
      !validId(pose.boneId) ||
      !boneIds.has(pose.boneId) ||
      usedBones.has(pose.boneId) ||
      !Number.isFinite(pose.rotation) ||
      !Number.isFinite(pose.lengthScale) ||
      (pose.x !== undefined && !Number.isFinite(pose.x)) ||
      (pose.y !== undefined && !Number.isFinite(pose.y)) ||
      (pose.scaleX !== undefined && !Number.isFinite(pose.scaleX)) ||
      (pose.scaleY !== undefined && !Number.isFinite(pose.scaleY)) ||
      (pose.pivotX !== undefined && !Number.isFinite(pose.pivotX)) ||
      (pose.pivotY !== undefined && !Number.isFinite(pose.pivotY))
    ) {
      continue;
    }

    usedBones.add(pose.boneId);
    bones.push({
      boneId: pose.boneId,
      rotation: normalizeRigAngle(pose.rotation),
      lengthScale: clamp(pose.lengthScale, 0.1, 10),
      x: finite(pose.x, 0, -8192, 8192),
      y: finite(pose.y, 0, -8192, 8192),
      scaleX: finite(pose.scaleX, 1, 0.1, 10),
      scaleY: finite(pose.scaleY, 1, 0.1, 10),
      pivotX: finite(pose.pivotX, 0, -8192, 8192),
      pivotY: finite(pose.pivotY, 0, -8192, 8192)
    });
  }

  const existingIndex = rig.keyframes.findIndex(frame =>
    frame.id === keyframe.id ||
    Math.abs(frame.time - keyframe.time) < 0.001
  );
  const existingFacial = existingIndex >= 0
    ? rig.keyframes[existingIndex].facial
    : undefined;

  const normalized = createRigPoseKeyframe(
    keyframe.id,
    keyframe.time,
    bones,
    keyframe.easing,
    keyframe.facial ?? existingFacial
  );

  if (existingIndex < 0 && rig.keyframes.length >= MAX_RIG_KEYFRAMES) {
    return rig;
  }

  const keyframes = [...rig.keyframes];

  if (existingIndex >= 0) {
    keyframes[existingIndex] = normalized;
  } else {
    keyframes.push(normalized);
  }

  keyframes.sort((a, b) => a.time - b.time);
  return { ...rig, keyframes };
}

export function removeRigKeyframe(
  rig: CharacterRig,
  keyframeId: string
): CharacterRig {
  if (!rig.keyframes.some(frame => frame.id === keyframeId)) {
    return rig;
  }

  return {
    ...rig,
    keyframes: rig.keyframes.filter(frame => frame.id !== keyframeId)
  };
}

function isValidIKChain(
  bones: readonly RigBone[],
  constraint: TwoBoneIKConstraint
): boolean {
  const root = bones.find(bone => bone.id === constraint.rootBoneId);
  const middle = bones.find(bone => bone.id === constraint.middleBoneId);
  const end = bones.find(bone => bone.id === constraint.endBoneId);

  return Boolean(
    root &&
    middle &&
    end &&
    root.id !== middle.id &&
    root.id !== end.id &&
    middle.id !== end.id &&
    middle.parentId === root.id &&
    end.parentId === middle.id
  );
}

export function addRigBinding(
  rig: CharacterRig,
  binding: RigBinding
): CharacterRig {
  if (
    !validId(binding.id) ||
    !validId(binding.targetId) ||
    !rig.bones.some(bone => bone.id === binding.boneId) ||
    !["object", "cel-drawing"].includes(binding.targetType) ||
    rig.bindings.length >= MAX_RIG_BINDINGS ||
    rig.bindings.some(item =>
      item.id === binding.id ||
      (item.targetType === binding.targetType &&
        item.targetId === binding.targetId)
    ) ||
    ![
      binding.offsetX,
      binding.offsetY,
      binding.rotationOffset,
      binding.scale
    ].every(Number.isFinite) ||
    binding.scale <= 0
  ) {
    return rig;
  }

  return {
    ...rig,
    bindings: [...rig.bindings, { ...binding }]
  };
}

export function addTwoBoneIKConstraint(
  rig: CharacterRig,
  constraint: TwoBoneIKConstraint
): CharacterRig {
  if (
    !validId(constraint.id) ||
    rig.constraints.length >= MAX_RIG_IK_CONSTRAINTS ||
    rig.constraints.some(item => item.id === constraint.id) ||
    ![
      constraint.targetX,
      constraint.targetY
    ].every(Number.isFinite) ||
    !isValidIKChain(rig.bones, constraint)
  ) {
    return rig;
  }

  return {
    ...rig,
    constraints: [
      ...rig.constraints,
      {
        ...constraint,
        targetKeyframes: normalizeRigIKTargetKeyframes(
          constraint.targetKeyframes
        )
      }
    ]
  };
}

export function updateTwoBoneIKConstraint(
  rig: CharacterRig,
  constraintId: string,
  patch: Partial<Pick<
    TwoBoneIKConstraint,
    | "rootBoneId"
    | "middleBoneId"
    | "endBoneId"
    | "targetX"
    | "targetY"
    | "bendDirection"
    | "enabled"
  >>
): CharacterRig {
  const current = rig.constraints.find(item => item.id === constraintId);
  if (!current) return rig;

  const updated = { ...current, ...patch };

  if (
    ![
      updated.targetX,
      updated.targetY
    ].every(Number.isFinite) ||
    ![1, -1].includes(updated.bendDirection) ||
    typeof updated.enabled !== "boolean" ||
    !isValidIKChain(rig.bones, updated)
  ) {
    return rig;
  }

  return {
    ...rig,
    constraints: rig.constraints.map(item =>
      item.id === constraintId ? updated : item
    )
  };
}

export function removeTwoBoneIKConstraint(
  rig: CharacterRig,
  constraintId: string
): CharacterRig {
  if (!rig.constraints.some(item => item.id === constraintId)) {
    return rig;
  }

  return {
    ...rig,
    constraints: rig.constraints.filter(item => item.id !== constraintId)
  };
}

export function createRigIKTargetKeyframe(
  id: string,
  time: number,
  x: number,
  y: number,
  easing: RigEasing = "linear"
): RigIKTargetKeyframe {
  return {
    id,
    time: finite(time, 0, 0, 1200),
    x: finite(x, 0, -1000000, 1000000),
    y: finite(y, 0, -1000000, 1000000),
    easing: RIG_EASINGS.includes(easing) ? easing : "linear"
  };
}


function normalizeRigBoneMatchName(value: string): string {
  return value.normalize("NFKC").trim().toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

function getRigBoneHierarchyPath(
  rig: Pick<CharacterRig, "bones">,
  boneId: string
): string {
  const boneMap = new Map(rig.bones.map(bone => [bone.id, bone]));
  const segments: string[] = [];
  const visited = new Set<string>();
  let current = boneMap.get(boneId);

  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    const name = normalizeRigBoneMatchName(current.name);
    if (!name) return "";
    segments.push(name);
    current = current.parentId ? boneMap.get(current.parentId) : undefined;
  }

  return segments.reverse().join("/");
}

/**
 * Suggests source-to-target bone matches.
 * Stable IDs take priority, followed by unique hierarchy paths, then
 * unique normalized bone names. Ambiguous names are deliberately omitted.
 */
export function suggestRigBoneMap(
  sourceRig: Pick<CharacterRig, "bones">,
  targetRig: Pick<CharacterRig, "bones">
): Record<string, string> {
  const targetIds = new Set(targetRig.bones.map(bone => bone.id));
  const targetByName = new Map<string, RigBone[]>();
  const targetByPath = new Map<string, RigBone[]>();

  function addIndex(
    index: Map<string, RigBone[]>,
    key: string,
    bone: RigBone
  ) {
    if (!key) return;
    const matches = index.get(key) ?? [];
    matches.push(bone);
    index.set(key, matches);
  }

  for (const bone of targetRig.bones) {
    addIndex(targetByName, normalizeRigBoneMatchName(bone.name), bone);
    addIndex(targetByPath, getRigBoneHierarchyPath(targetRig, bone.id), bone);
  }

  const result: Record<string, string> = {};

  for (const sourceBone of sourceRig.bones) {
    if (targetIds.has(sourceBone.id)) {
      result[sourceBone.id] = sourceBone.id;
      continue;
    }

    const path = getRigBoneHierarchyPath(sourceRig, sourceBone.id);
    const pathMatches = path ? targetByPath.get(path) ?? [] : [];

    if (pathMatches.length === 1) {
      result[sourceBone.id] = pathMatches[0].id;
      continue;
    }

    const name = normalizeRigBoneMatchName(sourceBone.name);
    const nameMatches = targetByName.get(name) ?? [];

    if (nameMatches.length === 1) {
      result[sourceBone.id] = nameMatches[0].id;
    }
  }

  return result;
}

export function normalizeRigIKTargetKeyframes(
  value: unknown,
  duration = 1200
): RigIKTargetKeyframe[] {
  if (!Array.isArray(value)) return [];

  const safeDuration = Number.isFinite(duration)
    ? clamp(duration, 0, 1200)
    : 1200;
  const result: RigIKTargetKeyframe[] = [];
  const usedIds = new Set<string>();
  const usedTimes = new Set<number>();

  for (const raw of value.slice(0, MAX_RIG_IK_KEYFRAMES)) {
    if (
      !isRecord(raw) ||
      !validId(raw.id) ||
      !Number.isFinite(raw.time) ||
      !Number.isFinite(raw.x) ||
      !Number.isFinite(raw.y) ||
      usedIds.has(raw.id)
    ) {
      continue;
    }

    const frame = createRigIKTargetKeyframe(
      raw.id,
      finite(raw.time, 0, 0, safeDuration),
      raw.x as number,
      raw.y as number,
      RIG_EASINGS.includes(raw.easing as RigEasing)
        ? raw.easing as RigEasing
        : "linear"
    );
    const timeKey = Math.round(frame.time * 1000);

    if (usedTimes.has(timeKey)) continue;

    result.push(frame);
    usedIds.add(frame.id);
    usedTimes.add(timeKey);
  }

  return result.sort((a, b) => a.time - b.time);
}

export function setRigIKTargetKeyframe(
  constraint: TwoBoneIKConstraint,
  keyframe: RigIKTargetKeyframe
): TwoBoneIKConstraint {
  if (
    !validId(keyframe.id) ||
    !Number.isFinite(keyframe.time) ||
    keyframe.time < 0 ||
    !Number.isFinite(keyframe.x) ||
    !Number.isFinite(keyframe.y)
  ) {
    return constraint;
  }

  const normalized = createRigIKTargetKeyframe(
    keyframe.id,
    keyframe.time,
    keyframe.x,
    keyframe.y,
    keyframe.easing
  );
  const keyframes = normalizeRigIKTargetKeyframes(
    constraint.targetKeyframes
  );
  const index = keyframes.findIndex(frame =>
    frame.id === normalized.id ||
    Math.abs(frame.time - normalized.time) < 0.001
  );

  if (index < 0 && keyframes.length >= MAX_RIG_IK_KEYFRAMES) {
    return constraint;
  }

  if (index >= 0) {
    keyframes[index] = normalized;
  } else {
    keyframes.push(normalized);
  }

  keyframes.sort((a, b) => a.time - b.time);
  return { ...constraint, targetKeyframes: keyframes };
}

export function removeRigIKTargetKeyframe(
  constraint: TwoBoneIKConstraint,
  keyframeId: string
): TwoBoneIKConstraint {
  const keyframes = constraint.targetKeyframes ?? [];
  const updated = keyframes.filter(frame => frame.id !== keyframeId);

  return updated.length === keyframes.length
    ? constraint
    : { ...constraint, targetKeyframes: updated };
}

export function evaluateRigIKTarget(
  constraint: TwoBoneIKConstraint,
  time: number
): { x: number; y: number } {
  const frames = normalizeRigIKTargetKeyframes(
    constraint.targetKeyframes
  );
  const safeTime = Number.isFinite(time) ? Math.max(0, time) : 0;

  if (frames.length === 0) {
    return { x: constraint.targetX, y: constraint.targetY };
  }

  if (safeTime <= frames[0].time) {
    return { x: frames[0].x, y: frames[0].y };
  }

  const last = frames[frames.length - 1];

  if (safeTime >= last.time) {
    return { x: last.x, y: last.y };
  }

  const rightIndex = frames.findIndex(frame => frame.time >= safeTime);
  const left = frames[rightIndex - 1];
  const right = frames[rightIndex];

  if (!left || !right) {
    return { x: last.x, y: last.y };
  }

  const span = right.time - left.time;
  if (span <= 0) return { x: right.x, y: right.y };

  const progress = easeRigProgress(
    (safeTime - left.time) / span,
    left.easing
  );

  return {
    x: left.x + (right.x - left.x) * progress,
    y: left.y + (right.y - left.y) * progress
  };
}

function easeRigProgress(progress: number, easing: RigEasing): number {
  const t = clamp(progress, 0, 1);

  switch (easing) {
    case "ease-in":
      return t * t;
    case "ease-out":
      return 1 - (1 - t) * (1 - t);
    case "ease-in-out":
      return t * t * (3 - 2 * t);
    case "hold":
      return 0;
    default:
      return t;
  }
}

interface RigLinearMatrix {
  a: number;
  b: number;
  c: number;
  d: number;
}

function multiplyRigMatrices(
  left: RigLinearMatrix,
  right: RigLinearMatrix
): RigLinearMatrix {
  return {
    a: left.a * right.a + left.c * right.b,
    b: left.b * right.a + left.d * right.b,
    c: left.a * right.c + left.c * right.d,
    d: left.b * right.c + left.d * right.d
  };
}

function rigRotationMatrix(degrees: number): RigLinearMatrix {
  const radians = degrees * Math.PI / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return { a: cos, b: sin, c: -sin, d: cos };
}

function transformRigPoint(
  matrix: RigLinearMatrix,
  x: number,
  y: number
): { x: number; y: number } {
  return {
    x: matrix.a * x + matrix.c * y,
    y: matrix.b * x + matrix.d * y
  };
}

function poseMap(frame: RigPoseKeyframe): Map<string, RigBonePose> {
  return new Map(frame.bones.map(pose => [pose.boneId, {
    ...pose,
    x: finite(pose.x, 0, -8192, 8192),
    y: finite(pose.y, 0, -8192, 8192),
    scaleX: finite(pose.scaleX, 1, 0.1, 10),
    scaleY: finite(pose.scaleY, 1, 0.1, 10),
    pivotX: finite(pose.pivotX, 0, -8192, 8192),
    pivotY: finite(pose.pivotY, 0, -8192, 8192)
  }]));
}

function evaluatePoseAtTime(
  rig: CharacterRig,
  time: number
): Map<string, RigBonePose> {
  const frames = rig.keyframes
    .filter(frame => Number.isFinite(frame.time))
    .slice()
    .sort((a, b) => a.time - b.time);

  if (frames.length === 0) return new Map();
  if (time <= frames[0].time) return poseMap(frames[0]);
  if (time >= frames[frames.length - 1].time) {
    return poseMap(frames[frames.length - 1]);
  }

  const rightIndex = frames.findIndex(frame => frame.time >= time);
  const left = frames[rightIndex - 1];
  const right = frames[rightIndex];

  if (!left || !right) return new Map();

  const span = right.time - left.time;
  if (span <= 0) return poseMap(right);

  const progress = easeRigProgress(
    (time - left.time) / span,
    left.easing
  );
  const start = poseMap(left);
  const end = poseMap(right);
  const boneIds = new Set([...start.keys(), ...end.keys()]);
  const result = new Map<string, RigBonePose>();

  for (const boneId of boneIds) {
    const a = start.get(boneId) ?? {
      boneId,
      rotation: 0,
      lengthScale: 1,
      x: 0,
      y: 0,
      scaleX: 1,
      scaleY: 1,
      pivotX: 0,
      pivotY: 0
    };
    const b = end.get(boneId) ?? {
      boneId,
      rotation: 0,
      lengthScale: 1,
      x: 0,
      y: 0,
      scaleX: 1,
      scaleY: 1,
      pivotX: 0,
      pivotY: 0
    };
    const angleDelta = normalizeRigAngle(b.rotation - a.rotation);

    result.set(boneId, {
      boneId,
      rotation: normalizeRigAngle(a.rotation + angleDelta * progress),
      lengthScale: a.lengthScale +
        (b.lengthScale - a.lengthScale) * progress,
      x: (a.x ?? 0) + ((b.x ?? 0) - (a.x ?? 0)) * progress,
      y: (a.y ?? 0) + ((b.y ?? 0) - (a.y ?? 0)) * progress,
      scaleX: (a.scaleX ?? 1) +
        ((b.scaleX ?? 1) - (a.scaleX ?? 1)) * progress,
      scaleY: (a.scaleY ?? 1) +
        ((b.scaleY ?? 1) - (a.scaleY ?? 1)) * progress,
      pivotX: (a.pivotX ?? 0) +
        ((b.pivotX ?? 0) - (a.pivotX ?? 0)) * progress,
      pivotY: (a.pivotY ?? 0) +
        ((b.pivotY ?? 0) - (a.pivotY ?? 0)) * progress
    });
  }

  return result;
}

/**
 * Evaluates a local-space bone hierarchy into canvas-space line segments.
 * Child offsets are rotated by the parent's world rotation.
 */
/**
 * Evaluates animated eye and mouth controls. Continuous channels interpolate
 * with rig easing; discrete mouth/viseme assets hold until the next key.
 */
export function evaluateRigFacialPose(
  rig: CharacterRig,
  time: number
): RigFacialPose {
  const frames = rig.keyframes
    .filter(frame => frame.facial && Number.isFinite(frame.time))
    .slice()
    .sort((a, b) => a.time - b.time);

  if (frames.length === 0) return { ...DEFAULT_RIG_FACIAL_POSE };

  const safeTime = Number.isFinite(time) ? Math.max(0, time) : 0;
  if (safeTime <= frames[0].time) return { ...frames[0].facial! };
  if (safeTime >= frames[frames.length - 1].time) {
    return { ...frames[frames.length - 1].facial! };
  }

  const rightIndex = frames.findIndex(frame => frame.time >= safeTime);
  const left = frames[rightIndex - 1];
  const right = frames[rightIndex];
  if (!left || !right) return { ...DEFAULT_RIG_FACIAL_POSE };

  const span = right.time - left.time;
  if (span <= 0) return { ...right.facial! };

  const a = left.facial!;
  const b = right.facial!;
  const progress = easeRigProgress((safeTime - left.time) / span, left.easing);
  const blend = (from: number, to: number) =>
    from + (to - from) * progress;

  return {
    leftEyeOpen: blend(a.leftEyeOpen, b.leftEyeOpen),
    rightEyeOpen: blend(a.rightEyeOpen, b.rightEyeOpen),
    mouthOpen: blend(a.mouthOpen, b.mouthOpen),
    smile: blend(a.smile, b.smile),
    mouthAssetId: progress >= 1 ? b.mouthAssetId : a.mouthAssetId
  };
}

function evaluateRigHierarchy(
  rig: CharacterRig,
  poses: Map<string, RigBonePose>
): RigBoneWorldTransform[] {
  const evaluated = new Map<string, RigBoneWorldTransform>();
  const pending = new Map(rig.bones.map(bone => [bone.id, bone]));
  const identity: RigLinearMatrix = { a: 1, b: 0, c: 0, d: 1 };

  for (let pass = 0; pending.size > 0 && pass <= rig.bones.length; pass++) {
    let progressed = false;

    for (const [id, bone] of pending) {
      const parent = bone.parentId
        ? evaluated.get(bone.parentId)
        : undefined;

      if (bone.parentId && !parent) continue;

      const pose = poses.get(id);
      const parentMatrix: RigLinearMatrix = parent
        ? {
            a: parent.matrixA,
            b: parent.matrixB,
            c: parent.matrixC,
            d: parent.matrixD
          }
        : identity;

      const localX = bone.x + (pose?.x ?? 0);
      const localY = bone.y + (pose?.y ?? 0);
      const parentOffset = transformRigPoint(parentMatrix, localX, localY);
      const baseX = parent
        ? parent.endX + parentOffset.x
        : localX;
      const baseY = parent
        ? parent.endY + parentOffset.y
        : localY;

      const pivotX = pose?.pivotX ?? 0;
      const pivotY = pose?.pivotY ?? 0;
      const scaleX = pose?.scaleX ?? 1;
      const scaleY = pose?.scaleY ?? 1;
      const poseRotation = pose?.rotation ?? 0;
      const lengthScale = pose?.lengthScale ?? 1;

      // The pivot is fixed in the bone's authored local frame.
      const restOrientation = multiplyRigMatrices(
        parentMatrix,
        rigRotationMatrix(bone.rotation)
      );
      const worldMatrix = multiplyRigMatrices(
        multiplyRigMatrices(
          restOrientation,
          rigRotationMatrix(poseRotation)
        ),
        { a: scaleX, b: 0, c: 0, d: scaleY }
      );

      const pivotOffset = transformRigPoint(
        restOrientation,
        pivotX,
        pivotY
      );
      const worldPivotX = baseX + pivotOffset.x;
      const worldPivotY = baseY + pivotOffset.y;

      const startOffset = transformRigPoint(
        worldMatrix,
        -pivotX,
        -pivotY
      );
      const endOffset = transformRigPoint(
        worldMatrix,
        bone.length * lengthScale - pivotX,
        -pivotY
      );

      const startX = worldPivotX + startOffset.x;
      const startY = worldPivotY + startOffset.y;
      const endX = worldPivotX + endOffset.x;
      const endY = worldPivotY + endOffset.y;
      const worldRotation = Math.atan2(
        worldMatrix.b,
        worldMatrix.a
      ) * 180 / Math.PI;

      evaluated.set(id, {
        boneId: id,
        startX,
        startY,
        endX,
        endY,
        rotation: normalizeRigAngle(worldRotation),
        length: Math.hypot(endX - startX, endY - startY),
        worldPivotX,
        worldPivotY,
        matrixA: worldMatrix.a,
        matrixB: worldMatrix.b,
        matrixC: worldMatrix.c,
        matrixD: worldMatrix.d,
        poseRotation,
        poseLengthScale: lengthScale,
        poseX: pose?.x ?? 0,
        poseY: pose?.y ?? 0,
        poseScaleX: scaleX,
        poseScaleY: scaleY,
        posePivotX: pivotX,
        posePivotY: pivotY
      });

      pending.delete(id);
      progressed = true;
    }

    if (!progressed) break;
  }

  return rig.bones
    .map(bone => evaluated.get(bone.id))
    .filter((transform): transform is RigBoneWorldTransform =>
      transform !== undefined
    );
}

/** Evaluates the authored rest skeleton, ignoring keyframes and constraints. */
export function evaluateRigRestPose(
  rig: CharacterRig
): RigBoneWorldTransform[] {
  return evaluateRigHierarchy(rig, new Map());
}

/**
 * Evaluates the animated hierarchy and applies enabled two-bone IK constraints.
 * Constraint targets are expressed in canvas coordinates.
 */
export function evaluateRig(
  rig: CharacterRig,
  time: number
): RigBoneWorldTransform[] {
  const safeTime = Number.isFinite(time) ? Math.max(0, time) : 0;
  const poses = evaluatePoseAtTime(rig, safeTime);
  let transforms = evaluateRigHierarchy(rig, poses);

  for (const constraint of rig.constraints) {
    if (!constraint.enabled) continue;

    const rootBone = rig.bones.find(bone => bone.id === constraint.rootBoneId);
    const middleBone = rig.bones.find(bone => bone.id === constraint.middleBoneId);
    const endBone = rig.bones.find(bone => bone.id === constraint.endBoneId);
    if (!rootBone || !middleBone || !endBone) continue;

    const byId = new Map(
      transforms.map(transform => [transform.boneId, transform])
    );
    const rootTransform = byId.get(rootBone.id);
    const middleTransform = byId.get(middleBone.id);
    if (!rootTransform || !middleTransform) continue;

    const target = evaluateRigIKTarget(constraint, safeTime);
    const solution = solveTwoBoneIK(
      rootTransform.startX,
      rootTransform.startY,
      rootTransform.length,
      middleTransform.length,
      target.x,
      target.y,
      constraint.bendDirection
    );
    if (!solution) continue;

    const parentRotation = rootBone.parentId
      ? byId.get(rootBone.parentId)?.rotation ?? 0
      : 0;
    const rootPose = poses.get(rootBone.id);
    const middlePose = poses.get(middleBone.id);

    poses.set(rootBone.id, {
      ...rootPose,
      boneId: rootBone.id,
      rotation: normalizeRigAngle(
        solution.rootRotation - parentRotation - rootBone.rotation
      ),
      lengthScale: rootPose?.lengthScale ?? 1
    });
    poses.set(middleBone.id, {
      ...middlePose,
      boneId: middleBone.id,
      rotation: normalizeRigAngle(
        solution.middleRotation - middleBone.rotation
      ),
      lengthScale: middlePose?.lengthScale ?? 1
    });

    transforms = evaluateRigHierarchy(rig, poses);
  }

  return transforms;
}

export function evaluateRigBindingTransform(
  binding: RigBinding,
  bone: RigBoneWorldTransform
): RigBindingTransform | null {
  if (binding.boneId !== bone.boneId) return null;

  const localRotation = rigRotationMatrix(binding.rotationOffset);
  const localScale = {
    a: binding.scale,
    b: 0,
    c: 0,
    d: binding.scale
  };
  const boneMatrix: RigLinearMatrix = {
    a: bone.matrixA,
    b: bone.matrixB,
    c: bone.matrixC,
    d: bone.matrixD
  };
  const matrix = multiplyRigMatrices(
    boneMatrix,
    multiplyRigMatrices(localRotation, localScale)
  );

  const offset = transformRigPoint(
    boneMatrix,
    binding.offsetX,
    binding.offsetY
  );
  const determinant = matrix.a * matrix.d - matrix.b * matrix.c;
  const scaleX = Math.hypot(matrix.a, matrix.b);
  const scaleY = scaleX > 0.000001 ? determinant / scaleX : 0;

  return {
    x: bone.startX + offset.x,
    y: bone.startY + offset.y,
    rotation: normalizeRigAngle(
      Math.atan2(matrix.b, matrix.a) * 180 / Math.PI
    ),
    scale: Math.sqrt(Math.abs(determinant)),
    scaleX,
    scaleY,
    a: matrix.a,
    b: matrix.b,
    c: matrix.c,
    d: matrix.d
  };
}

export interface RigBindingDelta {
  /** Attachment point in the unposed rest skeleton. */
  pivotX: number;
  pivotY: number;
  /** Attachment point in the evaluated skeleton. */
  x: number;
  y: number;
  rotation: number;
  scale: number;
  scaleX: number;
  scaleY: number;
  /** Rest-relative affine transform applied to bound artwork. */
  a: number;
  b: number;
  c: number;
  d: number;
}

export interface EvaluatedRigBinding {
  rigId: string;
  binding: RigBinding;
  delta: RigBindingDelta;
}

/**
 * Returns a transform that is identity in the rig's authored rest pose.
 * Apply it around the rest attachment point to carry existing artwork
 * without moving that artwork when it is first bound.
 */
export function evaluateRigBindingDelta(
  binding: RigBinding,
  restBone: RigBoneWorldTransform,
  posedBone: RigBoneWorldTransform
): RigBindingDelta | null {
  const rest = evaluateRigBindingTransform(binding, restBone);
  const posed = evaluateRigBindingTransform(binding, posedBone);
  if (!rest || !posed) return null;

  const determinant = rest.a * rest.d - rest.b * rest.c;
  if (Math.abs(determinant) < 0.000001) return null;

  const inverseRest: RigLinearMatrix = {
    a: rest.d / determinant,
    b: -rest.b / determinant,
    c: -rest.c / determinant,
    d: rest.a / determinant
  };
  const matrix = multiplyRigMatrices(
    { a: posed.a, b: posed.b, c: posed.c, d: posed.d },
    inverseRest
  );
  const deltaDeterminant = matrix.a * matrix.d - matrix.b * matrix.c;
  const scaleX = Math.hypot(matrix.a, matrix.b);
  const scaleY = scaleX > 0.000001
    ? deltaDeterminant / scaleX
    : 0;

  return {
    pivotX: rest.x,
    pivotY: rest.y,
    x: posed.x,
    y: posed.y,
    rotation: normalizeRigAngle(
      Math.atan2(matrix.b, matrix.a) * 180 / Math.PI
    ),
    scale: Math.sqrt(Math.abs(deltaDeterminant)),
    scaleX,
    scaleY,
    a: matrix.a,
    b: matrix.b,
    c: matrix.c,
    d: matrix.d
  };
}

/** Evaluates every object/cel attachment in a rig library at one time. */
export function evaluateRigBindings(
  rigs: readonly CharacterRig[],
  time: number
): EvaluatedRigBinding[] {
  const result: EvaluatedRigBinding[] = [];

  for (const rig of rigs) {
    const restById = new Map(
      evaluateRigRestPose(rig).map(transform => [transform.boneId, transform])
    );
    const posedById = new Map(
      evaluateRig(rig, time).map(transform => [transform.boneId, transform])
    );

    for (const binding of rig.bindings) {
      const restBone = restById.get(binding.boneId);
      const posedBone = posedById.get(binding.boneId);
      if (!restBone || !posedBone) continue;

      const delta = evaluateRigBindingDelta(binding, restBone, posedBone);
      if (delta) result.push({ rigId: rig.id, binding, delta });
    }
  }

  return result;
}

/**
 * Solves a planar two-segment IK chain using the law of cosines.
 * Angles are returned in degrees. Unreachable targets are clamped to
 * the nearest reachable point while reachable reports the original target.
 */
export function solveTwoBoneIK(
  rootX: number,
  rootY: number,
  firstLength: number,
  secondLength: number,
  targetX: number,
  targetY: number,
  bendDirection: 1 | -1 = 1
): TwoBoneIKSolution | null {
  if (
    ![
      rootX,
      rootY,
      firstLength,
      secondLength,
      targetX,
      targetY
    ].every(Number.isFinite) ||
    firstLength <= 0 ||
    secondLength <= 0
  ) {
    return null;
  }

  const dx = targetX - rootX;
  const dy = targetY - rootY;
  const distance = Math.hypot(dx, dy);
  const minReach = Math.abs(firstLength - secondLength);
  const maxReach = firstLength + secondLength;
  const reachable =
    distance >= minReach - 0.000001 &&
    distance <= maxReach + 0.000001;

  const safeDistance = clamp(
    distance,
    Math.max(0.000001, minReach + 0.000001),
    Math.max(minReach + 0.000001, maxReach - 0.000001)
  );
  const targetAngle = distance > 0.000001
    ? Math.atan2(dy, dx)
    : 0;

  const cosine = clamp(
    (
      firstLength * firstLength +
      safeDistance * safeDistance -
      secondLength * secondLength
    ) / (2 * firstLength * safeDistance),
    -1,
    1
  );
  const angleOffset = Math.acos(cosine);
  const direction = bendDirection === -1 ? -1 : 1;
  const rootAngle = targetAngle - direction * angleOffset;

  const elbowX = rootX + firstLength * Math.cos(rootAngle);
  const elbowY = rootY + firstLength * Math.sin(rootAngle);
  const effectiveTargetX = rootX + safeDistance * Math.cos(targetAngle);
  const effectiveTargetY = rootY + safeDistance * Math.sin(targetAngle);
  const secondAngle = Math.atan2(
    effectiveTargetY - elbowY,
    effectiveTargetX - elbowX
  );

  return {
    rootRotation: normalizeRigAngle(rootAngle * 180 / Math.PI),
    middleRotation: normalizeRigAngle(
      (secondAngle - rootAngle) * 180 / Math.PI
    ),
    elbowX,
    elbowY,
    endX: elbowX + secondLength * Math.cos(secondAngle),
    endY: elbowY + secondLength * Math.sin(secondAngle),
    reachable
  };
}

function normalizeRig(
  raw: Record<string, unknown>,
  objectIds: ReadonlySet<string>,
  drawingIds: ReadonlySet<string>,
  duration: number
): CharacterRig | null {
  if (!validId(raw.id)) return null;

  const bones: RigBone[] = [];
  const usedBoneIds = new Set<string>();
  const rawBones = Array.isArray(raw.bones) ? raw.bones : [];

  for (const item of rawBones.slice(0, MAX_RIG_BONES)) {
    if (!isRecord(item) || !validId(item.id) || usedBoneIds.has(item.id)) {
      continue;
    }

    usedBoneIds.add(item.id);
    bones.push(createRigBone(
      item.id,
      cleanText(item.name, "Bone"),
      validId(item.parentId) ? item.parentId : null,
      finite(item.x, 0),
      finite(item.y, 0),
      finite(item.length, 100, 1, 8192),
      finite(item.rotation, 0),
      uniqueRigBoneColor(bones, item.color, item.id)
    ));
  }

  const boneMap = new Map(bones.map(bone => [bone.id, bone]));

  // Missing parents are detached. Cycles are broken at the bone where
  // following the parent chain would otherwise revisit an ancestor.
  for (const bone of bones) {
    if (!bone.parentId || !boneMap.has(bone.parentId)) {
      bone.parentId = null;
      continue;
    }

    const seen = new Set<string>([bone.id]);
    let cursor: string | null = bone.parentId;
    let cyclic = false;

    while (cursor) {
      if (seen.has(cursor)) {
        cyclic = true;
        break;
      }
      seen.add(cursor);
      cursor = boneMap.get(cursor)?.parentId ?? null;
    }

    if (cyclic) bone.parentId = null;
  }

  const keyframes: RigPoseKeyframe[] = [];
  const usedKeyframeIds = new Set<string>();
  const usedTimes = new Set<number>();
  const rawKeyframes = Array.isArray(raw.keyframes) ? raw.keyframes : [];

  for (const item of rawKeyframes.slice(0, MAX_RIG_KEYFRAMES)) {
    if (
      !isRecord(item) ||
      !validId(item.id) ||
      usedKeyframeIds.has(item.id) ||
      !Number.isFinite(item.time)
    ) {
      continue;
    }

    const time = finite(item.time, 0, 0, duration);
    const timeKey = Math.round(time * 1000);

    if (usedTimes.has(timeKey)) continue;

    const poses: RigBonePose[] = [];
    const usedPoseBones = new Set<string>();

    if (Array.isArray(item.bones)) {
      for (const rawPose of item.bones) {
        if (
          !isRecord(rawPose) ||
          !validId(rawPose.boneId) ||
          !boneMap.has(rawPose.boneId) ||
          usedPoseBones.has(rawPose.boneId)
        ) {
          continue;
        }

        usedPoseBones.add(rawPose.boneId);
        poses.push({
          boneId: rawPose.boneId,
          rotation: normalizeRigAngle(finite(rawPose.rotation, 0)),
          lengthScale: finite(rawPose.lengthScale, 1, 0.1, 10),
          x: finite(rawPose.x, 0, -8192, 8192),
          y: finite(rawPose.y, 0, -8192, 8192),
          scaleX: finite(rawPose.scaleX, 1, 0.1, 10),
          scaleY: finite(rawPose.scaleY, 1, 0.1, 10),
          pivotX: finite(rawPose.pivotX, 0, -8192, 8192),
          pivotY: finite(rawPose.pivotY, 0, -8192, 8192)
        });
      }
    }

    const easing = RIG_EASINGS.includes(item.easing as RigEasing)
      ? item.easing as RigEasing
      : "linear";

    keyframes.push({
      id: item.id,
      time,
      easing,
      bones: poses,
      ...(isRecord(item.facial)
        ? { facial: normalizeRigFacialPose(item.facial) }
        : {})
    });

    usedKeyframeIds.add(item.id);
    usedTimes.add(timeKey);
  }

  keyframes.sort((a, b) => a.time - b.time);

  const bindings: RigBinding[] = [];
  const usedBindingIds = new Set<string>();
  const usedTargets = new Set<string>();
  const rawBindings = Array.isArray(raw.bindings) ? raw.bindings : [];

  for (const item of rawBindings.slice(0, MAX_RIG_BINDINGS)) {
    if (
      !isRecord(item) ||
      !validId(item.id) ||
      !validId(item.boneId) ||
      !validId(item.targetId) ||
      usedBindingIds.has(item.id) ||
      !boneMap.has(item.boneId) ||
      !["object", "cel-drawing"].includes(String(item.targetType))
    ) {
      continue;
    }

    const targetType = item.targetType as RigBindingTarget;
    const validTargets = targetType === "object" ? objectIds : drawingIds;

    if (!validTargets.has(item.targetId)) continue;

    const targetKey = `${targetType}:${item.targetId}`;
    if (usedTargets.has(targetKey)) continue;

    bindings.push({
      id: item.id,
      boneId: item.boneId,
      targetType,
      targetId: item.targetId,
      offsetX: finite(item.offsetX, 0),
      offsetY: finite(item.offsetY, 0),
      rotationOffset: normalizeRigAngle(finite(item.rotationOffset, 0)),
      scale: finite(item.scale, 1, 0.01, 100)
    });

    usedBindingIds.add(item.id);
    usedTargets.add(targetKey);
  }

  const constraints: TwoBoneIKConstraint[] = [];
  const usedConstraintIds = new Set<string>();
  const rawConstraints = Array.isArray(raw.constraints) ? raw.constraints : [];

  for (const item of rawConstraints.slice(0, MAX_RIG_IK_CONSTRAINTS)) {
    if (
      !isRecord(item) ||
      !validId(item.id) ||
      usedConstraintIds.has(item.id) ||
      !validId(item.rootBoneId) ||
      !validId(item.middleBoneId) ||
      !validId(item.endBoneId) ||
      !Number.isFinite(item.targetX) ||
      !Number.isFinite(item.targetY)
    ) {
      continue;
    }

    const constraint: TwoBoneIKConstraint = {
      id: item.id,
      rootBoneId: item.rootBoneId,
      middleBoneId: item.middleBoneId,
      endBoneId: item.endBoneId,
      targetX: finite(item.targetX, 0),
      targetY: finite(item.targetY, 0),
      targetKeyframes: normalizeRigIKTargetKeyframes(
        item.targetKeyframes,
        duration
      ),
      bendDirection: item.bendDirection === -1 ? -1 : 1,
      enabled: typeof item.enabled === "boolean" ? item.enabled : true
    };

    if (!isValidIKChain(bones, constraint)) continue;

    constraints.push(constraint);
    usedConstraintIds.add(constraint.id);
  }

  const mirrorBonePairs: RigBoneMirrorPair[] = [];
  const usedMirrorBoneIds = new Set<string>();
  const rawMirrorBonePairs = Array.isArray(raw.mirrorBonePairs)
    ? raw.mirrorBonePairs
    : [];

  for (const item of rawMirrorBonePairs.slice(0, Math.floor(MAX_RIG_BONES / 2))) {
    if (
      !isRecord(item) ||
      !validId(item.leftBoneId) ||
      !validId(item.rightBoneId) ||
      item.leftBoneId === item.rightBoneId ||
      !boneMap.has(item.leftBoneId) ||
      !boneMap.has(item.rightBoneId) ||
      usedMirrorBoneIds.has(item.leftBoneId) ||
      usedMirrorBoneIds.has(item.rightBoneId)
    ) {
      continue;
    }

    mirrorBonePairs.push({
      leftBoneId: item.leftBoneId,
      rightBoneId: item.rightBoneId
    });
    usedMirrorBoneIds.add(item.leftBoneId);
    usedMirrorBoneIds.add(item.rightBoneId);
  }

  return {
    id: raw.id,
    name: cleanText(raw.name, "Character Rig"),
    bones,
    bindings,
    keyframes,
    constraints,
    mirrorBonePairs,
    facialSetup: normalizeRigFacialSetup(raw.facialSetup)
  };
}

export function normalizeRigLibrary(
  value: unknown,
  objectIds: readonly string[] = [],
  drawingIds: readonly string[] = [],
  duration = 20
): RigLibrary {
  if (
    !isRecord(value) ||
    value.version !== RIG_LIBRARY_VERSION ||
    !Array.isArray(value.rigs)
  ) {
    return createRigLibrary();
  }

  const validDuration = Number.isFinite(duration)
    ? clamp(duration, 0, 1200)
    : 20;
  const validObjects = new Set(objectIds);
  const validDrawings = new Set(drawingIds);
  const usedRigIds = new Set<string>();
  const rigs: CharacterRig[] = [];

  for (const raw of value.rigs.slice(0, MAX_CHARACTER_RIGS)) {
    if (!isRecord(raw) || !validId(raw.id) || usedRigIds.has(raw.id)) {
      continue;
    }

    const rig = normalizeRig(
      raw,
      validObjects,
      validDrawings,
      validDuration
    );

    if (!rig) continue;

    rigs.push(rig);
    usedRigIds.add(rig.id);
  }

  return { version: RIG_LIBRARY_VERSION, rigs };
}
