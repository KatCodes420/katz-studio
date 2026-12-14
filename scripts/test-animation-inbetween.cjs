const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

const source = fs.readFileSync("src/animation/inbetween.ts", "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;

const moduleInstance = { exports: {} };
new Function("module", "exports", compiled)(
  moduleInstance,
  moduleInstance.exports
);

const { interpolateCelDrawing } = moduleInstance.exports;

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

function ids(prefix = "generated") {
  let index = 0;
  return () => `${prefix}-${++index}`;
}

function rect(id, patch = {}) {
  return {
    id,
    type: "rect",
    x: 10,
    y: 20,
    width: 100,
    height: 60,
    fill: "#000000",
    stroke: "#202020",
    strokeWidth: 4,
    ...patch,
  };
}

function freehand(id, points, patch = {}) {
  return {
    id,
    type: "freehand",
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    fill: "none",
    stroke: "#202020",
    strokeWidth: 4,
    pointGeometry: "stroke",
    points,
    ...patch,
  };
}

function drawing(id, shapes, patch = {}) {
  return {
    id,
    name: id,
    shapes,
    colorLayer: {
      id: `${id}-paint`,
      name: "Color",
      visible: true,
      opacity: 1,
      regions: [],
    },
    ...patch,
  };
}

test("Rectangle position, dimensions, colour and stroke width interpolate", () => {
  const result = interpolateCelDrawing(
    drawing("a", [rect("shape")]),
    drawing("b", [rect("shape", {
      x: 50,
      y: 60,
      width: 200,
      height: 100,
      fill: "#ffffff",
      strokeWidth: 8,
    })]),
    0.5,
    "middle",
    ids()
  );

  const shape = result.shapes[0];
  assert.equal(shape.x, 30);
  assert.equal(shape.y, 40);
  assert.equal(shape.width, 150);
  assert.equal(shape.height, 80);
  assert.equal(shape.fill, "#808080");
  assert.equal(shape.strokeWidth, 6);
});

test("Rotation follows the shortest angular path", () => {
  const result = interpolateCelDrawing(
    drawing("a", [rect("shape", { rotation: 350 })]),
    drawing("b", [rect("shape", { rotation: 10 })]),
    0.5,
    "middle",
    ids()
  );

  assert.ok(
    result.shapes[0].rotation === 0 ||
    result.shapes[0].rotation === 360
  );
});

test("Freehand points and pressure interpolate", () => {
  const result = interpolateCelDrawing(
    drawing("a", [freehand("ink", [
      { x: 0, y: 10, pressure: 0.2 },
      { x: 20, y: 30, pressure: 0.4 },
    ])]),
    drawing("b", [freehand("ink", [
      { x: 100, y: 110, pressure: 0.8 },
      { x: 120, y: 130, pressure: 1 },
    ])]),
    0.5,
    "middle",
    ids()
  );

  assert.deepEqual(result.shapes[0].points.map(point => ({
    x: point.x,
    y: point.y,
    pressure: point.pressure,
  })), [
    { x: 50, y: 60, pressure: 0.5 },
    { x: 70, y: 80, pressure: 0.7 },
  ]);
});

test("Equal-count strokes normalize uneven point spacing before morphing", () => {
  const result = interpolateCelDrawing(
    drawing("a", [freehand("ink", [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 100, y: 0 },
    ])]),
    drawing("b", [freehand("ink", [
      { x: 0, y: 10 },
      { x: 50, y: 10 },
      { x: 100, y: 10 },
    ])]),
    0.5,
    "middle",
    ids()
  );

  assert.deepEqual(
    result.shapes[0].points.map(point => point.x),
    [0, 50, 100]
  );
  assert.ok(result.shapes[0].points.every(point => point.y === 5));
});

