const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

const source = fs.readFileSync("src/animation/rigs.ts", "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022
  }
}).outputText;

const instance = { exports: {} };
new Function("module", "exports", compiled)(instance, instance.exports);

const {
  createRigLibrary,
  createCharacterRig,
  createRigBone,
  createRigPoseKeyframe,
  createRigBinding,
  createTwoBoneIKConstraint,
  createRigIKTargetKeyframe,
  setRigIKTargetKeyframe,
  removeRigIKTargetKeyframe,
  evaluateRigIKTarget,
  addRigBone,
  setRigBoneMirrorPairs,
  setRigKeyframe,
  removeRigKeyframe,
  addRigBinding,
  addTwoBoneIKConstraint,
  updateTwoBoneIKConstraint,
  removeTwoBoneIKConstraint,
  normalizeRigLibrary,
  evaluateRig,
  evaluateRigBindingTransform,
  solveTwoBoneIK,
  evaluateRigRestPose,
  evaluateRigBindingDelta,
  evaluateRigBindings,
  suggestRigBoneMap,
  evaluateRigFacialPose,
  setRigFacialSetup,
  createDefaultRigFacialSetup
} = instance.exports;

let passed = 0;
const failures = [];

function test(name, callback) {
  try {
    callback();
    passed++;
    console.log(`PASS ${passed}: ${name}`);
  } catch (error) {
    failures.push({ name, error });
    console.error(`FAIL: ${name}`);
    console.error(error);
  }
}

function makeChain() {
  let rig = createCharacterRig("hero", "Hero");

  rig = addRigBone(
    rig,
    createRigBone("upper", "Upper arm", null, 100, 100, 100, 0)
  );
  rig = addRigBone(
    rig,
    createRigBone("lower", "Forearm", "upper", 0, 0, 80, 0)
  );
  rig = addRigBone(
    rig,
    createRigBone("hand", "Hand", "lower", 0, 0, 25, 0)
  );

  return rig;
}


test("New rigs receive independent default facial setups", () => {
  const first = createCharacterRig("face-a");
  const second = createCharacterRig("face-b");
  assert.ok(first.facialSetup);
  assert.equal(first.facialSetup.characterSheetId, null);
  assert.equal(first.facialSetup.rightEye.width, 160);
  assert.equal(first.facialSetup.mouth.width, 200);
  assert.notEqual(first.facialSetup.leftEye, second.facialSetup.leftEye);
});

test("Facial setup can reference reusable eye and mouth assets", () => {
  const rig = createCharacterRig("face-setup");
  const defaults = createDefaultRigFacialSetup();
  const updated = setRigFacialSetup(rig, {
    ...defaults,
    characterSheetId: "hero-sheet",
    leftEye: { ...defaults.leftEye, assetId: "eye-left", x: 410 },
    rightEye: { ...defaults.rightEye, assetId: "eye-right" },
    mouth: { ...defaults.mouth, assetId: "mouth-neutral" }
  });
  assert.equal(updated.facialSetup.characterSheetId, "hero-sheet");
  assert.equal(updated.facialSetup.leftEye.assetId, "eye-left");
  assert.equal(updated.facialSetup.leftEye.x, 410);
  assert.equal(updated.facialSetup.rightEye.assetId, "eye-right");
  assert.equal(updated.facialSetup.mouth.assetId, "mouth-neutral");
  assert.equal(rig.facialSetup.leftEye.assetId, null);
});

test("Facial channels interpolate and viseme swaps hold until the next key", () => {
  let rig = createCharacterRig("face-animated");
  rig = setRigKeyframe(rig, createRigPoseKeyframe("face-start", 0, [], "linear", {
    leftEyeOpen: 1, rightEyeOpen: 1, mouthOpen: 0, smile: 0,
    mouthAssetId: "mouth-neutral"
  }));
  rig = setRigKeyframe(rig, createRigPoseKeyframe("face-end", 2, [], "linear", {
    leftEyeOpen: 0, rightEyeOpen: 0.5, mouthOpen: 1, smile: 1,
    mouthAssetId: "viseme-open"
  }));

  const middle = evaluateRigFacialPose(rig, 1);
  assert.ok(Math.abs(middle.leftEyeOpen - 0.5) < 0.0001);
  assert.ok(Math.abs(middle.rightEyeOpen - 0.75) < 0.0001);
  assert.ok(Math.abs(middle.mouthOpen - 0.5) < 0.0001);
  assert.ok(Math.abs(middle.smile - 0.5) < 0.0001);
  assert.equal(middle.mouthAssetId, "mouth-neutral");
  assert.equal(evaluateRigFacialPose(rig, 2).mouthAssetId, "viseme-open");
});

test("Bone-only updates preserve facial channels at an occupied keyframe", () => {
  let rig = createCharacterRig("face-preserve");
  rig = setRigKeyframe(rig, createRigPoseKeyframe("face-key", 1, [], "linear", {
    leftEyeOpen: 0.4, rightEyeOpen: 0.8, mouthOpen: 0.6, smile: 0.3,
    mouthAssetId: "viseme-smile"
  }));

  const edited = setRigKeyframe(
    rig,
    createRigPoseKeyframe("replacement", 1, [])
  );
  const facial = evaluateRigFacialPose(edited, 1);
  assert.equal(facial.leftEyeOpen, 0.4);
  assert.equal(facial.rightEyeOpen, 0.8);
  assert.equal(facial.mouthOpen, 0.6);
  assert.equal(facial.smile, 0.3);
  assert.equal(facial.mouthAssetId, "viseme-smile");
});

test("Facial setup and keyframes clamp unsafe values during normalization", () => {
  const normalized = normalizeRigLibrary({
    version: 1,
    rigs: [{
      id: "facial-normalize",
      bones: [],
      bindings: [],
      constraints: [],
      keyframes: [{
        id: "face-key",
        time: 0,
        easing: "linear",
        bones: [],
        facial: {
          leftEyeOpen: 5, rightEyeOpen: -2, mouthOpen: 4, smile: 9,
          mouthAssetId: "mouth-open"
        }
      }],
      facialSetup: {
        characterSheetId: "sheet-id",
        leftEye: {
          assetId: "eye-id",
          x: 999999, y: -999999, width: -50, height: 10000
        }
      }
    }]
  }, [], [], 4);

  const rig = normalized.rigs[0];
  assert.equal(rig.facialSetup.characterSheetId, "sheet-id");
  assert.equal(rig.facialSetup.leftEye.assetId, "eye-id");
  assert.equal(rig.facialSetup.leftEye.x, 10000);
  assert.equal(rig.facialSetup.leftEye.y, -10000);
  assert.equal(rig.facialSetup.leftEye.width, 1);
  assert.equal(rig.facialSetup.leftEye.height, 8192);

  const facial = evaluateRigFacialPose(rig, 0);
  assert.equal(facial.leftEyeOpen, 1);
  assert.equal(facial.rightEyeOpen, 0);
  assert.equal(facial.mouthOpen, 1);
  assert.equal(facial.smile, 1);
  assert.equal(facial.mouthAssetId, "mouth-open");
});

