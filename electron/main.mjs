import { app, BrowserWindow, Menu, dialog, ipcMain, shell } from "electron";
import { once } from "node:events";
import { createRequire } from "node:module";
import path from "node:path";
import {
  getVst3Status,
  loadVst3Host,
  sendVst3Command,
  processVst3AudioBlock,
  stopVst3Host
} from "./vst3-manager.mjs";

const require = createRequire(import.meta.url);

let mainWindow = null;
let videoServer = null;
let appUrl = null;
let vst3ShutdownStarted = false;


function assertTrustedVst3Sender(event) {
  if (!mainWindow || event.sender !== mainWindow.webContents) {
    throw new Error("Untrusted VST3 IPC sender.");
  }
}

ipcMain.handle("katz:vst3:load", async event => {
  assertTrustedVst3Sender(event);

  const selection = await dialog.showOpenDialog(mainWindow, {
    title: "Select a VST3 plugin bundle",
    properties: [
      "openDirectory",
      ...(process.platform === "darwin" ? ["treatPackageAsDirectory"] : [])
    ],
  });

  if (selection.canceled || !selection.filePaths[0]) {
    return { ok: false, cancelled: true };
  }

  return loadVst3Host(selection.filePaths[0]);
});

ipcMain.handle("katz:vst3:command", (event, request) => {
  assertTrustedVst3Sender(event);
  return sendVst3Command(request);
});

ipcMain.handle("katz:vst3:audio", (event, left, right, events) => {
  assertTrustedVst3Sender(event);
  return processVst3AudioBlock(left, right, events);
});

ipcMain.handle("katz:vst3:status", event => {
  assertTrustedVst3Sender(event);
  return getVst3Status();
});

ipcMain.handle("katz:vst3:unload", async event => {
  assertTrustedVst3Sender(event);
  return stopVst3Host();
});

app.setName("KatZ Studio");
app.setAppUserModelId("com.katcodes420.katzstudio");
Menu.setApplicationMenu(null);

