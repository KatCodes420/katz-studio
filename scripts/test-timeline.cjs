"use strict";

const fs = require("node:fs");
const ts = require("typescript");
const assert = require("node:assert/strict");

const sourcePath = "src/components/VideoStudio.tsx";
const source = fs.readFileSync(sourcePath, "utf8");
const styles = fs.readFileSync("src/components/VideoStudio.css", "utf8");
const shortcutSource = fs.readFileSync("src/shortcuts/registry.ts", "utf8");
const ast = ts.createSourceFile(
  sourcePath,
  source,
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX
);

if (ast.parseDiagnostics.length) {
  throw new Error("VideoStudio.tsx has TypeScript parser errors.");
}

// Extract and execute the real function declarations from the component.
const functionNodes = new Map();

function visit(node) {
  if (ts.isFunctionDeclaration(node) && node.name) {
    const name = node.name.text;
    const entries = functionNodes.get(name) || [];
    entries.push(node);
    functionNodes.set(name, entries);
  }
  ts.forEachChild(node, visit);
}
visit(ast);

function loadSharedModule(filePath) {
  const moduleSource = fs.readFileSync(filePath, "utf8");
  const compiledModule = ts.transpileModule(moduleSource, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS
    }
  }).outputText;

  const loadedModule = { exports: {} };
  new Function("exports", "require", "module", compiledModule)(
    loadedModule.exports,
    require,
    loadedModule
  );
  return loadedModule.exports;
}

const sharedDependencies = {
  ...loadSharedModule("src/shared/clipboard.ts"),
  ...loadSharedModule("src/shared/history.ts"),
  setSelectedClipIds() {}
};

function loadFunction(name, dependencies = {}) {
  const matches = functionNodes.get(name) || [];
  assert.equal(matches.length, 1, `Expected one application function: ${name}`);

  const compiled = ts.transpileModule(matches[0].getText(ast), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 }
  }).outputText;

  const injectedDependencies = {
    ...sharedDependencies,
    ...dependencies
  };

  return new Function(
    ...Object.keys(injectedDependencies),
    `${compiled}\nreturn ${name};`
  )(...Object.values(injectedDependencies));
}

const clone = value => JSON.parse(JSON.stringify(value));
const resolveTimelinePlaybackTime = loadFunction("resolveTimelinePlaybackTime");
const findActivePreviewClips = loadFunction("findActivePreviewClips");
const allocateVideoAudioTrack = loadFunction("allocateVideoAudioTrack");
const calculateTimelineCanvasWidth = loadFunction("calculateTimelineCanvasWidth");

const DEFAULT_ANIMATION = {
  x: 0, y: 0, scale: 1, opacity: 1, volume: 1
};

const applyKeyframeEasing = loadFunction("applyKeyframeEasing");
const evaluateClipAnimation = loadFunction(
  "evaluateClipAnimation",
  { DEFAULT_ANIMATION, applyKeyframeEasing }
);
const trackIsLocked = loadFunction("trackIsLocked");
const moveClipGroup = loadFunction("moveClipGroup");
const preserveLockedTrackClips = loadFunction("preserveLockedTrackClips");
const findAdjacentTimelineMarker = loadFunction("findAdjacentTimelineMarker");
const findAdjacentClipPairs = loadFunction("findAdjacentClipPairs");
const applyRollEdit = loadFunction("applyRollEdit");
const findAdjacentSlideTriplet = loadFunction("findAdjacentSlideTriplet");
const applySlipEdit = loadFunction("applySlipEdit");
const applySlideEdit = loadFunction("applySlideEdit", { findAdjacentSlideTriplet });

let idCounter = 0;
const uid = () => `test-id-${++idCounter}`;

const timeline = [
  { id: "A", assetId: "a", start: 0, duration: 4, sourceStart: 0, track: 0, volume: 1, includeAudio: true },
  {
    id: "B", assetId: "b", start: 4, duration: 3,
    sourceStart: 0, track: 0, volume: 1, includeAudio: true,
    keyframes: [
      { id: "b0", time: 0, x: 0, y: 0, scale: 1, opacity: 1, volume: 1 },
      { id: "b3", time: 3, x: 30, y: 0, scale: 1, opacity: 1, volume: 1 }
    ]
  },
  { id: "C", assetId: "c", start: 7, duration: 2, sourceStart: 0, track: 0, volume: 1, includeAudio: true },
  { id: "D", assetId: "d", start: 7, duration: 4, sourceStart: 0, track: 1, volume: 1, includeAudio: true },
  { id: "E", assetId: "e", start: 6, duration: 2, sourceStart: 0, track: 1, volume: 1, includeAudio: true },
  {
    id: "F", assetId: "f", start: 2, duration: 7,
    sourceStart: 0, track: 2, volume: 1, includeAudio: true,
    keyframes: [
      { id: "f0", time: 0, x: 0, y: 0, scale: 1, opacity: 1, volume: 1 },
      { id: "f2", time: 2, x: 20, y: 0, scale: 1, opacity: 1, volume: 1 },
      { id: "f5", time: 5, x: 50, y: 0, scale: 1, opacity: 1, volume: 1 },
      { id: "f7", time: 7, x: 70, y: 0, scale: 1, opacity: 1, volume: 1 }
    ]
  },
  { id: "G", assetId: "g", start: 5, duration: 1, sourceStart: 0, track: 1, volume: 1, includeAudio: true },
  { id: "H", assetId: "h", start: 1, duration: 2, sourceStart: 0, track: 1, volume: 1, includeAudio: true }
];

function makeHistory(clipsRef) {
  const clipHistoryRef = {
    current: { past: [], future: [] }
  };

  const recordClipHistory = loadFunction("recordClipHistory", {
    clipHistoryRef
  });

  const commitClips = loadFunction("commitClips", {
    recordClipHistory,
    clipsRef,
    setClips: next => { clipsRef.current = next; }
  });

  return { clipHistoryRef, recordClipHistory, commitClips };
}

function runRippleDelete(scope, lockedTrackIds = [], selectedIds = ["B"]) {
  idCounter = 0;

  const tracks = [0, 1, 2].map(id => ({ id, locked: lockedTrackIds.includes(id) }));
  const clipsRef = { current: clone(timeline) };
  const history = makeHistory(clipsRef);

  let selected = selectedIds[0] ?? "";
  let selectedClipIds = [...selectedIds];
  let playhead = 8;

  const remove = loadFunction("rippleDeleteSelectedClip", {
    clipsRef,
    selectedClipId: selected,
    selectedClipIds,
    rippleScope: scope,
    tracks,
    trackIsLocked,
    commitClips: history.commitClips,
    setSelectedClipId: value => { selected = value; },
    setSelectedClipIds: value => { selectedClipIds = value; },
    setPlayhead: update => {
      playhead = typeof update === "function" ? update(playhead) : update;
    },
    setStatus() {},
    uid,
    evaluateClipAnimation
  });

  const changed = remove();

  return {
    clips: clipsRef.current,
    selected,
    selectedClipIds,
    playhead,
    changed,
    history: history.clipHistoryRef.current
  };
}

function runGroupTrimStart(clips, selectedIds, pixelDelta, options = {}) {
  const tracks = options.tracks ?? [0, 1, 2].map(id => ({
    id,
    locked: (options.lockedTrackIds ?? []).includes(id)
  }));
  const before = clone(clips);
  const clipsRef = { current: clone(before) };
  const original = clone(before.find(clip => clip.id === selectedIds[0]));
  assert.ok(original, "The primary selected clip must exist.");

  const gestureRef = {
    current: {
      pointerId: 42,
      clipId: original.id,
      selectedClipIds: [...selectedIds],
      mode: "trim-start",
      startX: 100,
      startY: 20,
      original,
      before,
      beforeById: new Map(before.map(clip => [clip.id, clip])),
      didMove: false,
      volumeLineTop: 0,
      volumeLineHeight: 100
    }
  };
  const history = makeHistory(clipsRef);

  const move = loadFunction("handleTimelinePointerMove", {
    gestureRef,
    tracks,
    trackIsLocked,
    snapTimelineTime: value => value,
    snapEnabled: false,
    settings: { fps: 30 },
    assets: [],
    assetsById: new Map(),
    nestedSequences: options.nestedSequences ?? [],
    tracksById: new Map(tracks.map(track => [track.id, track])),
    rippleEnabled: options.rippleEnabled ?? false,
    rippleScope: options.rippleScope ?? "all",
    clipsRef,
    setClips: next => { clipsRef.current = next; },
    queueTimelineClipRender: next => { clipsRef.current = next; },
    cancelTimelineClipRender: next => { clipsRef.current = next; },
    setSnapGuideTime() {},
    setActiveTrackId() {},
    setStatus() {}
  });

  move({
    pointerId: 42,
    clientX: 100 + pixelDelta,
    clientY: 20,
    pointerType: "mouse",
    buttons: 1
  });

  const finish = loadFunction("finishTimelineGesture", {
    gestureRef,
    recordClipHistory: history.recordClipHistory,
    suppressClipClickRef: { current: false },
    clipsRef,
    flushTimelineClipRender() {},
    setSnapGuideTime() {},
    setActiveTrackId() {},
    setPlayhead() {},
    setStatus() {},
    rippleEnabled: options.rippleEnabled ?? false,
    rippleScope: options.rippleScope ?? "all",
    window: { setTimeout: callback => callback() }
  });
  finish({ pointerId: 42 });

  return { clips: clipsRef.current, history: history.clipHistoryRef.current };
}

