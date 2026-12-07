const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("katzVst3", Object.freeze({
  loadPlugin: () => ipcRenderer.invoke("katz:vst3:load"),
  sendCommand: request => ipcRenderer.invoke("katz:vst3:command", request),
  processAudioBlock: (left, right, events = []) =>
    ipcRenderer.invoke("katz:vst3:audio", left, right, events),
  getStatus: () => ipcRenderer.invoke("katz:vst3:status"),
  unloadPlugin: () => ipcRenderer.invoke("katz:vst3:unload")
}));
