const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

const cartoonSource = fs.readFileSync("src/animation/cartoon.ts", "utf8");
const cartoonCompiled = ts.transpileModule(cartoonSource, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022
  }
}).outputText;

const cartoonInstance = { exports: {} };
new Function("module", "exports", cartoonCompiled)(
  cartoonInstance,
  cartoonInstance.exports
);

const source = fs.readFileSync("src/animation/model.ts", "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022
  }
}).outputText;

const moduleInstance = { exports: {} };
new Function("module", "exports", "require", compiled)(
  moduleInstance,
  moduleInstance.exports,
  specifier => {
    if (specifier === "./cartoon") return cartoonInstance.exports;
    throw new Error(`Unexpected model test dependency: ${specifier}`);
  }
);

const {
  createAnimationObject,
  evaluateAnimationTransform,
  upsertAnimationKeyframe,
  updateAnimationKeyframeEasing,
  getAnimationMotionPathControls,
  updateAnimationMotionPath,
  updateAnimationObject,
  clampAnimationTime
} = moduleInstance.exports;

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

const object = createAnimationObject("test-object", "rect", 0);

test("New animation objects receive independent defaults", () => {
  assert.equal(object.id, "test-object");
  assert.equal(object.kind, "rect");
  assert.equal(object.visible, true);
  assert.equal(object.locked, false);
  assert.equal(object.keyframes.length, 0);
});

test("Object transform remains at its base values without keyframes", () => {
  assert.deepEqual(evaluateAnimationTransform(object, 2), {
    x: object.x,
    y: object.y,
    width: object.width,
    height: object.height,
    rotation: object.rotation,
    opacity: object.opacity
  });
});

test("Keyframes are sorted and duplicate timestamps are replaced", () => {
  let animated = upsertAnimationKeyframe(object, 2, {
    x: 500, y: 300, width: 240, height: 150, rotation: 20, opacity: 1
  });
  animated = upsertAnimationKeyframe(animated, 0, {
    x: 100, y: 100, width: 200, height: 100, rotation: 0, opacity: 0.5
  });
  animated = upsertAnimationKeyframe(animated, 2, {
    x: 700, y: 400, width: 240, height: 150, rotation: 40, opacity: 1
  });

  assert.deepEqual(animated.keyframes.map(frame => frame.time), [0, 2]);
  assert.equal(animated.keyframes[1].x, 700);
  assert.equal(animated.keyframes[1].rotation, 40);
});

test("Animation transform interpolates position and dimensions", () => {
  let animated = upsertAnimationKeyframe(object, 0, {
    x: 100, y: 100, width: 100, height: 80, rotation: 0, opacity: 1
  });
  animated = upsertAnimationKeyframe(animated, 2, {
    x: 300, y: 200, width: 300, height: 180, rotation: 90, opacity: 0.5
  });

  const middle = evaluateAnimationTransform(animated, 1);
  assert.equal(middle.x, 200);
  assert.equal(middle.y, 150);
  assert.equal(middle.width, 200);
  assert.equal(middle.height, 130);
  assert.equal(middle.rotation, 45);
  assert.equal(middle.opacity, 0.75);
});


test("Ease In starts slowly", () => {
  let animated = upsertAnimationKeyframe(object, 0, {
    x: 100, y: 100, width: 100, height: 80, rotation: 0, opacity: 1
  });
  animated = upsertAnimationKeyframe(animated, 2, {
    x: 300, y: 200, width: 200, height: 160, rotation: 0, opacity: 1
  });
  animated = updateAnimationKeyframeEasing(animated, 0, "ease-in");

  assert.equal(evaluateAnimationTransform(animated, 1).x, 150);
});

test("Ease Out slows down toward the next keyframe", () => {
  let animated = upsertAnimationKeyframe(object, 0, {
    x: 100, y: 100, width: 100, height: 80, rotation: 0, opacity: 1
  });
  animated = upsertAnimationKeyframe(animated, 2, {
    x: 300, y: 200, width: 200, height: 160, rotation: 0, opacity: 1
  });
  animated = updateAnimationKeyframeEasing(animated, 0, "ease-out");

  assert.equal(evaluateAnimationTransform(animated, 1).x, 250);
});