function runRippleTrim(
  scope,
  pixelDelta,
  enabled = true,
  lockedTrackIds = [],
  selectedIds = ["B"],
  extraClips = [],
  assetDurations = {}
) {
  const tracks = [0, 1, 2].map(id => ({
    id,
    locked: lockedTrackIds.includes(id)
  }));
  const before = [...clone(timeline), ...clone(extraClips)];
  const clipsRef = { current: clone(before) };
  const original = clone(before.find(clip => clip.id === selectedIds[0]));
  const gestureRef = {
    current: {
      pointerId: 42,
      clipId: original.id,
      selectedClipIds: [...selectedIds],
      mode: "trim-end",
      startX: 100,
      startY: 20,
      original,
      before,
      beforeById: new Map(before.map(clip => [clip.id, clip])),
      didMove: false,
      volumeLineTop: 0,
      volumeLineHeight: 100
    }
  };

  const history = makeHistory(clipsRef);
  let status = "";
  let suppressed = false;

  const move = loadFunction("handleTimelinePointerMove", {
    gestureRef,
    tracks,
    trackIsLocked,
    snapTimelineTime: value => value,
    snapEnabled: false,
    settings: { fps: 30 },
    assets: [],
    assetsById: new Map(
      Object.entries(assetDurations).map(([id, duration]) => [
        id, { id, duration }
      ])
    ),
    tracksById: new Map(tracks.map(track => [track.id, track])),
    rippleEnabled: enabled,
    rippleScope: scope,
    clipsRef,
    setClips: next => { clipsRef.current = next; },
    queueTimelineClipRender: next => { clipsRef.current = next; },
    cancelTimelineClipRender: next => { clipsRef.current = next; },
    setSnapGuideTime() {},
    setActiveTrackId() {},
    setStatus: value => { status = value; }
  });

  move({
    pointerId: 42,
    clientX: 100 + pixelDelta,
    clientY: 20,
    pointerType: "mouse",
    buttons: 1
  });

  const finish = loadFunction("finishTimelineGesture", {
    gestureRef,
    recordClipHistory: history.recordClipHistory,
    suppressClipClickRef: {
      get current() { return suppressed; },
      set current(value) { suppressed = value; }
    },
    clipsRef,
    flushTimelineClipRender() {},
    setSnapGuideTime() {},
    setActiveTrackId() {},
    setPlayhead() {},
    setStatus: value => { status = value; },
    rippleEnabled: enabled,
    rippleScope: scope,
    window: { setTimeout: callback => callback() }
  });

  finish({ pointerId: 42 });

  return {
    clips: clipsRef.current,
    history: history.clipHistoryRef.current,
    status,
    before
  };
}

function runNestedTrimStart(clip, sequenceDuration, pixelDelta) {
  const tracks = [{ id: 0, locked: false }];
  const before = [clone(clip)];
  const clipsRef = { current: clone(before) };
  const original = clone(before[0]);
  const gestureRef = {
    current: {
      pointerId: 42,
      clipId: original.id,
      selectedClipIds: [original.id],
      mode: "trim-start",
      startX: 100,
      startY: 20,
      original,
      before,
      beforeById: new Map(before.map(item => [item.id, item])),
      didMove: false,
      volumeLineTop: 0,
      volumeLineHeight: 100
    }
  };

  const move = loadFunction("handleTimelinePointerMove", {
    gestureRef,
    tracks,
    trackIsLocked,
    snapTimelineTime: value => value,
    snapEnabled: false,
    settings: { fps: 30 },
    assets: [],
    assetsById: new Map(),
    nestedSequences: [{
      id: clip.nestedSequenceId,
      name: "Trim boundary fixture",
      duration: sequenceDuration,
      clips: [],
      tracks
    }],
    tracksById: new Map(tracks.map(track => [track.id, track])),
    rippleEnabled: false,
    rippleScope: "all",
    clipsRef,
    setClips: next => { clipsRef.current = next; },
    queueTimelineClipRender: next => { clipsRef.current = next; },
    cancelTimelineClipRender: next => { clipsRef.current = next; },
    setSnapGuideTime() {},
    setActiveTrackId() {},
    setStatus() {}
  });

  move({
    pointerId: 42,
    clientX: 100 + pixelDelta,
    clientY: 20,
    pointerType: "mouse",
    buttons: 1
  });

  return clipsRef.current[0];
}

function runSnap(value, options = {}) {
  const clipsRef = { current: options.clips || clone(timeline) };
  const guideUpdates = [];
  const snap = loadFunction("snapTimelineTime", {
    snapEnabled: options.enabled ?? true,
    settings: { fps: options.fps ?? 30 },
    clipsRef,
    playhead: options.playhead ?? 100,
    gestureRef: { current: options.gesture ? {} : null },
    setSnapGuideTime: time => guideUpdates.push(time)
  });

  const result = snap(value, options.track ?? 0, options.exclude ?? "none");

  if (options.captureGuide) {
    return {
      value: result,
      guide: guideUpdates.length
        ? guideUpdates[guideUpdates.length - 1]
        : null
    };
  }

  return result;
}

function makeClipboard(initialPlayhead = 5, lockedTrackIds = [], selectedIds = ["B"]) {
  const tracks = [
    { id: 0, kind: "visual", locked: lockedTrackIds.includes(0) },
    { id: 1, kind: "audio", locked: lockedTrackIds.includes(1) },
    { id: 2, kind: "visual", locked: lockedTrackIds.includes(2) }
  ];
  const clipsRef = { current: clone(timeline) };
  const history = makeHistory(clipsRef);

  const clipClipboardRef = { current: null };
  const clipClipboardPasteCursorRef = { current: null };
  let selectedClipId = selectedIds[0] ?? "";
  let selectedClipIds = [...selectedIds];
  let selectedAssetId = "";
  let activeTrackId = 0;
  let playhead = initialPlayhead;
  let hasCopied = false;

  const copy = loadFunction("copySelectedClip", {
    clipsRef,
    selectedClipId,
    selectedClipIds,
    clipClipboardRef,
    clipClipboardPasteCursorRef,
    setHasCopiedClip: value => { hasCopied = value; },
    assets: [{ id: "b", name: "test-video.mp4" }],
    setStatus() {}
  });

  function paste() {
    const pasteNow = loadFunction("pasteCopiedClip", {
      remapPastedClipGroupId: loadFunction("remapPastedClipGroupId"),
      uid,
      clipsRef,
      clipClipboardRef,
      playhead,
      clipClipboardPasteCursorRef,
      tracks,
      activeTrackId,
      snapTimelineTime: value => value,
      commitClips: history.commitClips,
      setSelectedClipId: value => { selectedClipId = value; },
      setSelectedClipIds: value => { selectedClipIds = value; },
      setSelectedAssetId: value => { selectedAssetId = value; },
      setActiveTrackId: value => { activeTrackId = value; },
      setPlayhead: value => { playhead = value; },
      setStatus() {}
    });
    return pasteNow();
  }

  const deleteNow = loadFunction("deleteSelectedClip", {
    clipsRef, selectedClipId, selectedClipIds, tracks, trackIsLocked,
    commitClips: history.commitClips,
    setSelectedClipId: value => { selectedClipId = value; },
    setSelectedClipIds: value => { selectedClipIds = value; },
    setStatus() {}
  });

  const cutNow = loadFunction("cutSelectedClip", {
    clipsRef, selectedClipId, selectedClipIds, tracks, trackIsLocked,
    copySelectedClip: copy,
    deleteSelectedClip: deleteNow,
    setStatus() {}
  });

  function undo() {
    const undoNow = loadFunction("undoClips", {
      clipHistoryRef: history.clipHistoryRef,
      clipsRef,
      tracks,
      preserveLockedTrackClips,
      setClips: next => { clipsRef.current = next; },
      setStatus() {}
    });
    return undoNow();
  }

  return {
    clipsRef,
    history,
    clipClipboardRef,
    copy,
    cut: () => cutNow(),
    delete: () => deleteNow(),
    paste,
    undo,
    get selectedClipId() { return selectedClipId; },
    get selectedClipIds() { return selectedClipIds; },
    get selectedAssetId() { return selectedAssetId; },
    get activeTrackId() { return activeTrackId; },
    get playhead() { return playhead; },
    get hasCopied() { return hasCopied; }
  };
}

const get = (result, id) => (Array.isArray(result) ? result : result.clips).find(clip => clip.id === id);
const tests = [];

function test(name, callback) {
  tests.push({ name, callback });
}

test("Ripple Delete removes the selected clip", () => {
  assert.equal(get(runRippleDelete("track"), "B"), undefined);
});

test("Current Track Ripple Delete closes the gap exactly", () => {
  const result = runRippleDelete("track");
  assert.equal(get(result, "C").start, 4);
  assert.equal(get(result, "A").start, 0);
});

test("Current Track leaves other tracks untouched", () => {
  const result = runRippleDelete("track");
  assert.equal(get(result, "D").start, 7);
  assert.equal(get(result, "E").start, 6);
  assert.equal(get(result, "F").start, 2);
});

test("All Tracks shifts clips after the deleted interval", () => {
  const result = runRippleDelete("all");
  assert.equal(get(result, "C").start, 4);
  assert.equal(get(result, "D").start, 4);
});

test("Overlapping clip retains its remaining source", () => {
  const result = runRippleDelete("all");
  assert.equal(get(result, "E").start, 4);
  assert.equal(get(result, "E").sourceStart, 1);
  assert.equal(get(result, "E").duration, 1);
});

test("Clip spanning the deleted interval is split correctly", () => {
  const result = runRippleDelete("all");
  const right = result.clips.find(c => c.track === 2 && c.sourceStart === 5);
  assert.ok(get(result, "F"));
  assert.ok(right);
  assert.equal(get(result, "F").duration, 2);
  assert.equal(right.start, 4);
  assert.equal(right.duration, 2);
});

test("Clip inside deleted interval is removed", () => {
  assert.equal(get(runRippleDelete("all"), "G"), undefined);
});

