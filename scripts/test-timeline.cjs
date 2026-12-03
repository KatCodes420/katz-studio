"use strict";

const fs = require("node:fs");
const ts = require("typescript");
const assert = require("node:assert/strict");

const sourcePath = "src/components/VideoStudio.tsx";
const source = fs.readFileSync(sourcePath, "utf8");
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

function loadFunction(name, dependencies = {}) {
  const matches = functionNodes.get(name) || [];
  assert.equal(matches.length, 1, `Expected one application function: ${name}`);

  const compiled = ts.transpileModule(matches[0].getText(ast), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 }
  }).outputText;

  return new Function(
    ...Object.keys(dependencies),
    `${compiled}\nreturn ${name};`
  )(...Object.values(dependencies));
}

const clone = value => JSON.parse(JSON.stringify(value));

const DEFAULT_ANIMATION = {
  x: 0, y: 0, scale: 1, opacity: 1, volume: 1
};

const evaluateClipAnimation = loadFunction(
  "evaluateClipAnimation",
  { DEFAULT_ANIMATION }
);
const trackIsLocked = loadFunction("trackIsLocked");
const preserveLockedTrackClips = loadFunction("preserveLockedTrackClips");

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

function runRippleDelete(scope, lockedTrackIds = []) {
  idCounter = 0;

  const tracks = [0, 1, 2].map(id => ({ id, locked: lockedTrackIds.includes(id) }));
  const clipsRef = { current: clone(timeline) };
  const history = makeHistory(clipsRef);

  let selected = "B";
  let playhead = 8;

  const remove = loadFunction("rippleDeleteSelectedClip", {
    clipsRef,
    selectedClipId: selected,
    rippleScope: scope,
    tracks,
    trackIsLocked,
    commitClips: history.commitClips,
    setSelectedClipId: value => { selected = value; },
    setPlayhead: update => {
      playhead = typeof update === "function" ? update(playhead) : update;
    },
    setStatus() {},
    uid,
    evaluateClipAnimation
  });

  remove();

  return {
    clips: clipsRef.current,
    selected,
    playhead,
    history: history.clipHistoryRef.current
  };
}

function runRippleTrim(scope, pixelDelta, enabled = true, lockedTrackIds = []) {
  const tracks = [0, 1, 2].map(id => ({ id, locked: lockedTrackIds.includes(id) }));
  const before = clone(timeline);
  const clipsRef = { current: clone(before) };
  const original = clone(before.find(clip => clip.id === "B"));
  const gestureRef = {
    current: {
      pointerId: 42,
      clipId: "B",
      mode: "trim-end",
      startX: 100,
      startY: 20,
      original,
      before,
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
    rippleEnabled: enabled,
    rippleScope: scope,
    clipsRef,
    setClips: next => { clipsRef.current = next; },
    setActiveTrackId() {}
  });

  move({
    pointerId: 42,
    clientX: 100 + pixelDelta,
    clientY: 20
  });

  let status = "";
  let suppressed = false;

  const finish = loadFunction("finishTimelineGesture", {
    gestureRef,
    recordClipHistory: history.recordClipHistory,
    suppressClipClickRef: {
      get current() { return suppressed; },
      set current(value) { suppressed = value; }
    },
    clipsRef,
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
    status
  };
}

function runSnap(value, options = {}) {
  const clipsRef = { current: options.clips || clone(timeline) };
  const snap = loadFunction("snapTimelineTime", {
    snapEnabled: options.enabled ?? true,
    settings: { fps: options.fps ?? 30 },
    clipsRef,
    playhead: options.playhead ?? 100
  });

  return snap(value, options.track ?? 0, options.exclude ?? "none");
}

function makeClipboard(initialPlayhead = 5, lockedTrackIds = []) {
  const tracks = [
    { id: 0, kind: "visual", locked: lockedTrackIds.includes(0) },
    { id: 1, kind: "audio", locked: lockedTrackIds.includes(1) },
    { id: 2, kind: "visual", locked: lockedTrackIds.includes(2) }
  ];
  const clipsRef = { current: clone(timeline) };
  const history = makeHistory(clipsRef);

  const clipClipboardRef = { current: null };
  const clipClipboardPasteCursorRef = { current: null };
  let selectedClipId = "B";
  let selectedAssetId = "";
  let activeTrackId = 0;
  let playhead = initialPlayhead;
  let hasCopied = false;

  const copy = loadFunction("copySelectedClip", {
    clipsRef,
    selectedClipId,
    clipClipboardRef,
    clipClipboardPasteCursorRef,
    setHasCopiedClip: value => { hasCopied = value; },
    assets: [{ id: "b", name: "test-video.mp4" }],
    setStatus() {}
  });

  function paste() {
    const pasteNow = loadFunction("pasteCopiedClip", {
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
      setSelectedAssetId: value => { selectedAssetId = value; },
      setActiveTrackId: value => { activeTrackId = value; },
      setPlayhead: value => { playhead = value; },
      setStatus() {}
    });
    return pasteNow();
  }

  return {
    clipsRef,
    history,
    clipClipboardRef,
    copy,
    paste,
    get selectedClipId() { return selectedClipId; },
    get selectedAssetId() { return selectedAssetId; },
    get activeTrackId() { return activeTrackId; },
    get playhead() { return playhead; },
    get hasCopied() { return hasCopied; }
  };
}

const get = (result, id) => result.clips.find(clip => clip.id === id);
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

test("Copy captures the selected clip", () => {
  const editor = makeClipboard();
  assert.equal(editor.copy(), true);
  assert.equal(editor.hasCopied, true);
  assert.equal(editor.clipClipboardRef.current.id, "B");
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

test("Keyboard shortcuts map Ctrl/Cmd+C and Ctrl/Cmd+V, not D", () => {
  assert.match(source, /key === "c" && !event\.shiftKey/);
  assert.match(source, /key === "v" && !event\.shiftKey/);
  assert.match(source, /actions\.copy\(\)/);
  assert.match(source, /actions\.paste\(\)/);
  assert.doesNotMatch(source, /case "KeyD"/);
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
