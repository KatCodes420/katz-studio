import assert from "node:assert/strict";
import { assertTrustedRendererFrame } from "../electron/ipc-security.mjs";

const origin = "http://127.0.0.1:4318";
const mainFrame = { origin };
const webContents = { mainFrame };
const mainWindow = { webContents };

const trustedEvent = {
  sender: webContents,
  senderFrame: mainFrame,
};

assert.doesNotThrow(() =>
  assertTrustedRendererFrame(
    trustedEvent,
    mainWindow,
    origin,
    "test",
  ),
);
console.log("PASS: trusted main frame is accepted");

assert.throws(
  () => assertTrustedRendererFrame(
    { sender: {}, senderFrame: mainFrame },
    mainWindow,
    origin,
    "test",
  ),
  /Untrusted test IPC sender/,
);
console.log("PASS: unrelated webContents is rejected");

assert.throws(
  () => assertTrustedRendererFrame(
    {
      sender: webContents,
      senderFrame: { origin },
    },
    mainWindow,
    origin,
    "test",
  ),
  /Untrusted test IPC sender/,
);
console.log("PASS: child frame is rejected");

mainFrame.origin = "https://untrusted.example";
assert.throws(
  () => assertTrustedRendererFrame(
    trustedEvent,
    mainWindow,
    origin,
    "test",
  ),
  /Untrusted test IPC origin/,
);
mainFrame.origin = origin;
console.log("PASS: incorrect frame origin is rejected");

assert.throws(
  () => assertTrustedRendererFrame(
    { sender: webContents, senderFrame: mainFrame },
    mainWindow,
    null,
    "test",
  ),
  /Untrusted test IPC sender/,
);
console.log("PASS: missing application origin is rejected");

assert.throws(
  () => assertTrustedRendererFrame(
    { sender: webContents, senderFrame: mainFrame },
    mainWindow,
    "not-a-valid-url",
    "test",
  ),
  /Untrusted test IPC origin/,
);
console.log("PASS: invalid application origin is rejected");

console.log("\n6 Electron IPC security checks passed; 0 failed.");
