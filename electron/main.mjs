import { app, BrowserWindow, Menu, dialog, ipcMain, shell } from "electron";
import { once } from "node:events";
import { createRequire } from "node:module";
import path from "node:path";
import { mkdir } from "node:fs/promises";
import { configureLinuxXdgDirectories } from "./xdg-directories.mjs";
import { assertTrustedRendererFrame } from "./ipc-security.mjs";
import { createMusicVault } from "./music-vault.mjs";
import { createStudioModuleManager } from "./studio-module-manager.mjs";
import { createStudioModuleBackupManager } from "./studio-module-backup.mjs";
import { resolveVideoStorageRoot } from "../server/video-storage.mjs";
import {
  getVst3Status,
  loadVst3Host,
  scanVst3Plugins,
  sendVst3Command,
  processVst3AudioBlock,
  beginVst3OfflineRender,
  processVst3OfflineAudioBlock,
  endVst3OfflineRender,
  stopVst3Host
} from "./vst3-manager.mjs";

const require = createRequire(import.meta.url);

let mainWindow = null;
let videoServer = null;
let appUrl = null;
let vst3ShutdownStarted = false;

const vaultE2EDir =
  !app.isPackaged &&
  process.env.KATZ_STUDIO_VAULT_E2E === "1" &&
  process.env.KATZ_STUDIO_VAULT_E2E_DIR
    ? path.resolve(process.env.KATZ_STUDIO_VAULT_E2E_DIR)
    : null;

const studioModuleBackupE2E =
  !app.isPackaged &&
  Boolean(vaultE2EDir) &&
  process.env.KATZ_STUDIO_MODULE_BACKUP_E2E === "1";

const studioModulesE2EPackage =
  !app.isPackaged &&
  Boolean(vaultE2EDir) &&
  process.env.KATZ_STUDIO_MODULES_E2E === "1" &&
  process.env.KATZ_STUDIO_MODULES_E2E_PACKAGE
    ? path.resolve(process.env.KATZ_STUDIO_MODULES_E2E_PACKAGE)
    : null;




function assertTrustedVst3Sender(event) {
  assertTrustedRendererFrame(event, mainWindow, appUrl, "VST3");
}

let musicVault;
let musicVaultFilePath;
let studioModuleManager;
let studioModuleBackupManager;

function getStudioModuleManager() {
  if (!studioModuleManager) {
    studioModuleManager = createStudioModuleManager({
      modulesRoot: path.join(app.getPath("userData"), "studio-modules"),
      appVersion: app.getVersion(),
    });
  }

  return studioModuleManager;
}

function getStudioModuleBackupManager() {
  if (!studioModuleBackupManager) {
    studioModuleBackupManager = createStudioModuleBackupManager({
      appVersion: app.getVersion(),
      videoStorageRoot: resolveVideoStorageRoot(),
      musicVaultFile: musicVaultFilePath,
    });
  }
  return studioModuleBackupManager;
}

function getMusicVault() {
  if (!musicVault) {
    musicVault = createMusicVault({
      vaultFilePath: musicVaultFilePath,
    });
  }
  return musicVault;
}

function assertTrustedMusicVaultSender(event) {
  assertTrustedRendererFrame(event, mainWindow, appUrl, "Music Studio vault");
}

ipcMain.handle("katz:music-vault:status", event => {
  assertTrustedMusicVaultSender(event);
  return getMusicVault().getStatus();
});

ipcMain.handle("katz:music-vault:setup", async (event, passphrase) => {
  assertTrustedMusicVaultSender(event);
  return getMusicVault().setup(passphrase);
});

ipcMain.handle("katz:music-vault:unlock", async (event, passphrase) => {
  assertTrustedMusicVaultSender(event);
  return getMusicVault().unlock(passphrase);
});

ipcMain.handle("katz:music-vault:lock", event => {
  assertTrustedMusicVaultSender(event);
  return getMusicVault().lock();
});

