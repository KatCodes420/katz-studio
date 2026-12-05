const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

function loadTypeScript(file, imports = {}) {
  const source = fs.readFileSync(
    path.resolve(__dirname, "..", file),
    "utf8"
  );

  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020
    }
  }).outputText;

  const moduleInstance = { exports: {} };
  const localRequire = id =>
    Object.prototype.hasOwnProperty.call(imports, id)
      ? imports[id]
      : require(id);

  new Function("require", "module", "exports", compiled)(
    localRequire,
    moduleInstance,
    moduleInstance.exports
  );

  return moduleInstance.exports;
}

const stroke = loadTypeScript("src/editor/stroke.ts");
const eraser = loadTypeScript("src/editor/eraser.ts", {
  "./stroke": stroke
});
const symmetry = loadTypeScript("src/editor/symmetry.ts");
const { createSymmetricFreehandShapes } = symmetry;

const {
  createStylusPoint,
  getStrokeMetrics,
  buildStrokeSegments,
  interpolateStrokePoint,
  getCoalescedPointerEvents
} = stroke;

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

test("Stylus input captures pressure, tilt and rotation", () => {
  const sample = createStylusPoint(
    { x: 12, y: 34 },
    {
      pointerType: "pen",
      pressure: 0.25,
      tiltX: 30,
      tiltY: -15,
      twist: 210
    }
  );

  assert.equal(sample.device, "pen");
  assert.deepEqual(sample.point, {
    x: 12,
    y: 34,
    pressure: 0.25,
    tiltX: 30,
    tiltY: -15,
    twist: 210
  });
});

test("Mouse fallback uses consistent full-pressure input", () => {
  const sample = createStylusPoint(
    { x: 10, y: 20 },
    {
      pointerType: "mouse",
      pressure: 0.4,
      tiltX: 45,
      tiltY: 30,
      twist: 180
    }
  );

  assert.equal(sample.device, "mouse");
  assert.equal(sample.point.pressure, 1);
  assert.equal(sample.point.tiltX, 0);
  assert.equal(sample.point.tiltY, 0);
  assert.equal(sample.point.twist, 0);
});

test("Pressure sensitivity changes brush width", () => {
  const firm = getStrokeMetrics(
    { x: 0, y: 0, pressure: 1 },
    10,
    1,
    { pressureSizeSensitivity: 100 }
  );

  const light = getStrokeMetrics(
    { x: 0, y: 0, pressure: 0.2 },
    10,
    1,
    { pressureSizeSensitivity: 100 }
  );

  assert.ok(firm.width > light.width);
  assert.equal(firm.width, 10);
});

test("Pressure sensitivity changes brush opacity", () => {
  const firm = getStrokeMetrics(
    { x: 0, y: 0, pressure: 1 },
    10,
    0.8,
    { pressureOpacitySensitivity: 100 }
  );

  const light = getStrokeMetrics(
    { x: 0, y: 0, pressure: 0.2 },
    10,
    0.8,
    { pressureOpacitySensitivity: 100 }
  );

  assert.ok(firm.opacity > light.opacity);
  assert.equal(firm.opacity, 0.8);
});

test("Tilt sensitivity changes brush width", () => {
  const neutral = getStrokeMetrics(
    { x: 0, y: 0, pressure: 1, tiltX: 0, tiltY: 0 },
    10,
    1,
    { tiltSensitivity: 100 }
  );

  const tilted = getStrokeMetrics(
    { x: 0, y: 0, pressure: 1, tiltX: 0, tiltY: 90 },
    10,
    1,
    { tiltSensitivity: 100 }
  );

  assert.ok(tilted.width > neutral.width);
});

test("Stylus rotation changes calligraphy nib orientation", () => {
  const narrow = getStrokeMetrics(
    { x: 0, y: 0, pressure: 1, twist: 0 },
    10,
    1,
    { calligraphy: true },
    0
  );

  const broad = getStrokeMetrics(
    { x: 0, y: 0, pressure: 1, twist: 90 },
    10,
    1,
    { calligraphy: true },
    0
  );

  assert.ok(broad.width > narrow.width * 3);
});

test("Stroke segments preserve geometry and pressure dynamics", () => {
  const segments = buildStrokeSegments(
    [
      { x: 0, y: 5, pressure: 1 },
      { x: 10, y: 5, pressure: 0.2 }
    ],
    10,
    1,
    { pressureSizeSensitivity: 100 }
  );

  assert.equal(segments.length, 1);
  assert.equal(segments[0].x1, 0);
  assert.equal(segments[0].x2, 10);
  assert.ok(segments[0].width < 10);
});

