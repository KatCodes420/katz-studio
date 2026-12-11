const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const modulePath = path.join(
  __dirname, "..", "src", "video", "workspacePreferences.ts"
);
const componentPath = path.join(
  __dirname, "..", "src", "components", "VideoStudio.tsx"
);

const source = fs.readFileSync(modulePath, "utf8");
const component = fs.readFileSync(componentPath, "utf8");
const scopesComponent = fs.readFileSync(
  path.join(__dirname, "..", "src", "components", "VideoScopes.tsx"),
  "utf8"
);

const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020
  }
}).outputText;

const loadedModule = { exports: {} };
new Function("exports", "require", "module", compiled)(
  loadedModule.exports, require, loadedModule
);

const {
  VIDEO_WORKSPACE_PREFERENCES_KEY,
  DEFAULT_VIDEO_WORKSPACE_PREFERENCES,
  normalizeVideoWorkspacePreferences,
  readVideoWorkspacePreferences,
  saveVideoWorkspacePreferences,
  clampVideoTimelineHeight
} = loadedModule.exports;

let checks = 0;

function check(description, callback) {
  callback();
  checks += 1;
  console.log(`PASS ${checks}: ${description}`);
}

class MemoryStorage {
  constructor() {
    this.values = new Map();
  }

  getItem(key) {
    return this.values.has(key) ? this.values.get(key) : null;
  }

  setItem(key, value) {
    this.values.set(key, String(value));
  }
}

const storage = new MemoryStorage();
const defaults = DEFAULT_VIDEO_WORKSPACE_PREFERENCES;

check("empty storage returns default preferences", () => {
  assert.deepEqual(readVideoWorkspacePreferences(storage), defaults);
});

check("all three scopes are hidden by default", () => {
  assert.deepEqual(defaults.scopes, {
    histogram: false,
    waveform: false,
    vectorscope: false
  });
});

check("legacy preferences default to all scopes hidden", () => {
  assert.deepEqual(normalizeVideoWorkspacePreferences({
    previewZoom: 125,
    timelineHeight: 320
  }).scopes, defaults.scopes);
});

check("invalid scope values default independently", () => {
  assert.deepEqual(normalizeVideoWorkspacePreferences({
    scopes: { histogram: false, waveform: "hidden", vectorscope: false }
  }).scopes, {
    histogram: false,
    waveform: false,
    vectorscope: false
  });
});

check("the preference key is versioned", () => {
  assert.match(VIDEO_WORKSPACE_PREFERENCES_KEY, /\.v1$/);
});

check("valid zoom values are preserved", () => {
  assert.equal(normalizeVideoWorkspacePreferences({
    previewZoom: 150,
    timelineHeight: 300
  }).previewZoom, 150);
});

check("zoom rounds to the nearest 25 percent", () => {
  assert.equal(normalizeVideoWorkspacePreferences({
    previewZoom: 138,
    timelineHeight: 300
  }).previewZoom, 150);
});

check("zoom cannot fall below 25 percent", () => {
  assert.equal(normalizeVideoWorkspacePreferences({
    previewZoom: -50,
    timelineHeight: 300
  }).previewZoom, 25);
});

check("zoom cannot exceed 200 percent", () => {
  assert.equal(normalizeVideoWorkspacePreferences({
    previewZoom: 500,
    timelineHeight: 300
  }).previewZoom, 200);
});

check("timeline height cannot fall below 190 pixels", () => {
  assert.equal(normalizeVideoWorkspacePreferences({
    previewZoom: 100,
    timelineHeight: 20
  }).timelineHeight, 190);
});

check("timeline height is capped at 4000 pixels", () => {
  assert.equal(normalizeVideoWorkspacePreferences({
    previewZoom: 100,
    timelineHeight: 9000
  }).timelineHeight, 4000);
});

check("malformed saved JSON safely returns defaults", () => {
  storage.setItem(VIDEO_WORKSPACE_PREFERENCES_KEY, "{not-json");
  assert.deepEqual(readVideoWorkspacePreferences(storage), defaults);
});

check("invalid saved data safely returns defaults", () => {
  storage.setItem(VIDEO_WORKSPACE_PREFERENCES_KEY, JSON.stringify(null));
  assert.deepEqual(readVideoWorkspacePreferences(storage), defaults);
});

