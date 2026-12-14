import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { zipSync } from "fflate";
import { spawn, spawnSync } from "node:child_process";
import { pipeline } from "node:stream/promises";
import { backupValidAutosave, readAutosaveWithBackup } from "./projectStorage.mjs";
import { migrateLegacyVideoStorage, resolveVideoStorageRoot } from "./video-storage.mjs";
import { createStudioModuleManager } from "../electron/studio-module-manager.mjs";

const PORT = Number(process.env.KATZ_API_PORT || 4318);
const FFMPEG = process.env.KATZ_FFMPEG_PATH || "ffmpeg";
const FFPROBE = process.env.KATZ_FFPROBE_PATH || "ffprobe";
const WEB_ROOT = process.env.KATZ_WEB_ROOT
  ? path.resolve(process.env.KATZ_WEB_ROOT)
  : null;

const studioModuleManager =
  process.env.KATZ_STUDIO_MODULES_ROOT &&
  process.env.KATZ_STUDIO_APP_VERSION
    ? createStudioModuleManager({
        modulesRoot: process.env.KATZ_STUDIO_MODULES_ROOT,
        appVersion: process.env.KATZ_STUDIO_APP_VERSION,
      })
    : null;

function createSharedWebAssetSet(webRoot) {
  if (!webRoot) return new Set();

  const manifestPath = path.join(webRoot, ".vite", "manifest.json");
  if (!fs.existsSync(manifestPath)) return new Set();

  try {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    const coreEntry = manifest["index.html"]
      ? "index.html"
      : Object.entries(manifest).find(([, record]) =>
          record.isEntry && !record.isDynamicEntry
        )?.[0];

    if (!coreEntry || !manifest[coreEntry]) return new Set();

    function collectGraph(entryKey, includeDynamicImports) {
      const visited = new Set();
      const files = new Set();

      function visit(key) {
        if (visited.has(key)) return;

        const record = manifest[key];
        if (!record) {
          throw new Error(`Missing Vite manifest dependency: ${key}`);
        }

        visited.add(key);

        for (const file of [
          record.file,
          ...(Array.isArray(record.css) ? record.css : []),
          ...(Array.isArray(record.assets) ? record.assets : []),
        ]) {
          if (typeof file === "string") files.add(file);
        }

        for (const dependency of record.imports ?? []) {
          if (dependency !== coreEntry) visit(dependency);
        }

        if (includeDynamicImports) {
          for (const dependency of record.dynamicImports ?? []) {
            if (dependency !== coreEntry) visit(dependency);
          }
        }
      }

      visit(entryKey);
      return files;
    }

    const coreFiles = collectGraph(coreEntry, false);
    const moduleEntries = {
      animating: "src/components/AnimationStudio.tsx",
      video: "src/components/VideoStudio.tsx",
      music: "src/components/MusicStudio.tsx",
    };
    const owners = new Map();

    for (const [moduleId, entryKey] of Object.entries(moduleEntries)) {
      if (!manifest[entryKey]) {
        throw new Error(`Missing studio entry in Vite manifest: ${entryKey}`);
      }

      for (const file of collectGraph(entryKey, true)) {
        const fileOwners = owners.get(file) ?? new Set();
        fileOwners.add(moduleId);
        owners.set(file, fileOwners);
      }
    }

    const shared = new Set(coreFiles);

    for (const [file, fileOwners] of owners) {
      if (fileOwners.size > 1) shared.add(file);
    }

    return shared;
  } catch (error) {
    console.error("[KatZ Modules] Could not build shared asset allowlist:", error);
    return new Set();
  }
}

const SHARED_WEB_ASSETS = createSharedWebAssetSet(WEB_ROOT);

function readOptionalModuleAssetSet(webRoot) {
  if (!webRoot) return new Set();

  const reportPath = path.join(
    webRoot,
    "studio-modules.optional-assets.json",
  );

  if (!fs.existsSync(reportPath)) return new Set();

  try {
    const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));

    if (
      report.schemaVersion !== 1 ||
      !Array.isArray(report.assets) ||
      !report.assets.every(value =>
        typeof value === "string" &&
        value.startsWith("assets/") &&
        !value.includes("..") &&
        !value.includes("\\\\")
      )
    ) {
      throw new Error("Optional module asset report is invalid.");
    }

    return new Set(report.assets);
  } catch (error) {
    console.error("[KatZ Modules] Optional asset report could not be read:", error);
    return new Set();
  }
}

const OPTIONAL_WEB_ASSETS = readOptionalModuleAssetSet(WEB_ROOT);

function serveUnavailableOptionalModuleAsset(req, res, url) {
  if (
    !url.pathname.startsWith("/assets/") ||
    (req.method !== "GET" && req.method !== "HEAD")
  ) {
    return false;
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(url.pathname);
  } catch {
    return false;
  }

  const relativePath = decodedPath.slice(1);

  if (!OPTIONAL_WEB_ASSETS.has(relativePath)) return false;

  const body = JSON.stringify({
    error: "This optional Studio module is not installed.",
  });

  res.writeHead(404, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });

  res.end(req.method === "HEAD" ? undefined : body);
  return true;
}

const ROOT = resolveVideoStorageRoot();

if (process.platform === "linux") {
  migrateLegacyVideoStorage({
    legacyRoot: path.join(os.homedir(), ".katz-studio", "video-studio"),
    destinationRoot: ROOT,
  });
}
const MEDIA = path.join(ROOT, "media");
const PROXIES = path.join(ROOT, "proxies");
const EXPORTS = path.join(ROOT, "exports");
const INDEX = path.join(ROOT, "media.json");
const PROJECTS = path.join(ROOT, "projects");
const PROJECT_BACKUPS = path.join(PROJECTS, "backups");
const AUTOSAVE = path.join(PROJECTS, "autosave.json");
const AUTOSAVE_BACKUP = path.join(PROJECTS, "autosave.previous.json");

fs.mkdirSync(MEDIA, { recursive: true });
fs.mkdirSync(PROXIES, { recursive: true });
fs.mkdirSync(EXPORTS, { recursive: true });
fs.mkdirSync(PROJECTS, { recursive: true });
fs.mkdirSync(PROJECT_BACKUPS, { recursive: true });

const jobs = new Map();
const proxyJobs = new Map();
const activeProxyJobs = new Map();
const animationExportJobs = new Map();
let assets = [];

try {
  assets = JSON.parse(fs.readFileSync(INDEX, "utf8"));
} catch {
  assets = [];
}

const saveAssets = () => {
  const tmp = INDEX + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(assets, null, 2));
  fs.renameSync(tmp, INDEX);
};


const validProjectId = id =>
  typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id);

const validateProjectDocument = document => {
  if (
    !document ||
    document.schemaVersion !== 1 ||
    typeof document.id !== "string" ||
    typeof document.name !== "string" ||
    !Array.isArray(document.clips) ||
    !Array.isArray(document.tracks) ||
    !document.settings ||
    typeof document.settings !== "object"
  ) {
    throw new Error("Invalid or unsupported KatZ Studio project document.");
  }
};

