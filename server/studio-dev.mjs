import { spawn } from "node:child_process";

const video = spawn(process.execPath, ["server/video-server.mjs"], {
  stdio: ["ignore", "inherit", "inherit"]
});

const vite = spawn("npm", ["run", "dev", "--", "--host", "127.0.0.1"], {
  stdio: ["ignore", "inherit", "inherit"]
});

function stop() {
  video.kill("SIGTERM");
  vite.kill("SIGTERM");
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);

video.on("exit", code => {
  if (code !== null && code !== 0) {
    console.error("Video service exited:", code);
    vite.kill("SIGTERM");
  }
});
vite.on("exit", code => {
  if (code !== null) video.kill("SIGTERM");
});