check("saving preferences succeeds", () => {
  assert.equal(saveVideoWorkspacePreferences({
    previewZoom: 175,
    timelineHeight: 420
  }, storage), true);
});

check("saved zoom and timeline height survive reload", () => {
  assert.deepEqual(readVideoWorkspacePreferences(storage), {
    previewZoom: 175,
    timelineHeight: 420,
    scopes: defaults.scopes
  });
});

check("scope visibility choices survive reload", () => {
  const scopes = { histogram: false, waveform: true, vectorscope: false };
  saveVideoWorkspacePreferences({
    previewZoom: 150,
    timelineHeight: 360,
    scopes
  }, storage);
  assert.deepEqual(readVideoWorkspacePreferences(storage).scopes, scopes);
});

check("saved values are normalized before writing", () => {
  saveVideoWorkspacePreferences({
    previewZoom: 219,
    timelineHeight: 100
  }, storage);

  assert.deepEqual(readVideoWorkspacePreferences(storage), {
    previewZoom: 200,
    timelineHeight: 190,
    scopes: defaults.scopes
  });
});

check("timeline height respects the available editor space", () => {
  assert.equal(clampVideoTimelineHeight(700, 600), 412);
});

check("timeline height respects its minimum", () => {
  assert.equal(clampVideoTimelineHeight(100, 500), 190);
});

check("timeline height remains unchanged when it fits", () => {
  assert.equal(clampVideoTimelineHeight(300, 700), 300);
});

check("invalid available height does not break clamping", () => {
  assert.equal(clampVideoTimelineHeight(300, 0), 300);
});

check("storage read failures fall back to defaults", () => {
  const brokenStorage = {
    getItem() { throw new Error("Storage unavailable"); },
    setItem() {}
  };
  assert.deepEqual(readVideoWorkspacePreferences(brokenStorage), defaults);
});

check("storage write failures are handled without throwing", () => {
  const brokenStorage = {
    getItem() { return null; },
    setItem() { throw new Error("Storage unavailable"); }
  };
  assert.equal(saveVideoWorkspacePreferences({
    previewZoom: 100,
    timelineHeight: 280
  }, brokenStorage), false);
});

check("Video Studio initializes from the tested preference reader", () => {
  assert.match(component, /useState\(readVideoWorkspacePreferences\)/);
});

check("Video Studio saves preferences when zoom or height changes", () => {
  assert.match(component, /saveVideoWorkspacePreferences\(\{[\s\S]*?previewZoom,[\s\S]*?timelineHeight,[\s\S]*?scopes:\s*scopeVisibility/);
});

check("Video Studio uses the tested timeline-height clamp", () => {
  assert.match(component, /clampVideoTimelineHeight\(current,\s*availableHeight\)/);
});

console.log(`\n${checks}/${checks} video workspace preference checks passed.`);


check("Video Studio passes persisted visibility to VideoScopes", () => {
  assert.match(component, /useState<VideoScopeVisibility>\(\s*workspacePreferences\.scopes\s*\)/);
  assert.match(component, /visibility=\{scopeVisibility\}/);
  assert.match(component, /onVisibilityChange=\{setScopeVisibility\}/);
});

check("all scope controls are independent and accessible", () => {
  assert.match(scopesComponent, /aria-label="Toggle video scopes"/);
  assert.match(scopesComponent, /toggleScope\("histogram"\)/);
  assert.match(scopesComponent, /toggleScope\("waveform"\)/);
  assert.match(scopesComponent, /toggleScope\("vectorscope"\)/);
  assert.match(scopesComponent, /aria-pressed=\{visibility\.histogram\}/);
  assert.match(scopesComponent, /aria-pressed=\{visibility\.waveform\}/);
  assert.match(scopesComponent, /aria-pressed=\{visibility\.vectorscope\}/);
});

check("hidden scopes are removed from the layout and drawing work", () => {
  assert.match(scopesComponent, /visibility\.histogram && \(/);
  assert.match(scopesComponent, /visibility\.waveform && \(/);
  assert.match(scopesComponent, /visibility\.vectorscope && \(/);
  assert.match(scopesComponent, /if \(!hasVisibleScope\)/);
});
