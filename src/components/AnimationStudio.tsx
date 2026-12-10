import { recordHistorySnapshot, undoHistorySnapshot, redoHistorySnapshot } from "../shared/history";
import { STUDIO_ASSET_USE_EVENT, fetchStudioAssetFile, type StudioAssetUseRequest } from "../studioAssetEvents";
import { STUDIO_COMMAND_EVENT, type StudioCommandRequest } from "../shortcuts/registry";
import { get as idbGet, set as idbSet } from "idb-keyval";
import {
  loadRecoverySnapshot,
  saveRecoverySnapshot,
  clearRecoverySnapshot,
} from "../storage/recovery";
import { isRecoveryNewer } from "../storage/recoveryModel";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent
} from "react";
import {
  GIFEncoder,
  applyPalette,
  quantize
} from "gifenc";
import {
  Square,
  Circle,
  Type,
  Trash2,
  Play,
  Pause,
  SkipBack,
  Diamond,
  Download,
  Save,
  Eye,
  EyeOff,
  ChevronUp,
  ChevronDown,
  Lock,
  Unlock,
  Layers,
  RotateCcw,
  ImagePlus,
  Undo2,
  Redo2,
  Copy,
} from "lucide-react";

import {
  ANIMATION_WIDTH,
  ANIMATION_HEIGHT,
  isValidAnimationCanvasSize,
  createAnimationObject,
  createAnimationImageObject,
  evaluateAnimationTransform,
  upsertAnimationKeyframe,
  updateAnimationObject,
  clampAnimationTime,
  type AnimationObject,
  type AnimationObjectKind,
  type AnimationEasing,
  type AnimationMotionPathHandle,
  getAnimationMotionPathControls,
  updateAnimationMotionPath,
  updateAnimationKeyframeEasing,
} from "../animation/model";

import { createLottieAnimation } from "../animation/lottie";
import {
  calculateResizeTransform,
  type ResizeHandle
} from "../animation/interaction";
import {
  snapAnimationPosition,
  snapRotationToRightAngle
} from "../animation/snapping";

import "./AnimationStudio.css";

type CanvasGesture = {
  objectId: string;
  mode:
    | "move"
    | "resize-corner"
    | "resize-left"
    | "resize-right"
    | "resize-top"
    | "resize-bottom"
    | "rotate";
  startPointerX: number;
  startPointerY: number;
  startObjectX: number;
  startObjectY: number;
  startWidth: number;
  startHeight: number;
  startRotation: number;
  startAngle: number;
};

type ProjectHistory = {
  past: AnimationProject[];
  future: AnimationProject[];
};

type AnimationProject = {
  version: 1;
  width: number;
  height: number;
  duration: number;
  fps: number;
  background: string;
  objects: AnimationObject[];
};

type StoredAnimationProject = {
  storageVersion: 1;
  savedAt: number;
  project: AnimationProject;
};

type AnimationExportFormat =
  | "gif"
  | "webp"
  | "apng"
  | "mp4"
  | "png-sequence"
  | "lottie";

const ANIMATION_EXPORT_LABELS: Record<AnimationExportFormat, string> = {
  gif: "GIF",
  webp: "WebP",
  apng: "APNG",
  mp4: "MP4",
  "png-sequence": "PNG sequence",
  lottie: "Lottie JSON"
};

const ANIMATION_EASING_LABELS: Record<AnimationEasing, string> = {
  "linear": "Linear",
  "ease-in": "Ease In",
  "ease-out": "Ease Out",
  "ease-in-out": "Ease In Out",
  "hold": "Hold"
};

const ANIMATION_CANVAS_PRESETS = [
  { id: "classic", label: "Classic · 1200 × 800", width: 1200, height: 800 },
  { id: "hd", label: "HD landscape · 1920 × 1080", width: 1920, height: 1080 },
  { id: "4k", label: "4K landscape · 3840 × 2160", width: 3840, height: 2160 },
  { id: "square", label: "Square · 1080 × 1080", width: 1080, height: 1080 },
  { id: "portrait", label: "Portrait · 1080 × 1350", width: 1080, height: 1350 },
  { id: "story", label: "Story · 1080 × 1920", width: 1080, height: 1920 },
  { id: "vertical-4k", label: "4K vertical · 2160 × 3840", width: 2160, height: 3840 }
] as const;

function getAnimationCanvasPreset(width: number, height: number): string {
  return ANIMATION_CANVAS_PRESETS.find(
    preset => preset.width === width && preset.height === height
  )?.id ?? "custom";
}

const STORAGE_KEY = "katz-studio.animationProject";
const RECOVERY_KEY = "katz-studio.animationProject.recovery.v1";

function createDefaultProject(): AnimationProject {
  return {
    version: 1,
    width: ANIMATION_WIDTH,
    height: ANIMATION_HEIGHT,
    duration: 4,
    fps: 12,
    background: "#ffffff",
    objects: []
  };
}

function loadAnimationProject(): AnimationProject {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (!saved) return createDefaultProject();

    const parsedProject = JSON.parse(saved) as AnimationProject;
    const width = Number.isFinite(parsedProject.width)
      ? Math.round(parsedProject.width)
      : ANIMATION_WIDTH;
    const height = Number.isFinite(parsedProject.height)
      ? Math.round(parsedProject.height)
      : ANIMATION_HEIGHT;

    if (!isValidAnimationCanvasSize(width, height)) {
      return createDefaultProject();
    }

    const project = { ...parsedProject, width, height };

    if (
      project.version !== 1 ||
      !Array.isArray(project.objects) ||
      !Number.isFinite(project.duration) ||
      !Number.isFinite(project.fps)
    ) {
      return createDefaultProject();
    }

    return {
      ...createDefaultProject(),
      ...project,
      duration: Math.max(1, Math.min(20, project.duration)),
      fps: Math.max(6, Math.min(30, project.fps)),
      objects: project.objects.filter(object =>
        object &&
        typeof object.id === "string" &&
        ["rect", "ellipse", "text", "image"].includes(object.kind) &&
        (object.kind !== "image" || typeof object.imageData === "string") &&
        Array.isArray(object.keyframes)
      )
    };
  } catch {
    return createDefaultProject();
  }
}

function escapeXml(value: string): string {
  return value.replace(/[<>&"']/g, character => ({
    "<": "&lt;",
    ">": "&gt;",
    "&": "&amp;",
    '"': "&quot;",
    "'": "&apos;"
  })[character] || character);
}

function buildAnimationSvg(
  objects: AnimationObject[],
  background: string,
  time: number,
  width = ANIMATION_WIDTH,
  height = ANIMATION_HEIGHT
): string {
  const contents = objects
    .filter(object => object.visible)
    .map(object => {
      const transform = evaluateAnimationTransform(object, time);
      const rotation = Number(transform.rotation.toFixed(3));
      const opacity = Math.max(0, Math.min(1, transform.opacity));
      const color = escapeXml(object.fill);

      let shape: string;

      if (object.kind === "image") {
        shape =
          `<image href="${escapeXml(object.imageData || "")}" ` +
          `width="${transform.width}" height="${transform.height}" ` +
          `preserveAspectRatio="none"/>`;
      } else if (object.kind === "rect") {
        shape =
          `<rect width="${transform.width}" height="${transform.height}" ` +
          `rx="3" fill="${color}"/>`;
      } else if (object.kind === "ellipse") {
        shape =
          `<ellipse cx="${transform.width / 2}" cy="${transform.height / 2}" ` +
          `rx="${transform.width / 2}" ry="${transform.height / 2}" fill="${color}"/>`;
      } else {
        shape =
          `<text x="0" y="${object.fontSize}" font-size="${object.fontSize}" ` +
          `font-family="Arial,sans-serif" font-weight="700" fill="${color}">` +
          `${escapeXml(object.text)}</text>`;
      }

      return (
        `<g transform="translate(${transform.x} ${transform.y}) ` +
        `rotate(${rotation} ${transform.width / 2} ${transform.height / 2})" ` +
        `opacity="${opacity}">${shape}</g>`
      );
    })
    .join("");

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" ` +
    `width="${width}" height="${height}" ` +
    `viewBox="0 0 ${width} ${height}">` +
    `<rect width="100%" height="100%" fill="${escapeXml(background)}"/>` +
    contents +
    `</svg>`
  );
}

