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
