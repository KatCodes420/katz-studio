#!/usr/bin/env node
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

assert.equal(ast.parseDiagnostics.length, 0, "VideoStudio has parser errors.");

const declarations = new Map();

function visit(node) {
  if (ts.isFunctionDeclaration(node) && node.name) {
    const list = declarations.get(node.name.text) || [];
    list.push(node);
    declarations.set(node.name.text, list);
  }
  ts.forEachChild(node, visit);
}
visit(ast);

function loadFunction(name, dependencies = {}) {
  const matches = declarations.get(name) || [];
  assert.equal(matches.length, 1, `Expected one production function: ${name}`);

  const compiled = ts.transpileModule(matches[0].getText(ast), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 }
  }).outputText;

  return new Function(
    ...Object.keys(dependencies),
    `${compiled}\nreturn ${name};`
  )(...Object.values(dependencies));
}

function loadSharedModule(file) {
  const sourceText = fs.readFileSync(file, "utf8");
  const compiled = ts.transpileModule(sourceText, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS
    }
  }).outputText;

  const loaded = { exports: {} };
  new Function("exports", "require", "module", compiled)(
    loaded.exports,
    require,
    loaded
  );
  return loaded.exports;
}

const selection = loadSharedModule("src/shared/selection.ts");
const clipboard = loadSharedModule("src/shared/clipboard.ts");
const history = loadSharedModule("src/shared/history.ts");

const trackIsLocked = loadFunction("trackIsLocked");
const expandClipGroupSelection = loadFunction("expandClipGroupSelection");
const toggleTimelineClipSelection = loadFunction(
  "toggleTimelineClipSelection",
  { toggleSelection: selection.toggleSelection }
);
const moveClipGroup = loadFunction("moveClipGroup");
const recordClipHistory = loadFunction("recordClipHistory");
const undoClips = loadFunction("undoClips");

const nestingModel = loadSharedModule("src/video/nesting.ts");
const createNestedSequenceFromClips = nestingModel.createNestedSequenceFromClips;
const cloneNestedSequences = nestingModel.cloneNestedSequences;
const flattenNestedTimelineClips = nestingModel.flattenNestedTimelineClips;
const findActivePreviewClips = loadFunction("findActivePreviewClips");
const findActivePreviewVisualClips = loadFunction("findActivePreviewVisualClips");

const cloneProjectClips = loadFunction("cloneProjectClips");

const getClipGroupIds = loadFunction("getClipGroupIds");
const groupTimelineClips = loadFunction("groupTimelineClips");
const ungroupTimelineClips = loadFunction("ungroupTimelineClips");
const remapPastedClipGroupId = loadFunction("remapPastedClipGroupId");


const FakeHTMLElement = class {
  closest() {
    return null;
  }
};

global.HTMLElement = FakeHTMLElement;
global.window = {
  setTimeout(callback) {
    callback();
    return 1;
  }
};

const TRACKS = [
  { id: 0, name: "Visual 1", kind: "visual", locked: false },
  { id: 1, name: "Audio 1", kind: "audio", locked: false }
];

function makeClips() {
  return [
    {
      id: "clip-a", assetId: "asset-a", start: 1, duration: 2,
      sourceStart: 0, track: 0, volume: 1, includeAudio: true
    },
    {
      id: "clip-b", assetId: "asset-b", start: 4, duration: 3,
      sourceStart: 0, track: 1, role: "audio", volume: 1,
      includeAudio: true
    },
    {
      id: "clip-c", assetId: "asset-c", start: 8, duration: 1,
      sourceStart: 0, track: 0, volume: 1, includeAudio: true
    }
  ];
}

function runGroupDrag(selectedIds, options = {}) {
  const tracks = options.tracks || TRACKS;
  const deltaSeconds = options.deltaSeconds ?? 1.5;
  const clipsRef = { current: makeClips() };
  const initial = structuredClone(clipsRef.current);
  const clipHistoryRef = { current: { past: [], future: [] } };
  const gestureRef = { current: null };
  const suppressClipClickRef = { current: false };
  const snapCalls = [];
  const statuses = [];

  const begin = loadFunction("beginClipGesture", {
    event: {},
    tracks,
    trackIsLocked,
    expandClipGroupSelection,
    setStatus: message => statuses.push(message),
    timelineEditMode: "select",
    clipsRef,
    selectedClipIds: selectedIds,
    findAdjacentSlideTriplet: () => null,
    gestureRef,
    setSnapGuideTime() {},
    setSelectedClipId() {},
    setSelectedClipIds() {},
    setSelectedAssetId() {},
    setActiveTrackId() {}
  });

  const pointerDown = {
    button: 0,
    ctrlKey: false,
    metaKey: false,
    pointerId: 73,
    clientX: 100,
    clientY: 20,
    target: new FakeHTMLElement(),
    currentTarget: {
      getBoundingClientRect: () => ({ top: 10, height: 80 }),
      setPointerCapture() {}
    }
  };

  begin(pointerDown, clipsRef.current[0]);

  if (!gestureRef.current) {
    return { clipsRef, initial, clipHistoryRef, gestureRef, statuses, snapCalls };
  }

  const move = loadFunction("handleTimelinePointerMove", {
    gestureRef,
    tracks,
    trackIsLocked,
    moveClipGroup,
    setSnapGuideTime() {},
    cancelTimelineClipRender(next) {
      clipsRef.current = next;
    },
    setStatus: message => statuses.push(message),
    assetsById: new Map(),
    settings: { fps: 30 },
    snapEnabled: true,
    snapTimelineTime(...args) {
      snapCalls.push(args);
      return args[0];
    },
    applyRollEdit() { return null; },
    applySlipEdit() { return null; },
    applySlideEdit() { return null; },
    queueTimelineClipRender(next) {
      clipsRef.current = next;
    },
    tracksById: new Map(tracks.map(track => [track.id, track])),
    setActiveTrackId() {},
    rippleEnabled: false,
    rippleScope: "track"
  });

  move({
    pointerId: 73,
    pointerType: "mouse",
    buttons: 1,
    clientX: 100 + deltaSeconds * 48,
    clientY: 20
  });

  const record = loadFunction("recordClipHistory", {
    clipHistoryRef,
    recordHistorySnapshot: history.recordHistorySnapshot,
    cloneClipboardData: clipboard.cloneClipboardData
  });

  const finish = loadFunction("finishTimelineGesture", {
    gestureRef,
    flushTimelineClipRender() {},
    setSnapGuideTime() {},
    recordClipHistory: record,
    suppressClipClickRef,
    clipsRef,
    setActiveTrackId() {},
    setPlayhead() {},
    setStatus: message => statuses.push(message),
    rippleEnabled: false,
    rippleScope: "track"
  });

  finish({ pointerId: 73 });

  return {
    clipsRef,
    initial,
    clipHistoryRef,
    gestureRef,
    statuses,
    snapCalls
  };
}