ipcMain.handle("katz:music-vault:encrypt", async (event, plaintext) => {
  assertTrustedMusicVaultSender(event);
  return getMusicVault().encryptText(plaintext);
});

ipcMain.handle("katz:music-vault:decrypt", async (event, envelope) => {
  assertTrustedMusicVaultSender(event);
  return getMusicVault().decryptText(envelope);
});

ipcMain.handle(
  "katz:music-vault:encrypt-audio-chunk",
  async (event, assetId, chunkIndex, chunkCount, bytes) => {
    assertTrustedMusicVaultSender(event);
    return getMusicVault().encryptAudioChunk(
      assetId, chunkIndex, chunkCount, bytes,
    );
  },
);

ipcMain.handle(
  "katz:music-vault:decrypt-audio-chunk",
  async (event, assetId, chunkIndex, chunkCount, envelope) => {
    assertTrustedMusicVaultSender(event);
    return getMusicVault().decryptAudioChunk(
      assetId, chunkIndex, chunkCount, envelope,
    );
  },
);


ipcMain.handle("katz:music-vault:backup", async event => {
  assertTrustedMusicVaultSender(event);

  if (vaultE2EDir) {
    return getMusicVault().exportBackup(
      path.join(vaultE2EDir, "music-vault-backup.json"),
    );
  }

  const selection = await dialog.showSaveDialog(mainWindow, {
    title: "Back up Music Studio vault",
    defaultPath: "katz-studio-music-vault.backup.json",
    filters: [{ name: "KatZ Studio vault backup", extensions: ["json"] }],
  });
  if (selection.canceled || !selection.filePath) {
    return { ok: false, cancelled: true };
  }
  return getMusicVault().exportBackup(selection.filePath);
});

ipcMain.handle("katz:music-vault:restore", async event => {
  assertTrustedMusicVaultSender(event);

  if (vaultE2EDir) {
    return {
      ok: true,
      status: await getMusicVault().restoreBackup(
        path.join(vaultE2EDir, "music-vault-backup.json"),
      ),
    };
  }

  const selection = await dialog.showOpenDialog(mainWindow, {
    title: "Restore Music Studio vault backup",
    properties: ["openFile"],
    filters: [{ name: "KatZ Studio vault backup", extensions: ["json"] }],
  });
  if (selection.canceled || !selection.filePaths[0]) {
    return { ok: false, cancelled: true };
  }

  const confirmation = await dialog.showMessageBox(mainWindow, {
    type: "warning",
    title: "Replace Music Studio vault?",
    message: "Restore the selected vault backup?",
    detail: "This replaces the current local vault. The restored vault will be locked and requires its original passphrase.",
    buttons: ["Cancel", "Restore vault"],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
  });
  if (confirmation.response !== 1) {
    return { ok: false, cancelled: true };
  }

  return {
    ok: true,
    status: await getMusicVault().restoreBackup(selection.filePaths[0]),
  };
});

