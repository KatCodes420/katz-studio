import {
  addRigBone,
  addRigBinding,
  addTwoBoneIKConstraint,
  updateTwoBoneIKConstraint,
  removeTwoBoneIKConstraint,
  createCharacterRig,
  createRigBinding,
  createRigBone,
  createRigLibrary,
  createRigPoseKeyframe,
  createTwoBoneIKConstraint,
  createRigIKTargetKeyframe,
  evaluateRigIKTarget,
  removeRigIKTargetKeyframe,
  setRigIKTargetKeyframe,
  evaluateRig,
  evaluateRigBindings,
  evaluateRigRestPose,
  normalizeRigLibrary,
  suggestRigBoneMap,
  removeRigKeyframe,
  normalizeRigAngle,
      setRigKeyframe,
  setRigBoneMirrorPairs,
  setRigFacialSetup,
  createDefaultRigFacialSetup,
  evaluateRigFacialPose,
  type RigFacialPose,
  type RigFacialSetup,
  type RigFacialSlot,
  type RigFacialSlotName,
  type EvaluatedRigBinding,
  type RigBone,
  type CharacterRig,
  type RigBindingTarget,
  type RigEasing,
  type TwoBoneIKConstraint,
  type RigLibrary
} from "../animation/rigs";
import {
  addSmearFrameRecord,
  buildSmearShapes,
  createSmearFrameLibrary,
  createSmearFrameRecord,
  normalizeSmearFrameLibrary,
  type SmearFrameLibrary
} from "../animation/smears";
import {
  DEFAULT_CARTOON_MOTION,
  DEFAULT_SQUASH_STRETCH,
  evaluateSquashStretchKeyframes,
  getSquashStretchScales,
  normalizeCartoonMotion,
  normalizeSquashStretch,
  type CartoonMotionProfile,
  type SquashStretch
} from "../animation/cartoon";
import {
  autoWeightPointToBones,
  deformPointWithBoneWeights,
  normalizePointSkinWeights,
  setPointSkinBoneWeight,
  paintPointSkinWeight,
  smoothPointSkinWeights,
  mirrorPointSkinWeights,
  transferPointSkinWeights
} from "../animation/skinning";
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
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent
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
  easeAnimationProgress,
  evaluateAnimationTransform,
  upsertAnimationKeyframe,
  updateAnimationObject,
  clampAnimationTime,
  type AnimationTransform,
  type AnimationObject,
  type AnimationObjectKind,
  type AnimationEasing,
  type AnimationMotionPathHandle,
  getAnimationMotionPathControls,
  updateAnimationMotionPath,
  updateAnimationKeyframeEasing,
} from "../animation/model";

import { createLottieAnimation } from "../animation/lottie";
import { interpolateCelDrawing } from "../animation/inbetween";
import {
  createCelAnimation,
  createCelDrawing,
  duplicateCelDrawing,
  getCelDrawingAtFrame,
  getCelOnionSkinDrawings,
  normalizeCelAnimation,
  placeCelExposure,
  removeCelDrawing,
  setCelDrawing,
  createCelMeshDeformer,
  deformCelPointWithMesh,
  type CelMeshDeformer,
  type CelAnimation,
  copyCelColorRegionToDrawings,
  type CelColorPoint,
  type CelColorRegion,
  type CelPaintLayer
} from "../animation/cels";
import {
  ANIME_POSE_ROLES,
  ANIME_PRODUCTION_STAGES,
  TIMING_SPACING_PRESETS,
  createAnimeProduction,
  createDrawingProduction,
  createSecondKeyDrawingProduction,
  createCleanupDrawingProduction,
  createStoryboardShot,
  getDrawingProduction,
  getInbetweenFramePositions,
  getTimingChartPositions,
  linkDrawingToStoryboardShot,
  normalizeAnimeProduction,
  removeDrawingProduction,
  removeStoryboardShot,
  setDrawingProduction,
  setStoryboardShot,
  type AnimeProduction,
  type DrawingProduction,
  type StoryboardShot,
  type AnimeProductionStage,
  type AnimePoseRole,
  type TimingSpacing
} from "../animation/production";
import {
  createCharacterPalette,
  createDefaultCharacterPalettes,
  createPaletteSwatch,
  findCharacterPaletteSwatch,
  normalizeCharacterPalettes,
  updateCharacterPaletteName,
  updateCharacterPaletteSwatch,
  floodFillLineArt,
  type CharacterPalette,
  type CharacterPaletteSwatch
} from "../animation/color";
import {
  CHARACTER_ASSET_KINDS,
  CHARACTER_VIEW_ANGLES,
  createCharacterSheet,
  createCharacterSheetLibrary,
  setCharacterSheet,
  updateCharacterSheet,
  removeCharacterSheet,
  setCharacterSheetView,
  addCharacterSheetExpression,
  addCharacterSheetAsset,
  updateCharacterSheetExpression,
  removeCharacterSheetExpression,
  updateCharacterSheetAsset,
  removeCharacterSheetAsset,
  normalizeCharacterSheetLibrary,
  type CharacterSheetLibrary,
  type CharacterSheetView,
  type CharacterExpressionReference,
  type CharacterReusableAsset,
  type CharacterAssetKind,
  type CharacterSheetPatch
} from "../animation/characters";
import {
  calculateResizeTransform,
  type ResizeHandle
} from "../animation/interaction";
import {
  snapAnimationPosition,
  snapRotationToRightAngle
} from "../animation/snapping";

import {
  buildStrokeSegments,
  createStylusPoint,
  getCoalescedPointerEvents,
  getStrokeMetrics
} from "../editor/stroke";
import type { BrushType, CanvasShape, Point } from "../editor/types";
import {
  CANVAS_HEIGHT as DRAWING_CANVAS_HEIGHT,
  CANVAS_WIDTH as DRAWING_CANVAS_WIDTH
} from "../editor/types";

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
  celAnimation: CelAnimation;
  smearFrames: SmearFrameLibrary;
  rigs: RigLibrary;
  colorPalettes: CharacterPalette[];
  characterSheets: CharacterSheetLibrary;
  production: AnimeProduction;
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
    objects: [],
    celAnimation: createCelAnimation(),
    smearFrames: createSmearFrameLibrary(),
    rigs: createRigLibrary(),
    colorPalettes: createDefaultCharacterPalettes(),
    characterSheets: createCharacterSheetLibrary(),
    production: createAnimeProduction()
  };
}

function normalizeAnimationProject(project: AnimationProject): AnimationProject {
  const defaults = createDefaultProject();

  const width = Number.isFinite(project.width)
    ? Math.round(project.width)
    : defaults.width;
  const height = Number.isFinite(project.height)
    ? Math.round(project.height)
    : defaults.height;

  const canvasSize = isValidAnimationCanvasSize(width, height)
    ? { width, height }
    : { width: defaults.width, height: defaults.height };

  const duration = Number.isFinite(project.duration)
    ? Math.max(1, Math.min(20, project.duration))
    : defaults.duration;
  const fps = Number.isFinite(project.fps)
    ? Math.max(6, Math.min(30, project.fps))
    : defaults.fps;

  const frameCount = Math.max(1, Math.ceil(duration * fps));
  const celAnimation = normalizeCelAnimation(project.celAnimation, frameCount);
  const drawingIds = celAnimation.tracks.flatMap(track =>
    track.drawings.map(drawing => drawing.id)
  );
  const smearFrames = normalizeSmearFrameLibrary(
    project.smearFrames,
    drawingIds,
    frameCount
  );
  const objectIds = (Array.isArray(project.objects) ? project.objects : [])
    .filter(object =>
      object &&
      typeof object.id === "string" &&
      ["rect", "ellipse", "text", "image"].includes(object.kind) &&
      (object.kind !== "image" || typeof object.imageData === "string") &&
      Array.isArray(object.keyframes)
    )
    .map(object => object.id);
  const rigs = normalizeRigLibrary(
    project.rigs,
    objectIds,
    drawingIds,
    duration
  );
  const colorPalettes = normalizeCharacterPalettes(project.colorPalettes);

  return {
    ...defaults,
    ...project,
    ...canvasSize,
    duration,
    fps,
    objects: (Array.isArray(project.objects) ? project.objects : []).filter(object =>
      object &&
      typeof object.id === "string" &&
      ["rect", "ellipse", "text", "image"].includes(object.kind) &&
      (object.kind !== "image" || typeof object.imageData === "string") &&
      Array.isArray(object.keyframes)
    ).map(object => ({
      ...object,
      keyframes: object.keyframes.map(frame => ({
        ...frame,
        ...(frame.squashStretch !== undefined
          ? { squashStretch: normalizeSquashStretch(frame.squashStretch) }
          : {}),
        ...(frame.cartoonMotion !== undefined
          ? { cartoonMotion: normalizeCartoonMotion(frame.cartoonMotion) }
          : {})
      }))
    })),
    // Missing production metadata is added safely for older saved projects.
    celAnimation,
    smearFrames,
    rigs,
    colorPalettes,
    // Character references are detached safely when their source drawing
    // or palette is removed. Projects saved before this field existed
    // receive an empty, versioned character library.
    characterSheets: normalizeCharacterSheetLibrary(
      project.characterSheets,
      drawingIds,
      colorPalettes.map(palette => palette.id)
    ),
    production: normalizeAnimeProduction(project.production, drawingIds, frameCount)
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

    return normalizeAnimationProject(project);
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


function celBrushAppearance(brush?: BrushType) {
  switch (brush ?? "pen") {
    case "pencil":
      return { widthMultiplier: 0.7, opacity: 0.85, filter: "", blend: "" };
    case "marker":
      return { widthMultiplier: 2.2, opacity: 0.8, filter: "", blend: "" };
    case "highlighter":
      return { widthMultiplier: 4, opacity: 0.28, filter: "", blend: "mix-blend-mode:multiply" };
    case "airbrush":
      return { widthMultiplier: 3, opacity: 0.3, filter: 'filter="url(#cel-airbrush)"', blend: "" };
    case "calligraphy":
      return { widthMultiplier: 1, opacity: 1, filter: "", blend: "" };
    default:
      return { widthMultiplier: 1, opacity: 1, filter: "", blend: "" };
  }
}

function celNumber(value: number): string {
  return Number.isFinite(value) ? String(Number(value.toFixed(3))) : "0";
}

function celGradientMarkup(shape: CanvasShape): { markup: string; fill: string } {
  const gradient = shape.fillGradient;
  if (!gradient || !Array.isArray(gradient.stops) || gradient.stops.length === 0) {
    return { markup: "", fill: escapeXml(shape.fill || "none") };
  }

  const id = `cel-gradient-${shape.id.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
  const stops = gradient.stops.map(stop => {
    const offset = Math.max(0, Math.min(100, stop.offset * 100));
    return `<stop offset="${celNumber(offset)}%" stop-color="${escapeXml(stop.color)}"/>`;
  }).join("");

  if (gradient.type === "radial") {
    const cx = Math.max(0, Math.min(100, gradient.centerX * 100));
    const cy = Math.max(0, Math.min(100, gradient.centerY * 100));
    const radius = Math.max(0, Math.min(100, gradient.radius * 100));
    return {
      markup: `<radialGradient id="${id}" cx="${celNumber(cx)}%" cy="${celNumber(cy)}%" r="${celNumber(radius)}%">${stops}</radialGradient>`,
      fill: `url(#${id})`
    };
  }

  const angle = (gradient.angle || 0) * Math.PI / 180;
  const dx = Math.cos(angle) * 50;
  const dy = Math.sin(angle) * 50;
  return {
    markup:
      `<linearGradient id="${id}" x1="${celNumber(50 - dx)}%" ` +
      `y1="${celNumber(50 - dy)}%" x2="${celNumber(50 + dx)}%" ` +
      `y2="${celNumber(50 + dy)}%">${stops}</linearGradient>`,
    fill: `url(#${id})`
  };
}

type CelRigSkinning = {
  restBones: ReturnType<typeof evaluateRigRestPose>;
  posedBones: ReturnType<typeof evaluateRig>;
};

const EMPTY_CEL_RIG_SKINNING = new Map<string, CelRigSkinning>();

function hasActiveCelSkinning(
  shape: CanvasShape,
  skinningByRig: ReadonlyMap<string, CelRigSkinning>
): boolean {
  const skinning = shape.skinRigId
    ? skinningByRig.get(shape.skinRigId)
    : undefined;

  return Boolean(
    shape.type === "freehand" &&
    skinning &&
    skinning.restBones.length > 0 &&
    shape.points?.some(point => (point.skinWeights?.length ?? 0) > 0)
  );
}

function celShapeToSvg(
  shape: CanvasShape,
  skinningByRig: ReadonlyMap<string, CelRigSkinning> = EMPTY_CEL_RIG_SKINNING,
  scaleX = 1,
  scaleY = 1
): string {
  if (shape.visible === false) return "";

  const x = celNumber(shape.x);
  const y = celNumber(shape.y);
  const width = Math.max(0.01, shape.width);
  const height = Math.max(0.01, shape.height);
  const rotation = shape.rotation ?? 0;
  const transform = rotation
    ? ` transform="rotate(${celNumber(rotation)} ${celNumber(shape.x + width / 2)} ${celNumber(shape.y + height / 2)})"`
    : "";
  const opacity = shape.opacity === undefined
    ? 1
    : Math.max(0, Math.min(1, shape.opacity / 100));
  const blend = shape.blendMode
    ? ` style="mix-blend-mode:${shape.blendMode}"`
    : "";
  const common =
    `stroke="${escapeXml(shape.stroke || "none")}" ` +
    `stroke-width="${celNumber(shape.strokeWidth)}"`;
  const gradient = celGradientMarkup(shape);
  const fill = gradient.fill;
  const gradientDefs = gradient.markup
    ? `<defs>${gradient.markup}</defs>`
    : "";

  if (shape.type === "image") {
    return (
      `<g opacity="${celNumber(opacity)}"${blend}>` +
      `<image href="${escapeXml(shape.imageData || "")}" ` +
      `x="${x}" y="${y}" width="${celNumber(width)}" ` +
      `height="${celNumber(height)}" preserveAspectRatio="none"${transform}/>` +
      `</g>`
    );
  }

  if (shape.type === "rect") {
    return (
      `<g opacity="${celNumber(opacity)}"${blend}>${gradientDefs}` +
      `<rect x="${x}" y="${y}" width="${celNumber(width)}" ` +
      `height="${celNumber(height)}" fill="${fill}" ${common}${transform}/>` +
      `</g>`
    );
  }

  if (shape.type === "ellipse") {
    return (
      `<g opacity="${celNumber(opacity)}"${blend}>${gradientDefs}` +
      `<ellipse cx="${celNumber(shape.x + width / 2)}" ` +
      `cy="${celNumber(shape.y + height / 2)}" ` +
      `rx="${celNumber(width / 2)}" ry="${celNumber(height / 2)}" ` +
      `fill="${fill}" ${common}${transform}/></g>`
    );
  }

  if (shape.type === "text") {
    const fontSize = shape.fontSize ?? 32;
    return (
      `<g opacity="${celNumber(opacity)}"${blend}>${gradientDefs}` +
      `<text x="${x}" y="${celNumber(shape.y + fontSize)}" ` +
      `font-family="Arial,sans-serif" font-size="${celNumber(fontSize)}" ` +
      `fill="${fill}"${transform}>${escapeXml(shape.text || "Text")}</text></g>`
    );
  }

  if (shape.type !== "freehand") return "";

  const skinning = shape.skinRigId
    ? skinningByRig.get(shape.skinRigId)
    : undefined;
  const angle = rotation * Math.PI / 180;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const centerX = width / 2;
  const centerY = height / 2;
  const safeScaleX = Math.abs(scaleX) > 1e-8 ? scaleX : 1;
  const safeScaleY = Math.abs(scaleY) > 1e-8 ? scaleY : 1;

  const points = (shape.points ?? []).map(point => {
    let normalizedX = point.x;
    let normalizedY = point.y;

    if (
      skinning &&
      skinning.restBones.length > 0 &&
      point.skinWeights?.length
    ) {
      const bindX = Number.isFinite(point.skinBindX)
        ? point.skinBindX!
        : point.x;
      const bindY = Number.isFinite(point.skinBindY)
        ? point.skinBindY!
        : point.y;

      // Transform the original point through the shape's local transform
      // before evaluating its rest-to-posed rig-space deformation.
      const localX = bindX * width;
      const localY = bindY * height;
      const offsetX = localX - centerX;
      const offsetY = localY - centerY;
      const designX = shape.x + centerX +
        cosine * offsetX - sine * offsetY;
      const designY = shape.y + centerY +
        sine * offsetX + cosine * offsetY;

      const deformed = deformPointWithBoneWeights(
        {
          x: designX * safeScaleX,
          y: designY * safeScaleY
        },
        point.skinWeights,
        skinning.restBones,
        skinning.posedBones
      );

      // Convert back into the shape's local normalized coordinate system.
      const posedDesignX = deformed.x / safeScaleX - shape.x;
      const posedDesignY = deformed.y / safeScaleY - shape.y;
      const posedOffsetX = posedDesignX - centerX;
      const posedOffsetY = posedDesignY - centerY;
      const unrotatedX = centerX +
        cosine * posedOffsetX + sine * posedOffsetY;
      const unrotatedY = centerY -
        sine * posedOffsetX + cosine * posedOffsetY;

      normalizedX = unrotatedX / width;
      normalizedY = unrotatedY / height;
    }

    return {
      ...point,
      x: normalizedX * width,
      y: normalizedY * height
    };
  });

  const brush = celBrushAppearance(shape.brushType);
  const dynamics = {
    pressureSizeSensitivity: shape.pressureSizeSensitivity ?? 0,
    pressureOpacitySensitivity: shape.pressureOpacitySensitivity ?? 0,
    speedSizeSensitivity: shape.speedSizeSensitivity ?? 0,
    tiltSensitivity: shape.tiltSensitivity ?? 0,
    taperStart: shape.strokeTaperStart ?? 0,
    taperEnd: shape.strokeTaperEnd ?? 0,
    calligraphy: shape.brushType === "calligraphy"
  };

  const baseWidth = shape.strokeWidth * brush.widthMultiplier;
  const segments = buildStrokeSegments(
    points,
    baseWidth,
    brush.opacity,
    dynamics
  );

  const lines = segments.map(segment =>
    `<line x1="${celNumber(segment.x1)}" y1="${celNumber(segment.y1)}" ` +
    `x2="${celNumber(segment.x2)}" y2="${celNumber(segment.y2)}" ` +
    `stroke="${escapeXml(shape.stroke)}" ` +
    `stroke-width="${celNumber(segment.width)}" ` +
    `stroke-opacity="${celNumber(segment.opacity)}" stroke-linecap="round"/>`
  ).join("");

  let dab = "";
  if (points.length === 1) {
    const metrics = getStrokeMetrics(
      points[0],
      baseWidth,
      brush.opacity,
      dynamics
    );
    dab =
      `<circle cx="${celNumber(points[0].x)}" cy="${celNumber(points[0].y)}" ` +
      `r="${celNumber(metrics.width / 2)}" ` +
      `fill="${escapeXml(shape.stroke)}" ` +
      `fill-opacity="${celNumber(metrics.opacity)}"/>`;
  }

  const localTransform =
    `translate(${x} ${y})` +
    (rotation
      ? ` rotate(${celNumber(rotation)} ${celNumber(width / 2)} ${celNumber(height / 2)})`
      : "");

  if (
    shape.pointGeometry === "bezier" &&
    points.length >= 4 &&
    (points.length - 1) % 3 === 0
  ) {
    const pathParts = [
      `M ${celNumber(points[0].x)} ${celNumber(points[0].y)}`
    ];

    for (let index = 1; index + 2 < points.length; index += 3) {
      const controlOne = points[index];
      const controlTwo = points[index + 1];
      const endpoint = points[index + 2];

      pathParts.push(
        `C ${celNumber(controlOne.x)} ${celNumber(controlOne.y)} ` +
        `${celNumber(controlTwo.x)} ${celNumber(controlTwo.y)} ` +
        `${celNumber(endpoint.x)} ${celNumber(endpoint.y)}`
      );
    }

    return (
      `<g opacity="${celNumber(opacity)}"${blend}>` +
      `<g transform="${localTransform}">` +
      `<path data-cel-vector-geometry="bezier" ` +
      `d="${pathParts.join(" ")}" fill="none" ` +
      `stroke="${escapeXml(shape.stroke || "none")}" ` +
      `stroke-width="${celNumber(shape.strokeWidth)}" ` +
      `stroke-linecap="round" stroke-linejoin="round"/>` +
      `</g></g>`
    );
  }

  if (shape.pointGeometry === "line" && points.length >= 2) {
    const first = points[0];
    const last = points[points.length - 1];
    return (
      `<g opacity="${celNumber(opacity)}"${blend}>` +
      `<g transform="${localTransform}">` +
      `<line data-cel-vector-geometry="line" ` +
      `x1="${celNumber(first.x)}" y1="${celNumber(first.y)}" ` +
      `x2="${celNumber(last.x)}" y2="${celNumber(last.y)}" ` +
      `stroke="${escapeXml(shape.stroke || "none")}" ` +
      `stroke-width="${celNumber(shape.strokeWidth)}" ` +
      `stroke-linecap="round"/></g></g>`
    );
  }

  if (shape.pointGeometry === "polygon" && points.length >= 3) {
    const polygonPoints = points.map(point =>
      `${celNumber(point.x)},${celNumber(point.y)}`
    ).join(" ");
    return (
      `<g opacity="${celNumber(opacity)}"${blend}>${gradientDefs}` +
      `<g transform="${localTransform}">` +
      `<polygon data-cel-vector-geometry="polygon" ` +
      `points="${polygonPoints}" fill="${fill}" ` +
      `stroke="${escapeXml(shape.stroke || "none")}" ` +
      `stroke-width="${celNumber(shape.strokeWidth)}" ` +
      `stroke-linejoin="round"/></g></g>`
    );
  }

  return (
    `<g opacity="${celNumber(opacity)}"${blend}>` +
    `<g ${brush.filter} style="${brush.blend}" transform="${localTransform}">` +
    `${dab}${lines}</g></g>`
  );
}

function deformCelShapeWithMesh(
  shape: CanvasShape,
  mesh: CelMeshDeformer
): CanvasShape {
  if (shape.type !== "freehand" || !shape.points?.length) {
    return shape;
  }

  const width = Math.max(0.01, shape.width);
  const height = Math.max(0.01, shape.height);
  const centerX = width / 2;
  const centerY = height / 2;
  const angle = (shape.rotation ?? 0) * Math.PI / 180;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);

  const warpLocalPoint = (
    normalizedX: number,
    normalizedY: number
  ) => {
    const localX = normalizedX * width;
    const localY = normalizedY * height;
    const offsetX = localX - centerX;
    const offsetY = localY - centerY;

    const designPoint = {
      x: shape.x + centerX +
        cosine * offsetX - sine * offsetY,
      y: shape.y + centerY +
        sine * offsetX + cosine * offsetY
    };

    const warped = deformCelPointWithMesh(designPoint, mesh);
    const warpedOffsetX = warped.x - shape.x - centerX;
    const warpedOffsetY = warped.y - shape.y - centerY;

    const unrotatedX = centerX +
      cosine * warpedOffsetX + sine * warpedOffsetY;
    const unrotatedY = centerY -
      sine * warpedOffsetX + cosine * warpedOffsetY;

    return {
      x: unrotatedX / width,
      y: unrotatedY / height
    };
  };

  return {
    ...shape,
    points: shape.points.map(point => {
      const warpedPoint = warpLocalPoint(point.x, point.y);
      const hasBindPosition =
        Number.isFinite(point.skinBindX) &&
        Number.isFinite(point.skinBindY);

      const warpedBind = hasBindPosition
        ? warpLocalPoint(point.skinBindX!, point.skinBindY!)
        : null;

      return {
        ...point,
        ...warpedPoint,
        ...(warpedBind
          ? {
              skinBindX: warpedBind.x,
              skinBindY: warpedBind.y
            }
          : {})
      };
    })
  };
}