test("Legacy rigs without facial metadata load with neutral defaults", () => {
  const legacy = normalizeRigLibrary({
    version: 1,
    rigs: [{
      id: "legacy-face", bones: [], bindings: [], constraints: [], keyframes: []
    }]
  });
  assert.equal(legacy.rigs.length, 1);
  assert.equal(legacy.rigs[0].facialSetup.characterSheetId, null);
  assert.deepEqual(evaluateRigFacialPose(legacy.rigs[0], 0), {
    leftEyeOpen: 1,
    rightEyeOpen: 1,
    mouthOpen: 0,
    smile: 0,
    mouthAssetId: null
  });
});

test("A new rig library is versioned and empty", () => {
  assert.deepEqual(createRigLibrary(), { version: 1, rigs: [] });
});

test("A new character rig starts with independent empty collections", () => {
  const a = createCharacterRig("a");
  const b = createCharacterRig("b");

  assert.equal(a.name, "Character Rig");
  assert.deepEqual(a.bones, []);
  assert.deepEqual(a.bindings, []);
  assert.deepEqual(a.keyframes, []);
  assert.deepEqual(a.constraints, []);
  assert.notEqual(a.bones, b.bones);
});

test("Bone insertion is immutable and supports parent-child hierarchies", () => {
  const rig = createCharacterRig("hero");
  const root = addRigBone(
    rig,
    createRigBone("root", "Torso", null, 200, 150, 100, 0)
  );
  const child = addRigBone(
    root,
    createRigBone("arm", "Arm", "root", 0, 0, 70, 20)
  );

  assert.equal(rig.bones.length, 0);
  assert.equal(root.bones.length, 1);
  assert.equal(child.bones.length, 2);
  assert.equal(child.bones[1].parentId, "root");
});

test("Bone insertion rejects duplicate IDs and missing parents", () => {
  let rig = createCharacterRig("hero");
  rig = addRigBone(rig, createRigBone("root", "Root"));

  assert.equal(
    addRigBone(rig, createRigBone("root", "Duplicate")),
    rig
  );
  assert.equal(
    addRigBone(rig, createRigBone("orphan", "Orphan", "missing")),
    rig
  );
});

test("Rig keyframes are inserted immutably and sorted by time", () => {
  const rig = makeChain();
  const late = createRigPoseKeyframe("late", 2, [
    { boneId: "upper", rotation: 60, lengthScale: 1 }
  ]);
  const early = createRigPoseKeyframe("early", 0, [
    { boneId: "upper", rotation: 0, lengthScale: 1 }
  ]);

  const withLate = setRigKeyframe(rig, late);
  const result = setRigKeyframe(withLate, early);

  assert.equal(rig.keyframes.length, 0);
  assert.deepEqual(result.keyframes.map(frame => frame.id), ["early", "late"]);
});

test("Setting a keyframe at an occupied time replaces that pose", () => {
  let rig = makeChain();
  rig = setRigKeyframe(rig, createRigPoseKeyframe("first", 1, [
    { boneId: "upper", rotation: 25, lengthScale: 1 }
  ]));
  const updated = setRigKeyframe(rig, createRigPoseKeyframe("replacement", 1, [
    { boneId: "upper", rotation: 70, lengthScale: 1.2 }
  ]));

  assert.equal(updated.keyframes.length, 1);
  assert.equal(updated.keyframes[0].id, "replacement");
  assert.equal(updated.keyframes[0].bones[0].rotation, 70);
  assert.equal(rig.keyframes[0].id, "first");
});

test("Hierarchy evaluation places child bones at parent endpoints", () => {
  const rig = makeChain();
  const transforms = evaluateRig(rig, 0);

  assert.equal(transforms.length, 3);
  assert.deepEqual(
    [transforms[0].startX, transforms[0].startY,
      transforms[0].endX, transforms[0].endY],
    [100, 100, 200, 100]
  );
  assert.deepEqual(
    [transforms[1].startX, transforms[1].startY,
      transforms[1].endX, transforms[1].endY],
    [200, 100, 280, 100]
  );
});

test("Parent rotation rotates child offsets and world orientation", () => {
  let rig = createCharacterRig("hero");
  rig = addRigBone(
    rig,
    createRigBone("root", "Root", null, 100, 100, 100, 90)
  );
  rig = addRigBone(
    rig,
    createRigBone("child", "Child", "root", 10, 0, 50, 0)
  );

  const [root, child] = evaluateRig(rig, 0);

  assert.ok(Math.abs(root.endX - 100) < 0.0001);
  assert.ok(Math.abs(root.endY - 200) < 0.0001);
  assert.ok(Math.abs(child.startX - 100) < 0.0001);
  assert.ok(Math.abs(child.startY - 210) < 0.0001);
  assert.ok(Math.abs(child.rotation - 90) < 0.0001);
});

test("Pose keyframes interpolate bone rotation and length scale", () => {
  let rig = createCharacterRig("hero");
  rig = addRigBone(
    rig,
    createRigBone("root", "Root", null, 0, 0, 100, 0)
  );
  rig = setRigKeyframe(rig, createRigPoseKeyframe("a", 0, [
    { boneId: "root", rotation: 0, lengthScale: 1 }
  ]));
  rig = setRigKeyframe(rig, createRigPoseKeyframe("b", 2, [
    { boneId: "root", rotation: 90, lengthScale: 2 }
  ]));

  const [middle] = evaluateRig(rig, 1);

  assert.ok(Math.abs(middle.rotation - 45) < 0.0001);
  assert.ok(Math.abs(middle.length - 150) < 0.0001);
});

test("Rig pose offsets default to zero for new and legacy keyframes", () => {
  const created = createRigPoseKeyframe("new-pose", 0, [
    { boneId: "root", rotation: 0, lengthScale: 1 }
  ]);
  assert.equal(created.bones[0].x, 0);
  assert.equal(created.bones[0].y, 0);

  let rig = createCharacterRig("legacy");
  rig = addRigBone(
    rig,
    createRigBone("root", "Root", null, 0, 0, 100, 0)
  );
  rig = setRigKeyframe(rig, {
    id: "legacy-pose",
    time: 0,
    easing: "linear",
    bones: [{ boneId: "root", rotation: 0, lengthScale: 1 }]
  });

  assert.equal(rig.keyframes[0].bones[0].x, 0);
  assert.equal(rig.keyframes[0].bones[0].y, 0);
  const [legacyTransform] = evaluateRig(rig, 0);
  assert.equal(legacyTransform.startX, 0);
  assert.equal(legacyTransform.startY, 0);
});