test("Anime hair-strand S-curves preserve their bends across different sampling densities", () => {
  const sourcePoints = [
    { x: 0, y: 0 },
    { x: 25, y: 25 },
    { x: 50, y: -25 },
    { x: 75, y: 25 },
    { x: 100, y: 0 },
  ];

  const targetPoints = sourcePoints.flatMap((point, index) => {
    const shifted = { x: point.x, y: point.y + 10 };
    if (index === sourcePoints.length - 1) return [shifted];

    const next = sourcePoints[index + 1];
    return [
      shifted,
      {
        x: (point.x + next.x) / 2,
        y: (point.y + next.y) / 2 + 10,
      },
    ];
  });

  const result = interpolateCelDrawing(
    drawing("hair-a", [freehand("strand", sourcePoints)]),
    drawing("hair-b", [freehand("strand", targetPoints)]),
    0.5,
    "hair-middle",
    ids()
  );

  const points = result.shapes[0].points;

  assert.ok(points.length >= targetPoints.length);
  assert.ok(Math.abs(points[0].x) < 1e-8);
  assert.ok(Math.abs(points[0].y - 5) < 1e-8);
  assert.ok(Math.abs(points[points.length - 1].x - 100) < 1e-8);
  assert.ok(Math.abs(points[points.length - 1].y - 5) < 1e-8);
  assert.ok(points.every(point =>
    Number.isFinite(point.x) && Number.isFinite(point.y)
  ));
  assert.ok(Math.min(...points.map(point => point.y)) < -10);
  assert.ok(Math.max(...points.map(point => point.y)) > 20);

  for (let index = 1; index < points.length; index++) {
    assert.ok(
      points[index].x >= points[index - 1].x - 1e-8,
      "Hair-strand sample order should remain consistent"
    );
  }
});

test("Anime facial contours align reversed jawline paths with added samples", () => {
  const outline = [
    { x: 0, y: 0 },
    { x: 10, y: 20 },
    { x: 25, y: 34 },
    { x: 40, y: 40 },
    { x: 55, y: 34 },
    { x: 70, y: 20 },
    { x: 80, y: 0 },
  ];

  const denserReversedOutline = outline.flatMap((point, index) => {
    const shifted = { x: point.x, y: point.y + 12 };
    if (index === outline.length - 1) return [shifted];

    const next = outline[index + 1];
    return [
      shifted,
      {
        x: (point.x + next.x) / 2,
        y: (point.y + next.y) / 2 + 12,
      },
    ];
  }).reverse();

  const result = interpolateCelDrawing(
    drawing("face-a", [freehand("jawline", outline)]),
    drawing("face-b", [freehand("jawline", denserReversedOutline)]),
    0.5,
    "face-middle",
    ids()
  );

  const points = result.shapes[0].points;

  assert.ok(points.length >= denserReversedOutline.length);
  assert.ok(Math.abs(points[0].x) < 1e-8);
  assert.ok(Math.abs(points[0].y - 6) < 1e-8);
  assert.ok(Math.abs(points[points.length - 1].x - 80) < 1e-8);
  assert.ok(Math.abs(points[points.length - 1].y - 6) < 1e-8);

  for (let index = 1; index < points.length; index++) {
    assert.ok(
      points[index].x >= points[index - 1].x - 1e-8,
      "Jawline samples should follow the same left-to-right contour direction"
    );
  }

  assert.ok(points.every(point =>
    Number.isFinite(point.x) && Number.isFinite(point.y)
  ));
});