test("Ease In Out accelerates and decelerates", () => {
  let animated = upsertAnimationKeyframe(object, 0, {
    x: 100, y: 100, width: 100, height: 80, rotation: 0, opacity: 1
  });
  animated = upsertAnimationKeyframe(animated, 2, {
    x: 300, y: 200, width: 200, height: 160, rotation: 0, opacity: 1
  });
  animated = updateAnimationKeyframeEasing(animated, 0, "ease-in-out");

  assert.equal(evaluateAnimationTransform(animated, 0.5).x, 125);
  assert.equal(evaluateAnimationTransform(animated, 1).x, 200);
});

test("Hold keeps the starting pose until the next keyframe", () => {
  let animated = upsertAnimationKeyframe(object, 0, {
    x: 100, y: 100, width: 100, height: 80, rotation: 0, opacity: 1
  });
  animated = upsertAnimationKeyframe(animated, 2, {
    x: 300, y: 200, width: 200, height: 160, rotation: 0, opacity: 1
  });
  animated = updateAnimationKeyframeEasing(animated, 0, "hold");

  assert.equal(evaluateAnimationTransform(animated, 1.99).x, 100);
  assert.equal(evaluateAnimationTransform(animated, 2).x, 300);
});

test("Changing easing affects only the selected keyframe", () => {
  let animated = upsertAnimationKeyframe(object, 0, {
    x: 100, y: 100, width: 100, height: 80, rotation: 0, opacity: 1
  });
  animated = upsertAnimationKeyframe(animated, 2, {
    x: 300, y: 200, width: 200, height: 160, rotation: 0, opacity: 1
  });
  animated = upsertAnimationKeyframe(animated, 4, {
    x: 500, y: 300, width: 300, height: 200, rotation: 0, opacity: 1
  });
  animated = updateAnimationKeyframeEasing(animated, 2, "ease-in");

  assert.equal(animated.keyframes[0].easing, "linear");
  assert.equal(animated.keyframes[1].easing, "ease-in");
  assert.equal(animated.keyframes[2].easing, "linear");
  assert.equal(evaluateAnimationTransform(animated, 3).x, 350);
});


test("Default motion path is a straight line", () => {
  let animated = upsertAnimationKeyframe(object, 0, {
    x: 100, y: 100, width: 100, height: 80, rotation: 0, opacity: 1
  });
  animated = upsertAnimationKeyframe(animated, 2, {
    x: 300, y: 100, width: 100, height: 80, rotation: 0, opacity: 1
  });

  const controls = getAnimationMotionPathControls(
    animated.keyframes[0], animated.keyframes[1]
  );

  assert.ok(Math.abs(controls.control1.x - 216.6666667) < 0.001);
  assert.equal(controls.control1.y, 140);
  assert.ok(Math.abs(controls.control2.x - 283.3333333) < 0.001);
  assert.equal(evaluateAnimationTransform(animated, 1).x, 200);
});

test("Dragging a path handle updates only its outgoing segment", () => {
  let animated = upsertAnimationKeyframe(object, 0, {
    x: 100, y: 100, width: 100, height: 80, rotation: 0, opacity: 1
  });
  animated = upsertAnimationKeyframe(animated, 2, {
    x: 300, y: 100, width: 100, height: 80, rotation: 0, opacity: 1
  });
  animated = upsertAnimationKeyframe(animated, 4, {
    x: 500, y: 100, width: 100, height: 80, rotation: 0, opacity: 1
  });

  animated = updateAnimationMotionPath(
    animated, 0, "control1", { x: 200, y: 220 }
  );

  const controls = getAnimationMotionPathControls(
    animated.keyframes[0], animated.keyframes[1]
  );

  assert.deepEqual(controls.control1, { x: 200, y: 220 });
  assert.equal(animated.keyframes[1].motionPath, undefined);
  assert.equal(animated.keyframes[2].motionPath, undefined);
});