test("Rig pose local X/Y offsets interpolate between keyframes", () => {
  let rig = createCharacterRig("translation");
  rig = addRigBone(
    rig,
    createRigBone("root", "Root", null, 0, 0, 100, 0)
  );
  rig = setRigKeyframe(rig, createRigPoseKeyframe("a", 0, [
    { boneId: "root", rotation: 0, lengthScale: 1, x: 0, y: 0 }
  ]));
  rig = setRigKeyframe(rig, createRigPoseKeyframe("b", 2, [
    { boneId: "root", rotation: 0, lengthScale: 1, x: 40, y: -20 }
  ]));

  const [middle] = evaluateRig(rig, 1);
  assert.ok(Math.abs(middle.startX - 20) < 0.0001);
  assert.ok(Math.abs(middle.startY + 10) < 0.0001);
});

test("Root pose translation moves the complete bone hierarchy", () => {
  let rig = createCharacterRig("root-motion");
  rig = addRigBone(
    rig,
    createRigBone("root", "Root", null, 10, 20, 100, 0)
  );
  rig = addRigBone(
    rig,
    createRigBone("child", "Child", "root", 0, 10, 50, 0)
  );
  rig = setRigKeyframe(rig, createRigPoseKeyframe("move", 0, [
    { boneId: "root", rotation: 0, lengthScale: 1, x: 30, y: 40 }
  ]));

  const transforms = new Map(
    evaluateRig(rig, 0).map(transform => [transform.boneId, transform])
  );
  const root = transforms.get("root");
  const child = transforms.get("child");

  assert.ok(Math.abs(root.startX - 40) < 0.0001);
  assert.ok(Math.abs(root.startY - 60) < 0.0001);
  assert.ok(Math.abs(child.startX - 140) < 0.0001);
  assert.ok(Math.abs(child.startY - 70) < 0.0001);
});

test("Child pose translation is applied in the rotated parent-local space", () => {
  let rig = createCharacterRig("child-motion");
  rig = addRigBone(
    rig,
    createRigBone("root", "Root", null, 0, 0, 100, 90)
  );
  rig = addRigBone(
    rig,
    createRigBone("child", "Child", "root", 0, 0, 50, 0)
  );
  rig = setRigKeyframe(rig, createRigPoseKeyframe("move-child", 0, [
    { boneId: "child", rotation: 0, lengthScale: 1, x: 10, y: 5 }
  ]));

  const child = evaluateRig(rig, 0).find(
    transform => transform.boneId === "child"
  );

  assert.ok(Math.abs(child.startX + 5) < 0.0001);
  assert.ok(Math.abs(child.startY - 110) < 0.0001);
});

test("Rig pose scale and pivot default safely for legacy keyframes", () => {
  const created = createRigPoseKeyframe("new-pose", 0, [
    { boneId: "root", rotation: 0, lengthScale: 1 }
  ]);
  assert.equal(created.bones[0].scaleX, 1);
  assert.equal(created.bones[0].scaleY, 1);
  assert.equal(created.bones[0].pivotX, 0);
  assert.equal(created.bones[0].pivotY, 0);

  let rig = createCharacterRig("legacy");
  rig = addRigBone(
    rig,
    createRigBone("root", "Root", null, 0, 0, 100, 0)
  );
  rig = setRigKeyframe(rig, {
    id: "legacy-pose",
    time: 0,
    easing: "linear",
    bones: [{ boneId: "root", rotation: 0, lengthScale: 1 }]
  });

  const pose = rig.keyframes[0].bones[0];
  assert.equal(pose.scaleX, 1);
  assert.equal(pose.scaleY, 1);
  assert.equal(pose.pivotX, 0);
  assert.equal(pose.pivotY, 0);

  const [transform] = evaluateRig(rig, 0);
  assert.equal(transform.poseScaleX, 1);
  assert.equal(transform.poseScaleY, 1);
  assert.equal(transform.posePivotX, 0);
  assert.equal(transform.posePivotY, 0);
});

test("Rig pose scale and pivot values interpolate independently", () => {
  let rig = createCharacterRig("interpolation");
  rig = addRigBone(
    rig,
    createRigBone("root", "Root", null, 0, 0, 100, 0)
  );
  rig = setRigKeyframe(rig, createRigPoseKeyframe("a", 0, [
    {
      boneId: "root", rotation: 0, lengthScale: 1,
      scaleX: 1, scaleY: 1, pivotX: 0, pivotY: 10
    }
  ]));
  rig = setRigKeyframe(rig, createRigPoseKeyframe("b", 2, [
    {
      boneId: "root", rotation: 0, lengthScale: 1,
      scaleX: 3, scaleY: 5, pivotX: 20, pivotY: -10
    }
  ]));

  const [middle] = evaluateRig(rig, 1);
  assert.equal(middle.poseScaleX, 2);
  assert.equal(middle.poseScaleY, 3);
  assert.equal(middle.posePivotX, 10);
  assert.equal(middle.posePivotY, 0);
});

test("Bone scale X/Y propagate through segment length and child offsets", () => {
  let rig = createCharacterRig("scaled-chain");
  rig = addRigBone(
    rig,
    createRigBone("root", "Root", null, 0, 0, 100, 0)
  );
  rig = addRigBone(
    rig,
    createRigBone("child", "Child", "root", 10, 20, 50, 0)
  );
  rig = setRigKeyframe(rig, createRigPoseKeyframe("scaled", 0, [
    {
      boneId: "root", rotation: 0, lengthScale: 1,
      scaleX: 2, scaleY: 3
    }
  ]));

  const transforms = new Map(
    evaluateRig(rig, 0).map(transform => [transform.boneId, transform])
  );
  const root = transforms.get("root");
  const child = transforms.get("child");

  assert.ok(Math.abs(root.length - 200) < 0.0001);
  assert.ok(Math.abs(child.startX - 220) < 0.0001);
  assert.ok(Math.abs(child.startY - 60) < 0.0001);
  assert.ok(Math.abs(child.length - 100) < 0.0001);
});

