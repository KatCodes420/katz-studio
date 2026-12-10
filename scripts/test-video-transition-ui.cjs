#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const ts = require("typescript");
const assert = require("node:assert/strict");
const transitions = require("../src/video/transitions.ts");

const sourcePath = "src/components/VideoStudio.tsx";
const source = fs.readFileSync(sourcePath, "utf8");
const cssSource = fs.readFileSync("src/components/VideoStudio.css", "utf8");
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
    const matches = declarations.get(node.name.text) || [];
    matches.push(node);
    declarations.set(node.name.text, matches);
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

const trackIsLocked = loadFunction("trackIsLocked");
const applyKeyframeEasing = loadFunction("applyKeyframeEasing");
const DEFAULT_ANIMATION = {
  x: 0, y: 0, scale: 1, opacity: 1, volume: 1
};
const evaluateClipAnimation = loadFunction("evaluateClipAnimation", {
  DEFAULT_ANIMATION,
  applyKeyframeEasing
});
const findActivePreviewVisualClips = loadFunction("findActivePreviewVisualClips");
const cloneProjectClips = loadFunction("cloneProjectClips");

let passed = 0;
function test(name, callback) {
  callback();
  passed++;
  console.log(`PASS ${passed}: ${name}`);
}

function makeVideoClips(sourceStart = 1) {
  return [
    {
      id: "outgoing",
      assetId: "asset-outgoing",
      start: 1,
      duration: 4,
      sourceStart: 0,
      track: 0,
      volume: 1,
      includeAudio: false
    },
    {
      id: "incoming",
      assetId: "asset-incoming",
      start: 5,
      duration: 3,
      sourceStart,
      track: 0,
      volume: 1,
      includeAudio: false
    }
  ];
}

function makeHandlerHarness(clips, incomingKind = "video", locked = false) {
  const clipsRef = { current: structuredClone(clips) };
  const tracks = [{ id: 0, name: "Visual 1", kind: "visual", locked }];
  const assetsById = new Map(
    clips.map(clip => [
      clip.assetId,
      { id: clip.assetId, kind: clip.id === "incoming" ? incomingKind : "video" }
    ])
  );
  const statuses = [];
  let commitCount = 0;

  const handler = loadFunction("setClipCrossDissolve", {
    clipsRef,
    tracks,
    trackIsLocked,
    assetsById,
    applyCrossDissolveIn: transitions.applyCrossDissolveIn,
    applyClipTransitionIn: transitions.applyClipTransitionIn,
    commitClips(next) {
      commitCount++;
      clipsRef.current = next;
    },
    setStatus(message) {
      statuses.push(message);
    }
  });

  return {
    clipsRef,
    statuses,
    handler,
    get commitCount() { return commitCount; }
  };
}

test("Production handler applies a video dissolve in exactly one timeline commit", () => {
  const harness = makeHandlerHarness(makeVideoClips(), "video");
  harness.handler("incoming", 0.75);

  const incoming = harness.clipsRef.current.find(clip => clip.id === "incoming");
  assert.equal(harness.commitCount, 1);
  assert.equal(incoming.crossDissolveIn, 0.75);
  assert.equal(incoming.start, 4.25);
  assert.equal(incoming.sourceStart, 0.25);
  assert.equal(incoming.duration, 3.75);
  assert.match(harness.statuses.at(-1), /Cross-dissolve set/);
});

test("Production handler applies a still-image dissolve without advancing its source", () => {
  const clips = makeVideoClips(0);
  const harness = makeHandlerHarness(clips, "image");
  harness.handler("incoming", 1);

  const incoming = harness.clipsRef.current.find(clip => clip.id === "incoming");
  assert.equal(harness.commitCount, 1);
  assert.equal(incoming.crossDissolveIn, 1);
  assert.equal(incoming.crossDissolveSourceAdvance, 0);
  assert.equal(incoming.sourceStart, 0);
  assert.equal(incoming.start, 4);
  assert.equal(incoming.duration, 4);
});

test("Production handler refuses a locked track without committing changes", () => {
  const clips = makeVideoClips();
  const harness = makeHandlerHarness(clips, "video", true);
  harness.handler("incoming", 0.5);

  assert.equal(harness.commitCount, 0);
  assert.deepEqual(harness.clipsRef.current, clips);
  assert.match(harness.statuses.at(-1), /Unlock this track/);
});