test("Split clips retain keyframe values and local times", () => {
  const result = runRippleDelete("all");
  const left = get(result, "F");
  const right = result.clips.find(c => c.track === 2 && c.sourceStart === 5);
  assert.equal(left.keyframes.at(-1).time, 2);
  assert.equal(left.keyframes.at(-1).x, 20);
  assert.equal(right.keyframes[0].time, 0);
  assert.equal(right.keyframes[0].x, 50);
});

test("Ripple Delete updates playhead and selection", () => {
  const result = runRippleDelete("all");
  assert.equal(result.playhead, 5);
  assert.equal(result.selected, "");
});

test("Ripple Delete records one undo snapshot", () => {
  const result = runRippleDelete("all");
  assert.equal(result.history.past.length, 1);
  assert.deepEqual(result.history.past[0], timeline);
});

test("Track Ripple Delete handles multiple separated selected ranges", () => {
  const result = runRippleDelete("track", [], ["H", "G"]);

  assert.equal(get(result, "H"), undefined);
  assert.equal(get(result, "G"), undefined);
  assert.equal(get(result, "D").start, 4);
  assert.equal(get(result, "E").start, 3);
  assert.deepEqual(
    result.clips.filter(clip => clip.track === 0 || clip.track === 2),
    timeline.filter(clip => clip.track === 0 || clip.track === 2)
  );
  assert.equal(result.history.past.length, 1);
  assert.equal(result.selected, "");
  assert.deepEqual(result.selectedClipIds, []);
});

test("All Tracks Ripple Delete applies merged group ranges across unlocked tracks", () => {
  const result = runRippleDelete("all", [], ["H", "G"]);

  assert.equal(get(result, "H"), undefined);
  assert.equal(get(result, "G"), undefined);
  assert.equal(get(result, "C").start, 4);
  assert.equal(get(result, "D").start, 4);
  assert.equal(get(result, "E").start, 3);

  const bSegments = result.clips.filter(clip => clip.assetId === "b");
  assert.equal(bSegments.length, 2);
  assert.deepEqual(
    bSegments.map(clip => [clip.start, clip.duration]),
    [[2, 1], [3, 1]]
  );
  assert.equal(result.history.past.length, 1);
});

test("Group Ripple Delete rejects the entire selection when one selected track is locked", () => {
  const before = clone(timeline);
  const result = runRippleDelete("all", [1], ["B", "D"]);

  assert.deepEqual(result.clips, before);
  assert.deepEqual(result.selectedClipIds, ["B", "D"]);
  assert.equal(result.history.past.length, 0);
});

test("Nested start trim clamps to the referenced sequence source boundary", () => {
  const trimmed = runNestedTrimStart({
    id: "nested-boundary",
    assetId: "",
    nestedSequenceId: "sequence-boundary",
    start: 2,
    duration: 0.6,
    sourceStart: 3.4,
    track: 0,
    volume: 1,
    includeAudio: true
  }, 4, 192);

  assert.equal(trimmed.start, 2.5);
  assert.ok(Math.abs(trimmed.duration - 0.1) < 0.000001);
  assert.equal(trimmed.sourceStart, 3.9);
  assert.ok(trimmed.sourceStart + trimmed.duration <= 4.000001);
});

test("Multi-clip trim-start applies one shared offset across tracks and commits once", () => {
  const clips = [
    {
      id: "trim-a", assetId: "asset-a", start: 3, duration: 4,
      sourceStart: 2, track: 0, volume: 1, includeAudio: true
    },
    {
      id: "trim-b", assetId: "asset-b", start: 5, duration: 3,
      sourceStart: 1, track: 1, volume: 1, includeAudio: true
    },
    {
      id: "untouched", assetId: "asset-c", start: 8, duration: 2,
      sourceStart: 0, track: 2, volume: 1, includeAudio: true
    }
  ];
  const result = runGroupTrimStart(clips, ["trim-a", "trim-b"], 48);
  const byId = new Map(result.clips.map(clip => [clip.id, clip]));

  assert.deepEqual(
    [byId.get("trim-a").start, byId.get("trim-a").sourceStart, byId.get("trim-a").duration],
    [4, 3, 3]
  );
  assert.deepEqual(
    [byId.get("trim-b").start, byId.get("trim-b").sourceStart, byId.get("trim-b").duration],
    [6, 2, 2]
  );
  assert.deepEqual(byId.get("untouched"), clips[2]);
  assert.equal(result.history.past.length, 1);
});

test("Group trim-start clamps at timeline zero and source zero", () => {
  const clips = [
    {
      id: "zero-a", assetId: "asset-a", start: 1, duration: 1,
      sourceStart: 0.5, track: 0, volume: 1, includeAudio: true
    },
    {
      id: "zero-b", assetId: "asset-b", start: 4, duration: 2,
      sourceStart: 2, track: 1, volume: 1, includeAudio: true
    }
  ];
  const result = runGroupTrimStart(clips, ["zero-a", "zero-b"], -96);
  const byId = new Map(result.clips.map(clip => [clip.id, clip]));

  assert.ok(Math.abs(byId.get("zero-a").start - 0.5) < 0.000001);
  assert.equal(byId.get("zero-a").sourceStart, 0);
  assert.ok(Math.abs(byId.get("zero-b").start - 3.5) < 0.000001);
  assert.ok(Math.abs(byId.get("zero-b").sourceStart - 1.5) < 0.000001);
  assert.ok(result.clips.every(clip => clip.start >= 0 && clip.sourceStart >= 0));
});

test("Group trim-start respects nested source bounds and minimum clip duration", () => {
  const clips = [
    {
      id: "nested-trim", assetId: "", nestedSequenceId: "short-sequence",
      start: 10, duration: 0.6, sourceStart: 3.4, track: 0,
      volume: 1, includeAudio: true
    },
    {
      id: "short-trim", assetId: "asset-b", start: 20, duration: 0.4,
      sourceStart: 1, track: 1, volume: 1, includeAudio: true
    }
  ];
  const result = runGroupTrimStart(clips, ["nested-trim", "short-trim"], 48, {
    nestedSequences: [{
      id: "short-sequence", name: "Short sequence", duration: 4,
      clips: [], tracks: [{ id: 0, locked: false }]
    }]
  });
  const byId = new Map(result.clips.map(clip => [clip.id, clip]));

  assert.ok(Math.abs(byId.get("nested-trim").start - 10.3) < 0.000001);
  assert.ok(Math.abs(byId.get("nested-trim").sourceStart - 3.7) < 0.000001);
  assert.ok(Math.abs(byId.get("nested-trim").duration - 0.3) < 0.000001);
  assert.ok(
    byId.get("nested-trim").sourceStart + byId.get("nested-trim").duration <= 4.000001
  );
  assert.ok(Math.abs(byId.get("short-trim").duration - 0.1) < 0.000001);
  assert.ok(byId.get("short-trim").duration >= 0.1 - 0.000001);
});

test("Group ripple trim-start closes gaps across All Tracks and Current Track scopes", () => {
  const clips = [
    {
      id: "selected-a", assetId: "asset-a", start: 3, duration: 4,
      sourceStart: 2, track: 0, volume: 1, includeAudio: true
    },
    {
      id: "selected-b", assetId: "asset-b", start: 5, duration: 3,
      sourceStart: 1, track: 1, volume: 1, includeAudio: true
    },
    {
      id: "after-a", assetId: "asset-c", start: 7, duration: 2,
      sourceStart: 0, track: 0, volume: 1, includeAudio: true
    },
    {
      id: "after-b", assetId: "asset-d", start: 8, duration: 2,
      sourceStart: 0, track: 1, volume: 1, includeAudio: true
    },
    {
      id: "after-both", assetId: "asset-e", start: 9, duration: 2,
      sourceStart: 0, track: 2, volume: 1, includeAudio: true
    }
  ];

  const allTracks = runGroupTrimStart(
    clips, ["selected-a", "selected-b"], 48,
    { rippleEnabled: true, rippleScope: "all" }
  );
  const allById = new Map(allTracks.clips.map(clip => [clip.id, clip]));

  assert.deepEqual(
    [allById.get("selected-a").start, allById.get("selected-a").duration, allById.get("selected-a").sourceStart],
    [3, 3, 3]
  );
  assert.deepEqual(
    [allById.get("selected-b").start, allById.get("selected-b").duration, allById.get("selected-b").sourceStart],
    [5, 2, 2]
  );
  assert.equal(allById.get("after-a").start, 6);
  assert.equal(allById.get("after-b").start, 6);
  assert.equal(allById.get("after-both").start, 7);
  assert.equal(allTracks.history.past.length, 1);

  const currentTrack = runGroupTrimStart(
    clips, ["selected-a", "selected-b"], 48,
    { rippleEnabled: true, rippleScope: "track" }
  );
  const currentById = new Map(currentTrack.clips.map(clip => [clip.id, clip]));

  assert.equal(currentById.get("after-a").start, 6);
  assert.equal(currentById.get("after-b").start, 7);
  assert.equal(currentById.get("after-both").start, 9);
  assert.equal(currentTrack.history.past.length, 1);

  const lockedTrack = runGroupTrimStart(
    clips, ["selected-a", "selected-b"], 48,
    { rippleEnabled: true, rippleScope: "all", lockedTrackIds: [2] }
  );
  const lockedById = new Map(lockedTrack.clips.map(clip => [clip.id, clip]));
  assert.equal(lockedById.get("after-a").start, 6);
  assert.equal(lockedById.get("after-b").start, 6);
  assert.equal(lockedById.get("after-both").start, 9);
  assert.equal(lockedTrack.history.past.length, 1);
});

test("Current Track Ripple Trim shortens the selected clip", () => {
  const result = runRippleTrim("track", -48);
  assert.equal(get(result, "B").duration, 2);
  assert.equal(get(result, "C").start, 6);
  assert.equal(get(result, "D").start, 7);
});