test("Clothing-fold strokes preserve tight creases and pressure variation", () => {
  const sourcePoints = [
    { x: 0, y: 0, pressure: 0.3 },
    { x: 30, y: 8, pressure: 0.5 },
    { x: 42, y: 38, pressure: 0.9 },
    { x: 50, y: 4, pressure: 0.7 },
    { x: 58, y: 38, pressure: 0.9 },
    { x: 70, y: 8, pressure: 0.5 },
    { x: 100, y: 0, pressure: 0.3 },
  ];

  const targetPoints = sourcePoints.flatMap((point, index) => {
    const shifted = { ...point, y: point.y + 8 };
    if (index === sourcePoints.length - 1) return [shifted];

    const next = sourcePoints[index + 1];
    return [
      shifted,
      {
        x: (point.x + next.x) / 2,
        y: (point.y + next.y) / 2 + 8,
        pressure: (point.pressure + next.pressure) / 2,
      },
    ];
  });

  const result = interpolateCelDrawing(
    drawing("fold-a", [freehand("fabric-fold", sourcePoints)]),
    drawing("fold-b", [freehand("fabric-fold", targetPoints)]),
    0.5,
    "fold-middle",
    ids()
  );

  const points = result.shapes[0].points;

  assert.ok(points.length >= targetPoints.length);
  assert.ok(points.some(point => point.y > 15));
  assert.ok(points.every(point =>
    Number.isFinite(point.x) &&
    Number.isFinite(point.y) &&
    Number.isFinite(point.pressure) &&
    point.pressure >= 0.3 &&
    point.pressure <= 0.9
  ));

  assert.ok(
    points.some(point => point.x > 40 && point.x < 60 && point.y > 15),
    "Tight fold geometry should remain visible around its creases"
  );
});

test("Long curved anime motion lines retain their shape within the point cap", () => {
  const sourcePoints = Array.from({ length: 2200 }, (_, index) => {
    const progress = index / 2199;
    return {
      x: progress * 5000,
      y: 30 * Math.sin(progress * Math.PI * 2),
    };
  });

  const result = interpolateCelDrawing(
    drawing("motion-a", [freehand("motion-line", sourcePoints)]),
    drawing("motion-b", [freehand("motion-line", [
      { x: 0, y: 10 },
      { x: 5000, y: 10 },
    ])]),
    0.5,
    "motion-middle",
    ids()
  );

  const points = result.shapes[0].points;

  assert.equal(points.length, 2048);
  assert.ok(Math.abs(points[0].x) < 1e-8);
  assert.ok(Math.abs(points[0].y - 5) < 1e-6);
  assert.ok(Math.abs(points[points.length - 1].x - 5000) < 1e-6);
  assert.ok(Math.abs(points[points.length - 1].y - 5) < 1e-6);
  assert.ok(points.every(point =>
    Number.isFinite(point.x) && Number.isFinite(point.y)
  ));
  assert.ok(Math.min(...points.map(point => point.y)) < -5);
  assert.ok(Math.max(...points.map(point => point.y)) > 15);
});

test("A single-point tap can morph into a multi-point freehand stroke", () => {
  const result = interpolateCelDrawing(
    drawing("tap", [freehand("ink", [
      { x: 0, y: 0, pressure: 0.2 },
    ])]),
    drawing("stroke", [freehand("ink", [
      { x: 0, y: 10, pressure: 0.4 },
      { x: 50, y: 10, pressure: 0.6 },
      { x: 100, y: 10, pressure: 0.8 },
    ])]),
    0.5,
    "tap-middle",
    ids()
  );

  const points = result.shapes[0].points;

  assert.equal(points.length, 3);
  assert.deepEqual(
    points.map(point => ({ x: point.x, y: point.y })),
    [
      { x: 0, y: 5 },
      { x: 25, y: 5 },
      { x: 50, y: 5 },
    ]
  );
  const expectedPressures = [0.3, 0.4, 0.5];
  assert.ok(
    points.every((point, index) =>
      Math.abs(point.pressure - expectedPressures[index]) < 1e-9
    ),
    "Resampled tap pressure should interpolate within floating-point tolerance"
  );
});