const writeProjectFile = (file, document, makeBackup = false) => {
  validateProjectDocument(document);

  let previous = null;
  if (fs.existsSync(file)) {
    try {
      previous = JSON.parse(fs.readFileSync(file, "utf8"));
    } catch {
      previous = null;
    }
  }

  if (makeBackup && previous) {
    const id = path.basename(file, ".json");
    const backupName = `${id}-${Date.now()}.json`;
    fs.copyFileSync(file, path.join(PROJECT_BACKUPS, backupName));

    const oldBackups = fs.readdirSync(PROJECT_BACKUPS)
      .filter(name => name.startsWith(`${id}-`) && name.endsWith(".json"))
      .sort();

    for (const old of oldBackups.slice(0, Math.max(0, oldBackups.length - 15))) {
      fs.unlinkSync(path.join(PROJECT_BACKUPS, old));
    }
  }

  const now = new Date().toISOString();
  const saved = {
    ...document,
    createdAt: previous?.createdAt || document.createdAt || now,
    updatedAt: now
  };

  const temporary = `${file}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(saved, null, 2));
  fs.renameSync(temporary, file);
  return saved;
};

const projectSummary = document => ({
  id: document.id,
  name: document.name,
  updatedAt: document.updatedAt || document.createdAt || "",
  clipCount: Array.isArray(document.clips) ? document.clips.length : 0
});

const send = (res, code, data) => {
  res.writeHead(code, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": res.getHeader("Access-Control-Allow-Origin") || "http://localhost:5173",
    "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,X-File-Name,X-File-Type,X-Asset-Kind,X-Asset-Name,X-Asset-Size,X-Asset-Duration,X-Asset-Width,X-Asset-Height,X-Asset-Sha256",
  });
  res.end(JSON.stringify(data));
};

const safeNumber = (n, fallback = 0) => {
  const value = Number(n);
  return Number.isFinite(value) ? value : fallback;
};

const encoderTest = (encoder) => {
  const result = spawnSync(FFMPEG, [
    "-hide_banner", "-loglevel", "error",
    "-f", "lavfi", "-i", "color=c=black:s=256x256:r=30:d=1",
    "-frames:v", "1", "-c:v", encoder, "-f", "null", "-"
  ], { encoding: "utf8", timeout: 12000 });
  return result.status === 0;
};

const hardware = {
  h264: encoderTest("h264_nvenc"),
  hevc: encoderTest("hevc_nvenc"),
};

const parseRate = value => {
  const parts = String(value || "").split("/").map(Number);
  const numerator = parts[0];
  const denominator = parts.length > 1 ? parts[1] : 1;
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return 0;
  return numerator / denominator;
};

const probe = (file) => {
  const result = spawnSync(FFPROBE, [
    "-v", "error",
    "-show_entries",
    "format=duration,bit_rate:stream=codec_type,codec_name,width,height,avg_frame_rate,r_frame_rate,bit_rate,sample_rate,channels,channel_layout",
    "-of", "json", file
  ], { encoding: "utf8", timeout: 15000 });

  if (result.status !== 0) return {};
  try {
    const data = JSON.parse(result.stdout);
    const streams = data.streams || [];
    const video = streams.find(s => s.codec_type === "video");
    const audio = streams.find(s => s.codec_type === "audio");

    return {
      duration: safeNumber(data.format?.duration),
      width: video?.width || 0,
      height: video?.height || 0,
      hasAudio: Boolean(audio),
      videoCodec: video?.codec_name || "",
      videoBitrate: safeNumber(video?.bit_rate),
      sourceFps: parseRate(video?.avg_frame_rate) || parseRate(video?.r_frame_rate),
      audioCodec: audio?.codec_name || "",
      audioBitrate: safeNumber(audio?.bit_rate),
      audioSampleRate: safeNumber(audio?.sample_rate),
      audioChannels: safeNumber(audio?.channels),
      audioChannelLayout: audio?.channel_layout || "",
      formatBitrate: safeNumber(data.format?.bit_rate),
    };
  } catch {
    return {};
  }
};

const mimeFor = (file) => {
  const ext = path.extname(file).toLowerCase();
  const map = {
    ".mp4": "video/mp4", ".mov": "video/quicktime",
    ".mkv": "video/x-matroska", ".webm": "video/webm",
    ".avi": "video/x-msvideo", ".mp3": "audio/mpeg",
    ".wav": "audio/wav", ".flac": "audio/flac",
    ".m4a": "audio/mp4", ".aac": "audio/aac",
    ".ogg": "audio/ogg", ".opus": "audio/opus",
    ".png": "image/png", ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg", ".webp": "image/webp",
    ".gif": "image/gif", ".bmp": "image/bmp",
  };
  return map[ext] || "application/octet-stream";
};

const hashFile = file => new Promise((resolve, reject) => {
  const hash = crypto.createHash("sha256");
  const stream = fs.createReadStream(file);
  stream.on("data", chunk => hash.update(chunk));
  stream.on("error", reject);
  stream.on("end", () => resolve(hash.digest("hex")));
});


const parseBody = (req) => new Promise((resolve, reject) => {
  let body = "";
  req.on("data", chunk => {
    body += chunk;
    if (Buffer.byteLength(body, 'utf8') > 20 * 1024 * 1024) {
      reject(new Error("Request too large"));
      req.destroy();
    }
  });
  req.on("end", () => {
    try { resolve(JSON.parse(body)); }
    catch { reject(new Error("Invalid JSON")); }
  });
  req.on("error", reject);
});

function startExport(request) {
  const settings = request.settings || {};
  const width = Math.round(safeNumber(settings.width, 1920));
  const height = Math.round(safeNumber(settings.height, 1080));
  const fps = safeNumber(settings.fps, 30);
  const bitrate = safeNumber(settings.bitrate, 12);

  if (
    width < 16 || height < 16 ||
    width > 7680 || height > 7680 ||
    width * height > 7680 * 4320 ||
    fps < 1 || fps > 60 ||
    bitrate < 1 || bitrate > 300
  ) {
    throw new Error("Export settings are outside supported limits.");
  }

  if (!Array.isArray(request.clips) || request.clips.length === 0) {
    throw new Error("Add at least one clip to the timeline.");
  }

  const clips = request.clips.map(clip => {
    const title = clip.title == null ? null : (() => {
      const value = clip.title;
      if (
        !value ||
        typeof value !== "object" ||
        Array.isArray(value) ||
        typeof value.text !== "string"
      ) {
        throw new Error("A title clip has invalid title settings.");
      }

      const normalizeColor = (candidate, fallback) =>
        typeof candidate === "string" && /^#[0-9a-f]{6}$/i.test(candidate)
          ? candidate.toLowerCase()
          : fallback;

      const fontFamilies = [
        "DejaVu Sans",
        "DejaVu Serif",
        "DejaVu Sans Mono"
      ];

      return {
        text: value.text.slice(0, 2000).replace(/\\0/g, ""),
        fontFamily: fontFamilies.includes(value.fontFamily)
          ? value.fontFamily
          : "DejaVu Sans",
        fontSize: Math.max(2, Math.min(35, safeNumber(value.fontSize, 8))),
        color: normalizeColor(value.color, "#ffffff"),
        align: ["left", "center", "right"].includes(value.align)
          ? value.align
          : "center",
        verticalAlign: ["top", "center", "bottom"].includes(value.verticalAlign)
          ? value.verticalAlign
          : "center",
        backgroundEnabled: value.backgroundEnabled === true,
        backgroundColor: normalizeColor(value.backgroundColor, "#000000")
      };
    })();

    const normalizeEffect = value => {
      if (!value || typeof value !== "object" || Array.isArray(value)) {
        return undefined;
      }
      return {
        brightness: Math.max(-100, Math.min(100, safeNumber(value.brightness, 0))),
        contrast: Math.max(0, Math.min(200, safeNumber(value.contrast, 100))),
        saturation: Math.max(0, Math.min(200, safeNumber(value.saturation, 100))),
        blur: Math.max(0, Math.min(20, safeNumber(value.blur, 0))),
        exposure: Math.max(-5, Math.min(5, safeNumber(value.exposure, 0))),
        temperature: Math.max(-100, Math.min(100, safeNumber(value.temperature, 0))),
        tint: Math.max(-100, Math.min(100, safeNumber(value.tint, 0)))
      };
    };

    const effects = normalizeEffect(clip.effects);
    const inheritedEffects = (
      Array.isArray(clip.inheritedEffects) ? clip.inheritedEffects : []
    ).slice(-4).map(normalizeEffect).filter(Boolean);

    const normalizeEffectFrames = frames => (Array.isArray(frames) ? frames : [])
      .slice(0, 2000)
      .map(frame => ({
        time: Math.max(0, Math.min(14400, safeNumber(frame?.time))),
        brightness: Math.max(-100, Math.min(100, safeNumber(frame?.brightness, 0))),
        contrast: Math.max(0, Math.min(200, safeNumber(frame?.contrast, 100))),
        saturation: Math.max(0, Math.min(200, safeNumber(frame?.saturation, 100))),
        blur: Math.max(0, Math.min(20, safeNumber(frame?.blur, 0))),
        exposure: Math.max(-5, Math.min(5, safeNumber(frame?.exposure, 0))),
        temperature: Math.max(-100, Math.min(100, safeNumber(frame?.temperature, 0))),
        tint: Math.max(-100, Math.min(100, safeNumber(frame?.tint, 0))),
        easing: ["linear", "ease-in", "ease-out", "ease-in-out"].includes(frame?.easing)
          ? frame.easing
          : "linear"
      }))
      .sort((a, b) => a.time - b.time);

    const effectKeyframes = normalizeEffectFrames(clip.effectKeyframes);
    const inheritedEffectAnimations = (
      Array.isArray(clip.inheritedEffectAnimations)
        ? clip.inheritedEffectAnimations
        : []
    ).slice(-4).map(layer => ({
      offset: Math.max(-14400, Math.min(14400, safeNumber(layer?.offset))),
      effects: normalizeEffect(layer?.effects) || {
        brightness: 0, contrast: 100, saturation: 100, blur: 0,
        exposure: 0, temperature: 0, tint: 0
      },
      keyframes: normalizeEffectFrames(layer?.keyframes)
    }));

    const asset = title
      ? {
          id: clip.id,
          name: "Title clip",
          kind: "title",
          file: null,
          hasAudio: false
        }
      : assets.find(item => item.id === clip.assetId);

    if (!asset) throw new Error("A timeline asset is missing.");
    const start = Math.max(0, safeNumber(clip.start));
    const duration = Math.max(0.05, safeNumber(clip.duration, 5));
    const sourceStart = Math.max(0, safeNumber(clip.sourceStart));
    if (start + duration > 14400) throw new Error("Maximum timeline duration is four hours.");
    const normalizeFrames = frames => (Array.isArray(frames) ? frames : [])
      .map(frame => ({
        time: Math.max(0, Math.min(14400, safeNumber(frame?.time))),
        x: Math.max(-100, Math.min(100, safeNumber(frame?.x))),
        y: Math.max(-100, Math.min(100, safeNumber(frame?.y))),
        scale: Math.max(0.1, Math.min(3, safeNumber(frame?.scale, 1))),
        opacity: Math.max(0, Math.min(1, safeNumber(frame?.opacity, 1))),
        volume: Math.max(0, Math.min(3, safeNumber(frame?.volume, 1))),
        easing: ["linear", "ease-in", "ease-out", "ease-in-out"].includes(frame?.easing)
          ? frame.easing
          : "linear",
      }))
      .sort((a, b) => a.time - b.time);

    const keyframes = normalizeFrames(clip.keyframes);
    const inheritedAnimations = (
      Array.isArray(clip.inheritedAnimations) ? clip.inheritedAnimations : []
    ).map(layer => ({
      offset: Math.max(0, Math.min(14400, safeNumber(layer?.offset))),
      keyframes: normalizeFrames(layer?.keyframes)
    }));
    const inheritedCrossDissolves = (
      Array.isArray(clip.inheritedCrossDissolves) ? clip.inheritedCrossDissolves : []
    ).map(layer => ({
      offset: Math.max(-14400, Math.min(14400, safeNumber(layer?.offset))),
      duration: Math.max(0, Math.min(duration, safeNumber(layer?.duration)))
    })).filter(layer => layer.duration > 0);
    const allowedTransitionTypes = [
      "cross-dissolve", "fade-through-black", "wipe"
    ];
    const inheritedClipTransitions = (
      Array.isArray(clip.inheritedClipTransitions)
        ? clip.inheritedClipTransitions
        : []
    ).map(layer => ({
      offset: Math.max(-14400, Math.min(14400, safeNumber(layer?.offset))),
      duration: Math.max(0, Math.min(duration, safeNumber(layer?.duration))),
      type: allowedTransitionTypes.includes(layer?.type)
        ? layer.type
        : "cross-dissolve",
      direction: ["left", "right", "up", "down"].includes(layer?.direction)
        ? layer.direction
        : "left",
      edge: layer?.edge === "out" ? "out" : "in"
    })).filter(layer => layer.duration > 0);

    return {
      ...clip, asset, title, effects, inheritedEffects,
      effectKeyframes, inheritedEffectAnimations, start, duration, sourceStart,
      volume: Math.max(0, Math.min(3, safeNumber(clip.volume, 1))),
      fadeIn: Math.max(0, Math.min(duration, safeNumber(clip.fadeIn))),
      fadeOut: Math.max(0, Math.min(duration, safeNumber(clip.fadeOut))),
      crossDissolveIn: Math.max(0, Math.min(duration, safeNumber(clip.crossDissolveIn))),
      transitionInType: allowedTransitionTypes.includes(clip.transitionInType)
        ? clip.transitionInType
        : "cross-dissolve",
      transitionDirection: ["left", "right", "up", "down"].includes(clip.transitionDirection)
        ? clip.transitionDirection
        : "left",
      transitionOutType: clip.transitionOutType === "fade-through-black"
        ? "fade-through-black"
        : undefined,
      transitionOutDuration: Math.max(
        0,
        Math.min(duration, safeNumber(clip.transitionOutDuration))
      ),
      inheritedCrossDissolves,
      inheritedClipTransitions,
      keyframes,
      inheritedAnimations,
      inheritedVolumeScale: Math.max(
        0,
        Math.min(81, safeNumber(clip.inheritedVolumeScale, 1))
      ),
    };
  });

  const duration = Math.max(...clips.map(c => c.start + c.duration));
  const id = crypto.randomUUID();
  const output = path.join(EXPORTS, `${id}.mp4`);
  const fpsArg = String(fps);
  const fmt = n => Number(n).toFixed(4).replace(/\.?0+$/, "") || "0";


  function keyframeExpression(clip, property, fallback, localClock = false, timeVariable = "t") {
    const frames = (clip.keyframes || []).slice().sort((a, b) => a.time - b.time);
    if (!frames.length) return fmt(fallback);

    const clock = localClock ? timeVariable : `(${timeVariable}-${fmt(clip.start)})`;
    let expression = fmt(frames[frames.length - 1][property]);

    for (let i = frames.length - 2; i >= 0; i--) {
      const a = frames[i];
      const b = frames[i + 1];
      const span = Math.max(0.0001, b.time - a.time);
      const from = fmt(a[property]);
      const to = fmt(b[property]);
      const ratio = `(${clock}-${fmt(a.time)})/${fmt(span)}`;
      let easedRatio = ratio;

      switch (a.easing) {
        case "ease-in":
          easedRatio = `pow(${ratio},3)`;
          break;
        case "ease-out":
          easedRatio = `(1-pow(1-(${ratio}),3))`;
          break;
        case "ease-in-out":
          easedRatio =
            `if(lt(${ratio},0.5),4*pow(${ratio},3),` +
            `1-pow(2-2*(${ratio}),3)/2)`;
          break;
        default:
          break;
      }

      const interpolated =
        `(${from}+(${to}-${from})*(${easedRatio}))`;
      expression = `if(lt(${clock},${fmt(b.time)}),${interpolated},${expression})`;
    }

    return `if(lt(${clock},${fmt(frames[0].time)}),${fmt(frames[0][property])},${expression})`;
  }

  function inheritedKeyframeExpression(
    layer,
    property,
    fallback,
    localClock = false,
    timeVariable = "t",
    clipStart = 0
  ) {
    return keyframeExpression({
      start: clipStart - safeNumber(layer.offset),
      keyframes: layer.keyframes || []
    }, property, fallback, localClock, timeVariable);
  }

  function effectKeyframeExpression(frames, property, fallback, clock) {
    if (!frames?.length) return fmt(fallback);
    let expression = fmt(frames[frames.length - 1][property]);

    for (let i = frames.length - 2; i >= 0; i--) {
      const a = frames[i];
      const b = frames[i + 1];
      const span = Math.max(0.0001, b.time - a.time);
      const ratio = "(" + clock + "-" + fmt(a.time) + ")/" + fmt(span);
      let eased = ratio;

      if (a.easing === "ease-in") eased = "pow(" + ratio + ",3)";
      if (a.easing === "ease-out") eased = "(1-pow(1-(" + ratio + "),3))";
      if (a.easing === "ease-in-out") {
        eased = "if(lt(" + ratio + ",0.5),4*pow(" + ratio +
          ",3),1-pow(2-2*(" + ratio + "),3)/2)";
      }

      const from = fmt(a[property]);
      const to = fmt(b[property]);
      const value = "(" + from + "+(" + to + "-" + from + ")*(" + eased + "))";
      expression = "if(lt(" + clock + "," + fmt(b.time) + ")," +
        value + "," + expression + ")";
    }

    return "if(lt(" + clock + "," + fmt(frames[0].time) + ")," +
      fmt(frames[0][property]) + "," + expression + ")";
  }

  function effectValueAt(frames, property, fallback, time) {
    if (!frames?.length) return fallback;
    if (time <= frames[0].time) return frames[0][property];

    for (let i = 0; i < frames.length - 1; i++) {
      const a = frames[i];
      const b = frames[i + 1];
      if (time > b.time) continue;

      const linear = Math.max(0, Math.min(
        1, (time - a.time) / Math.max(0.0001, b.time - a.time)
      ));
      let ratio = linear;
      if (a.easing === "ease-in") ratio = linear ** 3;
      if (a.easing === "ease-out") ratio = 1 - (1 - linear) ** 3;
      if (a.easing === "ease-in-out") {
        ratio = linear < 0.5
          ? 4 * linear ** 3
          : 1 - ((-2 * linear + 2) ** 3) / 2;
      }
      return a[property] + (b[property] - a[property]) * ratio;
    }

    return frames[frames.length - 1][property];
  }

  const args = [
    "-hide_banner", "-y", "-progress", "pipe:1", "-nostats",
    "-f", "lavfi", "-i",
    `color=c=black:s=${width}x${height}:r=${fpsArg}:d=${fmt(duration)}`
  ];

  let titleTempDir = null;
  const titleFontCache = new Map();

  const resolveTitleFont = family => {
    if (titleFontCache.has(family)) return titleFontCache.get(family);

    let resolved = "";
    const match = spawnSync(
      "fc-match",
      ["-f", "%{file}", family],
      { encoding: "utf8", timeout: 5000 }
    );

    if (!match.error && match.status === 0) {
      const candidate = match.stdout.trim();
      if (candidate && fs.existsSync(candidate)) resolved = candidate;
    }

    const fallbackFiles = {
      "DejaVu Sans": [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "C:/Windows/Fonts/arial.ttf",
        "/System/Library/Fonts/Supplemental/Arial.ttf"
      ],
      "DejaVu Serif": [
        "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf",
        "C:/Windows/Fonts/times.ttf",
        "/System/Library/Fonts/Supplemental/Times New Roman.ttf"
      ],
      "DejaVu Sans Mono": [
        "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
        "C:/Windows/Fonts/consola.ttf",
        "/System/Library/Fonts/Menlo.ttc"
      ]
    };

    if (!resolved) {
      resolved = (fallbackFiles[family] || []).find(file => fs.existsSync(file)) || "";
    }

    if (!resolved) {
      throw new Error(`Could not locate a font file for "${family}".`);
    }

    titleFontCache.set(family, resolved);
    return resolved;
  };

  const inputs = [];
  try {
    for (let index = 0; index < clips.length; index++) {
      const clip = clips[index];

      if (clip.asset.kind === "title") {
        clip.titleFontFile = resolveTitleFont(clip.title.fontFamily);

        if (!titleTempDir) {
          titleTempDir = fs.mkdtempSync(
            path.join(os.tmpdir(), "katz-video-titles-")
          );
        }

        clip.titleTextFile = path.join(titleTempDir, `title-${index}.txt`);
        fs.writeFileSync(clip.titleTextFile, clip.title.text, "utf8");

        args.push(
          "-f", "lavfi", "-i",
          `color=c=black@0.0:s=${width}x${height}:r=${fpsArg}:d=${fmt(clip.duration)},format=rgba`
        );
      } else {
        const filename = path.join(MEDIA, clip.asset.file);
        if (clip.asset.kind === "image") {
          args.push("-loop", "1", "-framerate", fpsArg,
            "-t", fmt(clip.duration), "-i", filename);
        } else {
          args.push("-i", filename);
        }
      }

      inputs.push(clip);
    }
  } catch (error) {
    if (titleTempDir) {
      fs.rmSync(titleTempDir, { recursive: true, force: true });
      titleTempDir = null;
    }
    throw error;
  }

  const filters = [`[0:v]format=rgba[base0]`];
  let previous = "base0";
  let visualCount = 0;

  const visualInputs = inputs
    .map((clip, index) => ({ clip, inputIndex: index + 1 }))
    .filter(({ clip }) =>
      clip.role !== "audio" &&
      (
        clip.asset.kind === "video" ||
        clip.asset.kind === "image" ||
        clip.asset.kind === "title"
      )
    )
    .sort((a, b) =>
      safeNumber(a.clip.track) - safeNumber(b.clip.track) ||
      a.clip.start - b.clip.start
    );

  visualInputs.forEach(({ clip, inputIndex }) => {

    const v = `visual${visualCount}`;
    const next = `base${visualCount + 1}`;
    const end = clip.start + clip.duration;

    let titleDraw = "";
    if (clip.asset.kind === "title") {
      const title = clip.title;
      const fontSize = Math.max(1, Math.round(height * title.fontSize / 100));
      const x = title.align === "left"
        ? "0.05*w"
        : title.align === "right"
          ? "w-text_w-0.05*w"
          : "(w-text_w)/2";
      const y = title.verticalAlign === "top"
        ? "0.05*h"
        : title.verticalAlign === "bottom"
          ? "h-text_h-0.05*h"
          : "(h-text_h)/2";

      const escapeFilterValue = value => String(value)
        .replaceAll("\\", "\\\\")
        .replaceAll(":", "\\:")
        .replaceAll("'", "\\'");

      const titleOptions = [
        `fontfile='${escapeFilterValue(clip.titleFontFile)}'`,
        `textfile='${escapeFilterValue(clip.titleTextFile)}'`,
        "expansion=none",
        `fontsize=${fontSize}`,
        `fontcolor=0x${title.color.slice(1)}`,
        `x=${x}`,
        `y=${y}`,
        `box=${title.backgroundEnabled ? 1 : 0}`,
        `boxcolor=0x${title.backgroundColor.slice(1)}@1`,
        `boxborderw=${Math.max(2, Math.round(fontSize * 0.18))}`
      ].join(":");

      titleDraw = `drawtext=${titleOptions},`;
    }

    const effectFilters = [];
    const effectLayers = [
      ...(clip.inheritedEffects || []).map(effect => ({
        effect,
        keyframes: [],
        offset: 0
      })),
      ...(clip.inheritedEffectAnimations || []).map(layer => ({
        effect: layer.effects || {},
        keyframes: layer.keyframes || [],
        offset: safeNumber(layer.offset, 0)
      })),
      {
        effect: clip.effects || {},
        keyframes: clip.effectKeyframes || [],
        offset: 0
      }
    ];

    const animatedBlurLayerCount = effectLayers.filter(
      layer => layer.keyframes.length
    ).length;
    const maxBlurCommandsPerLayer = Math.max(
      2,
      Math.floor(4000 / Math.max(1, animatedBlurLayerCount))
    );

    for (let index = 0; index < effectLayers.length; index += 1) {
      const { effect, keyframes, offset } = effectLayers[index];
      const brightness = safeNumber(effect.brightness, 0);
      const contrast = safeNumber(effect.contrast, 100);
      const saturation = safeNumber(effect.saturation, 100);
      const blur = safeNumber(effect.blur, 0);
      const exposure = safeNumber(effect.exposure, 0);
      const temperature = safeNumber(effect.temperature, 0);
      const tint = safeNumber(effect.tint, 0);

      if (keyframes.length) {
        const geqClock = `(T-${fmt(clip.start)}+${fmt(offset)})`;
        const hueClock = `(t-${fmt(clip.start)}+${fmt(offset)})`;

        const animatedBrightness = effectKeyframeExpression(
          keyframes, "brightness", brightness, geqClock
        );
        const animatedContrast = effectKeyframeExpression(
          keyframes, "contrast", contrast, geqClock
        );
        const animatedSaturation = effectKeyframeExpression(
          keyframes, "saturation", saturation, hueClock
        );
        const animatedExposure = effectKeyframeExpression(
          keyframes, "exposure", exposure, geqClock
        );
        const animatedTemperature = effectKeyframeExpression(
          keyframes, "temperature", temperature, geqClock
        );
        const animatedTint = effectKeyframeExpression(
          keyframes, "tint", tint, geqClock
        );

        const channel = component =>
          `clip((${component}(X,Y)*(1+(${animatedBrightness})/100)-128)*(${animatedContrast}/100)+128,0,255)`;

        effectFilters.push(
          `geq=r='${channel("r")}':g='${channel("g")}':b='${channel("b")}':a='alpha(X,Y)'`
        );
        effectFilters.push(`hue=s='(${animatedSaturation})/100'`);

        const animatedExposureGain = `pow(2,(${animatedExposure}))`;
        const animatedTemperatureRatio = `(${animatedTemperature}/100)`;
        const animatedTintRatio = `(${animatedTint}/100)`;
        const animatedRedGain =
          `${animatedExposureGain}*(1+(${animatedTemperatureRatio})*0.2+(${animatedTintRatio})*0.12)`;
        const animatedGreenGain =
          `${animatedExposureGain}*(1-(${animatedTintRatio})*0.24)`;
        const animatedBlueGain =
          `${animatedExposureGain}*(1-(${animatedTemperatureRatio})*0.2+(${animatedTintRatio})*0.12)`;

        effectFilters.push(
          `geq=r='clip(r(X,Y)*(${animatedRedGain}),0,255)'` +
          `:g='clip(g(X,Y)*(${animatedGreenGain}),0,255)'` +
          `:b='clip(b(X,Y)*(${animatedBlueGain}),0,255)'` +
          `:a='alpha(X,Y)'`
        );

        const frameCount = Math.max(
          1,
          Math.ceil(clip.duration * fps)
        );
        const stride = Math.max(
          1,
          Math.ceil(frameCount / maxBlurCommandsPerLayer)
        );
        const blurId = `effect_blur_${index}`;
        const blurCommands = [];

        for (let frame = 0; frame <= frameCount; frame += stride) {
          const frameTime = Math.min(clip.duration, frame / fps);
          const globalTime = clip.start + frameTime;
          const localTime = frameTime + offset;
          const sigma = effectValueAt(
            keyframes, "blur", blur, localTime
          );

          blurCommands.push(
            `${fmt(globalTime)} gblur@${blurId} sigma ${fmt(sigma)}`
          );
        }

        if (frameCount % stride !== 0) {
          const localTime = clip.duration + offset;
          const sigma = effectValueAt(
            keyframes, "blur", blur, localTime
          );
          blurCommands.push(
            `${fmt(clip.start + clip.duration)} gblur@${blurId} sigma ${fmt(sigma)}`
          );
        }

        const initialBlur = effectValueAt(
          keyframes, "blur", blur, offset
        );

        effectFilters.push(
          `sendcmd=c='${blurCommands.join(";")}',gblur@${blurId}=sigma=${fmt(initialBlur)}:steps=1:planes=7`
        );
      } else {
        if (brightness !== 0 || contrast !== 100) {
          const gain = fmt(contrast / 100);
          const offsetValue = fmt(128 + brightness * 2.55);
          const channel = `clip((val-128)*${gain}+${offsetValue},0,255)`;

          effectFilters.push(
            `lutrgb=r='${channel}':g='${channel}':b='${channel}'`
          );
        }

        if (saturation !== 100) {
          effectFilters.push(`hue=s=${fmt(saturation / 100)}`);
        }

        if (exposure !== 0 || temperature !== 0 || tint !== 0) {
          const exposureGain = Math.pow(2, exposure);
          const temperatureRatio = temperature / 100;
          const tintRatio = tint / 100;
          const redGain = exposureGain *
            (1 + temperatureRatio * 0.2 + tintRatio * 0.12);
          const greenGain = exposureGain * (1 - tintRatio * 0.24);
          const blueGain = exposureGain *
            (1 - temperatureRatio * 0.2 + tintRatio * 0.12);

          effectFilters.push(
            `lutrgb=r='clip(val*${fmt(redGain)},0,255)'` +
            `:g='clip(val*${fmt(greenGain)},0,255)'` +
            `:b='clip(val*${fmt(blueGain)},0,255)'`
          );
        }

        if (blur > 0) {
          effectFilters.push(
            `gblur=sigma=${fmt(blur)}:steps=1:planes=7`
          );
        }
      }
    }

    const clipEffectsFilter = effectFilters.length
      ? `format=rgba,${effectFilters.join(",")},`
      : "format=rgba,";

    const trim = clip.asset.kind === "video"
      ? `trim=start=${fmt(clip.sourceStart)}:duration=${fmt(clip.duration)},`
      : `trim=duration=${fmt(clip.duration)},`;

    const inheritedAnimations = clip.inheritedAnimations || [];

    const scaleExpr = [
      keyframeExpression(clip, "scale", 1),
      ...inheritedAnimations.map(layer =>
        inheritedKeyframeExpression(layer, "scale", 1, false, "t", clip.start)
      )
    ].map(expression => `(${expression})`).join("*");

    const xExpr = [
      keyframeExpression(clip, "x", 0),
      ...inheritedAnimations.map(layer =>
        inheritedKeyframeExpression(layer, "x", 0, false, "t", clip.start)
      )
    ].map(expression => `(${expression})`).join("+");

    const yExpr = [
      keyframeExpression(clip, "y", 0),
      ...inheritedAnimations.map(layer =>
        inheritedKeyframeExpression(layer, "y", 0, false, "t", clip.start)
      )
    ].map(expression => `(${expression})`).join("+");

    const opacityExpr = [
      keyframeExpression(clip, "opacity", 1, false, "T"),
      ...inheritedAnimations.map(layer =>
        inheritedKeyframeExpression(layer, "opacity", 1, false, "T", clip.start)
      )
    ].map(expression => `(${expression})`).join("*");

    const fadeInExpr = clip.fadeIn > 0
      ? `max(0,min(1,(T-${fmt(clip.start)})/${fmt(clip.fadeIn)}))`
      : "1";
    const fadeOutExpr = clip.fadeOut > 0
      ? `max(0,min(1,(${fmt(end)}-T)/${fmt(clip.fadeOut)}))`
      : "1";
    const transitionDuration = clip.crossDissolveIn;
    const transitionProgress = transitionDuration > 0
      ? `max(0,min(1,(T-${fmt(clip.start)})/${fmt(transitionDuration)}))`
      : "0";
    const transitionInExpr = transitionDuration > 0
      ? clip.transitionInType === "fade-through-black"
        ? `max(0,min(1,2*(T-${fmt(clip.start)})/${fmt(transitionDuration)}-1))`
        : clip.transitionInType === "wipe"
          ? "1"
          : transitionProgress
      : "1";
    const transitionOutExpr =
      clip.transitionOutType === "fade-through-black" &&
      clip.transitionOutDuration > 0
        ? `max(0,min(1,2*(${fmt(end)}-T)/${fmt(clip.transitionOutDuration)}-1))`
        : "1";

    const inheritedTransitionOpacityExprs = (
      clip.inheritedClipTransitions || []
    ).map(layer => {
      const progress =
        `(T-${fmt(clip.start)}+${fmt(layer.offset)})/${fmt(layer.duration)}`;
      if (layer.type === "fade-through-black") {
        return layer.edge === "out"
          ? `max(0,min(1,1-2*(${progress})))`
          : `max(0,min(1,2*(${progress})-1))`;
      }
      if (layer.type === "cross-dissolve" && layer.edge === "in") {
        return `max(0,min(1,${progress}))`;
      }
      return "1";
    });

    const transitionOpacityExpr = [
      transitionInExpr,
      transitionOutExpr,
      ...(clip.inheritedCrossDissolves || []).map(layer =>
        `max(0,min(1,(T-${fmt(clip.start)}+${fmt(layer.offset)})/${fmt(layer.duration)}))`
      ),
      ...inheritedTransitionOpacityExprs
    ].map(expression => `(${expression})`).join("*");

    const wipeExpressions = [];
    const makeWipeExpression = (direction, progress) => {
      if (direction === "right") return `if(gte(X/W,1-(${progress})),1,0)`;
      if (direction === "up") return `if(lt(Y/H,${progress}),1,0)`;
      if (direction === "down") return `if(gte(Y/H,1-(${progress})),1,0)`;
      return `if(lt(X/W,${progress}),1,0)`;
    };

    if (transitionDuration > 0 && clip.transitionInType === "wipe") {
      wipeExpressions.push(
        makeWipeExpression(clip.transitionDirection, transitionProgress)
      );
    }
    for (const layer of clip.inheritedClipTransitions || []) {
      if (layer.type !== "wipe" || layer.edge !== "in") continue;
      const progress =
        `max(0,min(1,(T-${fmt(clip.start)}+${fmt(layer.offset)})/${fmt(layer.duration)}))`;
      wipeExpressions.push(makeWipeExpression(layer.direction, progress));
    }
    const wipeExpr = wipeExpressions.length
      ? wipeExpressions.map(expression => `(${expression})`).join("*")
      : "1";

    filters.push(
      `[${inputIndex}:v]${titleDraw}${trim}` +
      `setpts=PTS-STARTPTS+${fmt(clip.start)}/TB,` +
      `scale=${width}:${height}:force_original_aspect_ratio=decrease,` +
      `setsar=1,fps=${fpsArg},${clipEffectsFilter}` +
      `scale=w='max(2,trunc(iw*(${scaleExpr})/2)*2)':` +
      `h='max(2,trunc(ih*(${scaleExpr})/2)*2)':eval=frame,` +
      `geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':` +
      `a='alpha(X,Y)*(${opacityExpr})*(${fadeInExpr})*(${fadeOutExpr})*(${transitionOpacityExpr})*(${wipeExpr})'[${v}]`
    );

    filters.push(
      `[${previous}][${v}]overlay=` +
      `x='(W-w)/2+(${xExpr})*W/100':` +
      `y='(H-h)/2+(${yExpr})*H/100':` +
      `eof_action=pass:shortest=0:` +
      `enable='between(t,${fmt(clip.start)},${fmt(end)})'[${next}]`
    );

    previous = next;
    visualCount++;
  });

  filters.push(`[${previous}]format=yuv420p[vout]`);

  // Automatically preserve one untouched AAC source stream.
  const audioCandidates = inputs.filter(clip => {
    const isAudio = clip.asset.kind === "audio";
    const videoHasAudio = clip.asset.kind === "video" && clip.asset.hasAudio;
    return (isAudio || videoHasAudio) && clip.includeAudio !== false;
  });

  let directAudioInputIndex = null;
  let audioMode = "none";

  if (audioCandidates.length === 1) {
    const clip = audioCandidates[0];
    const sourceDuration = safeNumber(clip.asset.duration);
    const isFullSource =
      clip.sourceStart <= 0.001 &&
      sourceDuration > 0 &&
      Math.abs(clip.duration - sourceDuration) <= 0.15;

    const inheritedVolumeUnchanged = (clip.inheritedAnimations || []).every(layer =>
      (layer.keyframes || []).every(frame =>
        Math.abs(safeNumber(frame.volume, 1) - 1) < 0.0001
      )
    );

    const inheritedStaticVolumeUnchanged =
      !clip.keyframes?.length ||
      Math.abs(safeNumber(clip.inheritedVolumeScale, 1) - 1) < 0.0001;

    const volumeUnchanged =
      Math.abs(safeNumber(clip.volume, 1) - 1) < 0.0001 &&
      (clip.keyframes || []).every(frame =>
        Math.abs(safeNumber(frame.volume, 1) - 1) < 0.0001
      ) &&
      inheritedVolumeUnchanged &&
      inheritedStaticVolumeUnchanged;

    if (isFullSource && volumeUnchanged) {
      const filename = path.join(MEDIA, clip.asset.file);

      const codecProbe = spawnSync(FFPROBE, [
        "-v", "error",
        "-select_streams", "a:0",
        "-show_entries", "stream=codec_name",
        "-of", "default=noprint_wrappers=1:nokey=1",
        filename
      ], { encoding: "utf8", timeout: 15000 });

      const sourceAudioCodec = codecProbe.status === 0
        ? codecProbe.stdout.trim().split(/\r?\n/)[0]
        : "";

      // AAC is compatible with the MP4 output container.
      if (sourceAudioCodec === "aac") {
        // A separate input allows the picture stream to remain untouched
        // by audio seeking, offsets, volume filters and resampling.
        if (clip.start > 0.001) {
          args.push("-itsoffset", fmt(clip.start));
        }

        args.push("-i", filename);
        directAudioInputIndex = inputs.length + 1;
        audioMode = "copy";
      }
    }
  }

  const audioLabels = [];

  // Use the processed audio route only when direct copying is not safe.
  if (directAudioInputIndex === null) {
    inputs.forEach((clip, index) => {
      const isAudio = clip.asset.kind === "audio";
      const videoHasAudio = clip.asset.kind === "video" && clip.asset.hasAudio;
      if (!isAudio && !videoHasAudio) return;
      if (clip.includeAudio === false) return;

      const inputIndex = index + 1;
      const label = `audio${audioLabels.length}`;
      const delay = Math.round(clip.start * 1000);
      const inheritedAnimations = clip.inheritedAnimations || [];
      const inheritedStaticVolumeScale = clip.keyframes?.length
        ? safeNumber(clip.inheritedVolumeScale, 1)
        : 1;

      const volumeExpr = [
        `(${keyframeExpression(clip, "volume", clip.volume, true)})`,
        fmt(inheritedStaticVolumeScale),
        ...inheritedAnimations.map(layer =>
          `(${inheritedKeyframeExpression(
            layer,
            "volume",
            1,
            true,
            `(${fmt(layer.offset)}+t)`,
            clip.start
          )})`
        )
      ].join("*");

      filters.push(
        `[${inputIndex}:a]atrim=start=${fmt(clip.sourceStart)}:` +
        `duration=${fmt(clip.duration)},asetpts=PTS-STARTPTS,` +
        `volume='${volumeExpr}':eval=frame,` +
        `adelay=${delay}|${delay}[${label}]`
      );

      audioLabels.push(label);
    });

    if (audioLabels.length === 1) {
      filters.push(
        `[${audioLabels[0]}]aresample=48000:async=0,` +
        `apad,atrim=duration=${fmt(duration)},` +
        `asetpts=PTS-STARTPTS[aout]`
      );
    } else if (audioLabels.length > 1) {
      filters.push(
        audioLabels.map(label => `[${label}]`).join("") +
        `amix=inputs=${audioLabels.length}:duration=longest:` +
        `normalize=1:dropout_transition=0,` +
        `aresample=48000:async=0,` +
        `apad,atrim=duration=${fmt(duration)},` +
        `asetpts=PTS-STARTPTS[aout]`
      );
    }

    audioMode = audioLabels.length ? "aac" : "none";
  }

  args.push("-filter_complex", filters.join(";"), "-map", "[vout]");

  if (directAudioInputIndex !== null) {
    args.push("-map", `${directAudioInputIndex}:a:0`);
  } else if (audioLabels.length) {
    args.push("-map", "[aout]");
  }

  const codec = settings.codec === "hevc" ? "hevc" : "h264";
  const useHardware = settings.hardware !== false &&
    hardware[codec] === true;
  const encoder = codec === "hevc"
    ? (useHardware ? "hevc_nvenc" : "libx265")
    : (useHardware ? "h264_nvenc" : "libx264");

  args.push("-c:v", encoder);

  if (encoder.endsWith("_nvenc")) {
    args.push("-preset", "slow", "-b:v", `${bitrate}M`);
    args.push("-maxrate", `${Math.round(bitrate * 1.15)}M`);
    args.push("-bufsize", `${Math.round(bitrate * 2)}M`);
  } else if (encoder === "libx265") {
    args.push("-preset", "ultrafast", "-b:v", `${bitrate}M`);
    args.push("-x265-params", "log-level=error");
  } else {
    args.push("-preset", "veryfast", "-b:v", `${bitrate}M`);
  }

  args.push(
    "-pix_fmt", "yuv420p",
    "-color_primaries", "bt709",
    "-color_trc", "bt709",
    "-colorspace", "bt709",
  );

  if (directAudioInputIndex !== null) {
    args.push("-c:a", "copy");
  } else if (audioLabels.length) {
    args.push("-c:a", "aac", "-b:a", "320k", "-ar", "48000");
  }

  args.push("-t", fmt(duration), "-movflags", "+faststart", output);

  const job = {
    id, status: "running", progress: 0,
    duration, output: `${id}.mp4`, encoder,
    hardware: useHardware, error: "",
    audioMode,
    child: null,
    cancelRequested: false,
  };
  jobs.set(id, job);

  const cleanupTitleTemp = () => {
    if (!titleTempDir) return;
    fs.rmSync(titleTempDir, { recursive: true, force: true });
    titleTempDir = null;
  };

  let child;
  try {
    child = spawn(FFMPEG, args);
  } catch (error) {
    cleanupTitleTemp();
    job.status = "failed";
    job.error = error.message;
    return job;
  }

  job.child = child;
  let stderr = "";
  let progressBuffer = "";

  child.stdout.on("data", chunk => {
    progressBuffer += chunk.toString();
    const lines = progressBuffer.split(/\r?\n/);
    progressBuffer = lines.pop() || "";
    for (const line of lines) {
      if (!line.startsWith("out_time=")) continue;
      const match = line.slice(9).match(/(\d+):(\d+):([\d.]+)/);
      if (match) {
        const seconds = Number(match[1]) * 3600 +
          Number(match[2]) * 60 + Number(match[3]);
        job.progress = Math.min(99, Math.round(seconds / duration * 100));
      }
    }
  });

  child.stderr.on("data", chunk => {
    stderr += chunk.toString();
    if (stderr.length > 12000) stderr = stderr.slice(-12000);
  });

  child.on("error", error => {
    job.child = null;
    if (job.cancelRequested) {
      job.status = "cancelled";
      job.error = "Export cancelled.";
    } else {
      job.status = "failed";
      job.error = error.message;
    }
    cleanupTitleTemp();
  });

  child.on("close", code => {
    job.child = null;
    if (job.cancelRequested) {
      job.status = "cancelled";
      job.error = "Export cancelled.";
      fs.rmSync(output, { force: true });
    } else if (code === 0 && fs.existsSync(output)) {
      job.status = "completed";
      job.progress = 100;
    } else {
      job.status = "failed";
      job.error = stderr.slice(-5000) || `FFmpeg exited with code ${code}`;
    }
    cleanupTitleTemp();
  });

  return job;
}


