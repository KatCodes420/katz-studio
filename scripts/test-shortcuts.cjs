const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(
  path.join(root, "src/shortcuts/registry.ts"),
  "utf8"
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
  },
}).outputText;

const moduleObject = { exports: {} };
new Function("require", "module", "exports", compiled)(
  require,
  moduleObject,
  moduleObject.exports
);

const {
  SHORTCUT_REGISTRY,
  getShortcutsForWorkspace,
  matchesShortcut,
  formatShortcut,
  findShortcutConflicts,
  isEditableTarget,
} = moduleObject.exports;

let passed = 0;

function test(name, callback) {
  callback();
  passed += 1;
  console.log(`PASS: ${name}`);
}

function event(key, options = {}) {
  return {
    key,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    ...options,
  };
}

function shortcut(id) {
  const result = SHORTCUT_REGISTRY.find((item) => item.id === id);
  assert.ok(result, `Missing shortcut: ${id}`);
  return result;
}

test("Registry includes global and all four studio scopes", () => {
  assert.ok(SHORTCUT_REGISTRY.some((item) => item.scope === "global"));
  for (const workspace of ["drawing", "animating", "video", "music"]) {
    assert.ok(SHORTCUT_REGISTRY.some((item) => item.scope === workspace));
  }
});

test("Workspace lookup includes global and matching studio shortcuts only", () => {
  const music = getShortcutsForWorkspace("music");
  assert.ok(music.some((item) => item.id === "command-center.open"));
  assert.ok(music.some((item) => item.id === "music.copy"));
  assert.ok(!music.some((item) => item.id === "video.split"));
});

test("Piano Roll clipboard commands are discoverable with contextual shortcuts", () => {
  const music = getShortcutsForWorkspace("music");
  for (const id of [
    "music.piano.copy",
    "music.piano.paste",
    "music.piano.duplicate",
  ]) {
    assert.ok(music.some((item) => item.id === id), `Missing ${id}`);
    assert.equal(shortcut(id).context, "piano-roll");
  }

  assert.equal(shortcut("music.copy").context, "arrangement");
  assert.equal(shortcut("music.paste").context, "arrangement");

  assert.equal(formatShortcut(shortcut("music.piano.copy")), "Ctrl+C");
  assert.equal(formatShortcut(shortcut("music.piano.paste")), "Ctrl+V");
  assert.equal(formatShortcut(shortcut("music.piano.duplicate")), "Ctrl+D");
});

test("Mod modifier matches Ctrl on Windows and Linux", () => {
  assert.equal(matchesShortcut(shortcut("command-center.open"), event("k", {
    ctrlKey: true,
  })), true);
});

test("Mod modifier matches Command on macOS", () => {
  assert.equal(matchesShortcut(shortcut("command-center.open"), event("k", {
    metaKey: true,
  })), true);
});

test("Mod shortcuts reject missing modifiers", () => {
  assert.equal(matchesShortcut(shortcut("command-center.open"), event("k")), false);
});

test("Shortcut matching requires the exact Shift state", () => {
  assert.equal(matchesShortcut(shortcut("drawing.undo"), event("z", {
    ctrlKey: true,
  })), true);
  assert.equal(matchesShortcut(shortcut("drawing.undo"), event("z", {
    ctrlKey: true,
    shiftKey: true,
  })), false);
  assert.equal(matchesShortcut(shortcut("drawing.redo"), event("z", {
    ctrlKey: true,
    shiftKey: true,
  })), true);
});

test("Shortcut matching rejects unexpected Alt modifiers", () => {
  assert.equal(matchesShortcut(shortcut("video.split"), event("s", {
    altKey: true,
  })), false);
});

test("Space and special keys normalize consistently", () => {
  assert.equal(matchesShortcut(shortcut("music.playback"), event(" ")), true);
  assert.equal(matchesShortcut(shortcut("drawing.delete"), event("Backspace")), true);
  assert.equal(matchesShortcut(shortcut("video.delete"), event("Delete")), true);
});

