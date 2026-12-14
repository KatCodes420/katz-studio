export const ANIME_PRODUCTION_VERSION = 1;
export const MAX_STORYBOARD_SHOTS = 500;
export const MAX_PRODUCTION_TEXT_LENGTH = 4000;

export const ANIME_PRODUCTION_STAGES = [
  { value: "storyboard", label: "Storyboard" },
  { value: "layout", label: "Layout" },
  { value: "genga", label: "Genga · Key Animation" },
  { value: "second-key", label: "Second Key Animation" },
  { value: "douga", label: "Douga · In-betweens" },
  { value: "cleanup", label: "Cleanup" },
  { value: "color", label: "Color" }
] as const;

export type AnimeProductionStage =
  typeof ANIME_PRODUCTION_STAGES[number]["value"];

export const ANIME_POSE_ROLES = [
  { value: "key", label: "Key pose" },
  { value: "extreme", label: "Extreme pose" },
  { value: "breakdown", label: "Breakdown" },
  { value: "in-between", label: "In-between" },
  { value: "hold", label: "Held pose" }
] as const;

export type AnimePoseRole =
  typeof ANIME_POSE_ROLES[number]["value"];

export const TIMING_SPACING_PRESETS = [
  { value: "even", label: "Even spacing" },
  { value: "ease-in", label: "Ease in · close to first key" },
  { value: "ease-out", label: "Ease out · close to second key" },
  { value: "ease-in-out", label: "Ease in / ease out" },
  { value: "hold", label: "Hold then move" }
] as const;

export type TimingSpacing =
  typeof TIMING_SPACING_PRESETS[number]["value"];

export interface TimingChart {
  spacing: TimingSpacing;
  inbetweenCount: number;
}

export interface StoryboardShot {
  id: string;
  title: string;
  description: string;
  startFrame: number;
  duration: number;
  drawingIds: string[];
}

export interface DrawingProduction {
  drawingId: string;
  sourceDrawingId: string | null;
  stage: AnimeProductionStage;
  poseRole: AnimePoseRole;
  notes: string;
  timingChart: TimingChart;
}

export interface AnimeProduction {
  version: 1;
  storyboard: StoryboardShot[];
  drawings: DrawingProduction[];
}

