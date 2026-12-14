import type { RigSkinWeight } from "../editor/types";

export const MAX_POINT_SKIN_INFLUENCES = 4;

export interface SkinningBoneTransform {
  boneId: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  worldPivotX: number;
  worldPivotY: number;
  matrixA: number;
  matrixB: number;
  matrixC: number;
  matrixD: number;
  posePivotX: number;
  posePivotY: number;
}

interface AffineTransform {
  a: number;
  b: number;
  c: number;
  d: number;
  tx: number;
  ty: number;
}

export interface SkinningPoint {
  x: number;
  y: number;
}

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function toAffine(bone: SkinningBoneTransform): AffineTransform | null {
  const values = [
    bone.worldPivotX, bone.worldPivotY,
    bone.matrixA, bone.matrixB, bone.matrixC, bone.matrixD,
    bone.posePivotX, bone.posePivotY
  ];
  if (!values.every(finite)) return null;

  const { matrixA: a, matrixB: b, matrixC: c, matrixD: d } = bone;
  return {
    a, b, c, d,
    tx: bone.worldPivotX - a * bone.posePivotX - c * bone.posePivotY,
    ty: bone.worldPivotY - b * bone.posePivotX - d * bone.posePivotY
  };
}

function transformPoint(
  matrix: AffineTransform,
  point: SkinningPoint
): SkinningPoint {
  return {
    x: matrix.a * point.x + matrix.c * point.y + matrix.tx,
    y: matrix.b * point.x + matrix.d * point.y + matrix.ty
  };
}

function inverseTransformPoint(
  matrix: AffineTransform,
  point: SkinningPoint
): SkinningPoint | null {
  const determinant = matrix.a * matrix.d - matrix.b * matrix.c;
  if (!finite(determinant) || Math.abs(determinant) < 1e-8) return null;

  const x = point.x - matrix.tx;
  const y = point.y - matrix.ty;
  return {
    x: (matrix.d * x - matrix.c * y) / determinant,
    y: (-matrix.b * x + matrix.a * y) / determinant
  };
}

/** Validates, merges duplicate bones, keeps the strongest four and normalizes. */
export function normalizePointSkinWeights(
  value: unknown,
  validBoneIds?: readonly string[] | ReadonlySet<string>
): RigSkinWeight[] {
  if (!Array.isArray(value)) return [];

  const valid = validBoneIds
    ? new Set(validBoneIds)
    : null;
  const totals = new Map<string, number>();

  for (const raw of value) {
    if (
      !raw ||
      typeof raw !== "object" ||
      typeof raw.boneId !== "string" ||
      !raw.boneId.trim() ||
      !finite(raw.weight) ||
      raw.weight <= 0 ||
      (valid && !valid.has(raw.boneId))
    ) continue;

    const weight = Math.min(1, raw.weight);
    totals.set(raw.boneId, (totals.get(raw.boneId) ?? 0) + weight);
  }

  const strongest = [...totals.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, MAX_POINT_SKIN_INFLUENCES);

  const total = strongest.reduce((sum, item) => sum + item[1], 0);
  if (total <= 1e-10) return [];

  return strongest.map(([boneId, weight]) => ({
    boneId,
    weight: weight / total
  }));
}

function distanceToSegment(
  x: number,
  y: number,
  bone: SkinningBoneTransform
): number {
  const dx = bone.endX - bone.startX;
  const dy = bone.endY - bone.startY;
  const lengthSquared = dx * dx + dy * dy;
  const progress = lengthSquared > 1e-10
    ? Math.max(0, Math.min(1, (
        (x - bone.startX) * dx + (y - bone.startY) * dy
      ) / lengthSquared))
    : 0;
  const nearestX = bone.startX + dx * progress;
  const nearestY = bone.startY + dy * progress;
  return Math.hypot(x - nearestX, y - nearestY);
}

/** Assigns smooth automatic weights using the four nearest bone segments. */
export function autoWeightPointToBones(
  x: number,
  y: number,
  bones: readonly SkinningBoneTransform[]
): RigSkinWeight[] {
  if (!finite(x) || !finite(y)) return [];

  const candidates = bones
    .filter(bone =>
      finite(bone.startX) && finite(bone.startY) &&
      finite(bone.endX) && finite(bone.endY)
    )
    .map(bone => ({
      boneId: bone.boneId,
      distance: distanceToSegment(x, y, bone)
    }))
    .sort((a, b) => a.distance - b.distance || a.boneId.localeCompare(b.boneId))
    .slice(0, MAX_POINT_SKIN_INFLUENCES);

  const weights = candidates.map(candidate => ({
    boneId: candidate.boneId,
    weight: 1 / Math.pow(candidate.distance + 6, 2)
  }));

  return normalizePointSkinWeights(weights, bones.map(bone => bone.boneId));
}