test("Platform labels use Ctrl on desktop and Command on macOS", () => {
  assert.equal(formatShortcut(shortcut("command-center.open"), "other"), "Ctrl+K");
  assert.equal(formatShortcut(shortcut("command-center.open"), "mac"), "⌘K");
  assert.equal(formatShortcut(shortcut("drawing.redo"), "other"), "Ctrl+Shift+Z");
  assert.equal(formatShortcut(shortcut("drawing.redo"), "mac"), "⌘⇧Z");
});

test("Multi-key shortcuts display every supported key", () => {
  assert.equal(formatShortcut(shortcut("drawing.delete")), "Delete / Backspace");
});

test("Built-in registry has no same-studio shortcut collisions", () => {
  assert.deepEqual(findShortcutConflicts(), []);
});

test("Conflict detection identifies duplicate chords within one scope", () => {
  const definitions = [
    {
      id: "first",
      action: "First",
      description: "",
      scope: "drawing",
      category: "Test",
      keys: ["x"],
      modifiers: ["mod"],
    },
    {
      id: "second",
      action: "Second",
      description: "",
      scope: "drawing",
      category: "Test",
      keys: ["x"],
      modifiers: ["mod"],
    },
  ];

  const conflicts = findShortcutConflicts(definitions);
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].chord, "mod+x");
  assert.equal(conflicts[0].shortcuts.length, 2);
});

test("The same chord is allowed in different studio scopes", () => {
  const definitions = [
    {
      id: "drawing-test",
      action: "Drawing",
      description: "",
      scope: "drawing",
      category: "Test",
      keys: ["x"],
    },
    {
      id: "video-test",
      action: "Video",
      description: "",
      scope: "video",
      category: "Test",
      keys: ["x"],
    },
  ];

  assert.deepEqual(findShortcutConflicts(definitions), []);
});

test("Same-studio chords are isolated by editing context", () => {
  const definitions = [
    {
      id: "arrangement-copy",
      action: "Copy clip",
      description: "",
      scope: "music",
      context: "arrangement",
      category: "Test",
      keys: ["c"],
      modifiers: ["mod"],
    },
    {
      id: "piano-copy",
      action: "Copy notes",
      description: "",
      scope: "music",
      context: "piano-roll",
      category: "Test",
      keys: ["c"],
      modifiers: ["mod"],
    },
  ];

  assert.deepEqual(findShortcutConflicts(definitions), []);

  definitions.push({
    ...definitions[1],
    id: "another-piano-copy",
  });
  const conflicts = findShortcutConflicts(definitions);
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].shortcuts.length, 2);
});

test("Editable inputs and textareas are protected", () => {
  assert.equal(isEditableTarget({ tagName: "INPUT" }), true);
  assert.equal(isEditableTarget({ tagName: "TEXTAREA" }), true);
  assert.equal(isEditableTarget({ tagName: "SELECT" }), true);
});

test("Contenteditable and textbox elements are protected", () => {
  assert.equal(isEditableTarget({ isContentEditable: true }), true);
  assert.equal(isEditableTarget({
    getAttribute: (name) => name === "role" ? "textbox" : null,
  }), true);
  assert.equal(isEditableTarget({
    getAttribute: (name) => name === "contenteditable" ? "true" : null,
  }), true);
});

test("Nested editable controls are protected", () => {
  assert.equal(isEditableTarget({
    tagName: "SPAN",
    closest: () => ({ tagName: "TEXTAREA" }),
  }), true);
});

test("Non-editable targets and null are not treated as editable", () => {
  assert.equal(isEditableTarget({ tagName: "DIV" }), false);
  assert.equal(isEditableTarget({
    getAttribute: (name) => name === "contenteditable" ? "false" : null,
  }), false);
  assert.equal(isEditableTarget(null), false);
});

console.log(`\n${passed} shortcut registry tests passed.`);
