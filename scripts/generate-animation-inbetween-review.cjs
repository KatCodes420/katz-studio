const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

function loadTypeScriptModule(filename) {
  const source = fs.readFileSync(filename, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;

  const instance = { exports: {} };
  new Function("module", "exports", compiled)(
    instance,
    instance.exports,
  );
  return instance.exports;
}

const { interpolateCelDrawing } = loadTypeScriptModule(
  "src/animation/inbetween.ts",
);
const {
  buildStrokeSegments,
  getStrokeMetrics,
} = loadTypeScriptModule("src/editor/stroke.ts");

if (!interpolateCelDrawing || !buildStrokeSegments || !getStrokeMetrics) {
  throw new Error("Could not load the animation interpolation or stroke renderer.");
}

let generatedId = 0;
const makeId = () => `review-${++generatedId}`;

function point(x, y, pressure = 0.7) {
  return { x, y, pressure };
}

function densify(points, subdivisions = 2) {
  const result = [];

  for (let index = 0; index < points.length - 1; index++) {
    const a = points[index];
    const b = points[index + 1];

    for (let step = 0; step < subdivisions; step++) {
      const t = step / subdivisions;
      result.push({
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        pressure: (a.pressure ?? 0.7) +
          ((b.pressure ?? 0.7) - (a.pressure ?? 0.7)) * t,
      });
    }
  }

  result.push({ ...points[points.length - 1] });
  return result;
}

function shape(id, points, style) {
  return {
    id,
    type: "freehand",
    x: 0,
    y: 0,
    width: 1,
    height: 1,
    fill: "none",
    stroke: style.color,
    strokeWidth: style.strokeWidth,
    pointGeometry: "stroke",
    brushType: style.brush,
    points,
    pressureSizeSensitivity: style.pressureSizeSensitivity,
    pressureOpacitySensitivity: style.pressureOpacitySensitivity,
    speedSizeSensitivity: 0,
    tiltSensitivity: 0,
    strokeTaperStart: style.taperStart,
    strokeTaperEnd: style.taperEnd,
  };
}

function drawing(id, vectorShape) {
  return {
    id,
    name: id,
    shapes: [vectorShape],
    colorLayer: {
      id: `${id}-paint`,
      name: "Color",
      visible: true,
      opacity: 1,
      regions: [],
    },
  };
}

const hairStyle = {
  color: "#202638",
  strokeWidth: 6,
  brush: "pen",
  pressureSizeSensitivity: 82,
  pressureOpacitySensitivity: 8,
  taperStart: 18,
  taperEnd: 32,
};

const faceStyle = {
  color: "#26364b",
  strokeWidth: 5,
  brush: "pencil",
  pressureSizeSensitivity: 70,
  pressureOpacitySensitivity: 12,
  taperStart: 5,
  taperEnd: 5,
};

const foldStyle = {
  color: "#343849",
  strokeWidth: 5.5,
  brush: "pen",
  pressureSizeSensitivity: 90,
  pressureOpacitySensitivity: 8,
  taperStart: 12,
  taperEnd: 18,
};

const motionStyle = {
  color: "#263b57",
  strokeWidth: 3.8,
  brush: "marker",
  pressureSizeSensitivity: 45,
  pressureOpacitySensitivity: 5,
  taperStart: 20,
  taperEnd: 20,
};

const hairSource = [
  point(0.08, 0.76, 0.3),
  point(0.19, 0.49, 0.55),
  point(0.34, 0.23, 0.75),
  point(0.49, 0.37, 0.88),
  point(0.63, 0.69, 0.95),
  point(0.79, 0.81, 0.7),
  point(0.94, 0.58, 0.25),
];

const hairTarget = densify([
  point(0.07, 0.71, 0.25),
  point(0.20, 0.43, 0.55),
  point(0.37, 0.29, 0.8),
  point(0.54, 0.46, 1),
  point(0.70, 0.73, 0.75),
  point(0.93, 0.62, 0.2),
], 2).reverse();

const faceSource = [
  point(0.08, 0.19, 0.5),
  point(0.13, 0.42, 0.65),
  point(0.24, 0.69, 0.8),
  point(0.40, 0.87, 0.9),
  point(0.50, 0.91, 0.95),
  point(0.60, 0.87, 0.9),
  point(0.76, 0.69, 0.8),
  point(0.87, 0.42, 0.65),
  point(0.92, 0.19, 0.5),
];

const faceTarget = densify([
  point(0.07, 0.18, 0.45),
  point(0.15, 0.45, 0.65),
  point(0.27, 0.72, 0.82),
  point(0.42, 0.85, 0.9),
  point(0.52, 0.88, 0.95),
  point(0.65, 0.83, 0.85),
  point(0.79, 0.65, 0.7),
  point(0.90, 0.38, 0.5),
], 2).reverse();

const foldSource = [
  point(0.06, 0.18, 0.25),
  point(0.28, 0.27, 0.48),
  point(0.42, 0.76, 0.94),
  point(0.50, 0.24, 0.7),
  point(0.58, 0.76, 0.95),
  point(0.73, 0.27, 0.5),
  point(0.94, 0.17, 0.25),
];

const foldTarget = densify([
  point(0.06, 0.21, 0.25),
  point(0.26, 0.32, 0.5),
  point(0.40, 0.82, 0.95),
  point(0.51, 0.28, 0.72),
  point(0.62, 0.80, 0.95),
  point(0.75, 0.31, 0.5),
  point(0.94, 0.20, 0.25),
], 3);

const motionSource = Array.from({ length: 64 }, (_, index) => {
  const t = index / 63;
  return point(
    0.05 + t * 0.9,
    0.5 + 0.25 * Math.sin(t * Math.PI * 2.2) -
      0.12 * Math.sin(t * Math.PI * 4.4),
    0.25 + 0.7 * Math.sin(Math.PI * t),
  );
});

const motionTarget = Array.from({ length: 9 }, (_, index) => {
  const t = index / 8;
  return point(
    0.05 + t * 0.9,
    0.55 - 0.16 * Math.sin(t * Math.PI * 2.2) +
      0.05 * Math.sin(t * Math.PI * 4.4),
    0.25 + 0.7 * Math.sin(Math.PI * t),
  );
});

const scenarios = [
  {
    name: "HAIR STRANDS",
    detail: "S-curve · tapered tips · reversed target direction",
    source: drawing("hair-source", shape("hair", hairSource, hairStyle)),
    target: drawing("hair-target", shape("hair", hairTarget, hairStyle)),
  },
  {
    name: "FACIAL CONTOURS",
    detail: "Jawline · cheek · chin · reversed target direction",
    source: drawing("face-source", shape("face", faceSource, faceStyle)),
    target: drawing("face-target", shape("face", faceTarget, faceStyle)),
  },
  {
    name: "CLOTHING FOLDS",
    detail: "Tight creases · pressure variation · fabric bends",
    source: drawing("fold-source", shape("fold", foldSource, foldStyle)),
    target: drawing("fold-target", shape("fold", foldTarget, foldStyle)),
  },
  {
    name: "MOTION LINES",
    detail: "Long curved stroke · sparse target samples · taper",
    source: drawing("motion-source", shape("motion", motionSource, motionStyle)),
    target: drawing("motion-target", shape("motion", motionTarget, motionStyle)),
  },
];

const stages = [0, 0.25, 0.5, 0.75, 1];

function escapeXml(value) {
  return String(value).replace(/[<>&"']/g, character => ({
    "<": "&lt;",
    ">": "&gt;",
    "&": "&amp;",
    '"': "&quot;",
    "'": "&apos;",
  })[character]);
}