test("Animated bone pivot stays fixed while its segment rotates", () => {
  let rig = createCharacterRig("pivot");
  rig = addRigBone(
    rig,
    createRigBone("root", "Root", null, 0, 0, 100, 0)
  );
  rig = setRigKeyframe(rig, createRigPoseKeyframe("pivot-turn", 0, [
    {
      boneId: "root", rotation: 90, lengthScale: 1,
      scaleX: 1, scaleY: 1, pivotX: 20, pivotY: 0
    }
  ]));

  const [root] = evaluateRig(rig, 0);
  assert.ok(Math.abs(root.worldPivotX - 20) < 0.0001);
  assert.ok(Math.abs(root.worldPivotY) < 0.0001);
  assert.ok(Math.abs(root.startX - 20) < 0.0001);
  assert.ok(Math.abs(root.startY + 20) < 0.0001);
  assert.ok(Math.abs(root.endX - 20) < 0.0001);
  assert.ok(Math.abs(root.endY - 80) < 0.0001);
});

test("Rig binding deltas preserve independent X/Y scale", () => {
  let rig = createCharacterRig("binding-scale");
  rig = addRigBone(
    rig,
    createRigBone("root", "Root", null, 0, 0, 100, 0)
  );
  rig = setRigKeyframe(rig, createRigPoseKeyframe("scale", 0, [
    {
      boneId: "root", rotation: 0, lengthScale: 1,
      scaleX: 2, scaleY: 3
    }
  ]));

  const binding = createRigBinding(
    "art-binding", "root", "object", "art", 30, 10
  );
  const [restBone] = evaluateRigRestPose(rig);
  const [posedBone] = evaluateRig(rig, 0);
  const delta = evaluateRigBindingDelta(binding, restBone, posedBone);

  assert.ok(delta);
  assert.ok(Math.abs(delta.x - 60) < 0.0001);
  assert.ok(Math.abs(delta.y - 30) < 0.0001);
  assert.ok(Math.abs(delta.a - 2) < 0.0001);
  assert.ok(Math.abs(delta.b) < 0.0001);
  assert.ok(Math.abs(delta.c) < 0.0001);
  assert.ok(Math.abs(delta.d - 3) < 0.0001);
  assert.ok(Math.abs(delta.scaleX - 2) < 0.0001);
  assert.ok(Math.abs(delta.scaleY - 3) < 0.0001);
});

test("Rig poses hold the first and final keyframes outside their range", () => {
  let rig = createCharacterRig("hero");
  rig = addRigBone(rig, createRigBone("root", "Root", null, 0, 0, 100, 0));
  rig = setRigKeyframe(rig, createRigPoseKeyframe("a", 1, [
    { boneId: "root", rotation: 20, lengthScale: 1 }
  ]));
  rig = setRigKeyframe(rig, createRigPoseKeyframe("b", 2, [
    { boneId: "root", rotation: 80, lengthScale: 1 }
  ]));

  assert.equal(evaluateRig(rig, 0)[0].rotation, 20);
  assert.equal(evaluateRig(rig, 3)[0].rotation, 80);
});

test("Hold easing keeps the outgoing rig pose until the next keyframe", () => {
  let rig = createCharacterRig("hero");
  rig = addRigBone(rig, createRigBone("root", "Root", null, 0, 0, 100, 0));
  rig = setRigKeyframe(rig, createRigPoseKeyframe("a", 0, [
    { boneId: "root", rotation: 15, lengthScale: 1 }
  ], "hold"));
  rig = setRigKeyframe(rig, createRigPoseKeyframe("b", 1, [
    { boneId: "root", rotation: 90, lengthScale: 1 }
  ]));

  assert.equal(evaluateRig(rig, 0.75)[0].rotation, 15);
  assert.equal(evaluateRig(rig, 1)[0].rotation, 90);
});

test("Object and cel bindings resolve to a bone attachment transform", () => {
  const rig = makeChain();
  const binding = createRigBinding(
    "binding",
    "upper",
    "object",
    "object-1",
    10,
    5,
    15,
    1.5
  );
  const bone = evaluateRig(rig, 0)[0];
  const result = evaluateRigBindingTransform(binding, bone);

  assert.ok(result);
  assert.equal(result.x, 110);
  assert.equal(result.y, 105);
  assert.equal(result.rotation, 15);
  assert.ok(Math.abs(result.scale - 1.5) < 1e-8);
  assert.ok(Math.abs(result.scaleX - 1.5) < 1e-8);
  assert.ok(Math.abs(result.scaleY - 1.5) < 1e-8);
  assert.ok(Math.abs(result.a - 1.5 * Math.cos(Math.PI / 12)) < 1e-8);
  assert.ok(Math.abs(result.b - 1.5 * Math.sin(Math.PI / 12)) < 1e-8);
  assert.ok(Math.abs(result.c + 1.5 * Math.sin(Math.PI / 12)) < 1e-8);
  assert.ok(Math.abs(result.d - 1.5 * Math.cos(Math.PI / 12)) < 1e-8);
  assert.equal(
    evaluateRigBindingTransform(
      { ...binding, boneId: "different" },
      bone
    ),
    null
  );
});

test("Binding insertion rejects missing bones and duplicate targets", () => {
  const rig = makeChain();
  const first = createRigBinding("b1", "upper", "object", "object-1");
  const added = addRigBinding(rig, first);

  assert.equal(added.bindings.length, 1);
  assert.equal(
    addRigBinding(added, createRigBinding(
      "b2", "lower", "object", "object-1"
    )),
    added
  );
  assert.equal(
    addRigBinding(rig, createRigBinding(
      "b3", "missing", "object", "object-2"
    )),
    rig
  );
});

test("Normalization retains valid rigs, keyframes, bindings and IK chains", () => {
  const rig = makeChain();
  const keyed = setRigKeyframe(rig, createRigPoseKeyframe("pose", 1, [
    { boneId: "upper", rotation: 30, lengthScale: 1.1 }
  ]));
  const bound = addRigBinding(
    keyed,
    createRigBinding("binding", "upper", "object", "object-1")
  );
  const constrained = addTwoBoneIKConstraint(
    bound,
    createTwoBoneIKConstraint(
      "ik", "upper", "lower", "hand", 240, 160
    )
  );

  const normalized = normalizeRigLibrary({
    version: 1,
    rigs: [constrained]
  }, ["object-1"], ["drawing-1"], 4);

  assert.equal(normalized.rigs.length, 1);
  assert.equal(normalized.rigs[0].bones.length, 3);
  assert.equal(normalized.rigs[0].keyframes.length, 1);
  assert.equal(normalized.rigs[0].bindings.length, 1);
  assert.equal(normalized.rigs[0].constraints.length, 1);
});

test("Normalization removes bindings to deleted objects and drawings", () => {
  const rig = makeChain();
  const withBindings = {
    ...rig,
    bindings: [
      createRigBinding("object", "upper", "object", "missing-object"),
      createRigBinding("drawing", "lower", "cel-drawing", "missing-drawing")
    ]
  };

  const normalized = normalizeRigLibrary({
    version: 1,
    rigs: [withBindings]
  }, [], [], 4);

  assert.deepEqual(normalized.rigs[0].bindings, []);
});

