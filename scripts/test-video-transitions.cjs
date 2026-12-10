#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const transitions = require("../src/video/transitions.ts");
const nesting = require("../src/video/nesting.ts");

let passed = 0;
function test(name, callback) {
  callback();
  passed++;
  console.log(`PASS ${passed}: ${name}`);
}

const left = {
  id: "left", start: 1, duration: 4, sourceStart: 0,
  track: 0, role: "visual"
};
const incoming = {
  id: "incoming", start: 5, duration: 3, sourceStart: 1,
  track: 0, role: "visual"
};
const original = [left, incoming];

test("Transition maximum respects incoming source handles and outgoing minimum duration", () => {
  assert.equal(
    transitions.getCrossDissolveInMaxDuration(original, "incoming"),
    1
  );
});

test("Applying a dissolve creates an overlap and preserves the original end and source out-point", () => {
  const result = transitions.applyCrossDissolveIn(original, "incoming", 0.75);
  assert.ok(result);
  const updated = result.find(clip => clip.id === "incoming");
  assert.equal(updated.start, 4.25);
  assert.equal(updated.sourceStart, 0.25);
  assert.equal(updated.duration, 3.75);
  assert.equal(updated.start + updated.duration, 8);
  assert.equal(updated.sourceStart + updated.duration, 4);
  assert.equal(updated.crossDissolveIn, 0.75);
  assert.deepEqual(result[0], left);
});

test("Changing transition duration is based on the original cut rather than accumulating offsets", () => {
  const first = transitions.applyCrossDissolveIn(original, "incoming", 0.75);
  const second = transitions.applyCrossDissolveIn(first, "incoming", 0.5);
  const updated = second.find(clip => clip.id === "incoming");
  assert.equal(updated.start, 4.5);
  assert.equal(updated.sourceStart, 0.5);
  assert.equal(updated.duration, 3.5);
  assert.equal(updated.start + updated.duration, 8);
});

test("Removing a dissolve restores the original clip geometry", () => {
  const first = transitions.applyCrossDissolveIn(original, "incoming", 0.75);
  const result = transitions.applyCrossDissolveIn(first, "incoming", 0);
  const restored = result.find(clip => clip.id === "incoming");
  assert.equal(restored.start, incoming.start);
  assert.equal(restored.sourceStart, incoming.sourceStart);
  assert.equal(restored.duration, incoming.duration);
  assert.equal(restored.crossDissolveIn, undefined);
});

test("Transition is rejected without enough source handle or across a third same-track clip", () => {
  const noHandle = original.map(clip =>
    clip.id === "incoming" ? { ...clip, sourceStart: 0 } : clip
  );
  assert.equal(transitions.getCrossDissolveInMaxDuration(noHandle, "incoming"), 0);
  assert.equal(transitions.applyCrossDissolveIn(noHandle, "incoming", 0.2), null);

  const third = {
    id: "third", start: 4.5, duration: 0.25,
    sourceStart: 0, track: 0, role: "visual"
  };
  assert.equal(
    transitions.getCrossDissolveInMaxDuration([left, third, incoming], "incoming"),
    0
  );
});

test("Audio clips and non-adjacent clips cannot receive visual dissolves", () => {
  const audio = { ...incoming, role: "audio" };
  assert.equal(
    transitions.getCrossDissolveInMaxDuration([left, audio], "incoming"),
    0
  );
  assert.equal(
    transitions.applyCrossDissolveIn([left, audio], "incoming", 0.5),
    null
  );
  assert.equal(
    transitions.getCrossDissolveInMaxDuration(
      [left, { ...incoming, start: 6 }],
      "incoming"
    ),
    0
  );
});

test("Still images can dissolve without consuming a negative source in-point", () => {
  const stillIncoming = { ...incoming, sourceStart: 0 };
  const stillClips = [left, stillIncoming];
  const maximum = transitions.getCrossDissolveInMaxDuration(
    stillClips, "incoming", 0.1, true
  );
  assert.equal(maximum, 3.9);

  const applied = transitions.applyCrossDissolveIn(
    stillClips, "incoming", 1, 0.1, true
  );
  const result = applied.find(clip => clip.id === "incoming");
  assert.equal(result.start, 4);
  assert.equal(result.sourceStart, 0);
  assert.equal(result.duration, 4);
  assert.equal(result.crossDissolveSourceAdvance, 0);

  const restored = transitions.applyCrossDissolveIn(applied, "incoming", 0);
  const original = restored.find(clip => clip.id === "incoming");
  assert.equal(original.start, stillIncoming.start);
  assert.equal(original.sourceStart, 0);
  assert.equal(original.duration, stillIncoming.duration);
});