function brushAppearance(brush) {
  switch (brush ?? "pen") {
    case "pencil":
      return { width: 0.7, opacity: 0.85 };
    case "marker":
      return { width: 2.2, opacity: 0.8 };
    case "highlighter":
      return { width: 4, opacity: 0.28 };
    case "airbrush":
      return { width: 3, opacity: 0.3 };
    default:
      return { width: 1, opacity: 1 };
  }
}

function renderShape(vectorShape, x, y, width, height, options = {}) {
  const style = scenarios
    .flatMap(item => [
      item.source.shapes[0],
      item.target.shapes[0],
    ])
    .find(item => item.stroke === vectorShape.stroke) ?? vectorShape;

  const innerWidth = width - 28;
  const innerHeight = height - 46;
  const insetX = x + 14;
  const insetY = y + 34;

  const pixelPoints = (vectorShape.points ?? []).map(item => ({
    ...item,
    x: insetX + item.x * innerWidth,
    y: insetY + item.y * innerHeight,
  }));

  const appearance = brushAppearance(style.brushType);
  const dynamics = {
    pressureSizeSensitivity: vectorShape.pressureSizeSensitivity ?? 0,
    pressureOpacitySensitivity: vectorShape.pressureOpacitySensitivity ?? 0,
    speedSizeSensitivity: vectorShape.speedSizeSensitivity ?? 0,
    tiltSensitivity: vectorShape.tiltSensitivity ?? 0,
    taperStart: vectorShape.strokeTaperStart ?? 0,
    taperEnd: vectorShape.strokeTaperEnd ?? 0,
    calligraphy: style.brushType === "calligraphy",
  };
  const displayColor = options.color ?? vectorShape.stroke;
  const opacityMultiplier = options.opacityMultiplier ?? 1;
  const dash = options.dashed ? ' stroke-dasharray="4 4"' : "";

  const baseWidth = vectorShape.strokeWidth * appearance.width;
  const baseOpacity = appearance.opacity;

  const segments = buildStrokeSegments(
    pixelPoints,
    baseWidth,
    baseOpacity,
    dynamics,
  );

  const lines = segments.map(segment =>
    `<line x1="${segment.x1.toFixed(3)}" y1="${segment.y1.toFixed(3)}" ` +
    `x2="${segment.x2.toFixed(3)}" y2="${segment.y2.toFixed(3)}" ` +
    `stroke="${escapeXml(displayColor)}" ` +
    `stroke-width="${segment.width.toFixed(3)}" ` +
    `stroke-opacity="${(segment.opacity * opacityMultiplier).toFixed(3)}"` +
    `${dash} stroke-linecap="round"/>`
  ).join("");

  let dab = "";
  if (pixelPoints.length === 1) {
    const metrics = getStrokeMetrics(
      pixelPoints[0],
      baseWidth,
      baseOpacity,
      dynamics,
    );
    dab =
      `<circle cx="${pixelPoints[0].x}" cy="${pixelPoints[0].y}" ` +
      `r="${metrics.width / 2}" fill="${escapeXml(displayColor)}" ` +
      `fill-opacity="${metrics.opacity * opacityMultiplier}"/>`;
  }

  return `<g>${dab}${lines}</g>`;
}