test("Freehand strokes with different point counts morph by arc length", () => {
  const result = interpolateCelDrawing(
    drawing("a", [freehand("ink", [
      { x: 0, y: 0, pressure: 0.2 },
      { x: 1, y: 0, pressure: 0.4 },
      { x: 100, y: 0, pressure: 0.6 },
    ])]),
    drawing("b", [freehand("ink", [
      { x: 0, y: 10, pressure: 0.4 },
      { x: 25, y: 10, pressure: 0.5 },
      { x: 50, y: 10, pressure: 0.6 },
      { x: 75, y: 10, pressure: 0.7 },
      { x: 100, y: 10, pressure: 0.8 },
    ])]),
    0.5,
    "middle",
    ids()
  );

  const points = result.shapes[0].points;
  assert.equal(points.length, 5);
  assert.deepEqual(
    points.map(point => Math.round(point.x * 100) / 100),
    [0, 25, 50, 75, 100]
  );
  assert.ok(points.every(point => Math.abs(point.y - 5) < 1e-8));
  assert.ok(Math.abs(points[2].pressure - 0.5494949495) < 1e-6);
});

test("Sharp turns receive more adaptive samples than straight sections", () => {
  const result = interpolateCelDrawing(
    drawing("a", [freehand("ink", [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
    ])]),
    drawing("b", [freehand("ink", [
      { x: 0, y: 10 },
      { x: 50, y: 10 },
      { x: 100, y: 10 },
      { x: 100, y: 110 },
    ])]),
    0.5,
    "middle",
    ids()
  );

  const points = result.shapes[0].points;

  // A quarter-turn adds samples beyond the four input control points.
  assert.equal(points.length, 6);

  // The added collinear point in the target must not shift the morph.
  assert.ok(points.every(point =>
    Math.abs(point.y - 5) < 1e-7 ||
    Math.abs(point.x - 100) < 1e-7
  ));

  const cornerNeighbors = points.filter(point =>
    Math.hypot(point.x - 100, point.y - 5) < 14
  );
  assert.ok(
    cornerNeighbors.length >= 2,
    "Samples should cluster on both sides of the sharp turn"
  );

  const spacing = points.slice(1).map((point, index) =>
    Math.hypot(
      point.x - points[index].x,
      point.y - points[index].y
    )
  );
  const sortedSpacing = [...spacing].sort((a, b) => a - b);
  const medianSpacing = sortedSpacing[
    Math.floor(sortedSpacing.length / 2)
  ];

  assert.ok(
    Math.min(...spacing) < medianSpacing * 0.6,
    "Spacing around the turn should be denser than along straight sections"
  );
});

test("Straight strokes retain uniform adaptive sampling", () => {
  const result = interpolateCelDrawing(
    drawing("a", [freehand("ink", [
      { x: 0, y: 0 },
      { x: 50, y: 0 },
      { x: 100, y: 0 },
    ])]),
    drawing("b", [freehand("ink", [
      { x: 0, y: 10 },
      { x: 25, y: 10 },
      { x: 75, y: 10 },
      { x: 100, y: 10 },
    ])]),
    0.5,
    "middle",
    ids()
  );

  const points = result.shapes[0].points;
  assert.equal(points.length, 4);
  assert.ok(points.every(point => Math.abs(point.y - 5) < 1e-8));

  const spacing = points.slice(1).map((point, index) =>
    point.x - points[index].x
  );

  assert.ok(
    Math.max(...spacing) - Math.min(...spacing) < 1e-8,
    "Straight paths should retain even point spacing"
  );
});

test("Adaptive stroke sampling preserves density over a longer path", () => {
  const result = interpolateCelDrawing(
    drawing("a", [freehand("ink", [
      { x: 0, y: 0 },
      { x: 200, y: 0 },
    ])]),
    drawing("b", [freehand("ink", [
      { x: 0, y: 10 },
      { x: 10, y: 10 },
      { x: 20, y: 10 },
      { x: 30, y: 10 },
    ])]),
    0.5,
    "middle",
    ids()
  );

  assert.equal(
    result.shapes[0].points.length,
    21,
    "The denser source path should provide enough samples across the longer path"
  );
});