test("All Tracks Ripple Trim moves later clips on other tracks", () => {
  const result = runRippleTrim("all", -48);
  assert.equal(get(result, "C").start, 6);
  assert.equal(get(result, "D").start, 6);
});

test("Ripple Trim extension pushes later clips forward", () => {
  const result = runRippleTrim("track", 48);
  assert.equal(get(result, "B").duration, 4);
  assert.equal(get(result, "C").start, 8);
});

test("Ripple disabled leaves later clips in place", () => {
  const result = runRippleTrim("track", -48, false);
  assert.equal(get(result, "B").duration, 2);
  assert.equal(get(result, "C").start, 7);
});

test("Ripple Trim records one history snapshot", () => {
  const result = runRippleTrim("track", -48);
  assert.equal(result.history.past.length, 1);
  assert.deepEqual(result.history.past[0], timeline);
});

const groupTrimExtras = [
  { id: "I", assetId: "i", start: 7, duration: 2, sourceStart: 0, track: 0, volume: 1, includeAudio: true },
  { id: "J", assetId: "j", start: 11, duration: 2, sourceStart: 0, track: 1, volume: 1, includeAudio: true }
];

test("Group Ripple Trim applies one shared delta to selected clips", () => {
  const result = runRippleTrim(
    "track", 48, false, [], ["B", "D"], groupTrimExtras
  );

  assert.equal(get(result, "B").duration, 4);
  assert.equal(get(result, "D").duration, 5);
  assert.equal(get(result, "B").sourceStart, 0);
  assert.equal(get(result, "D").sourceStart, 0);
  assert.deepEqual(get(result, "B").keyframes, get(timeline, "B").keyframes);
  assert.deepEqual(get(result, "D"), {
    ...get(timeline, "D"),
    duration: 5
  });
});

test("Track Group Ripple Trim shifts later clips on their respective tracks", () => {
  const result = runRippleTrim(
    "track", 48, true, [], ["B", "D"], groupTrimExtras
  );

  assert.equal(get(result, "B").duration, 4);
  assert.equal(get(result, "D").duration, 5);
  assert.equal(get(result, "C").start, 8);
  assert.equal(get(result, "I").start, 8);
  assert.equal(get(result, "J").start, 12);
  assert.equal(get(result, "F").start, 2);
  assert.equal(result.history.past.length, 1);
  assert.deepEqual(result.history.past[0], result.before);
});

test("All Tracks Group Ripple Trim counts distinct selected end boundaries", () => {
  const result = runRippleTrim(
    "all", 48, true, [], ["B", "D"], groupTrimExtras
  );

  assert.equal(get(result, "C").start, 8);
  assert.equal(get(result, "I").start, 8);
  assert.equal(get(result, "J").start, 13);
  assert.equal(get(result, "F").start, 2);
  assert.equal(result.history.past.length, 1);
});

test("Group Ripple Trim respects the shortest selected source remainder", () => {
  const result = runRippleTrim(
    "track", 96, false, [], ["B", "D"], groupTrimExtras,
    { b: 3.5, d: 5.25 }
  );

  assert.equal(get(result, "B").duration, 3.5);
  assert.equal(get(result, "D").duration, 4.5);
});

test("Group Ripple Trim cancels atomically when a selected track is locked", () => {
  const result = runRippleTrim(
    "all", 48, true, [1], ["B", "D"], groupTrimExtras
  );

  assert.deepEqual(result.clips, result.before);
  assert.equal(result.history.past.length, 0);
  assert.match(result.status, /locked/i);
});

test("Snapping disabled returns the exact requested time", () => {
  assert.equal(runSnap(4.037, { enabled: false }), 4.037);
});

test("Snapping aligns to a nearby same-track edge", () => {
  const clips = [
    { id: "edge", start: 0, duration: 4.05, track: 0 }
  ];
  assert.equal(runSnap(4.04, { clips, fps: 1, track: 0 }), 4.05);
});

test("Snapping aligns to a nearby edge on another track", () => {
  const clips = [
    { id: "edge", start: 8, duration: 0.05, track: 1 }
  ];
  assert.equal(runSnap(8.04, { clips, fps: 1, track: 0 }), 8.05);
});

test("Snapping aligns to the playhead", () => {
  assert.equal(runSnap(5.04, { clips: [], fps: 1, playhead: 5.05 }), 5.05);
});

test("Snapping aligns time to the project frame rate", () => {
  assert.equal(runSnap(1.24, { clips: [], fps: 10, playhead: 100 }), 1.2);
});

test("Visual clip snapping prioritizes its matching separated audio edge", () => {
  const clips = [
    {
      id: "visual", assetId: "shared", role: "visual",
      start: 0, duration: 4, track: 0
    },
    {
      id: "audio", assetId: "shared", role: "audio",
      start: 0, duration: 4.1, track: 1
    },
    {
      id: "unrelated", assetId: "other", role: "audio",
      start: 0, duration: 4.07, track: 1
    }
  ];

  assert.equal(
    runSnap(4.08, { clips, fps: 1, track: 0, exclude: "visual" }),
    4.1
  );
});

test("Audio clip snapping prioritizes its matching separated visual edge", () => {
  const clips = [
    {
      id: "visual", assetId: "shared", role: "visual",
      start: 0, duration: 4.1, track: 0
    },
    {
      id: "audio", assetId: "shared", role: "audio",
      start: 0, duration: 4, track: 1
    }
  ];

  assert.equal(
    runSnap(4.08, { clips, fps: 1, track: 1, exclude: "audio" }),
    4.1
  );
});

test("Unrelated clips do not receive the wider A/V matching snap range", () => {
  const clips = [
    {
      id: "visual", assetId: "one", role: "visual",
      start: 0, duration: 4, track: 0
    },
    {
      id: "audio", assetId: "two", role: "audio",
      start: 0, duration: 4.25, track: 1
    }
  ];

  assert.equal(
    runSnap(4, { clips, fps: 1, track: 0, exclude: "visual" }),
    4
  );
});

test("Snap guide appears when a clip edge is aligned", () => {
  const clips = [
    { id: "edge", start: 0, duration: 4.05, track: 0 }
  ];

  assert.deepEqual(
    runSnap(4.04, {
      clips,
      fps: 1,
      track: 0,
      exclude: "moving",
      gesture: true,
      captureGuide: true
    }),
    { value: 4.05, guide: 4.05 }
  );
});

test("Frame-only snapping does not show the clip-edge guide", () => {
  assert.deepEqual(
    runSnap(1.24, {
      clips: [],
      fps: 10,
      track: 0,
      exclude: "moving",
      gesture: true,
      captureGuide: true
    }),
    { value: 1.2, guide: null }
  );
});

test("Snap guide clears when no timeline target is close enough", () => {
  assert.deepEqual(
    runSnap(4.5, {
      clips: [],
      fps: 30,
      track: 0,
      exclude: "moving",
      gesture: true,
      captureGuide: true
    }),
    { value: 4.5, guide: null }
  );
});

test("Playback clock prefers the active video over the audio clock", () => {
  assert.equal(resolveTimelinePlaybackTime(8.25, 8.4, 8.6, 30), 8.25);
});
test("Playback clock uses audio when no video clock is available", () => {
  assert.equal(resolveTimelinePlaybackTime(null, 12.75, 13, 30), 12.75);
});
test("Playback clock falls back to elapsed time when media clocks are unavailable", () => {
  assert.equal(resolveTimelinePlaybackTime(null, null, 17.5, 30), 17.5);
});
test("Playback clock ignores non-finite media time and clamps to timeline bounds", () => {
  assert.equal(resolveTimelinePlaybackTime(Number.NaN, Number.POSITIVE_INFINITY, 6, 30), 6);
  assert.equal(resolveTimelinePlaybackTime(-2, null, 6, 30), 0);
  assert.equal(resolveTimelinePlaybackTime(35, null, 6, 30), 30);
});
test("Timeline canvas keeps a useful minimum width for short projects", () => {
  assert.equal(calculateTimelineCanvasWidth(0), 900);
  assert.equal(calculateTimelineCanvasWidth(5), 900);
});
test("Timeline canvas includes the track header and full duration for long projects", () => {
  assert.equal(calculateTimelineCanvasWidth(20), 1072);
  assert.equal(calculateTimelineCanvasWidth(120), 5872);
});
test("Timeline canvas width safely handles invalid and negative durations", () => {
  assert.equal(calculateTimelineCanvasWidth(-10), 900);
  assert.equal(calculateTimelineCanvasWidth(Number.NaN), 900);
  assert.equal(calculateTimelineCanvasWidth(Number.POSITIVE_INFINITY), 900);
});
test("Timeline viewport supports horizontal and vertical scrolling inside the editor", () => {
  const start = styles.indexOf(".vs-timeline-scroll {");
  assert.notEqual(start, -1);
  const end = styles.indexOf("}", start);
  assert.notEqual(end, -1);
  const scrollCss = styles.slice(start, end);
  assert.match(scrollCss, /min-width:\s*0/);
  assert.match(scrollCss, /min-height:\s*0/);
  assert.match(scrollCss, /overflow-x:\s*auto/);
  assert.match(scrollCss, /overflow-y:\s*auto/);
  assert.match(scrollCss, /overscroll-behavior:\s*contain/);

  const canvasStart = styles.indexOf(".vs-timeline-canvas {");
  assert.notEqual(canvasStart, -1);
  const canvasEnd = styles.indexOf("}", canvasStart);
  const canvasCss = styles.slice(canvasStart, canvasEnd);
  assert.match(canvasCss, /min-width:\s*100%/);
});