test("Production handler refuses video dissolves without source headroom", () => {
  const clips = makeVideoClips(0);
  const harness = makeHandlerHarness(clips, "video");
  harness.handler("incoming", 0.5);

  assert.equal(harness.commitCount, 0);
  assert.equal(harness.clipsRef.current[1].crossDissolveIn, undefined);
  assert.match(harness.statuses.at(-1), /adjacent visual clip/);
});

test("Production handler removes a dissolve and restores the original video edit", () => {
  const original = makeVideoClips();
  const applied = transitions.applyCrossDissolveIn(original, "incoming", 0.75);
  const harness = makeHandlerHarness(applied, "video");
  harness.handler("incoming", 0);

  const incoming = harness.clipsRef.current.find(clip => clip.id === "incoming");
  assert.equal(harness.commitCount, 1);
  assert.equal(incoming.start, 5);
  assert.equal(incoming.sourceStart, 1);
  assert.equal(incoming.duration, 3);
  assert.equal(incoming.crossDissolveIn, undefined);
});

test("Preview resolver keeps both clips active and fades in the incoming layer", () => {
  const original = makeVideoClips();
  const clips = transitions.applyCrossDissolveIn(original, "incoming", 0.75);
  const assets = new Map([
    ["asset-outgoing", { id: "asset-outgoing", kind: "video" }],
    ["asset-incoming", { id: "asset-incoming", kind: "video" }]
  ]);
  const playhead = 4.625;

  const active = findActivePreviewVisualClips(clips, assets, playhead);
  assert.deepEqual(active.map(clip => clip.id), ["outgoing", "incoming"]);

  const outgoingOpacity = evaluateClipAnimation(
    active[0], playhead - active[0].start
  ).opacity;
  const incomingOpacity = evaluateClipAnimation(
    active[1], playhead - active[1].start
  ).opacity;

  assert.equal(outgoingOpacity, 1);
  assert.ok(Math.abs(incomingOpacity - 0.5) < 0.000001);
});

test("Fade-through-black preview reaches black at the midpoint and restores the incoming layer", () => {
  const incoming = {
    ...makeVideoClips()[1],
    crossDissolveIn: 1,
    transitionInType: "fade-through-black"
  };

  assert.equal(evaluateClipAnimation(incoming, 0).opacity, 0);
  assert.equal(evaluateClipAnimation(incoming, 0.5).opacity, 0);
  assert.equal(evaluateClipAnimation(incoming, 0.75).opacity, 0.5);
  assert.equal(evaluateClipAnimation(incoming, 1).opacity, 1);
});

test("Fade-through-black preview fades the outgoing layer to black", () => {
  const outgoing = {
    ...makeVideoClips()[0],
    transitionOutType: "fade-through-black",
    transitionOutDuration: 1
  };

  assert.equal(evaluateClipAnimation(outgoing, 3).opacity, 1);
  assert.equal(evaluateClipAnimation(outgoing, 3.25).opacity, 0.5);
  assert.equal(evaluateClipAnimation(outgoing, 3.5).opacity, 0);
});

test("Preview wipe masks reveal from all four requested directions", () => {
  const expectedInsets = {
    left: "inset(0% 50% 0% 0%)",
    right: "inset(0% 0% 0% 50%)",
    up: "inset(0% 0% 50% 0%)",
    down: "inset(50% 0% 0% 0%)"
  };

  for (const [direction, expected] of Object.entries(expectedInsets)) {
    const incoming = {
      ...makeVideoClips()[1],
      crossDissolveIn: 1,
      transitionInType: "wipe",
      transitionDirection: direction
    };

    assert.equal(
      evaluateClipAnimation(incoming, 0.5).clipPath,
      expected,
      `Wipe ${direction} should reveal the correct half of the frame`
    );
    assert.equal(
      evaluateClipAnimation(incoming, 1).clipPath,
      "inset(0% 0% 0% 0%)",
      `Wipe ${direction} should reveal the complete frame`
    );
  }
});

test("Nested fade and wipe envelopes are evaluated on the inherited parent clock", () => {
  const child = {
    ...makeVideoClips()[1],
    inheritedClipTransitions: [
      {
        offset: 0,
        duration: 1,
        type: "fade-through-black",
        edge: "in"
      }
    ]
  };

  assert.equal(evaluateClipAnimation(child, 0.5).opacity, 0);
  assert.equal(evaluateClipAnimation(child, 0.75).opacity, 0.5);
  assert.equal(evaluateClipAnimation(child, 1).opacity, 1);

  child.inheritedClipTransitions = [
    {
      offset: 0,
      duration: 1,
      type: "wipe",
      direction: "up",
      edge: "in"
    }
  ];
  assert.equal(
    evaluateClipAnimation(child, 0.5).clipPath,
    "inset(0% 0% 50% 0%)"
  );
});

