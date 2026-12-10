import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { MUSIC_STEPS, type MusicAutomationPoint } from "../music/model";

type Props = {
  points: MusicAutomationPoint[];
  barCount: number;
  min: number;
  max: number;
  onAddPoint: (point: MusicAutomationPoint) => void;
  onMovePoint: (previousStep: number, point: MusicAutomationPoint) => void;
  onDeletePoint: (step: number) => void;
};

type DragPreview = {
  previousStep: number;
  point: MusicAutomationPoint;
};

export default function MusicAutomationEditor({
  points,
  barCount,
  min,
  max,
  onAddPoint,
  onMovePoint,
  onDeletePoint,
}: Props) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const dragRef = useRef<DragPreview | null>(null);
  const [preview, setPreview] = useState<DragPreview | null>(null);
  const safeBarCount = Math.max(1, Math.trunc(barCount) || 1);
  const maxStep = safeBarCount * MUSIC_STEPS - 1;

  useEffect(() => () => {
    dragRef.current = null;
    cleanupRef.current?.();
  }, []);

  const getPoint = (x: number, y: number, bounds: DOMRect): MusicAutomationPoint => {
    const horizontal = Math.max(0, Math.min(1, (x - bounds.left) / bounds.width));
    const vertical = Math.max(0, Math.min(1, 1 - (y - bounds.top) / bounds.height));
    return {
      step: Math.max(0, Math.min(maxStep, Math.round(horizontal * maxStep))),
      value: min + vertical * (max - min),
    };
  };

  const beginDrag = (
    event: ReactMouseEvent<HTMLButtonElement>,
    point: MusicAutomationPoint,
  ) => {
    if (event.button !== 0 || dragRef.current) return;
    const bounds = stageRef.current?.getBoundingClientRect();
    if (!bounds || !bounds.width || !bounds.height) return;

    event.preventDefault();
    event.stopPropagation();

    const initial = { previousStep: point.step, point: { ...point } };
    dragRef.current = initial;
    setPreview(initial);

    const handleMove = (moveEvent: MouseEvent) => {
      const current = dragRef.current;
      if (!current) return;
      const next = {
        previousStep: current.previousStep,
        point: getPoint(moveEvent.clientX, moveEvent.clientY, bounds),
      };
      dragRef.current = next;
      setPreview(next);
    };

    let cleanup = () => {};
    const handleUp = () => {
      const current = dragRef.current;
      dragRef.current = null;
      setPreview(null);
      cleanup();

      if (current && (
        current.previousStep !== current.point.step ||
        Math.abs(current.point.value - point.value) > 0.0001
      )) {
        onMovePoint(current.previousStep, current.point);
      }
    };

    cleanup = () => {
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", handleUp);
      cleanupRef.current = null;
    };
    cleanupRef.current = cleanup;
    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseup", handleUp);
  };

  const handleStageClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    onAddPoint(getPoint(event.clientX, event.clientY, bounds));
  };

  const visiblePoints = points.filter((point) => point.step >= 0 && point.step <= maxStep);
  if (preview) {
    const oldIndex = visiblePoints.findIndex(
      (point) => point.step === preview.previousStep
    );
    if (oldIndex >= 0) visiblePoints.splice(oldIndex, 1);
    const collision = visiblePoints.findIndex(
      (point) => point.step === preview.point.step
    );
    if (collision >= 0) visiblePoints.splice(collision, 1);
    visiblePoints.push(preview.point);
  }
  visiblePoints.sort((a, b) => a.step - b.step);

  const polyline = visiblePoints.map((point) => {
    const y = 100 - ((point.value - min) / Math.max(0.0001, max - min)) * 100;
    return `${point.step},${y}`;
  }).join(" ");

  return (
    <div className="music-automation-editor">
      <div className="music-automation-scroll">
        <div
          className="music-automation-track"
          style={{ minWidth: `${safeBarCount * 44}px` }}
        >
      <div
        className="music-automation-stage"
        style={{ backgroundSize: `${100 / safeBarCount}% 100%, 100% 100%` }}
        ref={stageRef}
        onClick={handleStageClick}
        role="group"
        aria-label={`Automation timeline spanning ${safeBarCount} bars. Click to add points.`}
      >
        <svg
          className="music-automation-curve"
          viewBox={`0 0 ${maxStep} 100`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {visiblePoints.length > 1 && <polyline points={polyline} />}
        </svg>
        {visiblePoints.map((point) => {
          const y = 100 - ((point.value - min) / Math.max(0.0001, max - min)) * 100;
          return (
            <button
              type="button"
              key={point.step}
              className="music-automation-point"
              style={{ left: `${point.step / maxStep * 100}%`, top: `${y}%` }}
              onMouseDown={(event) => beginDrag(event, point)}
              onClick={(event) => event.stopPropagation()}
              onContextMenu={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onDeletePoint(point.step);
              }}
              title={`Step ${point.step + 1} · ${point.value.toFixed(2)} · Drag to move · Right-click to remove`}
              aria-label={`Automation point at step ${point.step + 1}, value ${point.value.toFixed(2)}`}
            />
          );
        })}
      </div>
      <div
        className="music-automation-bar-labels"
        style={{ gridTemplateColumns: `repeat(${safeBarCount}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: safeBarCount }, (_, index) => (
          <span key={index}>BAR {index + 1}</span>
        ))}
      </div>
        </div>
      </div>
    </div>
  );
}