test("Bézier path curves the object's position", () => {
  let animated = upsertAnimationKeyframe(object, 0, {
    x: 100, y: 100, width: 100, height: 80, rotation: 0, opacity: 1
  });
  animated = upsertAnimationKeyframe(animated, 2, {
    x: 300, y: 100, width: 100, height: 80, rotation: 0, opacity: 1
  });

  animated = updateAnimationMotionPath(
    animated, 0, "control1", { x: 150, y: 260 }
  );
  animated = updateAnimationMotionPath(
    animated, 0, "control2", { x: 350, y: 260 }
  );

  const middle = evaluateAnimationTransform(animated, 1);
  assert.equal(middle.x, 200);
  assert.equal(middle.y, 190);
});

test("Orient along path follows the curve tangent", () => {
  let animated = upsertAnimationKeyframe(object, 0, {
    x: 100, y: 100, width: 100, height: 80, rotation: 0, opacity: 1
  });
  animated = upsertAnimationKeyframe(animated, 2, {
    x: 300, y: 100, width: 100, height: 80, rotation: 0, opacity: 1
  });

  animated = updateAnimationMotionPath(
    animated, 0, "control1", { x: 150, y: 260 }
  );
  animated = updateAnimationMotionPath(
    animated, 0, "control2", { x: 350, y: 260 }
  );
  animated = { ...animated, orientToPath: true };

  const moving = evaluateAnimationTransform(animated, 0.5);
  assert.ok(moving.rotation > 0 && moving.rotation < 90);
});

test("Animation holds the first and final keyframe outside their range", () => {
  let animated = upsertAnimationKeyframe(object, 1, {
    x: 100, y: 100, width: 100, height: 80, rotation: 5, opacity: 1
  });
  animated = upsertAnimationKeyframe(animated, 3, {
    x: 300, y: 200, width: 200, height: 160, rotation: 25, opacity: 0.4
  });

  assert.equal(evaluateAnimationTransform(animated, 0).x, 100);
  assert.equal(evaluateAnimationTransform(animated, 5).x, 300);
});

test("Editing a transform on an animated object updates the current keyframe", () => {
  let animated = upsertAnimationKeyframe(object, 0, {
    x: 100, y: 100, width: 100, height: 80, rotation: 0, opacity: 1
  });
  animated = upsertAnimationKeyframe(animated, 2, {
    x: 300, y: 200, width: 200, height: 160, rotation: 20, opacity: 1
  });

  const edited = updateAnimationObject(animated, { x: 900 }, 2);
  assert.equal(edited.keyframes.length, 2);
  assert.equal(edited.keyframes[1].x, 900);
  assert.equal(evaluateAnimationTransform(edited, 2).x, 900);
});

test("Editing static object properties does not create a keyframe", () => {
  const edited = updateAnimationObject(object, {
    name: "Changed name",
    fill: "#ff0000"
  }, 1);

  assert.equal(edited.name, "Changed name");
  assert.equal(edited.fill, "#ff0000");
  assert.equal(edited.keyframes.length, 0);
});

test("Editing a transform without existing keyframes changes the base object", () => {
  const edited = updateAnimationObject(object, { x: 450, opacity: 0.6 }, 2);
  assert.equal(edited.x, 450);
  assert.equal(edited.opacity, 0.6);
  assert.equal(edited.keyframes.length, 0);
});

test("Animation time is clamped to valid project bounds", () => {
  assert.equal(clampAnimationTime(-2, 4), 0);
  assert.equal(clampAnimationTime(8, 4), 4);
  assert.equal(clampAnimationTime(2.5, 4), 2.5);
  assert.equal(clampAnimationTime(Number.NaN, 4), 0);
});