test("Video audio allocation reuses an empty unlocked audio lane", () => {
  const tracks = [
    { id: 0, name: "Visual 1", kind: "visual" },
    { id: 1, name: "Audio 1", kind: "audio" }
  ];

  const result = allocateVideoAudioTrack(tracks, []);
  assert.equal(result.track.id, 1);
  assert.equal(result.track.name, "Audio 1");
  assert.equal(result.created, false);
});

test("Video audio allocation creates a new lane when the existing lane is occupied", () => {
  const tracks = [
    { id: 0, name: "Visual 1", kind: "visual" },
    { id: 1, name: "Audio 1", kind: "audio" }
  ];
  const existingAudioClips = [
    { id: "first-video-audio", track: 1 }
  ];

  const result = allocateVideoAudioTrack(tracks, existingAudioClips);
  assert.deepEqual(result.track, {
    id: 2,
    name: "Audio 2",
    kind: "audio",
    locked: false
  });
  assert.equal(result.created, true);
});

test("Video audio allocation skips occupied and locked lanes", () => {
  const tracks = [
    { id: 0, name: "Visual 1", kind: "visual" },
    { id: 1, name: "Audio 1", kind: "audio" },
    { id: 2, name: "Audio 2", kind: "audio", locked: true },
    { id: 3, name: "Audio 3", kind: "audio" }
  ];
  const existingAudioClips = [
    { id: "existing-audio", track: 1 }
  ];

  const result = allocateVideoAudioTrack(tracks, existingAudioClips);
  assert.equal(result.track.id, 3);
  assert.equal(result.track.name, "Audio 3");
  assert.equal(result.created, false);
});

test("Video audio allocation creates a new lane if all existing audio lanes are locked", () => {
  const tracks = [
    { id: 0, name: "Visual 1", kind: "visual" },
    { id: 4, name: "Audio 1", kind: "audio", locked: true }
  ];

  const result = allocateVideoAudioTrack(tracks, []);
  assert.equal(result.track.id, 5);
  assert.equal(result.track.name, "Audio 2");
  assert.equal(result.track.locked, false);
  assert.equal(result.created, true);
});

test("Adding video audio registers a newly allocated track before committing its clip", () => {
  const start = source.indexOf("function addToTimeline(asset: Asset)");
  assert.notEqual(start, -1);
  const end = source.indexOf("function createTrack(kind: TrackKind)", start);
  assert.notEqual(end, -1);

  const addToTimelineSource = source.slice(start, end);
  assert.match(addToTimelineSource, /allocateVideoAudioTrack\(tracks, clipsRef\.current\)/);
  assert.match(addToTimelineSource, /if \(audioAllocation\.created\)/);
  assert.match(addToTimelineSource, /setTracks\(previous => \[\.\.\.previous, audioTrack\]\)/);
  assert.match(addToTimelineSource, /track: audioTrack\.id/);
});

test("Preview selection picks the latest active visual and audio clips", () => {
  const assets = new Map([
    ["video-a", { id: "video-a", kind: "video" }],
    ["image-b", { id: "image-b", kind: "image" }],
    ["audio-a", { id: "audio-a", kind: "audio" }],
    ["audio-b", { id: "audio-b", kind: "audio" }]
  ]);
  const clips = [
    { id: "visual-early", assetId: "video-a", start: 0, duration: 12 },
    { id: "visual-late", assetId: "image-b", start: 3, duration: 12 },
    { id: "audio-early", assetId: "audio-a", start: 1, duration: 10 },
    { id: "audio-late", assetId: "audio-b", start: 4, duration: 8 }
  ];

  const active = findActivePreviewClips(clips, assets, 6);
  assert.equal(active.visual.id, "visual-late");
  assert.equal(active.audio.id, "audio-late");
});

test("Preview selection preserves the last-in-array tie break", () => {
  const assets = new Map([
    ["video", { id: "video", kind: "video" }],
    ["audio", { id: "audio", kind: "audio" }]
  ]);
  const clips = [
    { id: "visual-first", assetId: "video", start: 1, duration: 10 },
    { id: "audio-first", assetId: "audio", start: 1, duration: 10 },
    { id: "visual-last", assetId: "video", start: 1, duration: 10 },
    { id: "audio-last", assetId: "audio", start: 1, duration: 10 }
  ];

  const active = findActivePreviewClips(clips, assets, 2);
  assert.equal(active.visual.id, "visual-last");
  assert.equal(active.audio.id, "audio-last");
});

test("Preview selection includes clip start, excludes clip end and ignores missing assets", () => {
  const assets = new Map([
    ["old-video", { id: "old-video", kind: "video" }],
    ["new-video", { id: "new-video", kind: "video" }],
    ["audio", { id: "audio", kind: "audio" }]
  ]);
  const clips = [
    { id: "ended-visual", assetId: "old-video", start: 0, duration: 5 },
    { id: "new-visual", assetId: "new-video", start: 5, duration: 4 },
    { id: "ended-audio", assetId: "audio", start: 2, duration: 3 },
    { id: "missing", assetId: "not-imported", start: 0, duration: 20 }
  ];

  const active = findActivePreviewClips(clips, assets, 5);
  assert.equal(active.visual.id, "new-visual");
  assert.equal(active.audio, undefined);
});

test("Preview selection classifies audio by clip role or asset kind", () => {
  const assets = new Map([
    ["video", { id: "video", kind: "video" }],
    ["audio", { id: "audio", kind: "audio" }],
    ["image", { id: "image", kind: "image" }]
  ]);
  const clips = [
    { id: "role-audio", assetId: "video", role: "audio", start: 1, duration: 10 },
    { id: "kind-audio", assetId: "audio", start: 2, duration: 10 },
    { id: "visual", assetId: "image", role: "visual", start: 0, duration: 10 }
  ];

  const active = findActivePreviewClips(clips, assets, 3);
  assert.equal(active.audio.id, "kind-audio");
  assert.equal(active.visual.id, "visual");
});

test("Standalone audio preview controls do not control timeline playback state", () => {
  const preview = source.indexOf('previewAsset?.kind === "audio"');
  assert.notEqual(preview, -1);
  const start = source.indexOf("<audio", preview);
  assert.notEqual(start, -1);
  const end = source.indexOf("/>", start);
  assert.notEqual(end, -1);
  const audioMarkup = source.slice(start, end);
  assert.match(audioMarkup, /controls=\{!activeAudio\}/);
  assert.doesNotMatch(audioMarkup, /onPlay=|onPause=/);
});

test("Copy captures the selected clip", () => {
  const editor = makeClipboard();
  assert.equal(editor.copy(), true);
  assert.equal(editor.hasCopied, true);
  assert.deepEqual(editor.clipClipboardRef.current.map(clip => clip.id), ["B"]);
});

test("Delete removes the complete selected group in one history step", () => {
  const editor = makeClipboard(5, [], ["B", "D"]);
  assert.equal(editor.delete(), true);
  assert.equal(editor.clipsRef.current.some(clip => ["B", "D"].includes(clip.id)), false);
  assert.deepEqual(editor.selectedClipIds, []);
  assert.equal(editor.selectedClipId, "");
  assert.equal(editor.history.clipHistoryRef.current.past.length, 1);
});

test("Delete rejects a group containing a locked clip without partial changes", () => {
  const editor = makeClipboard(5, [0], ["B", "D"]);
  const before = clone(editor.clipsRef.current);
  assert.equal(editor.delete(), false);
  assert.deepEqual(editor.clipsRef.current, before);
  assert.deepEqual(editor.selectedClipIds, ["B", "D"]);
  assert.equal(editor.history.clipHistoryRef.current.past.length, 0);
});

test("Cut copies and deletes the complete group as one undoable operation", () => {
  const editor = makeClipboard(5, [], ["B", "D"]);
  const before = clone(editor.clipsRef.current);
  assert.equal(editor.cut(), true);
  assert.deepEqual(editor.clipClipboardRef.current.map(clip => clip.id), ["B", "D"]);
  assert.equal(editor.hasCopied, true);
  assert.equal(editor.clipsRef.current.some(clip => ["B", "D"].includes(clip.id)), false);
  assert.deepEqual(editor.selectedClipIds, []);
  assert.equal(editor.history.clipHistoryRef.current.past.length, 1);

  editor.undo();
  assert.deepEqual(editor.clipsRef.current, before);
  assert.deepEqual(editor.clipClipboardRef.current.map(clip => clip.id), ["B", "D"]);
});

test("Cut rejects locked selections before changing timeline or clipboard", () => {
  const editor = makeClipboard(5, [0], ["B", "D"]);
  const before = clone(editor.clipsRef.current);
  assert.equal(editor.cut(), false);
  assert.deepEqual(editor.clipsRef.current, before);
  assert.equal(editor.clipClipboardRef.current, null);
  assert.equal(editor.hasCopied, false);
  assert.equal(editor.history.clipHistoryRef.current.past.length, 0);
});

test("Paste creates an independent clip with fresh IDs", () => {
  const editor = makeClipboard();
  editor.copy();
  assert.equal(editor.paste(), true);

  const pasted = editor.clipsRef.current.find(c => c.id === editor.selectedClipId);
  const original = editor.clipsRef.current.find(c => c.id === "B");

  assert.ok(pasted);
  assert.notEqual(pasted.id, original.id);
  assert.equal(pasted.start, 7);
  assert.equal(pasted.assetId, original.assetId);
  assert.notEqual(pasted.keyframes[0].id, original.keyframes[0].id);

  pasted.keyframes[0].x = 999;
  assert.equal(original.keyframes[0].x, 0);
});

