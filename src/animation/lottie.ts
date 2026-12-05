import {
  ANIMATION_HEIGHT,
  ANIMATION_WIDTH,
  evaluateAnimationTransform,
  type AnimationObject,
  type AnimationTransform
} from "./model";

export type LottieProject = {
  width: number;
  height: number;
  duration: number;
  fps: number;
  background?: string;
  objects: AnimationObject[];
};

type Sample = {
  frame: number;
  transform: AnimationTransform;
};

function colorToLottie(hex: string): number[] {
  const normalized = /^#[0-9a-f]{6}$/i.test(hex) ? hex : "#ffffff";
  return [
    parseInt(normalized.slice(1, 3), 16) / 255,
    parseInt(normalized.slice(3, 5), 16) / 255,
    parseInt(normalized.slice(5, 7), 16) / 255
  ];
}

function samplesFor(
  object: AnimationObject,
  fps: number,
  frameCount: number
): Sample[] {
  const samples: Sample[] = [];

  // Sample the evaluated curve at every output frame so easing
  // and hold transitions are preserved in exported animations.
  for (let frame = 0; frame <= frameCount; frame++) {
    samples.push({
      frame,
      transform: evaluateAnimationTransform(object, frame / fps)
    });
  }

  return samples;
}
function lottieProperty(
  samples: Sample[],
  read: (transform: AnimationTransform) => number[]
): Record<string, unknown> {
  const values = samples.map(sample => ({
    frame: sample.frame,
    value: read(sample.transform)
  }));

  if (values.length <= 1) {
    return { a: 0, k: values[0]?.value || [] };
  }

  return {
    a: 1,
    k: values.map((entry, index) => {
      const next = values[index + 1];

      if (!next) {
        return { t: entry.frame, s: entry.value };
      }

      return {
        t: entry.frame,
        s: entry.value,
        e: next.value,
        o: { x: [0], y: [0] },
        i: { x: [1], y: [1] },
        h: 0
      };
    })
  };
}

function layerTransform(
  object: AnimationObject,
  samples: Sample[],
  isText: boolean
) {
  return {
    o: lottieProperty(samples, transform => [transform.opacity * 100]),
    r: lottieProperty(samples, transform => [transform.rotation]),
    p: lottieProperty(samples, transform => isText
      ? [transform.x, transform.y + object.fontSize, 0]
      : [
          transform.x + transform.width / 2,
          transform.y + transform.height / 2,
          0
        ]),
    a: { a: 0, k: [0, 0, 0] },
    s: isText
      ? { a: 0, k: [100, 100, 100] }
      : lottieProperty(samples, transform => [
          transform.width / Math.max(1, object.width) * 100,
          transform.height / Math.max(1, object.height) * 100,
          100
        ])
  };
}

function shapeLayer(
  object: AnimationObject,
  index: number,
  fps: number,
  frameCount: number
) {
  const samples = samplesFor(object, fps, frameCount);
  const color = colorToLottie(object.fill);

  const path = object.kind === "rect"
    ? {
        ty: "rc",
        d: 1,
        s: { a: 0, k: [object.width, object.height] },
        p: { a: 0, k: [0, 0] },
        r: { a: 0, k: 3 },
        nm: "Rectangle Path",
        mn: "ADBE Vector Shape - Rect",
        hd: false
      }
    : {
        ty: "el",
        d: 1,
        s: { a: 0, k: [object.width, object.height] },
        p: { a: 0, k: [0, 0] },
        nm: "Ellipse Path",
        mn: "ADBE Vector Shape - Ellipse",
        hd: false
      };

  return {
    ddd: 0,
    ind: index + 1,
    ty: 4,
    nm: object.name,
    sr: 1,
    ks: layerTransform(object, samples, false),
    ao: 0,
    shapes: [{
      ty: "gr",
      it: [
        path,
        {
          ty: "fl",
          c: { a: 0, k: color },
          o: { a: 0, k: 100 },
          r: 1,
          bm: 0,
          nm: "Fill",
          mn: "ADBE Vector Graphic - Fill",
          hd: false
        },
        {
          ty: "tr",
          p: { a: 0, k: [0, 0] },
          a: { a: 0, k: [0, 0] },
          s: { a: 0, k: [100, 100] },
          r: { a: 0, k: 0 },
          o: { a: 0, k: 100 },
          sk: { a: 0, k: 0 },
          sa: { a: 0, k: 0 },
          nm: "Transform"
        }
      ],
      nm: object.name,
      np: 3,
      cix: 2,
      bm: 0,
      ix: 1,
      hd: false
    }],
    ip: 0,
    op: frameCount,
    st: 0,
    bm: 0
  };
}