const cellWidth = 250;
const cellHeight = 166;
const labelWidth = 170;
const gapX = 12;
const gapY = 18;
const margin = 28;
const firstX = margin + labelWidth;
const firstY = 128;
const sheetWidth = margin * 2 + labelWidth +
  5 * cellWidth + 4 * gapX;
const sheetHeight = firstY + 4 * cellHeight + 3 * gapY + 36;

let svg = [
  `<svg xmlns="http://www.w3.org/2000/svg" width="${sheetWidth}" height="${sheetHeight}" viewBox="0 0 ${sheetWidth} ${sheetHeight}">`,
  `<rect width="100%" height="100%" fill="#edf0f5"/>`,
  `<text x="${margin}" y="42" font-family="Arial,sans-serif" font-size="27" font-weight="700" fill="#192337">KATZ STUDIO · ANIME STROKE MORPH REVIEW</text>`,
  `<text x="${margin}" y="70" font-family="Arial,sans-serif" font-size="13" fill="#526075">Matching adaptive samples at every stage · pressure-aware brush rendering · synthetic review fixtures</text>`,
  `<text x="${margin}" y="96" font-family="Arial,sans-serif" font-size="11" fill="#526075"><tspan fill="#16866f" font-weight="700">TEAL DASHED</tspan> = resampled source     <tspan fill="#d47a35" font-weight="700">ORANGE DASHED</tspan> = resampled target     <tspan fill="#26364b" font-weight="700">SOLID</tspan> = generated in-between</text>`,
];

stages.forEach((progress, index) => {
  const x = firstX + index * (cellWidth + gapX);
  svg.push(
    `<text x="${x + cellWidth / 2}" y="111" text-anchor="middle" font-family="Arial,sans-serif" font-size="15" font-weight="700" fill="#34445d">${Math.round(progress * 100)}%</text>`,
  );
});

const summary = [];