test("Point interpolation preserves stylus metadata", () => {
  const middle = interpolateStrokePoint(
    {
      x: 0, y: 0, pressure: 0.2,
      tiltX: -20, tiltY: 10, twist: 30
    },
    {
      x: 10, y: 20, pressure: 0.8,
      tiltX: 20, tiltY: 0, twist: 60
    },
    0.5
  );

  assert.deepEqual(middle, {
    x: 5,
    y: 10,
    pressure: 0.5,
    tiltX: 0,
    tiltY: 5,
    twist: 45
  });
});

test("Eraser leaves untouched strokes unchanged", () => {
  const shape = {
    id: "stroke-1",
    type: "freehand",
    x: 0,
    y: 0,
    width: 100,
    height: 20,
    fill: "none",
    stroke: "#000000",
    strokeWidth: 4,
    brushType: "pen",
    inputDevice: "pen",
    pressureSizeSensitivity: 80,
    pressureOpacitySensitivity: 35,
    tiltSensitivity: 20,
    points: [
      { x: 0, y: 0.5, pressure: 0.3, tiltX: 10, tiltY: 5, twist: 20 },
      { x: 0.5, y: 0.5, pressure: 0.7, tiltX: 20, tiltY: 10, twist: 40 },
      { x: 1, y: 0.5, pressure: 1, tiltX: 30, tiltY: 15, twist: 60 }
    ]
  };

  const result = eraser.eraseFreehandShape(
    shape,
    [{ x: 50, y: 100 }],
    2
  );

  assert.equal(result.changed, false);
  assert.equal(result.fragments.length, 1);
  assert.equal(result.fragments[0], shape);
});

test("Eraser preserves pressure and brush settings on cut fragments", () => {
  const shape = {
    id: "stroke-2",
    type: "freehand",
    x: 0,
    y: 0,
    width: 100,
    height: 20,
    fill: "none",
    stroke: "#000000",
    strokeWidth: 4,
    brushType: "pen",
    inputDevice: "pen",
    pressureSizeSensitivity: 80,
    pressureOpacitySensitivity: 35,
    tiltSensitivity: 20,
    points: [
      { x: 0, y: 0.5, pressure: 0.3, tiltX: 10, tiltY: 5, twist: 20 },
      { x: 0.5, y: 0.5, pressure: 0.7, tiltX: 20, tiltY: 10, twist: 40 },
      { x: 1, y: 0.5, pressure: 1, tiltX: 30, tiltY: 15, twist: 60 }
    ]
  };

  const result = eraser.eraseFreehandShape(
    shape,
    [
      { x: 50, y: 0 },
      { x: 50, y: 20 }
    ],
    1
  );

  assert.equal(result.changed, true);
  assert.ok(result.fragments.length >= 2);

  for (const fragment of result.fragments) {
    assert.equal(fragment.inputDevice, "pen");
    assert.equal(fragment.pressureSizeSensitivity, 80);
    assert.equal(fragment.pressureOpacitySensitivity, 35);
    assert.equal(fragment.tiltSensitivity, 20);
    assert.ok(fragment.points.length >= 2);

    for (const point of fragment.points) {
      assert.equal(typeof point.pressure, "number");
      assert.equal(typeof point.tiltX, "number");
      assert.equal(typeof point.tiltY, "number");
      assert.equal(typeof point.twist, "number");
    }
  }
});

test("Coalesced pointer samples retain their original order", () => {
  const first = {
    clientX: 10, clientY: 20, timeStamp: 1,
    pointerType: "pen", pressure: 0.2, tiltX: 5, tiltY: 10, twist: 20
  };
  const second = {
    clientX: 15, clientY: 25, timeStamp: 2,
    pointerType: "pen", pressure: 0.5, tiltX: 10, tiltY: 15, twist: 30
  };
  const current = {
    clientX: 20, clientY: 30, timeStamp: 3,
    pointerType: "pen", pressure: 0.8, tiltX: 15, tiltY: 20, twist: 40,
    getCoalescedEvents: () => [first, second]
  };

  assert.deepEqual(
    getCoalescedPointerEvents(current),
    [first, second, current]
  );
});