test("Two-bone constraints require a valid parent-child chain", () => {
  const rig = makeChain();
  const valid = createTwoBoneIKConstraint(
    "ik", "upper", "lower", "hand", 200, 100
  );
  const invalid = createTwoBoneIKConstraint(
    "bad", "upper", "hand", "lower", 200, 100
  );

  assert.equal(addTwoBoneIKConstraint(rig, valid).constraints.length, 1);
  assert.equal(addTwoBoneIKConstraint(rig, invalid), rig);
});

test("Normalization repairs cyclic bone parents without losing the rig", () => {
  const normalized = normalizeRigLibrary({
    version: 1,
    rigs: [{
      id: "cycle",
      name: "Cycle",
      bones: [
        createRigBone("a", "A", "b"),
        createRigBone("b", "B", "a")
      ]
    }]
  }, [], [], 4);

  assert.equal(normalized.rigs.length, 1);
  const byId = new Map(normalized.rigs[0].bones.map(bone => [bone.id, bone]));
  assert.equal(byId.get("a").parentId, null);
  assert.equal(byId.get("b").parentId, "a");
  assert.equal(evaluateRig(normalized.rigs[0], 0).length, 2);
});

test("Normalization discards duplicate IDs and clamps unsafe bone values", () => {
  const normalized = normalizeRigLibrary({
    version: 1,
    rigs: [{
      id: "safe",
      bones: [
        { id: "root", name: "Root", parentId: null, x: Infinity, y: 0,
          length: 0, rotation: 900 },
        { id: "root", name: "Duplicate", parentId: null, x: 0, y: 0,
          length: 100, rotation: 0 },
        { id: "child", name: "Child", parentId: "missing", x: 0, y: 0,
          length: 100, rotation: 0 }
      ]
    }]
  }, [], [], 4);

  const rig = normalized.rigs[0];
  assert.equal(rig.bones.length, 2);
  assert.equal(rig.bones[0].x, 0);
  assert.equal(rig.bones[0].length, 1);
  assert.equal(rig.bones[0].rotation, -180);
  assert.equal(rig.bones[1].parentId, null);
});

test("Old or unsupported rig-library versions migrate to an empty library", () => {
  assert.deepEqual(normalizeRigLibrary(undefined), createRigLibrary());
  assert.deepEqual(
    normalizeRigLibrary({ version: 99, rigs: [] }),
    createRigLibrary()
  );
});

test("Two-bone IK reaches a reachable target", () => {
  const solution = solveTwoBoneIK(0, 0, 100, 100, 100, 0, 1);

  assert.ok(solution);
  assert.equal(solution.reachable, true);
  assert.ok(Math.abs(solution.endX - 100) < 0.0001);
  assert.ok(Math.abs(solution.endY) < 0.0001);
  assert.ok(Math.abs(solution.elbowY) > 0);
});

test("Two-bone IK supports mirrored bend directions", () => {
  const positive = solveTwoBoneIK(0, 0, 100, 100, 100, 0, 1);
  const negative = solveTwoBoneIK(0, 0, 100, 100, 100, 0, -1);

  assert.ok(positive && negative);
  assert.ok(Math.abs(positive.elbowY + negative.elbowY) < 0.0001);
  assert.ok(Math.abs(positive.elbowX - negative.elbowX) < 0.0001);
});

test("Unreachable IK targets clamp to maximum arm reach", () => {
  const solution = solveTwoBoneIK(0, 0, 100, 80, 500, 0);

  assert.ok(solution);
  assert.equal(solution.reachable, false);
  assert.ok(Math.abs(Math.hypot(solution.endX, solution.endY) - 180) < 0.001);
});

test("Two-bone IK rejects invalid lengths and non-finite targets", () => {
  assert.equal(solveTwoBoneIK(0, 0, 0, 100, 100, 0), null);
  assert.equal(solveTwoBoneIK(0, 0, 100, -1, 100, 0), null);
  assert.equal(solveTwoBoneIK(0, 0, 100, 100, NaN, 0), null);
});

test("Enabled two-bone IK constraints adjust the evaluated hierarchy", () => {
  let rig = makeChain();
  rig = addTwoBoneIKConstraint(
    rig,
    createTwoBoneIKConstraint(
      "ik-live",
      "upper",
      "lower",
      "hand",
      220,
      150,
      1
    )
  );

  const transforms = evaluateRig(rig, 0);
  const upper = transforms.find(item => item.boneId === "upper");
  const lower = transforms.find(item => item.boneId === "lower");
  const hand = transforms.find(item => item.boneId === "hand");

  assert.ok(upper && lower && hand);
  assert.ok(Math.abs(hand.startX - 220) < 0.001);
  assert.ok(Math.abs(hand.startY - 150) < 0.001);
  assert.ok(Math.abs(upper.rotation) > 0.01);
  assert.ok(Math.abs(lower.rotation - upper.rotation) > 0.01);
});

test("Rest-relative binding deltas preserve artwork at rest and follow bone motion", () => {
  let rig = createCharacterRig("binding-delta");
  rig = addRigBone(
    rig,
    createRigBone("root", "Root", null, 100, 100, 100, 0)
  );
  const binding = createRigBinding(
    "object-binding",
    "root",
    "object",
    "object-1",
    30,
    0
  );
  rig = addRigBinding(rig, binding);
  rig = setRigKeyframe(rig, createRigPoseKeyframe("rest", 0, [
    { boneId: "root", rotation: 0, lengthScale: 1 }
  ]));
  rig = setRigKeyframe(rig, createRigPoseKeyframe("turned", 1, [
    { boneId: "root", rotation: 90, lengthScale: 1 }
  ]));

  const restBone = evaluateRigRestPose(rig)[0];
  const atRestBone = evaluateRig(rig, 0)[0];
  const posedBone = evaluateRig(rig, 1)[0];
  const restDelta = evaluateRigBindingDelta(binding, restBone, atRestBone);
  const posedDelta = evaluateRigBindingDelta(binding, restBone, posedBone);

  assert.ok(restDelta && posedDelta);
  assert.deepEqual(
    [restDelta.pivotX, restDelta.pivotY, restDelta.x, restDelta.y,
      restDelta.rotation, restDelta.scale],
    [130, 100, 130, 100, 0, 1]
  );
  assert.ok(Math.abs(posedDelta.pivotX - 130) < 0.0001);
  assert.ok(Math.abs(posedDelta.pivotY - 100) < 0.0001);
  assert.ok(Math.abs(posedDelta.x - 100) < 0.0001);
  assert.ok(Math.abs(posedDelta.y - 130) < 0.0001);
  assert.ok(Math.abs(posedDelta.rotation - 90) < 0.0001);
  assert.equal(posedDelta.scale, 1);
});