test("Transition metadata survives project clip cloning", () => {
  const clips = transitions.applyCrossDissolveIn(makeVideoClips(), "incoming", 0.75);
  const cloned = cloneProjectClips(clips);
  const incoming = cloned.find(clip => clip.id === "incoming");

  assert.equal(incoming.crossDissolveIn, 0.75);
  assert.equal(incoming.crossDissolveSourceAdvance, 0.75);
});

test("Fade-through-black applies matching incoming and outgoing transition metadata", () => {
  const applied = transitions.applyClipTransitionIn(
    makeVideoClips(), "incoming", 0.75, "fade-through-black"
  );
  assert.ok(applied);

  const incoming = applied.find(clip => clip.id === "incoming");
  const outgoing = applied.find(clip => clip.id === "outgoing");

  assert.equal(incoming.transitionInType, "fade-through-black");
  assert.equal(incoming.crossDissolveIn, 0.75);
  assert.equal(outgoing.transitionOutType, "fade-through-black");
  assert.equal(outgoing.transitionOutDuration, 0.75);
});

test("Switching fade-through-black to a directional wipe clears outgoing fade metadata", () => {
  const fade = transitions.applyClipTransitionIn(
    makeVideoClips(), "incoming", 0.75, "fade-through-black"
  );
  const wipe = transitions.applyClipTransitionIn(
    fade, "incoming", 0.5, "wipe", "down"
  );
  assert.ok(wipe);

  const incoming = wipe.find(clip => clip.id === "incoming");
  const outgoing = wipe.find(clip => clip.id === "outgoing");

  assert.equal(incoming.transitionInType, "wipe");
  assert.equal(incoming.transitionDirection, "down");
  assert.equal(incoming.crossDissolveIn, 0.5);
  assert.equal(outgoing.transitionOutType, undefined);
  assert.equal(outgoing.transitionOutDuration, undefined);
});

test("Removing fade-through-black restores both clips and clears transition metadata", () => {
  const fade = transitions.applyClipTransitionIn(
    makeVideoClips(), "incoming", 0.75, "fade-through-black"
  );
  const removed = transitions.applyClipTransitionIn(
    fade, "incoming", 0, "fade-through-black"
  );
  assert.ok(removed);

  const incoming = removed.find(clip => clip.id === "incoming");
  const outgoing = removed.find(clip => clip.id === "outgoing");

  assert.equal(incoming.start, 5);
  assert.equal(incoming.sourceStart, 1);
  assert.equal(incoming.duration, 3);
  assert.equal(incoming.crossDissolveIn, undefined);
  assert.equal(incoming.transitionInType, undefined);
  assert.equal(incoming.transitionDirection, undefined);
  assert.equal(outgoing.transitionOutType, undefined);
  assert.equal(outgoing.transitionOutDuration, undefined);
});

test("Generic transition dragging preserves wipe style and direction", () => {
  const applied = transitions.applyClipTransitionIn(
    makeVideoClips(), "incoming", 0.75, "wipe", "right"
  );
  const resized = transitions.applyClipTransitionDrag(
    applied, "incoming", 0.75, -12, 48, 0.1, false, "wipe", "right"
  );
  assert.ok(resized);

  const incoming = resized.find(clip => clip.id === "incoming");
  assert.equal(incoming.crossDissolveIn, 1);
  assert.equal(incoming.transitionInType, "wipe");
  assert.equal(incoming.transitionDirection, "right");
});

test("Production handler applies fade-through-black to both sides of the cut", () => {
  const harness = makeHandlerHarness(makeVideoClips(), "video");
  harness.handler("incoming", 0.75, "fade-through-black");

  const incoming = harness.clipsRef.current.find(clip => clip.id === "incoming");
  const outgoing = harness.clipsRef.current.find(clip => clip.id === "outgoing");

  assert.equal(harness.commitCount, 1);
  assert.equal(incoming.transitionInType, "fade-through-black");
  assert.equal(outgoing.transitionOutType, "fade-through-black");
  assert.equal(outgoing.transitionOutDuration, 0.75);
});