test("Resampling aligns reversed stroke directions by their endpoints", () => {
  const result = interpolateCelDrawing(
    drawing("a", [freehand("ink", [
      { x: 0, y: 0 },
      { x: 50, y: 0 },
      { x: 100, y: 0 },
    ])]),
    drawing("b", [freehand("ink", [
      { x: 100, y: 10 },
      { x: 75, y: 10 },
      { x: 50, y: 10 },
      { x: 25, y: 10 },
      { x: 0, y: 10 },
    ])]),
    0.5,
    "middle",
    ids()
  );

  const points = result.shapes[0].points;
  assert.equal(points.length, 5);
  assert.deepEqual(
    points.map(point => Math.round(point.x)),
    [0, 25, 50, 75, 100]
  );
  assert.ok(points.every(point => Math.abs(point.y - 5) < 1e-8));
});

test("Resampled freehand points preserve normalized skin weights", () => {
  const result = interpolateCelDrawing(
    drawing("a", [freehand("ink", [
      {
        x: 0, y: 0,
        skinWeights: [{ boneId: "root", weight: 1 }],
      },
      {
        x: 100, y: 0,
        skinWeights: [{ boneId: "root", weight: 1 }],
      },
    ])]),
    drawing("b", [freehand("ink", [
      {
        x: 0, y: 10,
        skinWeights: [{ boneId: "arm", weight: 1 }],
      },
      {
        x: 50, y: 10,
        skinWeights: [{ boneId: "arm", weight: 1 }],
      },
      {
        x: 100, y: 10,
        skinWeights: [{ boneId: "arm", weight: 1 }],
      },
    ])]),
    0.5,
    "middle",
    ids()
  );

  const points = result.shapes[0].points;
  assert.equal(points.length, 3);

  for (const point of points) {
    const weights = point.skinWeights;
    assert.ok(weights?.length);
    assert.ok(
      Math.abs(weights.reduce((sum, item) => sum + item.weight, 0) - 1) < 1e-9
    );
    assert.ok(Math.abs(weights.find(item => item.boneId === "root").weight - 0.5) < 1e-9);
    assert.ok(Math.abs(weights.find(item => item.boneId === "arm").weight - 0.5) < 1e-9);
  }
});

test("Different Bezier point counts still cross-fade to protect topology", () => {
  const result = interpolateCelDrawing(
    drawing("a", [freehand("curve", [
      { x: 0, y: 0 },
      { x: 10, y: 20 },
      { x: 20, y: 20 },
      { x: 30, y: 0 },
    ], { pointGeometry: "bezier" })]),
    drawing("b", [freehand("curve", [
      { x: 100, y: 100 },
      { x: 110, y: 120 },
      { x: 120, y: 120 },
      { x: 130, y: 100 },
      { x: 140, y: 100 },
    ], { pointGeometry: "bezier" })]),
    0.5,
    "middle",
    ids()
  );

  assert.equal(result.shapes.length, 2);
  assert.deepEqual(
    result.shapes.map(shape => shape.opacity),
    [50, 50]
  );
});

test("Bézier control points interpolate without changing topology", () => {
  const sourcePoints = [
    { x: 0, y: 0 },
    { x: 10, y: 20 },
    { x: 20, y: 20 },
    { x: 30, y: 0 },
  ];
  const targetPoints = [
    { x: 100, y: 100 },
    { x: 110, y: 120 },
    { x: 120, y: 120 },
    { x: 130, y: 100 },
  ];

  const result = interpolateCelDrawing(
    drawing("a", [freehand("curve", sourcePoints, {
      pointGeometry: "bezier",
    })]),
    drawing("b", [freehand("curve", targetPoints, {
      pointGeometry: "bezier",
    })]),
    0.5,
    "middle",
    ids()
  );

  assert.equal(result.shapes[0].points.length, 4);
  assert.deepEqual(result.shapes[0].points[1], { x: 60, y: 70 });
});