const ANIMATION_EXPORT_FORMATS = {
  webp: {
    extension: "webp",
    mime: "image/webp",
    filename: "KatZ-Studio-Animation.webp"
  },
  apng: {
    extension: "apng",
    mime: "image/apng",
    filename: "KatZ-Studio-Animation.apng"
  },
  mp4: {
    extension: "mp4",
    mime: "video/mp4",
    filename: "KatZ-Studio-Animation.mp4"
  },
  "png-sequence": {
    extension: "zip",
    mime: "application/zip",
    filename: "KatZ-Studio-PNG-Frames.zip"
  }
};

function removeAnimationTemp(job) {
  if (job?.tempDir) {
    fs.rmSync(job.tempDir, { recursive: true, force: true });
    job.tempDir = null;
  }
}

function failAnimationExport(job, message) {
  if (job.cancelled) return;
  job.status = "failed";
  job.error = String(message || "Animation export failed.");
  job.child = null;
  removeAnimationTemp(job);

  const output = path.join(EXPORTS, job.output);
  try {
    fs.rmSync(output, { force: true });
  } catch {}
}

function startAnimationEncoding(job) {
  const output = path.join(EXPORTS, job.output);

  if (job.format === "png-sequence") {
    try {
      const entries = {};

      for (let index = 0; index < job.frameCount; index++) {
        const number = String(index + 1).padStart(6, "0");
        const filename = `frames/frame-${number}.png`;
        const input = path.join(
          job.tempDir,
          `frame-${String(index).padStart(6, "0")}.png`
        );

        entries[filename] = new Uint8Array(fs.readFileSync(input));
      }

      const archive = zipSync(entries, { level: 6 });
      fs.writeFileSync(output, archive);
      job.status = "completed";
      job.progress = 100;
      removeAnimationTemp(job);
    } catch (error) {
      failAnimationExport(job, error instanceof Error ? error.message : error);
    }

    return;
  }

  const encoderByFormat = {
    webp: "libwebp_anim",
    apng: "apng",
    mp4: "libx264"
  };
  const requiredEncoder = encoderByFormat[job.format];
  const encoderProbe = spawnSync(
    FFMPEG,
    ["-hide_banner", "-encoders"],
    { encoding: "utf8", timeout: 15000 }
  );
  const encoderList = `${encoderProbe.stdout || ""}\n${encoderProbe.stderr || ""}`;

  if (encoderProbe.error || !encoderList.includes(requiredEncoder)) {
    failAnimationExport(
      job,
      `This FFmpeg build does not include the ${requiredEncoder} encoder.`
    );
    return;
  }

  const framePattern = path.join(job.tempDir, "frame-%06d.png");
  const args = [
    "-hide_banner",
    "-y",
    "-progress", "pipe:1",
    "-nostats",
    "-framerate", String(job.fps),
    "-start_number", "0",
    "-i", framePattern,
    "-frames:v", String(job.frameCount),
    "-an"
  ];

  if (job.format === "webp") {
    args.push(
      "-c:v", "libwebp_anim",
      "-lossless", "1",
      "-quality", "90",
      "-loop", "0"
    );
  } else if (job.format === "apng") {
    args.push(
      "-c:v", "apng",
      "-plays", "0",
      "-f", "apng"
    );
  } else {
    args.push(
      "-c:v", "libx264",
      "-preset", "medium",
      "-crf", "18",
      "-pix_fmt", "yuv420p",
      "-r", String(job.fps),
      "-t", String(job.duration),
      "-movflags", "+faststart"
    );
  }

  args.push(output);

  let stderr = "";
  let progressBuffer = "";
  let settled = false;

  const child = spawn(FFMPEG, args, {
    stdio: ["ignore", "pipe", "pipe"]
  });
  job.child = child;

  child.stdout.on("data", chunk => {
    progressBuffer += chunk.toString();
    const lines = progressBuffer.split(/\r?\n/);
    progressBuffer = lines.pop() || "";

    for (const line of lines) {
      if (!line.startsWith("out_time=")) continue;

      const match = line.slice(9).match(/(\d+):(\d+):([\d.]+)/);
      if (!match) continue;

      const seconds =
        Number(match[1]) * 3600 +
        Number(match[2]) * 60 +
        Number(match[3]);

      job.progress = Math.min(
        99,
        Math.round(seconds / Math.max(0.01, job.duration) * 100)
      );
    }
  });

  child.stderr.on("data", chunk => {
    stderr += chunk.toString();
    if (stderr.length > 12000) stderr = stderr.slice(-12000);
  });

  child.on("error", error => {
    if (settled || job.cancelled) return;
    settled = true;
    failAnimationExport(job, error.message);
  });

  child.on("close", code => {
    if (settled || job.cancelled) return;
    settled = true;
    job.child = null;

    if (code === 0 && fs.existsSync(output) && fs.statSync(output).size > 0) {
      job.status = "completed";
      job.progress = 100;
      removeAnimationTemp(job);
    } else {
      failAnimationExport(
        job,
        stderr.slice(-5000) || `FFmpeg exited with code ${code}.`
      );
    }
  });
}