test("Repeated paste places copies consecutively", () => {
  const editor = makeClipboard();
  editor.copy();
  editor.paste();
  const first = editor.clipsRef.current.find(c => c.id === editor.selectedClipId);
  editor.paste();
  const second = editor.clipsRef.current.find(c => c.id === editor.selectedClipId);

  assert.equal(first.start, 7);
  assert.equal(second.start, 10);
  assert.notEqual(first.id, second.id);
});

test("Paste outside the source clip uses the playhead", () => {
  const editor = makeClipboard(12);
  editor.copy();
  editor.paste();
  const pasted = editor.clipsRef.current.find(c => c.id === editor.selectedClipId);
  assert.equal(pasted.start, 12);
});

test("One undo restores the complete pre-paste timeline after a group paste", () => {
  const editor = makeClipboard(5, [], ["B", "D"]);
  const before = clone(editor.clipsRef.current);
  editor.copy();
  assert.equal(editor.paste(), true);
  assert.equal(editor.selectedClipIds.length, 2);
  assert.equal(editor.history.clipHistoryRef.current.past.length, 1);

  editor.undo();
  assert.deepEqual(editor.clipsRef.current, before);
  assert.equal(editor.history.clipHistoryRef.current.past.length, 0);
  assert.equal(editor.history.clipHistoryRef.current.future.length, 1);
});

test("Copy and paste preserve a multi-clip group's timing and track placement", () => {
  const editor = makeClipboard(5, [], ["B", "D"]);
  const originals = clone(editor.clipsRef.current);

  assert.equal(editor.copy(), true);
  assert.deepEqual(
    editor.clipClipboardRef.current.map(clip => clip.id),
    ["B", "D"]
  );
  assert.equal(editor.paste(), true);

  const pasted = editor.selectedClipIds.map(id =>
    editor.clipsRef.current.find(clip => clip.id === id)
  );
  assert.equal(pasted.length, 2);
  assert.ok(pasted.every(Boolean));

  const pastedB = pasted.find(clip => clip.assetId === "b");
  const pastedD = pasted.find(clip => clip.assetId === "d");
  const originalB = originals.find(clip => clip.id === "B");
  const originalD = originals.find(clip => clip.id === "D");

  assert.equal(pastedB.start, 11);
  assert.equal(pastedD.start, 14);
  assert.equal(pastedD.start - pastedB.start, originalD.start - originalB.start);
  assert.equal(pastedB.track, originalB.track);
  assert.equal(pastedD.track, originalD.track);
  assert.notEqual(pastedB.id, originalB.id);
  assert.notEqual(pastedD.id, originalD.id);
  assert.notEqual(pastedB.keyframes[0].id, originalB.keyframes[0].id);
  assert.notEqual(pastedB.keyframes[1].id, originalB.keyframes[1].id);
  assert.equal(editor.history.clipHistoryRef.current.past.length, 1);
});

test("Repeated group paste preserves offsets and advances by the group duration", () => {
  const editor = makeClipboard(5, [], ["B", "D"]);
  editor.copy();
  editor.paste();
  const first = editor.selectedClipIds.map(id =>
    editor.clipsRef.current.find(clip => clip.id === id)
  );

  editor.paste();
  const second = editor.selectedClipIds.map(id =>
    editor.clipsRef.current.find(clip => clip.id === id)
  );

  const firstB = first.find(clip => clip.assetId === "b");
  const firstD = first.find(clip => clip.assetId === "d");
  const secondB = second.find(clip => clip.assetId === "b");
  const secondD = second.find(clip => clip.assetId === "d");

  assert.equal(firstB.start, 11);
  assert.equal(firstD.start, 14);
  assert.equal(secondB.start, 18);
  assert.equal(secondD.start, 21);
  assert.notEqual(firstB.id, secondB.id);
  assert.notEqual(firstD.id, secondD.id);
  assert.equal(editor.history.clipHistoryRef.current.past.length, 2);
});

test("Group paste moves clips from locked source tracks to unlocked tracks of the same kind", () => {
  const editor = makeClipboard(5, [0], ["B", "D"]);
  editor.copy();
  assert.equal(editor.paste(), true);

  const pasted = editor.selectedClipIds.map(id =>
    editor.clipsRef.current.find(clip => clip.id === id)
  );
  const pastedB = pasted.find(clip => clip.assetId === "b");
  const pastedD = pasted.find(clip => clip.assetId === "d");

  assert.equal(pastedB.track, 2);
  assert.equal(pastedD.track, 1);
});

test("Undo and redo restore exact clip arrays", () => {
  const clipsRef = { current: clone(timeline) };
  const history = makeHistory(clipsRef);
  const changed = [...clone(timeline), {
    ...clone(timeline[0]), id: "new", start: 20
  }];

  history.commitClips(changed);

  const undo = loadFunction("undoClips", {
    clipHistoryRef: history.clipHistoryRef,
    clipsRef,
    preserveLockedTrackClips,
    tracks: [],
    setClips: next => { clipsRef.current = next; },
    setStatus() {}
  });

  const redo = loadFunction("redoClips", {
    clipHistoryRef: history.clipHistoryRef,
    clipsRef,
    preserveLockedTrackClips,
    tracks: [],
    setClips: next => { clipsRef.current = next; },
    setStatus() {}
  });

  undo();
  assert.deepEqual(clipsRef.current, timeline);
  redo();
  assert.deepEqual(clipsRef.current, changed);
});

test("Locked-track helper recognizes only explicitly locked tracks", () => {
  assert.equal(trackIsLocked(1, [{ id: 1, locked: true }]), true);
  assert.equal(trackIsLocked(1, [{ id: 1, locked: false }]), false);
  assert.equal(trackIsLocked(2, [{ id: 1, locked: true }]), false);
});

test("All Tracks Ripple Delete leaves locked tracks completely untouched", () => {
  const result = runRippleDelete("all", [1, 2]);
  assert.deepEqual(
    result.clips.filter(clip => clip.track !== 0),
    timeline.filter(clip => clip.track !== 0)
  );
});

test("Ripple Delete refuses to edit a selected clip on a locked track", () => {
  const result = runRippleDelete("all", [0]);
  assert.deepEqual(result.clips, timeline);
  assert.equal(result.history.past.length, 0);
});

test("All Tracks Ripple Trim skips locked tracks", () => {
  const result = runRippleTrim("all", -48, true, [1, 2]);
  assert.equal(get(result, "C").start, 6);
  assert.deepEqual(
    result.clips.filter(clip => clip.track !== 0),
    timeline.filter(clip => clip.track !== 0)
  );
});

test("Paste redirects a copy from a locked track to an unlocked same-kind track", () => {
  const state = makeClipboard(5, [0]);
  assert.equal(state.copy(), true);
  assert.equal(state.paste(), true);
  assert.equal(state.clipsRef.current.at(-1).track, 2);
});

test("Paste refuses when every same-kind destination track is locked", () => {
  const state = makeClipboard(5, [0, 2]);
  assert.equal(state.copy(), true);
  const before = clone(state.clipsRef.current);
  assert.equal(state.paste(), false);
  assert.deepEqual(state.clipsRef.current, before);
});

test("Undo/redo snapshot merge preserves clips on currently locked tracks", () => {
  const changed = clone(timeline);
  changed.find(clip => clip.id === "A").start = 2;
  const restored = preserveLockedTrackClips(
    changed,
    timeline,
    [{ id: 1, kind: "audio", locked: true }]
  );
  assert.equal(restored.find(clip => clip.id === "A")?.start, 2);
  assert.deepEqual(
    restored.filter(clip => clip.track === 1),
    timeline.filter(clip => clip.track === 1)
  );
});

test("Locked tracks are visibly represented by independent lock controls", () => {
  assert.match(source, /vs-track-lock/);
  assert.match(source, /aria-pressed=\{track\.locked === true\}/);
  assert.match(source, /toggleTrackLock\(track\.id\)/);
});

test("Keyboard shortcuts map Ctrl/Cmd+C, Ctrl/Cmd+X and Ctrl/Cmd+V", () => {
  assert.ok(source.includes('key === "c" && !event.shiftKey'));
  assert.ok(source.includes('key === "x" && !event.shiftKey'));
  assert.ok(source.includes('key === "v" && !event.shiftKey'));
  assert.ok(source.includes("actions.copy()"));
  assert.ok(source.includes("actions.cut()"));
  assert.ok(source.includes("actions.paste()"));
  assert.ok(source.includes('case "video.cut": actions.cut()'));
  assert.ok(shortcutSource.includes('id: "video.cut"'));
  assert.ok(shortcutSource.includes('keys: ["x"]'));
  assert.doesNotMatch(source, /case "KeyD"/);
});

test("Next marker navigation chooses the nearest marker after the playhead", () => {
  const markers = [
    { id: "C", time: 12, name: "C", color: "#fff" },
    { id: "A", time: 2, name: "A", color: "#fff" },
    { id: "B", time: 6, name: "B", color: "#fff" }
  ];
  assert.equal(findAdjacentTimelineMarker(markers, 3, 1)?.id, "B");
});

test("Previous marker navigation chooses the nearest marker before the playhead", () => {
  const markers = [
    { id: "C", time: 12, name: "C", color: "#fff" },
    { id: "A", time: 2, name: "A", color: "#fff" },
    { id: "B", time: 6, name: "B", color: "#fff" }
  ];
  assert.equal(findAdjacentTimelineMarker(markers, 8, -1)?.id, "B");
});

test("Marker navigation skips a marker at the current playhead", () => {
  const markers = [
    { id: "A", time: 2, name: "A", color: "#fff" },
    { id: "B", time: 6, name: "B", color: "#fff" }
  ];
  assert.equal(findAdjacentTimelineMarker(markers, 2, 1)?.id, "B");
  assert.equal(findAdjacentTimelineMarker(markers, 2, -1), undefined);
});