scenarios.forEach((scenario, rowIndex) => {
  const rowY = firstY + rowIndex * (cellHeight + gapY);

  // Obtain the exact endpoint samples used by the interpolator.
  const sourceCorrespondence = interpolateCelDrawing(
    scenario.source,
    scenario.target,
    0,
    `review-${rowIndex}-source-reference`,
    makeId,
  ).shapes[0];

  const targetCorrespondence = interpolateCelDrawing(
    scenario.source,
    scenario.target,
    1,
    `review-${rowIndex}-target-reference`,
    makeId,
  ).shapes[0];

  svg.push(
    `<text x="${margin}" y="${rowY + 24}" font-family="Arial,sans-serif" font-size="14" font-weight="700" fill="#24334a">${escapeXml(scenario.name)}</text>`,
    `<text x="${margin}" y="${rowY + 44}" font-family="Arial,sans-serif" font-size="10" fill="#68768b">${escapeXml(scenario.detail)}</text>`,
  );

  stages.forEach((progress, columnIndex) => {
    const x = firstX + columnIndex * (cellWidth + gapX);
    const currentDrawing = interpolateCelDrawing(
      scenario.source,
      scenario.target,
      progress,
      `review-${rowIndex}-${columnIndex}`,
      makeId,
    );

    const currentShape = currentDrawing.shapes[0];
    const pointCount = currentShape.points?.length ?? 0;
    const isIntermediate = progress > 0 && progress < 1;

    const sourceGhost = isIntermediate
      ? renderShape(
          sourceCorrespondence,
          x, rowY, cellWidth, cellHeight,
          { color: "#16866f", opacityMultiplier: 0.48 * (1 - progress), dashed: true },
        )
      : "";
    const targetGhost = isIntermediate
      ? renderShape(
          targetCorrespondence,
          x, rowY, cellWidth, cellHeight,
          { color: "#d47a35", opacityMultiplier: 0.48 * progress, dashed: true },
        )
      : "";

    summary.push({
      scenario: scenario.name,
      progress: `${Math.round(progress * 100)}%`,
      points: pointCount,
    });

    svg.push(
      `<g>`,
      `<rect x="${x}" y="${rowY}" width="${cellWidth}" height="${cellHeight}" rx="7" fill="#ffffff" stroke="#cbd3df"/>`,
      `<rect x="${x + 1}" y="${rowY + 1}" width="${cellWidth - 2}" height="22" rx="6" fill="#f7f8fb"/>`,
      `<text x="${x + 12}" y="${rowY + 16}" font-family="Arial,sans-serif" font-size="10" fill="#68768b">${pointCount} samples</text>`,
      `<line x1="${x + 12}" y1="${rowY + 30}" x2="${x + cellWidth - 12}" y2="${rowY + 30}" stroke="#eef0f4"/>`,
      sourceGhost,
      targetGhost,
      renderShape(currentShape, x, rowY, cellWidth, cellHeight),
      `</g>`,
    );
  });
});

svg.push(
  `<text x="${margin}" y="${sheetHeight - 13}" font-family="Arial,sans-serif" font-size="10" fill="#69778d">Review at 100% zoom. Look for silhouette wobble, corner pinching, pressure discontinuities and endpoint drift. These are synthetic fixtures, not production character drawings.</text>`,
  `</svg>`,
);

const outputDirectory = path.join("exports");
fs.mkdirSync(outputDirectory, { recursive: true });

const outputPath = path.join(
  outputDirectory,
  "animation-inbetween-curvature-review.svg",
);

fs.writeFileSync(outputPath, svg.join("\n"), "utf8");

console.log(`PASS: Generated visual review sheet: ${outputPath}`);
console.log(`Dimensions: ${sheetWidth} × ${sheetHeight}`);
console.log(`Previews: ${summary.length}`);


for (const item of summary) {
  console.log(
    `  ${item.scenario.padEnd(19)} ${item.progress.padStart(3)}  ${item.points} points`,
  );
}

// Build a separate looping playback preview using the real interpolator.
const playbackFrames = [
  ...Array.from({ length: 21 }, (_, index) => index / 20),
  ...Array.from({ length: 19 }, (_, index) => (19 - index) / 20),
];

const playbackDuration = 2;
const playbackCellWidth = 520;
const playbackCellHeight = 310;
const playbackGapX = 22;
const playbackGapY = 18;
const playbackMargin = 28;
const playbackFirstY = 112;
const playbackWidth =
  playbackMargin * 2 + playbackCellWidth * 2 + playbackGapX;
const playbackHeight =
  playbackFirstY + playbackCellHeight * 2 + playbackGapY + 36;

let playbackSvg = [
  `<svg xmlns="http://www.w3.org/2000/svg" width="${playbackWidth}" height="${playbackHeight}" viewBox="0 0 ${playbackWidth} ${playbackHeight}">`,
  `<rect width="100%" height="100%" fill="#edf0f5"/>`,
  `<text x="${playbackMargin}" y="42" font-family="Arial,sans-serif" font-size="27" font-weight="700" fill="#192337">KATZ STUDIO · IN-BETWEEN PLAYBACK</text>`,
  `<text x="${playbackMargin}" y="70" font-family="Arial,sans-serif" font-size="13" fill="#526075">Automatic ping-pong loop · 20 fps · real adaptive interpolation and pressure-aware rendering</text>`,
  `<text x="${playbackMargin}" y="94" font-family="Arial,sans-serif" font-size="11" fill="#526075"><tspan fill="#16866f" font-weight="700">TEAL DASHED</tspan> = resampled source <tspan fill="#d47a35" font-weight="700">ORANGE DASHED</tspan> = resampled target <tspan fill="#26364b" font-weight="700">SOLID</tspan> = playback</text>`,
];