function allowedLocalOrigin(origin) {
  if (!origin) return null;
  try {
    const url = new URL(origin);
    if (url.protocol !== "http:" || url.port !== String(process.env.KATZ_WEB_PORT || "5173")) return null;
    const host = url.hostname;
    const isLocal =
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host === "127.0.0.1" ||
      host === "::1" ||
      (() => {
        const parts = host.split(".").map(Number);
        if (parts.length !== 4 || parts.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return false;
        return parts[0] === 10 ||
          parts[0] === 192 && parts[1] === 168 ||
          parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31;
      })();
    return isLocal ? origin : null;
  } catch {
    return null;
  }
}


const WEB_MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".wasm": "application/wasm",
  ".txt": "text/plain; charset=utf-8"
};


function serveInstalledModuleAsset(req, res, url) {
  if (
    !url.pathname.startsWith("/assets/") ||
    !studioModuleManager ||
    (req.method !== "GET" && req.method !== "HEAD")
  ) {
    return false;
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(url.pathname);
  } catch {
    send(res, 400, { error: "Invalid asset URL." });
    return true;
  }

  const relativePath = decodedPath.slice(1);
  const segments = relativePath.split("/");

  if (
    segments[0] !== "assets" ||
    segments.some(segment =>
      !segment ||
      segment === "." ||
      segment === ".." ||
      !/^[A-Za-z0-9_.-]+$/.test(segment)
    )
  ) {
    send(res, 404, { error: "Asset path is not allowed." });
    return true;
  }

  const file = studioModuleManager.resolveInstalledModuleAsset(
    relativePath,
  );

  // No external module owns this file: let the ordinary core static
  // server serve it at its original Vite URL.
  if (!file) return false;

  const stat = fs.statSync(file);
  if (!stat.isFile()) {
    send(res, 404, { error: "Asset not found." });
    return true;
  }

  res.writeHead(200, {
    "Content-Type":
      WEB_MIME_TYPES[path.extname(file).toLowerCase()] ||
      "application/octet-stream",
    "Content-Length": stat.size,
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  });

  if (req.method === "HEAD") {
    res.end();
  } else {
    fs.createReadStream(file).pipe(res);
  }

  return true;
}