test("Interpolated skin weights remain normalized and capped at four bones", () => {
  const sourceWeights = [
    { boneId: "root", weight: 1 },
  ];
  const targetWeights = [
    { boneId: "arm", weight: 0.5 },
    { boneId: "root", weight: 0.5 },
  ];

  const result = interpolateCelDrawing(
    drawing("a", [freehand("ink", [{
      x: 0, y: 0, skinWeights: sourceWeights,
    }])]),
    drawing("b", [freehand("ink", [{
      x: 20, y: 20, skinWeights: targetWeights,
    }])]),
    0.5,
    "middle",
    ids()
  );

  const weights = result.shapes[0].points[0].skinWeights;
  assert.equal(weights.length, 2);
  assert.ok(Math.abs(weights.reduce((sum, item) => sum + item.weight, 0) - 1) < 1e-9);
  assert.ok(Math.abs(weights.find(item => item.boneId === "root").weight - 0.75) < 1e-9);
  assert.ok(Math.abs(weights.find(item => item.boneId === "arm").weight - 0.25) < 1e-9);
});

test("Incompatible shape types cross-fade instead of corrupting geometry", () => {
  const result = interpolateCelDrawing(
    drawing("a", [rect("source")]),
    drawing("b", [{
      ...rect("target"),
      type: "ellipse",
    }]),
    0.25,
    "middle",
    ids()
  );

  assert.equal(result.shapes.length, 2);
  assert.equal(result.shapes[0].type, "rect");
  assert.equal(result.shapes[1].type, "ellipse");
  assert.equal(result.shapes[0].opacity, 75);
  assert.equal(result.shapes[1].opacity, 25);
  assert.notEqual(result.shapes[0].id, result.shapes[1].id);
});

test("Unmatched source and target shapes fade independently", () => {
  const sourceExtra = interpolateCelDrawing(
    drawing("a", [
      rect("matched-source"),
      rect("source-only", { x: 200 }),
    ]),
    drawing("b", [
      rect("matched-target", { x: 50 }),
    ]),
    0.4,
    "source-extra",
    ids()
  );

  assert.equal(sourceExtra.shapes.length, 2);
  assert.deepEqual(
    sourceExtra.shapes.map(shape => shape.opacity),
    [100, 60]
  );
  assert.equal(sourceExtra.shapes[0].x, 26);

  const targetExtra = interpolateCelDrawing(
    drawing("a", [rect("matched-source")]),
    drawing("b", [
      rect("matched-target", { x: 50 }),
      rect("target-only", { x: 200 }),
    ]),
    0.4,
    "target-extra",
    ids()
  );

  assert.equal(targetExtra.shapes.length, 2);
  assert.deepEqual(
    targetExtra.shapes.map(shape => shape.opacity),
    [100, 40]
  );
});

test("Changed text content cross-fades rather than morphing glyphs", () => {
  const result = interpolateCelDrawing(
    drawing("a", [rect("source", {
      type: "text",
      text: "Open",
    })]),
    drawing("b", [rect("target", {
      type: "text",
      text: "Close",
    })]),
    0.5,
    "middle",
    ids()
  );

  assert.equal(result.shapes.length, 2);
  assert.deepEqual(
    result.shapes.map(shape => shape.opacity),
    [50, 50]
  );
});

test("Compatible gradient stops and geometry interpolate", () => {
  const gradient = (color, radius) => ({
    type: "linear",
    angle: 0,
    centerX: 20,
    centerY: 30,
    radius,
    stops: [
      { id: "stop-a", color, offset: 0 },
      { id: "stop-b", color: "#ffffff", offset: 1 },
    ],
  });

  const result = interpolateCelDrawing(
    drawing("a", [rect("shape", {
      fillGradient: gradient("#000000", 10),
    })]),
    drawing("b", [rect("shape", {
      fillGradient: gradient("#ffffff", 30),
    })]),
    0.5,
    "middle",
    ids()
  );

  assert.equal(result.shapes[0].fillGradient.radius, 20);
  assert.equal(result.shapes[0].fillGradient.stops[0].color, "#808080");
  assert.notEqual(
    result.shapes[0].fillGradient.stops[0].id,
    "stop-a"
  );
});

