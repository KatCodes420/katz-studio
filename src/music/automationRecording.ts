import type {
  MusicAutomationLane,
  MusicAutomationPoint,
  MusicAutomationTarget,
} from "./model";

export const MUSIC_AUTOMATION_RECORDING_STEP_COUNT = 128;

const AUTOMATION_RANGES: Record<
  MusicAutomationTarget,
  { min: number; max: number }
> = {
  masterVolume: { min: 0, max: 1 },
  kickVolume: { min: 0, max: 1 },
  snareVolume: { min: 0, max: 1 },
  hatVolume: { min: 0, max: 1 },
  melodyVolume: { min: 0, max: 1 },
  kickPan: { min: -1, max: 1 },
  snarePan: { min: -1, max: 1 },
  hatPan: { min: -1, max: 1 },
  melodyPan: { min: -1, max: 1 },
  filterCutoff: { min: 100, max: 12000 },
};

export type MusicAutomationRecordingState = {
  armed: boolean;
  playing: boolean;
  step: number;
};

export function getMusicAutomationRecordingPoint(
  state: MusicAutomationRecordingState,
  target: MusicAutomationTarget,
  value: number,
): MusicAutomationPoint | null {
  if (!state.armed || !state.playing) return null;
  if (!Number.isInteger(state.step) ||
      state.step < 0 ||
      state.step >= MUSIC_AUTOMATION_RECORDING_STEP_COUNT) return null;
  if (!Number.isFinite(value)) return null;

  const range = AUTOMATION_RANGES[target];
  return {
    step: state.step,
    value: Math.min(range.max, Math.max(range.min, value)),
  };
}

export function recordMusicAutomationValue(
  lanes: MusicAutomationLane[],
  state: MusicAutomationRecordingState,
  target: MusicAutomationTarget,
  value: number,
): MusicAutomationLane[] {
  const point = getMusicAutomationRecordingPoint(state, target, value);
  if (!point) return lanes;

  const laneIndex = lanes.findIndex((lane) => lane.target === target);
  const existingLane = laneIndex >= 0 ? lanes[laneIndex] : undefined;

  if (existingLane?.points.some(
    (item) => item.step === point.step && item.value === point.value
  )) return lanes;

  const points = (existingLane?.points ?? [])
    .filter((item) => item.step !== point.step)
    .concat(point)
    .sort((a, b) => a.step - b.step);

  const next = [...lanes];
  const lane = { target, points };

  if (laneIndex < 0) next.push(lane);
  else next[laneIndex] = lane;

  return next;
}