test("Anticipation moves the object backward before forward travel", () => {
  const animated = {
    ...object,
    keyframes: [
      {
        time: 0,
        x: 100, y: 100, width: 100, height: 80,
        rotation: 0, opacity: 1,
        cartoonMotion: {
          anticipation: 1, overshoot: 0, followThrough: 0
        }
      },
      {
        time: 2,
        x: 300, y: 100, width: 100, height: 80,
        rotation: 0, opacity: 1
      }
    ]
  };

  const result = evaluateAnimationTransform(animated, 0.2);
  assert.ok(result.x < 100, `Expected anticipation before x=100, received ${result.x}`);
});

test("Overshoot passes the destination and settles at the final keyframe", () => {
  const animated = {
    ...object,
    keyframes: [
      {
        time: 0,
        x: 100, y: 100, width: 100, height: 100,
        rotation: 0, opacity: 1,
        cartoonMotion: {
          anticipation: 0, overshoot: 1, followThrough: 0
        }
      },
      {
        time: 2,
        x: 300, y: 100, width: 100, height: 100,
        rotation: 0, opacity: 1
      }
    ]
  };

  const duringOvershoot = evaluateAnimationTransform(animated, 1.88);
  const atDestination = evaluateAnimationTransform(animated, 2);

  assert.ok(
    duringOvershoot.x > 300,
    `Expected overshoot beyond x=300, received ${duringOvershoot.x}`
  );
  assert.equal(atDestination.x, 300);
});

test("Follow-through adds trailing translation and rotation", () => {
  const animated = {
    ...object,
    keyframes: [
      {
        time: 0,
        x: 100, y: 100, width: 100, height: 100,
        rotation: 0, opacity: 1,
        cartoonMotion: {
          anticipation: 0, overshoot: 0, followThrough: 1
        }
      },
      {
        time: 2,
        x: 200, y: 200, width: 100, height: 100,
        rotation: 60, opacity: 1
      }
    ]
  };

  const result = evaluateAnimationTransform(animated, 1.65);

  assert.ok(result.rotation > 49.5);
  assert.ok(result.x < 182.5);
  assert.ok(result.y > 182.5);
});

test("Inserted keyframes inherit the outgoing cartoon motion profile", () => {
  const profile = {
    anticipation: 0.4,
    overshoot: 0.7,
    followThrough: 0.25
  };
  const animated = {
    ...object,
    keyframes: [
      {
        time: 0,
        x: 100, y: 100, width: 100, height: 80,
        rotation: 0, opacity: 1,
        cartoonMotion: profile
      },
      {
        time: 2,
        x: 300, y: 200, width: 100, height: 80,
        rotation: 30, opacity: 1
      }
    ]
  };

  const inserted = upsertAnimationKeyframe(animated, 1);
  const insertedFrame = inserted.keyframes.find(frame => frame.time === 1);

  assert.deepEqual(insertedFrame.cartoonMotion, profile);

  const replaced = upsertAnimationKeyframe(inserted, 1, {
    x: 250, y: 150, width: 100, height: 80, rotation: 15, opacity: 1
  });
  const replacedFrame = replaced.keyframes.find(frame => frame.time === 1);

  assert.deepEqual(replacedFrame.cartoonMotion, profile);
});

test("Legacy keyframes without cartoon profiles retain linear interpolation", () => {
  const animated = {
    ...object,
    keyframes: [
      {
        time: 0,
        x: 100, y: 100, width: 100, height: 80,
        rotation: 0, opacity: 1
      },
      {
        time: 2,
        x: 300, y: 200, width: 300, height: 180,
        rotation: 90, opacity: 0.5
      }
    ]
  };

  const middle = evaluateAnimationTransform(animated, 1);

  assert.equal(middle.x, 200);
  assert.equal(middle.y, 150);
  assert.equal(middle.width, 200);
  assert.equal(middle.height, 130);
  assert.equal(middle.rotation, 45);
  assert.equal(middle.opacity, 0.75);
});

console.log(`\n${passed}/23 animation model tests passed.`);

if (failures.length) {
  process.exitCode = 1;
} else {
  console.log("SUCCESS: KatZ Studio animation model tests passed.");
}