export type SkinWeightPaintMode = "add" | "remove";

/**
 * Paints influence for one bone while preserving the relative proportions
 * of other influences. The selected bone is retained within the four slots.
 */
export function paintPointSkinWeight(
  value: unknown,
  boneId: string,
  amount: number,
  mode: SkinWeightPaintMode = "add",
  validBoneIds?: readonly string[] | ReadonlySet<string>
): RigSkinWeight[] {
  if (
    typeof boneId !== "string" ||
    !boneId.trim() ||
    !finite(amount) ||
    amount <= 0
  ) {
    return normalizePointSkinWeights(value, validBoneIds);
  }

  const strength = Math.min(1, amount);
  const normalized = normalizePointSkinWeights(value, validBoneIds);

  if (
    validBoneIds &&
    !(validBoneIds instanceof Set
      ? validBoneIds.has(boneId)
      : Array.from(validBoneIds).includes(boneId))
  ) {
    return normalized;
  }

  const weights = new Map(
    normalized.map(item => [item.boneId, item.weight])
  );
  const previous = weights.get(boneId) ?? 0;

  if (mode === "remove") {
    if (previous <= 0) return normalized;

    const otherInfluences = normalized.filter(
      item => item.boneId !== boneId
    );

    // A single-bone point becomes unweighted when its only influence is erased.
    if (otherInfluences.length === 0) {
      return strength >= 1 ? [] : normalized;
    }

    weights.set(boneId, previous * (1 - strength));
  } else {
    const nextWeight = previous + (1 - previous) * strength;
    const remainingBefore = 1 - previous;
    const otherScale = remainingBefore > 1e-10
      ? (1 - nextWeight) / remainingBefore
      : 0;

    for (const [id, weight] of weights) {
      if (id !== boneId) weights.set(id, weight * otherScale);
    }

    weights.set(boneId, nextWeight);
  }

  const candidates = [...weights.entries()]
    .filter(([, weight]) => weight > 1e-10)
    .sort((a, b) => {
      if (a[0] === boneId) return -1;
      if (b[0] === boneId) return 1;
      return b[1] - a[1] || a[0].localeCompare(b[0]);
    })
    .slice(0, MAX_POINT_SKIN_INFLUENCES)
    .map(([id, weight]) => ({ boneId: id, weight }));

  return normalizePointSkinWeights(candidates, validBoneIds);
}

/**
 * Sets one bone's exact normalized influence and proportionally redistributes
 * the remaining weight. Adding a fifth influence is rejected.
 */
export function setPointSkinBoneWeight(
  value: unknown,
  boneId: string,
  weight: number,
  validBoneIds?: readonly string[] | ReadonlySet<string>
): RigSkinWeight[] {
  const normalized = normalizePointSkinWeights(value, validBoneIds);
  if (
    typeof boneId !== "string" ||
    !boneId.trim() ||
    !finite(weight)
  ) {
    return normalized;
  }

  if (
    validBoneIds &&
    !new Set(validBoneIds).has(boneId)
  ) {
    return normalized;
  }

  const target = Math.max(0, Math.min(1, weight));
  const weights = new Map(
    normalized.map(item => [item.boneId, item.weight])
  );
  const hasInfluence = weights.has(boneId);

  if (target <= 1e-10) {
    weights.delete(boneId);
    return normalizePointSkinWeights(
      [...weights.entries()].map(([id, value]) => ({
        boneId: id,
        weight: value
      })),
      validBoneIds
    );
  }

  if (!hasInfluence && weights.size >= MAX_POINT_SKIN_INFLUENCES) {
    return normalized;
  }

  const others = [...weights.entries()].filter(([id]) => id !== boneId);
  const otherTotal = others.reduce((sum, item) => sum + item[1], 0);

  // A point with no other influence must remain fully weighted to one bone.
  if (others.length === 0) {
    return [{ boneId, weight: 1 }];
  }

  const remaining = 1 - target;
  const redistributed = others.map(([id, previous]) => ({
    boneId: id,
    weight: otherTotal > 1e-10
      ? remaining * previous / otherTotal
      : remaining / others.length
  }));

  return normalizePointSkinWeights([
    { boneId, weight: target },
    ...redistributed
  ], validBoneIds);
}