test("Projects save markers and autosave when markers change", () => {
  assert.match(source, /markers: markers\.map\(marker => \(\{ \.\.\.marker \}\)\)/);
  assert.match(source, /Array\.isArray\(document\.markers\) \? document\.markers : \[\]/);
  assert.match(source, /projectAssetRefs,\s*clips,\s*nestedSequences,\s*editingNestedSequenceId,\s*tracks,\s*markers,/);
});

test("Legacy projects without markers remain supported and new projects clear markers", () => {
  assert.match(source, /Array\.isArray\(document\.markers\) \? document\.markers : \[\]/);
  assert.match(source, /setMarkers\(\[\]\);\s*setSelectedMarkerId\(""\);/);
});

test("Marker colour selector uses readable colour names", () => {
  for (const name of ["Gold", "Mint", "Sky Blue", "Lavender", "Coral"]) {
    assert.ok(source.includes(`name: "${name}"`));
  }
  assert.match(source, /<option key={color\.value} value={color\.value}>{color\.name}<\/option>/);
});

test("Timeline ruler exposes marker flags and marker editing controls", () => {
  assert.match(source, /vs-ruler-marker/);
  assert.match(source, /addTimelineMarker/);
  assert.match(source, /renameSelectedTimelineMarker/);
  assert.match(source, /changeSelectedTimelineMarkerColor/);
  assert.match(source, /deleteSelectedTimelineMarker/);
});


test("Adjacent clip detection only exposes exact cuts on the same track", () => {
  const clips = [
    { id: "L", start: 0, duration: 4, track: 0 },
    { id: "R", start: 4, duration: 2, track: 0 },
    { id: "GAP", start: 7, duration: 1, track: 0 },
    { id: "OTHER", start: 4, duration: 2, track: 1 },
    { id: "OVERLAP", start: 3, duration: 2, track: 2 },
    { id: "OVERLAP-2", start: 4, duration: 2, track: 2 }
  ];

  assert.deepEqual(
    findAdjacentClipPairs(clips).map(pair => `${pair.left.id}:${pair.right.id}`),
    ["L:R"]
  );
});

function makeRollTestClips() {
  return [
    {
      id: "L", assetId: "left", start: 0, duration: 4,
      sourceStart: 1, track: 0, volume: 1, includeAudio: true
    },
    {
      id: "R", assetId: "right", start: 4, duration: 3,
      sourceStart: 2, track: 0, volume: 1, includeAudio: true
    },
    {
      id: "FOLLOW", assetId: "follow", start: 7, duration: 2,
      sourceStart: 0, track: 0, volume: 1, includeAudio: true
    }
  ];
}

test("Positive Roll Edit extends the left clip and advances the right source", () => {
  const clips = makeRollTestClips();
  const result = applyRollEdit(clips, "L", "R", 1, 7, 8);
  assert.ok(result);

  const left = result.find(clip => clip.id === "L");
  const right = result.find(clip => clip.id === "R");
  const following = result.find(clip => clip.id === "FOLLOW");

  assert.equal(left.duration, 5);
  assert.equal(right.start, 5);
  assert.equal(right.duration, 2);
  assert.equal(right.sourceStart, 3);
  assert.equal(left.start + left.duration, right.start);
  assert.equal(right.start + right.duration, 7);
  assert.equal(right.sourceStart + right.duration, 5);
  assert.equal(following.start, 7);
});

test("Negative Roll Edit shortens the left clip and reveals earlier right-hand source", () => {
  const result = applyRollEdit(makeRollTestClips(), "L", "R", -1, 7, 8);
  assert.ok(result);

  const left = result.find(clip => clip.id === "L");
  const right = result.find(clip => clip.id === "R");

  assert.equal(left.duration, 3);
  assert.equal(right.start, 3);
  assert.equal(right.duration, 4);
  assert.equal(right.sourceStart, 1);
  assert.equal(right.sourceStart + right.duration, 5);
});

test("Roll Edit clamps to available left source footage and minimum clip duration", () => {
  const result = applyRollEdit(makeRollTestClips(), "L", "R", 10, 6, 8);
  assert.ok(result);

  const left = result.find(clip => clip.id === "L");
  const right = result.find(clip => clip.id === "R");

  assert.equal(left.duration, 5);
  assert.equal(left.sourceStart + left.duration, 6);
  assert.equal(right.duration, 2);
  assert.equal(right.sourceStart, 3);
});

test("Roll Edit cannot move the right source start before zero", () => {
  const result = applyRollEdit(makeRollTestClips(), "L", "R", -10, 7, 8);
  assert.ok(result);

  const left = result.find(clip => clip.id === "L");
  const right = result.find(clip => clip.id === "R");

  assert.equal(left.duration, 2);
  assert.equal(right.sourceStart, 0);
  assert.equal(right.duration, 5);
});

test("Roll Edit rejects non-adjacent clips, mismatched tracks and invalid source bounds", () => {
  const clips = makeRollTestClips();

  assert.equal(applyRollEdit(clips, "L", "FOLLOW", 0.5, 7, 8), null);

  const otherTrack = clips.map(clip =>
    clip.id === "R" ? { ...clip, track: 1 } : clip
  );
  assert.equal(applyRollEdit(otherTrack, "L", "R", 0.5, 7, 8), null);

  assert.equal(applyRollEdit(clips, "L", "R", 0.5, 4, 8), null);
  assert.equal(applyRollEdit(clips, "L", "R", 0.5, 7, 4), null);
});