const DEFAULT_TIMING_CHART: TimingChart = {
  spacing: "even",
  inbetweenCount: 2
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function clampInteger(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function safeFrameCount(value: number): number {
  return clampInteger(value, 1, 1, 1000000);
}

function isStage(value: unknown): value is AnimeProductionStage {
  return ANIME_PRODUCTION_STAGES.some(item => item.value === value);
}

function isPoseRole(value: unknown): value is AnimePoseRole {
  return ANIME_POSE_ROLES.some(item => item.value === value);
}

function isTimingSpacing(value: unknown): value is TimingSpacing {
  return TIMING_SPACING_PRESETS.some(item => item.value === value);
}

export function createAnimeProduction(): AnimeProduction {
  return {
    version: ANIME_PRODUCTION_VERSION,
    storyboard: [],
    drawings: []
  };
}

export function createStoryboardShot(
  id: string,
  title: string,
  startFrame: number,
  duration: number
): StoryboardShot {
  return {
    id,
    title,
    description: "",
    startFrame,
    duration,
    drawingIds: []
  };
}

export function createDrawingProduction(drawingId: string): DrawingProduction {
  return {
    drawingId,
    stage: "genga",
    poseRole: "key",
    notes: "",
    timingChart: { ...DEFAULT_TIMING_CHART },
    sourceDrawingId: null
  };
}

export function createSecondKeyDrawingProduction(
  production: AnimeProduction,
  sourceDrawingId: string,
  drawingId: string
): DrawingProduction | null {
  const source = production.drawings.find(
    item => item.drawingId === sourceDrawingId
  );

  if (
    !source ||
    !drawingId.trim() ||
    drawingId === sourceDrawingId ||
    production.drawings.some(item => item.drawingId === drawingId)
  ) {
    return null;
  }

  return {
    ...createDrawingProduction(drawingId),
    sourceDrawingId,
    stage: "second-key",
    poseRole: source.poseRole,
    notes: source.notes,
    timingChart: { ...source.timingChart }
  };
}

export function createCleanupDrawingProduction(
  production: AnimeProduction,
  sourceDrawingId: string,
  drawingId: string
): DrawingProduction | null {
  const source = production.drawings.find(
    item => item.drawingId === sourceDrawingId
  );

  if (
    !source ||
    !drawingId.trim() ||
    drawingId === sourceDrawingId ||
    production.drawings.some(item => item.drawingId === drawingId)
  ) {
    return null;
  }

  return {
    ...createDrawingProduction(drawingId),
    sourceDrawingId,
    stage: "cleanup",
    poseRole: source.poseRole,
    notes: source.notes,
    timingChart: { ...source.timingChart }
  };
}

export function getDrawingProduction(
  production: AnimeProduction,
  drawingId: string
): DrawingProduction {
  return production.drawings.find(item => item.drawingId === drawingId)
    ?? createDrawingProduction(drawingId);
}

function normalizeTimingChart(value: unknown): TimingChart {
  if (!isRecord(value)) return { ...DEFAULT_TIMING_CHART };

  return {
    spacing: isTimingSpacing(value.spacing) ? value.spacing : "even",
    inbetweenCount: clampInteger(value.inbetweenCount, 2, 0, 8)
  };
}

function normalizeStoryboardShot(
  value: unknown,
  validDrawingIds: Set<string>,
  frameCount: number
): StoryboardShot | null {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    !value.id.trim() ||
    !Number.isInteger(value.startFrame) ||
    !Number.isInteger(value.duration)
  ) {
    return null;
  }

  const startFrame = clampInteger(value.startFrame, 0, 0, frameCount - 1);
  const duration = clampInteger(value.duration, 1, 1, frameCount - startFrame);
  const drawingIds = Array.isArray(value.drawingIds)
    ? [...new Set(value.drawingIds.filter(
        (id): id is string => typeof id === "string" && validDrawingIds.has(id)
      ))]
    : [];

  return {
    id: value.id,
    title: typeof value.title === "string"
      ? value.title.slice(0, 160)
      : "Untitled shot",
    description: typeof value.description === "string"
      ? value.description.slice(0, MAX_PRODUCTION_TEXT_LENGTH)
      : "",
    startFrame,
    duration,
    drawingIds
  };
}

export function normalizeAnimeProduction(
  value: unknown,
  drawingIds: readonly string[],
  frameCount: number
): AnimeProduction {
  const limit = safeFrameCount(frameCount);
  const validDrawingIds = new Set(
    drawingIds.filter(id => typeof id === "string" && id.trim())
  );

  if (!isRecord(value) || value.version !== ANIME_PRODUCTION_VERSION) {
    return {
      ...createAnimeProduction(),
      drawings: [...validDrawingIds].map(createDrawingProduction)
    };
  }

  const storyboard: StoryboardShot[] = [];
  const shotIds = new Set<string>();

  if (Array.isArray(value.storyboard)) {
    for (const rawShot of value.storyboard.slice(0, MAX_STORYBOARD_SHOTS)) {
      const shot = normalizeStoryboardShot(rawShot, validDrawingIds, limit);
      if (!shot || shotIds.has(shot.id)) continue;
      shotIds.add(shot.id);
      storyboard.push(shot);
    }
  }

  const drawingRecords = new Map<string, DrawingProduction>();

  if (Array.isArray(value.drawings)) {
    for (const rawDrawing of value.drawings) {
      if (
        !isRecord(rawDrawing) ||
        typeof rawDrawing.drawingId !== "string" ||
        !validDrawingIds.has(rawDrawing.drawingId) ||
        drawingRecords.has(rawDrawing.drawingId)
      ) {
        continue;
      }

      drawingRecords.set(rawDrawing.drawingId, {
        drawingId: rawDrawing.drawingId,
        sourceDrawingId:
          typeof rawDrawing.sourceDrawingId === "string" &&
          rawDrawing.sourceDrawingId !== rawDrawing.drawingId &&
          validDrawingIds.has(rawDrawing.sourceDrawingId)
            ? rawDrawing.sourceDrawingId
            : null,
        stage: isStage(rawDrawing.stage) ? rawDrawing.stage : "genga",
        poseRole: isPoseRole(rawDrawing.poseRole) ? rawDrawing.poseRole : "key",
        notes: typeof rawDrawing.notes === "string"
          ? rawDrawing.notes.slice(0, MAX_PRODUCTION_TEXT_LENGTH)
          : "",
        timingChart: normalizeTimingChart(rawDrawing.timingChart)
      });
    }
  }

  return {
    version: ANIME_PRODUCTION_VERSION,
    storyboard,
    drawings: [...validDrawingIds].map(id =>
      drawingRecords.get(id) ?? createDrawingProduction(id)
    )
  };
}

export function setStoryboardShot(
  production: AnimeProduction,
  shot: StoryboardShot,
  frameCount: number
): AnimeProduction {
  if (!shot.id.trim()) return production;

  const normalized = normalizeStoryboardShot(
    shot,
    new Set(production.drawings.map(item => item.drawingId)),
    safeFrameCount(frameCount)
  );

  if (!normalized) return production;

  const exists = production.storyboard.some(item => item.id === normalized.id);
  if (!exists && production.storyboard.length >= MAX_STORYBOARD_SHOTS) {
    return production;
  }

  return {
    ...production,
    storyboard: exists
      ? production.storyboard.map(item => item.id === normalized.id ? normalized : item)
      : [...production.storyboard, normalized]
  };
}

export function removeStoryboardShot(
  production: AnimeProduction,
  shotId: string
): AnimeProduction {
  return {
    ...production,
    storyboard: production.storyboard.filter(item => item.id !== shotId)
  };
}

export function linkDrawingToStoryboardShot(
  production: AnimeProduction,
  shotId: string,
  drawingId: string
): AnimeProduction {
  if (!production.drawings.some(item => item.drawingId === drawingId)) {
    return production;
  }

  return {
    ...production,
    storyboard: production.storyboard.map(shot =>
      shot.id === shotId && !shot.drawingIds.includes(drawingId)
        ? { ...shot, drawingIds: [...shot.drawingIds, drawingId] }
        : shot
    )
  };
}

export function setDrawingProduction(
  production: AnimeProduction,
  drawing: DrawingProduction
): AnimeProduction {
  if (!drawing.drawingId.trim()) return production;

  const normalized: DrawingProduction = {
    ...createDrawingProduction(drawing.drawingId),
    ...drawing,
    sourceDrawingId:
      drawing.sourceDrawingId &&
      drawing.sourceDrawingId !== drawing.drawingId &&
      production.drawings.some(
        item => item.drawingId === drawing.sourceDrawingId
      )
        ? drawing.sourceDrawingId
        : null,
    notes: drawing.notes.slice(0, MAX_PRODUCTION_TEXT_LENGTH),
    timingChart: normalizeTimingChart(drawing.timingChart)
  };

  const exists = production.drawings.some(
    item => item.drawingId === normalized.drawingId
  );

  return {
    ...production,
    drawings: exists
      ? production.drawings.map(item =>
          item.drawingId === normalized.drawingId ? normalized : item
        )
      : [...production.drawings, normalized]
  };
}

export function removeDrawingProduction(
  production: AnimeProduction,
  drawingId: string
): AnimeProduction {
  return {
    ...production,
    drawings: production.drawings
      .filter(item => item.drawingId !== drawingId)
      .map(item => item.sourceDrawingId === drawingId
        ? { ...item, sourceDrawingId: null }
        : item),
    storyboard: production.storyboard.map(shot => ({
      ...shot,
      drawingIds: shot.drawingIds.filter(id => id !== drawingId)
    }))
  };
}

export function getTimingChartPositions(chart: TimingChart): number[] {
  const count = clampInteger(chart.inbetweenCount, 2, 0, 8);
  const positions: number[] = [];

  for (let index = 1; index <= count; index++) {
    const t = index / (count + 1);
    let position: number;

    switch (chart.spacing) {
      case "ease-in":
        position = t * t;
        break;
      case "ease-out":
        position = 1 - (1 - t) * (1 - t);
        break;
      case "ease-in-out":
        position = t < 0.5
          ? 2 * t * t
          : 1 - Math.pow(-2 * t + 2, 2) / 2;
        break;
      case "hold":
        position = 0.72 + t * 0.25;
        break;
      case "even":
      default:
        position = t;
        break;
    }

    positions.push(Number(position.toFixed(5)));
  }

  return positions;
}

/**
 * Maps timing-chart marks to free integer frames strictly between two key
 * poses. Existing non-blank exposures are passed as occupied frame numbers.
 * When there are fewer free frames than requested drawings, the plan safely
 * reduces its count rather than overwriting an exposure or duplicating a frame.
 */
export function getInbetweenFramePositions(
  startFrame: number,
  endFrame: number,
  chart: TimingChart,
  occupiedFrames: readonly number[] = []
): number[] {
  if (
    !Number.isInteger(startFrame) ||
    !Number.isInteger(endFrame) ||
    startFrame < 0 ||
    endFrame - startFrame <= 1
  ) {
    return [];
  }

  const occupied = new Set(
    occupiedFrames.filter(frame => Number.isInteger(frame) && frame > startFrame && frame < endFrame)
  );
  const availableFrames: number[] = [];

  for (let frame = startFrame + 1; frame < endFrame; frame++) {
    if (!occupied.has(frame)) availableFrames.push(frame);
  }

  const requestedCount = clampInteger(chart.inbetweenCount, 2, 0, 8);
  const count = Math.min(requestedCount, availableFrames.length);
  if (count === 0) return [];

  const positions = getTimingChartPositions({
    ...chart,
    inbetweenCount: count
  });
  const result: number[] = [];
  let previousIndex = -1;

  for (let index = 0; index < count; index++) {
    const minimumIndex = previousIndex + 1;
    const maximumIndex = availableFrames.length - (count - index);
    const idealFrame =
      startFrame + (endFrame - startFrame) * positions[index];

    let closestIndex = minimumIndex;
    let closestDistance = Math.abs(availableFrames[closestIndex] - idealFrame);

    for (let candidate = minimumIndex + 1; candidate <= maximumIndex; candidate++) {
      const distance = Math.abs(availableFrames[candidate] - idealFrame);
      if (distance < closestDistance) {
        closestIndex = candidate;
        closestDistance = distance;
      }
    }

    result.push(availableFrames[closestIndex]);
    previousIndex = closestIndex;
  }

  return result;
}