test("Rig library binding evaluation resolves object and cel artwork targets", () => {
  let rig = createCharacterRig("bound-artwork");
  rig = addRigBone(
    rig,
    createRigBone("root", "Root", null, 40, 50, 100, 0)
  );
  rig = addRigBinding(rig, createRigBinding(
    "object-binding", "root", "object", "object-1", 10, 0
  ));
  rig = addRigBinding(rig, createRigBinding(
    "cel-binding", "root", "cel-drawing", "drawing-1", 20, 0
  ));
  rig = setRigKeyframe(rig, createRigPoseKeyframe("turn", 0, [
    { boneId: "root", rotation: 45, lengthScale: 1 }
  ]));

  const bindings = evaluateRigBindings([rig], 0);
  assert.equal(bindings.length, 2);
  assert.deepEqual(
    bindings.map(item => [item.binding.targetType, item.binding.targetId]).sort(),
    [["cel-drawing", "drawing-1"], ["object", "object-1"]]
  );
  assert.ok(bindings.every(item =>
    Math.abs(item.delta.rotation - 45) < 0.0001
  ));
  assert.ok(bindings.every(item => item.delta.x !== item.delta.pivotX));
});

test("Bound artwork follows interpolated bone poses over time", () => {
  let rig = createCharacterRig("animated-binding");
  rig = addRigBone(
    rig,
    createRigBone("root", "Root", null, 100, 100, 100, 0)
  );
  rig = addRigBinding(rig, createRigBinding(
    "object-binding", "root", "object", "animated-object", 30, 0
  ));
  rig = setRigKeyframe(rig, createRigPoseKeyframe("start", 0, [
    { boneId: "root", rotation: 0, lengthScale: 1 }
  ]));
  rig = setRigKeyframe(rig, createRigPoseKeyframe("end", 1, [
    { boneId: "root", rotation: 90, lengthScale: 1 }
  ]));

  const start = evaluateRigBindings([rig], 0)[0].delta;
  const middle = evaluateRigBindings([rig], 0.5)[0].delta;
  const end = evaluateRigBindings([rig], 1)[0].delta;

  assert.ok(Math.abs(start.rotation) < 0.0001);
  assert.ok(Math.abs(middle.rotation - 45) < 0.0001);
  assert.ok(Math.abs(end.rotation - 90) < 0.0001);
  assert.ok(Math.abs(middle.x - middle.pivotX) > 0.01);
  assert.ok(Math.abs(end.y - start.y) > 0.01);
});


test("IK target keyframes insert immutably, sort and replace occupied times", () => {
  const original = createTwoBoneIKConstraint(
    "ik-keys", "upper", "lower", "hand", 200, 100
  );

  let updated = setRigIKTargetKeyframe(
    original,
    createRigIKTargetKeyframe("late", 2, 300, 200)
  );
  updated = setRigIKTargetKeyframe(
    updated,
    createRigIKTargetKeyframe("early", 0, 100, 100)
  );

  assert.equal(original.targetKeyframes.length, 0);
  assert.deepEqual(
    updated.targetKeyframes.map(frame => frame.id),
    ["early", "late"]
  );

  updated = setRigIKTargetKeyframe(
    updated,
    createRigIKTargetKeyframe("replacement", 2, 400, 250)
  );

  assert.equal(updated.targetKeyframes.length, 2);
  assert.equal(updated.targetKeyframes[1].id, "replacement");
  assert.equal(updated.targetKeyframes[1].x, 400);

  const removed = removeRigIKTargetKeyframe(updated, "early");
  assert.deepEqual(
    removed.targetKeyframes.map(frame => frame.id),
    ["replacement"]
  );
  assert.equal(updated.targetKeyframes.length, 2);
});

test("IK target coordinates interpolate easing and hold behavior", () => {
  let constraint = createTwoBoneIKConstraint(
    "ik-interpolate", "upper", "lower", "hand", 10, 20
  );

  constraint = setRigIKTargetKeyframe(
    constraint,
    createRigIKTargetKeyframe("start", 0, 0, 0, "ease-in")
  );
  constraint = setRigIKTargetKeyframe(
    constraint,
    createRigIKTargetKeyframe("end", 2, 100, 200)
  );

  assert.deepEqual(evaluateRigIKTarget(constraint, 1), {
    x: 25,
    y: 50
  });
  assert.deepEqual(evaluateRigIKTarget(constraint, 0), {
    x: 0,
    y: 0
  });
  assert.deepEqual(evaluateRigIKTarget(constraint, 3), {
    x: 100,
    y: 200
  });

  constraint = setRigIKTargetKeyframe(
    constraint,
    createRigIKTargetKeyframe("start", 0, 0, 0, "hold")
  );

  assert.deepEqual(evaluateRigIKTarget(constraint, 1.5), {
    x: 0,
    y: 0
  });
  assert.deepEqual(evaluateRigIKTarget(constraint, 2), {
    x: 100,
    y: 200
  });
});

test("IK evaluation follows an animated target at intermediate times", () => {
  let rig = makeChain();

  let constraint = createTwoBoneIKConstraint(
    "ik-moving", "upper", "lower", "hand", 220, 150
  );
  constraint = setRigIKTargetKeyframe(
    constraint,
    createRigIKTargetKeyframe("reach-start", 0, 220, 150)
  );
  constraint = setRigIKTargetKeyframe(
    constraint,
    createRigIKTargetKeyframe("reach-end", 2, 200, 180)
  );
  rig = addTwoBoneIKConstraint(rig, constraint);

  const atStart = evaluateRig(rig, 0).find(item => item.boneId === "hand");
  const halfway = evaluateRig(rig, 1).find(item => item.boneId === "hand");
  const atEnd = evaluateRig(rig, 2).find(item => item.boneId === "hand");

  assert.ok(atStart && halfway && atEnd);
  assert.ok(Math.abs(atStart.startX - 220) < 0.001);
  assert.ok(Math.abs(atStart.startY - 150) < 0.001);
  assert.ok(Math.abs(halfway.startX - 210) < 0.001);
  assert.ok(Math.abs(halfway.startY - 165) < 0.001);
  assert.ok(Math.abs(atEnd.startX - 200) < 0.001);
  assert.ok(Math.abs(atEnd.startY - 180) < 0.001);
});

