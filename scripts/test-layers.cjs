const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

function loadTypeScript(file) {
  const source = fs.readFileSync(file, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020
    }
  }).outputText;

  const module = { exports: {} };
  new Function("require", "module", "exports", compiled)(
    require,
    module,
    module.exports
  );
  return module.exports;
}

const root = path.resolve(__dirname, "..");
const layers = loadTypeScript(
  path.join(root, "src/editor/layers.ts")
);

const {
  createLayerGroup,
  ungroupLayerGroups,
  setLayerGroupVisibility,
  setLayerGroupLocked,
  getLayerStackEntries,
} = layers;

function shape(id, extra = {}) {
  return {
    id,
    type: "rect",
    x: 10,
    y: 20,
    width: 100,
    height: 80,
    fill: "#ffffff",
    stroke: "#000000",
    strokeWidth: 2,
    ...extra,
  };
}

function test(name, callback) {
  callback();
  console.log(`PASS: ${name}`);
}

test("Grouping marks only the selected layers", () => {
  const original = [
    shape("a"),
    shape("b"),
    shape("c"),
  ];

  const result = createLayerGroup(
    original,
    ["a", "c"],
    "group-1",
    "Characters"
  );

  assert.equal(result[0].layerGroupId, "group-1");
  assert.equal(result[1].layerGroupId, undefined);
  assert.equal(result[2].layerGroupId, "group-1");
  assert.equal(result[0].layerGroupName, "Characters");
  assert.equal(result[2].layerGroupName, "Characters");
});

test("Grouping does not change canvas shape order or geometry", () => {
  const original = [
    shape("a", { x: 10 }),
    shape("b", { x: 200 }),
    shape("c", { x: 400 }),
  ];

  const result = createLayerGroup(
    original,
    ["a", "c"],
    "group-1",
    "Pair"
  );

  assert.deepEqual(result.map((item) => item.id), ["a", "b", "c"]);
  assert.deepEqual(
    result.map(({ x, y, width, height }) => ({ x, y, width, height })),
    original.map(({ x, y, width, height }) => ({ x, y, width, height }))
  );
});

test("Grouping fewer than two existing layers does nothing", () => {
  const original = [shape("a"), shape("b")];

  assert.equal(
    createLayerGroup(original, ["a"], "group-1", "Group"),
    original
  );

  assert.equal(
    createLayerGroup(original, ["missing", "a"], "group-1", "Group"),
    original
  );
});

test("Regrouping dissolves the old group for every old member", () => {
  const original = [
    shape("a", { layerGroupId: "old", layerGroupName: "Old" }),
    shape("b", { layerGroupId: "old", layerGroupName: "Old" }),
    shape("c"),
  ];

  const result = createLayerGroup(
    original,
    ["a", "c"],
    "new",
    "New"
  );

  assert.equal(result[0].layerGroupId, "new");
  assert.equal(result[1].layerGroupId, undefined);
  assert.equal(result[2].layerGroupId, "new");
});

test("Ungrouping removes group metadata without changing artwork", () => {
  const original = [
    shape("a", { layerGroupId: "g1", layerGroupName: "Group A" }),
    shape("b", { layerGroupId: "g1", layerGroupName: "Group A" }),
    shape("c"),
  ];

  const result = ungroupLayerGroups(original, ["g1"]);

  assert.equal(result[0].layerGroupId, undefined);
  assert.equal(result[1].layerGroupName, undefined);
  assert.equal(result[2].id, "c");
  assert.deepEqual(result.map((item) => item.x), original.map((item) => item.x));
});

test("Ungrouping one group leaves other groups intact", () => {
  const original = [
    shape("a", { layerGroupId: "g1", layerGroupName: "First" }),
    shape("b", { layerGroupId: "g2", layerGroupName: "Second" }),
  ];

  const result = ungroupLayerGroups(original, ["g1"]);

  assert.equal(result[0].layerGroupId, undefined);
  assert.equal(result[1].layerGroupId, "g2");
});

test("Group visibility updates all members and preserves other layers", () => {
  const original = [
    shape("a", { layerGroupId: "g1", visible: true }),
    shape("b", { layerGroupId: "g1", visible: true }),
    shape("c", { visible: false }),
  ];

  const result = setLayerGroupVisibility(original, "g1", false);

  assert.equal(result[0].visible, false);
  assert.equal(result[1].visible, false);
  assert.equal(result[2].visible, false);
  assert.equal(original[0].visible, true);
});

test("Group locking updates all members and preserves other layers", () => {
  const original = [
    shape("a", { layerGroupId: "g1" }),
    shape("b", { layerGroupId: "g1" }),
    shape("c"),
  ];

  const result = setLayerGroupLocked(original, "g1", true);

  assert.equal(result[0].locked, true);
  assert.equal(result[1].locked, true);
  assert.equal(result[2].locked, undefined);
});

test("Layer stack displays one group entry with topmost members first", () => {
  const original = [
    shape("bottom"),
    shape("member-low", { layerGroupId: "g1", layerGroupName: "Pair" }),
    shape("middle"),
    shape("member-high", { layerGroupId: "g1", layerGroupName: "Pair" }),
    shape("top"),
  ];

  const entries = getLayerStackEntries(original);

  assert.deepEqual(
    entries.map((entry) =>
      entry.type === "group" ? `group:${entry.groupId}` : entry.shape.id
    ),
    ["top", "group:g1", "middle", "bottom"]
  );

  const group = entries.find((entry) => entry.type === "group");
  assert.equal(group.members.length, 2);
  assert.deepEqual(
    group.members.map((member) => member.id),
    ["member-high", "member-low"]
  );
});

test("Ungrouped layers remain individual stack entries", () => {
  const entries = getLayerStackEntries([
    shape("a"),
    shape("b"),
    shape("c"),
  ]);

  assert.deepEqual(
    entries.map((entry) => entry.shape.id),
    ["c", "b", "a"]
  );
});

console.log("10/10 layer group tests passed.");