test("Production handler can select a wipe direction before applying its duration", () => {
  const harness = makeHandlerHarness(makeVideoClips(), "video");
  harness.handler("incoming", 0, "wipe", "down");

  const incoming = harness.clipsRef.current.find(clip => clip.id === "incoming");
  assert.equal(harness.commitCount, 1);
  assert.equal(incoming.transitionInType, "wipe");
  assert.equal(incoming.transitionDirection, "down");
  assert.equal(incoming.crossDissolveIn, undefined);
});

test("Dragging the transition edge lengthens and shortens from the original edit", () => {
  const applied = transitions.applyCrossDissolveIn(
    makeVideoClips(),
    "incoming",
    0.75
  );

  const longer = transitions.applyCrossDissolveDrag(
    applied, "incoming", 0.75, -6
  );
  const longerIncoming = longer.find(clip => clip.id === "incoming");
  assert.ok(Math.abs(longerIncoming.crossDissolveIn - 0.875) < 0.000001);
  assert.ok(Math.abs(longerIncoming.start - 4.125) < 0.000001);
  assert.ok(Math.abs(longerIncoming.sourceStart - 0.125) < 0.000001);

  const shorter = transitions.applyCrossDissolveDrag(
    applied, "incoming", 0.75, 12
  );
  const shorterIncoming = shorter.find(clip => clip.id === "incoming");
  assert.equal(shorterIncoming.crossDissolveIn, 0.5);
  assert.equal(shorterIncoming.start, 4.5);
  assert.equal(shorterIncoming.sourceStart, 0.5);
});

test("Dragging clamps to available source handles and can remove a transition", () => {
  const applied = transitions.applyCrossDissolveIn(
    makeVideoClips(),
    "incoming",
    0.75
  );

  const clamped = transitions.applyCrossDissolveDrag(
    applied, "incoming", 0.75, -48
  );
  const clampedIncoming = clamped.find(clip => clip.id === "incoming");
  assert.equal(clampedIncoming.crossDissolveIn, 1);
  assert.equal(clampedIncoming.sourceStart, 0);

  const removed = transitions.applyCrossDissolveDrag(
    applied, "incoming", 0.75, 36
  );
  const restoredIncoming = removed.find(clip => clip.id === "incoming");
  assert.equal(restoredIncoming.crossDissolveIn, undefined);
  assert.equal(restoredIncoming.start, 5);
  assert.equal(restoredIncoming.sourceStart, 1);
  assert.equal(restoredIncoming.duration, 3);
});

test("Timeline exposes the draggable transition edge and dedicated gesture mode", () => {
  assert.ok(source.includes('data-transition-handle="true"'));
  assert.ok(source.includes('className="vs-clip-transition-handle"'));
  assert.ok(source.includes('target?.closest<HTMLElement>("[data-transition-handle]")'));
  assert.ok(source.includes('mode === "transition"'));
  assert.ok(source.includes("applyClipTransitionDrag("));
  assert.ok(source.includes('gesture.mode === "transition"'));
  assert.ok(source.includes("setClipCrossDissolve(clip.id, nextDuration)"));
  assert.ok(cssSource.includes("cursor: ew-resize"));
});

test("Inspector exposes the transition control and enables it for still images", () => {
  assert.ok(source.includes("<label>Transition type"));
  assert.ok(source.includes("<label>Wipe direction"));
  assert.ok(source.includes("<label>Transition duration (seconds)"));
  assert.ok(source.includes('value={selectedClip.transitionInType ?? "cross-dissolve"}'));
  assert.ok(source.includes('value={selectedClip.transitionDirection ?? "left"}'));
  assert.ok(source.includes("value={selectedClip.crossDissolveIn ?? 0}"));
  assert.ok(source.includes("onChange={event => setClipCrossDissolve("));

  const maximumLookups = source.match(/getCrossDissolveInMaxDuration\(/g) || [];
  const stillImageGuards = source.match(
    /selectedClipAsset\.kind === "image"/g
  ) || [];

  assert.equal(maximumLookups.length, 4);
  assert.equal(stillImageGuards.length, 2);
});

test("Preview JSX composites all active visual clips using evaluated opacity", () => {
  assert.ok(source.includes('className="vs-preview-composite"'));
  assert.ok(source.includes("activeVisualClips.map((clip, index) => {"));
  assert.ok(source.includes("opacity: animation.opacity"));
  assert.ok(source.includes("clipPath: animation.clipPath"));
});

console.log(`\n${passed}/${passed} video transition UI integration tests passed.`);