test("An existing dissolve remains removable after its outgoing clip is deleted", () => {
  const applied = transitions.applyCrossDissolveIn(original, "incoming", 0.75);
  const onlyIncoming = [applied.find(clip => clip.id === "incoming")];
  const restored = transitions.applyCrossDissolveIn(onlyIncoming, "incoming", 0);
  assert.equal(restored[0].start, incoming.start);
  assert.equal(restored[0].sourceStart, incoming.sourceStart);
  assert.equal(restored[0].duration, incoming.duration);
  assert.equal(restored[0].crossDissolveIn, undefined);
});

test("Nested parent clip effects are inherited by flattened child clips", () => {
  const parent = {
    id: "parent-effects",
    assetId: "nested",
    nestedSequenceId: "sequence",
    start: 4,
    duration: 2,
    sourceStart: 0,
    track: 0,
    volume: 1,
    includeAudio: true,
    effects: { brightness: -100, contrast: 100, saturation: 100, blur: 0 }
  };
  const child = {
    id: "child",
    assetId: "image",
    start: 0,
    duration: 2,
    sourceStart: 0,
    track: 0,
    volume: 1,
    includeAudio: false
  };
  const flattened = nesting.flattenNestedTimelineClips(
    [parent],
    [{ id: 0, name: "Visual", kind: "visual" }],
    [{
      id: "sequence",
      name: "Nested",
      duration: 2,
      clips: [child],
      tracks: [{ id: 0, name: "Visual", kind: "visual" }]
    }]
  );

  assert.equal(flattened.length, 1);
  assert.deepEqual(flattened[0].inheritedEffects, [parent.effects]);
});

test("Nested animated parent effects inherit on the child-local clock without duplication", () => {
  const effects = {
    brightness: 5, contrast: 110, saturation: 90, blur: 0,
    exposure: 0, temperature: 0, tint: 0
  };
  const keyframes = [
    {
      id: "parent-effect-a", time: 0,
      brightness: 5, contrast: 110, saturation: 90, blur: 0
    },
    {
      id: "parent-effect-b", time: 1,
      brightness: -80, contrast: 100, saturation: 100, blur: 6,
      easing: "ease-in"
    }
  ];
  const parent = {
    id: "animated-parent", assetId: "nested",
    nestedSequenceId: "animated-sequence",
    start: 4, duration: 2, sourceStart: 0, track: 0,
    volume: 1, includeAudio: true, effects,
    effectKeyframes: keyframes
  };
  const child = {
    id: "animated-child", assetId: "image",
    start: 0.25, duration: 1.5, sourceStart: 0,
    track: 0, volume: 1, includeAudio: false
  };
  const flattened = nesting.flattenNestedTimelineClips(
    [parent],
    [{ id: 0, name: "Visual", kind: "visual" }],
    [{
      id: "animated-sequence", name: "Animated",
      duration: 2, clips: [child],
      tracks: [{ id: 0, name: "Visual", kind: "visual" }]
    }]
  );

  assert.equal(flattened.length, 1);
  assert.equal(flattened[0].inheritedEffects, undefined);
  assert.equal(flattened[0].inheritedEffectAnimations.length, 1);
  assert.equal(flattened[0].inheritedEffectAnimations[0].offset, 0.25);
  assert.deepEqual(flattened[0].inheritedEffectAnimations[0].effects, effects);
  assert.deepEqual(flattened[0].inheritedEffectAnimations[0].keyframes, keyframes);
});

test("Nested sequence cloning deep-copies direct and inherited effect keyframes", () => {
  const directFrames = [
    { id: "direct-a", time: 0, brightness: 0, contrast: 100, saturation: 100, blur: 0 }
  ];
  const inheritedFrames = [
    { id: "inherited-a", time: 0, brightness: 10, contrast: 100, saturation: 100, blur: 2 }
  ];
  const source = [{
    id: "clone-sequence",
    name: "Clone",
    duration: 2,
    tracks: [],
    clips: [{
      id: "clone-clip",
      effects: { brightness: 10, contrast: 100, saturation: 100, blur: 2 },
      effectKeyframes: directFrames,
      inheritedEffectAnimations: [{
        offset: 0.5,
        effects: { brightness: 10, contrast: 100, saturation: 100, blur: 2 },
        keyframes: inheritedFrames
      }]
    }]
  }];

  const cloned = nesting.cloneNestedSequences(source);
  const clip = cloned[0].clips[0];

  assert.deepEqual(clip.effectKeyframes, directFrames);
  assert.deepEqual(clip.inheritedEffectAnimations[0].keyframes, inheritedFrames);
  assert.notEqual(clip.effectKeyframes[0], directFrames[0]);
  assert.notEqual(
    clip.inheritedEffectAnimations[0],
    source[0].clips[0].inheritedEffectAnimations[0]
  );
  assert.notEqual(
    clip.inheritedEffectAnimations[0].keyframes[0],
    inheritedFrames[0]
  );

  clip.effectKeyframes[0].brightness = -100;
  clip.inheritedEffectAnimations[0].keyframes[0].blur = 9;
  assert.equal(directFrames[0].brightness, 0);
  assert.equal(inheritedFrames[0].blur, 2);
});