test("Matching paint regions interpolate independently with new IDs", () => {
  const paint = (id, x) => ({
    id: `${id}-paint`,
    name: "Color",
    visible: true,
    opacity: 1,
    regions: [{
      id: "region",
      name: "Uniform",
      swatchId: "swatch-a",
      points: [
        { x, y: 10 },
        { x: x + 20, y: 10 },
        { x: x + 10, y: 30 },
      ],
      bounds: { x, y: 10, width: 20, height: 20 },
    }],
  });

  const result = interpolateCelDrawing(
    drawing("a", [], { colorLayer: paint("a", 0) }),
    drawing("b", [], { colorLayer: paint("b", 100) }),
    0.5,
    "middle",
    ids()
  );

  const region = result.colorLayer.regions[0];
  assert.equal(region.points[0].x, 50);
  assert.equal(region.bounds.x, 50);
  assert.notEqual(region.id, "region");
  assert.equal(result.colorLayer.id, "middle-paint");
});

test("Paint layer opacity interpolates and visibility remains valid", () => {
  const result = interpolateCelDrawing(
    drawing("a", [], {
      colorLayer: {
        id: "a-paint", name: "Color", visible: true,
        opacity: 0.2, regions: [],
      },
    }),
    drawing("b", [], {
      colorLayer: {
        id: "b-paint", name: "Color", visible: false,
        opacity: 0.8, regions: [],
      },
    }),
    0.5,
    "middle",
    ids()
  );

  assert.equal(result.colorLayer.opacity, 0.5);
  assert.equal(result.colorLayer.visible, false);
});

test("Compatible mesh deformers interpolate their control offsets", () => {
  const mesh = x => ({
    version: 1,
    columns: 2,
    rows: 2,
    offsets: Array.from({ length: 4 }, () => ({ x, y: x * 2 })),
  });

  const result = interpolateCelDrawing(
    drawing("a", [], { meshDeformer: mesh(0) }),
    drawing("b", [], { meshDeformer: mesh(20) }),
    0.5,
    "middle",
    ids()
  );

  assert.deepEqual(result.meshDeformer.offsets[0], { x: 10, y: 20 });
});

test("Generated shape and point identities are independent of key poses", () => {
  const source = drawing("a", [freehand("same", [
    { x: 0, y: 0, skinWeights: [{ boneId: "root", weight: 1 }] },
  ])]);
  const target = drawing("b", [freehand("same", [
    { x: 20, y: 20, skinWeights: [{ boneId: "root", weight: 1 }] },
  ])]);

  const result = interpolateCelDrawing(source, target, 0.5, "middle", ids());

  assert.notEqual(result.shapes[0].id, source.shapes[0].id);
  assert.notEqual(result.shapes[0].points[0], source.shapes[0].points[0]);
  assert.notEqual(
    result.shapes[0].points[0].skinWeights,
    source.shapes[0].points[0].skinWeights
  );
  assert.equal(source.shapes[0].points[0].x, 0);
  assert.equal(target.shapes[0].points[0].x, 20);
});

test("Interpolation clamps progress and safely handles non-finite values", () => {
  const source = drawing("a", [rect("shape", { x: 10 })]);
  const target = drawing("b", [rect("shape", { x: 90 })]);

  const before = interpolateCelDrawing(source, target, -5, "before", ids());
  const after = interpolateCelDrawing(source, target, 5, "after", ids());
  const invalid = interpolateCelDrawing(source, target, NaN, "invalid", ids());

  assert.equal(before.shapes[0].x, 10);
  assert.equal(after.shapes[0].x, 90);
  assert.equal(invalid.shapes[0].x, 50);
});

if (failures.length) {
  console.error(`\n${failures.length} in-between tests failed.`);
  process.exitCode = 1;
} else {
  console.log(`\n${passed}/${passed} vector in-between tests passed.`);
}
