const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = (file) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
const helper = source("src/studioAssetEvents.ts");
const browser = source("src/components/AssetBrowser.tsx");
const app = source("src/App.tsx");
const animation = source("src/components/AnimationStudio.tsx");
const video = source("src/components/VideoStudio.tsx");
const music = source("src/components/MusicStudio.tsx");
const sampleLibrary = source("src/music/sampleLibrary.ts");

assert.ok(helper.includes('export const STUDIO_ASSET_USE_EVENT = "katz-studio:use-asset"'));
assert.ok(helper.includes("fetchStudioAssetFile"), "shared asset download helper is present");

assert.ok(browser.includes("workspace: StudioWorkspace"));
assert.ok(browser.includes("STUDIO_ASSET_USE_EVENT"), "browser dispatches the shared request");
assert.ok(browser.includes("Use in {workspaceLabel}"), "browser exposes the active-studio action");
assert.ok(browser.includes("workspace === \"drawing\""), "Drawing is explicitly marked unsupported");
assert.ok(browser.includes("canAssignDrumSampleAsset(selectedAsset)"), "Music browser delegates drum eligibility to shared validation");
assert.ok(sampleLibrary.includes("asset.size <= 512 * 1024"), "Music sample size limit is enforced by shared validation");
assert.ok(browser.includes("25 * 1024 * 1024"), "Animation image size limit is reflected in the browser");
assert.ok(browser.includes('setMusicTrack'), "Music target lane can be selected");

assert.ok(app.includes("<AssetBrowser workspace={workspaceMode}"));
assert.ok(animation.includes("request.workspace !== \"animating\""));
assert.ok(animation.includes("importAnimationImageRef.current(file)"));
assert.ok(video.includes("request.workspace !== \"video\""));
assert.ok(video.includes("addToTimelineRef.current(asset)"));
assert.ok(music.includes("request.workspace !== \"music\""));
assert.ok(music.includes("importDrumSampleRef.current(request.track!, file)"));

console.log("Asset handoff source integration checks passed.");