function serveStudioModuleAsset(req, res, url) {
  if (!url.pathname.startsWith("/modules/")) {
    return false;
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    send(res, 405, { error: "Method not allowed." });
    return true;
  }

  if (!studioModuleManager) {
    send(res, 404, { error: "External modules are unavailable." });
    return true;
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(url.pathname);
  } catch {
    send(res, 400, { error: "Invalid module asset path." });
    return true;
  }

  const match = /^\/modules\/(animating|video|music)\/(.+)$/.exec(decodedPath);

  if (!match) {
    send(res, 404, { error: "Module asset not found." });
    return true;
  }

  const moduleId = match[1];
  const relativePath = match[2];
  const segments = relativePath.split("/");

  if (
    segments[0] !== "assets" ||
    segments.some(segment =>
      !segment ||
      segment === "." ||
      segment === ".." ||
      !/^[A-Za-z0-9_.-]+$/.test(segment)
    )
  ) {
    send(res, 404, { error: "Module asset path is not allowed." });
    return true;
  }

  const moduleStatus = studioModuleManager.getStatus();
  const installedModule = moduleStatus.modules.find(
    item => item.id === moduleId,
  );

  if (!installedModule?.installed || !installedModule.healthy) {
    send(res, 404, { error: "Module is not installed or is unhealthy." });
    return true;
  }

  let file = studioModuleManager.resolveModuleAsset(
    moduleId,
    relativePath,
  );

  // Only shared runtime assets can fall back to the core application.
  // A module-specific bundled chunk must never substitute for an uninstalled
  // or missing external module file.
  const requestedAsset = segments.join("/");

  if (!file && WEB_ROOT && SHARED_WEB_ASSETS.has(requestedAsset)) {
    const coreRoot = path.resolve(WEB_ROOT);
    const candidate = path.resolve(coreRoot, ...segments);
    const rootPrefix = `${coreRoot}${path.sep}`;

    if (
      candidate.startsWith(rootPrefix) &&
      fs.existsSync(candidate)
    ) {
      const candidateStat = fs.lstatSync(candidate);

      if (candidateStat.isFile() && !candidateStat.isSymbolicLink()) {
        const realRoot = fs.realpathSync(coreRoot);
        const realCandidate = fs.realpathSync(candidate);

        if (realCandidate.startsWith(`${realRoot}${path.sep}`)) {
          file = candidate;
        }
      }
    }
  }

  if (!file) {
    send(res, 404, { error: "Module asset not found." });
    return true;
  }

  const stat = fs.statSync(file);
  if (!stat.isFile()) {
    send(res, 404, { error: "Module asset not found." });
    return true;
  }

  res.writeHead(200, {
    "Content-Type":
      WEB_MIME_TYPES[path.extname(file).toLowerCase()] ||
      "application/octet-stream",
    "Content-Length": stat.size,
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  });

  if (req.method === "HEAD") {
    res.end();
  } else {
    fs.createReadStream(file).pipe(res);
  }

  return true;
}

const DESKTOP_CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline' https:",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https:",
  "media-src 'self' data: blob: https:",
  "connect-src 'self' blob: https: wss: ws:",
  "frame-src 'self' https:",
  "worker-src 'self' blob:",
].join("; ");

function serveDesktopWeb(req, res, url) {
  if (
    !WEB_ROOT ||
    (req.method !== "GET" && req.method !== "HEAD") ||
    url.pathname.startsWith("/api/")
  ) {
    return false;
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(url.pathname);
  } catch {
    send(res, 400, { error: "Invalid URL path." });
    return true;
  }

  const root = path.resolve(WEB_ROOT);
  const candidate = path.resolve(root, `.${decodedPath}`);
  const rootPrefix = root.endsWith(path.sep) ? root : `${root}${path.sep}`;

  if (candidate !== root && !candidate.startsWith(rootPrefix)) {
    send(res, 404, { error: "File not found." });
    return true;
  }

  let file = candidate;
  let stat;

  try {
    stat = fs.statSync(file);
    if (stat.isDirectory()) {
      file = path.join(file, "index.html");
      stat = fs.statSync(file);
    }
  } catch {
    file = path.join(root, "index.html");
    try {
      stat = fs.statSync(file);
    } catch {
      send(res, 404, { error: "Desktop interface is not built." });
      return true;
    }
  }

  if (!stat.isFile()) {
    send(res, 404, { error: "File not found." });
    return true;
  }

  const isIndex = path.basename(file) === "index.html";
  const responseHeaders = {
    "Content-Type": WEB_MIME_TYPES[path.extname(file).toLowerCase()] ||
      "application/octet-stream",
    "Content-Length": stat.size,
    "Cache-Control": isIndex ? "no-cache" : "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff"
  };

  if (isIndex) {
    responseHeaders["Content-Security-Policy"] =
      DESKTOP_CONTENT_SECURITY_POLICY;
  }

  res.writeHead(200, responseHeaders);

  if (req.method === "HEAD") {
    res.end();
  } else {
    fs.createReadStream(file).pipe(res);
  }

  return true;
}