function runGroupCommand(name, clips, selectedIds, primaryId, lockedTrackIds = []) {
  const clipsRef = { current: clips };
  const tracks = TRACKS.map(track => ({
    ...track,
    locked: lockedTrackIds.includes(track.id)
  }));
  const statuses = [];
  let committed = 0;
  let nextSelection = selectedIds;
  let nextGroupId = 0;

  const command = loadFunction(name, {
    expandClipGroupSelection,
    groupTimelineClips,
    ungroupTimelineClips,
    trackIsLocked,
    clipsRef,
    selectedClipIds: selectedIds,
    selectedClipId: primaryId,
    tracks,
    setStatus(message) {
      statuses.push(message);
    },
    commitClips(next) {
      committed += 1;
      clipsRef.current = next;
    },
    setSelectedClipIds(next) {
      nextSelection = next;
    },
    uid() {
      nextGroupId += 1;
      return `new-group-${nextGroupId}`;
    }
  });

  return {
    result: command(),
    clips: clipsRef.current,
    committed,
    selectedIds: nextSelection,
    statuses
  };
}

const tests = [];

function test(name, callback) {
  tests.push({ name, callback });
}

function get(clips, id) {
  return clips.find(clip => clip.id === id);
}

test("Ctrl/Command selection adds, toggles off and chooses a primary clip", () => {
  const first = toggleTimelineClipSelection([], "clip-a");
  assert.deepEqual(first, {
    selectedClipIds: ["clip-a"],
    primaryId: "clip-a"
  });

  const second = toggleTimelineClipSelection(first.selectedClipIds, "clip-b");
  assert.deepEqual(second, {
    selectedClipIds: ["clip-a", "clip-b"],
    primaryId: "clip-b"
  });

  const third = toggleTimelineClipSelection(second.selectedClipIds, "clip-b");
  assert.deepEqual(third, {
    selectedClipIds: ["clip-a"],
    primaryId: "clip-a"
  });

  assert.match(source, /toggleTimelineClipSelection\(\s*selectedClipIds,\s*clip\.id/);
});

test("Actual pointer handlers move selected clips by one shared offset", () => {
  const result = runGroupDrag(["clip-a", "clip-b"]);
  assert.equal(result.gestureRef.current, null);

  assert.equal(get(result.clipsRef.current, "clip-a").start, 2.5);
  assert.equal(get(result.clipsRef.current, "clip-b").start, 5.5);
  assert.equal(get(result.clipsRef.current, "clip-c").start, 8);

  assert.equal(get(result.clipsRef.current, "clip-a").track, 0);
  assert.equal(get(result.clipsRef.current, "clip-b").track, 1);
  assert.equal(get(result.clipsRef.current, "clip-a").duration, 2);
  assert.equal(get(result.clipsRef.current, "clip-b").duration, 3);

  assert.equal(result.clipHistoryRef.current.past.length, 1);
});

test("Group drag excludes all selected clips from snapping targets", () => {
  const result = runGroupDrag(["clip-a", "clip-b"]);
  assert.equal(result.snapCalls.length, 1);
  assert.ok(result.snapCalls[0].includes("clip-a"));
  assert.ok(result.snapCalls[0].includes("clip-b"));
});

test("One undo restores the entire group movement", () => {
  const result = runGroupDrag(["clip-a", "clip-b"]);
  const undo = loadFunction("undoClips", {
    clipHistoryRef: result.clipHistoryRef,
    cloneClipboardData: clipboard.cloneClipboardData,
    undoHistorySnapshot: history.undoHistorySnapshot,
    preserveLockedTrackClips: snapshot => snapshot,
    clipsRef: result.clipsRef,
    tracks: TRACKS,
    setClips(next) {
      result.clipsRef.current = next;
    },
    setStatus() {}
  });

  undo();
  assert.deepEqual(result.clipsRef.current, result.initial);
  assert.equal(result.clipHistoryRef.current.past.length, 0);
  assert.equal(result.clipHistoryRef.current.future.length, 1);
});

test("A group containing a locked-track clip is rejected before dragging", () => {
  const lockedTracks = [
    { ...TRACKS[0], locked: false },
    { ...TRACKS[1], locked: true }
  ];
  const result = runGroupDrag(["clip-a", "clip-b"], {
    tracks: lockedTracks
  });

  assert.equal(result.gestureRef.current, null);
  assert.deepEqual(result.clipsRef.current, result.initial);
  assert.ok(result.statuses.some(message => message.includes("locked")));
  assert.equal(result.clipHistoryRef.current.past.length, 0);
});

test("Group movement clamps at timeline zero through the pointer handlers", () => {
  const result = runGroupDrag(["clip-a", "clip-b"], {
    deltaSeconds: -10
  });

  assert.equal(get(result.clipsRef.current, "clip-a").start, 0);
  assert.equal(get(result.clipsRef.current, "clip-b").start, 3);
  assert.equal(get(result.clipsRef.current, "clip-c").start, 8);
});


test("Selecting one grouped clip expands to every group member", () => {
  const clips = [
    { id: "A", groupId: "group-1" },
    { id: "B", groupId: "group-1" },
    { id: "C", groupId: "group-2" },
    { id: "D" }
  ];

  assert.deepEqual(expandClipGroupSelection(clips, ["A"]), ["A", "B"]);
  assert.deepEqual(getClipGroupIds(clips, "B"), ["A", "B"]);
  assert.deepEqual(getClipGroupIds(clips, "D"), ["D"]);
});

test("Modifier-click selects and deselects a complete persistent group", () => {
  const clips = [
    { id: "A", groupId: "group-1" },
    { id: "B", groupId: "group-1" },
    { id: "C" }
  ];

  const selected = toggleTimelineClipSelection([], "A", clips);
  assert.deepEqual(selected.selectedClipIds, ["A", "B"]);

  const deselected = toggleTimelineClipSelection(selected.selectedClipIds, "B", clips);
  assert.deepEqual(deselected.selectedClipIds, []);
  assert.equal(deselected.primaryId, "");
});

test("Grouping assigns one shared ID only to the selected clips", () => {
  const clips = [
    { id: "A", track: 0 },
    { id: "B", track: 1 },
    { id: "C", track: 0 }
  ];

  const grouped = groupTimelineClips(clips, ["A", "B"], "group-1");
  assert.deepEqual(grouped.map(clip => clip.groupId), [
    "group-1",
    "group-1",
    undefined
  ]);
  assert.equal(clips[0].groupId, undefined);
  assert.equal(groupTimelineClips(clips, ["A"], "unused"), clips);
});

test("Ungrouping one member removes the ID from the entire group only", () => {
  const clips = [
    { id: "A", groupId: "group-1" },
    { id: "B", groupId: "group-1" },
    { id: "C", groupId: "group-2" },
    { id: "D" }
  ];

  assert.deepEqual(ungroupTimelineClips(clips, ["A"]), [
    { id: "A" },
    { id: "B" },
    { id: "C", groupId: "group-2" },
    { id: "D" }
  ]);
});

test("Pasting keeps copied members together but creates a separate group ID", () => {
  const ids = new Map();
  let created = 0;
  const createId = () => `pasted-group-${++created}`;

  const first = remapPastedClipGroupId("original-group", ids, createId);
  const second = remapPastedClipGroupId("original-group", ids, createId);
  const other = remapPastedClipGroupId("another-group", ids, createId);
  const ungrouped = remapPastedClipGroupId(undefined, ids, createId);

  assert.equal(first, "pasted-group-1");
  assert.equal(second, first);
  assert.equal(other, "pasted-group-2");
  assert.notEqual(first, "original-group");
  assert.equal(ungrouped, undefined);
  assert.equal(created, 2);
});

test("Group command commits once and assigns the selected clips", () => {
  const result = runGroupCommand(
    "groupSelectedClips",
    [
      { id: "A", track: 0 },
      { id: "B", track: 1 },
      { id: "C", track: 0 }
    ],
    ["A", "B"],
    "A"
  );

  assert.equal(result.result, true);
  assert.equal(result.committed, 1);
  assert.deepEqual(result.clips.map(clip => clip.groupId), [
    "new-group-1",
    "new-group-1",
    undefined
  ]);
  assert.deepEqual(result.selectedIds, ["A", "B"]);
});

test("Group command rejects a selection containing a locked track", () => {
  const result = runGroupCommand(
    "groupSelectedClips",
    [
      { id: "A", track: TRACKS[0].id },
      { id: "B", track: TRACKS[1].id }
    ],
    ["A", "B"],
    "A",
    [TRACKS[1].id]
  );

  assert.equal(result.result, false);
  assert.equal(result.committed, 0);
  assert.ok(result.statuses.some(message => message.includes("locked")));
  assert.ok(result.clips.every(clip => !clip.groupId));
});

test("Ungroup command expands membership and commits once", () => {
  const result = runGroupCommand(
    "ungroupSelectedClips",
    [
      { id: "A", track: TRACKS[0].id, groupId: "saved-group" },
      { id: "B", track: TRACKS[1].id, groupId: "saved-group" },
      { id: "C", track: TRACKS[0].id, groupId: "other-group" }
    ],
    ["A"],
    "A"
  );

  assert.equal(result.result, true);
  assert.equal(result.committed, 1);
  assert.deepEqual(result.clips, [
    { id: "A", track: TRACKS[0].id },
    { id: "B", track: TRACKS[1].id },
    { id: "C", track: TRACKS[0].id, groupId: "other-group" }
  ]);
});


test("Project save/load JSON round-trip preserves persistent clip groups", () => {
  const clips = [
    {
      id: "A",
      assetId: "asset-a",
      start: 1,
      duration: 2,
      sourceStart: 0,
      track: 0,
      volume: 1,
      includeAudio: true,
      groupId: "saved-group",
      keyframes: [{ id: "key-a", time: 0, x: 10, y: 20, scale: 1, opacity: 1, volume: 1 }]
    },
    {
      id: "B",
      assetId: "asset-b",
      start: 4,
      duration: 2,
      sourceStart: 0,
      track: 1,
      volume: 1,
      includeAudio: true,
      groupId: "saved-group"
    }
  ];

  const projectDocument = {
    schemaVersion: 1,
    clips: cloneProjectClips(clips)
  };
  const restored = JSON.parse(JSON.stringify(projectDocument));

  assert.deepEqual(restored.clips, clips);
  assert.deepEqual(
    expandClipGroupSelection(restored.clips, ["A"]),
    ["A", "B"]
  );
});

test("Older project clips without group IDs remain valid and ungrouped", () => {
  const oldClips = [
    {
      id: "legacy-clip",
      assetId: "legacy-asset",
      start: 0,
      duration: 3,
      sourceStart: 0,
      track: 0,
      volume: 1,
      includeAudio: true
    }
  ];

  const restored = JSON.parse(JSON.stringify({
    clips: cloneProjectClips(oldClips)
  }));

  assert.equal(restored.clips[0].id, "legacy-clip");
  assert.equal(restored.clips[0].groupId, undefined);
  assert.deepEqual(
    expandClipGroupSelection(restored.clips, ["legacy-clip"]),
    ["legacy-clip"]
  );
});


test("Creating a nested sequence preserves timing, tracks, keyframes and internal groups", () => {
  const clips = [
    {
      id: "A", assetId: "asset-a", start: 2, duration: 2,
      sourceStart: 1, track: 0, groupId: "source-group",
      volume: 1, includeAudio: true,
      keyframes: [{ id: "key-a", time: 1, x: 10, y: 0, scale: 1, opacity: 1, volume: 1 }]
    },
    {
      id: "B", assetId: "asset-b", start: 4, duration: 3,
      sourceStart: 0, track: 1, groupId: "source-group",
      volume: 1, includeAudio: true
    },
    {
      id: "C", assetId: "asset-c", start: 10, duration: 1,
      sourceStart: 0, track: 2, volume: 1, includeAudio: true
    }
  ];
  const tracks = [
    { id: 0, name: "Visual 1", kind: "visual" },
    { id: 1, name: "Audio 1", kind: "audio" },
    { id: 2, name: "Unused", kind: "visual" }
  ];
  let id = 0;

  const result = createNestedSequenceFromClips(
    clips, tracks, ["A", "B"], "sequence-1", "Intro",
    () => `generated-${++id}`
  );

  assert.ok(result);
  assert.equal(result.sequence.name, "Intro");
  assert.equal(result.sequence.duration, 5);
  assert.deepEqual(result.sequence.tracks.map(track => track.id), [0, 1]);
  assert.deepEqual(result.sequence.clips.map(clip => clip.start), [0, 2]);
  assert.equal(result.sequence.clips[0].keyframes[0].time, 1);
  assert.notEqual(result.sequence.clips[0].id, "A");
  assert.notEqual(result.sequence.clips[0].keyframes[0].id, "key-a");
  assert.equal(
    result.sequence.clips[0].groupId,
    result.sequence.clips[1].groupId
  );
  assert.equal(result.sequence.tracks.every(track => !track.locked), true);

  const parent = result.clips.find(clip => clip.nestedSequenceId === "sequence-1");
  assert.ok(parent);
  assert.equal(parent.start, 2);
  assert.equal(parent.duration, 5);
  assert.equal(parent.track, 0);
  assert.equal(parent.assetId, "");
  assert.deepEqual(result.clips.map(clip => clip.id), [
    parent.id,
    "C"
  ]);
});

test("Nested sequence creation rejects one clip, missing tracks and locked tracks", () => {
  const clips = [
    { id: "A", assetId: "a", start: 0, duration: 2, sourceStart: 0, track: 0, volume: 1, includeAudio: true },
    { id: "B", assetId: "b", start: 2, duration: 2, sourceStart: 0, track: 1, volume: 1, includeAudio: true }
  ];
  const tracks = [
    { id: 0, name: "Visual", kind: "visual" },
    { id: 1, name: "Audio", kind: "audio" }
  ];
  const createId = (() => {
    let id = 0;
    return () => `id-${++id}`;
  })();

  assert.equal(
    createNestedSequenceFromClips(clips, tracks, ["A"], "s", "One", createId),
    null
  );
  assert.equal(
    createNestedSequenceFromClips(clips, tracks.slice(0, 1), ["A", "B"], "s", "Missing", createId),
    null
  );
  assert.equal(
    createNestedSequenceFromClips(
      clips, tracks.map(track => track.id === 1 ? { ...track, locked: true } : track),
      ["A", "B"], "s", "Locked", createId
    ),
    null
  );
});

test("Nested sequence creation rejects nested sources and partial existing groups", () => {
  const tracks = [{ id: 0, name: "Visual", kind: "visual" }];
  const clips = [
    { id: "A", assetId: "a", start: 0, duration: 2, sourceStart: 0, track: 0, volume: 1, includeAudio: true, nestedSequenceId: "existing" },
    { id: "B", assetId: "b", start: 2, duration: 2, sourceStart: 0, track: 0, volume: 1, includeAudio: true }
  ];
  const createId = () => crypto.randomUUID();

  assert.equal(
    createNestedSequenceFromClips(clips, tracks, ["A", "B"], "s", "Nested", createId),
    null
  );

  const grouped = [
    { ...clips[1], nestedSequenceId: undefined, groupId: "g" },
    { ...clips[0], nestedSequenceId: undefined, groupId: "g", id: "C" },
    { ...clips[1], nestedSequenceId: undefined, groupId: "g", id: "D" }
  ];
  assert.equal(
    createNestedSequenceFromClips(grouped, tracks, ["B"], "s", "Partial", createId),
    null
  );
});


test("Nested flattening maps child video/audio timing and track layers into the parent", () => {
  const sequence = {
    id: "intro",
    name: "Intro",
    duration: 5,
    tracks: [
      { id: 0, name: "Inner Visual", kind: "visual" },
      { id: 1, name: "Inner Audio", kind: "audio" }
    ],
    clips: [
      {
        id: "video-child", assetId: "asset-video", start: 0, duration: 3,
        sourceStart: 1, track: 0, role: "visual", volume: 1,
        includeAudio: true,
        keyframes: [{ id: "video-key", time: 0, x: 0, y: 0, scale: 1, opacity: 1, volume: 1 }]
      },
      {
        id: "audio-child", assetId: "asset-audio", start: 1, duration: 4,
        sourceStart: 2, track: 1, role: "audio", volume: 0.8,
        includeAudio: true
      }
    ]
  };
  const parentClips = [
    {
      id: "nested-parent", assetId: "", nestedSequenceId: "intro",
      start: 10, duration: 5, sourceStart: 0, track: 0,
      volume: 0.5, includeAudio: true
    },
    {
      id: "outside", assetId: "asset-outside",
      start: 12, duration: 1, sourceStart: 0, track: 1,
      volume: 1, includeAudio: true
    }
  ];

  const flattened = flattenNestedTimelineClips(
    parentClips, TRACKS, [sequence], { strict: true }
  );

  assert.deepEqual(flattened.map(clip => clip.id), [
    "nested-parent:intro/video-child", "nested-parent:intro/audio-child", "outside"
  ]);
  assert.deepEqual(flattened.map(clip => clip.start), [10, 11, 12]);
  assert.deepEqual(flattened.map(clip => clip.sourceStart), [1, 2, 0]);
  assert.deepEqual(flattened.map(clip => clip.track), [0.001, 0.002, 1]);
  assert.equal(flattened[0].volume, 0.5);
  assert.equal(flattened[1].volume, 0.4);
  assert.equal(flattened[1].role, "audio");
  assert.ok(flattened.every(clip => !clip.nestedSequenceId));
  assert.equal(flattened[0].keyframes[0].id, "video-key");
});

test("Nested flattening preserves visual clip fade settings", () => {
  const sequence = {
    id: "fade-sequence",
    name: "Fade sequence",
    duration: 2,
    tracks: [TRACKS[0]],
    clips: [{
      id: "faded-child",
      assetId: "asset-video",
      start: 0,
      duration: 2,
      sourceStart: 0,
      track: 0,
      volume: 1,
      includeAudio: true,
      fadeIn: 0.25,
      fadeOut: 0.5
    }]
  };
  const parent = [{
    id: "fade-parent",
    assetId: "",
    nestedSequenceId: "fade-sequence",
    start: 5,
    duration: 2,
    sourceStart: 0,
    track: 0,
    volume: 1,
    includeAudio: true
  }];
  const flattened = flattenNestedTimelineClips(
    parent, TRACKS, [sequence], { strict: true }
  );

  assert.equal(flattened.length, 1);
  assert.equal(flattened[0].fadeIn, 0.25);
  assert.equal(flattened[0].fadeOut, 0.5);
});

test("Nested parent audio disablement propagates to all child export clips", () => {
  const sequence = {
    id: "audio-sequence",
    name: "Audio sequence",
    duration: 2,
    tracks: TRACKS,
    clips: [
      {
        id: "child-video", assetId: "asset-video", start: 0, duration: 2,
        sourceStart: 0, track: 0, volume: 1, includeAudio: true
      },
      {
        id: "child-audio", assetId: "asset-audio", start: 0, duration: 2,
        sourceStart: 0, track: 1, role: "audio", volume: 1, includeAudio: true
      }
    ]
  };
  const parent = [{
    id: "container", assetId: "", nestedSequenceId: "audio-sequence",
    start: 4, duration: 2, sourceStart: 0, track: 0,
    volume: 1, includeAudio: false
  }];

  const flattened = flattenNestedTimelineClips(
    parent, TRACKS, [sequence], { strict: true }
  );
  assert.equal(flattened.length, 2);
  assert.ok(flattened.every(clip => clip.includeAudio === false));
});

test("Nested flattening rejects missing and cyclic containers and supports trimmed windows", () => {
  const parent = [{
    id: "container", assetId: "", nestedSequenceId: "missing",
    start: 0, duration: 2, sourceStart: 0, track: 0,
    volume: 1, includeAudio: true
  }];
  assert.throws(
    () => flattenNestedTimelineClips(parent, TRACKS, [], { strict: true }),
    /missing/
  );

  const cycleSequence = {
    id: "loop",
    name: "Loop",
    duration: 1,
    tracks: [TRACKS[0]],
    clips: [{
      id: "loop-child", assetId: "", nestedSequenceId: "loop",
      start: 0, duration: 1, sourceStart: 0, track: 0,
      volume: 1, includeAudio: true
    }]
  };
  const cycleParent = [{
    id: "container", assetId: "", nestedSequenceId: "loop",
    start: 0, duration: 1, sourceStart: 0, track: 0,
    volume: 1, includeAudio: true
  }];
  assert.throws(
    () => flattenNestedTimelineClips(
      cycleParent, TRACKS, [cycleSequence], { strict: true }
    ),
    /cycle/
  );

  const validSequence = {
    id: "valid",
    name: "Valid",
    duration: 2,
    tracks: [TRACKS[0]],
    clips: [{
      id: "media", assetId: "asset-video", start: 0.5, duration: 1.5,
      sourceStart: 0, track: 0, volume: 1, includeAudio: true,
      keyframes: [{
        id: "child-frame", time: 0, x: 3, y: 4,
        scale: 1.1, opacity: 0.9, volume: 0.8
      }]
    }]
  };
  const endTrimmed = flattenNestedTimelineClips(
    [{ ...cycleParent[0], nestedSequenceId: "valid", duration: 1 }],
    TRACKS, [validSequence], { strict: true }
  );
  assert.equal(endTrimmed.length, 1);
  assert.equal(endTrimmed[0].start, 0.5);
  assert.equal(endTrimmed[0].duration, 0.5);
  assert.equal(endTrimmed[0].sourceStart, 0);

  const startTrimmed = flattenNestedTimelineClips(
    [{
      ...cycleParent[0],
      nestedSequenceId: "valid",
      duration: 1,
      sourceStart: 0.75
    }],
    TRACKS, [validSequence], { strict: true }
  );
  assert.equal(startTrimmed.length, 1);
  assert.equal(startTrimmed[0].start, 0);
  assert.equal(startTrimmed[0].duration, 1);
  assert.equal(startTrimmed[0].sourceStart, 0.25);
  assert.equal(startTrimmed[0].keyframes[0].id, "child-frame");

  const parentKeyframes = [
    {
      id: "parent-start", time: 0, x: 0, y: 0,
      scale: 1, opacity: 1, volume: 1, easing: "ease-in"
    },
    {
      id: "parent-end", time: 1, x: 20, y: -10,
      scale: 1.5, opacity: 0.5, volume: 0.4, easing: "ease-out"
    }
  ];

  const animated = flattenNestedTimelineClips(
    [{
      ...cycleParent[0],
      nestedSequenceId: "valid",
      start: 10,
      duration: 2,
      volume: 0.6,
      keyframes: parentKeyframes
    }],
    TRACKS, [validSequence], { strict: true }
  );

  assert.equal(animated.length, 1);
  assert.equal(animated[0].start, 10.5);
  assert.equal(animated[0].inheritedVolumeScale, 1);
  assert.equal(animated[0].volume, 1);
  assert.equal(animated[0].keyframes[0].id, "child-frame");
  assert.equal(animated[0].inheritedAnimations.length, 1);
  assert.equal(animated[0].inheritedAnimations[0].offset, 0.5);
  assert.deepEqual(
    animated[0].inheritedAnimations[0].keyframes,
    parentKeyframes
  );
});

test("Trimmed nested source windows intersect and compose through multiple levels", () => {
  const inner = {
    id: "inner-window",
    name: "Inner window",
    duration: 6,
    tracks: [TRACKS[0]],
    clips: [{
      id: "inner-media",
      assetId: "asset-video",
      start: 0,
      duration: 6,
      sourceStart: 10,
      track: 0,
      volume: 1,
      includeAudio: true
    }]
  };

  const outer = {
    id: "outer-window",
    name: "Outer window",
    duration: 5,
    tracks: [TRACKS[0]],
    clips: [
      {
        id: "excluded-before",
        assetId: "asset-video",
        start: 0,
        duration: 1,
        sourceStart: 0,
        track: 0,
        volume: 1,
        includeAudio: true
      },
      {
        id: "media-before",
        assetId: "asset-video",
        start: 1,
        duration: 2,
        sourceStart: 5,
        track: 0,
        volume: 1,
        includeAudio: true
      },
      {
        id: "inner-container",
        assetId: "",
        nestedSequenceId: "inner-window",
        start: 1,
        duration: 4,
        sourceStart: 1,
        track: 0,
        volume: 1,
        includeAudio: true
      },
      {
        id: "excluded-after",
        assetId: "asset-video",
        start: 4,
        duration: 1,
        sourceStart: 0,
        track: 0,
        volume: 1,
        includeAudio: true
      }
    ]
  };

  const root = [{
    id: "outer-container",
    assetId: "",
    nestedSequenceId: "outer-window",
    start: 10,
    duration: 2,
    sourceStart: 2,
    track: 0,
    volume: 1,
    includeAudio: true
  }];

  const flattened = flattenNestedTimelineClips(
    root, TRACKS, [outer, inner], { strict: true }
  );

  assert.deepEqual(
    flattened.map(clip => ({
      id: clip.id,
      start: clip.start,
      duration: clip.duration,
      sourceStart: clip.sourceStart
    })),
    [
      {
        id: "outer-container:outer-window/media-before",
        start: 10,
        duration: 1,
        sourceStart: 6
      },
      {
        id: "outer-container:outer-window/inner-container:inner-window/inner-media",
        start: 10,
        duration: 2,
        sourceStart: 12
      }
    ]
  );

  assert.throws(
    () => flattenNestedTimelineClips(
      [{ ...root[0], sourceStart: 4, duration: 2 }],
      TRACKS, [outer, inner], { strict: true }
    ),
    /source window exceeds/
  );
});

test("Multi-level nesting preserves parent and child track ordering", () => {
  const inner = {
    id: "inner-track-sequence",
    name: "Inner track sequence",
    duration: 2,
    tracks: [TRACKS[0], TRACKS[1]],
    clips: [
      {
        id: "deep-video",
        assetId: "asset-video",
        start: 0,
        duration: 2,
        sourceStart: 0,
        track: 0,
        role: "visual",
        volume: 1,
        includeAudio: true
      },
      {
        id: "deep-audio",
        assetId: "asset-audio",
        start: 0,
        duration: 2,
        sourceStart: 0,
        track: 1,
        role: "audio",
        volume: 1,
        includeAudio: true
      }
    ]
  };

  const outer = {
    id: "outer-track-sequence",
    name: "Outer track sequence",
    duration: 3,
    tracks: [TRACKS[0], TRACKS[1]],
    clips: [
      {
        id: "mid-deep",
        assetId: "",
        nestedSequenceId: "inner-track-sequence",
        start: 0,
        duration: 2,
        sourceStart: 0,
        track: 0,
        volume: 1,
        includeAudio: true
      },
      {
        id: "outer-audio",
        assetId: "asset-audio",
        start: 0,
        duration: 2,
        sourceStart: 0,
        track: 1,
        role: "audio",
        volume: 1,
        includeAudio: true
      }
    ]
  };

  const root = [
    {
      id: "root-container",
      assetId: "",
      nestedSequenceId: "outer-track-sequence",
      start: 0,
      duration: 3,
      sourceStart: 0,
      track: 0,
      volume: 1,
      includeAudio: true
    },
    {
      id: "root-audio",
      assetId: "asset-audio",
      start: 0,
      duration: 3,
      sourceStart: 0,
      track: 1,
      role: "audio",
      volume: 1,
      includeAudio: true
    }
  ];

  const flattened = flattenNestedTimelineClips(
    root, TRACKS, [outer, inner], { strict: true }
  );
  const ordered = [...flattened].sort((a, b) => a.track - b.track);

  assert.deepEqual(ordered.map(clip => clip.id), [
    "root-container:outer-track-sequence/mid-deep:inner-track-sequence/deep-video",
    "root-container:outer-track-sequence/mid-deep:inner-track-sequence/deep-audio",
    "root-container:outer-track-sequence/outer-audio",
    "root-audio"
  ]);
  assert.deepEqual(
    ordered.map(clip => Number(clip.track.toFixed(6))),
    [0.001001, 0.001002, 0.002, 1]
  );
});

test("Multi-level nested parents retain independent animation clocks and volume scales", () => {
  const frames = (prefix, x, volume) => [
    {
      id: `${prefix}-a`, time: 0, x, y: 0,
      scale: 1, opacity: 1, volume, easing: "ease-in"
    },
    {
      id: `${prefix}-b`, time: 2, x: x + 10, y: 5,
      scale: 1.2, opacity: 0.7, volume: volume * 0.5,
      easing: "ease-out"
    }
  ];

  const inner = {
    id: "inner",
    name: "Inner",
    duration: 3,
    tracks: [TRACKS[0]],
    clips: [{
      id: "inner-media",
      assetId: "asset-video",
      start: 0.5,
      duration: 1,
      sourceStart: 0,
      track: 0,
      volume: 1,
      includeAudio: true,
      keyframes: frames("child", 2, 1)
    }]
  };

  const outer = {
    id: "outer",
    name: "Outer",
    duration: 5,
    tracks: [TRACKS[0]],
    clips: [{
      id: "inner-container",
      assetId: "",
      nestedSequenceId: "inner",
      start: 1,
      duration: 3,
      sourceStart: 0,
      track: 0,
      volume: 0.8,
      includeAudio: true,
      keyframes: frames("middle", 5, 0.75)
    }]
  };

  const root = [{
    id: "outer-container",
    assetId: "",
    nestedSequenceId: "outer",
    start: 10,
    duration: 5,
    sourceStart: 0,
    track: 0,
    volume: 0.5,
    includeAudio: true,
    keyframes: frames("root", 10, 0.6)
  }];

  const flattened = flattenNestedTimelineClips(
    root, TRACKS, [outer, inner], { strict: true }
  );

  assert.equal(flattened.length, 1);
  assert.equal(flattened[0].start, 11.5);
  assert.deepEqual(
    flattened[0].inheritedAnimations.map(layer => layer.offset),
    [1.5, 0.5]
  );
  assert.equal(flattened[0].inheritedVolumeScale, 1);
  assert.equal(flattened[0].volume, 1);
  assert.equal(flattened[0].inheritedAnimations[0].keyframes[0].id, "root-a");
  assert.equal(flattened[0].inheritedAnimations[1].keyframes[0].id, "middle-a");
});

test("Nested children feed the existing active video and audio preview selection", () => {
  const sequence = {
    id: "preview-sequence",
    name: "Preview sequence",
    duration: 5,
    tracks: TRACKS,
    clips: [
      {
        id: "preview-video", assetId: "asset-video", start: 0, duration: 3,
        sourceStart: 0, track: 0, role: "visual", volume: 1, includeAudio: true
      },
      {
        id: "preview-audio", assetId: "asset-audio", start: 1, duration: 4,
        sourceStart: 0, track: 1, role: "audio", volume: 1, includeAudio: true
      }
    ]
  };
  const parent = [{
    id: "preview-container", assetId: "", nestedSequenceId: "preview-sequence",
    start: 10, duration: 5, sourceStart: 0, track: 0,
    volume: 1, includeAudio: true
  }];
  const flattened = flattenNestedTimelineClips(parent, TRACKS, [sequence]);
  const assets = new Map([
    ["asset-video", { kind: "video" }],
    ["asset-audio", { kind: "audio" }]
  ]);

  const active = findActivePreviewClips(flattened, assets, 12);
  assert.equal(active.visual?.id, "preview-container:preview-sequence/preview-video");
  assert.equal(active.audio?.id, "preview-container:preview-sequence/preview-audio");
  assert.equal(active.visual?.start, 10);
  assert.equal(active.audio?.start, 11);
});

test("Parent preview and FFmpeg export both use the shared nested clip resolver", () => {
  assert.match(
    source,
    /const previewTimelineClips = useMemo\(\s*\(\) => flattenNestedTimelineClips\(clips, tracks, nestedSequences\)/
  );
  assert.match(
    source,
    /findActivePreviewClips\(\s*previewTimelineClips,\s*assetsById,\s*playhead\s*\)\.audio/
  );
  assert.match(
    source,
    /const exportClips = flattenNestedTimelineClips\([\s\S]*?\{ strict: true \}[\s\S]*?clips: exportClips\.map\(clip => \(\{/
  );
});

test("Active preview returns every visual layer in stable track and start order", () => {
  const clips = [
    { id: "upper-late", assetId: "image-b", start: 2, duration: 5, track: 2 },
    { id: "audio", assetId: "audio", start: 0, duration: 8, track: 1, role: "audio" },
    { id: "lower", assetId: "video-a", start: 0, duration: 8, track: 0 },
    { id: "upper-early", assetId: "video-b", start: 1, duration: 6, track: 2 },
    { id: "not-active", assetId: "image-a", start: 5, duration: 2, track: 3 },
    { id: "missing", assetId: "missing", start: 0, duration: 8, track: 4 }
  ];

  const assets = new Map([
    ["image-b", { kind: "image" }],
    ["video-a", { kind: "video" }],
    ["video-b", { kind: "video" }],
    ["audio", { kind: "audio" }],
    ["image-a", { kind: "image" }]
  ]);

  const active = findActivePreviewVisualClips(clips, assets, 3);
  assert.deepEqual(active.map(clip => clip.id), [
    "lower", "upper-early", "upper-late"
  ]);
});

test("Reusing a nested sequence creates unique flattened instance IDs", () => {
  const sequence = {
    id: "shared",
    name: "Shared",
    duration: 2,
    tracks: [TRACKS[0]],
    clips: [{
      id: "child",
      assetId: "asset-video",
      start: 0,
      duration: 2,
      sourceStart: 0,
      track: 0,
      volume: 1,
      includeAudio: true
    }]
  };

  const parents = [
    {
      id: "instance-a",
      assetId: "",
      nestedSequenceId: "shared",
      start: 0,
      duration: 2,
      sourceStart: 0,
      track: 0,
      volume: 1,
      includeAudio: true
    },
    {
      id: "instance-b",
      assetId: "",
      nestedSequenceId: "shared",
      start: 4,
      duration: 2,
      sourceStart: 0,
      track: 0,
      volume: 1,
      includeAudio: true
    }
  ];

  const flattened = flattenNestedTimelineClips(
    parents, TRACKS, [sequence], { strict: true }
  );

  assert.deepEqual(flattened.map(clip => clip.id), [
    "instance-a:shared/child",
    "instance-b:shared/child"
  ]);
});

test("Layered preview renders and synchronizes individual video elements", () => {
  assert.match(
    source,
    /const activeVisualClips = useMemo\([\s\S]*?findActivePreviewVisualClips\(/
  );
  assert.match(source, /activeVisualClips\.map\(\(clip, index\) =>/);
  assert.match(source, /ref=\{getVideoPreviewRef\(clip\.id\)\}/);
  assert.match(source, /for \(const clip of activeVideos\)/);
  assert.match(source, /activeVideoForClock/);
  assert.match(source, /clip\.inheritedAnimations/);
  assert.match(source, /clip\.inheritedVolumeScale/);

  const exportSource = require("node:fs").readFileSync(
    "server/video-server.mjs", "utf8"
  );
  assert.match(exportSource, /function inheritedKeyframeExpression/);
  assert.match(exportSource, /inheritedStaticVolumeScale/);
  assert.match(exportSource, /inheritedVolumeUnchanged/);
  assert.match(exportSource, /case "ease-in-out"/);
});

test("Nested sequences deep-clone clips, keyframes and tracks for project storage", () => {
  const source = [{
    id: "sequence-a",
    name: "Intro",
    duration: 4,
    tracks: [{ id: 0, name: "Visual", kind: "visual", locked: false }],
    clips: [{
      id: "nested-clip",
      assetId: "asset-a",
      start: 0,
      duration: 4,
      sourceStart: 0,
      track: 0,
      volume: 1,
      includeAudio: true,
      keyframes: [{
        id: "key-a", time: 1, x: 5, y: 0,
        scale: 1, opacity: 1, volume: 1
      }]
    }]
  }];

  const saved = cloneNestedSequences(source);
  assert.deepEqual(saved, source);
  assert.notEqual(saved, source);
  assert.notEqual(saved[0], source[0]);
  assert.notEqual(saved[0].clips[0], source[0].clips[0]);
  assert.notEqual(saved[0].clips[0].keyframes[0], source[0].clips[0].keyframes[0]);
  assert.notEqual(saved[0].tracks[0], source[0].tracks[0]);

  saved[0].clips[0].keyframes[0].x = 99;
  saved[0].tracks[0].name = "Changed";
  assert.equal(source[0].clips[0].keyframes[0].x, 5);
  assert.equal(source[0].tracks[0].name, "Visual");
});

test("Legacy project documents without nestedSequences restore as an empty collection", () => {
  const legacyDocument = JSON.parse(JSON.stringify({
    schemaVersion: 1,
    clips: [{ id: "legacy", assetId: "a" }]
  }));

  assert.equal(legacyDocument.nestedSequences, undefined);
  assert.deepEqual(cloneNestedSequences(legacyDocument.nestedSequences), []);
});

test("Project JSON round-trip preserves nested sequences and their media references", () => {
  const nestedSequences = [{
    id: "sequence-a",
    name: "Intro",
    duration: 3,
    tracks: [{ id: 0, name: "Visual", kind: "visual" }],
    clips: [{
      id: "nested-a",
      assetId: "asset-a",
      start: 0,
      duration: 3,
      sourceStart: 0,
      track: 0,
      volume: 1,
      includeAudio: true
    }]
  }];

  const project = {
    schemaVersion: 1,
    assetIds: ["asset-a"],
    nestedSequences: cloneNestedSequences(nestedSequences)
  };
  const restored = JSON.parse(JSON.stringify(project));

  assert.deepEqual(restored.nestedSequences, nestedSequences);
  assert.ok(restored.assetIds.includes(restored.nestedSequences[0].clips[0].assetId));
});

let passed = 0;
const failures = [];

console.log(`Running ${tests.length} Video multi-selection integration tests...\n`);

for (const item of tests) {
  try {
    item.callback();
    passed++;
    console.log(`PASS ${passed}: ${item.name}`);
  } catch (error) {
    failures.push({ name: item.name, error });
    console.error(`FAIL: ${item.name}`);
    console.error(`  ${error.stack || error.message}`);
  }
}

console.log(`\n${passed}/${tests.length} Video multi-selection tests passed.`);

if (failures.length) {
  console.error("\nFailed tests:");
  for (const failure of failures) {
    console.error(`- ${failure.name}: ${failure.error.message}`);
  }
  process.exitCode = 1;
} else {
  console.log("SUCCESS: Video multi-selection handler integration tests passed.");
}