test("Nested parent dissolve envelopes are inherited by flattened child clips", () => {
  const parent = {
    id: "parent", assetId: "nested", nestedSequenceId: "sequence",
    start: 4, duration: 2, sourceStart: 0, track: 0,
    volume: 1, includeAudio: true, crossDissolveIn: 0.5
  };
  const child = {
    id: "child", assetId: "image", start: 0, duration: 2,
    sourceStart: 0, track: 0, volume: 1, includeAudio: false
  };
  const flattened = nesting.flattenNestedTimelineClips(
    [parent],
    [{ id: 0, name: "Visual", kind: "visual" }],
    [{
      id: "sequence", name: "Nested", duration: 2,
      clips: [child],
      tracks: [{ id: 0, name: "Visual", kind: "visual" }]
    }]
  );
  assert.equal(flattened.length, 1);
  assert.deepEqual(flattened[0].inheritedCrossDissolves, [
    { offset: 0, duration: 0.5 }
  ]);
});

test("Nested parent fade-through-black is inherited by flattened child clips", () => {
  const parent = {
    id: "parent-fade",
    assetId: "nested",
    nestedSequenceId: "sequence",
    start: 4,
    duration: 2,
    sourceStart: 0,
    track: 0,
    volume: 1,
    includeAudio: true,
    crossDissolveIn: 0.5,
    transitionInType: "fade-through-black"
  };
  const child = {
    id: "child",
    assetId: "image",
    start: 0,
    duration: 2,
    sourceStart: 0,
    track: 0,
    volume: 1,
    includeAudio: false
  };
  const flattened = nesting.flattenNestedTimelineClips(
    [parent],
    [{ id: 0, name: "Visual", kind: "visual" }],
    [{
      id: "sequence",
      name: "Nested",
      duration: 2,
      clips: [child],
      tracks: [{ id: 0, name: "Visual", kind: "visual" }]
    }]
  );

  assert.equal(flattened.length, 1);
  const layer = flattened[0].inheritedClipTransitions[0];
  assert.equal(layer.offset, 0);
  assert.equal(layer.duration, 0.5);
  assert.equal(layer.type, "fade-through-black");
  assert.equal(layer.edge, "in");
});

test("Nested parent directional wipe is inherited with its direction", () => {
  const parent = {
    id: "parent-wipe",
    assetId: "nested",
    nestedSequenceId: "sequence",
    start: 4,
    duration: 2,
    sourceStart: 0,
    track: 0,
    volume: 1,
    includeAudio: true,
    crossDissolveIn: 0.5,
    transitionInType: "wipe",
    transitionDirection: "right"
  };
  const child = {
    id: "child",
    assetId: "image",
    start: 0,
    duration: 2,
    sourceStart: 0,
    track: 0,
    volume: 1,
    includeAudio: false
  };
  const flattened = nesting.flattenNestedTimelineClips(
    [parent],
    [{ id: 0, name: "Visual", kind: "visual" }],
    [{
      id: "sequence",
      name: "Nested",
      duration: 2,
      clips: [child],
      tracks: [{ id: 0, name: "Visual", kind: "visual" }]
    }]
  );

  assert.equal(flattened.length, 1);
  const layer = flattened[0].inheritedClipTransitions[0];
  assert.equal(layer.offset, 0);
  assert.equal(layer.duration, 0.5);
  assert.equal(layer.type, "wipe");
  assert.equal(layer.direction, "right");
  assert.equal(layer.edge, "in");
});

test("Nested parent fade-through-black out transition is inherited on its outgoing edge", () => {
  const parent = {
    id: "parent-fade-out",
    assetId: "nested",
    nestedSequenceId: "sequence",
    start: 4,
    duration: 2,
    sourceStart: 0,
    track: 0,
    volume: 1,
    includeAudio: true,
    transitionOutType: "fade-through-black",
    transitionOutDuration: 0.5
  };
  const child = {
    id: "child",
    assetId: "image",
    start: 0,
    duration: 2,
    sourceStart: 0,
    track: 0,
    volume: 1,
    includeAudio: false
  };
  const flattened = nesting.flattenNestedTimelineClips(
    [parent],
    [{ id: 0, name: "Visual", kind: "visual" }],
    [{
      id: "sequence",
      name: "Nested",
      duration: 2,
      clips: [child],
      tracks: [{ id: 0, name: "Visual", kind: "visual" }]
    }]
  );

  assert.equal(flattened.length, 1);
  const layer = flattened[0].inheritedClipTransitions[0];
  assert.equal(layer.offset, -1.5);
  assert.equal(layer.duration, 0.5);
  assert.equal(layer.type, "fade-through-black");
  assert.equal(layer.edge, "out");
});

console.log(`\n${passed}/${passed} video transition tests passed.`);
