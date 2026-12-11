const fs = require("node:fs");
const assert = require("node:assert/strict");
const ts = require("typescript");

const file = "src/editor/i18n.ts";
const text = fs.readFileSync(file, "utf8");
const source = ts.createSourceFile(
  file, text, ts.ScriptTarget.Latest, true
);

function unwrap(node) {
  while (
    ts.isAsExpression(node) ||
    ts.isSatisfiesExpression(node) ||
    ts.isParenthesizedExpression(node)
  ) {
    node = node.expression;
  }
  return node;
}

let keysNode;
let rowsNode;

function findDeclarations(node) {
  if (ts.isVariableDeclaration(node) && node.initializer) {
    if (node.name.getText(source) === "KEYS") {
      keysNode = unwrap(node.initializer);
    }
    if (node.name.getText(source) === "ROWS") {
      rowsNode = unwrap(node.initializer);
    }
  }
  ts.forEachChild(node, findDeclarations);
}
findDeclarations(source);

assert.ok(keysNode && ts.isArrayLiteralExpression(keysNode), "KEYS array exists");
assert.ok(rowsNode && ts.isObjectLiteralExpression(rowsNode), "ROWS object exists");

const keys = keysNode.elements.map(item => {
  assert.ok(ts.isStringLiteral(item), "Every translation key is a string");
  return item.text;
});

assert.equal(
  new Set(keys).size,
  keys.length,
  "Translation keys must be unique"
);

const requiredKeys = [
  "Close", "Apply", "Preview", "Reset", "Delete", "Copy", "Paste",
  "Remove", "Rename", "Select all", "Zoom in", "Zoom out", "Import media",
  "Settings", "Ripple Delete", "Ripple Trim", "Piano Roll", "Playlist",
  "Mixer", "Audio Assets", "RGB histogram", "Luma waveform", "Vectorscope"
];

for (const key of requiredKeys) {
  assert.ok(keys.includes(key), `Missing translation key: ${key}`);
}

let rowCount = 0;

for (const property of rowsNode.properties) {
  if (!ts.isPropertyAssignment(property)) continue;

  const code = property.name.getText(source).replace(/^["']|["']$/g, "");
  const row = unwrap(property.initializer);

  assert.ok(ts.isArrayLiteralExpression(row), `${code} must have an array`);
  assert.equal(
    row.elements.length,
    keys.length,
    `${code} must have exactly ${keys.length} translations`
  );

  for (let index = 0; index < row.elements.length; index += 1) {
    const value = row.elements[index];
    assert.ok(
      ts.isStringLiteral(value) || ts.isNoSubstitutionTemplateLiteral(value),
      `${code}, ${keys[index]} must be a string`
    );
    assert.ok(value.text.trim(), `${code}, ${keys[index]} cannot be empty`);
  }

  rowCount += 1;
}

assert.equal(rowCount, 29, "Expected 29 non-English language rows");

console.log(`PASS: ${keys.length} unique phrases across ${rowCount} languages.`);
console.log("PASS: every language row has complete, non-empty entries.");