function startProxyJob(asset, sourceHash) {
  const id = crypto.randomUUID();
  const outputName = `${asset.id}-${id}.mp4`;
  const temporary = path.join(PROXIES, `.${id}.tmp.mp4`);
  const output = path.join(PROXIES, outputName);
  const sourceFile = path.join(MEDIA, asset.file);
  const job = {
    id,
    assetId: asset.id,
    status: "running",
    progress: 0,
    error: "",
    duration: safeNumber(asset.duration),
    output: outputName
  };

  proxyJobs.set(id, job);
  activeProxyJobs.set(asset.id, id);

  const finishFailure = message => {
    if (job.status !== "running") return;
    job.status = "failed";
    job.error = String(message || "Proxy generation failed.");
    if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
    if (activeProxyJobs.get(asset.id) === id) {
      activeProxyJobs.delete(asset.id);
    }
  };

  let child;
  try {
    child = spawn(FFMPEG, [
      "-hide_banner", "-y",
      "-i", sourceFile,
      "-map", "0:v:0",
      "-an", "-sn", "-dn",
      "-vf",
      "scale=w='min(960,iw)':h='min(540,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
      "-c:v", "libx264",
      "-preset", "veryfast",
      "-crf", "28",
      "-pix_fmt", "yuv420p",
      "-movflags", "+faststart",
      "-progress", "pipe:1",
      "-nostats",
      temporary
    ], { stdio: ["ignore", "pipe", "pipe"] });
  } catch (error) {
    finishFailure(error.message);
    return job;
  }

  let stderr = "";
  let progressBuffer = "";

  child.stdout.on("data", chunk => {
    progressBuffer += chunk.toString();
    const lines = progressBuffer.split(/\r?\n/);
    progressBuffer = lines.pop() || "";

    for (const line of lines) {
      if (!line.startsWith("out_time_ms=") || job.duration <= 0) continue;
      const microseconds = Number(line.slice("out_time_ms=".length));
      if (Number.isFinite(microseconds)) {
        job.progress = Math.min(
          99,
          Math.round(microseconds / 1000000 / job.duration * 100)
        );
      }
    }
  });

  child.stderr.on("data", chunk => {
    stderr += chunk.toString();
    if (stderr.length > 8000) stderr = stderr.slice(-8000);
  });

  child.on("error", error => finishFailure(error.message));

  child.on("close", code => {
    if (job.status !== "running") return;

    try {
      if (code !== 0 || !fs.existsSync(temporary)) {
        finishFailure(stderr.slice(-4000) || `FFmpeg exited with code ${code}`);
        return;
      }

      const info = probe(temporary);
      if (!info.width || !info.height) {
        finishFailure("FFmpeg produced an invalid proxy video.");
        return;
      }

      const currentIndex = assets.findIndex(item => item.id === asset.id);
      const current = assets[currentIndex];

      if (
        !current ||
        current.file !== asset.file ||
        (current.sha256 && current.sha256 !== sourceHash)
      ) {
        finishFailure("The source media changed during proxy generation.");
        return;
      }

      fs.renameSync(temporary, output);

      const previous = { ...current };
      Object.assign(current, {
        sha256: current.sha256 || sourceHash,
        proxyFile: outputName,
        proxySourceSha256: sourceHash,
        proxySize: fs.statSync(output).size,
        proxyWidth: info.width,
        proxyHeight: info.height
      });

      try {
        saveAssets();
      } catch (error) {
        assets[currentIndex] = previous;
        if (fs.existsSync(output)) fs.unlinkSync(output);
        finishFailure(error.message);
        return;
      }

      if (
        previous.proxyFile &&
        previous.proxyFile !== outputName &&
        path.basename(previous.proxyFile) === previous.proxyFile
      ) {
        const previousPath = path.join(PROXIES, previous.proxyFile);
        if (fs.existsSync(previousPath)) fs.unlinkSync(previousPath);
      }

      job.status = "completed";
      job.progress = 100;
      job.proxyUrl = `/api/proxies/${asset.id}`;

      if (activeProxyJobs.get(asset.id) === id) {
        activeProxyJobs.delete(asset.id);
      }
    } catch (error) {
      finishFailure(error.message);
    }
  });

  return job;
}