/** Blends a point's weights toward the average of its neighboring points. */
export function smoothPointSkinWeights(
  value: unknown,
  neighbors: readonly (readonly RigSkinWeight[])[],
  amount = 0.5,
  validBoneIds?: readonly string[] | ReadonlySet<string>
): RigSkinWeight[] {
  const current = normalizePointSkinWeights(value, validBoneIds);
  if (!finite(amount) || amount <= 0 || neighbors.length === 0) {
    return current;
  }

  const strength = Math.min(1, amount);
  const totals = new Map<string, number>();

  for (const neighbor of neighbors) {
    const normalized = normalizePointSkinWeights(neighbor, validBoneIds);
    for (const influence of normalized) {
      totals.set(
        influence.boneId,
        (totals.get(influence.boneId) ?? 0) + influence.weight
      );
    }
  }

  const average = new Map<string, number>();
  for (const [id, weight] of totals) {
    average.set(id, weight / neighbors.length);
  }

  const blended = new Map<string, number>();
  for (const influence of current) {
    blended.set(
      influence.boneId,
      (blended.get(influence.boneId) ?? 0) +
        influence.weight * (1 - strength)
    );
  }
  for (const [id, weight] of average) {
    blended.set(
      id,
      (blended.get(id) ?? 0) + weight * strength
    );
  }

  return normalizePointSkinWeights(
    [...blended.entries()].map(([id, weight]) => ({
      boneId: id,
      weight
    })),
    validBoneIds
  );
}

/**
 * Remaps paired bone influences while leaving unpaired center bones untouched.
 * The supplied map should contain both directions.
 */
export function mirrorPointSkinWeights(
  value: unknown,
  mirrorBoneMap: Readonly<Record<string, string>>,
  validBoneIds?: readonly string[] | ReadonlySet<string>
): RigSkinWeight[] {
  const normalized = normalizePointSkinWeights(value);
  const mirrored = normalized.map(influence => {
    const counterpart = mirrorBoneMap[influence.boneId];
    return {
      boneId: typeof counterpart === "string" && counterpart.trim()
        ? counterpart
        : influence.boneId,
      weight: influence.weight
    };
  });

  return normalizePointSkinWeights(mirrored, validBoneIds);
}

/**
 * Transfers weights through an explicit source-to-target bone map.
 * Unmapped influences are dropped; the remaining weights are merged,
 * capped at four influences and normalized for the target rig.
 */
export function transferPointSkinWeights(
  value: unknown,
  sourceToTargetBoneMap: Readonly<Record<string, string>>,
  validTargetBoneIds?: readonly string[] | ReadonlySet<string>
): RigSkinWeight[] {
  const normalized = normalizePointSkinWeights(value);
  const transferred: RigSkinWeight[] = [];

  for (const influence of normalized) {
    const targetBoneId = sourceToTargetBoneMap[influence.boneId];
    if (typeof targetBoneId !== "string" || !targetBoneId.trim()) continue;
    transferred.push({ boneId: targetBoneId, weight: influence.weight });
  }

  return normalizePointSkinWeights(transferred, validTargetBoneIds);
}

/**
 * Maps a canvas-space rest point through each bone's rest-to-posed affine
 * transform, then blends the results using the point's normalized weights.
 */
export function deformPointWithBoneWeights(
  point: SkinningPoint,
  weights: readonly RigSkinWeight[],
  restBones: readonly SkinningBoneTransform[],
  posedBones: readonly SkinningBoneTransform[]
): SkinningPoint {
  if (!finite(point.x) || !finite(point.y) || weights.length === 0) {
    return { ...point };
  }

  const restById = new Map(
    restBones.map(bone => [bone.boneId, bone])
  );
  const posedById = new Map(
    posedBones.map(bone => [bone.boneId, bone])
  );
  const validIds = [...restById.keys()].filter(id => posedById.has(id));
  const normalized = normalizePointSkinWeights(weights, validIds);
  if (normalized.length === 0) return { ...point };

  let x = 0;
  let y = 0;
  let total = 0;

  for (const influence of normalized) {
    const restBone = restById.get(influence.boneId);
    const posedBone = posedById.get(influence.boneId);
    if (!restBone || !posedBone) continue;

    const rest = toAffine(restBone);
    const posed = toAffine(posedBone);
    if (!rest || !posed) continue;

    const local = inverseTransformPoint(rest, point);
    if (!local) continue;

    const transformed = transformPoint(posed, local);
    if (!finite(transformed.x) || !finite(transformed.y)) continue;

    x += transformed.x * influence.weight;
    y += transformed.y * influence.weight;
    total += influence.weight;
  }

  if (total <= 1e-10) return { ...point };
  return { x: x / total, y: y / total };
}