scenarios.forEach((scenario, scenarioIndex) => {
  const column = scenarioIndex % 2;
  const row = Math.floor(scenarioIndex / 2);
  const x = playbackMargin + column * (playbackCellWidth + playbackGapX);
  const y = playbackFirstY + row * (playbackCellHeight + playbackGapY);

  const sourceCorrespondence = interpolateCelDrawing(
    scenario.source,
    scenario.target,
    0,
    `playback-${scenarioIndex}-source`,
    makeId,
  ).shapes[0];

  const targetCorrespondence = interpolateCelDrawing(
    scenario.source,
    scenario.target,
    1,
    `playback-${scenarioIndex}-target`,
    makeId,
  ).shapes[0];

  playbackSvg.push(
    `<g>`,
    `<rect x="${x}" y="${y}" width="${playbackCellWidth}" height="${playbackCellHeight}" rx="8" fill="#ffffff" stroke="#cbd3df"/>`,
    `<rect x="${x + 1}" y="${y + 1}" width="${playbackCellWidth - 2}" height="28" rx="7" fill="#f7f8fb"/>`,
    `<text x="${x + 12}" y="${y + 19}" font-family="Arial,sans-serif" font-size="12" font-weight="700" fill="#24334a">${escapeXml(scenario.name)}</text>`,
    `<text x="${x + 12}" y="${y + 43}" font-family="Arial,sans-serif" font-size="10" fill="#68768b">${escapeXml(scenario.detail)}</text>`,
    renderShape(
      sourceCorrespondence,
      x, y, playbackCellWidth, playbackCellHeight,
      { color: "#16866f", opacityMultiplier: 0.13, dashed: true },
    ),
    renderShape(
      targetCorrespondence,
      x, y, playbackCellWidth, playbackCellHeight,
      { color: "#d47a35", opacityMultiplier: 0.13, dashed: true },
    ),
  );

  playbackFrames.forEach((progress, frameIndex) => {
    const start = frameIndex / playbackFrames.length;
    const end = (frameIndex + 1) / playbackFrames.length;

    let keyTimes;
    let values;

    if (frameIndex === 0) {
      keyTimes = `0;${end};1`;
      values = "1;0;0";
    } else if (frameIndex === playbackFrames.length - 1) {
      keyTimes = `0;${start};1`;
      values = "0;1;1";
    } else {
      keyTimes = `0;${start};${end};1`;
      values = "0;1;0;0";
    }

    const currentDrawing = interpolateCelDrawing(
      scenario.source,
      scenario.target,
      progress,
      `playback-${scenarioIndex}-frame-${frameIndex}`,
      makeId,
    );

    const currentShape = currentDrawing.shapes[0];

    playbackSvg.push(
      `<g opacity="${frameIndex === 0 ? 1 : 0}">`,
      `<animate attributeName="opacity" values="${values}" keyTimes="${keyTimes}" calcMode="discrete" dur="${playbackDuration}s" repeatCount="indefinite"/>`,
      `<text x="${x + playbackCellWidth - 12}" y="${y + 19}" text-anchor="end" font-family="Arial,sans-serif" font-size="11" font-weight="700" fill="#526075">${Math.round(progress * 100)}%</text>`,
      renderShape(currentShape, x, y, playbackCellWidth, playbackCellHeight),
      `</g>`,
    );
  });

  playbackSvg.push(`</g>`);
});

playbackSvg.push(
  `<text x="${playbackMargin}" y="${playbackHeight - 13}" font-family="Arial,sans-serif" font-size="10" fill="#69778d">The loop moves from source to target and back. Watch for line wobble, shape pinching, pressure changes and endpoint drift.</text>`,
  `</svg>`,
);

const playbackOutputPath = path.join(
  outputDirectory,
  "animation-inbetween-playback.svg",
);

fs.writeFileSync(playbackOutputPath, playbackSvg.join("\n"), "utf8");

console.log(`PASS: Generated looping playback: ${playbackOutputPath}`);
console.log(`Playback: ${playbackFrames.length} frames · 20 fps · ${playbackDuration}s per loop`);