function formatTime(time: number): string {
  const minutes = Math.floor(time / 60);
  const seconds = time % 60;

  return (
    `${String(minutes).padStart(2, "0")}:` +
    seconds.toFixed(2).padStart(5, "0")
  );
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  link.click();

  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

async function renderAnimationPngFrame(
  canvas: HTMLCanvasElement,
  context: CanvasRenderingContext2D,
  project: AnimationProject,
  time: number
): Promise<Blob> {
  const svg = buildAnimationSvg(project.objects, project.background, time, project.width, project.height);
  const source = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(source);

  try {
    const image = new Image();

    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Could not render an animation frame."));
      image.src = url;
    });

    context.clearRect(0, 0, project.width, project.height);
    context.drawImage(image, 0, 0, project.width, project.height);

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(blob => {
        if (blob) resolve(blob);
        else reject(new Error("Could not encode a PNG animation frame."));
      }, "image/png");
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function animationResponseError(response: Response): Promise<string> {
  try {
    const data = await response.json() as { error?: string };
    return data.error || `Request failed (${response.status}).`;
  } catch {
    return `Request failed (${response.status}).`;
  }
}

function ObjectIcon({ kind }: { kind: AnimationObjectKind }) {
  if (kind === "rect") return <Square size={15}/>;
  if (kind === "ellipse") return <Circle size={15}/>;
  return <Type size={15}/>;
}

export default function AnimationStudio() {
  const [project, setProject] = useState<AnimationProject>(loadAnimationProject);
  const [canvasPreset, setCanvasPreset] = useState(
    () => getAnimationCanvasPreset(project.width, project.height)
  );
  const [customCanvasWidth, setCustomCanvasWidth] = useState(project.width);
  const [customCanvasHeight, setCustomCanvasHeight] = useState(project.height);
  const [zoomPercent, setZoomPercent] = useState(100);
  const [canvasDisplayWidth, setCanvasDisplayWidth] = useState<number | null>(null);
  const [panMode, setPanMode] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [motionPathMode, setMotionPathMode] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [playhead, setPlayhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [gridVisible, setGridVisible] = useState(true);
  const [saveStatus, setSaveStatus] = useState("Loading project");
  const [exporting, setExporting] = useState(false);
  const [exportFormat, setExportFormat] = useState<AnimationExportFormat>("gif");
  const [onionSkin, setOnionSkin] = useState(false);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [snapGuides, setSnapGuides] = useState<{
    vertical: number | null;
    horizontal: number | null;
  }>({ vertical: null, horizontal: null });
  const [projectReady, setProjectReady] = useState(false);
  const [history, setHistory] = useState<ProjectHistory>({ past: [], future: [] });

  const svgRef = useRef<SVGSVGElement | null>(null);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const panListenersRef = useRef<{
    move: (event: MouseEvent) => void;
    finish: () => void;
  } | null>(null);
  const pathGestureListenersRef = useRef<{
    move: (event: MouseEvent) => void;
    finish: () => void;
  } | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const playheadRef = useRef(0);
  const projectRef = useRef(project);
  const historyRef = useRef<ProjectHistory>({ past: [], future: [] });

  const gestureRef = useRef<CanvasGesture | null>(null);
  const gestureListenersRef = useRef<{
    move: (event: MouseEvent) => void;
    finish: (event: MouseEvent) => void;
  } | null>(null);

  useEffect(() => {
    return () => {
      const listeners = gestureListenersRef.current;
      if (listeners) {
        window.removeEventListener("mousemove", listeners.move);
        window.removeEventListener("mouseup", listeners.finish);
      }
      gestureListenersRef.current = null;
      gestureRef.current = null;

      const panListeners = panListenersRef.current;
      if (panListeners) {
        window.removeEventListener("mousemove", panListeners.move);
        window.removeEventListener("mouseup", panListeners.finish);
      }
      panListenersRef.current = null;

      const pathListeners = pathGestureListenersRef.current;
      if (pathListeners) {
        window.removeEventListener("mousemove", pathListeners.move);
        window.removeEventListener("mouseup", pathListeners.finish);
      }
      pathGestureListenersRef.current = null;
    };
  }, []);

  const selectedObject = project.objects.find(object => object.id === selectedId);

  const selectedTransform = useMemo(
    () => selectedObject
      ? evaluateAnimationTransform(selectedObject, playhead)
      : null,
    [selectedObject, playhead]
  );

  const selectedKeyframe = selectedObject?.keyframes.find(
    frame => Math.abs(frame.time - playhead) <= 0.001
  ) ?? null;

  const renderedObjects = useMemo(
    () => project.objects
      .filter(object => object.visible)
      .map(object => ({
        object,
        transform: evaluateAnimationTransform(object, playhead)
      })),
    [project.objects, playhead]
  );

  const onionFrames = useMemo(() => {
    const offset = 1 / project.fps;
    return [
      Math.max(0, playhead - offset),
      Math.min(project.duration, playhead + offset)
    ].filter(time => Math.abs(time - playhead) > 0.0001);
  }, [playhead, project.duration, project.fps]);

  useEffect(() => {
    let active = true;
    const legacyProject = projectRef.current;

    void (async () => {
      try {
        const [saved, recovery] = await Promise.all([
          idbGet<unknown>(STORAGE_KEY),
          loadRecoverySnapshot<AnimationProject>(RECOVERY_KEY),
        ]);
        if (!active) return;

        let restored = legacyProject;
        let primarySavedAt = 0;
        let hasStoredProject = false;

        if (saved && typeof saved === "object" && !Array.isArray(saved)) {
          const record = saved as Record<string, unknown>;
          const isEnvelope =
            record.storageVersion === 1 &&
            record.project !== null &&
            typeof record.project === "object";

          const candidate = isEnvelope
            ? record.project as AnimationProject
            : saved as AnimationProject;

          if (
            candidate.version === 1 &&
            Array.isArray(candidate.objects)
          ) {
            restored = candidate;
            hasStoredProject = true;

            if (isEnvelope && typeof record.savedAt === "number" &&
                Number.isFinite(record.savedAt)) {
              primarySavedAt = Math.max(0, record.savedAt);
            }
          }
        }

        if (recovery) {
          const candidate = recovery.data;
          const validRecovery =
            candidate !== null &&
            typeof candidate === "object" &&
            candidate.version === 1 &&
            Array.isArray(candidate.objects) &&
            Number.isFinite(candidate.width) &&
            Number.isFinite(candidate.height) &&
            isValidAnimationCanvasSize(candidate.width, candidate.height) &&
            Number.isFinite(candidate.duration) &&
            Number.isFinite(candidate.fps);

          if (!validRecovery) {
            void clearRecoverySnapshot(RECOVERY_KEY).catch(() => undefined);
          } else if (isRecoveryNewer(recovery, primarySavedAt)) {
            const savedAt = new Date(recovery.savedAt).toLocaleString();
            const shouldRecover = window.confirm(
              `An Animation recovery snapshot from ${savedAt} is available.\\n\\n` +
              `Restore that version?`,
            );

            if (shouldRecover) {
              restored = candidate;
              setSaveStatus("Recovered animation snapshot");
            } else {
              void clearRecoverySnapshot(RECOVERY_KEY).catch(() => undefined);
            }
          }
        }

        projectRef.current = restored;
        setProject(restored);

        if (!hasStoredProject && restored === legacyProject) {
          const savedAt = Date.now();
          await idbSet(STORAGE_KEY, {
            storageVersion: 1,
            savedAt,
            project: restored,
          } satisfies StoredAnimationProject);
        }

        if (hasStoredProject) setSaveStatus("Project restored");
      } catch {
        setSaveStatus("Using local project copy");
      } finally {
        if (active) setProjectReady(true);
      }
    })();

    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!projectReady) return;

    const timeout = window.setTimeout(() => {
      const savedAt = Date.now();

      void (async () => {
        try {
          await saveRecoverySnapshot(RECOVERY_KEY, project, savedAt);
        } catch (error) {
          console.warn("Animation recovery snapshot could not be saved:", error);
        }

        try {
          const stored: StoredAnimationProject = {
            storageVersion: 1,
            savedAt,
            project,
          };
          await idbSet(STORAGE_KEY, stored);
          setSaveStatus("Saved on this device");
        } catch {
          try {
            if (!project.objects.some(object => object.kind === "image")) {
              window.localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
              setSaveStatus("Saved on this device");
            } else {
              setSaveStatus("Image project save failed");
            }
          } catch {
            setSaveStatus("Project save unavailable");
          }
        }
      })();
    }, 300);

    return () => window.clearTimeout(timeout);
  }, [project, projectReady]);

  useEffect(() => {
    if (!playing) return;

    const startedAt = performance.now() - playheadRef.current * 1000;
    let frameId = 0;

    const tick = (now: number) => {
      const next = (now - startedAt) / 1000;

      if (next >= project.duration) {
        playheadRef.current = project.duration;
        setPlayhead(project.duration);
        setPlaying(false);
        return;
      }

      playheadRef.current = next;
      setPlayhead(next);
      frameId = window.requestAnimationFrame(tick);
    };

    frameId = window.requestAnimationFrame(tick);

    return () => window.cancelAnimationFrame(frameId);
  }, [playing, project.duration]);

  function seek(time: number) {
    const next = clampAnimationTime(time, project.duration);
    setPlaying(false);
    playheadRef.current = next;
    setPlayhead(next);
  }

  const updateProject = useCallback((
    updater: (current: AnimationProject) => AnimationProject,
    recordHistory = true
  ) => {
    const current = projectRef.current;
    const next = updater(current);
    if (next === current) return;

    if (recordHistory) {
      const nextHistory = recordHistorySnapshot(historyRef.current, current);
      historyRef.current = nextHistory;
      setHistory(nextHistory);
    }

    projectRef.current = next;
    setProject(next);
  }, []);

  function chooseCanvasPreset(value: string) {
    setCanvasPreset(value);

    if (value === "custom") {
      setCustomCanvasWidth(projectRef.current.width);
      setCustomCanvasHeight(projectRef.current.height);
      return;
    }

    const preset = ANIMATION_CANVAS_PRESETS.find(item => item.id === value);
    if (!preset) return;

    setCustomCanvasWidth(preset.width);
    setCustomCanvasHeight(preset.height);

    updateProject(current => {
      if (current.width === preset.width && current.height === preset.height) {
        return current;
      }
      return { ...current, width: preset.width, height: preset.height };
    });
    setSaveStatus(`Canvas set to ${preset.width} × ${preset.height}`);
  }

  function applyCustomCanvasSize() {
    const width = Math.round(customCanvasWidth);
    const height = Math.round(customCanvasHeight);

    if (!isValidAnimationCanvasSize(width, height)) {
      setSaveStatus("Canvas must be at least 16 × 16, at most 4096 × 4096 and no larger than 16 megapixels.");
      return;
    }

    setCustomCanvasWidth(width);
    setCustomCanvasHeight(height);
    updateProject(current => ({ ...current, width, height }));
    setSaveStatus(`Custom canvas set to ${width} × ${height}`);
  }

  function rememberHistory() {
    const nextHistory = recordHistorySnapshot(historyRef.current, projectRef.current);
    historyRef.current = nextHistory;
    setHistory(nextHistory);
  }

  function undoProject() {
    const result = undoHistorySnapshot(historyRef.current, projectRef.current);
    if (result.snapshot === null) return;

    historyRef.current = result.history;
    setHistory(result.history);
    projectRef.current = result.snapshot;
    setProject(result.snapshot);
    setSaveStatus("Undo");
  }

  function redoProject() {
    const result = redoHistorySnapshot(historyRef.current, projectRef.current);
    if (result.snapshot === null) return;

    historyRef.current = result.history;
    setHistory(result.history);
    projectRef.current = result.snapshot;
    setProject(result.snapshot);
    setSaveStatus("Redo");
  }

  function patchObject(
    id: string,
    patch: Parameters<typeof updateAnimationObject>[1],
    recordHistory = true
  ) {
    updateProject(current => ({
      ...current,
      objects: current.objects.map(object =>
        object.id === id
          ? updateAnimationObject(object, patch, playheadRef.current)
          : object
      )
    }), recordHistory);
  }

  function addObject(kind: AnimationObjectKind) {
    const object = createAnimationObject(
      crypto.randomUUID(),
      kind,
      project.objects.length
    );

    updateProject(current => ({
      ...current,
      objects: [...current.objects, object]
    }));

    setSelectedId(object.id);
    setPlaying(false);
  }

  const deleteSelectedObject = useCallback(() => {
    if (!selectedId) return;

    updateProject(current => ({
      ...current,
      objects: current.objects.filter(object => object.id !== selectedId)
    }));

    setSelectedId("");
  }, [selectedId, updateProject]);

  function moveLayer(id: string, direction: -1 | 1) {
    updateProject(current => {
      const index = current.objects.findIndex(object => object.id === id);
      const destination = index + direction;

      if (index < 0 || destination < 0 || destination >= current.objects.length) {
        return current;
      }

      const objects = [...current.objects];
      [objects[index], objects[destination]] =
        [objects[destination], objects[index]];

      return { ...current, objects };
    });
  }

  function addKeyframe() {
    if (!selectedId) return;

    updateProject(current => ({
      ...current,
      objects: current.objects.map(object =>
        object.id === selectedId
          ? upsertAnimationKeyframe(object, playheadRef.current)
          : object
      )
    }));
  }

  function deleteSelectedKeyframe() {
    if (!selectedId || !selectedKeyframe) return;

    const deletedTime = selectedKeyframe.time;

    updateProject(current => ({
      ...current,
      objects: current.objects.map(object =>
        object.id === selectedId
          ? {
              ...object,
              keyframes: object.keyframes.filter(
                frame => Math.abs(frame.time - deletedTime) > 0.001
              )
            }
          : object
      )
    }));

    setSaveStatus(`Keyframe at ${formatTime(deletedTime)} deleted`);
  }

  function changeSelectedKeyframeEasing(easing: AnimationEasing) {
    if (!selectedObject || !selectedKeyframe) return;

    updateProject(current => ({
      ...current,
      objects: current.objects.map(object =>
        object.id === selectedObject.id
          ? updateAnimationKeyframeEasing(
              object,
              selectedKeyframe.time,
              easing
            )
          : object
      )
    }));

    setSaveStatus(
      `${ANIMATION_EASING_LABELS[easing]} applied at ${formatTime(selectedKeyframe.time)}`
    );
  }

  function beginMotionPathHandleGesture(
    event: ReactMouseEvent<SVGElement>,
    object: AnimationObject,
    keyframeTime: number,
    handle: AnimationMotionPathHandle
  ) {
    event.stopPropagation();
    event.preventDefault();

    if (event.button !== 0 || object.locked) return;

    const previous = pathGestureListenersRef.current;
    if (previous) {
      window.removeEventListener("mousemove", previous.move);
      window.removeEventListener("mouseup", previous.finish);
    }

    rememberHistory();

    const finish = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", finish);
      if (pathGestureListenersRef.current?.move === move) {
        pathGestureListenersRef.current = null;
      }
    };

    const move = (mouseEvent: MouseEvent) => {
      if ((mouseEvent.buttons & 1) === 0) {
        finish();
        return;
      }

      mouseEvent.preventDefault();
      const point = pointFromClient(mouseEvent.clientX, mouseEvent.clientY);

      updateProject(current => ({
        ...current,
        objects: current.objects.map(item =>
          item.id === object.id
            ? updateAnimationMotionPath(item, keyframeTime, handle, point)
            : item
        )
      }), false);
    };

    pathGestureListenersRef.current = { move, finish };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", finish);
  }

  function beginPanGesture(clientX: number, clientY: number) {
    const wrap = canvasWrapRef.current;
    if (!wrap) return;

    const previous = panListenersRef.current;
    if (previous) {
      window.removeEventListener("mousemove", previous.move);
      window.removeEventListener("mouseup", previous.finish);
    }

    const startX = clientX;
    const startY = clientY;
    const startScrollLeft = wrap.scrollLeft;
    const startScrollTop = wrap.scrollTop;

    setIsPanning(true);

    const finish = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", finish);
      if (panListenersRef.current?.move === move) {
        panListenersRef.current = null;
      }
      setIsPanning(false);
    };

    const move = (event: MouseEvent) => {
      if (event.buttons === 0) {
        finish();
        return;
      }

      event.preventDefault();
      wrap.scrollLeft = startScrollLeft - (event.clientX - startX);
      wrap.scrollTop = startScrollTop - (event.clientY - startY);
    };

    panListenersRef.current = { move, finish };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", finish);
  }

  function adjustZoom(direction: -1 | 1) {
    const svg = svgRef.current;
    if (!svg) return;

    const currentWidth = svg.getBoundingClientRect().width;
    if (currentWidth <= 0) return;

    const nextZoom = Math.max(
      10,
      Math.min(400, zoomPercent + direction * 10)
    );

    if (nextZoom === zoomPercent) return;

    setCanvasDisplayWidth(currentWidth * nextZoom / zoomPercent);
    setZoomPercent(nextZoom);
  }

  function fitCanvas() {
    const wrap = canvasWrapRef.current;
    if (!wrap) return;

    const availableWidth = Math.max(100, wrap.clientWidth - 36);
    const availableHeight = Math.max(100, wrap.clientHeight - 36);
    const aspectRatio = project.width / project.height;

    const fittedWidth = Math.max(
      80,
      Math.min(availableWidth, availableHeight * aspectRatio)
    );

    setCanvasDisplayWidth(fittedWidth);
    setZoomPercent(100);

    window.requestAnimationFrame(() => {
      const currentWrap = canvasWrapRef.current;
      const svg = svgRef.current;
      if (!currentWrap || !svg) return;

      const wrapRect = currentWrap.getBoundingClientRect();
      const svgRect = svg.getBoundingClientRect();

      const canvasCenterX =
        currentWrap.scrollLeft +
        svgRect.left - wrapRect.left +
        svgRect.width / 2;

      const canvasCenterY =
        currentWrap.scrollTop +
        svgRect.top - wrapRect.top +
        svgRect.height / 2;

      currentWrap.scrollTo({
        left: Math.max(0, canvasCenterX - currentWrap.clientWidth / 2),
        top: Math.max(0, canvasCenterY - currentWrap.clientHeight / 2)
      });
    });
  }

  function frameSelected() {
    const wrap = canvasWrapRef.current;
    const svg = svgRef.current;
    if (!wrap || !svg || !selectedTransform) return;

    const wrapRect = wrap.getBoundingClientRect();
    const svgRect = svg.getBoundingClientRect();
    const scale = svgRect.width / project.width;

    const objectCenterX =
      wrap.scrollLeft +
      svgRect.left - wrapRect.left +
      (selectedTransform.x + selectedTransform.width / 2) * scale;

    const objectCenterY =
      wrap.scrollTop +
      svgRect.top - wrapRect.top +
      (selectedTransform.y + selectedTransform.height / 2) * scale;

    wrap.scrollTo({
      left: Math.max(0, objectCenterX - wrap.clientWidth / 2),
      top: Math.max(0, objectCenterY - wrap.clientHeight / 2),
      behavior: "smooth"
    });
  }

  function pointFromClient(clientX: number, clientY: number) {
    const svg = svgRef.current;
    const rect = svg?.getBoundingClientRect();

    if (!svg || !rect || rect.width <= 0 || rect.height <= 0) {
      return { x: 0, y: 0 };
    }

    return {
      x: (clientX - rect.left) * projectRef.current.width / rect.width,
      y: (clientY - rect.top) * projectRef.current.height / rect.height
    };
  }

  function beginObjectGesture(
    event: ReactMouseEvent<SVGElement>,
    object: AnimationObject,
    mode: CanvasGesture["mode"]
  ) {
    event.stopPropagation();
    event.preventDefault();

    if (panMode || event.button === 1) {
      beginPanGesture(event.clientX, event.clientY);
      return;
    }

    if (event.button !== 0 || object.locked) return;

    setSelectedId(object.id);
    setPlaying(false);

    // Remove stale listeners before starting another gesture.
    const previous = gestureListenersRef.current;
    if (previous) {
      window.removeEventListener("mousemove", previous.move);
      window.removeEventListener("mouseup", previous.finish);
    }

    const point = pointFromClient(event.clientX, event.clientY);
    const transform = evaluateAnimationTransform(object, playheadRef.current);
    const centerX = transform.x + transform.width / 2;
    const centerY = transform.y + transform.height / 2;

    rememberHistory();

    gestureRef.current = {
      objectId: object.id,
      mode,
      startPointerX: point.x,
      startPointerY: point.y,
      startObjectX: transform.x,
      startObjectY: transform.y,
      startWidth: transform.width,
      startHeight: transform.height,
      startRotation: transform.rotation,
      startAngle: Math.atan2(point.y - centerY, point.x - centerX)
    };

    const onMove = (mouseEvent: MouseEvent) => {
      const gesture = gestureRef.current;
      if (!gesture) return;

      if ((mouseEvent.buttons & 1) === 0) {
        onFinish();
        return;
      }

      mouseEvent.preventDefault();

      const current = pointFromClient(mouseEvent.clientX, mouseEvent.clientY);
      const dx = current.x - gesture.startPointerX;
      const dy = current.y - gesture.startPointerY;

      if (gesture.mode === "move") {
        const proposed = {
          id: gesture.objectId,
          x: gesture.startObjectX + dx,
          y: gesture.startObjectY + dy,
          width: gesture.startWidth,
          height: gesture.startHeight,
          rotation: gesture.startRotation
        };

        if (snapEnabled && !mouseEvent.altKey) {
          const canvasRect = svgRef.current?.getBoundingClientRect();
          const tolerance = canvasRect && canvasRect.width > 0
            ? 8 * projectRef.current.width / canvasRect.width
            : 10;

          const others = projectRef.current.objects
            .filter(object => object.id !== gesture.objectId && object.visible)
            .map(object => ({
              id: object.id,
              ...evaluateAnimationTransform(object, playheadRef.current)
            }));

          const snapped = snapAnimationPosition({
            object: proposed,
            others,
            canvasWidth: projectRef.current.width,
            canvasHeight: projectRef.current.height,
            tolerance,
            gridSize: 40
          });

          setSnapGuides(snapped.guides);
          patchObject(gesture.objectId, {
            x: snapped.x,
            y: snapped.y
          }, false);
        } else {
          setSnapGuides({ vertical: null, horizontal: null });
          patchObject(gesture.objectId, {
            x: proposed.x,
            y: proposed.y
          }, false);
        }

        return;
      }

      if (gesture.mode === "rotate") {
        const centerX = gesture.startObjectX + gesture.startWidth / 2;
        const centerY = gesture.startObjectY + gesture.startHeight / 2;
        const angle = Math.atan2(
          current.y - centerY,
          current.x - centerX
        );

        let delta = (angle - gesture.startAngle) * 180 / Math.PI;
        if (delta > 180) delta -= 360;
        if (delta < -180) delta += 360;

        patchObject(gesture.objectId, {
          rotation: snapRotationToRightAngle(
            gesture.startRotation + delta,
            4
          )
        }, false);
        return;
      }

      const radians = gesture.startRotation * Math.PI / 180;
      const offsetX = current.x -
        (gesture.startObjectX + gesture.startWidth / 2);
      const offsetY = current.y -
        (gesture.startObjectY + gesture.startHeight / 2);

      const localX =
        Math.cos(radians) * offsetX +
        Math.sin(radians) * offsetY +
        gesture.startWidth / 2;

      const localY =
        -Math.sin(radians) * offsetX +
        Math.cos(radians) * offsetY +
        gesture.startHeight / 2;

      const resized = calculateResizeTransform(
        {
          x: gesture.startObjectX,
          y: gesture.startObjectY,
          width: gesture.startWidth,
          height: gesture.startHeight,
          rotation: gesture.startRotation
        },
        localX,
        localY,
        gesture.mode as ResizeHandle
      );

      patchObject(gesture.objectId, resized, false);
    };

    const onFinish = () => {
      if (!gestureRef.current) return;

      gestureRef.current = null;
      setSnapGuides({ vertical: null, horizontal: null });
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onFinish);

      if (gestureListenersRef.current?.move === onMove) {
        gestureListenersRef.current = null;
      }
    };

    gestureListenersRef.current = {
      move: onMove,
      finish: onFinish
    };

    // Standard desktop mouse events, independent of SVG pointer capture.
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onFinish);
  }

  async function importAnimationImage(file: File) {
    const acceptedTypes = ["image/png", "image/jpeg", "image/webp"];

    if (!acceptedTypes.includes(file.type)) {
      setSaveStatus("Import PNG, JPEG or WebP images");
      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      setSaveStatus("Images must be 25 MB or smaller");
      return;
    }

    try {
      const imageData = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Could not read the image."));
        reader.onload = () => {
          if (typeof reader.result === "string") resolve(reader.result);
          else reject(new Error("Invalid image file."));
        };
        reader.readAsDataURL(file);
      });

      const image = new Image();
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error("The selected file is not a valid image."));
        image.src = imageData;
      });

      if (
        image.naturalWidth < 1 ||
        image.naturalHeight < 1 ||
        image.naturalWidth * image.naturalHeight > 16000000
      ) {
        throw new Error("Image dimensions exceed the 16 megapixel limit.");
      }

      const object = createAnimationImageObject(
        crypto.randomUUID(),
        file.name.replace(/\.[^.]+$/, ""),
        imageData,
        image.naturalWidth,
        image.naturalHeight,
        projectRef.current.objects.length,
        projectRef.current.width,
        projectRef.current.height
      );

      updateProject(current => ({
        ...current,
        objects: [...current.objects, object]
      }));
      setSelectedId(object.id);
      setSaveStatus("Image imported");
    } catch (error) {
      setSaveStatus(
        error instanceof Error ? `Image import failed: ${error.message}` : "Image import failed"
      );
    }
  }

  const importAnimationImageRef = useRef(importAnimationImage);
  useEffect(() => {
    importAnimationImageRef.current = importAnimationImage;
  });
  useEffect(() => {
    const handleSharedAsset = (event: Event) => {
      const request = (event as CustomEvent<StudioAssetUseRequest>).detail;
      if (!request || request.workspace !== "animating" || request.asset.kind !== "image") {
        return;
      }

      void fetchStudioAssetFile(request.asset)
        .then((file) => importAnimationImageRef.current(file))
        .catch((error) => {
          setSaveStatus(
            error instanceof Error ? `Image import failed: ${error.message}` : "Image import failed"
          );
        });
    };

    window.addEventListener(STUDIO_ASSET_USE_EVENT, handleSharedAsset);
    return () => window.removeEventListener(STUDIO_ASSET_USE_EVENT, handleSharedAsset);
  }, []);

  const duplicateSelectedObject = useCallback(() => {
    if (!selectedObject) return;

    const copy: AnimationObject = {
      ...selectedObject,
      id: crypto.randomUUID(),
      name: `${selectedObject.name} copy`,
      x: selectedObject.x + 24,
      y: selectedObject.y + 24,
      keyframes: selectedObject.keyframes.map(frame => ({
        ...frame,
        x: frame.x + 24,
        y: frame.y + 24
      }))
    };

    updateProject(current => ({
      ...current,
      objects: [...current.objects, copy]
    }));
    setSelectedId(copy.id);
  }, [selectedObject, updateProject, setSelectedId]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const editing = target && (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable
      );
      if (editing) return;

      const command = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();

      if (command && key === "z" && event.shiftKey) {
        event.preventDefault();
        redoProject();
      } else if (command && key === "z") {
        event.preventDefault();
        undoProject();
      } else if (command && key === "y") {
        event.preventDefault();
        redoProject();
      } else if (command && key === "d") {
        event.preventDefault();
        duplicateSelectedObject();
      } else if ((event.key === "Delete" || event.key === "Backspace") && selectedId) {
        event.preventDefault();
        deleteSelectedObject();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedId, history, selectedObject, deleteSelectedObject, duplicateSelectedObject]);


  const studioCommandActionsRef = useRef({
    undoProject, redoProject, duplicateSelectedObject, deleteSelectedObject, selectedId,
  });
  useEffect(() => {
    studioCommandActionsRef.current = {
      undoProject, redoProject, duplicateSelectedObject, deleteSelectedObject, selectedId,
    };
  });

  useEffect(() => {
    const handleStudioCommand = (event: Event) => {
      const request = (event as CustomEvent<StudioCommandRequest>).detail;
      if (!request) return;

      const actions = studioCommandActionsRef.current;
      switch (request.id) {
        case "animation.undo": actions.undoProject(); break;
        case "animation.redo":
        case "animation.redo-y": actions.redoProject(); break;
        case "animation.duplicate": actions.duplicateSelectedObject(); break;
        case "animation.delete":
          if (actions.selectedId) actions.deleteSelectedObject();
          break;
      }
    };

    window.addEventListener(STUDIO_COMMAND_EVENT, handleStudioCommand);
    return () => window.removeEventListener(STUDIO_COMMAND_EVENT, handleStudioCommand);
  }, []);

  function togglePlayback() {
    if (playing) {
      setPlaying(false);
      return;
    }

    if (playheadRef.current >= project.duration) {
      playheadRef.current = 0;
      setPlayhead(0);
    }

    setPlaying(true);
  }

  function saveProjectFile() {
    downloadBlob(
      new Blob([JSON.stringify(project, null, 2)], {
        type: "application/json"
      }),
      "katz-studio-animation.katz2d.json"
    );
  }

  function createNewProject() {
    if (!window.confirm("Start a new animation project? Your current project is autosaved locally.")) {
      return;
    }

    updateProject(() => createDefaultProject());
    setSelectedId("");
    seek(0);
  }

  async function exportGif() {
    if (project.objects.length === 0 || exporting) return;

    setExporting(true);
    setPlaying(false);

    try {
      const canvas = document.createElement("canvas");
      canvas.width = project.width;
      canvas.height = project.height;

      const context = canvas.getContext("2d");
      if (!context) throw new Error("Could not create the GIF render canvas.");

      const encoder = GIFEncoder();
      const frameCount = Math.max(1, Math.ceil(project.duration * project.fps));
      const delay = Math.round(1000 / project.fps);

      for (let frameIndex = 0; frameIndex < frameCount; frameIndex++) {
        const time = frameIndex / project.fps;
        const svg = buildAnimationSvg(project.objects, project.background, time, project.width, project.height);
        const blob = new Blob([svg], {
          type: "image/svg+xml;charset=utf-8"
        });
        const url = URL.createObjectURL(blob);

        try {
          const image = new Image();

          await new Promise<void>((resolve, reject) => {
            image.onload = () => resolve();
            image.onerror = () => reject(new Error("Could not render an animation frame."));
            image.src = url;
          });

          context.clearRect(0, 0, project.width, project.height);
          context.drawImage(image, 0, 0, project.width, project.height);

          const pixels = context.getImageData(
            0, 0, project.width, project.height
          ).data;

          const palette = quantize(pixels, 256);
          const indexedPixels = applyPalette(pixels, palette);

          encoder.writeFrame(indexedPixels, project.width, project.height, {
            palette,
            delay,
            repeat: 0
          });
        } finally {
          URL.revokeObjectURL(url);
        }

        if (frameIndex % 6 === 0 || frameIndex === frameCount - 1) {
          setSaveStatus(`Rendering GIF · ${frameIndex + 1}/${frameCount}`);
          await new Promise<void>(resolve => window.setTimeout(resolve, 0));
        }
      }

      encoder.finish();

      const bytes = encoder.bytes();
      const buffer = bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength
      ) as ArrayBuffer;

      downloadBlob(
        new Blob([buffer], { type: "image/gif" }),
        "katz-studio-animation.gif"
      );

      setSaveStatus("GIF exported successfully");
    } catch (error) {
      setSaveStatus(
        error instanceof Error ? `Export failed: ${error.message}` : "GIF export failed"
      );
    } finally {
      setExporting(false);
    }
  }

  async function exportAnimation() {
    if (!project.objects.length || exporting) return;

    if (exportFormat === "gif") {
      await exportGif();
      return;
    }

    setPlaying(false);
    setExporting(true);

    if (exportFormat === "lottie") {
      try {
        const document = createLottieAnimation(project);
        downloadBlob(
          new Blob([JSON.stringify(document, null, 2)], {
            type: "application/json"
          }),
          "KatZ-Studio-Animation.json"
        );
        setSaveStatus("Lottie JSON exported successfully");
      } catch (error) {
        setSaveStatus(
          error instanceof Error ? `Export failed: ${error.message}` : "Lottie export failed"
        );
      } finally {
        setExporting(false);
      }
      return;
    }

    let exportId: string | null = null;
    const label = ANIMATION_EXPORT_LABELS[exportFormat];

    try {
      const frameCount = Math.max(1, Math.ceil(project.duration * project.fps));
      const startResponse = await fetch("/api/animation-export/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          format: exportFormat,
          width: project.width,
          height: project.height,
          duration: project.duration,
          fps: project.fps,
          frameCount
        })
      });

      if (!startResponse.ok) {
        throw new Error(await animationResponseError(startResponse));
      }

      const startData = await startResponse.json() as { id?: string };
      if (!startData.id) throw new Error("The export service did not return a job ID.");
      exportId = startData.id;

      const canvas = document.createElement("canvas");
      canvas.width = project.width;
      canvas.height = project.height;

      const context = canvas.getContext("2d");
      if (!context) throw new Error("Could not create the animation render canvas.");

      for (let frameIndex = 0; frameIndex < frameCount; frameIndex++) {
        const frame = await renderAnimationPngFrame(
          canvas,
          context,
          project,
          frameIndex / project.fps
        );

        const upload = await fetch(
          `/api/animation-export/${exportId}/frames/${frameIndex}`,
          {
            method: "POST",
            headers: { "Content-Type": "image/png" },
            body: frame
          }
        );

        if (!upload.ok) throw new Error(await animationResponseError(upload));

        setSaveStatus(`Rendering ${label} · ${frameIndex + 1}/${frameCount}`);
        await new Promise<void>(resolve => window.setTimeout(resolve, 0));
      }

      const finishResponse = await fetch(
        `/api/animation-export/${exportId}/finish`,
        { method: "POST" }
      );
      if (!finishResponse.ok) throw new Error(await animationResponseError(finishResponse));

      let completed = false;

      for (let attempt = 0; attempt < 1200; attempt++) {
        const statusResponse = await fetch(
          `/api/animation-export/${exportId}/status`
        );
        if (!statusResponse.ok) throw new Error(await animationResponseError(statusResponse));

        const status = await statusResponse.json() as {
          status?: string;
          progress?: number;
          error?: string;
        };

        if (status.status === "completed") {
          completed = true;
          break;
        }

        if (status.status === "failed") {
          throw new Error(status.error || `${label} encoding failed.`);
        }

        setSaveStatus(`Encoding ${label} · ${status.progress ?? 0}%`);
        await new Promise<void>(resolve => window.setTimeout(resolve, 250));
      }

      if (!completed) throw new Error(`${label} export timed out.`);

      const downloadResponse = await fetch(
        `/api/animation-export/${exportId}/download`
      );
      if (!downloadResponse.ok) {
        throw new Error(await animationResponseError(downloadResponse));
      }

      const filenames: Record<Exclude<AnimationExportFormat, "gif" | "lottie">, string> = {
        webp: "KatZ-Studio-Animation.webp",
        apng: "KatZ-Studio-Animation.apng",
        mp4: "KatZ-Studio-Animation.mp4",
        "png-sequence": "KatZ-Studio-PNG-Frames.zip"
      };

      downloadBlob(await downloadResponse.blob(), filenames[exportFormat]);
      setSaveStatus(`${label} exported successfully`);
    } catch (error) {
      if (exportId) {
        void fetch(`/api/animation-export/${exportId}/cancel`, {
          method: "POST"
        }).catch(() => undefined);
      }

      setSaveStatus(
        error instanceof Error ? `Export failed: ${error.message}` : `${label} export failed`
      );
    } finally {
      setExporting(false);
    }
  }

  return (
    <main className="animation-studio">
      <div className="animation-toolbar">
        <div className="animation-toolbar-group">
          <input
            ref={imageInputRef}
            className="animation-hidden-file-input"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            aria-label="Import image"
            onChange={event => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void importAnimationImage(file);
            }}
          />
          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            title="Import PNG, JPEG or WebP image"
          >
            <ImagePlus size={15}/> Image
          </button>
          <button type="button" onClick={() => addObject("rect")} title="Add rectangle">
            <Square size={15}/> Rectangle
          </button>
          <button type="button" onClick={() => addObject("ellipse")} title="Add ellipse">
            <Circle size={15}/> Ellipse
          </button>
          <button type="button" onClick={() => addObject("text")} title="Add text">
            <Type size={15}/> Text
          </button>
        </div>

        <div className="animation-toolbar-divider"/>

        <label className="animation-toolbar-field">
          Background
          <input
            aria-label="Animation background"
            type="color"
            value={project.background}
            onChange={event => {
              const background = event.currentTarget.value;
              updateProject(current => ({
                ...current,
                background
              }));
            }}
          />
        </label>

        <label className="animation-toolbar-field">
          Length
          <input
            aria-label="Animation duration in seconds"
            type="number"
            min="1"
            max="20"
            step="0.5"
            value={project.duration}
            onChange={event => {
              const duration = Math.max(1, Math.min(20, Number(event.currentTarget.value) || 1));
              updateProject(current => ({ ...current, duration }));
              seek(Math.min(playheadRef.current, duration));
            }}
          />
          sec
        </label>

        <label className="animation-toolbar-field">
          FPS
          <select
            aria-label="Animation frame rate"
            value={project.fps}
            onChange={event => {
              const fps = Number(event.currentTarget.value);
              updateProject(current => ({
                ...current,
                fps
              }));
            }}
          >
            {[6, 12, 15, 24, 30].map(fps => (
              <option value={fps} key={fps}>{fps}</option>
            ))}
          </select>
        </label>

        <div className="animation-toolbar-spacer"/>

        <label className="animation-toolbar-field">
          Format
          <select
            className="animation-format-select"
            aria-label="Animation export format"
            value={exportFormat}
            disabled={exporting}
            onChange={event => setExportFormat(event.currentTarget.value as AnimationExportFormat)}
          >
            <option value="gif">GIF</option>
            <option value="webp">Animated WebP</option>
            <option value="apng">Animated PNG (APNG)</option>
            <option value="mp4">MP4 (H.264)</option>
            <option value="png-sequence">PNG image sequence (ZIP)</option>
            <option value="lottie">Lottie JSON</option>
          </select>
        </label>

        <button
          type="button"
          onClick={undoProject}
          disabled={!history.past.length}
          title="Undo (Ctrl+Z)"
        >
          <Undo2 size={15}/>
        </button>
        <button
          type="button"
          onClick={redoProject}
          disabled={!history.future.length}
          title="Redo (Ctrl+Y)"
        >
          <Redo2 size={15}/>
        </button>
        <button
          type="button"
          onClick={duplicateSelectedObject}
          disabled={!selectedObject}
          title="Duplicate selected object (Ctrl+D)"
        >
          <Copy size={15}/>
        </button>
        <button type="button" onClick={saveProjectFile} title="Download animation project">
          <Save size={15}/> Project
        </button>
        <button
          type="button"
          className="animation-export-button"
          onClick={() => void exportAnimation()}
          disabled={exporting || project.objects.length === 0}
          title={`Export ${ANIMATION_EXPORT_LABELS[exportFormat]}`}
        >
          <Download size={15}/> {exporting ? "Exporting…" : "Export"}
        </button>
        <button type="button" onClick={createNewProject} title="New animation project">
          <RotateCcw size={15}/>
        </button>
      </div>

      <div className="animation-main">
        <aside className="animation-objects-panel">
          <div className="animation-panel-heading">
            <Layers size={15}/> Objects / Layers
            <span>{project.objects.length}</span>
          </div>

          <div className="animation-object-list">
            {[...project.objects].reverse().map(object => {
              const index = project.objects.findIndex(item => item.id === object.id);

              return (
                <div
                  className={`animation-object-row ${selectedId === object.id ? "selected" : ""}`}
                  key={object.id}
                >
                  <button
                    type="button"
                    className="animation-object-select"
                    onClick={() => setSelectedId(object.id)}
                    title={`Select ${object.name}`}
                  >
                    <ObjectIcon kind={object.kind}/>
                    <span>{object.name}</span>
                  </button>

                  <button
                    type="button"
                    className="animation-icon-button"
                    onClick={() => patchObject(object.id, { visible: !object.visible })}
                    title={object.visible ? "Hide object" : "Show object"}
                  >
                    {object.visible ? <Eye size={13}/> : <EyeOff size={13}/>}
                  </button>

                  <button
                    type="button"
                    className="animation-icon-button"
                    onClick={() => patchObject(object.id, { locked: !object.locked })}
                    title={object.locked ? "Unlock object" : "Lock object"}
                  >
                    {object.locked ? <Lock size={13}/> : <Unlock size={13}/>}
                  </button>

                  <div className="animation-layer-order">
                    <button
                      type="button"
                      className="animation-icon-button"
                      disabled={index === project.objects.length - 1}
                      onClick={() => moveLayer(object.id, 1)}
                      title="Move layer up"
                    >
                      <ChevronUp size={13}/>
                    </button>
                    <button
                      type="button"
                      className="animation-icon-button"
                      disabled={index === 0}
                      onClick={() => moveLayer(object.id, -1)}
                      title="Move layer down"
                    >
                      <ChevronDown size={13}/>
                    </button>
                  </div>
                </div>
              );
            })}

            {project.objects.length === 0 && (
              <div className="animation-panel-empty">
                Add a rectangle, ellipse or text object to begin
              </div>
            )}
          </div>

          <div className="animation-panel-footer">
            Objects are saved with this animation project
          </div>
        </aside>

        <section className="animation-stage-panel">
          <div className="animation-stage-heading">
            <span>Canvas · {project.width} × {project.height}</span>
            <span>Frame {Math.floor(playhead * project.fps) + 1}</span>
            <label className="animation-canvas-size-control">
              <span>Size</span>
              <select
                aria-label="Canvas size preset"
                value={canvasPreset}
                onChange={event => chooseCanvasPreset(event.target.value)}
              >
                {ANIMATION_CANVAS_PRESETS.map(preset => (
                  <option key={preset.id} value={preset.id}>{preset.label}</option>
                ))}
                <option value="custom">Custom</option>
              </select>
            </label>
            {canvasPreset === "custom" && (
              <>
                <input
                  className="animation-canvas-size-input"
                  aria-label="Custom canvas width"
                  type="number"
                  min="16"
                  max="4096"
                  step="1"
                  value={customCanvasWidth}
                  onChange={event => setCustomCanvasWidth(Number(event.target.value))}
                />
                <span>×</span>
                <input
                  className="animation-canvas-size-input"
                  aria-label="Custom canvas height"
                  type="number"
                  min="16"
                  max="4096"
                  step="1"
                  value={customCanvasHeight}
                  onChange={event => setCustomCanvasHeight(Number(event.target.value))}
                />
                <button type="button" onClick={applyCustomCanvasSize}>Apply</button>
              </>
            )}
            <button
              type="button"
              className={gridVisible ? "active" : ""}
              onClick={() => setGridVisible(value => !value)}
            >
              Grid
            </button>
            <button
              type="button"
              className={onionSkin ? "active" : ""}
              onClick={() => setOnionSkin(value => !value)}
              title="Show previous and next frame ghosts"
            >
              Onion
            </button>
            <button
              type="button"
              className={snapEnabled ? "active" : ""}
              onClick={() => {
                setSnapEnabled(value => !value);
                setSnapGuides({ vertical: null, horizontal: null });
              }}
              title="Snap to grid, canvas and object edges. Hold Alt to temporarily disable."
            >
              Snap
            </button>
            {selectedObject && selectedObject.keyframes.length >= 2 && (
              <button
                type="button"
                className={motionPathMode ? "active" : ""}
                onClick={() => {
                  const next = !motionPathMode;
                  setMotionPathMode(next);
                  if (next) {
                    const first = [...selectedObject.keyframes]
                      .sort((a, b) => a.time - b.time)[0];
                    seek(first.time);
                  }
                }}
                title="Edit the selected object's Bézier motion path"
              >
                Motion Path
              </button>
            )}
            <div className="animation-viewport-controls">
              <button
                type="button"
                onClick={() => adjustZoom(-1)}
                disabled={zoomPercent <= 10}
                title="Zoom out"
              >
                −
              </button>
              <span className="animation-zoom-label">{zoomPercent}%</span>
              <button
                type="button"
                onClick={() => adjustZoom(1)}
                disabled={zoomPercent >= 400}
                title="Zoom in"
              >
                +
              </button>
              <button
                type="button"
                className={panMode ? "active" : ""}
                onClick={() => setPanMode(value => !value)}
                title="Drag the workspace to pan without moving objects"
              >
                Pan
              </button>
              <button type="button" onClick={fitCanvas} title="Fit the complete canvas in view">
                Fit Canvas
              </button>
              <button
                type="button"
                onClick={frameSelected}
                disabled={!selectedTransform}
                title="Center the selected object in the workspace"
              >
                Frame Selected
              </button>
            </div>
          </div>

          <div
            ref={canvasWrapRef}
            className={`animation-canvas-wrap ${panMode ? "pan-mode" : ""} ${isPanning ? "panning" : ""}`}
            onMouseDown={event => {
              if (panMode || event.button === 1) {
                event.preventDefault();
                beginPanGesture(event.clientX, event.clientY);
              }
            }}
          >
            <svg
              ref={svgRef}
              className="animation-canvas"
              viewBox={`0 0 ${project.width} ${project.height}`}
              preserveAspectRatio="xMidYMid meet"
              style={{
                aspectRatio: `${project.width} / ${project.height}`,
                width: canvasDisplayWidth ? `${canvasDisplayWidth}px` : undefined,
                maxWidth: canvasDisplayWidth ? "none" : undefined
              }}
              onMouseDown={event => {
                if (panMode || event.button === 1) {
                  event.preventDefault();
                  beginPanGesture(event.clientX, event.clientY);
                } else {
                  setSelectedId("");
                }
              }}
            >
              <defs>
                <pattern
                  id="animation-canvas-grid"
                  width="40"
                  height="40"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M 40 0 L 0 0 0 40"
                    fill="none"
                    stroke="#8290a8"
                    strokeWidth="1"
                    opacity=".18"
                  />
                </pattern>
              </defs>

              <rect
                width={project.width}
                height={project.height}
                fill={project.background}
              />

              {gridVisible && (
                <rect
                  width={project.width}
                  height={project.height}
                  fill="url(#animation-canvas-grid)"
                  pointerEvents="none"
                />
              )}

              {onionSkin && onionFrames.map((time, frameIndex) =>
                project.objects.filter(object => object.visible).map(object => {
                  const ghost = evaluateAnimationTransform(object, time);
                  return (
                    <g
                      key={`onion-${frameIndex}-${object.id}`}
                      transform={
                        `translate(${ghost.x} ${ghost.y}) ` +
                        `rotate(${ghost.rotation} ${ghost.width / 2} ${ghost.height / 2})`
                      }
                      opacity=".30"
                      style={{
                        filter: frameIndex === 0
                          ? "hue-rotate(145deg) saturate(1.8)"
                          : "hue-rotate(-75deg) saturate(1.8)"
                      }}
                      pointerEvents="none"
                    >
                      {object.kind === "image" ? (
                        <image
                          href={object.imageData}
                          width={ghost.width}
                          height={ghost.height}
                          preserveAspectRatio="none"
                        />
                      ) : object.kind === "rect" ? (
                        <rect width={ghost.width} height={ghost.height} fill={object.fill}/>
                      ) : object.kind === "ellipse" ? (
                        <ellipse
                          cx={ghost.width / 2}
                          cy={ghost.height / 2}
                          rx={ghost.width / 2}
                          ry={ghost.height / 2}
                          fill={object.fill}
                        />
                      ) : (
                        <text
                          x="0"
                          y={object.fontSize}
                          fontSize={object.fontSize}
                          fontWeight="700"
                          fontFamily="Arial, sans-serif"
                          fill={object.fill}
                        >
                          {object.text}
                        </text>
                      )}
                    </g>
                  );
                })
              )}

              {renderedObjects.map(({ object, transform }) => (
                <g
                  key={object.id}
                  transform={
                    `translate(${transform.x} ${transform.y}) ` +
                    `rotate(${transform.rotation} ${transform.width / 2} ${transform.height / 2})`
                  }
                  opacity={Math.max(0, Math.min(1, transform.opacity))}
                  onMouseDown={event => beginObjectGesture(event, object, "move")}
                  style={{
                    cursor: object.locked ? "not-allowed" : "move",
                    touchAction: "none",
                    pointerEvents: "visiblePainted"
                  }}
                >
                  {object.kind === "image" ? (
                    <image
                      href={object.imageData}
                      width={transform.width}
                      height={transform.height}
                      preserveAspectRatio="none"
                    />
                  ) : object.kind === "rect" ? (
                    <rect
                      width={transform.width}
                      height={transform.height}
                      rx="3"
                      fill={object.fill}
                    />
                  ) : object.kind === "ellipse" ? (
                    <ellipse
                      cx={transform.width / 2}
                      cy={transform.height / 2}
                      rx={transform.width / 2}
                      ry={transform.height / 2}
                      fill={object.fill}
                    />
                  ) : (
                    <text
                      x="0"
                      y={object.fontSize}
                      fontSize={object.fontSize}
                      fontWeight="700"
                      fontFamily="Arial, sans-serif"
                      fill={object.fill}
                    >
                      {object.text}
                    </text>
                  )}

                  {selectedId === object.id && (
                    <>
                      <rect
                        x="-5"
                        y="-5"
                        width={transform.width + 10}
                        height={transform.height + 10}
                        fill="none"
                        stroke="#4f79ff"
                        strokeWidth="2"
                        strokeDasharray="8 4"
                        pointerEvents="none"
                      />
                      {!object.locked && (
                        <>
                          <line
                            x1={transform.width / 2}
                            y1="-5"
                            x2={transform.width / 2}
                            y2="-32"
                            stroke="#4f79ff"
                            strokeWidth="2"
                            pointerEvents="none"
                          />
                          <circle
                            cx={transform.width / 2}
                            cy="-32"
                            r="11"
                            fill="#ffffff"
                            stroke="#4f79ff"
                            strokeWidth="3"
                            className="animation-rotate-handle"
                            onMouseDown={event => beginObjectGesture(event, object, "rotate")}
                          />
                          <rect
                            x={transform.width - 10}
                            y={transform.height - 10}
                            width="20"
                            height="20"
                            rx="2"
                            className="animation-corner-handle"
                            onMouseDown={event => beginObjectGesture(event, object, "resize-corner")}
                          />

                          <rect
                            x="-7"
                            y={transform.height / 2 - 7}
                            width="14"
                            height="14"
                            rx="2"
                            className="animation-side-handle"
                            onMouseDown={event => beginObjectGesture(event, object, "resize-left")}
                          />
                          <rect
                            x={transform.width - 7}
                            y={transform.height / 2 - 7}
                            width="14"
                            height="14"
                            rx="2"
                            className="animation-side-handle"
                            onMouseDown={event => beginObjectGesture(event, object, "resize-right")}
                          />
                          <rect
                            x={transform.width / 2 - 7}
                            y="-7"
                            width="14"
                            height="14"
                            rx="2"
                            className="animation-side-handle"
                            onMouseDown={event => beginObjectGesture(event, object, "resize-top")}
                          />
                          <rect
                            x={transform.width / 2 - 7}
                            y={transform.height - 7}
                            width="14"
                            height="14"
                            rx="2"
                            className="animation-side-handle"
                            onMouseDown={event => beginObjectGesture(event, object, "resize-bottom")}
                          />
                        </>
                      )}
                    </>
                  )}
                </g>
              ))}

              {motionPathMode && selectedObject && (
                <g className="animation-motion-path-overlay">
                  {[...selectedObject.keyframes]
                    .sort((a, b) => a.time - b.time)
                    .map((frame, index, frames) => {
                      const nextFrame = frames[index + 1];
                      if (!nextFrame) return null;

                      const controls = getAnimationMotionPathControls(frame, nextFrame);
                      const active = selectedKeyframe &&
                        Math.abs(selectedKeyframe.time - frame.time) <= 0.001;

                      return (
                        <g key={`path-${selectedObject.id}-${frame.time}`}>
                          <path
                            d={
                              `M ${controls.start.x} ${controls.start.y} ` +
                              `C ${controls.control1.x} ${controls.control1.y}, ` +
                              `${controls.control2.x} ${controls.control2.y}, ` +
                              `${controls.end.x} ${controls.end.y}`
                            }
                            className="animation-motion-path"
                          />

                          {active && (
                            <>
                              <line
                                x1={controls.start.x}
                                y1={controls.start.y}
                                x2={controls.control1.x}
                                y2={controls.control1.y}
                                className="animation-motion-path-handle-line"
                              />
                              <line
                                x1={controls.end.x}
                                y1={controls.end.y}
                                x2={controls.control2.x}
                                y2={controls.control2.y}
                                className="animation-motion-path-handle-line"
                              />
                              <circle
                                cx={controls.control1.x}
                                cy={controls.control1.y}
                                r="9"
                                className="animation-motion-path-control"
                                onMouseDown={event => beginMotionPathHandleGesture(
                                  event, selectedObject, frame.time, "control1"
                                )}
                              />
                              <circle
                                cx={controls.control2.x}
                                cy={controls.control2.y}
                                r="9"
                                className="animation-motion-path-control"
                                onMouseDown={event => beginMotionPathHandleGesture(
                                  event, selectedObject, frame.time, "control2"
                                )}
                              />
                              <circle
                                cx={controls.start.x}
                                cy={controls.start.y}
                                r="5"
                                className="animation-motion-path-endpoint"
                              />
                              <circle
                                cx={controls.end.x}
                                cy={controls.end.y}
                                r="5"
                                className="animation-motion-path-endpoint"
                              />
                            </>
                          )}
                        </g>
                      );
                    })}
                </g>
              )}

              {snapGuides.vertical !== null && (
                <line
                  x1={snapGuides.vertical}
                  y1="0"
                  x2={snapGuides.vertical}
                  y2={project.height}
                  className="animation-snap-guide"
                  pointerEvents="none"
                />
              )}
              {snapGuides.horizontal !== null && (
                <line
                  x1="0"
                  y1={snapGuides.horizontal}
                  x2={project.width}
                  y2={snapGuides.horizontal}
                  className="animation-snap-guide"
                  pointerEvents="none"
                />
              )}
            </svg>
          </div>
        </section>

        <aside className="animation-inspector">
          <div className="animation-panel-heading">Object properties</div>

          {selectedObject && selectedTransform ? (
            <div className="animation-inspector-content">
              <label>
                Name
                <input
                  value={selectedObject.name}
                  onChange={event => patchObject(selectedId, {
                    name: event.currentTarget.value
                  })}
                />
              </label>

              {selectedObject.kind === "text" && (
                <>
                  <label>
                    Text
                    <input
                      value={selectedObject.text}
                      onChange={event => patchObject(selectedId, {
                        text: event.currentTarget.value
                      })}
                    />
                  </label>
                  <label>
                    Font size
                    <input
                      type="number"
                      min="8"
                      max="240"
                      value={selectedObject.fontSize}
                      onChange={event => patchObject(selectedId, {
                        fontSize: Math.max(8, Math.min(240, Number(event.currentTarget.value) || 8))
                      })}
                    />
                  </label>
                </>
              )}

              <div className="animation-inspector-grid">
                <label>
                  X
                  <input
                    type="number"
                    value={Math.round(selectedTransform.x)}
                    onChange={event => patchObject(selectedId, {
                      x: Number(event.currentTarget.value) || 0
                    })}
                  />
                </label>
                <label>
                  Y
                  <input
                    type="number"
                    value={Math.round(selectedTransform.y)}
                    onChange={event => patchObject(selectedId, {
                      y: Number(event.currentTarget.value) || 0
                    })}
                  />
                </label>
                <label>
                  Width
                  <input
                    type="number"
                    min="1"
                    value={Math.round(selectedTransform.width)}
                    onChange={event => patchObject(selectedId, {
                      width: Math.max(1, Number(event.currentTarget.value) || 1)
                    })}
                  />
                </label>
                <label>
                  Height
                  <input
                    type="number"
                    min="1"
                    value={Math.round(selectedTransform.height)}
                    onChange={event => patchObject(selectedId, {
                      height: Math.max(1, Number(event.currentTarget.value) || 1)
                    })}
                  />
                </label>
                <label>
                  Rotation
                  <input
                    type="number"
                    value={Math.round(selectedTransform.rotation)}
                    onChange={event => patchObject(selectedId, {
                      rotation: Number(event.currentTarget.value) || 0
                    })}
                  />
                </label>
                <label>
                  Opacity
                  <input
                    type="number"
                    min="0"
                    max="1"
                    step="0.05"
                    value={Number(selectedTransform.opacity.toFixed(2))}
                    onChange={event => patchObject(selectedId, {
                      opacity: Math.max(0, Math.min(1, Number(event.currentTarget.value) || 0))
                    })}
                  />
                </label>
              </div>

              <label className="animation-orient-path-control">
                <input
                  type="checkbox"
                  checked={selectedObject.orientToPath ?? false}
                  onChange={event => patchObject(selectedId, {
                    orientToPath: event.currentTarget.checked
                  })}
                  disabled={selectedObject.keyframes.length < 2}
                />
                Orient along path
              </label>

              <label className="animation-fill-control">
                Fill colour
                <input
                  type="color"
                  value={selectedObject.fill}
                  onChange={event => patchObject(selectedId, {
                    fill: event.currentTarget.value
                  })}
                />
              </label>

              <div className="animation-property-hint">
                Transform changes on an animated object update the keyframe at the current time
              </div>

              <button
                type="button"
                className="animation-delete-button"
                onClick={deleteSelectedObject}
              >
                <Trash2 size={14}/> Delete object
              </button>
            </div>
          ) : (
            <div className="animation-panel-empty">
              Select an object on the canvas or in the layer list to edit its properties
            </div>
          )}
        </aside>
      </div>

      <section className="animation-timeline-panel">
        <div className="animation-timeline-heading">
          <div className="animation-timeline-title">
            <Layers size={15}/> Animation timeline
          </div>

          <div className="animation-transport">
            <button type="button" onClick={() => seek(0)} title="Go to start">
              <SkipBack size={15}/>
            </button>
            <button
              type="button"
              className="animation-play-button"
              onClick={togglePlayback}
              title={playing ? "Pause animation" : "Play animation"}
            >
              {playing ? <Pause size={15}/> : <Play size={15}/>}
            </button>
            <button
              type="button"
              onClick={addKeyframe}
              disabled={!selectedObject}
              title="Add keyframe for selected object"
            >
              <Diamond size={14}/> Add keyframe
            </button>
            <button
              type="button"
              onClick={deleteSelectedKeyframe}
              disabled={!selectedKeyframe}
              title="Delete selected keyframe without deleting its object"
            >
              Delete keyframe
            </button>
            {selectedKeyframe && (
              <label className="animation-easing-control">
                <span>Easing</span>
                <select
                  aria-label="Selected keyframe easing"
                  value={selectedKeyframe.easing ?? "linear"}
                  onChange={event =>
                    changeSelectedKeyframeEasing(
                      event.currentTarget.value as AnimationEasing
                    )
                  }
                >
                  {Object.entries(ANIMATION_EASING_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </label>
            )}
            <span className="animation-time-readout">
              {formatTime(playhead)} / {formatTime(project.duration)}
            </span>
          </div>

          <span className="animation-save-status">{saveStatus}</span>
        </div>

        <div className="animation-scrubber">
          <input
            type="range"
            min="0"
            max={project.duration}
            step={1 / project.fps}
            value={Math.min(playhead, project.duration)}
            onChange={event => seek(Number(event.currentTarget.value))}
            aria-label="Animation playhead"
          />
        </div>

        <div className="animation-timeline-rows">
          {[...project.objects].reverse().map(object => (
            <div className="animation-timeline-row" key={object.id}>
              <button
                type="button"
                className={`animation-timeline-object ${selectedId === object.id ? "selected" : ""}`}
                onClick={() => setSelectedId(object.id)}
              >
                <ObjectIcon kind={object.kind}/>
                <span>{object.name}</span>
              </button>

              <div className="animation-keyframe-lane">
                <div
                  className="animation-lane-playhead"
                  style={{ left: `${(playhead / project.duration) * 100}%` }}
                />

                {object.keyframes.map(frame => (
                  <button
                    type="button"
                    key={`${object.id}-${frame.time}`}
                    className={`animation-keyframe-marker easing-${frame.easing ?? "linear"}`}
                    style={{
                      left: `${(frame.time / project.duration) * 100}%`
                    }}
                    title={`${formatTime(frame.time)} · ${ANIMATION_EASING_LABELS[frame.easing ?? "linear"]}`}
                    onClick={() => {
                      setSelectedId(object.id);
                      seek(frame.time);
                    }}
                  >
                    <span/>
                  </button>
                ))}
              </div>
            </div>
          ))}

          {project.objects.length === 0 && (
            <div className="animation-timeline-empty">
              Add an object to create its first animation track and keyframes
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
