const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = (file) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
const types = source("src/editor/types.ts");
const app = source("src/App.tsx");
const browser = source("src/components/AssetBrowser.tsx");
const storage = source("src/storage/localProject.ts");

assert.match(types, /"freehand"\s*\|\s*"image"/, "image is a supported canvas shape");
assert.match(types, /imageData\?: string/, "image data is stored on the shape");
assert.match(types, /imageMime\?: string/, "image MIME metadata is retained");

assert.ok(app.includes("STUDIO_ASSET_USE_EVENT"), "Drawing listens for shared asset requests");
assert.ok(app.includes('request.workspace !== "drawing"'), "Drawing filters requests by workspace");
assert.ok(app.includes("fetchStudioAssetFile(request.asset)"), "Drawing fetches the shared media file");
assert.ok(app.includes("25 * 1024 * 1024"), "the 25 MB import limit is enforced");
assert.ok(app.includes("16000000"), "the 16 megapixel limit is enforced");
assert.ok(app.includes('type: "image"'), "the importer creates an image layer");
assert.ok(app.includes("editor.commitShapes([...currentShapes, imageShape])"), "the image joins normal document history");
assert.ok(app.includes('shape.type === "image" && shape.imageData'), "the canvas renders image layers");
assert.ok(app.includes('if (shape.type === "image")'), "SVG export handles image layers");
assert.ok(app.includes('href="${imageData}"'), "SVG export embeds image data");
assert.ok(app.includes("? ImageIcon"), "image layers have their own layer icon");

assert.ok(browser.includes('(workspace === "drawing" && isAnimationImage)'), "the browser enables compatible images for Drawing");
assert.ok(browser.includes("Imports this image as a new, editable Drawing layer."), "the browser explains the Drawing action");
assert.ok(storage.includes("shapes: CanvasShape[]"), "the existing IndexedDB document stores the image shape");

console.log("Drawing image layer integration checks passed.");
