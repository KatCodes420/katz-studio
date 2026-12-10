#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const assert = require("node:assert/strict");
const ts = require("typescript");
const { createRenderSnapshot } = require("../src/video/renderQueue.ts");

const componentPath = "src/components/VideoStudio.tsx";
const source = fs.readFileSync(componentPath, "utf8");
const css = fs.readFileSync("src/components/VideoStudio.css", "utf8");
const server = fs.readFileSync("server/video-server.mjs", "utf8");
const ast = ts.createSourceFile(
  componentPath,
  source,
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX
);

assert.equal(ast.parseDiagnostics.length, 0, "VideoStudio has parser errors.");

let passed = 0;
function test(name, callback) {
  callback();
  passed++;
  console.log(`PASS ${passed}: ${name}`);
}

test("Queued render snapshots deep-clone nested clip data and settings", () => {
  const clips = [{
    id: "clip-1",
    effects: { exposure: 1, temperature: 12 },
    keyframes: [{ time: 0, values: { exposure: 1 } }],
    title: { text: "Original title", style: { size: 48 } },
    transitions: [{ type: "wipe", direction: "left" }]
  }];
  const settings = {
    width: 1920, height: 1080, fps: 30,
    codec: "h264", bitrate: 16, hardware: true
  };

  const snapshot = createRenderSnapshot(clips, settings);

  clips[0].effects.exposure = 4;
  clips[0].keyframes[0].values.exposure = 5;
  clips[0].title.style.size = 96;
  clips[0].transitions[0].direction = "right";
  settings.width = 3840;

  assert.equal(snapshot.clips[0].effects.exposure, 1);
  assert.equal(snapshot.clips[0].keyframes[0].values.exposure, 1);
  assert.equal(snapshot.clips[0].title.style.size, 48);
  assert.equal(snapshot.clips[0].transitions[0].direction, "left");
  assert.equal(snapshot.settings.width, 1920);

  snapshot.clips[0].effects.exposure = -2;
  assert.equal(clips[0].effects.exposure, 4);
});

test("Enqueue captures a deep snapshot before adding the item", () => {
  assert.ok(source.includes("createRenderSnapshot(clipPayload, settings)"));
  assert.ok(source.includes("...snapshot"));
  assert.ok(source.includes('status: "queued"'));
});

const workerStart = source.indexOf("async function runRenderQueue()");
const workerEnd = source.indexOf("function addExportToQueue()", workerStart);
assert.ok(workerStart >= 0 && workerEnd > workerStart, "Render worker declaration is missing.");
const worker = source.slice(workerStart, workerEnd);

test("Only one render queue worker runs at a time", () => {
  assert.ok(worker.includes("if (renderQueueRunningRef.current) return;"));
  assert.ok(worker.includes("renderQueueRunningRef.current = true;"));
  assert.ok(worker.includes('entry => entry.status === "queued"'));
  assert.ok(worker.includes("while (true)"));
  assert.ok(!worker.includes("Promise.all("));
});

test("Worker submits each captured snapshot and polls its own job", () => {
  assert.ok(worker.includes('fetch(`${API}/api/export`'));
  assert.ok(worker.includes("clips: item.clips"));
  assert.ok(worker.includes("settings: item.settings"));
  assert.ok(worker.includes("/api/jobs/${encodeURIComponent(created.id)}"));
  assert.ok(worker.includes('job.status === "completed"'));
  assert.ok(worker.includes('job.status === "failed"'));
  assert.ok(worker.includes('job.status === "cancelled"'));
});

test("Queue supports independent progress and completed downloads", () => {
  assert.ok(worker.includes("progress"));
  assert.ok(worker.includes("download: `${API}${job.download}`"));
  assert.ok(source.includes('href={item.download}'));
  assert.ok(source.includes('download={`KatZ-Studio-${item.id}.mp4`}'));
});

test("Queued and active jobs can be cancelled", () => {
  assert.ok(source.includes("async function cancelRenderQueueItem(itemId: string)"));
  assert.ok(source.includes('status: "cancelled"'));
  assert.ok(source.includes('status: "cancelling", cancelRequested: true'));
  assert.ok(source.includes('`${API}/api/jobs/${encodeURIComponent(item.jobId)}/cancel`'));
  assert.ok(server.includes('parts[3] === "cancel"'));
  assert.ok(server.includes('job.child.kill("SIGTERM")'));
});

test("Failed and cancelled jobs can be retried or removed", () => {
  assert.ok(source.includes("function retryRenderQueueItem(itemId: string)"));
  assert.ok(source.includes('status: "queued"'));
  assert.ok(source.includes("function removeRenderQueueItem(itemId: string)"));
  assert.ok(source.includes("function clearFinishedRenderQueue()"));
});

test("Custom presets validate, load, save and delete through browser storage", () => {
  assert.ok(source.includes("function isCustomExportPreset(value: unknown)"));
  assert.ok(source.includes("CUSTOM_EXPORT_PRESETS_KEY"));
  assert.ok(source.includes("window.localStorage.getItem"));
  assert.ok(source.includes("window.localStorage.setItem"));
  assert.ok(source.includes("function saveCurrentExportPreset()"));
  assert.ok(source.includes("function deleteSelectedExportPreset()"));
  assert.ok(source.includes('value.startsWith("saved:")'));
  assert.ok(source.includes("setSettings({ ...saved.settings })"));
});

test("Queue and preset controls have responsive styling", () => {
  for (const selector of [
    ".vs-export-preset-actions",
    ".vs-render-queue",
    ".vs-render-queue-item",
    ".vs-render-queue-actions",
    ".vs-render-queue-empty"
  ]) {
    assert.ok(css.includes(selector), `Missing CSS selector: ${selector}`);
  }
});

console.log(`\n${passed}/9 render queue tests passed.`);