function resolveMediaTools() {
  if (app.isPackaged) {
    const binaryDir = path.join(process.resourcesPath, "bin");
    const extension = process.platform === "win32" ? ".exe" : "";
    return {
      ffmpeg: path.join(binaryDir, `ffmpeg${extension}`),
      ffprobe: path.join(binaryDir, `ffprobe${extension}`)
    };
  }

  return {
    ffmpeg: require("ffmpeg-static"),
    ffprobe: require("@derhuerst/ffprobe-static")
  };
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    title: "KatZ Studio",
    width: 1440,
    height: 960,
    minWidth: 1024,
    minHeight: 700,
    show: true,
    autoHideMenuBar: true,
    backgroundColor: "#111116",
    webPreferences: {
      preload: path.join(app.getAppPath(), "electron", "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.setMenuBarVisibility(false);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    const isLocal = url === appUrl || url.startsWith(`${appUrl}/`);
    if (!isLocal) {
      event.preventDefault();
      if (url.startsWith("https://")) {
        void shell.openExternal(url);
      }
    }
  });

  mainWindow.webContents.on("console-message", details => {
    const message = details?.message;
    if (typeof message === "string" && message.startsWith("[KatZ Input]")) {
      console.log(message);
    }
  });

  mainWindow.webContents.on("before-mouse-event", (_event, mouse) => {
    if (mouse.type !== "mouseDown" && mouse.type !== "mouseUp") return;

    console.log("[KatZ NativeInput]", JSON.stringify({
      type: mouse.type,
      button: mouse.button,
      x: mouse.x,
      y: mouse.y,
      globalX: mouse.globalX,
      globalY: mouse.globalY,
    }));
  });

  mainWindow.webContents.on("did-finish-load", () => {
    console.log(`[KatZ] Renderer loaded: ${appUrl}`);

    void mainWindow?.webContents.executeJavaScript(String.raw`
      (() => {
        console.info("[KatZ Input] probe installed", document.readyState);
        const selector = [
          ".vs-clip",
          ".vs-track-lane",
          ".vs-ruler",
          ".vs-clip-trim-edge"
        ].join(",");

        const types = [
          "pointerdown", "pointermove", "pointerup", "pointercancel",
          "gotpointercapture", "lostpointercapture",
          "mousedown", "mouseup", "click"
        ];

        function report(event, phase) {
          if (event.type === "pointermove" && event.buttons === 0) return;

          const target = event.target instanceof Element ? event.target : null;
          const timelineNode = target?.closest(selector);
          if (!timelineNode) return;

          console.info("[KatZ Input]", JSON.stringify({
            phase,
            type: event.type,
            target: target.tagName,
            targetClass: target.getAttribute("class") || "",
            timelineClass: timelineNode.getAttribute("class") || "",
            button: event.button ?? null,
            buttons: event.buttons ?? null,
            pointerId: event.pointerId ?? null,
            pointerType: event.pointerType ?? null,
            defaultPrevented: event.defaultPrevented,
            eventPhase: event.eventPhase,
            x: event.clientX,
            y: event.clientY
          }));
        }

        for (const type of types) {
          document.addEventListener(type, event => report(event, "capture"), true);
          document.addEventListener(type, event => report(event, "bubble"), false);
        }

        console.info("[KatZ Input] probe installed");
      })();
    `).catch(error => console.error("[KatZ Input] Probe failed:", error));
  });

  mainWindow.webContents.on(
    "did-fail-load",
    (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
      console.error("[KatZ] Renderer failed to load:", {
        errorCode,
        errorDescription,
        validatedURL,
        isMainFrame
      });
    }
  );

  mainWindow.webContents.on("render-process-gone", (_event, details) => {
    console.error("[KatZ] Renderer process exited:", details);
  });

  mainWindow.on("closed", () => {
    console.log("[KatZ] Main window closed.");
    mainWindow = null;
  });

  mainWindow.center();
  mainWindow.show();
  mainWindow.focus();

  console.log(`[KatZ] Opening desktop interface: ${appUrl}`);

  void mainWindow.loadURL(appUrl).catch((error) => {
    console.error("[KatZ] Failed to open desktop interface:", error);
    dialog.showErrorBox(
      "KatZ Studio could not load",
      error instanceof Error ? error.message : String(error)
    );
  });
}

async function startApp() {
  process.env.KATZ_API_PORT = "0";
  process.env.KATZ_WEB_ROOT = path.join(app.getAppPath(), "dist");

  const mediaTools = resolveMediaTools();
  if (!mediaTools.ffmpeg || !mediaTools.ffprobe) {
    throw new Error("The FFmpeg and FFprobe executables could not be located.");
  }

  process.env.KATZ_FFMPEG_PATH = mediaTools.ffmpeg;
  process.env.KATZ_FFPROBE_PATH = mediaTools.ffprobe;

  const { server } = await import("../server/video-server.mjs");
  videoServer = server;

  if (!videoServer.address()) {
    await once(videoServer, "listening");
  }

  const address = videoServer.address();
  if (!address || typeof address === "string") {
    throw new Error("The local video service did not provide a TCP port.");
  }

  process.env.KATZ_WEB_PORT = String(address.port);
  appUrl = `http://127.0.0.1:${address.port}`;

  createMainWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0 && appUrl) {
      createMainWindow();
    }
  });
}

const hasSingleInstance = app.requestSingleInstanceLock();

if (!hasSingleInstance) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.on("before-quit", event => {
    if (getVst3Status().running && !vst3ShutdownStarted) {
      event.preventDefault();
      vst3ShutdownStarted = true;
      void stopVst3Host().finally(() => app.quit());
      return;
    }

    if (videoServer?.listening) {
      videoServer.close();
    }
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });

  app.whenReady().then(startApp).catch((error) => {
    console.error("KatZ Studio startup failed:", error);
    dialog.showErrorBox(
      "KatZ Studio could not start",
      error instanceof Error ? error.message : String(error)
    );
    app.quit();
  });
}