test("IK target keyframes normalize safely and preserve legacy static targets", () => {
  const rig = makeChain();

  const normalized = normalizeRigLibrary({
    version: 1,
    rigs: [{
      ...rig,
      constraints: [{
        ...createTwoBoneIKConstraint(
          "ik-normalized", "upper", "lower", "hand", 240, 160
        ),
        targetKeyframes: [
          { id: "end", time: 3, x: 300, y: 200, easing: "linear" },
          { id: "start", time: 0, x: 200, y: 100, easing: "ease-out" },
          { id: "bad", time: 1, x: NaN, y: 0, easing: "linear" },
          { id: "duplicate", time: 3, x: 1, y: 2, easing: "linear" }
        ]
      }]
    }]
  }, [], [], 4);

  const constraint = normalized.rigs[0].constraints[0];

  assert.deepEqual(
    constraint.targetKeyframes.map(frame => frame.id),
    ["start", "end"]
  );
  assert.deepEqual(evaluateRigIKTarget(constraint, 1.5), {
    x: 275,
    y: 175
  });

  const legacy = normalizeRigLibrary({
    version: 1,
    rigs: [{
      ...rig,
      constraints: [{
        ...createTwoBoneIKConstraint(
          "ik-legacy", "upper", "lower", "hand", 240, 160
        )
      }]
    }]
  }, [], [], 4).rigs[0].constraints[0];

  assert.deepEqual(evaluateRigIKTarget(legacy, 0.5), {
    x: 240,
    y: 160
  });
});

test("IK constraint updates toggle enabled and bend direction without losing target keys", () => {
  let rig = makeChain();
  let constraint = createTwoBoneIKConstraint(
    "ik-edit", "upper", "lower", "hand", 220, 150
  );
  constraint = setRigIKTargetKeyframe(
    constraint,
    createRigIKTargetKeyframe("reach-key", 1, 180, 130, "ease-in")
  );
  rig = addTwoBoneIKConstraint(rig, constraint);

  const updated = updateTwoBoneIKConstraint(rig, "ik-edit", {
    enabled: false,
    bendDirection: -1
  });

  assert.notEqual(updated, rig);
  assert.equal(rig.constraints[0].enabled, true);
  assert.equal(updated.constraints[0].enabled, false);
  assert.equal(updated.constraints[0].bendDirection, -1);
  assert.deepEqual(
    updated.constraints[0].targetKeyframes,
    rig.constraints[0].targetKeyframes
  );
});

test("Invalid IK constraint updates are rejected without changing the rig", () => {
  let rig = makeChain();
  rig = addTwoBoneIKConstraint(
    rig,
    createTwoBoneIKConstraint("ik-valid", "upper", "lower", "hand", 220, 150)
  );

  assert.equal(
    updateTwoBoneIKConstraint(rig, "ik-valid", { targetX: NaN }),
    rig
  );
  assert.equal(
    updateTwoBoneIKConstraint(rig, "ik-valid", { rootBoneId: "missing" }),
    rig
  );
  assert.equal(
    updateTwoBoneIKConstraint(rig, "ik-valid", { bendDirection: 0 }),
    rig
  );
  assert.equal(
    updateTwoBoneIKConstraint(rig, "missing", { enabled: false }),
    rig
  );
});

test("Removing an IK constraint preserves other constraints and the source rig", () => {
  let rig = makeChain();
  rig = addTwoBoneIKConstraint(
    rig,
    createTwoBoneIKConstraint("ik-first", "upper", "lower", "hand", 220, 150)
  );
  rig = addTwoBoneIKConstraint(
    rig,
    createTwoBoneIKConstraint("ik-second", "upper", "lower", "hand", 180, 130)
  );

  const updated = removeTwoBoneIKConstraint(rig, "ik-first");

  assert.deepEqual(
    updated.constraints.map(item => item.id),
    ["ik-second"]
  );
  assert.equal(rig.constraints.length, 2);
  assert.equal(removeTwoBoneIKConstraint(rig, "missing"), rig);
});

test("Removing a rig pose key is immutable and preserves other poses", () => {
  let rig = makeChain();

  rig = setRigKeyframe(
    rig,
    createRigPoseKeyframe("pose-first", 0, [
      { boneId: "upper", rotation: 20, lengthScale: 1 }
    ])
  );
  rig = setRigKeyframe(
    rig,
    createRigPoseKeyframe("pose-second", 1, [
      { boneId: "upper", rotation: 60, lengthScale: 1 }
    ])
  );

  const updated = removeRigKeyframe(rig, "pose-first");

  assert.deepEqual(
    updated.keyframes.map(frame => frame.id),
    ["pose-second"]
  );
  assert.equal(rig.keyframes.length, 2);
  assert.equal(updated.keyframes[0].bones[0].rotation, 60);
  assert.equal(removeRigKeyframe(rig, "missing"), rig);
});

test("Updating a pose at an occupied time does not create a duplicate key", () => {
  let rig = makeChain();

  rig = setRigKeyframe(
    rig,
    createRigPoseKeyframe("pose-stable", 0.5, [
      { boneId: "upper", rotation: 15, lengthScale: 1 },
      { boneId: "lower", rotation: 25, lengthScale: 1 }
    ])
  );

  rig = setRigKeyframe(
    rig,
    createRigPoseKeyframe("pose-stable", 0.5, [
      { boneId: "upper", rotation: 45, lengthScale: 1 },
      { boneId: "lower", rotation: 25, lengthScale: 1 }
    ])
  );

  assert.equal(rig.keyframes.length, 1);
  assert.equal(rig.keyframes[0].bones.find(
    pose => pose.boneId === "upper"
  ).rotation, 45);
  assert.equal(rig.keyframes[0].bones.find(
    pose => pose.boneId === "lower"
  ).rotation, 25);
});