test("Current pointer sample is not duplicated", () => {
  const first = {
    clientX: 10, clientY: 20, timeStamp: 1,
    pointerType: "pen", pressure: 0.2, tiltX: 5, tiltY: 10, twist: 20
  };
  const current = {
    clientX: 20, clientY: 30, timeStamp: 2,
    pointerType: "pen", pressure: 0.8, tiltX: 15, tiltY: 20, twist: 40
  };
  const event = {
    ...current,
    getCoalescedEvents: () => [first, current]
  };

  const result = getCoalescedPointerEvents(event);
  assert.equal(result.length, 2);
  assert.equal(result[1], current);
});

test("Pointer input falls back safely when coalesced events are unavailable", () => {
  const event = {
    clientX: 10, clientY: 20, timeStamp: 1,
    pointerType: "mouse", pressure: 0.5
  };

  assert.deepEqual(getCoalescedPointerEvents(event), [event]);

  const unsupported = {
    ...event,
    getCoalescedEvents: () => {
      throw new Error("Coalesced input unavailable");
    }
  };

  assert.deepEqual(getCoalescedPointerEvents(unsupported), [unsupported]);
});

test("Stroke taper narrows the beginning and end", () => {
  const points = [0, 25, 50, 75, 100].map(x => ({
    x, y: 0, pressure: 1
  }));

  const plain = buildStrokeSegments(points, 10, 1);
  const tapered = buildStrokeSegments(points, 10, 1, {
    taperStart: 40,
    taperEnd: 40
  });

  assert.ok(tapered[0].width < plain[0].width);
  assert.ok(tapered[3].width < plain[3].width);
  assert.ok(tapered[1].width > tapered[0].width);
  assert.ok(tapered[2].width > tapered[3].width);
});

test("Start-only taper leaves the stroke ending at full width", () => {
  const points = [0, 25, 50, 75, 100].map(x => ({
    x, y: 0, pressure: 1
  }));

  const segments = buildStrokeSegments(points, 10, 1, {
    taperStart: 40
  });

  assert.ok(segments[0].width < segments[1].width);
  assert.equal(segments[3].width, 10);
});

test("Faster drawing speed produces a thinner stroke", () => {
  const slow = getStrokeMetrics(
    { x: 0, y: 0, speed: 0 }, 10, 1,
    { speedSizeSensitivity: 100 }
  );
  const fast = getStrokeMetrics(
    { x: 0, y: 0, speed: 1 }, 10, 1,
    { speedSizeSensitivity: 100 }
  );
  assert.equal(slow.width, 10);
  assert.ok(fast.width < slow.width);
});

test("Disabled speed dynamics preserve constant brush width", () => {
  const slow = getStrokeMetrics(
    { x: 0, y: 0, speed: 0 }, 10, 1,
    { speedSizeSensitivity: 0 }
  );
  const fast = getStrokeMetrics(
    { x: 0, y: 0, speed: 1 }, 10, 1,
    { speedSizeSensitivity: 0 }
  );
  assert.equal(slow.width, fast.width);
});

test("Point interpolation preserves drawing speed", () => {
  const middle = interpolateStrokePoint(
    { x: 0, y: 0, speed: 0.2 },
    { x: 10, y: 10, speed: 0.8 },
    0.5
  );
  assert.equal(middle.speed, 0.5);
});

test("Eraser removes a single-point brush dab", () => {
  const dab = {
    id: "dab-1",
    type: "freehand",
    x: 25,
    y: 35,
    width: 1,
    height: 1,
    fill: "none",
    stroke: "#000000",
    strokeWidth: 10,
    brushType: "pen",
    inputDevice: "mouse",
    pressureSizeSensitivity: 0,
    speedSizeSensitivity: 30,
    points: [{ x: 0, y: 0, pressure: 1, speed: 0 }]
  };

  const result = eraser.eraseFreehandShape(
    dab,
    [{ x: 25, y: 35 }],
    2
  );

  assert.equal(result.changed, true);
  assert.deepEqual(result.fragments, []);
});

test("Eraser preserves a single-point dab when the trail misses", () => {
  const dab = {
    id: "dab-2",
    type: "freehand",
    x: 25,
    y: 35,
    width: 1,
    height: 1,
    fill: "none",
    stroke: "#000000",
    strokeWidth: 10,
    brushType: "pen",
    inputDevice: "mouse",
    pressureSizeSensitivity: 0,
    speedSizeSensitivity: 30,
    points: [{ x: 0, y: 0, pressure: 1, speed: 0 }]
  };

  const result = eraser.eraseFreehandShape(
    dab,
    [{ x: 100, y: 100 }],
    2
  );

  assert.equal(result.changed, false);
  assert.equal(result.fragments.length, 1);
  assert.equal(result.fragments[0], dab);
});