ipcMain.handle("katz:vst3:load", async (event, pluginPath) => {
  assertTrustedVst3Sender(event);

  if (pluginPath !== undefined) {
    if (
      typeof pluginPath !== "string" ||
      !pluginPath.trim() ||
      pluginPath.length > 4096
    ) {
      throw new Error("Invalid VST3 plugin path.");
    }
    return loadVst3Host(pluginPath);
  }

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

ipcMain.handle("katz:vst3:scan", async (event, chooseFolder = false) => {
  assertTrustedVst3Sender(event);

  if (typeof chooseFolder !== "boolean") {
    throw new Error("Invalid VST3 scan request.");
  }

  let extraSearchPaths = [];
  if (chooseFolder) {
    const selection = await dialog.showOpenDialog(mainWindow, {
      title: "Choose a folder containing VST3 plugins",
      properties: [
        "openDirectory",
        ...(process.platform === "darwin" ? ["treatPackageAsDirectory"] : [])
      ],
    });

    if (selection.canceled || !selection.filePaths[0]) {
      return { ok: false, cancelled: true };
    }

    extraSearchPaths = selection.filePaths;
  }

  return scanVst3Plugins(extraSearchPaths);
});

ipcMain.handle("katz:vst3:command", (event, request) => {
  assertTrustedVst3Sender(event);
  return sendVst3Command(request);
});

ipcMain.handle(
  "katz:vst3:audio",
  (event, left, right, transport, events, sidechains) => {
    assertTrustedVst3Sender(event);
    return processVst3AudioBlock(
      left, right, transport, events, sidechains
    );
  }
);

ipcMain.handle("katz:vst3:offline:start", (event, sampleRate) => {
  assertTrustedVst3Sender(event);
  return beginVst3OfflineRender(sampleRate);
});

ipcMain.handle(
  "katz:vst3:offline:audio",
  (event, sessionId, left, right, transport, events, sidechains) => {
    assertTrustedVst3Sender(event);
    return processVst3OfflineAudioBlock(
      sessionId, left, right, transport, events, sidechains
    );
  }
);

ipcMain.handle("katz:vst3:offline:stop", (event, sessionId) => {
  assertTrustedVst3Sender(event);
  return endVst3OfflineRender(sessionId);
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

if (vaultE2EDir) {
  // Keep the vault E2E test completely isolated from real user directories.
  const e2eUserDataPath = path.join(vaultE2EDir, "user-data");
  const e2eSessionDataPath = path.join(vaultE2EDir, "session-data");
  app.setPath("userData", e2eUserDataPath);
  app.setPath("sessionData", e2eSessionDataPath);
  musicVaultFilePath = path.join(e2eUserDataPath, "music-vault.v1.json");
} else if (process.platform === "linux") {
  // Capture Electron's old defaults before overriding them, so the existing
  // session profile and encrypted vault can be copied into their XDG locations.
  const xdgPaths = configureLinuxXdgDirectories(app, {
    legacyUserDataPath: app.getPath("userData"),
    legacySessionDataPath: app.getPath("sessionData"),
  });
  musicVaultFilePath = xdgPaths.vaultFile;
} else {
  // Preserve the established Windows and macOS storage layout.
  musicVaultFilePath = path.join(
    app.getPath("userData"),
    "music-vault.v1.json",
  );
}
Menu.setApplicationMenu(null);

function assertTrustedStudioModulesSender(event) {
  assertTrustedRendererFrame(
    event,
    mainWindow,
    appUrl,
    "Studio module manager",
  );
}

ipcMain.handle("katz:studio-modules:status", event => {
  assertTrustedStudioModulesSender(event);
  return getStudioModuleManager().getStatus();
});

ipcMain.handle("katz:studio-modules:install", async event => {
  assertTrustedStudioModulesSender(event);

  // The automated test path is only enabled for an isolated,
  // unpackaged test profile. The renderer never supplies this path.
  if (studioModulesE2EPackage) {
    return getStudioModuleManager().installFromArchive(
      studioModulesE2EPackage,
    );
  }

  const selection = await dialog.showOpenDialog(mainWindow, {
    title: "Install KatZ Studio module",
    properties: ["openFile"],
    filters: [
      { name: "KatZ Studio module packages", extensions: ["katzmodule"] },
    ],
  });

  if (selection.canceled || !selection.filePaths[0]) {
    return { ok: false, cancelled: true };
  }

  return getStudioModuleManager().installFromArchive(
    selection.filePaths[0],
  );
});


ipcMain.handle("katz:studio-modules:uninstall", async (event, moduleId) => {
  assertTrustedStudioModulesSender(event);

  let backupDirectory;

  // Isolated E2E mode selects the one test backup for this module.
  // Normal app sessions always use the native folder picker.
  if (studioModuleBackupE2E) {
    if (
      typeof moduleId !== "string" ||
      !["animating", "video", "music"].includes(moduleId)
    ) {
      throw new Error("The isolated uninstall test only supports optional modules.");
    }

    const backupParent = path.join(vaultE2EDir, "module-backups");
    const { readdir } = await import("node:fs/promises");
    const candidates = (await readdir(backupParent, { withFileTypes: true }))
      .filter(entry =>
        entry.isDirectory() &&
        entry.name.startsWith(`KatZ-Studio-${moduleId}-`) &&
        entry.name.endsWith(".katzbackup")
      );

    if (candidates.length !== 1) {
      throw new Error(
        `Expected exactly one ${moduleId} backup for the isolated uninstall test; found ${candidates.length}.`,
      );
    }

    backupDirectory = path.join(backupParent, candidates[0].name);
  } else {
    const selection = await dialog.showOpenDialog(mainWindow, {
      title: `Select a verified ${String(moduleId)} module backup`,
      properties: ["openDirectory"],
    });

    if (selection.canceled || !selection.filePaths[0]) {
      return { ok: false, cancelled: true };
    }

    backupDirectory = selection.filePaths[0];
  }

  return getStudioModuleManager().uninstallWithBackup(
    moduleId,
    backupDirectory,
  );
});


ipcMain.handle("katz:studio-modules:backup-begin", async (event, moduleId) => {
  assertTrustedStudioModulesSender(event);

  let parentDirectory;

  if (studioModuleBackupE2E) {
    parentDirectory = path.join(vaultE2EDir, "module-backups");
    await mkdir(parentDirectory, { recursive: true, mode: 0o700 });
  } else {
    const selection = await dialog.showOpenDialog(mainWindow, {
      title: `Choose a folder for the ${String(moduleId)} module backup`,
      properties: ["openDirectory", "createDirectory"],
    });

    if (selection.canceled || !selection.filePaths[0]) {
      return { ok: false, cancelled: true };
    }

    parentDirectory = selection.filePaths[0];
  }

  return getStudioModuleBackupManager().beginBackup(
    moduleId,
    parentDirectory,
    event.sender.id,
  );
});

ipcMain.handle(
  "katz:studio-modules:backup-write",
  async (event, token, relativePath, contents) => {
    assertTrustedStudioModulesSender(event);
    return getStudioModuleBackupManager().writeBrowserEntry(
      token,
      relativePath,
      contents,
      event.sender.id,
    );
  },
);

ipcMain.handle("katz:studio-modules:backup-finish", async (event, token) => {
  assertTrustedStudioModulesSender(event);
  return getStudioModuleBackupManager().finalizeBackup(token, event.sender.id);
});

ipcMain.handle("katz:studio-modules:backup-abort", async (event, token) => {
  assertTrustedStudioModulesSender(event);
  return getStudioModuleBackupManager().abortBackup(token, event.sender.id);
});

ipcMain.handle("katz:studio-modules:restore-open", async (event, moduleId) => {
  assertTrustedStudioModulesSender(event);

  // The E2E-only picker is restricted to the isolated Drawing test profile.
  // Normal application sessions always use Electron's native folder picker.
  if (studioModuleBackupE2E) {
    if (moduleId !== "drawing") {
      throw new Error("The isolated restore E2E only supports Drawing.");
    }

    const backupParent = path.join(vaultE2EDir, "module-backups");
    const { readdir } = await import("node:fs/promises");
    const candidates = (await readdir(backupParent, { withFileTypes: true }))
      .filter(entry =>
        entry.isDirectory() &&
        entry.name.startsWith("KatZ-Studio-drawing-") &&
        entry.name.endsWith(".katzbackup")
      );

    if (candidates.length !== 1) {
      throw new Error(
        `Expected exactly one original Drawing backup before restore; found ${candidates.length}.`,
      );
    }

    return getStudioModuleBackupManager().openRestore(
      moduleId,
      path.join(backupParent, candidates[0].name),
      event.sender.id,
    );
  }

  const selection = await dialog.showOpenDialog(mainWindow, {
    title: `Select a ${String(moduleId)} KatZ Studio backup`,
    properties: ["openDirectory"],
  });

  if (selection.canceled || !selection.filePaths[0]) {
    return { ok: false, cancelled: true };
  }

  return getStudioModuleBackupManager().openRestore(
    moduleId,
    selection.filePaths[0],
    event.sender.id,
  );
});

ipcMain.handle(
  "katz:studio-modules:restore-read",
  async (event, token, relativePath) => {
    assertTrustedStudioModulesSender(event);
    return getStudioModuleBackupManager().readRestoreEntry(
      token,
      relativePath,
      event.sender.id,
    );
  },
);

ipcMain.handle(
  "katz:studio-modules:restore-rollback-begin",
  async (event, token) => {
    assertTrustedStudioModulesSender(event);
    return getStudioModuleBackupManager().beginRestoreRollback(
      token,
      event.sender.id,
    );
  },
);

ipcMain.handle(
  "katz:studio-modules:restore-rollback-activate",
  async (event, token) => {
    assertTrustedStudioModulesSender(event);
    return getStudioModuleBackupManager().activateRollback(
      token,
      event.sender.id,
    );
  },
);

ipcMain.handle(
  "katz:studio-modules:restore-native",
  async (event, token) => {
    assertTrustedStudioModulesSender(event);
    return getStudioModuleBackupManager().applyNativeRestore(
      token,
      event.sender.id,
      sourcePath => getMusicVault().restoreBackup(sourcePath),
    );
  },
);

ipcMain.handle("katz:studio-modules:restore-finish", async (event, token) => {
  assertTrustedStudioModulesSender(event);
  return getStudioModuleBackupManager().finishRestore(token, event.sender.id);
});

ipcMain.handle("katz:studio-modules:restore-abort", async (event, token) => {
  assertTrustedStudioModulesSender(event);
  return getStudioModuleBackupManager().abortRestore(token, event.sender.id);
});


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
    x: 50,
    y: 50,
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 700,
    show: false,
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
    if (process.env.KATZ_STUDIO_INPUT_DIAGNOSTICS !== "1") return;
    const message = details?.message;
    if (typeof message === "string" && message.startsWith("[KatZ Input]")) {
      console.log(message);
    }
  });

  mainWindow.webContents.on("before-mouse-event", (_event, mouse) => {
    if (process.env.KATZ_STUDIO_INPUT_DIAGNOSTICS !== "1") return;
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

    if (process.env.KATZ_STUDIO_INPUT_DIAGNOSTICS !== "1") return;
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

  mainWindow.once("ready-to-show", () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;

    // Use fixed WSLg-friendly coordinates instead of screen.center(),
    // which can select an inaccessible virtual desktop position.
    mainWindow.setBounds({
      x: 50,
      y: 50,
      width: 1280,
      height: 800,
    });

    mainWindow.show();
    mainWindow.focus();

    console.log(
      `[KatZ] Window shown: ${JSON.stringify(mainWindow.getBounds())}`,
    );
  });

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
  process.env.KATZ_API_PORT =
    process.env.KATZ_API_PORT && process.env.KATZ_API_PORT !== "0"
      ? process.env.KATZ_API_PORT
      : "4318";
  process.env.KATZ_WEB_ROOT = path.join(app.getAppPath(), "desktop-dist");
  if (vaultE2EDir) {
    process.env.KATZ_STUDIO_VIDEO_STORAGE_ROOT = path.join(
      vaultE2EDir,
      "video-studio",
    );
  }
  process.env.KATZ_STUDIO_MODULES_ROOT = path.join(
    app.getPath("userData"),
    "studio-modules",
  );
  process.env.KATZ_STUDIO_APP_VERSION = app.getVersion();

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
    const vst3Status = getVst3Status();
  if ((vst3Status.running || vst3Status.offlineSessions > 0) && !vst3ShutdownStarted) {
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