test("Roll Edit gesture has a dedicated shared-cut handle and history path", () => {
  assert.match(source, /mode: "move" \| "trim-start" \| "trim-end" \| "volume" \| "roll"/);
  assert.match(source, /function beginRollGesture/);
  assert.match(source, /rollRightClipId/);
  assert.match(source, /data-roll-handle="true"/);
  assert.match(source, /applyRollEdit\(/);
  assert.match(source, /Roll edit applied/);
});


function makeSlipTestClips() {
  return [
    {
      id: "L", assetId: "left", start: 0, duration: 4,
      sourceStart: 0, track: 0, volume: 1, includeAudio: true
    },
    {
      id: "M", assetId: "middle", start: 4, duration: 2,
      sourceStart: 1, track: 0, volume: 1, includeAudio: true
    },
    {
      id: "R", assetId: "right", start: 6, duration: 3,
      sourceStart: 2, track: 0, volume: 1, includeAudio: true
    }
  ];
}

test("Slide triplet detection finds contiguous neighbors on the same track", () => {
  const triplet = findAdjacentSlideTriplet(makeSlipTestClips(), "M");
  assert.ok(triplet);
  assert.equal(triplet.left.id, "L");
  assert.equal(triplet.middle.id, "M");
  assert.equal(triplet.right.id, "R");

  const missingRight = makeSlipTestClips().filter(clip => clip.id !== "R");
  assert.equal(findAdjacentSlideTriplet(missingRight, "M"), null);
});

test("Slip Edit changes only sourceStart and preserves timeline placement", () => {
  const clips = makeSlipTestClips();
  const result = applySlipEdit(clips, "M", 2, 10);
  assert.ok(result);

  const changed = result.find(clip => clip.id === "M");
  assert.equal(changed.sourceStart, 3);
  assert.equal(changed.start, 4);
  assert.equal(changed.duration, 2);
  assert.equal(result.find(clip => clip.id === "L").duration, 4);
  assert.equal(result.find(clip => clip.id === "R").start, 6);
});

test("Slip Edit clamps to the beginning and end of source media", () => {
  const clips = makeSlipTestClips();

  const atBeginning = applySlipEdit(clips, "M", -20, 10);
  assert.ok(atBeginning);
  assert.equal(atBeginning.find(clip => clip.id === "M").sourceStart, 0);

  const atEnd = applySlipEdit(clips, "M", 20, 8);
  assert.ok(atEnd);
  assert.equal(atEnd.find(clip => clip.id === "M").sourceStart, 6);
  assert.equal(
    atEnd.find(clip => clip.id === "M").sourceStart +
      atEnd.find(clip => clip.id === "M").duration,
    8
  );
});

test("Slip Edit rejects missing clips and invalid original source bounds", () => {
  const clips = makeSlipTestClips();
  assert.equal(applySlipEdit(clips, "missing", 1, 10), null);
  assert.equal(applySlipEdit(clips, "M", 1, 2), null);
  assert.equal(applySlipEdit(clips, "M", 0, 10), null);
});

test("Positive Slide Edit moves the middle clip and preserves outer boundaries", () => {
  const clips = makeSlipTestClips();
  const result = applySlideEdit(clips, "M", 1, 8, 10);
  assert.ok(result);

  const left = result.find(clip => clip.id === "L");
  const middle = result.find(clip => clip.id === "M");
  const right = result.find(clip => clip.id === "R");

  assert.equal(left.start, 0);
  assert.equal(left.duration, 5);
  assert.equal(middle.start, 5);
  assert.equal(middle.duration, 2);
  assert.equal(middle.sourceStart, 1);
  assert.equal(right.start, 7);
  assert.equal(right.duration, 2);
  assert.equal(right.sourceStart, 3);
  assert.equal(left.start, 0);
  assert.equal(right.start + right.duration, 9);
});

test("Negative Slide Edit moves the middle clip left and reveals earlier right source", () => {
  const result = applySlideEdit(makeSlipTestClips(), "M", -1, 8, 10);
  assert.ok(result);

  const left = result.find(clip => clip.id === "L");
  const middle = result.find(clip => clip.id === "M");
  const right = result.find(clip => clip.id === "R");

  assert.equal(left.duration, 3);
  assert.equal(middle.start, 3);
  assert.equal(middle.sourceStart, 1);
  assert.equal(right.start, 5);
  assert.equal(right.duration, 4);
  assert.equal(right.sourceStart, 1);
  assert.equal(right.start + right.duration, 9);
});

test("Slide Edit clamps to left source footage and right source start", () => {
  const clips = makeSlipTestClips();

  const positive = applySlideEdit(clips, "M", 10, 4.5, 10);
  assert.ok(positive);
  assert.equal(positive.find(clip => clip.id === "L").duration, 4.5);
  assert.equal(positive.find(clip => clip.id === "M").start, 4.5);

  const negative = applySlideEdit(clips, "M", -10, 8, 10);
  assert.ok(negative);
  assert.equal(negative.find(clip => clip.id === "M").start, 2);
  assert.equal(negative.find(clip => clip.id === "R").sourceStart, 0);
});

test("Slide Edit rejects missing adjacency and invalid source bounds", () => {
  const clips = makeSlipTestClips();

  assert.equal(applySlideEdit(clips, "missing", 1, 8, 10), null);
  assert.equal(applySlideEdit(clips, "M", 1, 3, 10), null);
  assert.equal(applySlideEdit(clips, "M", 1, 8, 4), null);

  const separated = clips.map(clip =>
    clip.id === "R" ? { ...clip, start: 7 } : clip
  );
  assert.equal(applySlideEdit(separated, "M", 1, 8, 10), null);
});

test("Timeline exposes Select, Slip and Slide modes with undo-aware gestures", () => {
  assert.match(source, /timelineEditMode/);
  assert.match(source, /setTimelineEditMode\("select"\)/);
  assert.match(source, /setTimelineEditMode\("slip"\)/);
  assert.match(source, /setTimelineEditMode\("slide"\)/);
  assert.match(source, /applySlipEdit\(/);
  assert.match(source, /applySlideEdit\(/);
  assert.match(source, /Slip edit applied/);
  assert.match(source, /Slide edit applied/);
  assert.match(source, /recordClipHistory\(gesture\.before\)/);
});


function makeEasingTestClip(easing) {
  return {
    id: "ease",
    assetId: "ease-asset",
    start: 0,
    duration: 2,
    sourceStart: 0,
    track: 0,
    volume: 1,
    includeAudio: true,
    keyframes: [
      {
        id: "start", time: 0,
        x: 0, y: 0, scale: 1, opacity: 0, volume: 0,
        ...(easing ? { easing } : {})
      },
      {
        id: "end", time: 2,
        x: 100, y: 100, scale: 2, opacity: 1, volume: 2
      }
    ]
  };
}

test("Cross-dissolve-in envelopes multiply preview opacity", () => {
  const clip = {
    id: "dissolve", assetId: "image", start: 2, duration: 2,
    sourceStart: 0, track: 0, volume: 1, includeAudio: false,
    crossDissolveIn: 1
  };
  const directOpacity = time => evaluateClipAnimation(clip, time).opacity;
  assert.ok(Math.abs(directOpacity(0.25) - 0.25) < 0.000001);
  assert.ok(Math.abs(directOpacity(0.75) - 0.75) < 0.000001);
  assert.equal(directOpacity(1), 1);

  const inherited = {
    ...clip,
    crossDissolveIn: 0,
    inheritedCrossDissolves: [{ offset: -0.5, duration: 1 }]
  };
  const inheritedOpacity = time => evaluateClipAnimation(inherited, time).opacity;
  assert.equal(inheritedOpacity(0.25), 0);
  assert.ok(Math.abs(inheritedOpacity(0.75) - 0.25) < 0.000001);
  assert.equal(inheritedOpacity(1.5), 1);
});

test("Clip fade-in and fade-out envelopes multiply preview opacity", () => {
  const clip = {
    id: "fade-preview",
    assetId: "fade-asset",
    start: 10,
    duration: 4,
    sourceStart: 0,
    track: 0,
    volume: 1,
    includeAudio: false,
    fadeIn: 2,
    fadeOut: 1
  };

  const opacityAt = time => evaluateClipAnimation(clip, time).opacity;
  assert.equal(opacityAt(0), 0);
  assert.ok(Math.abs(opacityAt(1) - 0.5) < 0.000001);
  assert.equal(opacityAt(2), 1);
  assert.ok(Math.abs(opacityAt(3.5) - 0.5) < 0.000001);
  assert.equal(opacityAt(4), 0);

  const animated = {
    ...clip,
    keyframes: [
      { id: "fade-k0", time: 0, x: 0, y: 0, scale: 1, opacity: 0.8, volume: 1 },
      { id: "fade-k1", time: 4, x: 0, y: 0, scale: 1, opacity: 0.8, volume: 1 }
    ]
  };
  assert.ok(
    Math.abs(evaluateClipAnimation(animated, 1).opacity - 0.4) < 0.000001
  );
});

test("Linear keyframe easing preserves constant-speed interpolation", () => {
  const result = evaluateClipAnimation(makeEasingTestClip("linear"), 1);
  assert.equal(result.x, 50);
  assert.equal(result.y, 50);
  assert.equal(result.scale, 1.5);
  assert.equal(result.opacity, 0.5);
  assert.equal(result.volume, 1);
});

test("Ease In starts slowly and accelerates", () => {
  const result = evaluateClipAnimation(makeEasingTestClip("ease-in"), 1);
  assert.ok(Math.abs(result.x - 12.5) < 0.000001);
});

test("Ease Out starts quickly and decelerates", () => {
  const result = evaluateClipAnimation(makeEasingTestClip("ease-out"), 1);
  assert.ok(Math.abs(result.x - 87.5) < 0.000001);
});

test("Ease In-Out eases at both ends", () => {
  const clip = makeEasingTestClip("ease-in-out");
  const midpoint = evaluateClipAnimation(clip, 1);
  const early = evaluateClipAnimation(clip, 0.5);
  const late = evaluateClipAnimation(clip, 1.5);

  assert.equal(midpoint.x, 50);
  assert.ok(Math.abs(early.x - 6.25) < 0.000001);
  assert.ok(Math.abs(late.x - 93.75) < 0.000001);
});

test("Legacy keyframes without easing remain Linear", () => {
  const result = evaluateClipAnimation(makeEasingTestClip(undefined), 1);
  assert.equal(result.x, 50);
});

test("Easing is preserved through split, copy, paste and project cloning", () => {
  assert.match(source, /easing: easingAt\(offset\)/);
  assert.match(source, /easing: easingAt\(offset \+ duration\)/);
  assert.match(source, /clipClipboardRef\.current = cloneClipboardData\(copied\)/);
  assert.match(source, /const snapshot = cloneClipboardData\(clip\)/);
  assert.match(source, /keyframes: snapshot\.keyframes\?\.map\(frame => \(\{\s*\.\.\.frame,\s*id: uid\(\)/);
  assert.match(source, /keyframes: clip\.keyframes\?\.map\(frame => \(\{ \.\.\.frame \}\)\)/);
});

test("Selected keyframe exposes an undoable outgoing easing control", () => {
  assert.match(source, /function updateSelectedKeyframeEasing/);
  assert.match(source, /Outgoing segment easing/);
  assert.match(source, /selectedKeyframe\?\.easing \?\? "linear"/);
  assert.match(source, /KEYFRAME_EASINGS\.map/);
  assert.match(source, /commitClips\(clipsRef\.current\.map/);
});

test("Group movement applies a shared offset across tracks", () => {
  const before = clone(timeline);
  const moved = moveClipGroup(before, ["B", "D", "H"], 1.25);
  assert.equal(get(moved, "B").start, 5.25);
  assert.equal(get(moved, "D").start, 8.25);
  assert.equal(get(moved, "H").start, 2.25);
  for (const id of ["B", "D", "H"]) {
    assert.equal(get(moved, id).track, get(before, id).track);
    assert.equal(get(moved, id).duration, get(before, id).duration);
    assert.equal(get(moved, id).sourceStart, get(before, id).sourceStart);
  }
  assert.deepEqual(get(moved, "B").keyframes, get(before, "B").keyframes);
  assert.deepEqual(get(moved, "A"), get(before, "A"));
});

test("Group movement clamps the earliest clip to timeline zero", () => {
  const before = clone(timeline);
  const moved = moveClipGroup(before, ["H", "B"], -10);
  assert.equal(get(moved, "H").start, 0);
  assert.equal(get(moved, "B").start, 3);
});

test("Invalid group movement leaves the original clips unchanged", () => {
  const before = clone(timeline);
  assert.strictEqual(moveClipGroup(before, [], 2), before);
  assert.strictEqual(moveClipGroup(before, ["missing"], 2), before);
  assert.strictEqual(moveClipGroup(before, ["H"], Number.NaN), before);
});

test("Video timeline wires modifier selection and locked-safe group movement", () => {
  assert.match(source, /event\.ctrlKey \|\| event\.metaKey/);
  assert.match(source, /toggleTimelineClipSelection\(\s*selectedClipIds,\s*clip\.id/);
  assert.match(source, /selectedClipIds: gestureClipIds/);
  assert.match(source, /moveClipGroup\(gesture\.before, ids, delta\)/);
  assert.match(source, /selectedForGesture\.some\(item => trackIsLocked/);
});

let passed = 0;
const failures = [];

console.log(`Running ${tests.length} KatZ Studio timeline tests...\n`);

for (const item of tests) {
  try {
    item.callback();
    passed++;
    console.log(`PASS ${passed}: ${item.name}`);
  } catch (error) {
    failures.push({ name: item.name, error });
    console.error(`FAIL: ${item.name}`);
    console.error(`  ${error.message}`);
  }
}

console.log(`\n${passed}/${tests.length} timeline tests passed.`);

if (failures.length) {
  console.error("\nFailed tests:");
  for (const failure of failures) {
    console.error(`- ${failure.name}: ${failure.error.message}`);
  }
  process.exitCode = 1;
} else {
  console.log("SUCCESS: KatZ Studio timeline regression suite passed.");
}