const server = http.createServer(async (req, res) => {
  const localOrigin = allowedLocalOrigin(req.headers.origin);
  if (localOrigin) {
    res.setHeader("Access-Control-Allow-Origin", localOrigin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Headers", "Content-Type,X-File-Name,X-File-Type,X-Asset-Kind,X-Asset-Name,X-Asset-Size,X-Asset-Duration,X-Asset-Width,X-Asset-Height,X-Asset-Sha256");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }

  const url = new URL(req.url, `http://${req.headers.host}`);
  const parts = url.pathname.split("/").filter(Boolean);

  try {
    if (req.method === "GET" && url.pathname === "/api/health") {
      return send(res, 200, {
        ok: true, ffmpeg: true, hardware,
        ffmpegVersion: spawnSync(FFMPEG, ["-version"], { encoding: "utf8" }).stdout.split("\n")[0],
      });
    }

    if (req.method === "GET" && url.pathname === "/api/media") {
      let metadataChanged = false;

      for (const asset of assets) {
        if (asset?.kind !== "video" || asset.sourceMetadataVersion === 1) continue;

        const info = probe(path.join(MEDIA, asset.file || ""));
        Object.assign(asset, info, { sourceMetadataVersion: 1 });
        metadataChanged = true;
      }

      let fingerprintChanged = false;

      for (const asset of assets) {
        if (
          asset?.file &&
          !asset.sha256 &&
          fs.existsSync(path.join(MEDIA, asset.file))
        ) {
          asset.sha256 = await hashFile(path.join(MEDIA, asset.file));
          fingerprintChanged = true;
        }
      }

      if (metadataChanged || fingerprintChanged) saveAssets();

      const availableAssets = assets.map(asset => {
        const proxyPath = typeof asset.proxyFile === "string" &&
          path.basename(asset.proxyFile) === asset.proxyFile
          ? path.join(PROXIES, asset.proxyFile)
          : "";
        const proxyReady = Boolean(
          proxyPath &&
          fs.existsSync(proxyPath) &&
          asset.proxySourceSha256 &&
          asset.proxySourceSha256 === asset.sha256
        );
        const activeJobId = activeProxyJobs.get(asset.id);
        const activeJob = activeJobId ? proxyJobs.get(activeJobId) : null;

        return {
          ...asset,
          available: Boolean(
            asset.file && fs.existsSync(path.join(MEDIA, asset.file))
          ),
          proxyStatus: proxyReady
            ? "ready"
            : activeJob?.status === "running" ? "generating" : "none",
          proxyProgress: proxyReady ? 100 : activeJob?.progress || 0,
          proxyUrl: proxyReady ? `/api/proxies/${asset.id}` : null
        };
      });

      return send(res, 200, availableAssets);
    }

    if (req.method === "POST" && url.pathname === "/api/media") {
      const originalName = decodeURIComponent(url.searchParams.get("name") || "media-file");
      const safeName = path.basename(originalName).replace(/[^\w.-]+/g, "_").slice(0, 120);
      const id = crypto.randomUUID();
      const extension = path.extname(safeName).slice(0, 12);
      const filename = id + extension;
      const destination = path.join(MEDIA, filename);

      await pipeline(req, fs.createWriteStream(destination));

      const info = probe(destination);
      const mime = req.headers["x-file-type"] || mimeFor(safeName);
      const kind = mime.startsWith("video/") ? "video"
        : mime.startsWith("audio/") ? "audio"
        : mime.startsWith("image/") ? "image" : "unknown";

      if (kind === "unknown") {
        fs.unlinkSync(destination);
        return send(res, 415, { error: "Unsupported file type." });
      }

      const sha256 = await hashFile(destination);

      const asset = {
        id, file: filename, name: safeName, mime, kind,
        ...info,
        sha256,
        sourceMetadataVersion: 1,
        size: fs.statSync(destination).size,
        duration: kind === "image" ? 5 : info.duration || 0,
        width: info.width || 0, height: info.height || 0,
        hasAudio: info.hasAudio || false,
        url: `/api/media/${id}`,
      };

      assets.push(asset);
      saveAssets();
      return send(res, 201, asset);
    }

    if (
      req.method === "POST" &&
      parts[0] === "api" &&
      parts[1] === "media" &&
      parts[2] &&
      parts[3] === "proxy" &&
      parts.length === 4
    ) {
      const asset = assets.find(item => item.id === parts[2]);
      if (!asset) return send(res, 404, { error: "Media item not found." });
      if (asset.kind !== "video") {
        return send(res, 415, { error: "Only video assets can have proxies." });
      }
      if (
        !asset.file ||
        path.basename(asset.file) !== asset.file ||
        !fs.existsSync(path.join(MEDIA, asset.file))
      ) {
        return send(res, 409, { error: "The original video is unavailable." });
      }

      const sourceFile = path.join(MEDIA, asset.file);
      const sourceHash = asset.sha256 || await hashFile(sourceFile);

      if (
        asset.proxyFile &&
        asset.proxySourceSha256 === sourceHash &&
        path.basename(asset.proxyFile) === asset.proxyFile &&
        fs.existsSync(path.join(PROXIES, asset.proxyFile))
      ) {
        return send(res, 200, {
          id: asset.id,
          status: "completed",
          proxyUrl: `/api/proxies/${asset.id}`
        });
      }

      const activeId = activeProxyJobs.get(asset.id);
      const activeJob = activeId ? proxyJobs.get(activeId) : null;
      if (activeJob?.status === "running") {
        return send(res, 202, {
          id: activeJob.id,
          assetId: asset.id,
          status: activeJob.status,
          progress: activeJob.progress
        });
      }

      const job = startProxyJob(asset, sourceHash);
      return send(res, 202, {
        id: job.id,
        assetId: asset.id,
        status: job.status,
        progress: job.progress
      });
    }

    if (
      req.method === "GET" &&
      parts[0] === "api" &&
      parts[1] === "proxy-jobs" &&
      parts[2] &&
      parts.length === 3
    ) {
      const job = proxyJobs.get(parts[2]);
      if (!job) return send(res, 404, { error: "Proxy job not found." });
      return send(res, 200, {
        id: job.id,
        assetId: job.assetId,
        status: job.status,
        progress: job.progress,
        error: job.error,
        proxyUrl: job.status === "completed" ? job.proxyUrl : null
      });
    }

    if (
      req.method === "GET" &&
      parts[0] === "api" &&
      parts[1] === "proxies" &&
      parts[2] &&
      parts.length === 3
    ) {
      const asset = assets.find(item => item.id === parts[2]);
      if (
        !asset ||
        !asset.proxyFile ||
        path.basename(asset.proxyFile) !== asset.proxyFile ||
        asset.proxySourceSha256 !== asset.sha256
      ) {
        return send(res, 404, { error: "Proxy not found." });
      }

      const file = path.join(PROXIES, asset.proxyFile);
      if (!fs.existsSync(file)) {
        return send(res, 404, { error: "Proxy file is unavailable." });
      }

      const stat = fs.statSync(file);
      const range = req.headers.range;
      const headers = {
        "Content-Type": "video/mp4",
        "Accept-Ranges": "bytes",
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff"
      };

      if (range) {
        const match = range.match(/bytes=(\d*)-(\d*)/);
        if (!match) {
          res.writeHead(416);
          return res.end();
        }

        const start = Number(match[1] || 0);
        const end = Math.min(
          Number(match[2] || stat.size - 1),
          stat.size - 1
        );
        if (start > end || start >= stat.size) {
          res.writeHead(416);
          return res.end();
        }

        headers["Content-Range"] = `bytes ${start}-${end}/${stat.size}`;
        headers["Content-Length"] = end - start + 1;
        res.writeHead(206, headers);
        return fs.createReadStream(file, { start, end }).pipe(res);
      }

      headers["Content-Length"] = stat.size;
      res.writeHead(200, headers);
      return fs.createReadStream(file).pipe(res);
    }

    if (
      req.method === "PUT" &&
      parts[0] === "api" &&
      parts[1] === "media" &&
      parts[2] &&
      parts.length === 3
    ) {
      const id = parts[2];
      if (!validProjectId(id)) {
        return send(res, 400, { error: "Invalid media ID." });
      }

      const existingIndex = assets.findIndex(item => item.id === id);
      const existing = existingIndex >= 0 ? assets[existingIndex] : null;

      const candidateName = path.basename(url.searchParams.get("name") || "");
      const expectedOriginalName = req.headers["x-asset-name"] || existing?.name || "";
      const suppliedName = req.headers["x-asset-name"] || existing?.name || url.searchParams.get("name") || "relinked-media";
      const safeName = path.basename(suppliedName)
        .replace(/[^\w.-]+/g, "_")
        .slice(0, 120) || "relinked-media";

      const suppliedMime = String(req.headers["x-file-type"] || "");
      const mime = /^(video|audio|image)\//i.test(suppliedMime)
        ? suppliedMime
        : mimeFor(safeName);

      const kind = mime.startsWith("video/") ? "video"
        : mime.startsWith("audio/") ? "audio"
        : mime.startsWith("image/") ? "image" : "unknown";

      if (kind === "unknown") {
        return send(res, 415, { error: "Unsupported replacement media type." });
      }

      const expectedKind = existing?.kind || req.headers["x-asset-kind"];
      if (expectedKind && expectedKind !== kind) {
        return send(res, 415, {
          error: `This project reference expects ${expectedKind} media, not ${kind}.`
        });
      }

      const extensionByMime = {
        "video/mp4": ".mp4",
        "video/quicktime": ".mov",
        "video/x-matroska": ".mkv",
        "video/webm": ".webm",
        "video/x-msvideo": ".avi",
        "audio/mpeg": ".mp3",
        "audio/wav": ".wav",
        "audio/flac": ".flac",
        "audio/mp4": ".m4a",
        "audio/aac": ".aac",
        "audio/ogg": ".ogg",
        "audio/opus": ".opus",
        "image/png": ".png",
        "image/jpeg": ".jpg",
        "image/webp": ".webp",
        "image/gif": ".gif",
        "image/bmp": ".bmp"
      };

      const extension = path.extname(safeName).slice(0, 12) ||
        extensionByMime[mime] || ".media";

      const temporary = path.join(MEDIA, `.${crypto.randomUUID()}.relink.tmp`);
      let destination = "";

      try {
        await pipeline(req, fs.createWriteStream(temporary, { flags: "wx" }));

        const stat = fs.statSync(temporary);
        if (!stat.size) {
          fs.unlinkSync(temporary);
          return send(res, 400, { error: "The replacement file is empty." });
        }

        const info = probe(temporary);

        const rejectCandidate = message => {
          if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
          return send(res, 409, { error: message });
        };

        // Prefer saved project identity over possibly stale registry metadata.
        const expectedSize = Number(
          req.headers["x-asset-size"] || existing?.size || 0
        );
        const expectedDuration = Number(
          req.headers["x-asset-duration"] || existing?.duration || 0
        );
        const expectedWidth = Number(
          req.headers["x-asset-width"] || existing?.width || 0
        );
        const expectedHeight = Number(
          req.headers["x-asset-height"] || existing?.height || 0
        );
        const expectedSha256 =
          req.headers["x-asset-sha256"] || existing?.sha256 || "";

        if (
          !expectedSha256 &&
          expectedOriginalName &&
          candidateName.toLowerCase() !== expectedOriginalName.toLowerCase()
        ) {
          return rejectCandidate(
            `No fingerprint is saved for this older item. Select the original filename: ${expectedOriginalName}`
          );
        }

        if (expectedSize > 0 && stat.size !== expectedSize) {
          return rejectCandidate(
            "This is not the original media file: its file size does not match."
          );
        }

        if (expectedWidth > 0 && info.width !== expectedWidth) {
          return rejectCandidate(
            "This video has a different width from the missing media."
          );
        }

        if (expectedHeight > 0 && info.height !== expectedHeight) {
          return rejectCandidate(
            "This video has a different height from the missing media."
          );
        }

        if (
          kind !== "image" &&
          expectedDuration > 0 &&
          info.duration > 0 &&
          Math.abs(info.duration - expectedDuration) >
            Math.max(0.15, expectedDuration * 0.001)
        ) {
          return rejectCandidate(
            "This file has a different duration from the missing media."
          );
        }

        const sha256 = await hashFile(temporary);

        if (
          expectedSha256 &&
          sha256.toLowerCase() !== expectedSha256.toLowerCase()
        ) {
          return rejectCandidate(
            "This is not the original media file: its SHA-256 fingerprint does not match."
          );
        }

        const filename = `${crypto.randomUUID()}${extension}`;
        destination = path.join(MEDIA, filename);
        fs.renameSync(temporary, destination);

        const previousFile = existing?.file;
        const previousProxyFile = existing?.proxyFile;
        const preserveProxy = Boolean(
          existing?.proxyFile &&
          path.basename(existing.proxyFile) === existing.proxyFile &&
          existing.proxySourceSha256 === sha256 &&
          fs.existsSync(path.join(PROXIES, existing.proxyFile))
        );

        const nextAsset = {
          ...(existing || {}),
          id,
          file: filename,
          name: safeName,
          mime,
          kind,
          ...info,
          sha256,
          sourceMetadataVersion: 1,
          size: stat.size,
          duration: kind === "image" ? 5 : info.duration || existing?.duration || 0,
          width: info.width || 0,
          height: info.height || 0,
          hasAudio: Boolean(info.hasAudio),
          url: `/api/media/${id}`,
          available: true,
          proxyFile: preserveProxy ? existing.proxyFile : undefined,
          proxySourceSha256: preserveProxy ? existing.proxySourceSha256 : undefined,
          proxySize: preserveProxy ? existing.proxySize : undefined,
          proxyWidth: preserveProxy ? existing.proxyWidth : undefined,
          proxyHeight: preserveProxy ? existing.proxyHeight : undefined
        };

        if (existingIndex >= 0) {
          assets[existingIndex] = nextAsset;
        } else {
          assets.push(nextAsset);
        }

        try {
          saveAssets();
        } catch (error) {
          if (existingIndex >= 0) {
            assets[existingIndex] = existing;
          } else {
            assets = assets.filter(item => item.id !== id);
          }
          throw error;
        }

        if (
          !preserveProxy &&
          typeof previousProxyFile === "string" &&
          path.basename(previousProxyFile) === previousProxyFile
        ) {
          const oldProxyPath = path.join(PROXIES, previousProxyFile);
          if (fs.existsSync(oldProxyPath)) fs.unlinkSync(oldProxyPath);
        }

        if (
          previousFile &&
          previousFile !== filename &&
          path.basename(previousFile) === previousFile &&
          !assets.some(item => item.file === previousFile)
        ) {
          const oldPath = path.join(MEDIA, previousFile);
          if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
        }

        return send(res, 200, nextAsset);
      } catch (error) {
        if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
        if (destination && fs.existsSync(destination)) {
          const registered = assets.some(item => item.file === path.basename(destination));
          if (!registered) fs.unlinkSync(destination);
        }
        throw error;
      }
    }

    if (req.method === "GET" && url.pathname === "/api/projects") {
      const projects = [];

      for (const entry of fs.readdirSync(PROJECTS, { withFileTypes: true })) {
        if (!entry.isFile() || !entry.name.endsWith(".json") || entry.name === "autosave.json") {
          continue;
        }

        try {
          const document = JSON.parse(
            fs.readFileSync(path.join(PROJECTS, entry.name), "utf8")
          );
          projects.push(projectSummary(document));
        } catch {
          // Leave invalid project files untouched for possible recovery.
        }
      }

      projects.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
      return send(res, 200, { projects });
    }

    if (req.method === "GET" && url.pathname === "/api/projects/autosave") {
      const result = readAutosaveWithBackup(
        AUTOSAVE,
        AUTOSAVE_BACKUP,
        validateProjectDocument,
      );

      if (!result) {
        return send(res, 404, { error: "No valid autosave or recovery copy is available." });
      }

      if (result.recovered) {
        console.warn("Recovered Video autosave from the previous valid copy.");
      }

      return send(res, 200, result.document);
    }

    if (req.method === "PUT" && url.pathname === "/api/projects/autosave") {
      const document = await parseBody(req);
      validateProjectDocument(document);

      backupValidAutosave(
        AUTOSAVE,
        AUTOSAVE_BACKUP,
        validateProjectDocument,
      );

      const saved = writeProjectFile(AUTOSAVE, document, false);
      return send(res, 200, { ok: true, updatedAt: saved.updatedAt });
    }

    if (
      req.method === "GET" &&
      parts[0] === "api" &&
      parts[1] === "projects" &&
      parts[2] &&
      parts[3] === "versions" &&
      parts.length === 4
    ) {
      const id = parts[2];
      if (!validProjectId(id)) {
        return send(res, 400, { error: "Invalid project ID." });
      }

      const prefix = `${id}-`;
      const files = fs.readdirSync(PROJECT_BACKUPS)
        .filter(name =>
          name.startsWith(prefix) &&
          /^[0-9]+\.json$/.test(name.slice(prefix.length))
        )
        .sort()
        .reverse();

      const versions = [];

      for (const file of files) {
        try {
          const document = JSON.parse(
            fs.readFileSync(path.join(PROJECT_BACKUPS, file), "utf8")
          );
          validateProjectDocument(document);
          if (document.id !== id) continue;

          versions.push({
            file,
            name: document.name,
            updatedAt: document.updatedAt || document.createdAt || "",
            clipCount: document.clips.length
          });
        } catch {
          // Skip damaged backup files without deleting them.
        }
      }

      return send(res, 200, { versions });
    }

    if (
      req.method === "POST" &&
      parts[0] === "api" &&
      parts[1] === "projects" &&
      parts[2] &&
      parts[3] === "restore" &&
      parts.length === 4
    ) {
      const id = parts[2];
      if (!validProjectId(id)) {
        return send(res, 400, { error: "Invalid project ID." });
      }

      const body = await parseBody(req);
      const backupName = body?.file;
      const prefix = `${id}-`;

      if (
        typeof backupName !== "string" ||
        path.basename(backupName) !== backupName ||
        !backupName.startsWith(prefix) ||
        !/^[0-9]+\.json$/.test(backupName.slice(prefix.length))
      ) {
        return send(res, 400, { error: "Invalid backup filename." });
      }

      const currentFile = path.join(PROJECTS, `${id}.json`);
      const backupFile = path.join(PROJECT_BACKUPS, backupName);

      if (!fs.existsSync(currentFile)) {
        return send(res, 404, { error: "Current project not found." });
      }
      if (!fs.existsSync(backupFile)) {
        return send(res, 404, { error: "That project version no longer exists." });
      }

      const previousVersion = JSON.parse(fs.readFileSync(backupFile, "utf8"));
      validateProjectDocument(previousVersion);

      if (previousVersion.id !== id) {
        return send(res, 400, { error: "Backup does not belong to this project." });
      }

      // Preserve the currently saved project as another version before restoring.
      const restored = writeProjectFile(currentFile, previousVersion, true);
      return send(res, 200, { project: restored });
    }

    if (
      req.method === "GET" &&
      parts[0] === "api" &&
      parts[1] === "projects" &&
      parts[2] &&
      parts.length === 3
    ) {
      const id = parts[2];
      if (!validProjectId(id)) return send(res, 400, { error: "Invalid project ID." });

      const file = path.join(PROJECTS, `${id}.json`);
      if (!fs.existsSync(file)) return send(res, 404, { error: "Project not found." });

      const document = JSON.parse(fs.readFileSync(file, "utf8"));
      validateProjectDocument(document);
      return send(res, 200, document);
    }

    if (
      req.method === "PUT" &&
      parts[0] === "api" &&
      parts[1] === "projects" &&
      parts[2] &&
      parts.length === 3
    ) {
      const id = parts[2];
      if (!validProjectId(id)) return send(res, 400, { error: "Invalid project ID." });

      const document = await parseBody(req);
      validateProjectDocument(document);

      if (document.id !== id) {
        return send(res, 400, { error: "Project ID does not match the requested file." });
      }

      const file = path.join(PROJECTS, `${id}.json`);
      const saved = writeProjectFile(file, document, true);
      return send(res, 200, projectSummary(saved));
    }

    if (
      req.method === "DELETE" &&
      parts[0] === "api" &&
      parts[1] === "media" &&
      parts[2] &&
      parts.length === 3
    ) {
      const id = parts[2];

      if (!validProjectId(id)) {
        return send(res, 400, { error: "Invalid media ID." });
      }

      const index = assets.findIndex(item => item.id === id);
      if (index < 0) {
        return send(res, 404, { error: "Media item not found." });
      }

      const asset = assets[index];

      if (
        typeof asset.file !== "string" ||
        path.basename(asset.file) !== asset.file
      ) {
        return send(res, 400, { error: "Invalid media storage filename." });
      }

      const sourceFile = path.join(MEDIA, asset.file);
      const proxyFile = asset.proxyFile;
      const tombstone = path.join(
        MEDIA,
        `.katz-studio-delete-${crypto.randomUUID()}`
      );

      let movedFile = false;

      // Move the file temporarily so a registry-write failure can be rolled back.
      if (fs.existsSync(sourceFile)) {
        fs.renameSync(sourceFile, tombstone);
        movedFile = true;
      }

      assets.splice(index, 1);

      try {
        saveAssets();
      } catch (error) {
        assets.splice(index, 0, asset);

        if (movedFile && fs.existsSync(tombstone)) {
          fs.renameSync(tombstone, sourceFile);
        }

        throw error;
      }

      if (movedFile && fs.existsSync(tombstone)) {
        try {
          fs.unlinkSync(tombstone);
        } catch (error) {
          console.error("Could not remove temporary media file:", error);
        }
      }

      if (
        typeof proxyFile === "string" &&
        path.basename(proxyFile) === proxyFile
      ) {
        const proxyPath = path.join(PROXIES, proxyFile);
        if (fs.existsSync(proxyPath)) {
          try {
            fs.unlinkSync(proxyPath);
          } catch (error) {
            console.error("Could not remove media proxy:", error);
          }
        }
      }

      return send(res, 200, {
        ok: true,
        id,
        name: asset.name,
        message: "Media removed. Project references were preserved."
      });
    }

    if (req.method === "GET" && parts[0] === "api" && parts[1] === "media" && parts[2]) {
      const asset = assets.find(item => item.id === parts[2]);
      if (!asset) return send(res, 404, { error: "Media not found." });

      const file = path.join(MEDIA, asset.file);
      const stat = fs.statSync(file);
      const range = req.headers.range;
      const headers = {
        "Content-Type": asset.mime,
        "Accept-Ranges": "bytes",
        "Access-Control-Allow-Origin": res.getHeader("Access-Control-Allow-Origin") || "http://localhost:5173",
      };

      if (range) {
        const match = range.match(/bytes=(\d*)-(\d*)/);
        if (!match) {
          res.writeHead(416);
          return res.end();
        }
        const start = Number(match[1] || 0);
        const end = Math.min(Number(match[2] || stat.size - 1), stat.size - 1);
        if (start > end || start >= stat.size) {
          res.writeHead(416);
          return res.end();
        }
        headers["Content-Range"] = `bytes ${start}-${end}/${stat.size}`;
        headers["Content-Length"] = end - start + 1;
        res.writeHead(206, headers);
        return fs.createReadStream(file, { start, end }).pipe(res);
      }

      headers["Content-Length"] = stat.size;
      res.writeHead(200, headers);
      return fs.createReadStream(file).pipe(res);
    }


    if (
      req.method === "POST" &&
      url.pathname === "/api/animation-export/start"
    ) {
      const request = await parseBody(req);
      const format = String(request?.format || "");
      const formatInfo = ANIMATION_EXPORT_FORMATS[format];

      if (!formatInfo) {
        return send(res, 400, { error: "Unsupported animation export format." });
      }

      const width = Math.round(safeNumber(request.width));
      const height = Math.round(safeNumber(request.height));
      const fps = safeNumber(request.fps);
      const duration = safeNumber(request.duration);
      const frameCount = Math.round(safeNumber(request.frameCount));

      if (
        width < 16 || height < 16 ||
        width > 4096 || height > 4096 ||
        width * height > 16777216 ||
        fps < 1 || fps > 60 ||
        duration < 0.1 || duration > 20 ||
        frameCount !== Math.ceil(duration * fps) ||
        frameCount < 1 || frameCount > 600
      ) {
        return send(res, 400, {
          error: "Animation dimensions, frame rate or duration are outside supported limits."
        });
      }

      if (format === "mp4" && (width % 2 !== 0 || height % 2 !== 0)) {
        return send(res, 400, {
          error: "MP4 requires even canvas dimensions."
        });
      }

      const id = crypto.randomUUID();
      const tempDir = fs.mkdtempSync(
        path.join(os.tmpdir(), "katz-animation-export-")
      );

      const job = {
        id,
        format,
        width,
        height,
        fps,
        duration,
        frameCount,
        status: "uploading",
        progress: 0,
        error: "",
        output: `${id}.${formatInfo.extension}`,
        filename: formatInfo.filename,
        tempDir,
        receivedFrames: new Set(),
        child: null,
        cancelled: false
      };

      animationExportJobs.set(id, job);
      return send(res, 201, { id, status: job.status });
    }

    if (
      parts[0] === "api" &&
      parts[1] === "animation-export" &&
      parts[2]
    ) {
      const id = parts[2];
      const job = animationExportJobs.get(id);

      if (!job) {
        return send(res, 404, { error: "Animation export job not found." });
      }

      if (
        req.method === "POST" &&
        parts[3] === "frames" &&
        parts.length === 5
      ) {
        if (job.status !== "uploading") {
          return send(res, 409, { error: "This export is no longer accepting frames." });
        }

        const index = Number(parts[4]);
        if (
          !Number.isInteger(index) ||
          index < 0 ||
          index >= job.frameCount
        ) {
          return send(res, 400, { error: "Invalid animation frame number." });
        }

        if (job.receivedFrames.has(index)) {
          return send(res, 409, { error: "This animation frame was already uploaded." });
        }

        const chunks = [];
        let byteLength = 0;
        let tooLarge = false;

        for await (const chunk of req) {
          byteLength += chunk.length;

          if (byteLength > 18 * 1024 * 1024) {
            tooLarge = true;
            chunks.length = 0;
            continue;
          }

          if (!tooLarge) chunks.push(chunk);
        }

        if (tooLarge) {
          return send(res, 413, { error: "An animation frame exceeds the 18 MB limit." });
        }

        const buffer = Buffer.concat(chunks, byteLength);
        const pngSignature = Buffer.from([
          0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a
        ]);

        if (
          buffer.length < 8 ||
          !buffer.subarray(0, 8).equals(pngSignature)
        ) {
          return send(res, 400, { error: "Uploaded animation frame is not a PNG." });
        }

        const filename = `frame-${String(index).padStart(6, "0")}.png`;
        fs.writeFileSync(path.join(job.tempDir, filename), buffer);
        job.receivedFrames.add(index);
        job.progress = Math.min(
          50,
          Math.round(job.receivedFrames.size / job.frameCount * 50)
        );

        res.writeHead(204);
        return res.end();
      }

      if (
        req.method === "POST" &&
        parts[3] === "finish" &&
        parts.length === 4
      ) {
        if (job.status !== "uploading") {
          return send(res, 409, { error: "This export has already been started." });
        }

        if (job.receivedFrames.size !== job.frameCount) {
          return send(res, 400, {
            error: `Expected ${job.frameCount} frames, received ${job.receivedFrames.size}.`
          });
        }

        job.status = "running";
        job.progress = 50;
        startAnimationEncoding(job);

        return send(res, 202, {
          id: job.id,
          status: job.status,
          progress: job.progress
        });
      }

      if (
        req.method === "GET" &&
        parts[3] === "status" &&
        parts.length === 4
      ) {
        return send(res, 200, {
          id: job.id,
          format: job.format,
          status: job.status,
          progress: job.progress,
          error: job.error
        });
      }

      if (
        req.method === "POST" &&
        parts[3] === "cancel" &&
        parts.length === 4
      ) {
        if (job.status !== "completed") {
          job.cancelled = true;
          job.status = "failed";
          job.error = "Export cancelled.";

          if (job.child) job.child.kill();
          job.child = null;
          removeAnimationTemp(job);

          try {
            fs.rmSync(path.join(EXPORTS, job.output), { force: true });
          } catch {}
        }

        return send(res, 200, { id: job.id, status: job.status });
      }

      if (
        req.method === "GET" &&
        parts[3] === "download" &&
        parts.length === 4
      ) {
        if (job.status !== "completed") {
          return send(res, 409, { error: "Animation export is not ready." });
        }

        const file = path.join(EXPORTS, job.output);
        if (!fs.existsSync(file)) {
          return send(res, 404, { error: "The exported animation file is missing." });
        }

        const info = ANIMATION_EXPORT_FORMATS[job.format];
        res.writeHead(200, {
          "Content-Type": info.mime,
          "Content-Length": fs.statSync(file).size,
          "Content-Disposition": `attachment; filename="${info.filename}"`,
          "X-Content-Type-Options": "nosniff"
        });

        return fs.createReadStream(file).pipe(res);
      }
    }

    if (req.method === "POST" && url.pathname === "/api/export") {
      const request = await parseBody(req);
      const job = startExport(request);
      return send(res, 202, {
        id: job.id, status: job.status,
        encoder: job.encoder, hardware: job.hardware,
        audioMode: job.audioMode,
      });
    }

    if (
      req.method === "POST" &&
      parts[0] === "api" &&
      parts[1] === "jobs" &&
      parts[2] &&
      parts[3] === "cancel"
    ) {
      const job = jobs.get(parts[2]);
      if (!job) return send(res, 404, { error: "Export job not found." });
      if (["completed", "failed", "cancelled"].includes(job.status)) {
        return send(res, 200, { id: job.id, status: job.status });
      }
      if (job.status !== "cancelling") {
        if (!job.child) {
          return send(res, 409, { error: "Export job cannot be cancelled in its current state." });
        }
        job.cancelRequested = true;
        job.status = "cancelling";
        job.child.kill("SIGTERM");
      }
      return send(res, 202, { id: job.id, status: job.status });
    }

    if (req.method === "GET" && parts[0] === "api" && parts[1] === "jobs" && parts[2]) {
      const job = jobs.get(parts[2]);
      if (!job) return send(res, 404, { error: "Export job not found." });
      return send(res, 200, {
        id: job.id, status: job.status, progress: job.progress,
        encoder: job.encoder, hardware: job.hardware,
        audioMode: job.audioMode,
        error: job.error,
        download: job.status === "completed" ? `/api/exports/${job.id}` : null,
      });
    }

    if (req.method === "GET" && parts[0] === "api" && parts[1] === "exports" && parts[2]) {
      const job = jobs.get(parts[2]);
      if (!job || job.status !== "completed") {
        return send(res, 404, { error: "Export is not ready." });
      }
      const file = path.join(EXPORTS, job.output);
      res.writeHead(200, {
        "Content-Type": "video/mp4",
        "Content-Length": fs.statSync(file).size,
        "Content-Disposition": `attachment; filename="KatZ Studio-${job.id}.mp4"`,
        "Access-Control-Allow-Origin": res.getHeader("Access-Control-Allow-Origin") || "http://localhost:5173",
      });
      return fs.createReadStream(file).pipe(res);
    }

    if (serveInstalledModuleAsset(req, res, url)) return;
    if (serveStudioModuleAsset(req, res, url)) return;
    if (serveUnavailableOptionalModuleAsset(req, res, url)) return;
    if (serveDesktopWeb(req, res, url)) return;

    return send(res, 404, { error: "Route not found." });
  } catch (error) {
    console.error(error);
    return send(res, 400, { error: error.message || "Request failed." });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  const address = server.address();
  const actualPort = address && typeof address === "object"
    ? address.port
    : PORT;
  console.log(`KatZ Studio video service listening on http://127.0.0.1:${actualPort}`);
  console.log("NVENC H.264:", hardware.h264 ? "available" : "not available");
  console.log("NVENC HEVC:", hardware.hevc ? "available" : "not available");
  console.log(`Media storage: ${MEDIA}`);
  console.log(`Export storage: ${EXPORTS}`);
});

export { server };
