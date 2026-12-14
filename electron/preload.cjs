const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("katzVst3", Object.freeze({
  loadPlugin: pluginPath => ipcRenderer.invoke("katz:vst3:load", pluginPath),
  scanPlugins: chooseFolder => ipcRenderer.invoke("katz:vst3:scan", chooseFolder === true),
  sendCommand: request => ipcRenderer.invoke("katz:vst3:command", request),
  processAudioBlock: (left, right, transport, events = [], sidechains = []) =>
    ipcRenderer.invoke(
      "katz:vst3:audio", left, right, transport, events, sidechains
    ),
  getStatus: () => ipcRenderer.invoke("katz:vst3:status"),
  unloadPlugin: () => ipcRenderer.invoke("katz:vst3:unload"),
  beginOfflineRender: sampleRate =>
    ipcRenderer.invoke("katz:vst3:offline:start", sampleRate),
  processOfflineAudioBlock: (
    sessionId, left, right, transport, events = [], sidechains = []
  ) => ipcRenderer.invoke(
    "katz:vst3:offline:audio",
    sessionId, left, right, transport, events, sidechains
  ),
  endOfflineRender: sessionId =>
    ipcRenderer.invoke("katz:vst3:offline:stop", sessionId)
}));


contextBridge.exposeInMainWorld("katzMusicVault", Object.freeze({
  getStatus: () => ipcRenderer.invoke("katz:music-vault:status"),
  setup: passphrase => ipcRenderer.invoke("katz:music-vault:setup", passphrase),
  unlock: passphrase => ipcRenderer.invoke("katz:music-vault:unlock", passphrase),
  lock: () => ipcRenderer.invoke("katz:music-vault:lock"),
  encryptText: plaintext => ipcRenderer.invoke("katz:music-vault:encrypt", plaintext),
  decryptText: envelope => ipcRenderer.invoke("katz:music-vault:decrypt", envelope),
  encryptAudioChunk: (assetId, chunkIndex, chunkCount, bytes) =>
    ipcRenderer.invoke(
      "katz:music-vault:encrypt-audio-chunk",
      assetId, chunkIndex, chunkCount, bytes,
    ),
  decryptAudioChunk: (assetId, chunkIndex, chunkCount, envelope) =>
    ipcRenderer.invoke(
      "katz:music-vault:decrypt-audio-chunk",
      assetId, chunkIndex, chunkCount, envelope,
    ),
  exportBackup: () => ipcRenderer.invoke("katz:music-vault:backup"),
  restoreBackup: () => ipcRenderer.invoke("katz:music-vault:restore")
}));


contextBridge.exposeInMainWorld("katzStudioModules", Object.freeze({
  getStatus: () => ipcRenderer.invoke("katz:studio-modules:status"),
  installPackage: () => ipcRenderer.invoke("katz:studio-modules:install"),
  uninstallWithBackup: moduleId => ipcRenderer.invoke(
    "katz:studio-modules:uninstall", moduleId,
  ),
  beginBackup: moduleId => ipcRenderer.invoke(
    "katz:studio-modules:backup-begin", moduleId,
  ),
  writeBackupEntry: (token, relativePath, contents) => ipcRenderer.invoke(
    "katz:studio-modules:backup-write", token, relativePath, contents,
  ),
  finishBackup: token => ipcRenderer.invoke(
    "katz:studio-modules:backup-finish", token,
  ),
  abortBackup: token => ipcRenderer.invoke(
    "katz:studio-modules:backup-abort", token,
  ),
  openRestore: moduleId => ipcRenderer.invoke(
    "katz:studio-modules:restore-open", moduleId,
  ),
  readRestoreEntry: (token, relativePath) => ipcRenderer.invoke(
    "katz:studio-modules:restore-read", token, relativePath,
  ),
  beginRestoreRollback: token => ipcRenderer.invoke(
    "katz:studio-modules:restore-rollback-begin", token,
  ),
  activateRollback: token => ipcRenderer.invoke(
    "katz:studio-modules:restore-rollback-activate", token,
  ),
  applyNativeRestore: token => ipcRenderer.invoke(
    "katz:studio-modules:restore-native", token,
  ),
  finishRestore: token => ipcRenderer.invoke(
    "katz:studio-modules:restore-finish", token,
  ),
  abortRestore: token => ipcRenderer.invoke(
    "katz:studio-modules:restore-abort", token,
  )
}));