function celPaintLayerToSvg(
  layer: CelPaintLayer | undefined,
  palettes: CharacterPalette[]
): string {
  if (!layer || !layer.visible || layer.regions.length === 0) return "";

  const polygons = layer.regions.map(region => {
    const swatch = findCharacterPaletteSwatch(palettes, region.swatchId);
    if (!swatch) return "";

    if (region.maskData && region.bounds) {
      const maskId = `cel-color-mask-${region.id.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
      const bounds = region.bounds;

      return (
        `<defs><mask id="${maskId}" maskUnits="userSpaceOnUse" ` +
        `x="0" y="0" width="1200" height="800">` +
        `<image href="${region.maskData}" x="${bounds.x}" y="${bounds.y}" ` +
        `width="${bounds.width}" height="${bounds.height}" ` +
        `preserveAspectRatio="none"/></mask></defs>` +
        `<rect data-cel-color-region="${escapeXml(region.id)}" ` +
        `x="0" y="0" width="1200" height="800" ` +
        `fill="${escapeXml(swatch.color)}" mask="url(#${maskId})"/>`
      );
    }

    if (region.points.length < 3) return "";

    const points = region.points.map(point =>
      `${celNumber(point.x)},${celNumber(point.y)}`
    ).join(" ");

    return (
      `<polygon data-cel-color-region="${escapeXml(region.id)}" ` +
      `points="${points}" fill="${escapeXml(swatch.color)}" ` +
      `fill-rule="nonzero"/>`
    );
  }).join("");

  return polygons
    ? `<g data-cel-paint-layer="${escapeXml(layer.id)}" opacity="${celNumber(layer.opacity)}">${polygons}</g>`
    : "";
}

function buildCelDrawingSvg(
  drawing: {
    shapes: CanvasShape[];
    colorLayer: CelPaintLayer;
    meshDeformer?: CelMeshDeformer;
  },
  width: number,
  height: number,
  trackOpacity = 1,
  palettes: CharacterPalette[] = [],
  skinningByRig: ReadonlyMap<string, CelRigSkinning> = EMPTY_CEL_RIG_SKINNING,
  rigBindings: readonly EvaluatedRigBinding[] = []
): string {
  const scaleX = width / DRAWING_CANVAS_WIDTH;
  const scaleY = height / DRAWING_CANVAS_HEIGHT;
  const scaleTransform =
    `scale(${celNumber(scaleX)} ${celNumber(scaleY)})`;
  const rigTransform = getRigBindingSvgTransform(rigBindings);
  const paint = celPaintLayerToSvg(drawing.colorLayer, palettes);

  const paintGroup = paint
    ? rigTransform
      ? `<g transform="${rigTransform}"><g transform="${scaleTransform}">${paint}</g></g>`
      : `<g transform="${scaleTransform}">${paint}</g>`
    : "";

  const shapes = drawing.shapes.map(sourceShape => {
    const shape = drawing.meshDeformer
      ? deformCelShapeWithMesh(sourceShape, drawing.meshDeformer)
      : sourceShape;
    const skinned = hasActiveCelSkinning(shape, skinningByRig);
    const markup = celShapeToSvg(
      shape,
      skinned ? skinningByRig : EMPTY_CEL_RIG_SKINNING,
      scaleX,
      scaleY
    );
    const scaled = `<g transform="${scaleTransform}">${markup}</g>`;

    return !skinned && rigTransform
      ? `<g transform="${rigTransform}">${scaled}</g>`
      : scaled;
  }).join("");
  const meshShapes = drawing.meshDeformer
    ? `<g data-cel-mesh-deformer="true">${shapes}</g>`
    : shapes;

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" ` +
    `viewBox="0 0 ${width} ${height}">` +
    `<defs><filter id="cel-airbrush"><feGaussianBlur stdDeviation="2.5"/></filter></defs>` +
    `<g opacity="${celNumber(trackOpacity)}">${paintGroup}${meshShapes}</g></svg>`
  );
}

function rigBindingTargetKey(
  targetType: RigBindingTarget,
  targetId: string
): string {
  return `${targetType}:${targetId}`;
}

function buildRigSkinningLookup(
  rigs: RigLibrary["rigs"],
  time: number
): Map<string, CelRigSkinning> {
  const lookup = new Map<string, CelRigSkinning>();

  for (const rig of rigs) {
    lookup.set(rig.id, {
      restBones: evaluateRigRestPose(rig),
      posedBones: evaluateRig(rig, time)
    });
  }

  return lookup;
}

function buildRigBindingLookup(
  bindings: readonly EvaluatedRigBinding[]
): Map<string, EvaluatedRigBinding[]> {
  const lookup = new Map<string, EvaluatedRigBinding[]>();

  for (const binding of bindings) {
    const key = rigBindingTargetKey(
      binding.binding.targetType,
      binding.binding.targetId
    );
    const entries = lookup.get(key) ?? [];
    entries.push(binding);
    lookup.set(key, entries);
  }

  return lookup;
}

/** Wraps artwork around its rest-pose attachment point. */
function getRigBindingSvgTransform(
  bindings: readonly EvaluatedRigBinding[] | undefined
): string {
  if (!bindings?.length) return "";

  return bindings.map(({ delta }) => {
    const translateX = delta.x -
      delta.a * delta.pivotX - delta.c * delta.pivotY;
    const translateY = delta.y -
      delta.b * delta.pivotX - delta.d * delta.pivotY;
    const values = [
      delta.a,
      delta.b,
      delta.c,
      delta.d,
      translateX,
      translateY
    ].map(value => Number.isFinite(value) ? Number(value.toFixed(5)) : 0);

    return `matrix(${values.join(" ")})`;
  }).join(" ");
}

function buildCelAnimationSvgContent(
  animation: CelAnimation,
  frame: number,
  width: number,
  height: number,
  palettes: CharacterPalette[] = [],
  rigBindings: ReadonlyMap<string, EvaluatedRigBinding[]> = new Map(),
  skinningByRig: ReadonlyMap<string, CelRigSkinning> = EMPTY_CEL_RIG_SKINNING
): string {
  const scaleX = width / DRAWING_CANVAS_WIDTH;
  const scaleY = height / DRAWING_CANVAS_HEIGHT;
  const scaleTransform =
    `scale(${celNumber(scaleX)} ${celNumber(scaleY)})`;

  return animation.tracks
    .filter(track => track.visible)
    .map(track => {
      const drawing = getCelDrawingAtFrame(track, frame);
      if (!drawing) return "";

      const paint = celPaintLayerToSvg(drawing.colorLayer, palettes);
      const rigTransform = getRigBindingSvgTransform(
        rigBindings.get(rigBindingTargetKey("cel-drawing", drawing.id))
      );

      const paintMarkup = paint
        ? rigTransform
          ? `<g transform="${rigTransform}"><g transform="${scaleTransform}">${paint}</g></g>`
          : `<g transform="${scaleTransform}">${paint}</g>`
        : "";

      const shapes = drawing.shapes.map(sourceShape => {
        const shape = drawing.meshDeformer
          ? deformCelShapeWithMesh(sourceShape, drawing.meshDeformer)
          : sourceShape;
        const skinned = hasActiveCelSkinning(shape, skinningByRig);
        const markup = celShapeToSvg(
          shape,
          skinned ? skinningByRig : EMPTY_CEL_RIG_SKINNING,
          scaleX,
          scaleY
        );
        const scaled = `<g transform="${scaleTransform}">${markup}</g>`;

        return !skinned && rigTransform
          ? `<g transform="${rigTransform}">${scaled}</g>`
          : scaled;
      }).join("");
      const meshShapes = drawing.meshDeformer
        ? `<g data-cel-mesh-deformer="true">${shapes}</g>`
        : shapes;

      return `<g opacity="${celNumber(track.opacity)}">${paintMarkup}${meshShapes}</g>`;
    })
    .join("");
}

function getObjectSquashStretchAtTime(
  object: AnimationObject,
  time: number
): SquashStretch {
  return evaluateSquashStretchKeyframes(
    object.keyframes,
    time,
    (progress, easing) => easeAnimationProgress(
      progress,
      (easing as AnimationEasing | undefined) ?? "linear"
    )
  );
}

/** Returns the outgoing motion profile for the segment at the playhead. */
function getObjectCartoonMotionAtTime(
  object: AnimationObject,
  time: number
): CartoonMotionProfile {
  const frames = object.keyframes
    .filter(frame => Number.isFinite(frame.time))
    .slice()
    .sort((a, b) => a.time - b.time);

  if (frames.length === 0) return { ...DEFAULT_CARTOON_MOTION };

  let activeFrame = frames[0];
  for (const frame of frames) {
    if (frame.time <= time + 0.001) {
      activeFrame = frame;
    } else {
      break;
    }
  }

  return normalizeCartoonMotion(activeFrame.cartoonMotion);
}

function getAnimationObjectSvgTransform(
  object: AnimationObject,
  transform: AnimationTransform,
  time: number
): string {
  const deformation = getObjectSquashStretchAtTime(object, time);
  const scales = getSquashStretchScales(deformation);
  const centerX = transform.width / 2;
  const centerY = transform.height / 2;
  const rotation = Number(transform.rotation.toFixed(3));

  return (
    `translate(${transform.x} ${transform.y}) ` +
    `rotate(${rotation} ${centerX} ${centerY}) ` +
    `translate(${centerX} ${centerY}) ` +
    `rotate(${deformation.angle}) ` +
    `scale(${scales.scaleX} ${scales.scaleY}) ` +
    `rotate(${-deformation.angle}) ` +
    `translate(${-centerX} ${-centerY})`
  );
}


function buildRigFacialSvgContent(
  rigs: readonly CharacterRig[],
  characterSheets: CharacterSheetLibrary,
  animation: CelAnimation,
  time: number,
  width: number,
  height: number,
  palettes: CharacterPalette[] = []
): string {
  const scaleX = width / DRAWING_CANVAS_WIDTH;
  const scaleY = height / DRAWING_CANVAS_HEIGHT;
  const drawings = animation.tracks.flatMap(track => track.drawings);
  const skinningByRig = buildRigSkinningLookup([...rigs], time);
  const bindingMap = buildRigBindingLookup(
    evaluateRigBindings([...rigs], time)
  );
  const output: string[] = [];

  for (const rig of rigs) {
    const setup = rig.facialSetup ?? createDefaultRigFacialSetup();
    const sheet = characterSheets.sheets.find(
      item => item.id === setup.characterSheetId
    );
    if (!sheet) continue;

    const pose = evaluateRigFacialPose(rig, time);
    const slots: {
      name: "left-eye" | "right-eye" | "mouth";
      slot: RigFacialSlot;
      assetId: string | null;
      scaleX: number;
      scaleY: number;
    }[] = [
      {
        name: "left-eye",
        slot: setup.leftEye,
        assetId: setup.leftEye.assetId,
        scaleX: 1,
        scaleY: Math.max(0.02, pose.leftEyeOpen)
      },
      {
        name: "right-eye",
        slot: setup.rightEye,
        assetId: setup.rightEye.assetId,
        scaleX: 1,
        scaleY: Math.max(0.02, pose.rightEyeOpen)
      },
      {
        name: "mouth",
        slot: setup.mouth,
        assetId: pose.mouthAssetId ?? setup.mouth.assetId,
        scaleX: Math.max(0.5, 1 + pose.smile * 0.12),
        scaleY: 0.2 + pose.mouthOpen * 0.8
      }
    ];

    for (const entry of slots) {
      if (!entry.assetId) continue;

      const asset = sheet.assets.find(item =>
        item.id === entry.assetId &&
        (entry.name === "mouth"
          ? item.kind === "mouth" || item.kind === "viseme"
          : item.kind === "eye")
      );
      if (!asset) continue;

      const slot = entry.slot;
      const x = slot.x * scaleX;
      const y = slot.y * scaleY;
      const slotWidth = slot.width * scaleX;
      const slotHeight = slot.height * scaleY;

      let assetMarkup = "";

      if (asset.drawingId) {
        const drawing = drawings.find(item => item.id === asset.drawingId);
        if (drawing) {
          const visibleShapes = drawing.shapes.filter(
            shape => shape.visible !== false
          );

          if (visibleShapes.length > 0) {
            const minX = Math.max(0, Math.min(
              ...visibleShapes.map(shape => shape.x)
            ) - 8);
            const minY = Math.max(0, Math.min(
              ...visibleShapes.map(shape => shape.y)
            ) - 8);
            const maxX = Math.min(DRAWING_CANVAS_WIDTH, Math.max(
              ...visibleShapes.map(shape => shape.x + Math.max(1, shape.width))
            ) + 8);
            const maxY = Math.min(DRAWING_CANVAS_HEIGHT, Math.max(
              ...visibleShapes.map(shape => shape.y + Math.max(1, shape.height))
            ) + 8);

            const sourceWidth = Math.max(1, maxX - minX);
            const sourceHeight = Math.max(1, maxY - minY);
            const svg = buildCelDrawingSvg(
              drawing,
              width,
              height,
              1,
              palettes,
              skinningByRig,
              bindingMap.get(
                rigBindingTargetKey("cel-drawing", drawing.id)
              )
            );
            const href =
              `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

            assetMarkup =
              `<svg x="0" y="0" width="${celNumber(slotWidth)}" ` +
              `height="${celNumber(slotHeight)}" ` +
              `viewBox="${celNumber(minX * scaleX)} ` +
              `${celNumber(minY * scaleY)} ` +
              `${celNumber(sourceWidth * scaleX)} ` +
              `${celNumber(sourceHeight * scaleY)}" ` +
              `preserveAspectRatio="none">` +
              `<image href="${href}" x="0" y="0" ` +
              `width="${width}" height="${height}" ` +
              `preserveAspectRatio="none"/>` +
              `</svg>`;
          }
        }
      }

      if (!assetMarkup && asset.imageData) {
        assetMarkup =
          `<image href="${escapeXml(asset.imageData)}" ` +
          `x="0" y="0" width="${celNumber(slotWidth)}" ` +
          `height="${celNumber(slotHeight)}" preserveAspectRatio="none"/>`;
      }
      if (!assetMarkup) continue;

      const centerX = slotWidth / 2;
      const centerY = slotHeight / 2;
      const transform =
        `translate(${celNumber(centerX)} ${celNumber(centerY)}) ` +
        `scale(${celNumber(entry.scaleX)} ${celNumber(entry.scaleY)}) ` +
        `translate(${celNumber(-centerX)} ${celNumber(-centerY)})`;

      output.push(
        `<g data-rig-facial="${escapeXml(rig.id)}" ` +
        `data-facial-slot="${entry.name}" ` +
        `transform="translate(${celNumber(x)} ${celNumber(y)})">` +
        `<g transform="${transform}">${assetMarkup}</g></g>`
      );
    }
  }

  return output.join("");
}

function buildAnimationSvg(
  objects: AnimationObject[],
  background: string,
  time: number,
  width = ANIMATION_WIDTH,
  height = ANIMATION_HEIGHT,
  celAnimation?: CelAnimation,
  fps = 12,
  colorPalettes: CharacterPalette[] = [],
  rigLibrary: RigLibrary = createRigLibrary(),
  characterSheets: CharacterSheetLibrary = createCharacterSheetLibrary()
): string {
  const rigBindings = buildRigBindingLookup(
    evaluateRigBindings(rigLibrary.rigs, time)
  );
  const rigSkinningById = buildRigSkinningLookup(rigLibrary.rigs, time);

  const contents = objects
    .filter(object => object.visible)
    .map(object => {
      const transform = evaluateAnimationTransform(object, time);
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

      const rigTransform = getRigBindingSvgTransform(
        rigBindings.get(rigBindingTargetKey("object", object.id))
      );

      return (
        `<g transform="${rigTransform}">` +
        `<g transform="${getAnimationObjectSvgTransform(object, transform, time)}" ` +
        `opacity="${opacity}">${shape}</g></g>`
      );
    })
    .join("");

  const frame = Math.max(0, Math.floor(time * fps + 0.000001));
  const celContents = celAnimation
    ? buildCelAnimationSvgContent(
        celAnimation,
        frame,
        width,
        height,
        colorPalettes,
        rigBindings,
        rigSkinningById
      )
    : "";
  const facialContents = celAnimation
    ? buildRigFacialSvgContent(
        rigLibrary.rigs,
        characterSheets,
        celAnimation,
        time,
        width,
        height,
        colorPalettes
      )
    : "";

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" ` +
    `width="${width}" height="${height}" ` +
    `viewBox="0 0 ${width} ${height}">` +
    `<defs><filter id="cel-airbrush"><feGaussianBlur stdDeviation="2.5"/></filter></defs>` +
    `<rect width="100%" height="100%" fill="${escapeXml(background)}"/>` +
    contents +
    celContents +
    facialContents +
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
  const svg = buildAnimationSvg(
    project.objects,
    project.background,
    time,
    project.width,
    project.height,
    project.celAnimation,
    project.fps,
    project.colorPalettes,
    project.rigs,
    project.characterSheets
  );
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

function sameSkinWeightList(
  left: readonly { boneId: string; weight: number }[],
  right: readonly { boneId: string; weight: number }[]
) {
  return left.length === right.length && left.every((item, index) =>
    item.boneId === right[index].boneId &&
    Math.abs(item.weight - right[index].weight) < 0.000001
  );
}

function resolveWeightTransferBoneMap(
  sourceRig: CharacterRig | null,
  targetRig: CharacterRig | null,
  overrides: Readonly<Record<string, string>>
): Record<string, string> {
  if (!sourceRig || !targetRig) return {};

  const suggested = suggestRigBoneMap(sourceRig, targetRig);
  const targetIds = new Set(targetRig.bones.map(bone => bone.id));
  const resolved: Record<string, string> = {};

  for (const sourceBone of sourceRig.bones) {
    const hasOverride = Object.prototype.hasOwnProperty.call(
      overrides,
      sourceBone.id
    );
    const targetBoneId = hasOverride
      ? overrides[sourceBone.id]
      : suggested[sourceBone.id];

    if (targetBoneId && targetIds.has(targetBoneId)) {
      resolved[sourceBone.id] = targetBoneId;
    }
  }

  return resolved;
}

function getWeightTransferPreviewSummary(
  sourceDrawingShapes: readonly CanvasShape[],
  targetDrawingShapes: readonly CanvasShape[],
  sourceRigId: string,
  targetRigId: string,
  sourceToTargetBoneMap: Readonly<Record<string, string>>,
  validTargetBoneIds: readonly string[]
): {
  shapes: number;
  points: number;
  unmappedInfluences: number;
  unmappedPoints: number;
} {
  const sourceShapes = sourceDrawingShapes.filter(
    shape => shape.type === "freehand" && Boolean(shape.points?.length)
  );
  const targetShapes = targetDrawingShapes.filter(
    shape => shape.type === "freehand" && Boolean(shape.points?.length)
  );

  const validTargets = new Set(validTargetBoneIds);
  let shapes = 0;
  let points = 0;
  let unmappedInfluences = 0;
  let unmappedPoints = 0;

  for (
    let index = 0;
    index < Math.min(sourceShapes.length, targetShapes.length);
    index++
  ) {
    const sourceShape = sourceShapes[index];
    const targetShape = targetShapes[index];

    if (
      sourceShape.skinRigId !== sourceRigId ||
      (targetShape.skinRigId && targetShape.skinRigId !== targetRigId) ||
      (sourceShape.pointGeometry ?? "stroke") !==
        (targetShape.pointGeometry ?? "stroke") ||
      sourceShape.points!.length !== targetShape.points!.length
    ) {
      continue;
    }

    let mappedShapePoints = 0;

    for (const sourcePoint of sourceShape.points!) {
      const weights = normalizePointSkinWeights(sourcePoint.skinWeights);
      if (weights.length === 0) continue;

      for (const influence of weights) {
        const targetId = sourceToTargetBoneMap[influence.boneId];
        if (!targetId || !validTargets.has(targetId)) {
          unmappedInfluences++;
        }
      }

      const transferred = transferPointSkinWeights(
        weights,
        sourceToTargetBoneMap,
        validTargetBoneIds
      );

      if (transferred.length === 0) {
        unmappedPoints++;
        continue;
      }

      points++;
      mappedShapePoints++;
    }

    if (mappedShapePoints > 0) shapes++;
  }

  return { shapes, points, unmappedInfluences, unmappedPoints };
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
  const [selectedRigId, setSelectedRigId] = useState("");
  const [selectedRigBoneId, setSelectedRigBoneId] = useState("");
  const [newRigName, setNewRigName] = useState("Character Rig");
  const [rigOverlayVisible, setRigOverlayVisible] = useState(false);
  const [selectedRigTarget, setSelectedRigTarget] = useState("");
  const [ikTargetX, setIkTargetX] = useState(600);
  const [ikTargetY, setIkTargetY] = useState(500);
  const [ikBendDirection, setIkBendDirection] = useState<1 | -1>(1);
  const [selectedRigConstraintId, setSelectedRigConstraintId] = useState("");
  const [ikTargetEasing, setIkTargetEasing] = useState<RigEasing>("linear");
  const [playhead, setPlayhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [gridVisible, setGridVisible] = useState(true);
  const [saveStatus, setSaveStatus] = useState("Loading project");
  const [exporting, setExporting] = useState(false);
  const [exportFormat, setExportFormat] = useState<AnimationExportFormat>("gif");
  const [onionSkin, setOnionSkin] = useState(false);
  const [onionPreviousEnabled, setOnionPreviousEnabled] = useState(true);
  const [onionNextEnabled, setOnionNextEnabled] = useState(true);
  const [onionSkinOpacity, setOnionSkinOpacity] = useState(0.28);
  const [lightTableDrawingId, setLightTableDrawingId] = useState("");
  const [lightTableOpacity, setLightTableOpacity] = useState(0.22);
  const [lightTableRegistration, setLightTableRegistration] = useState(true);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [snapGuides, setSnapGuides] = useState<{
    vertical: number | null;
    horizontal: number | null;
  }>({ vertical: null, horizontal: null });
  const [projectReady, setProjectReady] = useState(false);
  const [history, setHistory] = useState<ProjectHistory>({ past: [], future: [] });
  const [timelineMode, setTimelineMode] = useState<"objects" | "cels">("objects");
  const [productionView, setProductionView] = useState(false);
  const [characterSheetsView, setCharacterSheetsView] = useState(false);
  const [selectedCharacterSheetId, setSelectedCharacterSheetId] = useState(
    () => project.characterSheets.sheets[0]?.id ?? ""
  );
  const [newCharacterExpressionName, setNewCharacterExpressionName] = useState("");
  const [newCharacterAssetName, setNewCharacterAssetName] = useState("");
  const [newCharacterAssetKind, setNewCharacterAssetKind] =
    useState<CharacterAssetKind>("eye");
  const [selectedStoryboardShotId, setSelectedStoryboardShotId] = useState("");
  const [inbetweenEndDrawingId, setInbetweenEndDrawingId] = useState("");
  const [inbetweenPreviewMode, setInbetweenPreviewMode] =
    useState<"pair" | "sequence">("pair");
  const [inbetweenPreviewProgress, setInbetweenPreviewProgress] = useState(0);
  const [inbetweenPreviewPlaying, setInbetweenPreviewPlaying] = useState(false);
  const [inbetweenPreviewSpeed, setInbetweenPreviewSpeed] = useState(1);
  const inbetweenPreviewProgressRef = useRef(0);
  const [smearTargetDrawingId, setSmearTargetDrawingId] = useState("");
  const [smearStrength, setSmearStrength] = useState(1);
  const [celDrawingMode, setCelDrawingMode] = useState(false);
  const [celDrawingTool, setCelDrawingTool] =
    useState<"stroke" | "line" | "polygon" | "bezier">("stroke");
  const [selectedCelDrawingId, setSelectedCelDrawingId] = useState("");
  const [celBrush, setCelBrush] = useState<BrushType>("pen");
  const [celBrushColor, setCelBrushColor] = useState("#242424");
  const [celBrushSize, setCelBrushSize] = useState(4);
  const [celHoldFrames, setCelHoldFrames] = useState(2);
  const [celStrokeDraft, setCelStrokeDraft] = useState<Point[]>([]);
  const [celColorMode, setCelColorMode] = useState(false);
  const [celBucketMode, setCelBucketMode] = useState(false);
  const [celFillGapTolerance, setCelFillGapTolerance] = useState(1);
  const [skinWeightPaintMode, setSkinWeightPaintMode] = useState(false);
  const [skinWeightPaintOperation, setSkinWeightPaintOperation] =
    useState<"add" | "remove">("add");
  const [skinWeightBrushRadius, setSkinWeightBrushRadius] = useState(48);
  const [skinWeightBrushStrength, setSkinWeightBrushStrength] = useState(0.35);
  const [skinWeightOverlayVisible, setSkinWeightOverlayVisible] = useState(true);
  const [celMeshEditMode, setCelMeshEditMode] = useState(false);
  const [mirrorLeftBoneId, setMirrorLeftBoneId] = useState("");
  const [mirrorRightBoneId, setMirrorRightBoneId] = useState("");
  const [weightTransferSourceDrawingId, setWeightTransferSourceDrawingId] = useState("");
  const [weightTransferSourceRigId, setWeightTransferSourceRigId] = useState("");
  const [weightTransferBoneMap, setWeightTransferBoneMap] =
    useState<Record<string, string>>({});
  const [skinWeightCursorPoint, setSkinWeightCursorPoint] =
    useState<{ x: number; y: number } | null>(null);
  const [selectedSkinPointKey, setSelectedSkinPointKey] = useState<{
    drawingId: string;
    shapeId: string;
    pointIndex: number;
  } | null>(null);
  const [skinWeightEditorDrafts, setSkinWeightEditorDrafts] =
    useState<Record<string, string>>({});
  const [selectedColorRegionId, setSelectedColorRegionId] = useState("");
  const [celColorDraft, setCelColorDraft] = useState<CelColorPoint[]>([]);
  const [celColorDraftDrawingId, setCelColorDraftDrawingId] = useState("");
  const [selectedPaletteId, setSelectedPaletteId] = useState(
    () => project.colorPalettes[0]?.id ?? ""
  );
  const [selectedSwatchId, setSelectedSwatchId] = useState(
    () => project.colorPalettes[0]?.swatches[0]?.id ?? ""
  );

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
  const celStrokePointsRef = useRef<Point[]>([]);
  const celStrokePointerIdRef = useRef<number | null>(null);
  const celStrokeDrawingIdRef = useRef("");
  const celStrokeDeviceRef = useRef<"mouse" | "pen" | "touch">("mouse");
  const celMeshGestureRef = useRef<{
    pointerId: number;
    drawingId: string;
    pointIndex: number;
  } | null>(null);
  const skinWeightGestureRef = useRef<{
    pointerId: number;
    drawingId: string;
    rigId: string;
    boneId: string;
    operation: "add" | "remove";
    radius: number;
    strength: number;
    historyRecorded: boolean;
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

  const selectedRig = project.rigs.rigs.find(
    rig => rig.id === selectedRigId
  ) ?? project.rigs.rigs[0] ?? null;

  const selectedRigBone = selectedRig?.bones.find(
    bone => bone.id === selectedRigBoneId
  ) ?? selectedRig?.bones[0] ?? null;

  const selectedRigConstraint = selectedRig?.constraints.find(
    constraint => constraint.id === selectedRigConstraintId
  ) ?? selectedRig?.constraints[0] ?? null;

  const selectedRigFacialSetup = selectedRig?.facialSetup ?? null;
  const selectedRigFacialSheet = project.characterSheets.sheets.find(
    sheet => sheet.id === selectedRigFacialSetup?.characterSheetId
  ) ?? null;
  const selectedRigFacialPose = selectedRig
    ? evaluateRigFacialPose(selectedRig, playhead)
    : null;

  const evaluatedRigIKTarget = selectedRigConstraint
    ? evaluateRigIKTarget(selectedRigConstraint, playhead)
    : { x: ikTargetX, y: ikTargetY };

  const activeRigIKKeyframe = selectedRigConstraint?.targetKeyframes?.find(
    frame => Math.abs(frame.time - playhead) <= 0.001
  ) ?? null;

  const rigBoneTransforms = useMemo(
    () => selectedRig ? evaluateRig(selectedRig, playhead) : [],
    [selectedRig, playhead]
  );

  const rigBindingMap = useMemo(
    () => buildRigBindingLookup(
      evaluateRigBindings(project.rigs.rigs, playhead)
    ),
    [project.rigs.rigs, playhead]
  );

  const rigSkinningById = useMemo(
    () => buildRigSkinningLookup(project.rigs.rigs, playhead),
    [project.rigs.rigs, playhead]
  );

  const activeRigPoseKeyframe = selectedRig?.keyframes.find(
    frame => Math.abs(frame.time - playhead) <= 0.001
  ) ?? null;

  const selectedRigBonePose = selectedRig && selectedRigBone
    ? getEvaluatedRigPoseBones(selectedRig).find(
        pose => pose.boneId === selectedRigBone.id
      ) ?? null
    : null;

  const selectedRigPoseRotation = selectedRigBonePose?.rotation ?? 0;
  const selectedRigPoseLengthScale = selectedRigBonePose?.lengthScale ?? 1;
  const selectedRigPoseOffsetX = selectedRigBonePose?.x ?? 0;
  const selectedRigPoseOffsetY = selectedRigBonePose?.y ?? 0;
  const selectedRigPoseScaleX = selectedRigBonePose?.scaleX ?? 1;
  const selectedRigPoseScaleY = selectedRigBonePose?.scaleY ?? 1;
  const selectedRigPosePivotX = selectedRigBonePose?.pivotX ?? 0;
  const selectedRigPosePivotY = selectedRigBonePose?.pivotY ?? 0;

  const selectedRigBoneDrivenByIK = Boolean(
    selectedRig &&
    selectedRigBone &&
    selectedRig.constraints.some(constraint =>
      constraint.enabled &&
      (
        constraint.rootBoneId === selectedRigBone.id ||
        constraint.middleBoneId === selectedRigBone.id
      )
    )
  );

  const selectedRigBonePositionDrivenByIK = Boolean(
    selectedRig &&
    selectedRigBone &&
    selectedRig.constraints.some(constraint =>
      constraint.enabled &&
      constraint.middleBoneId === selectedRigBone.id
    )
  );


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

  const selectedSquashStretch = selectedObject
    ? getObjectSquashStretchAtTime(selectedObject, playhead)
    : DEFAULT_SQUASH_STRETCH;
  const selectedCartoonMotion = selectedObject
    ? getObjectCartoonMotionAtTime(selectedObject, playhead)
    : DEFAULT_CARTOON_MOTION;

  const selectedCharacterSheet = project.characterSheets.sheets.find(
    sheet => sheet.id === selectedCharacterSheetId
  ) ?? project.characterSheets.sheets[0] ?? null;

  const characterDrawingOptions = project.celAnimation.tracks.flatMap(track =>
    track.drawings.map(drawing => ({
      drawing,
      trackName: track.name
    }))
  );

  const renderedObjects = useMemo(
    () => project.objects
      .filter(object => object.visible)
      .map(object => ({
        object,
        transform: evaluateAnimationTransform(object, playhead),
        rigBindings: rigBindingMap.get(
          rigBindingTargetKey("object", object.id)
        ) ?? []
      })),
    [project.objects, playhead, rigBindingMap]
  );

  const hasCelArtwork = project.celAnimation.tracks.some(track =>
    track.visible && track.exposures.some(exposure => {
      if (!exposure.drawingId) return false;
      const drawing = track.drawings.find(item => item.id === exposure.drawingId);
      return Boolean(
        drawing?.shapes.some(shape => shape.visible !== false) ||
        drawing?.colorLayer.regions.length
      );
    })
  );
  const hasAnimationContent = project.objects.length > 0 || hasCelArtwork;

  const animationFrameCount = Math.max(1, Math.ceil(project.duration * project.fps));
  const currentCelFrame = Math.max(
    0,
    Math.min(animationFrameCount - 1, Math.floor(playhead * project.fps + 0.000001))
  );
  const activeCelTrack = project.celAnimation.tracks[0] ?? null;
  const selectedColorPalette = project.colorPalettes.find(
    palette => palette.id === selectedPaletteId
  ) ?? project.colorPalettes[0] ?? null;
  const selectedColorSwatch = selectedColorPalette?.swatches.find(
    swatch => swatch.id === selectedSwatchId
  ) ?? selectedColorPalette?.swatches[0] ?? null;
  const currentCelDrawing = activeCelTrack
    ? getCelDrawingAtFrame(activeCelTrack, currentCelFrame)
    : null;
  const selectedCelDrawing = activeCelTrack?.drawings.find(
    drawing => drawing.id === selectedCelDrawingId
  ) ?? null;

  const skinningCelDrawing = selectedCelDrawing ?? currentCelDrawing;
  const weightTransferSourceRig = project.rigs.rigs.find(
    rig => rig.id === weightTransferSourceRigId
  ) ?? selectedRig;
  const weightTransferSuggestedBoneMap =
    weightTransferSourceRig && selectedRig
      ? suggestRigBoneMap(weightTransferSourceRig, selectedRig)
      : {};
  const weightTransferBoneMapForTransfer = resolveWeightTransferBoneMap(
    weightTransferSourceRig,
    selectedRig,
    weightTransferBoneMap
  );
  const weightTransferSourceDrawing = activeCelTrack?.drawings.find(
    drawing => drawing.id === weightTransferSourceDrawingId &&
      drawing.id !== skinningCelDrawing?.id
  ) ?? null;
  const weightTransferPreview =
    weightTransferSourceRig && selectedRig && skinningCelDrawing
      ? getWeightTransferPreviewSummary(
          weightTransferSourceDrawing?.shapes ?? [],
          skinningCelDrawing.shapes,
          weightTransferSourceRig.id,
          selectedRig.id,
          weightTransferBoneMapForTransfer,
          selectedRig.bones.map(bone => bone.id)
        )
      : { shapes: 0, points: 0, unmappedInfluences: 0, unmappedPoints: 0 };
  const selectedCelSkinPointCount = skinningCelDrawing?.shapes.reduce(
    (total, shape) => total + (
      shape.skinRigId === selectedRig?.id
        ? shape.points?.filter(point => (point.skinWeights?.length ?? 0) > 0).length ?? 0
        : 0
    ),
    0
  ) ?? 0;
  const productionDrawing = selectedCelDrawing || currentCelDrawing;
  const selectedDrawingProduction = productionDrawing
    ? getDrawingProduction(project.production, productionDrawing.id)
    : null;
  const selectedStoryboardShot = project.production.storyboard.find(
    shot => shot.id === selectedStoryboardShotId
  ) ?? null;
  const nextRevisionStartFrame = useMemo(() => {
    if (!activeCelTrack || !productionDrawing) return null;

    const sourceExposures = activeCelTrack.exposures
      .filter(exposure => exposure.drawingId === productionDrawing.id)
      .sort((a, b) => a.startFrame - b.startFrame);

    const sourceExposure = sourceExposures.find(exposure =>
      currentCelFrame >= exposure.startFrame &&
      currentCelFrame < exposure.startFrame + exposure.duration
    ) ?? sourceExposures[0];

    if (!sourceExposure) return null;

    const firstCandidate = Math.max(
      sourceExposure.startFrame + sourceExposure.duration,
      selectedStoryboardShot?.startFrame ?? 0
    );
    const shotEnd = selectedStoryboardShot
      ? selectedStoryboardShot.startFrame + selectedStoryboardShot.duration
      : animationFrameCount;
    const finalFrame = Math.min(animationFrameCount, shotEnd);

    for (let frame = firstCandidate; frame < finalFrame; frame++) {
      const occupied = activeCelTrack.exposures.some(exposure =>
        Boolean(exposure.drawingId) &&
        frame >= exposure.startFrame &&
        frame < exposure.startFrame + exposure.duration
      );

      if (!occupied) return frame;
    }

    return null;
  }, [
    activeCelTrack,
    productionDrawing,
    currentCelFrame,
    selectedStoryboardShot,
    animationFrameCount
  ]);

  const inbetweenSourceExposure = useMemo(() => {
    if (!activeCelTrack || !productionDrawing) return null;

    const exposures = activeCelTrack.exposures
      .filter(exposure => exposure.drawingId === productionDrawing.id)
      .sort((a, b) => a.startFrame - b.startFrame);

    return exposures.find(exposure =>
      currentCelFrame >= exposure.startFrame &&
      currentCelFrame < exposure.startFrame + exposure.duration
    ) ?? exposures[0] ?? null;
  }, [activeCelTrack, productionDrawing, currentCelFrame]);

  const inbetweenTargetOptions = useMemo(() => {
    if (!activeCelTrack || !inbetweenSourceExposure) return [];

    const sourceEndExclusive =
      inbetweenSourceExposure.startFrame + inbetweenSourceExposure.duration;

    return activeCelTrack.drawings.flatMap(drawing => {
      if (drawing.id === inbetweenSourceExposure.drawingId) return [];

      const exposure = activeCelTrack.exposures
        .filter(item =>
          item.drawingId === drawing.id &&
          item.startFrame > sourceEndExclusive
        )
        .sort((a, b) => a.startFrame - b.startFrame)[0];

      return exposure ? [{ drawing, exposure }] : [];
    });
  }, [activeCelTrack, inbetweenSourceExposure]);

  const inbetweenTarget = inbetweenTargetOptions.find(
    item => item.drawing.id === inbetweenEndDrawingId
  ) ?? null;

  const inbetweenPairSourceDrawing = activeCelTrack?.drawings.find(
    drawing => drawing.id === productionDrawing?.id
  ) ?? null;

  const inbetweenPairPreviewDrawing = useMemo(() => {
    if (!inbetweenPairSourceDrawing || !inbetweenTarget) return null;

    let generatedId = 0;
    return interpolateCelDrawing(
      inbetweenPairSourceDrawing,
      inbetweenTarget.drawing,
      inbetweenPreviewProgress,
      "temporary-inbetween-preview",
      () => `temporary-preview-${++generatedId}`
    );
  }, [
    inbetweenPairSourceDrawing,
    inbetweenTarget,
    inbetweenPreviewProgress
  ]);

  // Build sequence stops only from exposed drawings linked to this shot.
  // Generated Douga in-betweens are not promoted to key poses.
  const inbetweenSequenceKeyPoses = useMemo(() => {
    if (!activeCelTrack || !selectedStoryboardShot) return [];

    const shotStart = selectedStoryboardShot.startFrame;
    const shotEnd = shotStart + selectedStoryboardShot.duration;
    const linkedIds = new Set(selectedStoryboardShot.drawingIds);
    const drawingsById = new Map(
      activeCelTrack.drawings.map(drawing => [drawing.id, drawing] as const)
    );

    return activeCelTrack.exposures.flatMap((exposure, order) => {
      const drawingId = exposure.drawingId;
      if (!drawingId || !linkedIds.has(drawingId)) return [];

      const drawing = drawingsById.get(drawingId);
      if (!drawing) return [];

      const metadata = getDrawingProduction(project.production, drawingId);
      if (metadata.poseRole === "in-between" || metadata.stage === "douga") {
        return [];
      }

      const frame = Math.max(shotStart, exposure.startFrame);
      const endFrameExclusive = Math.min(
        shotEnd,
        exposure.startFrame + exposure.duration
      );
      if (frame >= endFrameExclusive) return [];

      return [{ drawing, exposure, frame, endFrameExclusive, order }];
    }).sort((a, b) => a.frame - b.frame || a.order - b.order);
  }, [activeCelTrack, selectedStoryboardShot, project.production]);

  // The scrubber spans the whole shot, including first and final holds.
  const inbetweenSequenceFrame = selectedStoryboardShot
    ? selectedStoryboardShot.startFrame +
      Math.max(0, selectedStoryboardShot.duration - 1) *
        inbetweenPreviewProgress
    : 0;

  const inbetweenSequencePreview = useMemo(() => {
    type SequencePose = (typeof inbetweenSequenceKeyPoses)[number];
    type SequenceSegment = {
      sourcePose: SequencePose;
      targetPose: SequencePose;
      progress: number;
      index: number;
    };

    if (
      !selectedStoryboardShot ||
      inbetweenSequenceKeyPoses.length < 2
    ) {
      return {
        segment: null as SequenceSegment | null,
        drawing: null
      };
    }

    const sequenceFrame = selectedStoryboardShot.startFrame +
      Math.max(0, selectedStoryboardShot.duration - 1) *
        inbetweenPreviewProgress;

    let segment: SequenceSegment | null = null;
    const first = inbetweenSequenceKeyPoses[0];

    if (sequenceFrame < first.frame) {
      segment = {
        sourcePose: first,
        targetPose: first,
        progress: 0,
        index: 0
      };
    } else {
      for (
        let index = 0;
        index < inbetweenSequenceKeyPoses.length - 1;
        index++
      ) {
        const sourcePose = inbetweenSequenceKeyPoses[index];
        const targetPose = inbetweenSequenceKeyPoses[index + 1];
        const sourceHoldEnd = sourcePose.endFrameExclusive - 1;

        if (sequenceFrame <= sourceHoldEnd) {
          segment = {
            sourcePose,
            targetPose: sourcePose,
            progress: 0,
            index
          };
          break;
        }

        if (sequenceFrame < targetPose.frame) {
          const span = Math.max(1, targetPose.frame - sourceHoldEnd);
          const progress = Math.max(
            0,
            Math.min(1, (sequenceFrame - sourceHoldEnd) / span)
          );

          segment = {
            sourcePose,
            targetPose,
            progress,
            index
          };
          break;
        }
      }
    }

    // Hold the final key pose after the final transition.
    if (!segment) {
      const lastIndex = inbetweenSequenceKeyPoses.length - 1;
      const last = inbetweenSequenceKeyPoses[lastIndex];

      segment = {
        sourcePose: last,
        targetPose: last,
        progress: 0,
        index: lastIndex
      };
    }

    const { sourcePose, targetPose, progress } = segment;

    if (sourcePose.drawing.id === targetPose.drawing.id) {
      return { segment, drawing: sourcePose.drawing };
    }

    let generatedId = 0;
    const drawing = interpolateCelDrawing(
      sourcePose.drawing,
      targetPose.drawing,
      progress,
      "temporary-sequence-preview",
      () => `temporary-sequence-${++generatedId}`
    );

    return { segment, drawing };
  }, [
    inbetweenSequenceKeyPoses,
    selectedStoryboardShot,
    inbetweenPreviewProgress
  ]);

  const inbetweenSequenceSegment = inbetweenSequencePreview.segment;
  const inbetweenSequencePreviewDrawing = inbetweenSequencePreview.drawing;

  const inbetweenPreviewSourceDrawing = inbetweenPreviewMode === "sequence"
    ? inbetweenSequenceSegment?.sourcePose.drawing ?? null
    : inbetweenPairSourceDrawing;

  const inbetweenPreviewDrawing = inbetweenPreviewMode === "sequence"
    ? inbetweenSequencePreviewDrawing
    : inbetweenPairPreviewDrawing;

  const inbetweenPreviewSvg = useMemo(() => {
    if (
      !inbetweenPreviewDrawing ||
      !inbetweenPreviewSourceDrawing ||
      !activeCelTrack?.visible
    ) {
      return "";
    }

    const svg = buildCelDrawingSvg(
      inbetweenPreviewDrawing,
      project.width,
      project.height,
      activeCelTrack.opacity,
      project.colorPalettes,
      rigSkinningById,
      rigBindingMap.get(
        rigBindingTargetKey("cel-drawing", inbetweenPreviewSourceDrawing.id)
      )
    );

    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }, [
    inbetweenPreviewDrawing,
    inbetweenPreviewSourceDrawing,
    activeCelTrack,
    project.width,
    project.height,
    project.colorPalettes,
    rigSkinningById,
    rigBindingMap
  ]);

  const inbetweenPreviewFrameSpan = inbetweenPreviewMode === "sequence"
    ? Math.max(1, (selectedStoryboardShot?.duration ?? 1) - 1)
    : Math.max(
        1,
        inbetweenTarget && inbetweenSourceExposure
          ? inbetweenTarget.exposure.startFrame -
            inbetweenSourceExposure.startFrame
          : 1
      );

  const inbetweenPreviewAvailable = inbetweenPreviewMode === "sequence"
    ? inbetweenSequenceKeyPoses.length >= 2 &&
      Boolean(selectedStoryboardShot) &&
      Boolean(activeCelTrack?.visible)
    : Boolean(
        inbetweenPairSourceDrawing &&
        inbetweenSourceExposure &&
        inbetweenTarget &&
        activeCelTrack?.visible
      );

  useEffect(() => {
    if (!inbetweenPreviewPlaying || !inbetweenPreviewAvailable) return;

    const frameSpan = inbetweenPreviewFrameSpan;
    const fps = Math.max(1, project.fps);

    let direction: 1 | -1 =
      inbetweenPreviewProgressRef.current >= 1 ? -1 : 1;
    let previousTime: number | null = null;
    let lastRenderTime = 0;
    let frameId = 0;

    const tick = (now: number) => {
      if (previousTime === null) previousTime = now;

      const elapsed = Math.min(100, now - previousTime);
      previousTime = now;

      let next =
        inbetweenPreviewProgressRef.current +
        (elapsed / 1000 * fps * inbetweenPreviewSpeed / frameSpan) *
          direction;

      if (next >= 1) {
        next = 1;
        direction = -1;
      } else if (next <= 0) {
        next = 0;
        direction = 1;
      }

      inbetweenPreviewProgressRef.current = next;

      // Limit expensive SVG rebuilds to approximately 30 updates per second.
      if (now - lastRenderTime >= 33 || next === 0 || next === 1) {
        setInbetweenPreviewProgress(next);
        lastRenderTime = now;
      }

      frameId = window.requestAnimationFrame(tick);
    };

    frameId = window.requestAnimationFrame(tick);

    return () => window.cancelAnimationFrame(frameId);
  }, [
    inbetweenPreviewPlaying,
    inbetweenPreviewSpeed,
    inbetweenPreviewMode,
    inbetweenPreviewAvailable,
    inbetweenPreviewFrameSpan,
    project.fps
  ]);

  function setInbetweenPreviewPosition(progress: number) {
    const next = Math.max(0, Math.min(1, progress));
    inbetweenPreviewProgressRef.current = next;
    setInbetweenPreviewProgress(next);
    setInbetweenPreviewPlaying(false);
  }

  function stepInbetweenPreviewFrame(direction: -1 | 1) {
    if (!inbetweenPreviewAvailable) return;

    setInbetweenPreviewPosition(
      inbetweenPreviewProgressRef.current +
        direction / inbetweenPreviewFrameSpan
    );
  }

  const smearTarget = inbetweenTargetOptions.find(
    item => item.drawing.id === smearTargetDrawingId
  ) ?? null;

  // Use only an unoccupied frame between the source exposure and target pose.
  // Existing drawing exposures are never overwritten.
  const smearInsertionFrame = (() => {
    if (!activeCelTrack || !inbetweenSourceExposure || !smearTarget) return null;

    const firstFrame =
      inbetweenSourceExposure.startFrame + inbetweenSourceExposure.duration;
    const targetFrame = smearTarget.exposure.startFrame;

    for (let frame = firstFrame; frame < targetFrame; frame++) {
      const occupied = activeCelTrack.exposures.some(exposure =>
        Boolean(exposure.drawingId) &&
        frame >= exposure.startFrame &&
        frame < exposure.startFrame + exposure.duration
      );

      if (!occupied) return frame;
    }

    return null;
  })();

  const inbetweenPlannedFrames = useMemo(() => {
    if (
      !activeCelTrack ||
      !inbetweenSourceExposure ||
      !inbetweenTarget ||
      !selectedStoryboardShot ||
      !selectedDrawingProduction
    ) {
      return [];
    }

    const sourceFrame =
      inbetweenSourceExposure.startFrame + inbetweenSourceExposure.duration - 1;
    const targetFrame = inbetweenTarget.exposure.startFrame;
    const occupiedFrames: number[] = [];

    // Blank exposures are intentionally available for generated Douga cels.
    // Frames holding an actual drawing remain protected.
    for (const exposure of activeCelTrack.exposures) {
      if (!exposure.drawingId) continue;

      const first = Math.max(sourceFrame + 1, exposure.startFrame);
      const end = Math.min(
        targetFrame,
        exposure.startFrame + exposure.duration
      );

      for (let frame = first; frame < end; frame++) {
        occupiedFrames.push(frame);
      }
    }

    // Generated drawings must stay inside the selected storyboard shot.
    const shotEnd = selectedStoryboardShot.startFrame +
      selectedStoryboardShot.duration;

    for (let frame = sourceFrame + 1; frame < targetFrame; frame++) {
      if (
        frame < selectedStoryboardShot.startFrame ||
        frame >= shotEnd
      ) {
        occupiedFrames.push(frame);
      }
    }

    return getInbetweenFramePositions(
      sourceFrame,
      targetFrame,
      selectedDrawingProduction.timingChart,
      occupiedFrames
    );
  }, [
    activeCelTrack,
    inbetweenSourceExposure,
    inbetweenTarget,
    selectedStoryboardShot,
    selectedDrawingProduction
  ]);

  const adjacentCelDrawings = useMemo(
    () => activeCelTrack
      ? getCelOnionSkinDrawings(activeCelTrack, currentCelFrame)
      : { previous: null, next: null },
    [activeCelTrack, currentCelFrame]
  );
  const previousCelDrawing = adjacentCelDrawings.previous;
  const nextCelDrawing = adjacentCelDrawings.next;

  const facialRigPreview = useMemo(() => {
    const contents = buildRigFacialSvgContent(
      project.rigs.rigs,
      project.characterSheets,
      project.celAnimation,
      playhead,
      project.width,
      project.height,
      project.colorPalettes
    );
    if (!contents) return "";

    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" ` +
      `width="${project.width}" height="${project.height}" ` +
      `viewBox="0 0 ${project.width} ${project.height}">` +
      contents +
      `</svg>`;

    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }, [
    project.rigs.rigs,
    project.characterSheets,
    project.celAnimation,
    project.width,
    project.height,
    project.colorPalettes,
    playhead
  ]);

  const currentCelPreview = useMemo(
    () => currentCelDrawing && activeCelTrack?.visible
      ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
          buildCelDrawingSvg(
            currentCelDrawing,
            project.width,
            project.height,
            activeCelTrack.opacity,
            project.colorPalettes,
            rigSkinningById,
            rigBindingMap.get(rigBindingTargetKey("cel-drawing", currentCelDrawing.id))
          )
        )}`
      : "",
    [currentCelDrawing, activeCelTrack, project.width, project.height, project.colorPalettes, rigSkinningById, rigBindingMap]
  );
  const previousCelPreview = useMemo(
    () => previousCelDrawing && previousCelDrawing.id !== currentCelDrawing?.id && activeCelTrack?.visible
      ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
          buildCelDrawingSvg(
            previousCelDrawing,
            project.width,
            project.height,
            activeCelTrack.opacity,
            project.colorPalettes,
            rigSkinningById,
            rigBindingMap.get(rigBindingTargetKey("cel-drawing", previousCelDrawing.id))
          )
        )}`
      : "",
    [previousCelDrawing, currentCelDrawing, activeCelTrack, project.width, project.height, project.colorPalettes, rigSkinningById, rigBindingMap]
  );
  const nextCelPreview = useMemo(
    () => nextCelDrawing && nextCelDrawing.id !== currentCelDrawing?.id && activeCelTrack?.visible
      ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
          buildCelDrawingSvg(
            nextCelDrawing,
            project.width,
            project.height,
            activeCelTrack.opacity,
            project.colorPalettes,
            rigSkinningById,
            rigBindingMap.get(rigBindingTargetKey("cel-drawing", nextCelDrawing.id))
          )
        )}`
      : "",
    [nextCelDrawing, currentCelDrawing, activeCelTrack, project.width, project.height, project.colorPalettes, rigSkinningById, rigBindingMap]
  );

  const lightTableDrawing = activeCelTrack?.drawings.find(
    drawing => drawing.id === lightTableDrawingId
  ) ?? null;

  const lightTablePreview = useMemo(
    () => lightTableDrawing && activeCelTrack?.visible
      ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
          buildCelDrawingSvg(
            lightTableDrawing,
            project.width,
            project.height,
            activeCelTrack.opacity,
            project.colorPalettes,
            rigSkinningById,
            rigBindingMap.get(rigBindingTargetKey("cel-drawing", lightTableDrawing.id))
          )
        )}`
      : "",
    [lightTableDrawing, activeCelTrack, project.width, project.height, project.colorPalettes, rigSkinningById, rigBindingMap]
  );

  const showLightTable = Boolean(
    lightTablePreview &&
    lightTableDrawing?.id !== currentCelDrawing?.id
  );

  const selectedSkinPointShape =
    selectedSkinPointKey &&
    currentCelDrawing?.id === selectedSkinPointKey.drawingId
      ? currentCelDrawing.shapes.find(
          shape => shape.id === selectedSkinPointKey.shapeId &&
            shape.type === "freehand"
        ) ?? null
      : null;
  const selectedSkinPoint =
    selectedSkinPointShape?.points?.[selectedSkinPointKey?.pointIndex ?? -1] ?? null;
  const selectedSkinPointOnOtherRig = Boolean(
    selectedSkinPointShape?.skinRigId &&
    selectedSkinPointShape.skinRigId !== selectedRig?.id
  );
  const selectedSkinPointWeights = normalizePointSkinWeights(
    selectedSkinPointOnOtherRig ? [] : selectedSkinPoint?.skinWeights ?? [],
    selectedRig?.bones.map(bone => bone.id)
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
            restored = normalizeAnimationProject(candidate);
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
              restored = normalizeAnimationProject(candidate);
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

  function createRigFromEditor() {
    const name = newRigName.trim() || "Character Rig";
    const rig = createCharacterRig(crypto.randomUUID(), name);

    updateProject(current => ({
      ...current,
      rigs: {
        ...current.rigs,
        rigs: [...current.rigs.rigs, rig]
      }
    }));

    setSelectedRigId(rig.id);
    setSelectedRigBoneId("");
    setRigOverlayVisible(true);
    setSaveStatus("Character rig created");
  }

  function addRootRigBone() {
    if (!selectedRig) return;

    const id = crypto.randomUUID();
    const bone = createRigBone(
      id,
      `Root ${selectedRig.bones.length + 1}`,
      null,
      projectRef.current.width / 2 - 60,
      projectRef.current.height / 2,
      120,
      0
    );

    updateProject(current => ({
      ...current,
      rigs: {
        ...current.rigs,
        rigs: current.rigs.rigs.map(rig =>
          rig.id === selectedRig.id ? addRigBone(rig, bone) : rig
        )
      }
    }));

    setSelectedRigBoneId(id);
    setRigOverlayVisible(true);
    setSaveStatus("Root bone added");
  }

  function addChildRigBone() {
    if (!selectedRig || !selectedRigBone) return;

    const id = crypto.randomUUID();
    const bone = createRigBone(
      id,
      `${selectedRigBone.name} Child`,
      selectedRigBone.id,
      0,
      0,
      80,
      0
    );

    updateProject(current => ({
      ...current,
      rigs: {
        ...current.rigs,
        rigs: current.rigs.rigs.map(rig =>
          rig.id === selectedRig.id ? addRigBone(rig, bone) : rig
        )
      }
    }));

    setSelectedRigBoneId(id);
    setRigOverlayVisible(true);
    setSaveStatus("Child bone added");
  }

  function patchRigBone(boneId: string, patch: Partial<RigBone>) {
    if (!selectedRig) return;

    updateProject(current => ({
      ...current,
      rigs: {
        ...current.rigs,
        rigs: current.rigs.rigs.map(rig =>
          rig.id !== selectedRig.id
            ? rig
            : {
                ...rig,
                bones: rig.bones.map(bone =>
                  bone.id === boneId ? { ...bone, ...patch } : bone
                )
              }
        )
      }
    }));
  }

  function deleteSelectedRigBone() {
    if (!selectedRig || !selectedRigBone) return;

    const removedId = selectedRigBone.id;
    const replacementParent = selectedRigBone.parentId;

    updateProject(current => ({
      ...current,
      rigs: {
        ...current.rigs,
        rigs: current.rigs.rigs.map(rig =>
          rig.id !== selectedRig.id
            ? rig
            : {
                ...rig,
                bones: rig.bones
                  .filter(bone => bone.id !== removedId)
                  .map(bone => bone.parentId === removedId
                    ? { ...bone, parentId: replacementParent }
                    : bone),
                bindings: rig.bindings.filter(
                  binding => binding.boneId !== removedId
                ),
                keyframes: rig.keyframes.map(frame => ({
                  ...frame,
                  bones: frame.bones.filter(
                    pose => pose.boneId !== removedId
                  )
                })),
                constraints: rig.constraints.filter(constraint =>
                  constraint.rootBoneId !== removedId &&
                  constraint.middleBoneId !== removedId &&
                  constraint.endBoneId !== removedId
                )
              }
        )
      }
    }));

    setSelectedRigBoneId(replacementParent ?? "");
    setSaveStatus("Bone deleted; references updated");
  }

  function deleteSelectedRig() {
    if (!selectedRig) return;

    updateProject(current => ({
      ...current,
      rigs: {
        ...current.rigs,
        rigs: current.rigs.rigs.filter(rig => rig.id !== selectedRig.id)
      }
    }));

    setSelectedRigId("");
    setSelectedRigBoneId("");
    setRigOverlayVisible(false);
    setSaveStatus("Character rig deleted");
  }

  function bindSelectedRigArtwork() {
    if (!selectedRig || !selectedRigBone || !selectedRigTarget) return;

    const separator = selectedRigTarget.indexOf(":");
    const targetType = selectedRigTarget.slice(0, separator) as RigBindingTarget;
    const targetId = selectedRigTarget.slice(separator + 1);

    if (
      separator < 0 ||
      !["object", "cel-drawing"].includes(targetType) ||
      !targetId
    ) {
      setSaveStatus("Choose a valid artwork target");
      return;
    }

    const restBone = evaluateRigRestPose(selectedRig).find(
      bone => bone.boneId === selectedRigBone.id
    );
    if (!restBone) {
      setSaveStatus("The selected bone has no valid rest transform");
      return;
    }

    let centerX = projectRef.current.width / 2;
    let centerY = projectRef.current.height / 2;

    if (targetType === "object") {
      const object = projectRef.current.objects.find(
        item => item.id === targetId
      );
      if (!object) {
        setSaveStatus("The selected object no longer exists");
        return;
      }

      const transform = evaluateAnimationTransform(
        object,
        playheadRef.current
      );
      centerX = transform.x + transform.width / 2;
      centerY = transform.y + transform.height / 2;
    } else {
      const exists = projectRef.current.celAnimation.tracks.some(track =>
        track.drawings.some(drawing => drawing.id === targetId)
      );
      if (!exists) {
        setSaveStatus("The selected cel drawing no longer exists");
        return;
      }
    }

    // Convert the target's canvas-space center into the bone's rest-local space.
    const radians = restBone.rotation * Math.PI / 180;
    const dx = centerX - restBone.startX;
    const dy = centerY - restBone.startY;
    const offsetX = dx * Math.cos(radians) + dy * Math.sin(radians);
    const offsetY = -dx * Math.sin(radians) + dy * Math.cos(radians);

    const binding = createRigBinding(
      crypto.randomUUID(),
      selectedRigBone.id,
      targetType,
      targetId,
      offsetX,
      offsetY
    );
    const updatedRig = addRigBinding(selectedRig, binding);

    if (updatedRig === selectedRig) {
      setSaveStatus("That artwork is already bound or the rig has reached its limit");
      return;
    }

    updateProject(current => ({
      ...current,
      rigs: {
        ...current.rigs,
        rigs: current.rigs.rigs.map(rig =>
          rig.id === selectedRig.id ? updatedRig : rig
        )
      }
    }));

    setSaveStatus(
      `${targetType === "object" ? "Object" : "Cel drawing"} bound to ${selectedRigBone.name}`
    );
  }

  function unbindSelectedRigArtwork() {
    if (!selectedRig || !selectedRigTarget) return;

    const separator = selectedRigTarget.indexOf(":");
    const targetType = selectedRigTarget.slice(0, separator);
    const targetId = selectedRigTarget.slice(separator + 1);

    const bindings = selectedRig.bindings.filter(binding =>
      !(binding.targetType === targetType && binding.targetId === targetId)
    );

    if (bindings.length === selectedRig.bindings.length) {
      setSaveStatus("The selected artwork is not bound to this rig");
      return;
    }

    updateProject(current => ({
      ...current,
      rigs: {
        ...current.rigs,
        rigs: current.rigs.rigs.map(rig =>
          rig.id === selectedRig.id ? { ...rig, bindings } : rig
        )
      }
    }));

    setSaveStatus("Artwork unbound from this rig");
  }

  function updateRigConstraint(
    rigId: string,
    constraintId: string,
    updater: (constraint: TwoBoneIKConstraint) => TwoBoneIKConstraint,
    recordHistory = true
  ) {
    if (recordHistory) rememberHistory();

    updateProject(current => ({
      ...current,
      rigs: {
        ...current.rigs,
        rigs: current.rigs.rigs.map(rig =>
          rig.id !== rigId
            ? rig
            : {
                ...rig,
                constraints: rig.constraints.map(constraint =>
                  constraint.id === constraintId
                    ? updater(constraint)
                    : constraint
                )
              }
        )
      }
    }), false);
  }

  function updateSelectedRigConstraint(
    patch: Partial<Pick<TwoBoneIKConstraint, "bendDirection" | "enabled">>
  ) {
    if (!selectedRig || !selectedRigConstraint) return;

    const rigId = selectedRig.id;
    const constraintId = selectedRigConstraint.id;

    rememberHistory();
    updateProject(current => ({
      ...current,
      rigs: {
        ...current.rigs,
        rigs: current.rigs.rigs.map(rig =>
          rig.id === rigId
            ? updateTwoBoneIKConstraint(rig, constraintId, patch)
            : rig
        )
      }
    }), false);

    if (patch.enabled !== undefined) {
      setSaveStatus(
        patch.enabled ? "IK constraint enabled" : "IK constraint disabled"
      );
    } else {
      setSaveStatus("IK bend direction updated");
    }
  }

  function removeSelectedRigConstraint() {
    if (!selectedRig || !selectedRigConstraint) return;

    const rigId = selectedRig.id;
    const constraintId = selectedRigConstraint.id;
    const remaining = selectedRig.constraints.filter(
      constraint => constraint.id !== constraintId
    );
    const currentIndex = selectedRig.constraints.findIndex(
      constraint => constraint.id === constraintId
    );
    const nextIndex = Math.min(currentIndex, remaining.length - 1);
    const nextConstraint = nextIndex >= 0 ? remaining[nextIndex] : null;

    rememberHistory();
    updateProject(current => ({
      ...current,
      rigs: {
        ...current.rigs,
        rigs: current.rigs.rigs.map(rig =>
          rig.id === rigId
            ? removeTwoBoneIKConstraint(rig, constraintId)
            : rig
        )
      }
    }), false);

    setSelectedRigConstraintId(nextConstraint?.id ?? "");
    setSaveStatus("IK constraint removed");
  }

  function updateSelectedRigIKTarget(x: number, y: number) {
    if (!selectedRig || !selectedRigConstraint) {
      setIkTargetX(x);
      setIkTargetY(y);
      return;
    }

    const existing = selectedRigConstraint.targetKeyframes?.find(
      frame => Math.abs(frame.time - playheadRef.current) <= 0.001
    );
    const keyframe = createRigIKTargetKeyframe(
      existing?.id ?? crypto.randomUUID(),
      playheadRef.current,
      Math.max(-4096, Math.min(4096, x)),
      Math.max(-4096, Math.min(4096, y)),
      existing?.easing ?? ikTargetEasing
    );

    updateRigConstraint(
      selectedRig.id,
      selectedRigConstraint.id,
      constraint => setRigIKTargetKeyframe(constraint, keyframe),
      false
    );
  }

  function saveSelectedRigIKTargetKeyframe() {
    if (!selectedRig || !selectedRigConstraint) return;

    const existing = selectedRigConstraint.targetKeyframes?.find(
      frame => Math.abs(frame.time - playhead) <= 0.001
    );
    const keyframe = createRigIKTargetKeyframe(
      existing?.id ?? crypto.randomUUID(),
      playhead,
      evaluatedRigIKTarget.x,
      evaluatedRigIKTarget.y,
      existing?.easing ?? ikTargetEasing
    );

    updateRigConstraint(
      selectedRig.id,
      selectedRigConstraint.id,
      constraint => setRigIKTargetKeyframe(constraint, keyframe)
    );
    setSaveStatus(`IK target key saved at ${playhead.toFixed(2)} seconds`);
  }

  function deleteSelectedRigIKTargetKeyframe() {
    const keyframeId = activeRigIKKeyframe?.id;
    if (!selectedRig || !selectedRigConstraint || !keyframeId) return;

    updateRigConstraint(
      selectedRig.id,
      selectedRigConstraint.id,
      constraint => removeRigIKTargetKeyframe(constraint, keyframeId)
    );
    setSaveStatus("IK target keyframe deleted");
  }

  function changeSelectedRigIKTargetEasing(easing: RigEasing) {
    if (!selectedRig || !selectedRigConstraint || !activeRigIKKeyframe) {
      setIkTargetEasing(easing);
      return;
    }

    const frame = activeRigIKKeyframe;

    updateRigConstraint(
      selectedRig.id,
      selectedRigConstraint.id,
      constraint => setRigIKTargetKeyframe(constraint, {
        ...frame,
        easing
      })
    );

    setIkTargetEasing(easing);
    setSaveStatus(`${easing} applied to IK target segment`);
  }

  function beginRigIKTargetGesture(
    event: ReactMouseEvent<SVGElement>,
    constraint: TwoBoneIKConstraint
  ) {
    event.stopPropagation();
    event.preventDefault();

    if (event.button !== 0 || !selectedRig) return;

    const rigId = selectedRig.id;
    const constraintId = constraint.id;
    const time = playheadRef.current;
    const existing = constraint.targetKeyframes?.find(
      frame => Math.abs(frame.time - time) <= 0.001
    );
    const keyframeId = existing?.id ?? crypto.randomUUID();
    const easing = existing?.easing ?? "linear";

    const previous = pathGestureListenersRef.current;
    if (previous) {
      window.removeEventListener("mousemove", previous.move);
      window.removeEventListener("mouseup", previous.finish);
    }

    rememberHistory();

    const applyTarget = (x: number, y: number) => {
      const keyframe = createRigIKTargetKeyframe(
        keyframeId,
        time,
        Math.max(-4096, Math.min(4096, x)),
        Math.max(-4096, Math.min(4096, y)),
        easing
      );

      updateRigConstraint(
        rigId,
        constraintId,
        current => setRigIKTargetKeyframe(current, keyframe),
        false
      );

      setIkTargetX(keyframe.x);
      setIkTargetY(keyframe.y);
      setIkTargetEasing(easing);
    };

    const initialTarget = evaluateRigIKTarget(constraint, time);
    applyTarget(initialTarget.x, initialTarget.y);

    const finish = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", finish);

      if (pathGestureListenersRef.current?.move === move) {
        pathGestureListenersRef.current = null;
      }

      setSaveStatus(`IK target moved at ${time.toFixed(2)} seconds`);
    };

    const move = (mouseEvent: MouseEvent) => {
      if ((mouseEvent.buttons & 1) === 0) {
        finish();
        return;
      }

      mouseEvent.preventDefault();
      const point = pointFromClient(
        mouseEvent.clientX,
        mouseEvent.clientY
      );
      applyTarget(point.x, point.y);
    };

    pathGestureListenersRef.current = { move, finish };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", finish);
  }

  function addSelectedRigIKConstraint() {
    if (!selectedRig || !selectedRigBone?.parentId) {
      setSaveStatus("Select the end bone of a two-bone chain");
      return;
    }

    const middleBone = selectedRig.bones.find(
      bone => bone.id === selectedRigBone.parentId
    );
    const rootBone = middleBone?.parentId
      ? selectedRig.bones.find(bone => bone.id === middleBone.parentId)
      : null;

    if (!middleBone || !rootBone) {
      setSaveStatus("The selected end bone needs a middle bone and a root bone");
      return;
    }

    const constraint = createTwoBoneIKConstraint(
      crypto.randomUUID(),
      rootBone.id,
      middleBone.id,
      selectedRigBone.id,
      ikTargetX,
      ikTargetY,
      ikBendDirection
    );
    const updatedRig = addTwoBoneIKConstraint(selectedRig, constraint);

    if (updatedRig === selectedRig) {
      setSaveStatus("Could not add the IK constraint; check the chain and constraint limit");
      return;
    }

    updateProject(current => ({
      ...current,
      rigs: {
        ...current.rigs,
        rigs: current.rigs.rigs.map(rig =>
          rig.id === selectedRig.id ? updatedRig : rig
        )
      }
    }));

    setSelectedRigConstraintId(constraint.id);
    setRigOverlayVisible(true);
    setSaveStatus(`Two-bone IK target added for ${selectedRigBone.name}`);
  }

  function patchSelectedRigFacialSetup(
    patch: Partial<Pick<RigFacialSetup, "characterSheetId">>
  ) {
    if (!selectedRig) return;

    const setup = selectedRig.facialSetup ?? createDefaultRigFacialSetup();
    const updated = setRigFacialSetup(selectedRig, {
      ...setup,
      ...patch
    });

    updateProject(current => ({
      ...current,
      rigs: {
        ...current.rigs,
        rigs: current.rigs.rigs.map(rig =>
          rig.id === selectedRig.id ? updated : rig
        )
      }
    }), false);
  }

  function patchSelectedRigFacialSlot(
    slotName: RigFacialSlotName,
    patch: Partial<RigFacialSlot>
  ) {
    if (!selectedRig) return;

    const setup = selectedRig.facialSetup ?? createDefaultRigFacialSetup();
    const updated = setRigFacialSetup(selectedRig, {
      ...setup,
      [slotName]: {
        ...setup[slotName],
        ...patch
      }
    });

    updateProject(current => ({
      ...current,
      rigs: {
        ...current.rigs,
        rigs: current.rigs.rigs.map(rig =>
          rig.id === selectedRig.id ? updated : rig
        )
      }
    }), false);
  }

  function updateSelectedRigFacialPose(
    patch: Partial<RigFacialPose>
  ) {
    if (!selectedRig) return;

    const time = playheadRef.current;
    const existing = selectedRig.keyframes.find(
      frame => Math.abs(frame.time - time) <= 0.001
    );
    const facial = {
      ...evaluateRigFacialPose(selectedRig, time),
      ...patch
    };
    const keyframe = createRigPoseKeyframe(
      existing?.id ?? crypto.randomUUID(),
      time,
      getEvaluatedRigPoseBones(selectedRig),
      existing?.easing ?? "linear",
      facial
    );

    updateProject(current => ({
      ...current,
      rigs: {
        ...current.rigs,
        rigs: current.rigs.rigs.map(rig =>
          rig.id === selectedRig.id ? setRigKeyframe(rig, keyframe) : rig
        )
      }
    }), false);

    setSaveStatus(`Facial pose keyed at ${time.toFixed(2)} seconds`);
  }

  function getEvaluatedRigPoseBones(
    rig: NonNullable<typeof selectedRig>
  ) {
    const transforms = new Map(
      rigBoneTransforms.map(transform => [transform.boneId, transform])
    );

    return rig.bones.map(bone => {
      const transform = transforms.get(bone.id);

      return {
        boneId: bone.id,
        rotation: transform?.poseRotation ?? 0,
        lengthScale: transform?.poseLengthScale ?? 1,
        x: transform?.poseX ?? 0,
        y: transform?.poseY ?? 0,
        scaleX: transform?.poseScaleX ?? 1,
        scaleY: transform?.poseScaleY ?? 1,
        pivotX: transform?.posePivotX ?? 0,
        pivotY: transform?.posePivotY ?? 0
      };
    });
  }

  function beginRigBoneRotationGesture(
    event: ReactMouseEvent<SVGElement>,
    transform: (typeof rigBoneTransforms)[number]
  ) {
    event.stopPropagation();
    event.preventDefault();

    if (event.button !== 0 || !selectedRig) return;

    const bone = selectedRig.bones.find(
      item => item.id === transform.boneId
    );
    if (!bone) return;

    setSelectedRigBoneId(bone.id);

    const drivenByIK = selectedRig.constraints.some(constraint =>
      constraint.enabled &&
      (
        constraint.rootBoneId === bone.id ||
        constraint.middleBoneId === bone.id
      )
    );

    if (drivenByIK) {
      setSaveStatus("This bone is controlled by IK; drag its IK target instead");
      return;
    }

    const rigId = selectedRig.id;
    const boneId = bone.id;
    const time = playheadRef.current;
    const initialPose = getEvaluatedRigPoseBones(selectedRig);
    const parentWorldRotation = bone.parentId
      ? rigBoneTransforms.find(item => item.boneId === bone.parentId)?.rotation ?? 0
      : 0;
    const existing = selectedRig.keyframes.find(
      frame => Math.abs(frame.time - time) <= 0.001
    );
    const keyframeId = existing?.id ?? crypto.randomUUID();
    const easing = existing?.easing ?? "linear";

    const previous = pathGestureListenersRef.current;
    if (previous) {
      window.removeEventListener("mousemove", previous.move);
      window.removeEventListener("mouseup", previous.finish);
    }

    let historyRecorded = false;
    let moved = false;

    const finish = () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", finish);

      if (pathGestureListenersRef.current?.move === move) {
        pathGestureListenersRef.current = null;
      }

      if (moved) {
        setSaveStatus(`Bone pose keyed at ${time.toFixed(2)} seconds`);
      }
    };

    const move = (mouseEvent: MouseEvent) => {
      if ((mouseEvent.buttons & 1) === 0) {
        finish();
        return;
      }

      mouseEvent.preventDefault();

      const point = pointFromClient(
        mouseEvent.clientX,
        mouseEvent.clientY
      );
      const worldAngle = Math.atan2(
        point.y - transform.startY,
        point.x - transform.startX
      ) * 180 / Math.PI;
      const localRotation = normalizeRigAngle(
        worldAngle - parentWorldRotation - bone.rotation
      );

      const bones = initialPose.map(pose =>
        pose.boneId === boneId
          ? { ...pose, rotation: localRotation }
          : pose
      );

      if (!historyRecorded) {
        rememberHistory();
        historyRecorded = true;
      }

      const keyframe = createRigPoseKeyframe(
        keyframeId,
        time,
        bones,
        easing
      );

      updateProject(current => ({
        ...current,
        rigs: {
          ...current.rigs,
          rigs: current.rigs.rigs.map(rig =>
            rig.id === rigId ? setRigKeyframe(rig, keyframe) : rig
          )
        }
      }), false);

      moved = true;
    };

    pathGestureListenersRef.current = { move, finish };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", finish);
  }

  function updateSelectedRigBonePoseValue(
    patch: {
      rotation?: number;
      lengthScale?: number;
      x?: number;
      y?: number;
      scaleX?: number;
      scaleY?: number;
      pivotX?: number;
      pivotY?: number;
    }
  ) {
    if (!selectedRig || !selectedRigBone) return;
    if (
      selectedRigBoneDrivenByIK &&
      (
        patch.rotation !== undefined ||
        patch.lengthScale !== undefined ||
        patch.scaleX !== undefined ||
        patch.scaleY !== undefined ||
        patch.pivotX !== undefined ||
        patch.pivotY !== undefined
      )
    ) return;
    if (
      selectedRigBonePositionDrivenByIK &&
      (patch.x !== undefined || patch.y !== undefined)
    ) return;

    const time = playheadRef.current;
    const existing = selectedRig.keyframes.find(
      frame => Math.abs(frame.time - time) <= 0.001
    );

    const bones = getEvaluatedRigPoseBones(selectedRig).map(pose =>
      pose.boneId === selectedRigBone.id
        ? {
            ...pose,
            ...patch,
            rotation: patch.rotation === undefined
              ? pose.rotation
              : normalizeRigAngle(patch.rotation),
            lengthScale: patch.lengthScale === undefined
              ? pose.lengthScale
              : Math.max(0.1, Math.min(10, patch.lengthScale)),
            x: patch.x === undefined
              ? pose.x ?? 0
              : Math.max(-8192, Math.min(8192, patch.x)),
            y: patch.y === undefined
              ? pose.y ?? 0
              : Math.max(-8192, Math.min(8192, patch.y)),
            scaleX: patch.scaleX === undefined
              ? pose.scaleX ?? 1
              : Math.max(0.1, Math.min(10, patch.scaleX)),
            scaleY: patch.scaleY === undefined
              ? pose.scaleY ?? 1
              : Math.max(0.1, Math.min(10, patch.scaleY)),
            pivotX: patch.pivotX === undefined
              ? pose.pivotX ?? 0
              : Math.max(-8192, Math.min(8192, patch.pivotX)),
            pivotY: patch.pivotY === undefined
              ? pose.pivotY ?? 0
              : Math.max(-8192, Math.min(8192, patch.pivotY))
          }
        : pose
    );

    const keyframe = createRigPoseKeyframe(
      existing?.id ?? crypto.randomUUID(),
      time,
      bones,
      existing?.easing ?? "linear"
    );

    updateProject(current => ({
      ...current,
      rigs: {
        ...current.rigs,
        rigs: current.rigs.rigs.map(rig =>
          rig.id === selectedRig.id ? setRigKeyframe(rig, keyframe) : rig
        )
      }
    }), false);

    setSaveStatus(`Bone pose updated at ${time.toFixed(2)} seconds`);
  }

  function updateSelectedRigBonePoseRotation(rotation: number) {
    updateSelectedRigBonePoseValue({ rotation });
  }

  function updateSelectedRigBonePoseLengthScale(lengthScale: number) {
    updateSelectedRigBonePoseValue({ lengthScale });
  }

  function updateSelectedRigBonePoseOffsetX(x: number) {
    updateSelectedRigBonePoseValue({ x });
  }

  function updateSelectedRigBonePoseOffsetY(y: number) {
    updateSelectedRigBonePoseValue({ y });
  }

  function updateSelectedRigBonePoseScaleX(scaleX: number) {
    updateSelectedRigBonePoseValue({ scaleX });
  }

  function updateSelectedRigBonePoseScaleY(scaleY: number) {
    updateSelectedRigBonePoseValue({ scaleY });
  }

  function updateSelectedRigBonePosePivotX(pivotX: number) {
    updateSelectedRigBonePoseValue({ pivotX });
  }

  function updateSelectedRigBonePosePivotY(pivotY: number) {
    updateSelectedRigBonePoseValue({ pivotY });
  }

  function changeSelectedRigPoseEasing(easing: RigEasing) {
    if (!selectedRig || !activeRigPoseKeyframe) return;

    const keyframe = createRigPoseKeyframe(
      activeRigPoseKeyframe.id,
      activeRigPoseKeyframe.time,
      activeRigPoseKeyframe.bones,
      easing
    );

    updateProject(current => ({
      ...current,
      rigs: {
        ...current.rigs,
        rigs: current.rigs.rigs.map(rig =>
          rig.id === selectedRig.id ? setRigKeyframe(rig, keyframe) : rig
        )
      }
    }));

    setSaveStatus(`Pose transition easing set to ${easing}`);
  }

  function deleteSelectedRigPoseKeyframe() {
    if (!selectedRig || !activeRigPoseKeyframe) return;

    const rigId = selectedRig.id;
    const keyframeId = activeRigPoseKeyframe.id;

    rememberHistory();
    updateProject(current => ({
      ...current,
      rigs: {
        ...current.rigs,
        rigs: current.rigs.rigs.map(rig =>
          rig.id === rigId ? removeRigKeyframe(rig, keyframeId) : rig
        )
      }
    }), false);

    setSaveStatus("Rig pose key deleted");
  }

  function saveRigPose() {
    if (!selectedRig || selectedRig.bones.length === 0) return;

    const existing = selectedRig.keyframes.find(
      frame => Math.abs(frame.time - playhead) <= 0.001
    );
    const keyframe = createRigPoseKeyframe(
      existing?.id ?? crypto.randomUUID(),
      playhead,
      getEvaluatedRigPoseBones(selectedRig),
      existing?.easing ?? "linear"
    );

    updateProject(current => ({
      ...current,
      rigs: {
        ...current.rigs,
        rigs: current.rigs.rigs.map(rig =>
          rig.id === selectedRig.id ? setRigKeyframe(rig, keyframe) : rig
        )
      }
    }));

    setSaveStatus(`Rig pose saved at ${playhead.toFixed(2)} seconds`);
  }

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
    const time = playheadRef.current;

    updateProject(current => ({
      ...current,
      objects: current.objects.map(object => {
        if (object.id !== id) return object;

        const deformation = getObjectSquashStretchAtTime(object, time);
        const updated = updateAnimationObject(object, patch, time);

        return {
          ...updated,
          keyframes: updated.keyframes.map(frame =>
            Math.abs(frame.time - time) <= 0.001
              ? {
                  ...frame,
                  squashStretch: frame.squashStretch ?? deformation
                }
              : frame
          )
        };
      })
    }), recordHistory);
  }

  function patchObjectSquashStretch(
    id: string,
    patch: Partial<SquashStretch>
  ) {
    const time = playheadRef.current;

    updateProject(current => ({
      ...current,
      objects: current.objects.map(object => {
        if (object.id !== id) return object;

        const currentDeformation = getObjectSquashStretchAtTime(object, time);
        const nextDeformation = normalizeSquashStretch({
          ...currentDeformation,
          ...patch
        });
        const updated = upsertAnimationKeyframe(object, time);

        return {
          ...updated,
          keyframes: updated.keyframes.map(frame =>
            Math.abs(frame.time - time) <= 0.001
              ? { ...frame, squashStretch: nextDeformation }
              : frame
          )
        };
      })
    }));

    setPlaying(false);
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

  function patchObjectCartoonMotion(
    id: string,
    patch: Partial<CartoonMotionProfile>
  ) {
    const time = playheadRef.current;

    updateProject(current => ({
      ...current,
      objects: current.objects.map(object => {
        if (object.id !== id) return object;

        const frames = object.keyframes
          .filter(frame => Number.isFinite(frame.time))
          .slice()
          .sort((a, b) => a.time - b.time);

        const targetFrame = frames
          .filter(frame => frame.time <= time + 0.001)
          .pop() ?? frames[0];

        const currentProfile = normalizeCartoonMotion(
          targetFrame?.cartoonMotion
        );
        const nextProfile = normalizeCartoonMotion({
          ...currentProfile,
          ...patch
        });

        const updated = targetFrame
          ? object
          : upsertAnimationKeyframe(object, time);
        const targetTime = targetFrame?.time ?? time;

        return {
          ...updated,
          keyframes: updated.keyframes.map(frame =>
            Math.abs(frame.time - targetTime) <= 0.001
              ? { ...frame, cartoonMotion: nextProfile }
              : frame
          )
        };
      })
    }));

    setPlaying(false);
  }

  function createCurrentCelMesh(columns: number) {
    const current = projectRef.current;
    const track = current.celAnimation.tracks[0];
    const drawing = track
      ? getCelDrawingAtFrame(track, currentCelFrame)
      : null;

    if (!track || track.locked || !drawing) {
      setSaveStatus("Select an unlocked exposed cel before creating a mesh");
      return;
    }

    const nextTrack = setCelDrawing(track, {
      ...drawing,
      meshDeformer: createCelMeshDeformer(columns, columns)
    });

    updateProject(snapshot => ({
      ...snapshot,
      celAnimation: {
        ...snapshot.celAnimation,
        tracks: snapshot.celAnimation.tracks.map(item =>
          item.id === track.id ? nextTrack : item
        )
      }
    }));

    setCelMeshEditMode(true);
    setSaveStatus(`Created ${columns} × ${columns} cel mesh`);
  }

  function resetCurrentCelMesh() {
    const current = projectRef.current;
    const track = current.celAnimation.tracks[0];
    const drawing = track
      ? getCelDrawingAtFrame(track, currentCelFrame)
      : null;

    if (!track || track.locked || !drawing?.meshDeformer) return;

    const mesh = createCelMeshDeformer(
      drawing.meshDeformer.columns,
      drawing.meshDeformer.rows
    );
    const nextTrack = setCelDrawing(track, {
      ...drawing,
      meshDeformer: mesh
    });

    updateProject(snapshot => ({
      ...snapshot,
      celAnimation: {
        ...snapshot.celAnimation,
        tracks: snapshot.celAnimation.tracks.map(item =>
          item.id === track.id ? nextTrack : item
        )
      }
    }));

    setSaveStatus("Cel mesh offsets reset");
  }

  function updateCelMeshControlPoint(
    drawingId: string,
    pointIndex: number,
    drawingX: number,
    drawingY: number
  ) {
    const current = projectRef.current;
    const track = current.celAnimation.tracks[0];
    const drawing = track?.drawings.find(item => item.id === drawingId);
    const mesh = drawing?.meshDeformer;

    if (
      !track ||
      track.locked ||
      !drawing ||
      !mesh ||
      pointIndex < 0 ||
      pointIndex >= mesh.offsets.length
    ) {
      return;
    }

    const column = pointIndex % mesh.columns;
    const row = Math.floor(pointIndex / mesh.columns);
    const baseX = column / (mesh.columns - 1) * 1200;
    const baseY = row / (mesh.rows - 1) * 800;
    const offsets = mesh.offsets.map((offset, index) =>
      index === pointIndex
        ? {
            x: Math.max(-1200, Math.min(1200, drawingX - baseX)),
            y: Math.max(-800, Math.min(800, drawingY - baseY))
          }
        : offset
    );

    const nextTrack = setCelDrawing(track, {
      ...drawing,
      meshDeformer: { ...mesh, offsets }
    });

    updateProject(snapshot => ({
      ...snapshot,
      celAnimation: {
        ...snapshot.celAnimation,
        tracks: snapshot.celAnimation.tracks.map(item =>
          item.id === track.id ? nextTrack : item
        )
      }
    }), false);
  }

  function handleCelMeshPointerDown(
    event: ReactPointerEvent<SVGCircleElement>,
    pointIndex: number
  ) {
    event.stopPropagation();
    event.preventDefault();

    if (
      event.button !== 0 ||
      !currentCelDrawing?.meshDeformer ||
      !activeCelTrack ||
      activeCelTrack.locked
    ) {
      return;
    }

    celMeshGestureRef.current = {
      pointerId: event.pointerId,
      drawingId: currentCelDrawing.id,
      pointIndex
    };

    rememberHistory();
    setPlaying(false);

    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is optional on some SVG implementations.
    }
  }

  function handleCelMeshPointerMove(
    event: ReactPointerEvent<SVGCircleElement>
  ) {
    const gesture = celMeshGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;

    event.preventDefault();
    event.stopPropagation();

    const point = pointFromClient(event.clientX, event.clientY);
    const dimensions = projectRef.current;

    updateCelMeshControlPoint(
      gesture.drawingId,
      gesture.pointIndex,
      point.x * 1200 / dimensions.width,
      point.y * 800 / dimensions.height
    );
  }

  function finishCelMeshPointerGesture(
    event: ReactPointerEvent<SVGCircleElement>
  ) {
    const gesture = celMeshGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;

    event.preventDefault();
    event.stopPropagation();
    celMeshGestureRef.current = null;

    setSaveStatus("Cel mesh control point updated");
  }

  function autoWeightSelectedCel() {
    const current = projectRef.current;
    const track = current.celAnimation.tracks[0];
    const drawingId = selectedCelDrawingId ||
      getCelDrawingAtFrame(track, currentCelFrame)?.id;
    const drawing = track?.drawings.find(item => item.id === drawingId);
    const rig = current.rigs.rigs.find(item => item.id === selectedRig?.id);

    if (!track || track.locked || !drawing || !rig) {
      setSaveStatus("Select an unlocked cel and a character rig first");
      return;
    }

    const restBones = evaluateRigRestPose(rig);
    if (restBones.length === 0) {
      setSaveStatus("Add at least one bone before auto-weighting");
      return;
    }

    const scaleX = current.width / DRAWING_CANVAS_WIDTH;
    const scaleY = current.height / DRAWING_CANVAS_HEIGHT;
    let weightedCount = 0;

    const shapes = drawing.shapes.map(shape => {
      if (shape.type !== "freehand" || !shape.points?.length) {
        return shape;
      }

      let shapeWeightedCount = 0;
      const width = Math.max(0.01, shape.width);
      const height = Math.max(0.01, shape.height);
      const centerX = width / 2;
      const centerY = height / 2;
      const angle = (shape.rotation ?? 0) * Math.PI / 180;
      const cosine = Math.cos(angle);
      const sine = Math.sin(angle);

      const points = shape.points.map(point => {
        const localX = point.x * width;
        const localY = point.y * height;
        const offsetX = localX - centerX;
        const offsetY = localY - centerY;
        const designX = shape.x + centerX +
          cosine * offsetX - sine * offsetY;
        const designY = shape.y + centerY +
          sine * offsetX + cosine * offsetY;

        const weights = autoWeightPointToBones(
          designX * scaleX,
          designY * scaleY,
          restBones
        );

        if (weights.length === 0) {
          return {
            ...point,
            skinWeights: [],
            skinBindX: point.x,
            skinBindY: point.y
          };
        }

        weightedCount++;
        shapeWeightedCount++;
        return {
          ...point,
          skinWeights: weights,
          skinBindX: point.x,
          skinBindY: point.y
        };
      });

      return shapeWeightedCount > 0
        ? { ...shape, skinRigId: rig.id, points }
        : shape;
    });

    if (weightedCount === 0) {
      setSaveStatus("No point-based vector artwork could be weighted in this cel");
      return;
    }

    const nextTrack = setCelDrawing(track, {
      ...drawing,
      shapes
    });

    updateProject(snapshot => ({
      ...snapshot,
      celAnimation: {
        ...snapshot.celAnimation,
        tracks: snapshot.celAnimation.tracks.map(item =>
          item.id === track.id ? nextTrack : item
        )
      }
    }));

    setSaveStatus(
      `Auto-weighted ${weightedCount} vector points to ${rig.name}`
    );
  }

  function clearSelectedCelSkinWeights() {
    const current = projectRef.current;
    const track = current.celAnimation.tracks[0];
    const drawingId = selectedCelDrawingId ||
      getCelDrawingAtFrame(track, currentCelFrame)?.id;
    const drawing = track?.drawings.find(item => item.id === drawingId);
    const rigId = selectedRig?.id;

    if (!track || track.locked || !drawing || !rigId) {
      setSaveStatus("Select an unlocked cel and character rig first");
      return;
    }

    let clearedCount = 0;
    const shapes = drawing.shapes.map(shape => {
      if (shape.skinRigId !== rigId) return shape;

      const nextShape = { ...shape };
      delete nextShape.skinRigId;

      return {
        ...nextShape,
        points: shape.points?.map(point => {
          if (!point.skinWeights?.length &&
              point.skinBindX === undefined &&
              point.skinBindY === undefined) {
            return point;
          }

          clearedCount++;
          const nextPoint = { ...point };
          delete nextPoint.skinWeights;
          delete nextPoint.skinBindX;
          delete nextPoint.skinBindY;
          return nextPoint;
        })
      };
    });

    if (clearedCount === 0) {
      setSaveStatus("This cel has no weights for the selected rig");
      return;
    }

    const nextTrack = setCelDrawing(track, {
      ...drawing,
      shapes
    });

    updateProject(snapshot => ({
      ...snapshot,
      celAnimation: {
        ...snapshot.celAnimation,
        tracks: snapshot.celAnimation.tracks.map(item =>
          item.id === track.id ? nextTrack : item
        )
      }
    }));

    setSaveStatus(`Cleared ${clearedCount} point skin weights`);
  }

  function addCelDrawing() {
    const track = projectRef.current.celAnimation.tracks[0];
    if (!track || track.locked) {
      setSaveStatus("The animation layer is locked");
      return;
    }

    const drawingId = crypto.randomUUID();
    const exposureId = crypto.randomUUID();
    const frameCount = Math.max(
      1,
      Math.ceil(projectRef.current.duration * projectRef.current.fps)
    );
    const startFrame = Math.max(0, Math.min(frameCount - 1, currentCelFrame));
    const duration = Math.max(1, Math.min(celHoldFrames, frameCount - startFrame));
    const drawing = createCelDrawing(
      drawingId,
      `Drawing ${track.drawings.length + 1}`
    );

    updateProject(current => {
      const firstTrack = current.celAnimation.tracks[0];
      if (!firstTrack || firstTrack.locked) return current;
      let nextTrack = setCelDrawing(firstTrack, drawing);
      nextTrack = placeCelExposure(
        nextTrack,
        { id: exposureId, startFrame, duration, drawingId },
        frameCount,
        () => crypto.randomUUID()
      );
      return {
        ...current,
        production: setDrawingProduction(
          current.production,
          createDrawingProduction(drawingId)
        ),
        celAnimation: {
          ...current.celAnimation,
          tracks: current.celAnimation.tracks.map((item, index) =>
            index === 0 ? nextTrack : item
          )
        }
      };
    });

    setSelectedCelDrawingId(drawingId);
    setTimelineMode("cels");
    setCelDrawingMode(true);
    setPlaying(false);
    seek(startFrame / projectRef.current.fps);
    setSaveStatus("New cel drawing created");
  }

  function duplicateSelectedCelDrawing() {
    const track = projectRef.current.celAnimation.tracks[0];
    const sourceId = selectedCelDrawingId || currentCelDrawing?.id;
    if (!track || track.locked || !sourceId) return;

    const newDrawingId = crypto.randomUUID();
    const exposureId = crypto.randomUUID();
    const frameCount = Math.max(
      1,
      Math.ceil(projectRef.current.duration * projectRef.current.fps)
    );
    const startFrame = Math.max(0, Math.min(frameCount - 1, currentCelFrame));
    const duration = Math.max(1, Math.min(celHoldFrames, frameCount - startFrame));

    updateProject(current => {
      const firstTrack = current.celAnimation.tracks[0];
      if (!firstTrack || firstTrack.locked) return current;
      let nextTrack = duplicateCelDrawing(firstTrack, sourceId, newDrawingId);
      nextTrack = placeCelExposure(
        nextTrack,
        {
          id: exposureId,
          startFrame,
          duration,
          drawingId: newDrawingId
        },
        frameCount,
        () => crypto.randomUUID()
      );
      return {
        ...current,
        production: setDrawingProduction(
          current.production,
          createDrawingProduction(newDrawingId)
        ),
        celAnimation: {
          ...current.celAnimation,
          tracks: current.celAnimation.tracks.map((item, index) =>
            index === 0 ? nextTrack : item
          )
        }
      };
    });

    setSelectedCelDrawingId(newDrawingId);
    setCelDrawingMode(true);
    setPlaying(false);
    seek(startFrame / projectRef.current.fps);
    setSaveStatus("Cel drawing duplicated");
  }

  function createSmearFrame() {
    const track = projectRef.current.celAnimation.tracks[0];
    const sourceId = inbetweenSourceExposure?.drawingId;
    const targetId = smearTarget?.drawing.id;
    const frame = smearInsertionFrame;

    if (
      !track ||
      track.locked ||
      !sourceId ||
      !targetId ||
      frame === null ||
      !smearTarget
    ) {
      setSaveStatus("Choose a later drawing with a free frame between the two poses");
      return;
    }

    const source = track.drawings.find(drawing => drawing.id === sourceId);
    const target = track.drawings.find(drawing => drawing.id === targetId);

    if (!source || !target) {
      setSaveStatus("The selected source or target drawing is unavailable");
      return;
    }

    const shapes = buildSmearShapes(
      source.shapes,
      target.shapes,
      smearStrength,
      () => crypto.randomUUID()
    );

    if (shapes.length === 0) {
      setSaveStatus("No shape movement was found between the selected drawings");
      return;
    }

    const drawingId = crypto.randomUUID();
    const exposureId = crypto.randomUUID();
    const record = createSmearFrameRecord(
      crypto.randomUUID(),
      drawingId,
      source.id,
      target.id,
      frame,
      smearStrength
    );

    if (!record) {
      setSaveStatus("Could not create smear frame metadata");
      return;
    }

    const drawing = createCelDrawing(
      drawingId,
      `Smear · ${source.name} → ${target.name}`,
      shapes
    );

    const drawingProduction = {
      ...createDrawingProduction(drawingId),
      stage: "douga" as const,
      poseRole: "in-between" as const,
      notes: `Generated smear frame between ${source.name} and ${target.name}`
    };

    updateProject(current => {
      const firstTrack = current.celAnimation.tracks[0];
      if (!firstTrack || firstTrack.locked) return current;

      let nextTrack = setCelDrawing(firstTrack, drawing);
      nextTrack = placeCelExposure(
        nextTrack,
        { id: exposureId, startFrame: frame, duration: 1, drawingId },
        Math.max(1, Math.ceil(current.duration * current.fps)),
        () => crypto.randomUUID()
      );

      if (!nextTrack.exposures.some(exposure => exposure.id === exposureId)) {
        return current;
      }

      return {
        ...current,
        smearFrames: addSmearFrameRecord(current.smearFrames, record),
        production: setDrawingProduction(current.production, drawingProduction),
        celAnimation: {
          ...current.celAnimation,
          tracks: current.celAnimation.tracks.map((item, index) =>
            index === 0 ? nextTrack : item
          )
        }
      };
    });

    setSelectedCelDrawingId(drawingId);
    setSmearTargetDrawingId("");
    setCelColorMode(false);
    setCelBucketMode(false);
    setCelColorDraft([]);
    setCelColorDraftDrawingId("");
    setCelDrawingMode(true);
    setTimelineMode("cels");
    setPlaying(false);
    seek(frame / projectRef.current.fps);
    setSaveStatus("Editable smear frame created");
  }

  function createSecondKeyRevision() {
    const current = projectRef.current;
    const track = current.celAnimation.tracks[0];
    const sourceId = productionDrawing?.id;
    const source = track?.drawings.find(item => item.id === sourceId);

    if (!track || track.locked || !source || nextRevisionStartFrame === null) {
      setSaveStatus("Select a drawing with an available frame for its second-key revision");
      return;
    }

    const revisionId = crypto.randomUUID();
    const frameCount = Math.max(1, Math.ceil(current.duration * current.fps));
    const metadata = createSecondKeyDrawingProduction(
      current.production,
      source.id,
      revisionId
    );

    if (!metadata) {
      setSaveStatus("Could not create second-key lineage for this drawing");
      return;
    }

    let nextTrack = duplicateCelDrawing(track, source.id, revisionId);
    if (nextTrack === track) {
      setSaveStatus("Could not duplicate the source drawing");
      return;
    }

    nextTrack = setCelDrawing(nextTrack, createCelDrawing(
      revisionId,
      `${source.name} · Second Key`,
      source.shapes
    ));

    const exposedTrack = placeCelExposure(
      nextTrack,
      {
        id: crypto.randomUUID(),
        startFrame: nextRevisionStartFrame,
        duration: 1,
        drawingId: revisionId
      },
      frameCount,
      () => crypto.randomUUID()
    );

    if (exposedTrack === nextTrack) {
      setSaveStatus("Could not place the second-key exposure");
      return;
    }

    let nextProduction = setDrawingProduction(
      current.production,
      metadata
    );

    if (selectedStoryboardShotId) {
      nextProduction = linkDrawingToStoryboardShot(
        nextProduction,
        selectedStoryboardShotId,
        revisionId
      );
    }

    updateProject(snapshot => {
      const firstTrack = snapshot.celAnimation.tracks[0];
      if (!firstTrack || firstTrack.id !== track.id) return snapshot;

      return {
        ...snapshot,
        production: nextProduction,
        celAnimation: {
          ...snapshot.celAnimation,
          tracks: snapshot.celAnimation.tracks.map((item, index) =>
            index === 0 ? exposedTrack : item
          )
        }
      };
    });

    setSelectedCelDrawingId(revisionId);
    setTimelineMode("cels");
    setProductionView(false);
    setCelDrawingMode(true);
    setPlaying(false);
    seek(nextRevisionStartFrame / current.fps);
    setSaveStatus("Independent second-key revision created; original Genga preserved");
  }

  function createCleanupDrawing() {
    const current = projectRef.current;
    const track = current.celAnimation.tracks[0];
    const sourceId = productionDrawing?.id;
    const source = track?.drawings.find(item => item.id === sourceId);

    if (!track || track.locked || !source || nextRevisionStartFrame === null) {
      setSaveStatus("Select a drawing with an available frame for its cleanup pass");
      return;
    }

    const cleanupId = crypto.randomUUID();
    const frameCount = Math.max(1, Math.ceil(current.duration * current.fps));
    const metadata = createCleanupDrawingProduction(
      current.production,
      source.id,
      cleanupId
    );

    if (!metadata) {
      setSaveStatus("Could not create cleanup lineage for this drawing");
      return;
    }

    let nextTrack = duplicateCelDrawing(track, source.id, cleanupId);
    if (nextTrack === track) {
      setSaveStatus("Could not duplicate the source drawing for cleanup");
      return;
    }

    nextTrack = setCelDrawing(nextTrack, createCelDrawing(
      cleanupId,
      `${source.name} · Cleanup`,
      source.shapes
    ));

    const exposedTrack = placeCelExposure(
      nextTrack,
      {
        id: crypto.randomUUID(),
        startFrame: nextRevisionStartFrame,
        duration: 1,
        drawingId: cleanupId
      },
      frameCount,
      () => crypto.randomUUID()
    );

    if (exposedTrack === nextTrack) {
      setSaveStatus("Could not place the cleanup exposure");
      return;
    }

    let nextProduction = setDrawingProduction(
      current.production,
      metadata
    );

    if (selectedStoryboardShotId) {
      nextProduction = linkDrawingToStoryboardShot(
        nextProduction,
        selectedStoryboardShotId,
        cleanupId
      );
    }

    updateProject(snapshot => {
      const firstTrack = snapshot.celAnimation.tracks[0];
      if (!firstTrack || firstTrack.id !== track.id) return snapshot;

      return {
        ...snapshot,
        production: nextProduction,
        celAnimation: {
          ...snapshot.celAnimation,
          tracks: snapshot.celAnimation.tracks.map((item, index) =>
            index === 0 ? exposedTrack : item
          )
        }
      };
    });

    setSelectedCelDrawingId(cleanupId);
    setTimelineMode("cels");
    setProductionView(false);
    setCelDrawingMode(true);
    setPlaying(false);
    seek(nextRevisionStartFrame / current.fps);
    setSaveStatus("Independent cleanup drawing created; source artwork preserved");
  }

  function exposeSelectedCelDrawing() {
    const track = projectRef.current.celAnimation.tracks[0];
    const drawingId = selectedCelDrawingId || currentCelDrawing?.id;
    if (!track || track.locked || !drawingId) return;

    const frameCount = Math.max(
      1,
      Math.ceil(projectRef.current.duration * projectRef.current.fps)
    );
    const startFrame = Math.max(0, Math.min(frameCount - 1, currentCelFrame));
    const duration = Math.max(1, Math.min(celHoldFrames, frameCount - startFrame));

    updateProject(current => {
      const firstTrack = current.celAnimation.tracks[0];
      if (!firstTrack || firstTrack.locked) return current;
      const nextTrack = placeCelExposure(
        firstTrack,
        {
          id: crypto.randomUUID(),
          startFrame,
          duration,
          drawingId
        },
        frameCount,
        () => crypto.randomUUID()
      );
      return {
        ...current,
        celAnimation: {
          ...current.celAnimation,
          tracks: current.celAnimation.tracks.map((item, index) =>
            index === 0 ? nextTrack : item
          )
        }
      };
    });

    setCelDrawingMode(true);
    setPlaying(false);
    seek(startFrame / projectRef.current.fps);
    setSaveStatus("Drawing exposed on the timeline");
  }

  function deleteSelectedCelDrawing() {
    const track = projectRef.current.celAnimation.tracks[0];
    const drawingId = selectedCelDrawingId || currentCelDrawing?.id;
    if (!track || track.locked || !drawingId) return;

    setInbetweenPreviewPosition(0);

    const drawingIndex = track.drawings.findIndex(
      drawing => drawing.id === drawingId
    );
    const nextSelectedDrawing =
      track.drawings[drawingIndex + 1] ??
      track.drawings[drawingIndex - 1] ??
      null;

    updateProject(current => {
      const firstTrack = current.celAnimation.tracks[0];
      if (!firstTrack || firstTrack.locked) return current;
      const nextTrack = removeCelDrawing(firstTrack, drawingId);
      return {
        ...current,
        production: removeDrawingProduction(current.production, drawingId),
        celAnimation: {
          ...current.celAnimation,
          tracks: current.celAnimation.tracks.map((item, index) =>
            index === 0 ? nextTrack : item
          )
        }
      };
    });

    setSelectedCelDrawingId(nextSelectedDrawing?.id ?? "");
    setCelDrawingMode(false);
    setSaveStatus("Drawing deleted; its exposures are now blank");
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

    const time = playheadRef.current;

    updateProject(current => ({
      ...current,
      objects: current.objects.map(object => {
        if (object.id !== selectedId) return object;

        const deformation = getObjectSquashStretchAtTime(object, time);
        const updated = upsertAnimationKeyframe(object, time);

        return {
          ...updated,
          keyframes: updated.keyframes.map(frame =>
            Math.abs(frame.time - time) <= 0.001
              ? { ...frame, squashStretch: deformation }
              : frame
          )
        };
      })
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

  function collectCelPointerPoints(
    event: ReactPointerEvent<SVGSVGElement>
  ): Point[] {
    const nativeEvents = getCoalescedPointerEvents(event.nativeEvent);
    const currentProject = projectRef.current;

    return nativeEvents.map(pointer => {
      const documentPoint = pointFromClient(pointer.clientX, pointer.clientY);
      const drawingPoint = {
        x: documentPoint.x * DRAWING_CANVAS_WIDTH / currentProject.width,
        y: documentPoint.y * DRAWING_CANVAS_HEIGHT / currentProject.height
      };
      return createStylusPoint(drawingPoint, pointer).point;
    });
  }

  function updateSelectedSkinPointWeight(boneId: string, percentage: number) {
    const selection = selectedSkinPointKey;
    const rigId = selectedRig?.id;
    if (!selection || !rigId || !Number.isFinite(percentage)) return;

    const current = projectRef.current;
    const track = current.celAnimation.tracks[0];
    const drawing = track?.drawings.find(
      item => item.id === selection.drawingId
    );
    const rig = current.rigs.rigs.find(item => item.id === rigId);

    if (!track || track.locked || !drawing || !rig) return;

    const shape = drawing.shapes.find(
      item => item.id === selection.shapeId && item.type === "freehand"
    );
    if (
      !shape ||
      (shape.skinRigId && shape.skinRigId !== rig.id) ||
      !shape.points?.[selection.pointIndex]
    ) {
      setSaveStatus("The selected point is no longer available for this rig");
      return;
    }

    const point = shape.points[selection.pointIndex];
    const validBoneIds = rig.bones.map(bone => bone.id);
    const nextWeights = setPointSkinBoneWeight(
      point.skinWeights ?? [],
      boneId,
      Math.max(0, Math.min(100, percentage)) / 100,
      validBoneIds
    );

    const sameWeights =
      (point.skinWeights?.length ?? 0) === nextWeights.length &&
      nextWeights.every((item, index) =>
        item.boneId === point.skinWeights?.[index]?.boneId &&
        Math.abs(item.weight - (point.skinWeights?.[index]?.weight ?? 0)) < 0.000001
      );

    if (sameWeights) return;

    const points = shape.points.map((item, index) =>
      index === selection.pointIndex
        ? {
            ...item,
            skinWeights: nextWeights,
            skinBindX: Number.isFinite(item.skinBindX) ? item.skinBindX : item.x,
            skinBindY: Number.isFinite(item.skinBindY) ? item.skinBindY : item.y
          }
        : item
    );
    const shapes = drawing.shapes.map(item =>
      item.id === shape.id
        ? { ...item, skinRigId: rig.id, points }
        : item
    );
    const nextTrack = setCelDrawing(track, { ...drawing, shapes });

    updateProject(snapshot => ({
      ...snapshot,
      celAnimation: {
        ...snapshot.celAnimation,
        tracks: snapshot.celAnimation.tracks.map(item =>
          item.id === track.id ? nextTrack : item
        )
      }
    }));

    const bone = rig.bones.find(item => item.id === boneId);
    setSaveStatus(
      `Set ${bone?.name ?? "bone"} influence to ${Math.round(percentage * 10) / 10}%`
    );
  }

  function updateSelectedBezierPointPosition(
    axis: "x" | "y",
    percentage: number
  ) {
    const selection = selectedSkinPointKey;
    const rigId = selectedRig?.id;

    if (!selection || !rigId || !Number.isFinite(percentage)) return;

    const current = projectRef.current;
    const track = current.celAnimation.tracks[0];
    const drawing = track?.drawings.find(
      item => item.id === selection.drawingId
    );
    const rig = current.rigs.rigs.find(item => item.id === rigId);

    if (!track || track.locked || !drawing || !rig) return;

    const shape = drawing.shapes.find(
      item => item.id === selection.shapeId && item.type === "freehand"
    );

    if (
      !shape ||
      shape.pointGeometry !== "bezier" ||
      (shape.skinRigId && shape.skinRigId !== rig.id) ||
      !shape.points?.[selection.pointIndex]
    ) {
      setSaveStatus("Select a Bézier control point assigned to this rig");
      return;
    }

    const point = shape.points[selection.pointIndex];
    const nextValue = Math.max(-200, Math.min(300, percentage)) / 100;

    if (Math.abs(point[axis] - nextValue) < 0.000001) return;

    const updatedPoint = {
      ...point,
      x: axis === "x" ? nextValue : point.x,
      y: axis === "y" ? nextValue : point.y,
      skinBindX: axis === "x"
        ? nextValue
        : Number.isFinite(point.skinBindX)
          ? point.skinBindX!
          : point.x,
      skinBindY: axis === "y"
        ? nextValue
        : Number.isFinite(point.skinBindY)
          ? point.skinBindY!
          : point.y
    };

    const points = shape.points.map((item, index) =>
      index === selection.pointIndex ? updatedPoint : item
    );
    const shapes = drawing.shapes.map(item =>
      item.id === shape.id
        ? { ...item, skinRigId: rig.id, points }
        : item
    );
    const nextTrack = setCelDrawing(track, { ...drawing, shapes });

    updateProject(snapshot => ({
      ...snapshot,
      celAnimation: {
        ...snapshot.celAnimation,
        tracks: snapshot.celAnimation.tracks.map(item =>
          item.id === track.id ? nextTrack : item
        )
      }
    }));

    setSaveStatus(
      `Updated Bézier control point ${axis.toUpperCase()} position`
    );
  }

  function applySkinWeightPaintAt(clientX: number, clientY: number) {
    const gesture = skinWeightGestureRef.current;
    if (!gesture) return;

    const current = projectRef.current;
    const track = current.celAnimation.tracks[0];
    const drawing = track?.drawings.find(
      item => item.id === gesture.drawingId
    );
    const rig = current.rigs.rigs.find(
      item => item.id === gesture.rigId
    );

    if (!track || track.locked || !drawing || !rig) return;

    const documentPoint = pointFromClient(clientX, clientY);
    const scaleX = current.width / DRAWING_CANVAS_WIDTH;
    const scaleY = current.height / DRAWING_CANVAS_HEIGHT;
    const radiusX = Math.max(0.01, gesture.radius * scaleX);
    const radiusY = Math.max(0.01, gesture.radius * scaleY);
    const skinning = rigSkinningById.get(rig.id);
    const validBoneIds = rig.bones.map(bone => bone.id);
    let changedPoints = 0;

    const sameWeights = (
      left: readonly { boneId: string; weight: number }[],
      right: readonly { boneId: string; weight: number }[]
    ) => left.length === right.length && left.every((item, index) =>
      item.boneId === right[index].boneId &&
      Math.abs(item.weight - right[index].weight) < 0.000001
    );

    const shapes = drawing.shapes.map(shape => {
      if (
        shape.type !== "freehand" ||
        !shape.points?.length ||
        (shape.skinRigId && shape.skinRigId !== rig.id)
      ) {
        return shape;
      }

      const width = Math.max(0.01, shape.width);
      const height = Math.max(0.01, shape.height);
      const centerX = width / 2;
      const centerY = height / 2;
      const angle = (shape.rotation ?? 0) * Math.PI / 180;
      const cosine = Math.cos(angle);
      const sine = Math.sin(angle);
      let shapeChanged = false;

      const points = shape.points.map(point => {
        const bindX = Number.isFinite(point.skinBindX)
          ? point.skinBindX!
          : point.x;
        const bindY = Number.isFinite(point.skinBindY)
          ? point.skinBindY!
          : point.y;

        const offsetX = bindX * width - centerX;
        const offsetY = bindY * height - centerY;
        const designX = shape.x + centerX +
          cosine * offsetX - sine * offsetY;
        const designY = shape.y + centerY +
          sine * offsetX + cosine * offsetY;

        let canvasPoint = {
          x: designX * scaleX,
          y: designY * scaleY
        };

        const existingWeights = shape.skinRigId === rig.id
          ? point.skinWeights ?? []
          : [];

        if (
          skinning &&
          existingWeights.length > 0
        ) {
          canvasPoint = deformPointWithBoneWeights(
            canvasPoint,
            existingWeights,
            skinning.restBones,
            skinning.posedBones
          );
        }

        const normalizedDistance = Math.hypot(
          (canvasPoint.x - documentPoint.x) / radiusX,
          (canvasPoint.y - documentPoint.y) / radiusY
        );

        if (normalizedDistance >= 1) return point;

        const amount = gesture.strength *
          Math.max(0, 1 - normalizedDistance);

        const nextWeights = paintPointSkinWeight(
          existingWeights,
          gesture.boneId,
          amount,
          gesture.operation,
          validBoneIds
        );

        if (sameWeights(existingWeights, nextWeights)) return point;

        changedPoints++;
        shapeChanged = true;

        return {
          ...point,
          skinWeights: nextWeights,
          skinBindX: bindX,
          skinBindY: bindY
        };
      });

      return shapeChanged
        ? { ...shape, skinRigId: rig.id, points }
        : shape;
    });

    if (changedPoints === 0) return;

    if (!gesture.historyRecorded) {
      rememberHistory();
      gesture.historyRecorded = true;
    }

    const nextTrack = setCelDrawing(track, {
      ...drawing,
      shapes
    });

    updateProject(snapshot => ({
      ...snapshot,
      celAnimation: {
        ...snapshot.celAnimation,
        tracks: snapshot.celAnimation.tracks.map(item =>
          item.id === track.id ? nextTrack : item
        )
      }
    }), false);

    const bone = rig.bones.find(item => item.id === gesture.boneId);
    setSaveStatus(
      `${gesture.operation === "add" ? "Added" : "Removed"} ${bone?.name ?? "bone"} influence · ${changedPoints} points`
    );
  }

  function smoothSelectedCelWeights() {
    const current = projectRef.current;
    const track = current.celAnimation.tracks[0];
    const drawingId = selectedCelDrawingId ||
      getCelDrawingAtFrame(track, currentCelFrame)?.id;
    const rig = current.rigs.rigs.find(
      item => item.id === selectedRig?.id
    );
    const drawing = track?.drawings.find(item => item.id === drawingId);

    if (!track || track.locked || !drawing || !rig) {
      setSaveStatus("Select an unlocked cel and a character rig first");
      return;
    }

    const validBoneIds = rig.bones.map(bone => bone.id);
    let smoothedCount = 0;

    const sameWeights = (
      left: readonly { boneId: string; weight: number }[],
      right: readonly { boneId: string; weight: number }[]
    ) => left.length === right.length && left.every((item, index) =>
      item.boneId === right[index].boneId &&
      Math.abs(item.weight - right[index].weight) < 0.000001
    );

    const shapes = drawing.shapes.map(shape => {
      if (
        shape.type !== "freehand" ||
        shape.skinRigId !== rig.id ||
        !shape.points?.length
      ) {
        return shape;
      }

      const points = shape.points.map((point, index) => {
        const isClosedPolygon = shape.pointGeometry === "polygon";
        const neighbors = [
          shape.points![index - 1] ??
            (isClosedPolygon ? shape.points![shape.points!.length - 1] : undefined),
          shape.points![index + 1] ??
            (isClosedPolygon ? shape.points![0] : undefined)
        ].filter((neighbor): neighbor is Point => Boolean(neighbor))
          .map(neighbor => neighbor.skinWeights ?? []);

        const nextWeights = smoothPointSkinWeights(
          point.skinWeights ?? [],
          neighbors,
          skinWeightBrushStrength,
          validBoneIds
        );

        if (sameWeights(point.skinWeights ?? [], nextWeights)) {
          return point;
        }

        smoothedCount++;
        return { ...point, skinWeights: nextWeights };
      });

      return { ...shape, points };
    });

    if (smoothedCount === 0) {
      setSaveStatus("No neighboring weights needed smoothing");
      return;
    }

    const nextTrack = setCelDrawing(track, {
      ...drawing,
      shapes
    });

    updateProject(snapshot => ({
      ...snapshot,
      celAnimation: {
        ...snapshot.celAnimation,
        tracks: snapshot.celAnimation.tracks.map(item =>
          item.id === track.id ? nextTrack : item
        )
      }
    }));

    setSaveStatus(`Smoothed weights on ${smoothedCount} points`);
  }

  function addSelectedRigMirrorPair() {
    if (!selectedRig || !mirrorLeftBoneId || !mirrorRightBoneId) return;

    if (mirrorLeftBoneId === mirrorRightBoneId) {
      setSaveStatus("Choose two different bones for a mirror pair");
      return;
    }

    const existing = selectedRig.mirrorBonePairs ?? [];
    const updated = setRigBoneMirrorPairs(selectedRig, [
      ...existing,
      {
        leftBoneId: mirrorLeftBoneId,
        rightBoneId: mirrorRightBoneId
      }
    ]);

    if (updated.mirrorBonePairs?.length !== existing.length + 1) {
      setSaveStatus("A bone can only belong to one mirror pair");
      return;
    }

    updateProject(current => ({
      ...current,
      rigs: {
        ...current.rigs,
        rigs: current.rigs.rigs.map(rig =>
          rig.id === selectedRig.id ? updated : rig
        )
      }
    }));

    setMirrorLeftBoneId("");
    setMirrorRightBoneId("");
    setSaveStatus("Bone mirror pair added");
  }

  function removeSelectedRigMirrorPair(
    leftBoneId: string,
    rightBoneId: string
  ) {
    if (!selectedRig) return;

    const pairs = (selectedRig.mirrorBonePairs ?? []).filter(pair =>
      pair.leftBoneId !== leftBoneId ||
      pair.rightBoneId !== rightBoneId
    );
    const updated = setRigBoneMirrorPairs(selectedRig, pairs);

    updateProject(current => ({
      ...current,
      rigs: {
        ...current.rigs,
        rigs: current.rigs.rigs.map(rig =>
          rig.id === selectedRig.id ? updated : rig
        )
      }
    }));

    setSaveStatus("Bone mirror pair removed");
  }

  function mirrorSelectedCelWeights() {
    const current = projectRef.current;
    const track = current.celAnimation.tracks[0];
    const drawingId = selectedCelDrawingId ||
      getCelDrawingAtFrame(track, currentCelFrame)?.id;
    const drawing = track?.drawings.find(item => item.id === drawingId);
    const rig = current.rigs.rigs.find(
      item => item.id === selectedRig?.id
    );

    if (!track || track.locked || !drawing || !rig) {
      setSaveStatus("Select an unlocked cel and a character rig first");
      return;
    }

    const pairs = rig.mirrorBonePairs ?? [];
    if (pairs.length === 0) {
      setSaveStatus("Configure at least one left/right bone mirror pair first");
      return;
    }

    const mirrorMap: Record<string, string> = {};
    for (const pair of pairs) {
      mirrorMap[pair.leftBoneId] = pair.rightBoneId;
      mirrorMap[pair.rightBoneId] = pair.leftBoneId;
    }

    const validBoneIds = rig.bones.map(bone => bone.id);
    let changedPoints = 0;

    const shapes = drawing.shapes.map(shape => {
      if (
        shape.type !== "freehand" ||
        shape.skinRigId !== rig.id ||
        !shape.points?.length
      ) {
        return shape;
      }

      let shapeChanged = false;
      const points = shape.points.map(point => {
        const existing = point.skinWeights ?? [];
        if (existing.length === 0) return point;

        const mirrored = mirrorPointSkinWeights(
          existing,
          mirrorMap,
          validBoneIds
        );

        if (sameSkinWeightList(existing, mirrored)) return point;

        changedPoints++;
        shapeChanged = true;
        return { ...point, skinWeights: mirrored };
      });

      return shapeChanged ? { ...shape, points } : shape;
    });

    if (changedPoints === 0) {
      setSaveStatus(
        "Selected cel weights already match the configured mirror pairs"
      );
      return;
    }

    const nextTrack = setCelDrawing(track, { ...drawing, shapes });
    updateProject(snapshot => ({
      ...snapshot,
      celAnimation: {
        ...snapshot.celAnimation,
        tracks: snapshot.celAnimation.tracks.map(item =>
          item.id === track.id ? nextTrack : item
        )
      }
    }));

    setSaveStatus(`Mirrored weights on ${changedPoints} points`);
  }

  function transferSelectedCelWeights() {
    const current = projectRef.current;
    const track = current.celAnimation.tracks[0];
    const targetDrawingId = selectedCelDrawingId ||
      getCelDrawingAtFrame(track, currentCelFrame)?.id;
    const targetDrawing = track?.drawings.find(
      item => item.id === targetDrawingId
    );
    const sourceDrawing = track?.drawings.find(
      item => item.id === weightTransferSourceDrawingId
    );
    const targetRig = current.rigs.rigs.find(
      item => item.id === selectedRig?.id
    );
    const sourceRigId = weightTransferSourceRigId || selectedRig?.id || "";
    const sourceRig = current.rigs.rigs.find(
      item => item.id === sourceRigId
    );

    if (
      !track ||
      track.locked ||
      !targetDrawing ||
      !sourceDrawing ||
      !sourceRig ||
      !targetRig
    ) {
      setSaveStatus("Choose source and target rigs, a source cel and an unlocked target cel");
      return;
    }

    const sourceToTargetBoneMap = resolveWeightTransferBoneMap(
      sourceRig,
      targetRig,
      weightTransferBoneMap
    );
    const validTargetBoneIds = targetRig.bones.map(bone => bone.id);
    const preview = getWeightTransferPreviewSummary(
      sourceDrawing.shapes,
      targetDrawing.shapes,
      sourceRig.id,
      targetRig.id,
      sourceToTargetBoneMap,
      validTargetBoneIds
    );

    if (preview.points === 0) {
      setSaveStatus("No compatible weighted points or mapped bones found");
      return;
    }

    const sourceShapes = sourceDrawing.shapes.filter(
      shape => shape.type === "freehand" && Boolean(shape.points?.length)
    );

    let sourceShapeIndex = 0;
    let transferredPoints = 0;

    const shapes = targetDrawing.shapes.map(targetShape => {
      if (
        targetShape.type !== "freehand" ||
        !targetShape.points?.length
      ) {
        return targetShape;
      }

      const sourceShape = sourceShapes[sourceShapeIndex++];

      if (
        !sourceShape ||
        sourceShape.skinRigId !== sourceRig.id ||
        (targetShape.skinRigId && targetShape.skinRigId !== targetRig.id) ||
        (sourceShape.pointGeometry ?? "stroke") !==
          (targetShape.pointGeometry ?? "stroke") ||
        sourceShape.points!.length !== targetShape.points.length
      ) {
        return targetShape;
      }

      let shapeChanged = false;

      const points = targetShape.points.map((targetPoint, pointIndex) => {
        const sourcePoint = sourceShape.points![pointIndex];
        if ((sourcePoint.skinWeights?.length ?? 0) === 0) {
          return targetPoint;
        }

        const nextWeights = transferPointSkinWeights(
          sourcePoint.skinWeights,
          sourceToTargetBoneMap,
          validTargetBoneIds
        );

        if (nextWeights.length === 0) return targetPoint;

        const existing = targetPoint.skinWeights ?? [];
        if (
          sameSkinWeightList(existing, nextWeights) &&
          targetShape.skinRigId === targetRig.id
        ) {
          return targetPoint;
        }

        transferredPoints++;
        shapeChanged = true;

        return {
          ...targetPoint,
          skinWeights: nextWeights,
          skinBindX: Number.isFinite(targetPoint.skinBindX)
            ? targetPoint.skinBindX!
            : targetPoint.x,
          skinBindY: Number.isFinite(targetPoint.skinBindY)
            ? targetPoint.skinBindY!
            : targetPoint.y
        };
      });

      return shapeChanged
        ? { ...targetShape, skinRigId: targetRig.id, points }
        : targetShape;
    });

    if (transferredPoints === 0) {
      setSaveStatus("Target cel already has the mapped source weights");
      return;
    }

    const nextTrack = setCelDrawing(track, {
      ...targetDrawing,
      shapes
    });

    updateProject(snapshot => ({
      ...snapshot,
      celAnimation: {
        ...snapshot.celAnimation,
        tracks: snapshot.celAnimation.tracks.map(item =>
          item.id === track.id ? nextTrack : item
        )
      }
    }));

    setSaveStatus(
      `Transferred weights to ${transferredPoints} points from ${sourceDrawing.name} (${sourceRig.name} → ${targetRig.name})`
    );
  }

  function addStoryboardShot() {
    const current = projectRef.current;
    const frameCount = Math.max(1, Math.ceil(current.duration * current.fps));
    const startFrame = Math.max(0, Math.min(frameCount - 1, currentCelFrame));
    const duration = Math.min(24, frameCount - startFrame);
    const shot = createStoryboardShot(
      crypto.randomUUID(),
      `Shot ${current.production.storyboard.length + 1}`,
      startFrame,
      duration
    );

    updateProject(snapshot => ({
      ...snapshot,
      production: setStoryboardShot(snapshot.production, shot, frameCount)
    }));

    setSelectedStoryboardShotId(shot.id);
    setTimelineMode("cels");
    setProductionView(true);
    setCelDrawingMode(false);
    setSaveStatus("Storyboard shot created");
  }

  function editStoryboardShot(
    shotId: string,
    patch: Partial<StoryboardShot>
  ) {
    const current = projectRef.current;
    const shot = current.production.storyboard.find(item => item.id === shotId);
    if (!shot) return;

    const frameCount = Math.max(1, Math.ceil(current.duration * current.fps));
    updateProject(snapshot => ({
      ...snapshot,
      production: setStoryboardShot(
        snapshot.production,
        { ...shot, ...patch },
        frameCount
      )
    }));
  }

  function deleteStoryboardShot() {
    if (!selectedStoryboardShotId) return;

    updateProject(current => ({
      ...current,
      production: removeStoryboardShot(current.production, selectedStoryboardShotId)
    }));

    setSelectedStoryboardShotId("");
    setSaveStatus("Storyboard shot deleted");
  }

  function linkCurrentDrawingToShot() {
    const drawing = selectedCelDrawing || currentCelDrawing;
    if (!drawing || !selectedStoryboardShotId) return;

    updateProject(current => ({
      ...current,
      production: linkDrawingToStoryboardShot(
        current.production,
        selectedStoryboardShotId,
        drawing.id
      )
    }));
    setSaveStatus("Drawing linked to storyboard shot");
  }

  function updateSelectedDrawingProduction(
    patch: Partial<DrawingProduction>
  ) {
    const drawing = selectedCelDrawing || currentCelDrawing;
    if (!drawing) return;

    updateProject(current => {
      const existing = getDrawingProduction(current.production, drawing.id);
      return {
        ...current,
        production: setDrawingProduction(current.production, {
          ...existing,
          ...patch,
          drawingId: drawing.id
        })
      };
    });
  }

  function generateInbetweenDrawings() {
    const current = projectRef.current;
    const track = current.celAnimation.tracks[0];
    const sourceDrawing = productionDrawing
      ? track?.drawings.find(item => item.id === productionDrawing.id)
      : null;
    const targetDrawing = inbetweenTarget
      ? track?.drawings.find(item => item.id === inbetweenTarget.drawing.id)
      : null;
    const shot = current.production.storyboard.find(
      item => item.id === selectedStoryboardShotId
    );

    if (
      !track ||
      track.locked ||
      !sourceDrawing ||
      !targetDrawing ||
      !inbetweenSourceExposure ||
      !inbetweenTarget ||
      !shot
    ) {
      setSaveStatus("Select two exposed key poses and a storyboard shot");
      return;
    }

    if (inbetweenPlannedFrames.length === 0) {
      setSaveStatus("No free frames are available between these key poses in this shot");
      return;
    }

    const frameCount = Math.max(1, Math.ceil(current.duration * current.fps));
    const sourceProduction = getDrawingProduction(
      current.production,
      sourceDrawing.id
    );
    let nextTrack = track;
    let nextProduction = current.production;
    const generatedDrawings: { id: string; frame: number }[] = [];

    // Keep both key poses and every generated drawing attached to the shot.
    nextProduction = linkDrawingToStoryboardShot(
      nextProduction,
      shot.id,
      sourceDrawing.id
    );
    nextProduction = linkDrawingToStoryboardShot(
      nextProduction,
      shot.id,
      targetDrawing.id
    );

    for (const [index, frame] of inbetweenPlannedFrames.entries()) {
      const drawingId = crypto.randomUUID();
      const sourceFrame = inbetweenSourceExposure.startFrame;
      const targetFrame = inbetweenTarget.exposure.startFrame;
      const progress = targetFrame > sourceFrame
        ? (frame - sourceFrame) / (targetFrame - sourceFrame)
        : (index + 1) / (inbetweenPlannedFrames.length + 1);

      const drawing = interpolateCelDrawing(
        sourceDrawing,
        targetDrawing,
        progress,
        drawingId,
        () => crypto.randomUUID()
      );

      const withDrawing = setCelDrawing(nextTrack, drawing);
      const withExposure = placeCelExposure(
        withDrawing,
        {
          id: crypto.randomUUID(),
          startFrame: frame,
          duration: 1,
          drawingId
        },
        frameCount,
        () => crypto.randomUUID()
      );

      if (withDrawing === nextTrack || withExposure === withDrawing) {
        setSaveStatus("Could not place every in-between exposure; no changes were saved");
        return;
      }

      nextTrack = withExposure;
      nextProduction = setDrawingProduction(nextProduction, {
        ...createDrawingProduction(drawingId),
        stage: "douga",
        poseRole: "in-between",
        notes: `Between ${sourceDrawing.name} and ${targetDrawing.name}. Refine with onion skin.`,
        timingChart: { ...sourceProduction.timingChart }
      });
      nextProduction = linkDrawingToStoryboardShot(
        nextProduction,
        shot.id,
        drawingId
      );
      generatedDrawings.push({ id: drawingId, frame });
    }

    updateProject(snapshot => {
      const firstTrack = snapshot.celAnimation.tracks[0];
      if (!firstTrack || firstTrack.id !== track.id) return snapshot;

      return {
        ...snapshot,
        production: nextProduction,
        celAnimation: {
          ...snapshot.celAnimation,
          tracks: snapshot.celAnimation.tracks.map((item, index) =>
            index === 0 ? nextTrack : item
          )
        }
      };
    });

    setSelectedCelDrawingId(generatedDrawings[0].id);
    setTimelineMode("cels");
    setProductionView(false);
    setCelDrawingMode(false);
    setPlaying(false);
    seek(generatedDrawings[0].frame / current.fps);
    setSaveStatus(
      `${generatedDrawings.length} editable Douga in-between cels generated`
    );
  }

  function addCharacterSheet() {
    const current = projectRef.current;
    const sheet = createCharacterSheet(
      crypto.randomUUID(),
      `Character ${current.characterSheets.sheets.length + 1}`,
      selectedColorPalette?.id ?? null
    );

    updateProject(snapshot => ({
      ...snapshot,
      characterSheets: setCharacterSheet(snapshot.characterSheets, sheet)
    }));

    setSelectedCharacterSheetId(sheet.id);
    setCharacterSheetsView(true);
    setTimelineMode("cels");
    setProductionView(false);
    setSaveStatus("Character sheet added");
  }

  function deleteSelectedCharacterSheet() {
    const current = projectRef.current;
    const sheetId = selectedCharacterSheetId;
    if (!sheetId) return;

    const remaining = current.characterSheets.sheets.filter(
      sheet => sheet.id !== sheetId
    );

    updateProject(snapshot => ({
      ...snapshot,
      characterSheets: removeCharacterSheet(snapshot.characterSheets, sheetId)
    }));

    setSelectedCharacterSheetId(remaining[0]?.id ?? "");
    setSaveStatus("Character sheet removed");
  }

  function updateSelectedCharacterSheet(patch: CharacterSheetPatch) {
    const sheetId = selectedCharacterSheetId;
    if (!sheetId) return;

    updateProject(current => ({
      ...current,
      characterSheets: updateCharacterSheet(
        current.characterSheets,
        sheetId,
        patch
      )
    }), false);
  }

  function editCharacterSheetView(
    viewId: string,
    patch: Partial<CharacterSheetView>
  ) {
    const sheetId = selectedCharacterSheetId;
    if (!sheetId) return;

    updateProject(current => {
      const sheet = current.characterSheets.sheets.find(
        item => item.id === sheetId
      );
      const view = sheet?.views.find(item => item.id === viewId);
      if (!sheet || !view) return current;

      return {
        ...current,
        characterSheets: setCharacterSheetView(
          current.characterSheets,
          sheetId,
          { ...view, ...patch }
        )
      };
    }, false);
  }

  function importCharacterViewReference(viewId: string, file: File | undefined) {
    if (!file) return;

    const supportedTypes = ["image/png", "image/jpeg", "image/webp"];
    if (!supportedTypes.includes(file.type) || file.size > 11 * 1024 * 1024) {
      setSaveStatus("Reference images must be PNG, JPEG or WebP up to 11 MB");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        setSaveStatus("Could not read the character reference image");
        return;
      }

      editCharacterSheetView(viewId, {
        drawingId: null,
        imageData: reader.result
      });
      setSaveStatus("Character reference image imported");
    };
    reader.onerror = () => {
      setSaveStatus("Could not read the character reference image");
    };
    reader.readAsDataURL(file);
  }

  function addCharacterExpression() {
    const sheetId = selectedCharacterSheetId;
    const name = newCharacterExpressionName.trim();
    if (!sheetId || !name) return;

    const expression: CharacterExpressionReference = {
      id: crypto.randomUUID(),
      name,
      drawingId: null,
      imageData: null,
      notes: ""
    };

    updateProject(current => ({
      ...current,
      characterSheets: addCharacterSheetExpression(
        current.characterSheets,
        sheetId,
        expression
      )
    }));

    setNewCharacterExpressionName("");
    setSaveStatus("Character expression added");
  }

  function editCharacterExpression(
    expressionId: string,
    patch: Partial<CharacterExpressionReference>
  ) {
    const sheetId = selectedCharacterSheetId;
    if (!sheetId) return;

    updateProject(current => ({
      ...current,
      characterSheets: updateCharacterSheetExpression(
        current.characterSheets,
        sheetId,
        expressionId,
        patch
      )
    }), false);
  }

  function deleteCharacterExpression(expressionId: string) {
    const sheetId = selectedCharacterSheetId;
    if (!sheetId) return;

    updateProject(current => ({
      ...current,
      characterSheets: removeCharacterSheetExpression(
        current.characterSheets,
        sheetId,
        expressionId
      )
    }));
  }

  function addCharacterReusableAsset() {
    const sheetId = selectedCharacterSheetId;
    const name = newCharacterAssetName.trim();
    if (!sheetId || !name) return;

    const asset: CharacterReusableAsset = {
      id: crypto.randomUUID(),
      name,
      kind: newCharacterAssetKind,
      drawingId: null,
      imageData: null,
      notes: ""
    };

    updateProject(current => ({
      ...current,
      characterSheets: addCharacterSheetAsset(
        current.characterSheets,
        sheetId,
        asset
      )
    }));

    setNewCharacterAssetName("");
    setSaveStatus("Reusable character asset added");
  }

  function editCharacterReusableAsset(
    assetId: string,
    patch: Partial<CharacterReusableAsset>
  ) {
    const sheetId = selectedCharacterSheetId;
    if (!sheetId) return;

    updateProject(current => ({
      ...current,
      characterSheets: updateCharacterSheetAsset(
        current.characterSheets,
        sheetId,
        assetId,
        patch
      )
    }), false);
  }

  function deleteCharacterReusableAsset(assetId: string) {
    const sheetId = selectedCharacterSheetId;
    if (!sheetId) return;

    updateProject(current => ({
      ...current,
      characterSheets: removeCharacterSheetAsset(
        current.characterSheets,
        sheetId,
        assetId
      )
    }));
  }

  function addCharacterPalette() {
    const palette = createCharacterPalette(
      crypto.randomUUID(),
      `Character ${projectRef.current.colorPalettes.length + 1}`
    );

    updateProject(current => ({
      ...current,
      colorPalettes: [...current.colorPalettes, palette]
    }));

    setSelectedPaletteId(palette.id);
    setSelectedSwatchId(palette.swatches[0]?.id ?? "");
    setSaveStatus("Character palette added");
  }

  function addCharacterPaletteSwatch() {
    if (!selectedColorPalette) return;

    const swatch = createPaletteSwatch(
      crypto.randomUUID(),
      `Color ${selectedColorPalette.swatches.length + 1}`,
      "#F59E0B"
    );

    updateProject(current => ({
      ...current,
      colorPalettes: current.colorPalettes.map(palette =>
        palette.id === selectedColorPalette.id
          ? { ...palette, swatches: [...palette.swatches, swatch] }
          : palette
      )
    }));

    setSelectedSwatchId(swatch.id);
    setSaveStatus("Palette swatch added");
  }

  function updateSelectedPaletteName(name: string) {
    if (!selectedColorPalette) return;
    updateProject(current => ({
      ...current,
      colorPalettes: updateCharacterPaletteName(
        current.colorPalettes,
        selectedColorPalette.id,
        name
      )
    }), false);
  }

  function updateSelectedPaletteSwatch(
    patch: Partial<Pick<CharacterPaletteSwatch, "name" | "color">>
  ) {
    if (!selectedColorPalette || !selectedColorSwatch) return;

    updateProject(current => ({
      ...current,
      colorPalettes: updateCharacterPaletteSwatch(
        current.colorPalettes,
        selectedColorPalette.id,
        selectedColorSwatch.id,
        patch
      )
    }), false);
  }

  function updateCurrentCelPaintLayer(
    patch: Partial<Pick<CelPaintLayer, "visible" | "opacity">>
  ) {
    const drawingId = currentCelDrawing?.id;
    if (!drawingId) return;

    updateProject(current => {
      const track = current.celAnimation.tracks[0];
      const drawing = track?.drawings.find(item => item.id === drawingId);
      if (!track || !drawing || track.locked) return current;

      const nextTrack = setCelDrawing(track, {
        ...drawing,
        colorLayer: { ...drawing.colorLayer, ...patch }
      });

      return {
        ...current,
        celAnimation: {
          ...current.celAnimation,
          tracks: current.celAnimation.tracks.map((item, index) =>
            index === 0 ? nextTrack : item
          )
        }
      };
    }, false);
  }

  function removeCurrentCelColorRegion(regionId: string) {
    const drawingId = currentCelDrawing?.id;
    if (!drawingId) return;

    rememberHistory();
    updateProject(current => {
      const track = current.celAnimation.tracks[0];
      const drawing = track?.drawings.find(item => item.id === drawingId);
      if (!track || !drawing || track.locked) return current;

      const nextTrack = setCelDrawing(track, {
        ...drawing,
        colorLayer: {
          ...drawing.colorLayer,
          regions: drawing.colorLayer.regions.filter(
            region => region.id !== regionId
          )
        }
      });

      return {
        ...current,
        celAnimation: {
          ...current.celAnimation,
          tracks: current.celAnimation.tracks.map((item, index) =>
            index === 0 ? nextTrack : item
          )
        }
      };
    }, false);

    setSaveStatus("Color region removed");
  }

  function finishCelColorRegion() {
    const drawingId = celColorDraftDrawingId;
    const points = celColorDraft;
    const swatch = selectedColorSwatch;

    if (!drawingId || !swatch || points.length < 3) {
      setSaveStatus("A color region needs at least three points and a palette swatch");
      return;
    }

    const area = Math.abs(points.reduce((sum, point, index) => {
      const next = points[(index + 1) % points.length];
      return sum + point.x * next.y - next.x * point.y;
    }, 0)) / 2;

    if (area < 1) {
      setSaveStatus("Color region is too small; add points farther apart");
      return;
    }

    const drawing = projectRef.current.celAnimation.tracks[0]
      ?.drawings.find(item => item.id === drawingId);
    if (!drawing) {
      setSaveStatus("The source cel drawing is no longer available");
      return;
    }

    const region: CelColorRegion = {
      id: crypto.randomUUID(),
      name: `${swatch.name} ${drawing.colorLayer.regions.length + 1}`,
      swatchId: swatch.id,
      points: points.map(point => ({ ...point }))
    };

    rememberHistory();
    updateProject(current => {
      const track = current.celAnimation.tracks[0];
      const target = track?.drawings.find(item => item.id === drawingId);
      if (!track || !target || track.locked) return current;

      const nextTrack = setCelDrawing(track, {
        ...target,
        colorLayer: {
          ...target.colorLayer,
          regions: [...target.colorLayer.regions, region]
        }
      });

      return {
        ...current,
        celAnimation: {
          ...current.celAnimation,
          tracks: current.celAnimation.tracks.map((item, index) =>
            index === 0 ? nextTrack : item
          )
        }
      };
    }, false);

    setSelectedColorRegionId(region.id);
    setCelColorDraft([]);
    setCelColorDraftDrawingId("");
    setCelColorMode(false);
    setSaveStatus("Color region added to the separate paint layer");
  }

  async function fillCelColorAtClient(clientX: number, clientY: number) {
    const current = projectRef.current;
    const track = current.celAnimation.tracks[0];
    const drawingId = getCelDrawingAtFrame(track, currentCelFrame)?.id;
    const drawing = track?.drawings.find(item => item.id === drawingId);
    const swatch = selectedColorSwatch;

    if (!track || track.locked || !drawing || !swatch) {
      setSaveStatus("Select an unlocked cel and a palette swatch before filling");
      return;
    }

    const documentPoint = pointFromClient(clientX, clientY);
    const seedX = Math.floor(documentPoint.x * 1200 / current.width);
    const seedY = Math.floor(documentPoint.y * 800 / current.height);

    const lineArtSvg = buildCelDrawingSvg(
      {
        ...drawing,
        colorLayer: { ...drawing.colorLayer, visible: false }
      },
      1200,
      800,
      1,
      []
    );

    const objectUrl = URL.createObjectURL(
      new Blob([lineArtSvg], { type: "image/svg+xml;charset=utf-8" })
    );

    try {
      const image = new Image();
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error("Could not rasterize cel line art."));
        image.src = objectUrl;
      });

      const raster = document.createElement("canvas");
      raster.width = 1200;
      raster.height = 800;
      const rasterContext = raster.getContext("2d", { willReadFrequently: true });
      if (!rasterContext) throw new Error("Could not create the bucket-fill raster.");

      rasterContext.clearRect(0, 0, 1200, 800);
      rasterContext.drawImage(image, 0, 0, 1200, 800);

      const imageData = rasterContext.getImageData(0, 0, 1200, 800);
      const result = floodFillLineArt(
        imageData.data,
        1200,
        800,
        seedX,
        seedY,
        celFillGapTolerance
      );

      if (!result) {
        setSaveStatus(
          "No enclosed region found. Close the outline or increase gap closing."
        );
        return;
      }

      const maskCanvas = document.createElement("canvas");
      maskCanvas.width = result.bounds.width;
      maskCanvas.height = result.bounds.height;

      const maskContext = maskCanvas.getContext("2d");
      if (!maskContext) throw new Error("Could not create the color mask.");

      const maskImage = maskContext.createImageData(
        result.bounds.width,
        result.bounds.height
      );

      for (let y = 0; y < result.bounds.height; y++) {
        for (let x = 0; x < result.bounds.width; x++) {
          const sourceIndex =
            (result.bounds.y + y) * 1200 + result.bounds.x + x;
          if (!result.mask[sourceIndex]) continue;

          const targetIndex = (y * result.bounds.width + x) * 4;
          maskImage.data[targetIndex] = 255;
          maskImage.data[targetIndex + 1] = 255;
          maskImage.data[targetIndex + 2] = 255;
          maskImage.data[targetIndex + 3] = 255;
        }
      }

      maskContext.putImageData(maskImage, 0, 0);
      const maskData = maskCanvas.toDataURL("image/png");

      if (maskData.length > 16000000) {
        setSaveStatus("The filled region is too large to store safely.");
        return;
      }

      const region: CelColorRegion = {
        id: crypto.randomUUID(),
        name: `${swatch.name} ${drawing.colorLayer.regions.length + 1}`,
        swatchId: swatch.id,
        points: [],
        maskData,
        bounds: result.bounds
      };

      rememberHistory();
      updateProject(snapshot => {
        const firstTrack = snapshot.celAnimation.tracks[0];
        const target = firstTrack?.drawings.find(item => item.id === drawing.id);
        if (!firstTrack || !target || firstTrack.locked) return snapshot;

        const nextTrack = setCelDrawing(firstTrack, {
          ...target,
          colorLayer: {
            ...target.colorLayer,
            regions: [...target.colorLayer.regions, region]
          }
        });

        return {
          ...snapshot,
          celAnimation: {
            ...snapshot.celAnimation,
            tracks: snapshot.celAnimation.tracks.map((item, index) =>
              index === 0 ? nextTrack : item
            )
          }
        };
      }, false);

      setSelectedColorRegionId(region.id);
      setCelBucketMode(false);
      setSaveStatus(
        `Bucket fill added ${result.pixelCount.toLocaleString()} pixels as a separate color region`
      );
    } catch (error) {
      setSaveStatus(
        error instanceof Error ? error.message : "Bucket fill failed."
      );
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  function applySelectedSwatchToRegion() {
    const drawingId = currentCelDrawing?.id;
    const regionId = selectedColorRegionId;
    const swatch = selectedColorSwatch;
    if (!drawingId || !regionId || !swatch) return;

    const region = currentCelDrawing?.colorLayer.regions.find(
      item => item.id === regionId
    );
    if (!region) {
      setSaveStatus("Select a color region first");
      return;
    }

    rememberHistory();
    updateProject(current => {
      const track = current.celAnimation.tracks[0];
      const drawing = track?.drawings.find(item => item.id === drawingId);
      if (!track || !drawing || track.locked) return current;

      const nextTrack = setCelDrawing(track, {
        ...drawing,
        colorLayer: {
          ...drawing.colorLayer,
          regions: drawing.colorLayer.regions.map(item =>
            item.id === regionId ? { ...item, swatchId: swatch.id } : item
          )
        }
      });

      return {
        ...current,
        celAnimation: {
          ...current.celAnimation,
          tracks: current.celAnimation.tracks.map((item, index) =>
            index === 0 ? nextTrack : item
          )
        }
      };
    }, false);

    setSaveStatus(`Selected region assigned to ${swatch.name}`);
  }

  function propagateSelectedColorRegion() {
    const track = projectRef.current.celAnimation.tracks[0];
    const drawingId = currentCelDrawing?.id;
    const regionId = selectedColorRegionId;

    if (!track || track.locked || !drawingId || !regionId) {
      setSaveStatus("Select a color region before copying it to other cels");
      return;
    }

    const nextTrack = copyCelColorRegionToDrawings(
      track,
      drawingId,
      regionId,
      track.drawings.map(drawing => drawing.id),
      () => crypto.randomUUID()
    );

    const copiedCount = nextTrack.drawings.reduce((count, drawing) => {
      if (drawing.id === drawingId) return count;
      const before = track.drawings.find(item => item.id === drawing.id);
      return count + Math.max(
        0,
        drawing.colorLayer.regions.length -
          (before?.colorLayer.regions.length ?? 0)
      );
    }, 0);

    if (copiedCount === 0) {
      setSaveStatus("There are no other drawings to receive this color region");
      return;
    }

    rememberHistory();
    updateProject(current => ({
      ...current,
      celAnimation: {
        ...current.celAnimation,
        tracks: current.celAnimation.tracks.map((item, index) =>
          index === 0 ? nextTrack : item
        )
      }
    }), false);

    setSaveStatus(
      `Color region copied to ${copiedCount} other cels. Best results require matching registration.`
    );
  }

  function handleCelPointerDown(event: ReactPointerEvent<SVGSVGElement>) {
    if (
      (!celDrawingMode && !celColorMode && !celBucketMode && !skinWeightPaintMode) ||
      panMode ||
      event.button !== 0
    ) return;

    if (
      skinWeightPaintMode &&
      event.target instanceof Element &&
      event.target.closest("[data-rig-bone], [data-rig-ik-target]")
    ) return;

    if (!currentCelDrawing || !activeCelTrack || activeCelTrack.locked || !activeCelTrack.visible) {
      setSaveStatus("Create or expose a drawing on this frame before drawing");
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    if (skinWeightPaintMode) {
      const drawingId = selectedCelDrawingId || currentCelDrawing.id;

      if (drawingId !== currentCelDrawing.id) {
        setSaveStatus("Select this drawing's exposure on the timeline before painting its weights");
        return;
      }

      if (!selectedRig || !selectedRigBone) {
        setSaveStatus("Select a character rig and bone before painting weights");
        return;
      }

      skinWeightGestureRef.current = {
        pointerId: event.pointerId,
        drawingId,
        rigId: selectedRig.id,
        boneId: selectedRigBone.id,
        operation: skinWeightPaintOperation,
        radius: skinWeightBrushRadius,
        strength: skinWeightBrushStrength,
        historyRecorded: false
      };

      setPlaying(false);
      setSkinWeightCursorPoint(
        pointFromClient(event.clientX, event.clientY)
      );
      applySkinWeightPaintAt(event.clientX, event.clientY);

      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Pointer capture is optional.
      }
      return;
    }

    if (celBucketMode) {
      void fillCelColorAtClient(event.clientX, event.clientY);
      return;
    }

    if (celColorMode) {
      if (
        celColorDraftDrawingId &&
        celColorDraftDrawingId !== currentCelDrawing.id
      ) {
        setSaveStatus("Finish or cancel the current color region before changing drawings");
        return;
      }

      const documentPoint = pointFromClient(event.clientX, event.clientY);
      const point = {
        x: Math.max(0, Math.min(1200,
          documentPoint.x * 1200 / projectRef.current.width)),
        y: Math.max(0, Math.min(800,
          documentPoint.y * 800 / projectRef.current.height))
      };

      setCelColorDraftDrawingId(currentCelDrawing.id);
      setCelColorDraft(current => [...current, point].slice(0, 256));
      setPlaying(false);
      return;
    }

    const points = collectCelPointerPoints(event);
    if (points.length === 0) return;

    rememberHistory();
    setPlaying(false);
    celStrokePointerIdRef.current = event.pointerId;
    celStrokeDrawingIdRef.current = currentCelDrawing.id;
    celStrokeDeviceRef.current =
      event.pointerType === "pen" || event.pointerType === "touch"
        ? event.pointerType
        : "mouse";
    const initialPoints = celDrawingTool === "stroke"
      ? points
      : [points[0]];
    celStrokePointsRef.current = initialPoints;
    setCelStrokeDraft(initialPoints);

    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is optional.
    }
  }

  function handleCelPointerMove(event: ReactPointerEvent<SVGSVGElement>) {
    if (skinWeightPaintMode) {
      setSkinWeightCursorPoint(
        pointFromClient(event.clientX, event.clientY)
      );

      const gesture = skinWeightGestureRef.current;
      if (gesture?.pointerId === event.pointerId) {
        event.preventDefault();
        applySkinWeightPaintAt(event.clientX, event.clientY);
      }
      return;
    }

    if (!celDrawingMode || celStrokePointerIdRef.current !== event.pointerId) {
      return;
    }

    event.preventDefault();
    const incoming = collectCelPointerPoints(event);
    if (incoming.length === 0) return;

    if (celDrawingTool === "line" || celDrawingTool === "bezier") {
      const start = celStrokePointsRef.current[0] ?? incoming[0];
      const end = incoming[incoming.length - 1];
      celStrokePointsRef.current = [start, end];
    } else if (celDrawingTool === "polygon") {
      const collected = [...celStrokePointsRef.current];
      for (const point of incoming) {
        const previous = collected[collected.length - 1];
        if (
          !previous ||
          Math.hypot(point.x - previous.x, point.y - previous.y) >= 3
        ) {
          collected.push(point);
        }
      }
      celStrokePointsRef.current = collected;
    } else {
      celStrokePointsRef.current = [
        ...celStrokePointsRef.current,
        ...incoming
      ];
    }

    setCelStrokeDraft(celStrokePointsRef.current);
  }

  function finishCelPointerStroke(event: ReactPointerEvent<SVGSVGElement>) {
    const weightGesture = skinWeightGestureRef.current;
    if (weightGesture?.pointerId === event.pointerId) {
      event.preventDefault();
      skinWeightGestureRef.current = null;
      return;
    }

    if (celStrokePointerIdRef.current !== event.pointerId) return;

    event.preventDefault();
    const tail = collectCelPointerPoints(event);
    const drawingId = celStrokeDrawingIdRef.current;
    let points: Point[];

    if (celDrawingTool === "line" || celDrawingTool === "bezier") {
      const start = celStrokePointsRef.current[0] ?? tail[0];
      const end = tail[tail.length - 1] ?? start;

      if (start && end && celDrawingTool === "bezier") {
        const dx = end.x - start.x;
        const dy = end.y - start.y;
        const distance = Math.hypot(dx, dy);

        if (distance < 2) {
          points = [];
        } else {
          const normalX = -dy / distance;
          const normalY = dx / distance;
          const handleOffset = distance * 0.18;

          points = [
            start,
            {
              x: start.x + dx / 3 + normalX * handleOffset,
              y: start.y + dy / 3 + normalY * handleOffset
            },
            {
              x: start.x + dx * 2 / 3 + normalX * handleOffset,
              y: start.y + dy * 2 / 3 + normalY * handleOffset
            },
            end
          ];
        }
      } else {
        points = start && end ? [start, end] : [];
      }
    } else if (celDrawingTool === "polygon") {
      points = [...celStrokePointsRef.current];
      for (const point of tail) {
        const previous = points[points.length - 1];
        if (
          !previous ||
          Math.hypot(point.x - previous.x, point.y - previous.y) >= 3
        ) {
          points.push(point);
        }
      }
      if (
        points.length > 3 &&
        Math.hypot(
          points[points.length - 1].x - points[0].x,
          points[points.length - 1].y - points[0].y
        ) < 3
      ) {
        points.pop();
      }
    } else {
      points = [...celStrokePointsRef.current, ...tail];
    }

    celStrokePointerIdRef.current = null;
    celStrokeDrawingIdRef.current = "";
    celStrokePointsRef.current = [];
    setCelStrokeDraft([]);

    if (!drawingId) return;
    if (celDrawingTool === "bezier" && points.length === 0) {
      setSaveStatus("Draw a Bézier curve with distinct endpoints");
      return;
    }
    if (points.length === 0) return;
    if (celDrawingTool === "polygon" && points.length < 3) {
      setSaveStatus("Draw a polygon with at least three corners");
      return;
    }

    const minX = Math.min(...points.map(point => point.x));
    const minY = Math.min(...points.map(point => point.y));
    const maxX = Math.max(...points.map(point => point.x));
    const maxY = Math.max(...points.map(point => point.y));
    const rawWidth = maxX - minX;
    const rawHeight = maxY - minY;
    const width = Math.max(1, rawWidth);
    const height = Math.max(1, rawHeight);
    const normalizedPoints = points.map(point => ({
      ...point,
      x: rawWidth > 0 ? (point.x - minX) / rawWidth : 0.5,
      y: rawHeight > 0 ? (point.y - minY) / rawHeight : 0.5
    }));

    const shape: CanvasShape = {
      id: crypto.randomUUID(),
      type: "freehand",
      ...(celDrawingTool === "stroke"
        ? {}
        : { pointGeometry: celDrawingTool }),
      x: minX,
      y: minY,
      width,
      height,
      fill: "none",
      stroke: celBrushColor,
      strokeWidth: celBrushSize,
      brushType: celBrush,
      points: normalizedPoints,
      inputDevice: celStrokeDeviceRef.current,
      pressureSizeSensitivity: celStrokeDeviceRef.current === "pen" ? 75 : 0,
      pressureOpacitySensitivity: 0,
      tiltSensitivity: 0,
      strokeTaperStart: 0,
      strokeTaperEnd: 0
    };

    updateProject(current => {
      const track = current.celAnimation.tracks[0];
      if (!track || track.locked) return current;
      const drawing = track.drawings.find(item => item.id === drawingId);
      if (!drawing) return current;

      const nextTrack = setCelDrawing(track, {
        ...drawing,
        shapes: [...drawing.shapes, shape]
      });

      return {
        ...current,
        celAnimation: {
          ...current.celAnimation,
          tracks: current.celAnimation.tracks.map((item, index) =>
            index === 0 ? nextTrack : item
          )
        }
      };
    }, false);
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
    if (!hasAnimationContent || exporting) return;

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
        const svg = buildAnimationSvg(
    project.objects,
    project.background,
    time,
    project.width,
    project.height,
    project.celAnimation,
    project.fps,
    project.colorPalettes,
    project.rigs,
    project.characterSheets
  );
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
    if (!hasAnimationContent || exporting) return;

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
          disabled={exporting || !hasAnimationContent}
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
              aria-pressed={onionSkin}
              onClick={() => setOnionSkin(value => !value)}
              title="Show previous and next exposure ghosts"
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
              className={`animation-canvas ${celDrawingMode || celColorMode || celBucketMode || skinWeightPaintMode ? "cel-drawing-active" : ""}`}
              viewBox={`0 0 ${project.width} ${project.height}`}
              preserveAspectRatio="xMidYMid meet"
              style={{
                aspectRatio: `${project.width} / ${project.height}`,
                width: canvasDisplayWidth ? `${canvasDisplayWidth}px` : undefined,
                maxWidth: canvasDisplayWidth ? "none" : undefined
              }}
              onPointerDown={handleCelPointerDown}
              onPointerMove={handleCelPointerMove}
              onPointerUp={finishCelPointerStroke}
              onPointerCancel={finishCelPointerStroke}
              onMouseDown={event => {
                if (celDrawingMode || celColorMode || celBucketMode || skinWeightPaintMode) {
                  event.preventDefault();
                  return;
                }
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

              {renderedObjects.map(({ object, transform, rigBindings }) => (
                <g
                  key={object.id}
                  data-animation-object={object.id}
                  data-rig-bound-artwork={rigBindings.length > 0 ? "true" : undefined}
                  transform={[
                    getRigBindingSvgTransform(rigBindings),
                    getAnimationObjectSvgTransform(object, transform, playhead)
                  ].filter(Boolean).join(" ")}
                  opacity={Math.max(0, Math.min(1, transform.opacity))}
                  onMouseDown={event => beginObjectGesture(event, object, "move")}
                  style={{
                    cursor: object.locked ? "not-allowed" : "move",
                    touchAction: "none",
                    pointerEvents: celDrawingMode ? "none" : "visiblePainted"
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

              {onionSkin && onionPreviousEnabled && previousCelPreview && (
                <image
                  data-cel-onion="previous"
                  href={previousCelPreview}
                  x="0"
                  y="0"
                  width={project.width}
                  height={project.height}
                  opacity={onionSkinOpacity}
                  style={{ filter: "hue-rotate(145deg) saturate(1.8)" }}
                  pointerEvents="none"
                />
              )}

              {onionSkin && onionNextEnabled && nextCelPreview && (
                <image
                  data-cel-onion="next"
                  href={nextCelPreview}
                  x="0"
                  y="0"
                  width={project.width}
                  height={project.height}
                  opacity={onionSkinOpacity}
                  style={{ filter: "hue-rotate(-75deg) saturate(1.8)" }}
                  pointerEvents="none"
                />
              )}

              {showLightTable && lightTablePreview && (
                <image
                  data-cel-light-table="reference"
                  href={lightTablePreview}
                  x="0"
                  y="0"
                  width={project.width}
                  height={project.height}
                  opacity={lightTableOpacity}
                  style={{ filter: "grayscale(1) sepia(.35) hue-rotate(105deg) saturate(.8)" }}
                  pointerEvents="none"
                />
              )}

              {showLightTable && lightTableRegistration && (
                <g
                  data-cel-light-table-registration
                  fill="none"
                  stroke="#65d6b8"
                  strokeWidth={Math.max(1, project.width / 900)}
                  opacity=".72"
                  pointerEvents="none"
                >
                  <path
                    d={
                      `M ${project.width / 2 - 18} ${project.height / 2} ` +
                      `h 36 M ${project.width / 2} ${project.height / 2 - 18} v 36`
                    }
                  />
                  <circle
                    cx={project.width / 2}
                    cy={project.height / 2}
                    r={Math.max(5, Math.min(project.width, project.height) * 0.018)}
                  />
                  {[
                    [project.width * 0.08, project.height * 0.08],
                    [project.width * 0.92, project.height * 0.08],
                    [project.width * 0.08, project.height * 0.92],
                    [project.width * 0.92, project.height * 0.92]
                  ].map(([x, y], index) => (
                    <path
                      key={`light-table-registration-${index}`}
                      d={`M ${x - 10} ${y} h 20 M ${x} ${y - 10} v 20`}
                    />
                  ))}
                </g>
              )}

              {currentCelPreview && (
                <image
                  data-current-cel-preview="true"
                  data-current-cel-drawing-id={currentCelDrawing?.id ?? ""}
                  data-rig-bound-cel={
                    currentCelDrawing &&
                    (rigBindingMap.get(
                      rigBindingTargetKey("cel-drawing", currentCelDrawing.id)
                    )?.length ?? 0) > 0
                      ? currentCelDrawing.id
                      : undefined
                  }
                  href={currentCelPreview}
                  x="0"
                  y="0"
                  width={project.width}
                  height={project.height}
                  pointerEvents="none"
                />
              )}

              {facialRigPreview && (
                <image
                  data-rig-facial-preview="true"
                  href={facialRigPreview}
                  x="0"
                  y="0"
                  width={project.width}
                  height={project.height}
                  pointerEvents="none"
                />
              )}

              {celMeshEditMode && currentCelDrawing?.meshDeformer && (
                <g
                  data-cel-mesh-overlay
                  data-cel-mesh-columns={currentCelDrawing.meshDeformer.columns}
                  data-cel-mesh-rows={currentCelDrawing.meshDeformer.rows}
                  pointerEvents="all"
                >
                  {Array.from(
                    { length: currentCelDrawing.meshDeformer.rows },
                    (_, row) => {
                      const mesh = currentCelDrawing.meshDeformer!;
                      const points = Array.from({ length: 41 }, (_, step) => {
                        const warped = deformCelPointWithMesh({
                          x: step / 40 * 1200,
                          y: row / (mesh.rows - 1) * 800
                        }, mesh);
                        return (
                          `${warped.x * project.width / 1200},` +
                          `${warped.y * project.height / 800}`
                        );
                      }).join(" ");

                      return (
                        <polyline
                          key={`cel-mesh-row-${row}`}
                          className="animation-cel-mesh-grid"
                          points={points}
                        />
                      );
                    }
                  )}

                  {Array.from(
                    { length: currentCelDrawing.meshDeformer.columns },
                    (_, column) => {
                      const mesh = currentCelDrawing.meshDeformer!;
                      const points = Array.from({ length: 41 }, (_, step) => {
                        const warped = deformCelPointWithMesh({
                          x: column / (mesh.columns - 1) * 1200,
                          y: step / 40 * 800
                        }, mesh);
                        return (
                          `${warped.x * project.width / 1200},` +
                          `${warped.y * project.height / 800}`
                        );
                      }).join(" ");

                      return (
                        <polyline
                          key={`cel-mesh-column-${column}`}
                          className="animation-cel-mesh-grid"
                          points={points}
                        />
                      );
                    }
                  )}

                  {currentCelDrawing.meshDeformer.offsets.map((offset, index) => {
                    const mesh = currentCelDrawing.meshDeformer!;
                    const column = index % mesh.columns;
                    const row = Math.floor(index / mesh.columns);
                    const x = (
                      column / (mesh.columns - 1) * 1200 + offset.x
                    ) * project.width / 1200;
                    const y = (
                      row / (mesh.rows - 1) * 800 + offset.y
                    ) * project.height / 800;

                    return (
                      <circle
                        key={`cel-mesh-handle-${index}`}
                        data-cel-mesh-control-point={index}
                        className="animation-cel-mesh-handle"
                        cx={x}
                        cy={y}
                        r={Math.max(5, project.width / 180)}
                        pointerEvents="all"
                        onPointerDown={event =>
                          handleCelMeshPointerDown(event, index)
                        }
                        onPointerMove={handleCelMeshPointerMove}
                        onPointerUp={finishCelMeshPointerGesture}
                        onPointerCancel={finishCelMeshPointerGesture}
                      >
                        <title>{`Mesh control point ${index + 1}`}</title>
                      </circle>
                    );
                  })}
                </g>
              )}

              {!(celMeshEditMode && currentCelDrawing?.meshDeformer) && skinWeightOverlayVisible && currentCelDrawing && selectedRig && selectedRigBone && (
                <g data-skin-weight-overlay pointerEvents={celMeshEditMode ? "none" : "auto"}>
                  {currentCelDrawing.shapes
                    .filter(shape => shape.type === "freehand")
                    .flatMap(shape => (shape.points ?? []).map((point, index) => {
                      const width = Math.max(0.01, shape.width);
                      const height = Math.max(0.01, shape.height);
                      const centerX = width / 2;
                      const centerY = height / 2;
                      const angle = (shape.rotation ?? 0) * Math.PI / 180;
                      const cosine = Math.cos(angle);
                      const sine = Math.sin(angle);
                      const localX = (
                        Number.isFinite(point.skinBindX)
                          ? point.skinBindX!
                          : point.x
                      ) * width;
                      const localY = (
                        Number.isFinite(point.skinBindY)
                          ? point.skinBindY!
                          : point.y
                      ) * height;
                      const offsetX = localX - centerX;
                      const offsetY = localY - centerY;
                      const designX = shape.x + centerX +
                        cosine * offsetX - sine * offsetY;
                      const designY = shape.y + centerY +
                        sine * offsetX + cosine * offsetY;
                      const scaleX = project.width / DRAWING_CANVAS_WIDTH;
                      const scaleY = project.height / DRAWING_CANVAS_HEIGHT;
                      const basePoint = {
                        x: designX * scaleX,
                        y: designY * scaleY
                      };
                      const influence = shape.skinRigId === selectedRig.id
                        ? point.skinWeights?.find(
                            item => item.boneId === selectedRigBone.id
                          )?.weight ?? 0
                        : 0;
                      const skinning = shape.skinRigId === selectedRig.id
                        ? rigSkinningById.get(selectedRig.id)
                        : undefined;
                      const position = skinning && point.skinWeights?.length
                        ? deformPointWithBoneWeights(
                            basePoint,
                            point.skinWeights,
                            skinning.restBones,
                            skinning.posedBones
                          )
                        : basePoint;

                      return (
                        <circle
                          key={`${shape.id}-${index}`}
                          data-skin-weight-point={`${shape.id}:${index}`}
                          data-skin-weight-geometry={shape.pointGeometry ?? "stroke"}
                          data-skin-weight-value={influence.toFixed(4)}
                          data-skin-weight-bone={selectedRigBone.id}
                          data-skin-weight-bone-color={selectedRigBone.color}
                          data-skin-weight-selected={
                            selectedSkinPointKey?.drawingId === currentCelDrawing.id &&
                            selectedSkinPointKey.shapeId === shape.id &&
                            selectedSkinPointKey.pointIndex === index
                          }
                          role="button"
                          aria-label={`Select weight point ${index + 1}`}
                          tabIndex={0}
                          pointerEvents="all"
                          onClick={event => {
                            event.stopPropagation();
                            setSelectedSkinPointKey({
                              drawingId: currentCelDrawing.id,
                              shapeId: shape.id,
                              pointIndex: index
                            });
                          }}
                          onKeyDown={event => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              setSelectedSkinPointKey({
                                drawingId: currentCelDrawing.id,
                                shapeId: shape.id,
                                pointIndex: index
                              });
                            }
                          }}
                          cx={position.x}
                          cy={position.y}
                          r={Math.max(2, project.width / 300)}
                          fill={selectedRigBone.color}
                          fillOpacity={0.22 + influence * 0.78}
                          stroke={
                            selectedSkinPointKey?.drawingId === currentCelDrawing.id &&
                            selectedSkinPointKey.shapeId === shape.id &&
                            selectedSkinPointKey.pointIndex === index
                              ? "#38BDF8"
                              : "#ffffff"
                          }
                          strokeWidth={
                            selectedSkinPointKey?.drawingId === currentCelDrawing.id &&
                            selectedSkinPointKey.shapeId === shape.id &&
                            selectedSkinPointKey.pointIndex === index
                              ? Math.max(2, project.width / 500)
                              : Math.max(0.5, project.width / 1800)
                          }
                        />
                      );
                    }))}
                </g>
              )}

              {skinWeightPaintMode && skinWeightCursorPoint && (
                <ellipse
                  data-skin-weight-cursor
                  cx={skinWeightCursorPoint.x}
                  cy={skinWeightCursorPoint.y}
                  rx={skinWeightBrushRadius * project.width / DRAWING_CANVAS_WIDTH}
                  ry={skinWeightBrushRadius * project.height / DRAWING_CANVAS_HEIGHT}
                  fill="rgba(245, 158, 11, 0.08)"
                  stroke="#F59E0B"
                  strokeWidth={Math.max(1, project.width / 900)}
                  strokeDasharray="6 4"
                  pointerEvents="none"
                />
              )}

              {celColorMode && celColorDraft.length > 0 && (
                celColorDraft.length >= 3 ? (
                  <polygon
                    data-cel-color-region-draft="true"
                    points={celColorDraft.map(point =>
                      `${point.x * project.width / 1200},${point.y * project.height / 800}`
                    ).join(" ")}
                    fill={selectedColorSwatch?.color ?? "#F59E0B"}
                    fillOpacity=".35"
                    stroke={selectedColorSwatch?.color ?? "#F59E0B"}
                    strokeDasharray="6 4"
                    strokeWidth="2"
                    pointerEvents="none"
                  />
                ) : (
                  <polyline
                    data-cel-color-region-draft="true"
                    points={celColorDraft.map(point =>
                      `${point.x * project.width / 1200},${point.y * project.height / 800}`
                    ).join(" ")}
                    fill="none"
                    stroke={selectedColorSwatch?.color ?? "#F59E0B"}
                    strokeDasharray="6 4"
                    strokeWidth="2"
                    pointerEvents="none"
                  />
                )
              )}

              {celDrawingMode && celStrokeDraft.length > 0 && (
                <>
                  {celStrokeDraft.length === 1 ? (
                    <circle
                      cx={celStrokeDraft[0].x * project.width / DRAWING_CANVAS_WIDTH}
                      cy={celStrokeDraft[0].y * project.height / DRAWING_CANVAS_HEIGHT}
                      r={Math.max(1, celBrushSize * project.width / DRAWING_CANVAS_WIDTH / 2)}
                      fill={celBrushColor}
                      pointerEvents="none"
                    />
                  ) : celDrawingTool === "polygon" ? (
                    <polygon
                      data-cel-vector-draft="polygon"
                      points={celStrokeDraft.map(point =>
                        `${point.x * project.width / DRAWING_CANVAS_WIDTH},${point.y * project.height / DRAWING_CANVAS_HEIGHT}`
                      ).join(" ")}
                      fill="none"
                      stroke={celBrushColor}
                      strokeWidth={Math.max(1, celBrushSize * project.width / DRAWING_CANVAS_WIDTH)}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      pointerEvents="none"
                    />
                  ) : (
                    <polyline
                      points={celStrokeDraft.map(point =>
                        `${point.x * project.width / DRAWING_CANVAS_WIDTH},${point.y * project.height / DRAWING_CANVAS_HEIGHT}`
                      ).join(" ")}
                      fill="none"
                      stroke={celBrushColor}
                      strokeWidth={Math.max(1, celBrushSize * project.width / DRAWING_CANVAS_WIDTH)}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      pointerEvents="none"
                    />
                  )}
                </>
              )}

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
              {!(celMeshEditMode && currentCelDrawing?.meshDeformer) && rigOverlayVisible && selectedRig && rigBoneTransforms.length > 0 && (
                <g
                  className="animation-rig-overlay"
                  data-rig-overlay={selectedRig.id}
                  pointerEvents={celMeshEditMode ? "none" : "auto"}
                >
                  {rigBoneTransforms.map(transform => {
                    const bone = selectedRig.bones.find(
                      item => item.id === transform.boneId
                    );
                    const selected = transform.boneId === selectedRigBone?.id;

                    return (
                      <g
                        key={transform.boneId}
                        data-rig-bone={transform.boneId}
                        className={selected
                          ? "animation-rig-bone selected"
                          : "animation-rig-bone"}
                        onMouseDown={event => {
                          event.stopPropagation();
                          setSelectedRigBoneId(transform.boneId);
                        }}
                        style={{ cursor: "pointer" }}
                      >
                        <title>{bone?.name ?? "Bone"}</title>
                        <line
                          x1={transform.startX}
                          y1={transform.startY}
                          x2={transform.endX}
                          y2={transform.endY}
                          className="animation-rig-bone-line"
                          style={{ stroke: bone?.color ?? "#eab54d" }}
                          pointerEvents="stroke"
                        />
                        <circle
                          cx={transform.startX}
                          cy={transform.startY}
                          r="7"
                          className="animation-rig-joint"
                          style={{ stroke: bone?.color ?? "#eab54d" }}
                        />
                        <circle
                          cx={transform.endX}
                          cy={transform.endY}
                          r="7"
                          className="animation-rig-joint endpoint"
                          style={{
                            fill: bone?.color ?? "#eab54d",
                            stroke: bone?.color ?? "#eab54d",
                            cursor: "crosshair"
                          }}
                          data-rig-bone-endpoint={transform.boneId}
                          pointerEvents="all"
                          onMouseDown={event =>
                            beginRigBoneRotationGesture(event, transform)
                          }
                        />
                      </g>
                    );
                  })}

                  {selectedRigConstraint && selectedRigConstraint.enabled && (
                    <g
                      data-rig-ik-target={selectedRigConstraint.id}
                      data-rig-ik-target-x={evaluatedRigIKTarget.x}
                      data-rig-ik-target-y={evaluatedRigIKTarget.y}
                      pointerEvents="all"
                      onMouseDown={event => beginRigIKTargetGesture(
                        event,
                        selectedRigConstraint
                      )}
                      style={{ cursor: "grab" }}
                    >
                      <title>
                        IK target · drag to animate at the current playhead
                      </title>
                      <circle
                        cx={evaluatedRigIKTarget.x}
                        cy={evaluatedRigIKTarget.y}
                        r="13"
                        fill="#F59E0B"
                        fillOpacity=".18"
                        stroke="#F59E0B"
                        strokeWidth="3"
                      />
                      <path
                        d={
                          `M ${evaluatedRigIKTarget.x - 19} ${evaluatedRigIKTarget.y} ` +
                          `H ${evaluatedRigIKTarget.x + 19} ` +
                          `M ${evaluatedRigIKTarget.x} ${evaluatedRigIKTarget.y - 19} ` +
                          `V ${evaluatedRigIKTarget.y + 19}`
                        }
                        fill="none"
                        stroke="#F59E0B"
                        strokeWidth="2"
                        pointerEvents="none"
                      />
                      <circle
                        cx={evaluatedRigIKTarget.x}
                        cy={evaluatedRigIKTarget.y}
                        r="4"
                        fill="#F59E0B"
                        pointerEvents="none"
                      />
                    </g>
                  )}
                </g>
              )}

            </svg>
          </div>
        </section>

        <aside className="animation-inspector">
          <section className="animation-rig-editor" aria-label="Character rig editor">
            <div className="animation-rig-editor-heading">
              <strong>Character rig</strong>
              <span>{selectedRig?.bones.length ?? 0} bones</span>
            </div>

            <label>
              Active rig
              <select
                aria-label="Selected character rig"
                value={selectedRig?.id ?? ""}
                onChange={event => {
                  setSelectedRigId(event.currentTarget.value);
                  setSelectedRigBoneId("");
                  setWeightTransferBoneMap({});
                }}
              >
                <option value="">No rig</option>
                {project.rigs.rigs.map(rig => (
                  <option key={rig.id} value={rig.id}>{rig.name}</option>
                ))}
              </select>
            </label>

            <label>
              New rig name
              <input
                aria-label="New character rig name"
                value={newRigName}
                onChange={event => setNewRigName(event.currentTarget.value)}
              />
            </label>

            <button type="button" onClick={createRigFromEditor}>
              Create Rig
            </button>

            {selectedRig && (
              <>
                <div className="animation-rig-actions">
                  <button
                    type="button"
                    onClick={addRootRigBone}
                    aria-label="Add root bone"
                  >
                    Add Root Bone
                  </button>
                  <button
                    type="button"
                    onClick={addChildRigBone}
                    disabled={!selectedRigBone}
                    aria-label="Add child bone"
                  >
                    Add Child Bone
                  </button>
                </div>

                <label className="animation-rig-overlay-toggle">
                  <input
                    type="checkbox"
                    aria-label="Show rig bones"
                    checked={rigOverlayVisible}
                    onChange={event => setRigOverlayVisible(event.currentTarget.checked)}
                  />
                  Show bone overlay
                </label>

                <section
                  aria-label="Bone mirror pairs"
                  className="animation-rig-weight-inspector"
                >
                  <div className="animation-rig-subheading">
                    Bone mirror pairs
                  </div>
                  <div className="animation-rig-number-grid">
                    <label>
                      Left mirror bone
                      <select
                        aria-label="Mirror pair left bone"
                        value={mirrorLeftBoneId}
                        onChange={event => setMirrorLeftBoneId(event.currentTarget.value)}
                      >
                        <option value="">Choose left bone</option>
                        {selectedRig.bones.map(bone => (
                          <option key={bone.id} value={bone.id}>
                            {bone.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Right mirror bone
                      <select
                        aria-label="Mirror pair right bone"
                        value={mirrorRightBoneId}
                        onChange={event => setMirrorRightBoneId(event.currentTarget.value)}
                      >
                        <option value="">Choose right bone</option>
                        {selectedRig.bones.map(bone => (
                          <option key={bone.id} value={bone.id}>
                            {bone.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <button
                    type="button"
                    aria-label="Add bone mirror pair"
                    onClick={addSelectedRigMirrorPair}
                    disabled={
                      !mirrorLeftBoneId ||
                      !mirrorRightBoneId ||
                      mirrorLeftBoneId === mirrorRightBoneId
                    }
                  >
                    Add Mirror Pair
                  </button>
                  {(selectedRig.mirrorBonePairs ?? []).map(pair => {
                    const leftBone = selectedRig.bones.find(
                      bone => bone.id === pair.leftBoneId
                    );
                    const rightBone = selectedRig.bones.find(
                      bone => bone.id === pair.rightBoneId
                    );

                    return (
                      <div
                        key={`${pair.leftBoneId}:${pair.rightBoneId}`}
                        data-rig-mirror-pair={`${pair.leftBoneId}:${pair.rightBoneId}`}
                        className="animation-rig-keyframe-count"
                      >
                        {leftBone?.name ?? pair.leftBoneId} ↔ {rightBone?.name ?? pair.rightBoneId}
                        <button
                          type="button"
                          aria-label={`Remove mirror pair ${pair.leftBoneId}`}
                          onClick={() => removeSelectedRigMirrorPair(
                            pair.leftBoneId,
                            pair.rightBoneId
                          )}
                        >
                          Remove
                        </button>
                      </div>
                    );
                  })}
                  <button
                    type="button"
                    aria-label="Mirror selected cel weights"
                    onClick={mirrorSelectedCelWeights}
                    disabled={
                      !(selectedRig.mirrorBonePairs?.length) ||
                      !skinningCelDrawing ||
                      !activeCelTrack ||
                      activeCelTrack.locked ||
                      selectedCelSkinPointCount === 0
                    }
                  >
                    Mirror Selected Cel Weights
                  </button>
                </section>

                <div className="animation-rig-subheading">
                  Weighted cel skinning
                </div>
                <div className="animation-rig-actions">
                  <button
                    type="button"
                    aria-label="Auto-weight selected cel"
                    onClick={autoWeightSelectedCel}
                    disabled={
                      !skinningCelDrawing ||
                      !activeCelTrack ||
                      activeCelTrack.locked ||
                      selectedRig.bones.length === 0
                    }
                  >
                    Auto-weight selected cel
                  </button>
                  <button
                    type="button"
                    aria-label="Clear selected cel skin weights"
                    onClick={clearSelectedCelSkinWeights}
                    disabled={
                      !skinningCelDrawing ||
                      !activeCelTrack ||
                      activeCelTrack.locked ||
                      selectedCelSkinPointCount === 0
                    }
                  >
                    Clear weights
                  </button>
                </div>
                <div className="animation-rig-keyframe-count">
                  {skinningCelDrawing
                    ? `${skinningCelDrawing.name} · ${selectedCelSkinPointCount} weighted points`
                    : "Select or expose a cel to add bone weights"}
                </div>

                <div className="animation-rig-actions">
                  <button
                    type="button"
                    aria-label="Paint bone weights"
                    className={skinWeightPaintMode ? "active" : ""}
                    disabled={
                      !currentCelDrawing ||
                      !activeCelTrack ||
                      activeCelTrack.locked ||
                      !selectedRigBone
                    }
                    onClick={() => {
                      const enabling = !skinWeightPaintMode;
                      setSkinWeightPaintMode(enabling);
                      setSkinWeightCursorPoint(null);
                      if (enabling) {
                        setCelDrawingMode(false);
                        setCelColorMode(false);
                        setCelBucketMode(false);
                        setCelColorDraft([]);
                      }
                    }}
                  >
                    {skinWeightPaintMode ? "Stop Painting Weights" : "Paint Weights"}
                  </button>
                  <button
                    type="button"
                    aria-label="Smooth selected weights"
                    onClick={smoothSelectedCelWeights}
                    disabled={
                      !skinningCelDrawing ||
                      !activeCelTrack ||
                      activeCelTrack.locked ||
                      selectedCelSkinPointCount === 0
                    }
                  >
                    Smooth Selected Weights
                  </button>
                </div>

                <section
                  aria-label="Weight transfer between cels"
                  className="animation-rig-weight-inspector"
                >
                  <div className="animation-rig-subheading">
                    Transfer weights between rigs and cels
                  </div>
                  <label>
                    Source rig
                    <select
                      aria-label="Weight transfer source rig"
                      value={weightTransferSourceRig?.id ?? ""}
                      onChange={event => {
                        setWeightTransferSourceRigId(event.currentTarget.value);
                        setWeightTransferSourceDrawingId("");
                        setWeightTransferBoneMap({});
                      }}
                    >
                      {project.rigs.rigs.map(rig => (
                        <option key={rig.id} value={rig.id}>{rig.name}</option>
                      ))}
                    </select>
                  </label>
                  {weightTransferSourceRig && selectedRig && (
                    <>
                      <div className="animation-rig-subheading">
                        Bone mapping: {weightTransferSourceRig.name} → {selectedRig.name}
                      </div>
                      <button
                        type="button"
                        aria-label="Auto-map weight transfer bones"
                        onClick={() => setWeightTransferBoneMap(
                          suggestRigBoneMap(weightTransferSourceRig, selectedRig)
                        )}
                        disabled={
                          weightTransferSourceRig.bones.length === 0 ||
                          selectedRig.bones.length === 0
                        }
                      >
                        Auto-map by Name and Hierarchy
                      </button>
                      <div className="animation-rig-number-grid">
                        {weightTransferSourceRig.bones.map(bone => {
                          const hasOverride = Object.prototype.hasOwnProperty.call(
                            weightTransferBoneMap,
                            bone.id
                          );
                          const selectedTargetId = hasOverride
                            ? weightTransferBoneMap[bone.id]
                            : weightTransferSuggestedBoneMap[bone.id] ?? "";

                          return (
                            <label key={bone.id}>
                              {bone.name}
                              <select
                                aria-label={`Map source bone ${bone.name}`}
                                value={selectedTargetId}
                                onChange={event => {
                                  const targetBoneId = event.currentTarget.value;
                                  setWeightTransferBoneMap(current => ({
                                    ...current,
                                    [bone.id]: targetBoneId
                                  }));
                                }}
                              >
                                <option value="">Unmapped</option>
                                {selectedRig.bones.map(targetBone => (
                                  <option key={targetBone.id} value={targetBone.id}>
                                    {targetBone.name}
                                  </option>
                                ))}
                              </select>
                            </label>
                          );
                        })}
                      </div>
                    </>
                  )}
                  <label>
                    Source cel
                    <select
                      aria-label="Weight transfer source cel"
                      value={weightTransferSourceDrawingId}
                      onChange={event => setWeightTransferSourceDrawingId(
                        event.currentTarget.value
                      )}
                    >
                      <option value="">Choose source cel</option>
                      {activeCelTrack?.drawings
                        .filter(drawing =>
                          drawing.id !== skinningCelDrawing?.id &&
                          Boolean(weightTransferSourceRig && drawing.shapes.some(shape =>
                            shape.skinRigId === weightTransferSourceRig.id &&
                            Boolean(shape.points?.some(point =>
                              (point.skinWeights?.length ?? 0) > 0
                            ))
                          ))
                        )
                        .map(drawing => (
                          <option key={drawing.id} value={drawing.id}>
                            {drawing.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <div
                    className="animation-rig-keyframe-count"
                    data-weight-transfer-preview
                  >
                    Preview: {weightTransferPreview.points} weighted points
                    across {weightTransferPreview.shapes} compatible shapes
                    {weightTransferPreview.unmappedInfluences > 0 &&
                      ` · ${weightTransferPreview.unmappedInfluences} unmapped influences`}
                    {weightTransferPreview.unmappedPoints > 0 &&
                      ` · ${weightTransferPreview.unmappedPoints} points have no mapped bones`}
                  </div>
                  <button
                    type="button"
                    aria-label="Transfer weights from source cel"
                    onClick={transferSelectedCelWeights}
                    disabled={
                      !weightTransferSourceDrawing ||
                      !skinningCelDrawing ||
                      !activeCelTrack ||
                      activeCelTrack.locked ||
                      weightTransferPreview.points === 0
                    }
                  >
                    Transfer Weights from Source Cel
                  </button>
                  <p className="animation-rig-keyframe-count">
                    Requires matching point counts and vector geometry on cels weighted to this rig.
                  </p>
                </section>

                {skinWeightPaintMode && (
                  <>
                    <label>
                      Weight paint operation
                      <select
                        aria-label="Weight paint operation"
                        value={skinWeightPaintOperation}
                        onChange={event => setSkinWeightPaintOperation(
                          event.currentTarget.value as "add" | "remove"
                        )}
                      >
                        <option value="add">Add influence</option>
                        <option value="remove">Remove influence</option>
                      </select>
                    </label>
                    <label>
                      Weight brush radius
                      <input
                        type="number"
                        aria-label="Weight brush radius"
                        min="4"
                        max="240"
                        value={skinWeightBrushRadius}
                        onChange={event => setSkinWeightBrushRadius(
                          Math.max(4, Math.min(240, Number(event.currentTarget.value) || 4))
                        )}
                      />
                    </label>
                    <label>
                      Weight brush strength
                      <input
                        type="range"
                        aria-label="Weight brush strength"
                        min="0.01"
                        max="1"
                        step="0.01"
                        value={skinWeightBrushStrength}
                        onChange={event => setSkinWeightBrushStrength(
                          Math.max(0.01, Math.min(1, Number(event.currentTarget.value) || 0.01))
                        )}
                      />
                      <span>{Math.round(skinWeightBrushStrength * 100)}%</span>
                    </label>
                  </>
                )}

                <label className="animation-rig-overlay-toggle">
                  <input
                    type="checkbox"
                    aria-label="Show weight influence overlay"
                    checked={skinWeightOverlayVisible}
                    onChange={event => setSkinWeightOverlayVisible(
                      event.currentTarget.checked
                    )}
                  />
                  Show weight influence overlay
                </label>

                <section
                  className="animation-rig-weight-inspector"
                  aria-label="Cel mesh deformer"
                  data-cel-mesh-deformer-panel
                >
                  <div className="animation-rig-subheading">
                    Non-destructive cel mesh
                  </div>
                  <div className="animation-rig-actions">
                    <button
                      type="button"
                      aria-label="Create 3x3 cel mesh"
                      disabled={!currentCelDrawing || !activeCelTrack || activeCelTrack.locked}
                      onClick={() => createCurrentCelMesh(3)}
                    >
                      Create 3 × 3
                    </button>
                    <button
                      type="button"
                      aria-label="Create 4x4 cel mesh"
                      disabled={!currentCelDrawing || !activeCelTrack || activeCelTrack.locked}
                      onClick={() => createCurrentCelMesh(4)}
                    >
                      Create 4 × 4
                    </button>
                  </div>

                  {currentCelDrawing?.meshDeformer && (
                    <>
                      <div className="animation-rig-actions">
                        <button
                          type="button"
                          aria-label="Edit cel mesh"
                          className={celMeshEditMode ? "active" : ""}
                          onClick={() => setCelMeshEditMode(value => !value)}
                        >
                          {celMeshEditMode ? "Finish Mesh Editing" : "Edit Mesh"}
                        </button>
                        <button
                          type="button"
                          aria-label="Reset cel mesh"
                          disabled={!activeCelTrack || activeCelTrack.locked}
                          onClick={resetCurrentCelMesh}
                        >
                          Reset Mesh
                        </button>
                      </div>
                      <div className="animation-rig-keyframe-count" data-cel-mesh-status>
                        {currentCelDrawing.meshDeformer.columns} × {currentCelDrawing.meshDeformer.rows} lattice
                        · {currentCelDrawing.shapes.filter(shape =>
                          shape.type === "freehand" && Boolean(shape.points?.length)
                        ).length} point-based shapes
                      </div>
                    </>
                  )}

                  <p className="animation-rig-keyframe-count">
                    Drag lattice handles to reshape vector strokes, lines, polygons and Bézier paths.
                    Mesh deformation is included in preview and export.
                  </p>
                </section>

                <section
                  className="animation-rig-weight-inspector"
                  aria-label="Point weight inspector"
                  data-skin-weight-inspector
                >
                  <div className="animation-rig-keyframe-count">
                    {selectedSkinPoint
                      ? `Point ${selectedSkinPointKey!.pointIndex + 1} · ${selectedSkinPointWeights.length}/4 influences`
                      : "Select a point marker on the canvas to inspect its weights"}
                  </div>

                  {selectedSkinPoint && selectedSkinPointOnOtherRig && (
                    <p role="status">
                      This point is assigned to another rig. Select that rig to edit its weights.
                    </p>
                  )}

                  {selectedSkinPoint && !selectedSkinPointOnOtherRig && (
                    <>
                      {selectedSkinPointShape?.pointGeometry === "bezier" && (
                        <div
                          className="animation-rig-weight-rows"
                          data-bezier-control-point-editor
                        >
                          <label>
                            Bezier control X (%)
                            <input
                              type="number"
                              aria-label="Bezier control X (%)"
                              min="-200"
                              max="300"
                              step="0.1"
                              value={(selectedSkinPoint.x * 100).toFixed(1)}
                              onChange={event =>
                                updateSelectedBezierPointPosition(
                                  "x",
                                  Number(event.currentTarget.value)
                                )
                              }
                            />
                          </label>
                          <label>
                            Bezier control Y (%)
                            <input
                              type="number"
                              aria-label="Bezier control Y (%)"
                              min="-200"
                              max="300"
                              step="0.1"
                              value={(selectedSkinPoint.y * 100).toFixed(1)}
                              onChange={event =>
                                updateSelectedBezierPointPosition(
                                  "y",
                                  Number(event.currentTarget.value)
                                )
                              }
                            />
                          </label>
                        </div>
                      )}

                      <div className="animation-rig-weight-rows">
                        {selectedRig.bones.map(bone => {
                          const influence = selectedSkinPointWeights.find(
                            item => item.boneId === bone.id
                          );
                          const percentage = (influence?.weight ?? 0) * 100;
                          const atLimit =
                            !influence &&
                            selectedSkinPointWeights.length >= 4;
                          const soleInfluence =
                            Boolean(influence) &&
                            selectedSkinPointWeights.length === 1;
                          const draftKey =
                            `${selectedSkinPointKey?.drawingId ?? ""}:` +
                            `${selectedSkinPointKey?.shapeId ?? ""}:` +
                            `${selectedSkinPointKey?.pointIndex ?? -1}:` +
                            bone.id;

                          return (
                            <label
                              className="animation-rig-weight-row"
                              key={bone.id}
                            >
                              <span className="animation-rig-weight-name">
                                {bone.name}
                              </span>
                              <div
                                className="animation-rig-weight-bar"
                                role="img"
                                aria-label={`${bone.name} influence ${percentage.toFixed(1)}%`}
                                data-skin-weight-bar={bone.id}
                                data-skin-weight-percent={percentage.toFixed(1)}
                                data-skin-weight-color={bone.color}
                              >
                                <div
                                  className="animation-rig-weight-bar-fill"
                                  style={{
                                    width: `${percentage}%`,
                                    backgroundColor: bone.color
                                  }}
                                />
                              </div>
                              <input
                                type="number"
                                min="0"
                                max="100"
                                step="0.1"
                                aria-label={`${bone.name} weight percentage`}
                                data-skin-weight-editor-input={bone.id}
                                value={
                                  skinWeightEditorDrafts[draftKey] ??
                                  percentage.toFixed(1)
                                }
                                disabled={
                                  !activeCelTrack ||
                                  activeCelTrack.locked ||
                                  atLimit ||
                                  soleInfluence
                                }
                                onFocus={() => {
                                  setSkinWeightEditorDrafts(current => ({
                                    ...current,
                                    [draftKey]: percentage.toFixed(1)
                                  }));
                                }}
                                onChange={event => {
                                  const value = event.currentTarget.value;
                                  setSkinWeightEditorDrafts(current => ({
                                    ...current,
                                    [draftKey]: value
                                  }));
                                }}
                                onBlur={event => {
                                  const raw = event.currentTarget.value.trim();
                                  if (raw !== "" && Number.isFinite(Number(raw))) {
                                    updateSelectedSkinPointWeight(
                                      bone.id,
                                      Number(raw)
                                    );
                                  }
                                  setSkinWeightEditorDrafts(current => {
                                    const next = { ...current };
                                    delete next[draftKey];
                                    return next;
                                  });
                                }}
                                onKeyDown={event => {
                                  if (event.key === "Enter") {
                                    event.preventDefault();
                                    event.currentTarget.blur();
                                  }
                                  if (event.key === "Escape") {
                                    event.preventDefault();
                                    setSkinWeightEditorDrafts(current => {
                                      const next = { ...current };
                                      delete next[draftKey];
                                      return next;
                                    });
                                    event.currentTarget.blur();
                                  }
                                }}
                              />
                              <span>%</span>
                            </label>
                          );
                        })}
                      </div>

                      <div
                        className="animation-rig-keyframe-count"
                        data-skin-weight-total
                      >
                        {(
                          selectedSkinPointWeights.reduce(
                            (sum, item) => sum + item.weight,
                            0
                          ) * 100
                        ).toFixed(1)}% total · maximum 4 influences
                      </div>

                      {selectedSkinPointWeights.length >= 4 && (
                        <p role="status">
                          Remove an influence by setting it to 0% before adding another bone.
                        </p>
                      )}

                      {selectedSkinPointWeights.length === 1 && (
                        <p role="status">
                          Add another bone influence to split this point below 100%.
                        </p>
                      )}
                    </>
                  )}
                </section>

                <div className="animation-rig-bone-list" aria-label="Rig bone hierarchy">
                  {selectedRig.bones.map(bone => (
                    <button
                      type="button"
                      key={bone.id}
                      data-rig-bone-select={bone.id}
                      aria-pressed={selectedRigBone?.id === bone.id}
                      className={selectedRigBone?.id === bone.id ? "selected" : ""}
                      onClick={() => setSelectedRigBoneId(bone.id)}
                    >
                      <span
                        className="animation-rig-bone-color-dot"
                        data-rig-bone-color={bone.id}
                        data-color={bone.color}
                        style={{ backgroundColor: bone.color }}
                        aria-hidden="true"
                      />
                      <span>{bone.parentId ? "↳" : "●"}</span>
                      {bone.name}
                    </button>
                  ))}
                  {selectedRig.bones.length === 0 && (
                    <div className="animation-rig-empty">
                      Add a root bone to start the hierarchy.
                    </div>
                  )}
                </div>

                {selectedRigBone && (
                  <div className="animation-rig-bone-properties">
                    <div className="animation-rig-subheading">
                      Selected bone
                    </div>
                    <label>
                      Bone name
                      <input
                        aria-label="Rig bone name"
                        value={selectedRigBone.name}
                        onChange={event => patchRigBone(selectedRigBone.id, {
                          name: event.currentTarget.value.slice(0, 100)
                        })}
                      />
                    </label>
                    <label className="animation-rig-color-picker">
                      Bone color
                      <input
                        type="color"
                        aria-label="Rig bone color"
                        value={selectedRigBone.color}
                        onChange={event => patchRigBone(selectedRigBone.id, {
                          color: event.currentTarget.value.toUpperCase()
                        })}
                      />
                      <span data-selected-rig-bone-color>
                        {selectedRigBone.color}
                      </span>
                    </label>

                    <div className="animation-rig-number-grid">
                      <label>
                        Local X
                        <input
                          type="number"
                          aria-label="Rig bone X"
                          value={selectedRigBone.x}
                          onChange={event => patchRigBone(selectedRigBone.id, {
                            x: Math.max(-4096, Math.min(4096, Number(event.currentTarget.value) || 0))
                          })}
                        />
                      </label>
                      <label>
                        Local Y
                        <input
                          type="number"
                          aria-label="Rig bone Y"
                          value={selectedRigBone.y}
                          onChange={event => patchRigBone(selectedRigBone.id, {
                            y: Math.max(-4096, Math.min(4096, Number(event.currentTarget.value) || 0))
                          })}
                        />
                      </label>
                      <label>
                        Length
                        <input
                          type="number"
                          aria-label="Rig bone length"
                          min="1"
                          max="8192"
                          value={selectedRigBone.length}
                          onChange={event => patchRigBone(selectedRigBone.id, {
                            length: Math.max(1, Math.min(8192, Number(event.currentTarget.value) || 1))
                          })}
                        />
                      </label>
                      <label>
                        Rotation
                        <input
                          type="number"
                          aria-label="Rig bone rotation"
                          value={selectedRigBone.rotation}
                          onChange={event => patchRigBone(selectedRigBone.id, {
                            rotation: Number(event.currentTarget.value) || 0
                          })}
                        />
                      </label>
                    </div>

                    <label>
                      Animated pose offset X
                      <input
                        type="number"
                        min="-8192"
                        max="8192"
                        step="0.1"
                        aria-label="Rig bone pose offset X"
                        value={Number(selectedRigPoseOffsetX.toFixed(2))}
                        disabled={selectedRigBonePositionDrivenByIK}
                        onFocus={rememberHistory}
                        onChange={event => updateSelectedRigBonePoseOffsetX(
                          Math.max(-8192, Math.min(
                            8192,
                            Number(event.currentTarget.value) || 0
                          ))
                        )}
                      />
                    </label>
                    <label>
                      Animated pose offset Y
                      <input
                        type="number"
                        min="-8192"
                        max="8192"
                        step="0.1"
                        aria-label="Rig bone pose offset Y"
                        value={Number(selectedRigPoseOffsetY.toFixed(2))}
                        disabled={selectedRigBonePositionDrivenByIK}
                        onFocus={rememberHistory}
                        onChange={event => updateSelectedRigBonePoseOffsetY(
                          Math.max(-8192, Math.min(
                            8192,
                            Number(event.currentTarget.value) || 0
                          ))
                        )}
                      />
                    </label>
                    <label>
                      Animated pose rotation
                      <input
                        type="number"
                        step="1"
                        aria-label="Rig bone pose rotation"
                        value={Number(selectedRigPoseRotation.toFixed(2))}
                        disabled={selectedRigBoneDrivenByIK}
                        onFocus={rememberHistory}
                        onChange={event => updateSelectedRigBonePoseRotation(
                          Number(event.currentTarget.value) || 0
                        )}
                      />
                    </label>
                    <label>
                      Animated pose length scale
                      <input
                        type="number"
                        min="0.1"
                        max="10"
                        step="0.05"
                        aria-label="Rig bone pose length scale"
                        value={Number(selectedRigPoseLengthScale.toFixed(2))}
                        disabled={selectedRigBoneDrivenByIK}
                        onFocus={rememberHistory}
                        onChange={event => updateSelectedRigBonePoseLengthScale(
                          Math.max(0.1, Math.min(
                            10,
                            Number(event.currentTarget.value) || 0.1
                          ))
                        )}
                      />
                    </label>
                    <label>
                      Animated bone scale X
                      <input
                        type="number"
                        min="0.1"
                        max="10"
                        step="0.05"
                        aria-label="Rig bone pose scale X"
                        value={Number(selectedRigPoseScaleX.toFixed(2))}
                        disabled={selectedRigBoneDrivenByIK}
                        onFocus={rememberHistory}
                        onChange={event => updateSelectedRigBonePoseScaleX(
                          Math.max(0.1, Math.min(
                            10,
                            Number(event.currentTarget.value) || 0.1
                          ))
                        )}
                      />
                    </label>
                    <label>
                      Animated bone scale Y
                      <input
                        type="number"
                        min="0.1"
                        max="10"
                        step="0.05"
                        aria-label="Rig bone pose scale Y"
                        value={Number(selectedRigPoseScaleY.toFixed(2))}
                        disabled={selectedRigBoneDrivenByIK}
                        onFocus={rememberHistory}
                        onChange={event => updateSelectedRigBonePoseScaleY(
                          Math.max(0.1, Math.min(
                            10,
                            Number(event.currentTarget.value) || 0.1
                          ))
                        )}
                      />
                    </label>
                    <label>
                      Animated pivot X
                      <input
                        type="number"
                        min="-8192"
                        max="8192"
                        step="0.1"
                        aria-label="Rig bone pose pivot X"
                        value={Number(selectedRigPosePivotX.toFixed(2))}
                        disabled={selectedRigBoneDrivenByIK}
                        onFocus={rememberHistory}
                        onChange={event => updateSelectedRigBonePosePivotX(
                          Math.max(-8192, Math.min(
                            8192,
                            Number(event.currentTarget.value) || 0
                          ))
                        )}
                      />
                    </label>
                    <label>
                      Animated pivot Y
                      <input
                        type="number"
                        min="-8192"
                        max="8192"
                        step="0.1"
                        aria-label="Rig bone pose pivot Y"
                        value={Number(selectedRigPosePivotY.toFixed(2))}
                        disabled={selectedRigBoneDrivenByIK}
                        onFocus={rememberHistory}
                        onChange={event => updateSelectedRigBonePosePivotY(
                          Math.max(-8192, Math.min(
                            8192,
                            Number(event.currentTarget.value) || 0
                          ))
                        )}
                      />
                    </label>

                    <button
                      type="button"
                      onClick={deleteSelectedRigBone}
                      aria-label="Delete selected rig bone"
                    >
                      Delete Bone
                    </button>
                  </div>
                )}

                <div className="animation-rig-subheading">
                  Artwork attachments
                </div>
                <label>
                  Artwork target
                  <select
                    aria-label="Rig artwork target"
                    value={selectedRigTarget}
                    onChange={event => setSelectedRigTarget(event.currentTarget.value)}
                  >
                    <option value="">Choose object or cel drawing</option>
                    {project.objects.length > 0 && (
                      <optgroup label="Objects">
                        {project.objects.map(object => (
                          <option
                            key={object.id}
                            value={rigBindingTargetKey("object", object.id)}
                          >
                            {object.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {project.celAnimation.tracks.map(track => (
                      <optgroup key={track.id} label={`${track.name} · Cels`}>
                        {track.drawings.map(drawing => (
                          <option
                            key={drawing.id}
                            value={rigBindingTargetKey("cel-drawing", drawing.id)}
                          >
                            {drawing.name}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
                <div className="animation-rig-actions">
                  <button
                    type="button"
                    onClick={bindSelectedRigArtwork}
                    disabled={!selectedRigBone || !selectedRigTarget}
                  >
                    Bind Artwork to Bone
                  </button>
                  <button
                    type="button"
                    onClick={unbindSelectedRigArtwork}
                    disabled={!selectedRigTarget}
                  >
                    Unbind Artwork
                  </button>
                </div>
                <div className="animation-rig-keyframe-count">
                  {selectedRig.bindings.length} artwork binding
                  {selectedRig.bindings.length === 1 ? "" : "s"}
                </div>

                <div className="animation-rig-subheading">
                  Two-bone IK
                </div>
                <label>
                  Active IK constraint
                  <select
                    aria-label="Selected IK constraint"
                    value={selectedRigConstraint?.id ?? ""}
                    onChange={event => {
                      setSelectedRigConstraintId(event.currentTarget.value);
                    }}
                  >
                    <option value="">No IK constraint</option>
                    {selectedRig.constraints.map((constraint, index) => {
                      const endBone = selectedRig.bones.find(
                        bone => bone.id === constraint.endBoneId
                      );
                      return (
                        <option key={constraint.id} value={constraint.id}>
                          {`IK ${index + 1} · ${endBone?.name ?? "End bone"}`}
                        </option>
                      );
                    })}
                  </select>
                </label>
                <div className="animation-rig-number-grid">
                  <label>
                    Target X
                    <input
                      type="number"
                      aria-label="Rig IK target X"
                      value={selectedRigConstraint
                        ? evaluatedRigIKTarget.x
                        : ikTargetX}
                      onFocus={() => {
                        if (selectedRigConstraint) rememberHistory();
                      }}
                      onChange={event => updateSelectedRigIKTarget(
                        Math.max(-4096, Math.min(4096, Number(event.currentTarget.value) || 0)),
                        evaluatedRigIKTarget.y
                      )}
                    />
                  </label>
                  <label>
                    Target Y
                    <input
                      type="number"
                      aria-label="Rig IK target Y"
                      value={selectedRigConstraint
                        ? evaluatedRigIKTarget.y
                        : ikTargetY}
                      onFocus={() => {
                        if (selectedRigConstraint) rememberHistory();
                      }}
                      onChange={event => updateSelectedRigIKTarget(
                        evaluatedRigIKTarget.x,
                        Math.max(-4096, Math.min(4096, Number(event.currentTarget.value) || 0))
                      )}
                    />
                  </label>
                </div>
                <div
                  className="animation-rig-keyframe-count"
                  aria-label="Selected IK bone chain"
                  data-rig-ik-constraint={selectedRigConstraint?.id ?? ""}
                  data-rig-ik-enabled={selectedRigConstraint?.enabled ? "true" : "false"}
                >
                  {selectedRigConstraint
                    ? [
                        selectedRig.bones.find(
                          bone => bone.id === selectedRigConstraint.rootBoneId
                        )?.name ?? "Root",
                        selectedRig.bones.find(
                          bone => bone.id === selectedRigConstraint.middleBoneId
                        )?.name ?? "Middle",
                        selectedRig.bones.find(
                          bone => bone.id === selectedRigConstraint.endBoneId
                        )?.name ?? "End"
                      ].join(" → ")
                    : "Select or add an IK constraint"}
                </div>
                <label>
                  Bend direction
                  <select
                    aria-label="Rig IK bend direction"
                    value={selectedRigConstraint?.bendDirection ?? ikBendDirection}
                    onChange={event => {
                      const direction = Number(event.currentTarget.value) < 0 ? -1 : 1;
                      setIkBendDirection(direction);
                      if (selectedRigConstraint) {
                        updateSelectedRigConstraint({ bendDirection: direction });
                      }
                    }}
                  >
                    <option value={1}>Positive</option>
                    <option value={-1}>Negative</option>
                  </select>
                </label>
                <div className="animation-rig-actions">
                  <button
                    type="button"
                    aria-label="Toggle selected IK constraint"
                    onClick={() => updateSelectedRigConstraint({
                      enabled: !selectedRigConstraint?.enabled
                    })}
                    disabled={!selectedRigConstraint}
                  >
                    {selectedRigConstraint?.enabled
                      ? "Disable IK Constraint"
                      : "Enable IK Constraint"}
                  </button>
                  <button
                    type="button"
                    className="animation-rig-delete"
                    aria-label="Delete selected IK constraint"
                    onClick={removeSelectedRigConstraint}
                    disabled={!selectedRigConstraint}
                  >
                    Delete IK Constraint
                  </button>
                </div>
                <button
                  type="button"
                  onClick={addSelectedRigIKConstraint}
                  disabled={
                    !selectedRigBone?.parentId ||
                    !selectedRig.bones.some(bone =>
                      bone.id === selectedRigBone.parentId && bone.parentId
                    )
                  }
                >
                  Add Two-Bone IK
                </button>
                <button
                  type="button"
                  onClick={saveSelectedRigIKTargetKeyframe}
                  disabled={!selectedRigConstraint}
                >
                  Set IK Target Key
                </button>
                <label>
                  Target key easing
                  <select
                    aria-label="IK target easing"
                    value={activeRigIKKeyframe?.easing ?? ikTargetEasing}
                    disabled={!selectedRigConstraint}
                    onChange={event => changeSelectedRigIKTargetEasing(
                      event.currentTarget.value as RigEasing
                    )}
                  >
                    <option value="linear">Linear</option>
                    <option value="ease-in">Ease In</option>
                    <option value="ease-out">Ease Out</option>
                    <option value="ease-in-out">Ease In Out</option>
                    <option value="hold">Hold</option>
                  </select>
                </label>
                <div className="animation-rig-subheading">
                  IK target keyframes
                </div>
                <div
                  className="animation-rig-bone-list"
                  aria-label="IK target keyframes"
                >
                  {(selectedRigConstraint?.targetKeyframes ?? []).map(frame => (
                    <button
                      type="button"
                      key={frame.id}
                      data-rig-ik-keyframe={frame.id}
                      aria-pressed={Math.abs(frame.time - playhead) <= 0.001}
                      className={
                        Math.abs(frame.time - playhead) <= 0.001 ? "selected" : ""
                      }
                      onClick={() => {
                        seek(frame.time);
                        setIkTargetEasing(frame.easing);
                      }}
                    >
                      {`${formatTime(frame.time)} · (${Math.round(frame.x)}, ${Math.round(frame.y)})`}
                    </button>
                  ))}
                  {(selectedRigConstraint?.targetKeyframes ?? []).length === 0 && (
                    <div className="animation-rig-empty">
                      Set a target key at the current playhead to begin animating.
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={deleteSelectedRigIKTargetKeyframe}
                  disabled={!activeRigIKKeyframe}
                >
                  Delete IK Target Key
                </button>
                <div className="animation-rig-keyframe-count">
                  {selectedRigConstraint?.targetKeyframes?.length ?? 0} target key
                  {(selectedRigConstraint?.targetKeyframes?.length ?? 0) === 1 ? "" : "s"}
                  {" · "}
                  {selectedRig.constraints.length} IK constraint
                  {selectedRig.constraints.length === 1 ? "" : "s"}
                </div>

                <section
                  aria-label="Facial rig controls"
                  className="animation-rig-weight-inspector"
                  data-rig-facial-controls
                >
                  <div className="animation-rig-subheading">
                    Facial rig · reusable assets
                  </div>

                  <label>
                    Character sheet
                    <select
                      aria-label="Facial character sheet"
                      value={selectedRigFacialSetup?.characterSheetId ?? ""}
                      onChange={event => patchSelectedRigFacialSetup({
                        characterSheetId: event.currentTarget.value || null
                      })}
                    >
                      <option value="">Choose a character sheet</option>
                      {project.characterSheets.sheets.map(sheet => (
                        <option key={sheet.id} value={sheet.id}>
                          {sheet.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  {(["leftEye", "rightEye", "mouth"] as const).map(slotName => {
                    const fallback = createDefaultRigFacialSetup()[slotName];
                    const slot = selectedRigFacialSetup?.[slotName] ?? fallback;
                    const label = slotName === "leftEye"
                      ? "Left eye"
                      : slotName === "rightEye" ? "Right eye" : "Mouth";
                    const allowedAssets = selectedRigFacialSheet?.assets.filter(
                      asset => slotName === "mouth"
                        ? asset.kind === "mouth" || asset.kind === "viseme"
                        : asset.kind === "eye"
                    ) ?? [];

                    return (
                      <div
                        className="animation-rig-weight-inspector"
                        key={slotName}
                        data-facial-slot-editor={slotName}
                      >
                        <div className="animation-rig-subheading">
                          {label} reference
                        </div>
                        <label>
                          Reusable asset
                          <select
                            aria-label={`Facial ${slotName} asset`}
                            value={slot.assetId ?? ""}
                            disabled={!selectedRigFacialSheet}
                            onChange={event => patchSelectedRigFacialSlot(
                              slotName,
                              { assetId: event.currentTarget.value || null }
                            )}
                          >
                            <option value="">No asset</option>
                            {allowedAssets.map(asset => (
                              <option key={asset.id} value={asset.id}>
                                {asset.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <div className="animation-rig-number-grid">
                          <label>
                            X
                            <input
                              type="number"
                              aria-label={`Facial ${slotName} X`}
                              value={slot.x}
                              onChange={event => patchSelectedRigFacialSlot(
                                slotName,
                                { x: Math.max(-10000, Math.min(10000,
                                  Number(event.currentTarget.value) || 0)) }
                              )}
                            />
                          </label>
                          <label>
                            Y
                            <input
                              type="number"
                              aria-label={`Facial ${slotName} Y`}
                              value={slot.y}
                              onChange={event => patchSelectedRigFacialSlot(
                                slotName,
                                { y: Math.max(-10000, Math.min(10000,
                                  Number(event.currentTarget.value) || 0)) }
                              )}
                            />
                          </label>
                          <label>
                            Width
                            <input
                              type="number"
                              min="1"
                              aria-label={`Facial ${slotName} width`}
                              value={slot.width}
                              onChange={event => patchSelectedRigFacialSlot(
                                slotName,
                                { width: Math.max(1, Math.min(8192,
                                  Number(event.currentTarget.value) || 1)) }
                              )}
                            />
                          </label>
                          <label>
                            Height
                            <input
                              type="number"
                              min="1"
                              aria-label={`Facial ${slotName} height`}
                              value={slot.height}
                              onChange={event => patchSelectedRigFacialSlot(
                                slotName,
                                { height: Math.max(1, Math.min(8192,
                                  Number(event.currentTarget.value) || 1)) }
                              )}
                            />
                          </label>
                        </div>
                      </div>
                    );
                  })}

                  <div className="animation-rig-subheading">
                    Animated facial channels
                  </div>
                  <label>
                    Left eye openness
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.01"
                      aria-label="Facial left eye openness"
                      value={selectedRigFacialPose?.leftEyeOpen ?? 1}
                      onChange={event => updateSelectedRigFacialPose({
                        leftEyeOpen: Number(event.currentTarget.value)
                      })}
                    />
                  </label>
                  <label>
                    Right eye openness
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.01"
                      aria-label="Facial right eye openness"
                      value={selectedRigFacialPose?.rightEyeOpen ?? 1}
                      onChange={event => updateSelectedRigFacialPose({
                        rightEyeOpen: Number(event.currentTarget.value)
                      })}
                    />
                  </label>
                  <label>
                    Mouth openness
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.01"
                      aria-label="Facial mouth openness"
                      value={selectedRigFacialPose?.mouthOpen ?? 0}
                      onChange={event => updateSelectedRigFacialPose({
                        mouthOpen: Number(event.currentTarget.value)
                      })}
                    />
                  </label>
                  <label>
                    Smile
                    <input
                      type="range"
                      min="-1"
                      max="1"
                      step="0.01"
                      aria-label="Facial smile"
                      value={selectedRigFacialPose?.smile ?? 0}
                      onChange={event => updateSelectedRigFacialPose({
                        smile: Number(event.currentTarget.value)
                      })}
                    />
                  </label>
                  <label>
                    Mouth / viseme at playhead
                    <select
                      aria-label="Facial mouth viseme"
                      value={selectedRigFacialPose?.mouthAssetId ?? ""}
                      disabled={!selectedRigFacialSheet}
                      onChange={event => updateSelectedRigFacialPose({
                        mouthAssetId: event.currentTarget.value || null
                      })}
                    >
                      <option value="">Use default mouth</option>
                      {selectedRigFacialSheet?.assets
                        .filter(asset =>
                          asset.kind === "mouth" || asset.kind === "viseme"
                        )
                        .map(asset => (
                          <option key={asset.id} value={asset.id}>
                            {asset.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <div className="animation-rig-keyframe-count">
                    Facial changes are keyed at the current playhead and
                    interpolate with rig pose easing.
                  </div>
                </section>

                <button
                  type="button"
                  onClick={saveRigPose}
                  disabled={selectedRig.bones.length === 0}
                >
                  Save Rig Pose
                </button>
                <label>
                  Pose transition easing
                  <select
                    aria-label="Rig pose easing"
                    value={activeRigPoseKeyframe?.easing ?? "linear"}
                    disabled={!activeRigPoseKeyframe}
                    onChange={event => changeSelectedRigPoseEasing(
                      event.currentTarget.value as RigEasing
                    )}
                  >
                    <option value="linear">Linear</option>
                    <option value="ease-in">Ease In</option>
                    <option value="ease-out">Ease Out</option>
                    <option value="ease-in-out">Ease In Out</option>
                    <option value="hold">Hold</option>
                  </select>
                </label>

                <div className="animation-rig-subheading">
                  Rig pose keyframes
                </div>
                <div
                  className="animation-rig-bone-list"
                  aria-label="Rig pose keyframes"
                >
                  {selectedRig.keyframes.map(frame => (
                    <button
                      type="button"
                      key={frame.id}
                      data-rig-pose-keyframe={frame.id}
                      aria-pressed={Math.abs(frame.time - playhead) <= 0.001}
                      className={
                        Math.abs(frame.time - playhead) <= 0.001 ? "selected" : ""
                      }
                      onClick={() => seek(frame.time)}
                    >
                      {`${formatTime(frame.time)} · ${frame.bones.length} bones${frame.facial ? " · face" : ""} · ${frame.easing}`}
                    </button>
                  ))}
                  {selectedRig.keyframes.length === 0 && (
                    <div className="animation-rig-empty">
                      Save a pose at the current playhead to begin animating.
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={deleteSelectedRigPoseKeyframe}
                  disabled={!activeRigPoseKeyframe}
                >
                  Delete Rig Pose Key
                </button>

                <div className="animation-rig-keyframe-count">
                  {selectedRig.keyframes.length} saved pose
                  {selectedRig.keyframes.length === 1 ? "" : "s"}
                </div>

                <button
                  type="button"
                  className="animation-rig-delete"
                  onClick={deleteSelectedRig}
                >
                  Delete Rig
                </button>
              </>
            )}
          </section>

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

              <div className="animation-cartoon-deformation">
                <div className="animation-panel-heading">Squash & stretch</div>
                <label>
                  Amount · {Math.round(selectedSquashStretch.amount * 100)}%
                  <input
                    type="range"
                    min="0.5"
                    max="2"
                    step="0.01"
                    aria-label="Squash and stretch amount"
                    value={selectedSquashStretch.amount}
                    onChange={event => patchObjectSquashStretch(selectedId, {
                      amount: Number(event.currentTarget.value)
                    })}
                  />
                </label>
                <label>
                  Axis · {Math.round(selectedSquashStretch.angle)}°
                  <input
                    type="range"
                    min="-180"
                    max="180"
                    step="1"
                    aria-label="Squash and stretch angle"
                    value={selectedSquashStretch.angle}
                    onChange={event => patchObjectSquashStretch(selectedId, {
                      angle: Number(event.currentTarget.value)
                    })}
                  />
                </label>
                <div className="animation-property-hint">
                  Deformation is centered, area-preserving, and stored on the current keyframe.
                </div>
              </div>

              <div className="animation-cartoon-deformation">
                <div className="animation-panel-heading">Motion accents</div>
                <label>
                  Anticipation · {Math.round(selectedCartoonMotion.anticipation * 100)}%
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    aria-label="Anticipation"
                    value={selectedCartoonMotion.anticipation}
                    onChange={event => patchObjectCartoonMotion(selectedId, {
                      anticipation: Number(event.currentTarget.value)
                    })}
                  />
                </label>
                <label>
                  Overshoot · {Math.round(selectedCartoonMotion.overshoot * 100)}%
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    aria-label="Overshoot"
                    value={selectedCartoonMotion.overshoot}
                    onChange={event => patchObjectCartoonMotion(selectedId, {
                      overshoot: Number(event.currentTarget.value)
                    })}
                  />
                </label>
                <label>
                  Follow-through · {Math.round(selectedCartoonMotion.followThrough * 100)}%
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    aria-label="Follow-through"
                    value={selectedCartoonMotion.followThrough}
                    onChange={event => patchObjectCartoonMotion(selectedId, {
                      followThrough: Number(event.currentTarget.value)
                    })}
                  />
                </label>
                <div className="animation-property-hint">
                  Applies from this keyframe toward the next. All accents are off by default.
                </div>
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

      <section className={`animation-timeline-panel ${timelineMode === "cels" ? "cel-mode" : ""}`}>
        <div className="animation-timeline-heading">
          <div className="animation-timeline-title">
            <Layers size={15}/> Animation timeline
          </div>

          <div className="animation-timeline-mode">
            <button
              type="button"
              className={timelineMode === "objects" ? "active" : ""}
              onClick={() => {
                setTimelineMode("objects");
                setProductionView(false);
                setCharacterSheetsView(false);
                setCelDrawingMode(false);
              }}
            >
              Objects
            </button>
            <button
              type="button"
              className={timelineMode === "cels" && !productionView ? "active" : ""}
              onClick={() => {
                setTimelineMode("cels");
                setProductionView(false);
                setCharacterSheetsView(false);
              }}
            >
              2D Cels
            </button>
            <button
              type="button"
              className={timelineMode === "cels" && productionView ? "active" : ""}
              onClick={() => {
                setTimelineMode("cels");
                setProductionView(true);
                setCharacterSheetsView(false);
                setCelDrawingMode(false);
              }}
            >
              Anime Production
            </button>
            <button
              type="button"
              className={characterSheetsView ? "active" : ""}
              onClick={() => {
                setTimelineMode("cels");
                setProductionView(false);
                setCharacterSheetsView(true);
                setCelDrawingMode(false);
                setCelColorMode(false);
                setCelBucketMode(false);
              }}
            >
              Character Sheets
            </button>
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

        {timelineMode === "cels" && !characterSheetsView && (
          <div className="animation-cel-toolbar">
            <button type="button" onClick={addCelDrawing} disabled={!activeCelTrack || activeCelTrack.locked}>
              New Drawing
            </button>
            <button
              type="button"
              aria-label={activeCelTrack?.locked ? "Unlock cel track" : "Lock cel track"}
              title={activeCelTrack?.locked ? "Unlock cel track" : "Lock cel track"}
              disabled={!activeCelTrack}
              onClick={() => {
                if (!activeCelTrack) return;
                const trackId = activeCelTrack.id;

                updateProject(current => {
                  const currentTrack = current.celAnimation.tracks.find(
                    item => item.id === trackId
                  );
                  if (!currentTrack) return current;

                  return {
                    ...current,
                    celAnimation: {
                      ...current.celAnimation,
                      tracks: current.celAnimation.tracks.map(item =>
                        item.id === trackId
                          ? { ...item, locked: !currentTrack.locked }
                          : item
                      )
                    }
                  };
                });
              }}
            >
              {activeCelTrack?.locked
                ? <Unlock size={13}/>
                : <Lock size={13}/>}
              {activeCelTrack?.locked ? "Unlock Track" : "Lock Track"}
            </button>
            <button
              type="button"
              onClick={duplicateSelectedCelDrawing}
              disabled={!activeCelTrack || activeCelTrack.locked || !(selectedCelDrawing || currentCelDrawing)}
            >
              Duplicate
            </button>
            <div className="animation-cel-smear-tools">
              <label>
                Smear target
                <select
                  aria-label="Smear target drawing"
                  value={smearTargetDrawingId}
                  onChange={event => setSmearTargetDrawingId(event.currentTarget.value)}
                >
                  <option value="">Choose later drawing</option>
                  {inbetweenTargetOptions.map(item => (
                    <option key={item.drawing.id} value={item.drawing.id}>
                      {item.drawing.name} · frame {item.exposure.startFrame + 1}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Strength · {Math.round(smearStrength * 100)}%
                <input
                  type="range"
                  aria-label="Smear strength"
                  min="0.25"
                  max="2"
                  step="0.05"
                  value={smearStrength}
                  onChange={event => setSmearStrength(Number(event.currentTarget.value))}
                />
              </label>
              <button
                type="button"
                onClick={createSmearFrame}
                disabled={
                  !activeCelTrack ||
                  activeCelTrack.locked ||
                  !smearTarget ||
                  smearInsertionFrame === null
                }
                title={
                  smearInsertionFrame === null
                    ? "A free frame is required between the two drawings"
                    : `Create editable smear on frame ${smearInsertionFrame + 1}`
                }
              >
                Create Smear Frame
              </button>
              {smearInsertionFrame !== null && (
                <span className="animation-cel-frame-readout">
                  Frame {smearInsertionFrame + 1} available
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={exposeSelectedCelDrawing}
              disabled={!activeCelTrack || activeCelTrack.locked || !(selectedCelDrawing || currentCelDrawing)}
            >
              Expose here
            </button>
            <button
              type="button"
              onClick={deleteSelectedCelDrawing}
              disabled={!activeCelTrack || activeCelTrack.locked || !(selectedCelDrawing || currentCelDrawing)}
            >
              Delete
            </button>
            <button
              type="button"
              className={celDrawingMode ? "active" : ""}
              onClick={() => {
                setCelColorMode(false);
                setCelBucketMode(false);
                setCelColorDraft([]);
                setCelColorDraftDrawingId("");
                setCelDrawingMode(value => !value);
              }}
              disabled={!currentCelDrawing || !activeCelTrack?.visible || activeCelTrack.locked}
            >
              {celDrawingMode ? "Finish Drawing" : "Draw"}
            </button>
            <button
              type="button"
              className={celColorMode ? "active" : ""}
              aria-label="Color Region"
              onClick={() => {
                setCelDrawingMode(false);
                setCelBucketMode(false);
                setCelStrokeDraft([]);
                setCelColorDraft([]);
                setCelColorDraftDrawingId("");
                setCelColorMode(value => !value);
              }}
              disabled={!currentCelDrawing || !activeCelTrack?.visible || activeCelTrack.locked}
            >
              {celColorMode ? "Exit Color Region" : "Color Region"}
            </button>
            <button
              type="button"
              className={celBucketMode ? "active" : ""}
              aria-label="Bucket Fill"
              onClick={() => {
                setCelDrawingMode(false);
                setCelColorMode(false);
                setCelColorDraft([]);
                setCelColorDraftDrawingId("");
                setCelBucketMode(value => !value);
              }}
              disabled={!currentCelDrawing || !activeCelTrack?.visible || activeCelTrack.locked || !selectedColorSwatch}
            >
              {celBucketMode ? "Exit Bucket Fill" : "Bucket Fill"}
            </button>
            {celColorMode && (
              <>
                <button
                  type="button"
                  aria-label="Finish Color Region"
                  onClick={finishCelColorRegion}
                  disabled={celColorDraft.length < 3 || !selectedColorSwatch}
                >
                  Finish Color Region
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCelColorDraft([]);
                    setCelColorDraftDrawingId("");
                    setCelColorMode(false);
                  }}
                >
                  Cancel Region
                </button>
                <span className="animation-cel-frame-readout">
                  {celColorDraft.length} region points
                </span>
              </>
            )}
            <div className="animation-cel-color-tools">
              <label>
                Character palette
                <select
                  aria-label="Character palette"
                  value={selectedColorPalette?.id ?? ""}
                  onChange={event => {
                    const palette = project.colorPalettes.find(
                      item => item.id === event.currentTarget.value
                    );
                    setSelectedPaletteId(event.currentTarget.value);
                    setSelectedSwatchId(palette?.swatches[0]?.id ?? "");
                  }}
                >
                  {project.colorPalettes.map(palette => (
                    <option key={palette.id} value={palette.id}>{palette.name}</option>
                  ))}
                </select>
              </label>
              <button type="button" onClick={addCharacterPalette}>
                Add character palette
              </button>
              <label>
                Palette name
                <input
                  aria-label="Character palette name"
                  type="text"
                  maxLength={64}
                  value={selectedColorPalette?.name ?? ""}
                  disabled={!selectedColorPalette}
                  onChange={event => updateSelectedPaletteName(event.currentTarget.value)}
                />
              </label>
              <label>
                Palette swatch
                <select
                  aria-label="Palette swatch"
                  value={selectedColorSwatch?.id ?? ""}
                  onChange={event => setSelectedSwatchId(event.currentTarget.value)}
                >
                  {selectedColorPalette?.swatches.map(swatch => (
                    <option key={swatch.id} value={swatch.id}>{swatch.name}</option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={addCharacterPaletteSwatch}
                disabled={!selectedColorPalette}
              >
                Add palette swatch
              </button>
              <label>
                Swatch name
                <input
                  aria-label="Palette swatch name"
                  type="text"
                  maxLength={64}
                  value={selectedColorSwatch?.name ?? ""}
                  disabled={!selectedColorSwatch}
                  onChange={event => updateSelectedPaletteSwatch({
                    name: event.currentTarget.value
                  })}
                />
              </label>
              <label>
                Swatch color
                <input
                  aria-label="Palette swatch color"
                  type="color"
                  value={selectedColorSwatch?.color ?? "#242424"}
                  disabled={!selectedColorSwatch}
                  onChange={event => updateSelectedPaletteSwatch({
                    color: event.currentTarget.value
                  })}
                />
              </label>
              <label className="animation-cel-option-toggle">
                <input
                  type="checkbox"
                  aria-label="Color layer visible"
                  checked={currentCelDrawing?.colorLayer.visible ?? true}
                  disabled={!currentCelDrawing}
                  onChange={event => updateCurrentCelPaintLayer({
                    visible: event.currentTarget.checked
                  })}
                />
                Color layer
              </label>
              <label>
                Paint opacity
                <input
                  aria-label="Color layer opacity"
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={currentCelDrawing?.colorLayer.opacity ?? 1}
                  disabled={!currentCelDrawing}
                  onChange={event => updateCurrentCelPaintLayer({
                    opacity: Number(event.currentTarget.value)
                  })}
                />
              </label>
              <label>
                Bucket gap closing
                <input
                  aria-label="Bucket gap closing"
                  type="range"
                  min="0"
                  max="8"
                  step="1"
                  value={celFillGapTolerance}
                  onChange={event => setCelFillGapTolerance(Number(event.currentTarget.value))}
                />
                <span>{celFillGapTolerance} px</span>
              </label>
              <button
                type="button"
                onClick={applySelectedSwatchToRegion}
                disabled={
                  !selectedColorRegionId ||
                  !selectedColorSwatch ||
                  !currentCelDrawing?.colorLayer.regions.some(
                    region => region.id === selectedColorRegionId
                  )
                }
              >
                Apply selected swatch to region
              </button>
              <button
                type="button"
                onClick={propagateSelectedColorRegion}
                disabled={
                  !selectedColorRegionId ||
                  !currentCelDrawing?.colorLayer.regions.some(
                    region => region.id === selectedColorRegionId
                  ) ||
                  (activeCelTrack?.drawings.length ?? 0) < 2
                }
              >
                Copy selected region to all cels
              </button>
              {currentCelDrawing?.colorLayer.regions.map((region, index) => (
                <div className="animation-cel-region-row" key={region.id}>
                  <button
                    type="button"
                    className={selectedColorRegionId === region.id ? "active" : ""}
                    aria-label={`Select color region ${region.name}`}
                    aria-pressed={selectedColorRegionId === region.id}
                    onClick={() => setSelectedColorRegionId(region.id)}
                  >
                    {region.name || `Region ${index + 1}`}
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove color region ${region.name}`}
                    onClick={() => removeCurrentCelColorRegion(region.id)}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>

            <label className="animation-cel-option-toggle">
              <input
                type="checkbox"
                aria-label="Previous onion skin"
                checked={onionPreviousEnabled}
                onChange={event => setOnionPreviousEnabled(event.currentTarget.checked)}
              />
              Previous
            </label>
            <label className="animation-cel-option-toggle">
              <input
                type="checkbox"
                aria-label="Next onion skin"
                checked={onionNextEnabled}
                onChange={event => setOnionNextEnabled(event.currentTarget.checked)}
              />
              Next
            </label>
            <label>
              Ghost opacity
              <input
                aria-label="Onion skin opacity"
                type="range"
                min="0.05"
                max="0.6"
                step="0.05"
                value={onionSkinOpacity}
                onChange={event => setOnionSkinOpacity(Number(event.currentTarget.value))}
              />
            </label>
            <label>
              Light table
              <select
                aria-label="Light table drawing"
                value={lightTableDrawingId}
                onChange={event => setLightTableDrawingId(event.currentTarget.value)}
              >
                <option value="">Off</option>
                {activeCelTrack?.drawings.map((drawing, index) => (
                  <option key={drawing.id} value={drawing.id}>
                    {drawing.name || `Drawing ${index + 1}`}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Table opacity
              <input
                aria-label="Light table opacity"
                type="range"
                min="0.05"
                max="0.6"
                step="0.05"
                value={lightTableOpacity}
                disabled={!lightTableDrawing}
                onChange={event => setLightTableOpacity(Number(event.currentTarget.value))}
              />
            </label>
            <label className="animation-cel-option-toggle">
              <input
                type="checkbox"
                aria-label="Light table registration marks"
                checked={lightTableRegistration}
                disabled={!lightTableDrawing}
                onChange={event => setLightTableRegistration(event.currentTarget.checked)}
              />
              Registration
            </label>

            <label>
              Brush
              <select
                aria-label="Cel brush"
                value={celBrush}
                onChange={event => setCelBrush(event.currentTarget.value as BrushType)}
              >
                <option value="pen">Pen</option>
                <option value="pencil">Pencil</option>
                <option value="marker">Marker</option>
                <option value="highlighter">Highlighter</option>
                <option value="airbrush">Airbrush</option>
                <option value="calligraphy">Calligraphy</option>
              </select>
            </label>
            <label>
              Vector tool
              <select
                aria-label="Cel vector tool"
                value={celDrawingTool}
                onChange={event => setCelDrawingTool(
                  event.currentTarget.value as "stroke" | "line" | "polygon" | "bezier"
                )}
              >
                <option value="stroke">Freehand</option>
                <option value="line">Line</option>
                <option value="polygon">Polygon</option>
                <option value="bezier">Bézier</option>
              </select>
            </label>
            <label>
              Colour
              <input
                aria-label="Cel brush colour"
                type="color"
                value={celBrushColor}
                onChange={event => setCelBrushColor(event.currentTarget.value)}
              />
            </label>
            <label>
              Size
              <input
                aria-label="Cel brush size"
                type="number"
                min="1"
                max="100"
                value={celBrushSize}
                onChange={event => setCelBrushSize(Math.max(1, Math.min(100, Number(event.currentTarget.value) || 1)))}
              />
            </label>
            <label>
              Hold
              <select
                aria-label="New cel exposure length"
                value={celHoldFrames}
                onChange={event => setCelHoldFrames(Number(event.currentTarget.value))}
              >
                {[1, 2, 3, 4, 6, 8].map(frames => (
                  <option key={frames} value={frames}>{frames} frames</option>
                ))}
              </select>
            </label>
            <span className="animation-cel-frame-readout">
              Frame {currentCelFrame + 1} / {animationFrameCount}
            </span>
          </div>
        )}

        {timelineMode === "objects" ? (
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
        ) : characterSheetsView ? (
          <div className="animation-character-workspace">
            <aside className="animation-character-sidebar">
              <header className="animation-character-sidebar-heading">
                <div>
                  <strong>Character Library</strong>
                  <small>{project.characterSheets.sheets.length} characters</small>
                </div>
                <button
                  type="button"
                  aria-label="Add character sheet"
                  onClick={addCharacterSheet}
                  disabled={project.characterSheets.sheets.length >= 100}
                >
                  + Add
                </button>
              </header>

              <div className="animation-character-list">
                {project.characterSheets.sheets.map(sheet => (
                  <button
                    type="button"
                    key={sheet.id}
                    className={`animation-character-list-item ${selectedCharacterSheet?.id === sheet.id ? "selected" : ""}`}
                    onClick={() => setSelectedCharacterSheetId(sheet.id)}
                  >
                    <strong>{sheet.name}</strong>
                    <small>
                      {sheet.views.filter(view => view.drawingId || view.imageData).length}/4 views
                      {" · "}{sheet.expressions.length} expressions
                    </small>
                  </button>
                ))}
                {project.characterSheets.sheets.length === 0 && (
                  <div className="animation-character-empty">
                    No character sheets yet. Add a character to begin a model sheet.
                  </div>
                )}
              </div>
              <small className="animation-character-sidebar-help">
                Character references are saved with this animation project.
              </small>
            </aside>

            {selectedCharacterSheet ? (
              <div className="animation-character-content">
                <section className="animation-character-section">
                  <header className="animation-character-section-heading">
                    <div>
                      <strong>Character profile</strong>
                      <small>Name, style, palette and proportions</small>
                    </div>
                    <button
                      type="button"
                      className="animation-character-delete"
                      onClick={deleteSelectedCharacterSheet}
                    >
                      Delete character
                    </button>
                  </header>
                  <div className="animation-character-profile-grid">
                    <label>
                      Character name
                      <input
                        aria-label="Character sheet name"
                        type="text"
                        maxLength={128}
                        value={selectedCharacterSheet.name}
                        onChange={event => updateSelectedCharacterSheet({
                          name: event.currentTarget.value
                        })}
                      />
                    </label>
                    <label>
                      Character palette
                      <select
                        aria-label="Character sheet palette"
                        value={selectedCharacterSheet.paletteId ?? ""}
                        onChange={event => updateSelectedCharacterSheet({
                          paletteId: event.currentTarget.value || null
                        })}
                      >
                        <option value="">No linked palette</option>
                        {project.colorPalettes.map(palette => (
                          <option key={palette.id} value={palette.id}>
                            {palette.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Line style reference
                      <input
                        aria-label="Character line style"
                        type="text"
                        maxLength={1000}
                        value={selectedCharacterSheet.lineStyle}
                        placeholder="e.g. tapered ink, soft pencil..."
                        onChange={event => updateSelectedCharacterSheet({
                          lineStyle: event.currentTarget.value
                        })}
                      />
                    </label>
                    <label>
                      Head units
                      <input
                        aria-label="Character head units"
                        type="number"
                        min="2"
                        max="20"
                        step="0.1"
                        value={selectedCharacterSheet.proportionGuide.headUnits}
                        onChange={event => updateSelectedCharacterSheet({
                          proportionGuide: {
                            ...selectedCharacterSheet.proportionGuide,
                            headUnits: Math.max(
                              2,
                              Math.min(20, Number(event.currentTarget.value) || 7.5)
                            )
                          }
                        })}
                      />
                    </label>
                  </div>
                  <label className="animation-character-wide-field">
                    Character description
                    <textarea
                      aria-label="Character sheet description"
                      rows={2}
                      maxLength={4000}
                      value={selectedCharacterSheet.description}
                      onChange={event => updateSelectedCharacterSheet({
                        description: event.currentTarget.value
                      })}
                    />
                  </label>
                  <label className="animation-character-wide-field">
                    Proportion and placement notes
                    <textarea
                      aria-label="Character proportion notes"
                      rows={2}
                      maxLength={2000}
                      value={selectedCharacterSheet.proportionGuide.notes}
                      onChange={event => updateSelectedCharacterSheet({
                        proportionGuide: {
                          ...selectedCharacterSheet.proportionGuide,
                          notes: event.currentTarget.value
                        }
                      })}
                    />
                  </label>
                </section>

                <section className="animation-character-section">
                  <header className="animation-character-section-heading">
                    <div>
                      <strong>Turnaround sheet</strong>
                      <small>Front, three-quarter, side and rear references</small>
                    </div>
                  </header>
                  <div className="animation-character-view-grid">
                    {selectedCharacterSheet.views.map(view => {
                      const angleLabel = CHARACTER_VIEW_ANGLES.find(
                        item => item.value === view.angle
                      )?.label ?? view.angle;

                      return (
                        <article className="animation-character-reference-card" key={view.id}>
                          <strong>{angleLabel}</strong>
                          {view.imageData ? (
                            <img
                              className="animation-character-reference-image"
                              src={view.imageData}
                              alt={`${selectedCharacterSheet.name} ${angleLabel} reference`}
                            />
                          ) : (
                            <div className="animation-character-reference-placeholder">
                              {view.drawingId
                                ? characterDrawingOptions.find(
                                    item => item.drawing.id === view.drawingId
                                  )?.drawing.name ?? "Linked drawing unavailable"
                                : "No reference attached"}
                            </div>
                          )}
                          <label>
                            Existing cel drawing
                            <select
                              aria-label={`${angleLabel} reference drawing`}
                              value={view.drawingId ?? ""}
                              onChange={event => editCharacterSheetView(view.id, {
                                drawingId: event.currentTarget.value || null,
                                imageData: event.currentTarget.value
                                  ? null
                                  : view.imageData
                              })}
                            >
                              <option value="">No linked drawing</option>
                              {characterDrawingOptions.map(({ drawing, trackName }) => (
                                <option key={drawing.id} value={drawing.id}>
                                  {drawing.name} · {trackName}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label>
                            Import reference image
                            <input
                              aria-label={`${angleLabel} reference image`}
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              onChange={event => {
                                importCharacterViewReference(
                                  view.id,
                                  event.currentTarget.files?.[0]
                                );
                                event.currentTarget.value = "";
                              }}
                            />
                          </label>
                          <label>
                            View notes
                            <textarea
                              aria-label={`${angleLabel} view notes`}
                              rows={2}
                              maxLength={4000}
                              value={view.notes}
                              onChange={event => editCharacterSheetView(view.id, {
                                notes: event.currentTarget.value
                              })}
                            />
                          </label>
                          {(view.imageData || view.drawingId) && (
                            <button
                              type="button"
                              className="animation-character-clear"
                              onClick={() => editCharacterSheetView(view.id, {
                                imageData: null,
                                drawingId: null
                              })}
                            >
                              Clear reference
                            </button>
                          )}
                        </article>
                      );
                    })}
                  </div>
                </section>

                <section className="animation-character-section">
                  <header className="animation-character-section-heading">
                    <div>
                      <strong>Expression sheet</strong>
                      <small>{selectedCharacterSheet.expressions.length} reusable expressions</small>
                    </div>
                  </header>
                  <div className="animation-character-add-row">
                    <input
                      aria-label="New character expression name"
                      type="text"
                      maxLength={128}
                      placeholder="Expression name..."
                      value={newCharacterExpressionName}
                      onChange={event => setNewCharacterExpressionName(
                        event.currentTarget.value
                      )}
                    />
                    <button
                      type="button"
                      onClick={addCharacterExpression}
                      disabled={!newCharacterExpressionName.trim() ||
                        selectedCharacterSheet.expressions.length >= 256}
                    >
                      + Add expression
                    </button>
                  </div>
                  <div className="animation-character-reference-list">
                    {selectedCharacterSheet.expressions.map(expression => (
                      <article className="animation-character-reference-row" key={expression.id}>
                        <label>
                          Expression
                          <input
                            aria-label={`Expression name ${expression.id}`}
                            type="text"
                            maxLength={128}
                            value={expression.name}
                            onChange={event => editCharacterExpression(
                              expression.id,
                              { name: event.currentTarget.value }
                            )}
                          />
                        </label>
                        <label>
                          Cel drawing
                          <select
                            aria-label={`Expression drawing ${expression.id}`}
                            value={expression.drawingId ?? ""}
                            onChange={event => editCharacterExpression(
                              expression.id,
                              { drawingId: event.currentTarget.value || null }
                            )}
                          >
                            <option value="">No linked drawing</option>
                            {characterDrawingOptions.map(({ drawing }) => (
                              <option key={drawing.id} value={drawing.id}>
                                {drawing.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Notes
                          <input
                            aria-label={`Expression notes ${expression.id}`}
                            type="text"
                            maxLength={4000}
                            value={expression.notes}
                            onChange={event => editCharacterExpression(
                              expression.id,
                              { notes: event.currentTarget.value }
                            )}
                          />
                        </label>
                        <button
                          type="button"
                          className="animation-character-clear"
                          aria-label={`Remove expression ${expression.id}`}
                          onClick={() => deleteCharacterExpression(expression.id)}
                        >
                          Remove
                        </button>
                      </article>
                    ))}
                    {selectedCharacterSheet.expressions.length === 0 && (
                      <div className="animation-character-empty">
                        Add expressions such as neutral, happy, angry, surprised and sad.
                      </div>
                    )}
                  </div>
                </section>

                <section className="animation-character-section">
                  <header className="animation-character-section-heading">
                    <div>
                      <strong>Reusable character assets</strong>
                      <small>{selectedCharacterSheet.assets.length} reusable parts, poses and visemes</small>
                    </div>
                  </header>
                  <div className="animation-character-add-row">
                    <input
                      aria-label="New reusable character asset name"
                      type="text"
                      maxLength={128}
                      placeholder="Asset name..."
                      value={newCharacterAssetName}
                      onChange={event => setNewCharacterAssetName(
                        event.currentTarget.value
                      )}
                    />
                    <select
                      aria-label="New reusable character asset kind"
                      value={newCharacterAssetKind}
                      onChange={event => setNewCharacterAssetKind(
                        event.currentTarget.value as CharacterAssetKind
                      )}
                    >
                      {CHARACTER_ASSET_KINDS.map(item => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={addCharacterReusableAsset}
                      disabled={!newCharacterAssetName.trim() ||
                        selectedCharacterSheet.assets.length >= 256}
                    >
                      + Add asset
                    </button>
                  </div>
                  <div className="animation-character-reference-list">
                    {selectedCharacterSheet.assets.map(asset => (
                      <article className="animation-character-reference-row" key={asset.id}>
                        <label>
                          Asset name
                          <input
                            aria-label={`Character asset name ${asset.id}`}
                            type="text"
                            maxLength={128}
                            value={asset.name}
                            onChange={event => editCharacterReusableAsset(
                              asset.id,
                              { name: event.currentTarget.value }
                            )}
                          />
                        </label>
                        <label>
                          Asset type
                          <select
                            aria-label={`Character asset type ${asset.id}`}
                            value={asset.kind}
                            onChange={event => editCharacterReusableAsset(
                              asset.id,
                              { kind: event.currentTarget.value as CharacterAssetKind }
                            )}
                          >
                            {CHARACTER_ASSET_KINDS.map(item => (
                              <option key={item.value} value={item.value}>
                                {item.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Cel drawing
                          <select
                            aria-label={`Character asset drawing ${asset.id}`}
                            value={asset.drawingId ?? ""}
                            onChange={event => editCharacterReusableAsset(
                              asset.id,
                              { drawingId: event.currentTarget.value || null }
                            )}
                          >
                            <option value="">No linked drawing</option>
                            {characterDrawingOptions.map(({ drawing }) => (
                              <option key={drawing.id} value={drawing.id}>
                                {drawing.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          Notes
                          <input
                            aria-label={`Character asset notes ${asset.id}`}
                            type="text"
                            maxLength={4000}
                            value={asset.notes}
                            onChange={event => editCharacterReusableAsset(
                              asset.id,
                              { notes: event.currentTarget.value }
                            )}
                          />
                        </label>
                        <button
                          type="button"
                          className="animation-character-clear"
                          aria-label={`Remove character asset ${asset.id}`}
                          onClick={() => deleteCharacterReusableAsset(asset.id)}
                        >
                          Remove
                        </button>
                      </article>
                    ))}
                    {selectedCharacterSheet.assets.length === 0 && (
                      <div className="animation-character-empty">
                        Add reusable eyes, mouths, hands, body parts, poses or visemes.
                      </div>
                    )}
                  </div>
                </section>
              </div>
            ) : (
              <div className="animation-character-no-selection">
                <strong>No character sheets yet</strong>
                <span>Add a character to create its model sheet and reusable references.</span>
                <button type="button" onClick={addCharacterSheet}>Add character</button>
              </div>
            )}
          </div>
        ) : productionView ? (
          <div className="animation-production-workspace">
            <section className="animation-production-panel animation-production-storyboard">
              <header className="animation-production-panel-heading">
                <div>
                  <strong>Storyboard</strong>
                  <small>{project.production.storyboard.length} shots</small>
                </div>
                <button
                  type="button"
                  aria-label="Add storyboard shot"
                  onClick={addStoryboardShot}
                >
                  + Add Shot
                </button>
              </header>

              <div className="animation-production-shot-list">
                {project.production.storyboard.map(shot => (
                  <button
                    type="button"
                    key={shot.id}
                    className={`animation-production-shot ${selectedStoryboardShotId === shot.id ? "selected" : ""}`}
                    onClick={() => {
                        setInbetweenPreviewPosition(0);
                        setSelectedStoryboardShotId(shot.id);
                      }}
                  >
                    <strong>{shot.title || "Untitled shot"}</strong>
                    <small>
                      Frames {shot.startFrame + 1}–{shot.startFrame + shot.duration}
                      {" · "}{shot.drawingIds.length} linked
                    </small>
                  </button>
                ))}
                {project.production.storyboard.length === 0 && (
                  <div className="animation-production-empty">
                    Add a storyboard shot to plan the scene.
                  </div>
                )}
              </div>

              {selectedStoryboardShot && (
                <div className="animation-production-fields">
                  <label>
                    Shot title
                    <input
                      aria-label="Storyboard shot title"
                      type="text"
                      maxLength={160}
                      value={selectedStoryboardShot.title}
                      onChange={event => editStoryboardShot(
                        selectedStoryboardShot.id,
                        { title: event.currentTarget.value }
                      )}
                    />
                  </label>
                  <label>
                    Description / action
                    <textarea
                      aria-label="Storyboard shot description"
                      rows={3}
                      value={selectedStoryboardShot.description}
                      onChange={event => editStoryboardShot(
                        selectedStoryboardShot.id,
                        { description: event.currentTarget.value }
                      )}
                    />
                  </label>
                  <div className="animation-production-number-row">
                    <label>
                      Start frame
                      <input
                        aria-label="Storyboard shot start frame"
                        type="number"
                        min="1"
                        max={animationFrameCount}
                        value={selectedStoryboardShot.startFrame + 1}
                        onChange={event => editStoryboardShot(
                          selectedStoryboardShot.id,
                          { startFrame: Math.max(0, Math.round(Number(event.currentTarget.value) || 1) - 1) }
                        )}
                      />
                    </label>
                    <label>
                      Duration
                      <input
                        aria-label="Storyboard shot duration"
                        type="number"
                        min="1"
                        max={animationFrameCount}
                        value={selectedStoryboardShot.duration}
                        onChange={event => editStoryboardShot(
                          selectedStoryboardShot.id,
                          { duration: Math.max(1, Math.round(Number(event.currentTarget.value) || 1)) }
                        )}
                      />
                    </label>
                  </div>
                  <button
                    type="button"
                    className="animation-production-action"
                    disabled={!currentCelDrawing && !selectedCelDrawing}
                    onClick={linkCurrentDrawingToShot}
                  >
                    Link current drawing
                  </button>
                  <small className="animation-production-linked">
                    Linked: {selectedStoryboardShot.drawingIds.map(id =>
                      project.celAnimation.tracks.flatMap(track => track.drawings)
                        .find(drawing => drawing.id === id)?.name ?? "Missing drawing"
                    ).join(", ") || "No drawings"}
                  </small>
                  <button
                    type="button"
                    className="animation-production-delete"
                    onClick={deleteStoryboardShot}
                  >
                    Delete shot
                  </button>
                </div>
              )}
            </section>

            <section className="animation-production-panel animation-production-drawing">
              <header className="animation-production-panel-heading">
                <div>
                  <strong>Drawing production</strong>
                  <small>{productionDrawing?.name ?? "Select a drawing"}</small>
                </div>
              </header>

              {productionDrawing && selectedDrawingProduction ? (
                <div className="animation-production-fields">
                  <label>
                    Production stage
                    <select
                      aria-label="Drawing production stage"
                      value={selectedDrawingProduction.stage}
                      onChange={event => updateSelectedDrawingProduction({
                        stage: event.currentTarget.value as AnimeProductionStage
                      })}
                    >
                      {ANIME_PRODUCTION_STAGES.map(item => (
                        <option key={item.value} value={item.value}>{item.label}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Pose role
                    <select
                      aria-label="Drawing pose role"
                      value={selectedDrawingProduction.poseRole}
                      onChange={event => updateSelectedDrawingProduction({
                        poseRole: event.currentTarget.value as AnimePoseRole
                      })}
                    >
                      {ANIME_POSE_ROLES.map(item => (
                        <option key={item.value} value={item.value}>{item.label}</option>
                      ))}
                    </select>
                  </label>
                  {selectedDrawingProduction.sourceDrawingId && (
                    <small className="animation-production-help">
                      Source drawing: {activeCelTrack?.drawings.find(
                        drawing => drawing.id === selectedDrawingProduction.sourceDrawingId
                      )?.name ?? "Source drawing unavailable"}
                    </small>
                  )}
                  <button
                    type="button"
                    className="animation-production-action"
                    aria-label="Create second-key revision"
                    onClick={createSecondKeyRevision}
                    disabled={
                      !activeCelTrack ||
                      activeCelTrack.locked ||
                      nextRevisionStartFrame === null
                    }
                  >
                    Create second-key revision
                  </button>
                  <small className="animation-production-help">
                    {nextRevisionStartFrame === null
                      ? "No free frame is available after this drawing in the selected shot."
                      : `Creates an independent copy at frame ${nextRevisionStartFrame + 1}. The original remains unchanged.`}
                  </small>
                  <button
                    type="button"
                    className="animation-production-action"
                    aria-label="Create cleanup drawing"
                    onClick={createCleanupDrawing}
                    disabled={
                      !activeCelTrack ||
                      activeCelTrack.locked ||
                      nextRevisionStartFrame === null
                    }
                  >
                    Create cleanup drawing
                  </button>
                  <small className="animation-production-help">
                    {nextRevisionStartFrame === null
                      ? "No free frame is available after this drawing in the selected shot."
                      : `Creates an independent cleanup copy at frame ${nextRevisionStartFrame + 1}. The source remains unchanged.`}
                  </small>
                  <label>
                    Production notes
                    <textarea
                      aria-label="Drawing production notes"
                      rows={5}
                      maxLength={4000}
                      value={selectedDrawingProduction.notes}
                      onChange={event => updateSelectedDrawingProduction({
                        notes: event.currentTarget.value
                      })}
                    />
                  </label>
                  <small className="animation-production-help">
                    Stage and pose labels stay attached to this drawing as it moves through the exposure sheet.
                  </small>
                </div>
              ) : (
                <div className="animation-production-empty">
                  Create or select a cel drawing to assign a production stage.
                </div>
              )}
            </section>

            <section className="animation-production-panel animation-production-timing">
              <header className="animation-production-panel-heading">
                <div>
                  <strong>Timing chart</strong>
                  <small>Key pose spacing</small>
                </div>
              </header>

              {selectedDrawingProduction ? (
                <div className="animation-production-fields">
                  <label>
                    Spacing pattern
                    <select
                      aria-label="Timing chart spacing"
                      value={selectedDrawingProduction.timingChart.spacing}
                      onChange={event => updateSelectedDrawingProduction({
                        timingChart: {
                          ...selectedDrawingProduction.timingChart,
                          spacing: event.currentTarget.value as TimingSpacing
                        }
                      })}
                    >
                      {TIMING_SPACING_PRESETS.map(item => (
                        <option key={item.value} value={item.value}>{item.label}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    In-between drawings
                    <input
                      aria-label="Timing chart in-betweens"
                      type="number"
                      min="0"
                      max="8"
                      value={selectedDrawingProduction.timingChart.inbetweenCount}
                      onChange={event => updateSelectedDrawingProduction({
                        timingChart: {
                          ...selectedDrawingProduction.timingChart,
                          inbetweenCount: Math.max(
                            0,
                            Math.min(8, Math.round(Number(event.currentTarget.value) || 0))
                          )
                        }
                      })}
                    />
                  </label>

                  <label>
                    Ending key pose
                    <select
                      aria-label="In-between ending key pose"
                      value={inbetweenEndDrawingId}
                      disabled={inbetweenPreviewMode === "sequence"}
                      onChange={event => {
                        setInbetweenPreviewPosition(0);
                        setInbetweenEndDrawingId(event.currentTarget.value);
                      }}
                    >
                      <option value="">Select a later key pose</option>
                      {inbetweenTargetOptions.map(({ drawing, exposure }) => (
                        <option key={drawing.id} value={drawing.id}>
                          {drawing.name} · frame {exposure.startFrame + 1}
                        </option>
                      ))}
                    </select>
                  </label>

                  <button
                    type="button"
                    className="animation-production-action"
                    aria-label="Generate in-betweens"
                    onClick={generateInbetweenDrawings}
                    disabled={
                      !activeCelTrack ||
                      activeCelTrack.locked ||
                      !selectedStoryboardShot ||
                      !inbetweenTarget ||
                      inbetweenPlannedFrames.length === 0
                    }
                  >
                    Generate in-betweens
                  </button>
                  <small className="animation-production-help">
                    {selectedStoryboardShot
                      ? inbetweenPlannedFrames.length > 0
                        ? `Creates ${inbetweenPlannedFrames.length} editable Douga cel${inbetweenPlannedFrames.length === 1 ? "" : "s"} at frames ${inbetweenPlannedFrames.map(frame => frame + 1).join(", ")}.`
                        : "Choose a later key pose with free frames inside the selected storyboard shot."
                      : "Select a storyboard shot before generating in-betweens."}
                  </small>

                  <div className="animation-inbetween-preview">
                    <div className="animation-inbetween-preview-heading">
                      <strong>In-between playback</strong>
                      <small>Temporary preview · does not create cels</small>
                    </div>

                    <label className="animation-inbetween-preview-mode">
                      Preview mode
                      <select
                        aria-label="In-between preview mode"
                        value={inbetweenPreviewMode}
                        onChange={event => {
                          setInbetweenPreviewPosition(0);
                          setInbetweenPreviewMode(
                            event.currentTarget.value as "pair" | "sequence"
                          );
                        }}
                      >
                        <option value="pair">Single transition</option>
                        <option
                          value="sequence"
                          disabled={inbetweenSequenceKeyPoses.length < 2}
                        >
                          Shot sequence · {inbetweenSequenceKeyPoses.length} poses
                        </option>
                      </select>
                    </label>

                    {inbetweenPreviewMode === "sequence" && (
                      <div
                        className="animation-inbetween-sequence-keys"
                        aria-label="Shot sequence key poses"
                      >
                        {inbetweenSequenceKeyPoses.map((pose, index) => (
                          <button
                            type="button"
                            key={pose.exposure.id}
                            className="animation-inbetween-sequence-key"
                            data-sequence-key={pose.exposure.id}
                            data-sequence-frame={pose.frame}
                            data-sequence-hold-end={pose.endFrameExclusive - 1}
                            aria-label={`Jump to sequence key ${index + 1}: ${pose.drawing.name}`}
                            aria-current={
                              inbetweenSequenceSegment?.sourcePose.exposure.id ===
                                pose.exposure.id
                                ? "step"
                                : undefined
                            }
                            onClick={() => setInbetweenPreviewPosition(
                              (pose.frame - (selectedStoryboardShot?.startFrame ?? 0)) /
                                Math.max(1, (selectedStoryboardShot?.duration ?? 1) - 1)
                            )}
                          >
                            <strong>Key {index + 1}</strong>
                            <small>F{pose.frame + 1} · {pose.drawing.name}</small>
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="animation-inbetween-preview-stage">
                      {inbetweenPreviewSvg ? (
                        <img
                          src={inbetweenPreviewSvg}
                          alt="Live interpolated drawing preview"
                          draggable={false}
                        />
                      ) : (
                        <span>Select a source pose and an ending key pose to preview.</span>
                      )}
                    </div>

                    <div className="animation-inbetween-preview-controls">
                      <button
                        type="button"
                        aria-label="Previous preview frame"
                        title="Step one frame backward"
                        disabled={!inbetweenPreviewSvg}
                        onClick={() => stepInbetweenPreviewFrame(-1)}
                      >
                        −1f
                      </button>

                      <button
                        type="button"
                        aria-label={inbetweenPreviewPlaying ? "Pause in-between preview" : "Play in-between preview"}
                        title={inbetweenPreviewPlaying ? "Pause preview" : "Play preview"}
                        disabled={!inbetweenPreviewSvg}
                        onClick={() => setInbetweenPreviewPlaying(value => !value)}
                      >
                        {inbetweenPreviewPlaying
                          ? <Pause size={14}/>
                          : <Play size={14}/>}
                      </button>

                      <button
                        type="button"
                        aria-label="Next preview frame"
                        title="Step one frame forward"
                        disabled={!inbetweenPreviewSvg}
                        onClick={() => stepInbetweenPreviewFrame(1)}
                      >
                        +1f
                      </button>

                      <label>
                        Speed
                        <select
                          aria-label="In-between preview speed"
                          value={inbetweenPreviewSpeed}
                          onChange={event => setInbetweenPreviewSpeed(
                            Number(event.currentTarget.value)
                          )}
                          disabled={!inbetweenPreviewSvg}
                        >
                          <option value={0.25}>0.25×</option>
                          <option value={0.5}>0.5×</option>
                          <option value={1}>1×</option>
                          <option value={2}>2×</option>
                        </select>
                      </label>
                    </div>

                    <label className="animation-inbetween-preview-progress">
                      <span>
                        Progress
                        <strong>{Math.round(inbetweenPreviewProgress * 100)}%</strong>
                      </span>
                      <input
                        type="range"
                        aria-label="In-between preview progress"
                        min="0"
                        max="1000"
                        step="1"
                        value={Math.round(inbetweenPreviewProgress * 1000)}
                        disabled={!inbetweenPreviewSvg}
                        onChange={event => setInbetweenPreviewPosition(
                          Number(event.currentTarget.value) / 1000
                        )}
                      />
                    </label>

                      <div
                        className="animation-inbetween-preview-readout"
                        data-preview-mode={inbetweenPreviewMode}
                        data-sequence-from={
                          inbetweenPreviewMode === "sequence"
                            ? inbetweenSequenceSegment?.sourcePose.exposure.id ?? ""
                            : undefined
                        }
                        data-sequence-to={
                          inbetweenPreviewMode === "sequence"
                            ? inbetweenSequenceSegment?.targetPose.exposure.id ?? ""
                            : undefined
                        }
                        data-sequence-index={
                          inbetweenPreviewMode === "sequence"
                            ? inbetweenSequenceSegment?.index ?? -1
                            : undefined
                        }
                        data-sequence-shot-start={
                          inbetweenPreviewMode === "sequence"
                            ? selectedStoryboardShot?.startFrame ?? 0
                            : undefined
                        }
                        data-sequence-shot-duration={
                          inbetweenPreviewMode === "sequence"
                            ? selectedStoryboardShot?.duration ?? 1
                            : undefined
                        }
                      >
                        {inbetweenPreviewMode === "sequence"
                          ? inbetweenSequenceSegment && selectedStoryboardShot
                            ? `Shot frame ${(inbetweenSequenceFrame + 1).toFixed(1)} · Key ${inbetweenSequenceSegment.index + 1} → ${Math.min(inbetweenSequenceSegment.index + 2, inbetweenSequenceKeyPoses.length)} of ${inbetweenSequenceKeyPoses.length}`
                            : "Select a storyboard shot with at least two linked, exposed key poses."
                          : inbetweenSourceExposure && inbetweenTarget
                            ? `Frame ${(inbetweenSourceExposure.startFrame + 1 + inbetweenPreviewProgress * (inbetweenTarget.exposure.startFrame - inbetweenSourceExposure.startFrame)).toFixed(1)} · Target frame ${inbetweenTarget.exposure.startFrame + 1}`
                            : "Waiting for key poses"}
                      </div>
                  </div>

                  <svg
                    className="animation-timing-chart"
                    viewBox="0 0 300 100"
                    role="img"
                    aria-label="Timing chart preview"
                  >
                    <line x1="18" y1="43" x2="282" y2="43" className="animation-timing-chart-line"/>
                    <circle cx="18" cy="43" r="8" className="animation-timing-chart-key"/>
                    {getTimingChartPositions(selectedDrawingProduction.timingChart).map((position, index) => (
                      <g key={`timing-inbetween-${index}`} data-timing-inbetween>
                        <line
                          x1={18 + position * 264}
                          y1="43"
                          x2={18 + position * 264}
                          y2="25"
                          className="animation-timing-chart-stem"
                        />
                        <circle
                          cx={18 + position * 264}
                          cy="43"
                          r="4.5"
                          className="animation-timing-chart-inbetween"
                        />
                      </g>
                    ))}
                    <circle cx="282" cy="43" r="8" className="animation-timing-chart-key"/>
                    <text x="18" y="76" textAnchor="start">Key pose</text>
                    <text x="282" y="76" textAnchor="end">Next key</text>
                  </svg>

                  <small className="animation-production-help">
                    Generated Douga cels contain interpolated artwork and remain editable. Refine individual drawings with onion skin after generation.
                  </small>
                </div>
              ) : (
                <div className="animation-production-empty">
                  Select a drawing to edit its timing chart.
                </div>
              )}
            </section>
          </div>
        ) : (
          <div className="animation-cel-workspace">
            <div className="animation-cel-bank">
              <div className="animation-cel-bank-heading">
                Drawing bank ({activeCelTrack?.drawings.length ?? 0})
              </div>
              {activeCelTrack?.drawings.map((drawing, index) => (
                <button
                  type="button"
                  key={drawing.id}
                  className={`animation-cel-bank-item ${selectedCelDrawingId === drawing.id ? "selected" : ""}`}
                  data-cel-drawing-id={drawing.id}
                  onClick={() => {
                    setInbetweenPreviewPosition(0);
                    setSelectedCelDrawingId(drawing.id);
                    setCelDrawingMode(false);
                    setCelColorMode(false);
                    setCelBucketMode(false);
                    setCelColorDraft([]);
                    setCelColorDraftDrawingId("");
                  }}
                >
                  <span>{drawing.name || `Drawing ${index + 1}`}</span>
                  <small>
                    {drawing.shapes.length} shapes · {getDrawingProduction(project.production, drawing.id).stage}
                  </small>
                </button>
              ))}
              {activeCelTrack?.drawings.length === 0 && (
                <div className="animation-cel-bank-empty">
                  Create a drawing to start animating.
                </div>
              )}
            </div>

            <div className="animation-cel-timeline">
              <div className="animation-cel-track-title">
                {activeCelTrack?.name ?? "Animation Layer"}
                <span>Exposure sheet · frames</span>
              </div>
              <div className="animation-cel-timeline-scroll">
                <div
                  className="animation-cel-timeline-inner"
                  style={{ width: `${Math.max(720, animationFrameCount * 12)}px` }}
                >
                  <div className="animation-cel-ruler">
                    {Array.from(
                      { length: Math.ceil(animationFrameCount / 5) },
                      (_, index) => index * 5
                    ).map(frame => (
                      <span key={frame} style={{ left: `${frame * 12}px` }}>
                        {frame + 1}
                      </span>
                    ))}
                  </div>
                  <div className="animation-cel-exposure-lane">
                    <div
                      className="animation-cel-playhead"
                      style={{ left: `${currentCelFrame * 12}px` }}
                    />
                    {activeCelTrack?.exposures.map(exposure => {
                      const drawing = exposure.drawingId
                        ? activeCelTrack.drawings.find(item => item.id === exposure.drawingId)
                        : null;
                      return (
                        <button
                          type="button"
                          key={exposure.id}
                          className={`animation-cel-exposure ${drawing ? "" : "blank"} ${selectedCelDrawingId === exposure.drawingId ? "selected" : ""}`}
                          style={{
                            left: `${exposure.startFrame * 12}px`,
                            width: `${Math.max(12, exposure.duration * 12)}px`
                          }}
                          title={`${drawing?.name ?? "Blank exposure"} · frames ${exposure.startFrame + 1}–${exposure.startFrame + exposure.duration}`}
                          onClick={() => {
                            setInbetweenPreviewPosition(0);
                            setSelectedCelDrawingId(exposure.drawingId ?? "");
                            setCelDrawingMode(false);
                            seek(exposure.startFrame / project.fps);
                          }}
                        >
                          {drawing?.name ?? "Blank"}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