const symmetryFixture = {
  id: "symmetry-source",
  type: "freehand",
  x: 100,
  y: 100,
  width: 80,
  height: 40,
  fill: "none",
  stroke: "#222222",
  strokeWidth: 6,
  brushType: "calligraphy",
  inputDevice: "pen",
  pressureSizeSensitivity: 70,
  pressureOpacitySensitivity: 25,
  tiltSensitivity: 35,
  strokeTaperStart: 10,
  strokeTaperEnd: 15,
  speedSizeSensitivity: 30,
  points: [
    { x: 0, y: 0.25, pressure: 0.3, tiltX: 10, tiltY: 15, twist: 20, speed: 0.2 },
    { x: 1, y: 0.75, pressure: 0.8, tiltX: 20, tiltY: 25, twist: 40, speed: 0.7 }
  ]
};

test("Disabled symmetry returns only the original stroke", () => {
  const result = createSymmetricFreehandShapes(symmetryFixture, {
    mirrorX: false,
    mirrorY: false
  });

  assert.equal(result.length, 1);
  assert.equal(result[0], symmetryFixture);
});

test("Left-right symmetry reflects points around the vertical axis", () => {
  const result = createSymmetricFreehandShapes(symmetryFixture, {
    mirrorX: true,
    axisX: 200
  });

  assert.equal(result.length, 2);
  const mirrored = result[1];

  assert.notEqual(mirrored.id, symmetryFixture.id);
  assert.equal(mirrored.x, 220);
  assert.equal(mirrored.width, 80);
  assert.equal(mirrored.y, 110);
  assert.equal(mirrored.points[0].x, 1);
  assert.equal(mirrored.points[0].y, 0);
  assert.equal(mirrored.points[0].pressure, 0.3);
  assert.equal(mirrored.points[0].speed, 0.2);
  assert.equal(mirrored.points[0].tiltX, -10);
  assert.equal(mirrored.points[0].twist, 160);
  assert.equal(mirrored.pressureSizeSensitivity, 70);
  assert.equal(mirrored.strokeTaperStart, 10);
  assert.equal(mirrored.speedSizeSensitivity, 30);
});

test("Top-bottom symmetry reflects points around the horizontal axis", () => {
  const result = createSymmetricFreehandShapes(symmetryFixture, {
    mirrorY: true,
    axisY: 200
  });

  assert.equal(result.length, 2);
  const mirrored = result[1];

  assert.equal(mirrored.x, symmetryFixture.x);
  assert.equal(mirrored.y, 270);
  assert.equal(mirrored.height, 20);
  assert.equal(mirrored.points[0].y, 1);
  assert.equal(mirrored.points[0].tiltY, -15);
  assert.equal(mirrored.points[0].twist, 340);
});

test("Two-axis symmetry creates four independent editable strokes", () => {
  const result = createSymmetricFreehandShapes(symmetryFixture, {
    mirrorX: true,
    mirrorY: true,
    axisX: 200,
    axisY: 200
  });

  assert.equal(result.length, 4);
  assert.equal(new Set(result.map(shape => shape.id)).size, 4);
  assert.equal(result[2].points[0].twist, 340);
  assert.equal(result[3].points[0].twist, 200);

  for (const shape of result) {
    assert.equal(shape.type, "freehand");
    assert.equal(shape.brushType, "calligraphy");
    assert.equal(shape.pressureOpacitySensitivity, 25);
    assert.equal(shape.strokeTaperEnd, 15);
  }
});

test("Strokes lying on the symmetry axis are not duplicated", () => {
  const onAxis = {
    ...symmetryFixture,
    x: 200,
    width: 1,
    points: [
      { x: 0, y: 0, pressure: 1 },
      { x: 0, y: 1, pressure: 1 }
    ]
  };

  const result = createSymmetricFreehandShapes(onAxis, {
    mirrorX: true,
    axisX: 200
  });

  assert.equal(result.length, 1);
});

console.log(`\n${passed}/${passed + failures.length} drawing tests passed.`);

if (failures.length > 0) {
  process.exitCode = 1;
}