test("New bones receive deterministic valid default colors", () => {
  const first = createRigBone("color-arm", "Arm");
  const second = createRigBone("color-arm", "Arm");

  assert.match(first.color, /^#[0-9A-F]{6}$/);
  assert.equal(first.color, second.color);
});

test("New bones in one rig receive distinct default colors", () => {
  let rig = createCharacterRig("color-hero");
  rig = addRigBone(rig, createRigBone("color-root", "Root"));
  rig = addRigBone(rig, createRigBone("color-arm", "Arm", "color-root"));
  rig = addRigBone(rig, createRigBone("color-hand", "Hand", "color-arm"));

  const colors = rig.bones.map(bone => bone.color);
  assert.equal(new Set(colors).size, colors.length);
});

test("Custom bone colors survive insertion and rig normalization", () => {
  let rig = createCharacterRig("custom-colors");
  rig = addRigBone(
    rig,
    createRigBone("color-root", "Root", null, 0, 0, 100, 0, "#12ABEF")
  );

  assert.equal(rig.bones[0].color, "#12ABEF");

  const normalized = normalizeRigLibrary({
    version: 1,
    rigs: [rig]
  }, [], [], 4);

  assert.equal(normalized.rigs[0].bones[0].color, "#12ABEF");
});

test("Rig mirror pairs are explicit, one-to-one and survive normalization", () => {
  let rig = createCharacterRig("mirror-pair-rig");
  rig = addRigBone(rig, createRigBone("left-arm", "Left Arm"));
  rig = addRigBone(rig, createRigBone("right-arm", "Right Arm"));
  rig = addRigBone(rig, createRigBone("spine", "Spine"));

  rig = setRigBoneMirrorPairs(rig, [
    { leftBoneId: "left-arm", rightBoneId: "right-arm" },
    { leftBoneId: "spine", rightBoneId: "left-arm" },
    { leftBoneId: "spine", rightBoneId: "missing" },
    { leftBoneId: "spine", rightBoneId: "spine" }
  ]);

  assert.deepEqual(rig.mirrorBonePairs, [
    { leftBoneId: "left-arm", rightBoneId: "right-arm" }
  ]);

  const normalized = normalizeRigLibrary({
    version: 1,
    rigs: [rig]
  }, [], [], 4);

  assert.deepEqual(normalized.rigs[0].mirrorBonePairs, rig.mirrorBonePairs);
});

test("Legacy rigs without mirror-pair metadata normalize to an empty mapping", () => {
  const normalized = normalizeRigLibrary({
    version: 1,
    rigs: [{
      id: "legacy-mirror-rig",
      name: "Legacy",
      bones: [{
        id: "legacy-root",
        name: "Root",
        parentId: null,
        x: 0,
        y: 0,
        length: 100,
        rotation: 0
      }]
    }]
  }, [], [], 4);

  assert.deepEqual(normalized.rigs[0].mirrorBonePairs, []);
});

test("Legacy bones receive distinct colors when normalized", () => {
  const normalized = normalizeRigLibrary({
    version: 1,
    rigs: [{
      id: "legacy-colors",
      name: "Legacy",
      bones: [
        { id: "legacy-root", name: "Root", parentId: null, x: 0, y: 0, length: 100, rotation: 0 },
        { id: "legacy-arm", name: "Arm", parentId: "legacy-root", x: 0, y: 0, length: 80, rotation: 0 }
      ]
    }]
  }, [], [], 4);

  const bones = normalized.rigs[0].bones;
  assert.equal(bones.length, 2);
  assert.ok(bones.every(bone => /^#[0-9A-F]{6}$/.test(bone.color)));
  assert.notEqual(bones[0].color, bones[1].color);
});

test("Invalid custom bone colors are repaired to valid palette colors", () => {
  const normalized = normalizeRigLibrary({
    version: 1,
    rigs: [{
      id: "invalid-colors",
      bones: [{
        id: "invalid-bone",
        name: "Bone",
        parentId: null,
        x: 0,
        y: 0,
        length: 100,
        rotation: 0,
        color: "not-a-color"
      }]
    }]
  }, [], [], 4);

  assert.match(normalized.rigs[0].bones[0].color, /^#[0-9A-F]{6}$/);
});


test("Cross-rig bone mapping matches normalized names", () => {
  const source = addRigBone(
    createCharacterRig("source-name-map", "Source"),
    createRigBone("source-upper-arm", "Upper Arm", null, 0, 0, 100, 0)
  );
  const target = addRigBone(
    createCharacterRig("target-name-map", "Target"),
    createRigBone("target-upper-arm", "upper-arm", null, 0, 0, 100, 0)
  );

  assert.deepEqual(
    suggestRigBoneMap(source, target),
    { "source-upper-arm": "target-upper-arm" }
  );
});

test("Cross-rig bone mapping uses hierarchy to disambiguate repeated names", () => {
  let source = createCharacterRig("source-hierarchy-map", "Source");
  source = addRigBone(
    source,
    createRigBone("source-left", "Left Arm", null, 0, 0, 100, 0)
  );
  source = addRigBone(
    source,
    createRigBone("source-left-hand", "Hand", "source-left", 0, 0, 50, 0)
  );
  source = addRigBone(
    source,
    createRigBone("source-right", "Right Arm", null, 0, 0, 100, 0)
  );
  source = addRigBone(
    source,
    createRigBone("source-right-hand", "Hand", "source-right", 0, 0, 50, 0)
  );

  let target = createCharacterRig("target-hierarchy-map", "Target");
  target = addRigBone(
    target,
    createRigBone("target-left", "Left Arm", null, 0, 0, 100, 0)
  );
  target = addRigBone(
    target,
    createRigBone("target-left-hand", "Hand", "target-left", 0, 0, 50, 0)
  );
  target = addRigBone(
    target,
    createRigBone("target-right", "Right Arm", null, 0, 0, 100, 0)
  );
  target = addRigBone(
    target,
    createRigBone("target-right-hand", "Hand", "target-right", 0, 0, 50, 0)
  );

  assert.deepEqual(
    suggestRigBoneMap(source, target),
    {
      "source-left": "target-left",
      "source-left-hand": "target-left-hand",
      "source-right": "target-right",
      "source-right-hand": "target-right-hand"
    }
  );
});

test("Cross-rig bone mapping leaves ambiguous names unmapped", () => {
  const source = addRigBone(
    createCharacterRig("source-ambiguous-map", "Source"),
    createRigBone("source-hand", "Hand", null, 0, 0, 50, 0)
  );

  let target = createCharacterRig("target-ambiguous-map", "Target");
  target = addRigBone(
    target,
    createRigBone("target-hand-a", "Hand", null, 0, 0, 50, 0)
  );
  target = addRigBone(
    target,
    createRigBone("target-hand-b", "Hand", null, 0, 0, 50, 0)
  );

  assert.deepEqual(suggestRigBoneMap(source, target), {});
});

test("Cross-rig bone mapping preserves identical stable bone IDs", () => {
  const source = addRigBone(
    createCharacterRig("source-id-map", "Source"),
    createRigBone("shared-bone-id", "Source Arm", null, 0, 0, 100, 0)
  );
  const target = addRigBone(
    createCharacterRig("target-id-map", "Target"),
    createRigBone("shared-bone-id", "Target Arm", null, 0, 0, 100, 0)
  );

  assert.deepEqual(
    suggestRigBoneMap(source, target),
    { "shared-bone-id": "shared-bone-id" }
  );
});

console.log(`\n${passed} rig model tests passed.`);

if (failures.length) {
  process.exitCode = 1;
} else {
  console.log("SUCCESS: Character rig model tests passed.");
}