function textLayer(
  object: AnimationObject,
  index: number,
  fps: number,
  frameCount: number
) {
  const samples = samplesFor(object, fps, frameCount);

  return {
    ddd: 0,
    ind: index + 1,
    ty: 5,
    nm: object.name,
    sr: 1,
    ks: layerTransform(object, samples, true),
    ao: 0,
    t: {
      d: {
        k: [{
          s: {
            s: object.fontSize,
            f: "ArialMT",
            t: object.text,
            j: 0,
            tr: 0,
            lh: object.fontSize * 1.2,
            ls: 0,
            fc: colorToLottie(object.fill),
            ps: [0, 0],
            sz: [
              Math.max(1, object.width),
              Math.max(1, object.height)
            ],
            of: false
          },
          t: 0
        }]
      },
      p: {},
      m: {
        g: 1,
        a: { a: 0, k: [0, 0] }
      }
    },
    ip: 0,
    op: frameCount,
    st: 0,
    bm: 0
  };
}


function imageLayer(
  object: AnimationObject,
  index: number,
  fps: number,
  frameCount: number,
  assetId: string
) {
  const samples = samplesFor(object, fps, frameCount);
  const sourceWidth = Math.max(1, object.imageWidth || object.width);
  const sourceHeight = Math.max(1, object.imageHeight || object.height);

  return {
    ddd: 0,
    ind: index + 1,
    ty: 2,
    nm: object.name,
    refId: assetId,
    sr: 1,
    ks: {
      o: lottieProperty(samples, transform => [transform.opacity * 100]),
      r: lottieProperty(samples, transform => [transform.rotation]),
      p: lottieProperty(samples, transform => [
        transform.x + transform.width / 2,
        transform.y + transform.height / 2,
        0
      ]),
      a: { a: 0, k: [0, 0, 0] },
      s: lottieProperty(samples, transform => [
        transform.width / sourceWidth * 100,
        transform.height / sourceHeight * 100,
        100
      ])
    },
    ao: 0,
    w: sourceWidth,
    h: sourceHeight,
    ip: 0,
    op: frameCount,
    st: 0,
    bm: 0
  };
}

export function createLottieAnimation(project: LottieProject) {
  const fps = Math.max(1, Math.min(60, Math.round(project.fps)));
  const duration = Math.max(0.1, project.duration);
  const frameCount = Math.max(1, Math.ceil(duration * fps));

  const visibleObjects = project.objects
    .map((object, index) => ({ object, index }))
    .filter(item => item.object.visible);

  const assets: Array<Record<string, unknown>> = [];
  const layers: Array<Record<string, unknown>> = visibleObjects
    .map(({ object, index }) => {
      if (object.kind === "image") {
        const assetId = `image_${index + 1}`;
        const width = Math.max(1, object.imageWidth || object.width);
        const height = Math.max(1, object.imageHeight || object.height);
        assets.push({
          id: assetId,
          w: width,
          h: height,
          u: "",
          p: object.imageData || "",
          e: 1
        });
        return imageLayer(object, index, fps, frameCount, assetId);
      }

      return object.kind === "text"
        ? textLayer(object, index, fps, frameCount)
        : shapeLayer(object, index, fps, frameCount);
    })
    .reverse();

  const background = /^#[0-9a-f]{6}$/i.test(project.background || "")
    ? project.background!
    : "#ffffff";

  layers.push({
    ddd: 0,
    ind: project.objects.length + 1,
    ty: 1,
    nm: "Background",
    sr: 1,
    sw: project.width || ANIMATION_WIDTH,
    sh: project.height || ANIMATION_HEIGHT,
    sc: background,
    ks: {
      o: { a: 0, k: 100 },
      r: { a: 0, k: 0 },
      p: {
        a: 0,
        k: [
          (project.width || ANIMATION_WIDTH) / 2,
          (project.height || ANIMATION_HEIGHT) / 2,
          0
        ]
      },
      a: { a: 0, k: [0, 0, 0] },
      s: { a: 0, k: [100, 100, 100] }
    },
    ao: 0,
    ip: 0,
    op: frameCount,
    st: 0,
    bm: 0
  });

  const hasText = visibleObjects.some(item => item.object.kind === "text");

  return {
    v: "5.12.2",
    fr: fps,
    ip: 0,
    op: frameCount,
    w: project.width || ANIMATION_WIDTH,
    h: project.height || ANIMATION_HEIGHT,
    nm: "KatZ Studio Animation",
    ddd: 0,
    assets,
    fonts: {
      list: hasText
        ? [{
            fName: "ArialMT",
            fFamily: "Arial",
            fStyle: "Regular",
            ascent: 75
          }]
        : []
    },
    layers,
    markers: []
  };
}
