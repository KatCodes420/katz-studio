export {};

declare global {
  interface Vst3Parameter {
    id: number;
    name: string;
    unit: string;
    normalized: number;
    plain: number;
    flags: number;
    automatable: boolean;
    stepCount: number;
    readOnly: boolean;
  }

  interface Vst3InputBus {
    index: number;
    name: string;
    type: "main" | "aux" | "unknown";
    channels: number;
    defaultActive: boolean;
  }

  interface Vst3SidechainAudio {
    left: ArrayBuffer | Float32Array;
    right: ArrayBuffer | Float32Array;
  }

  interface Vst3TransportContext {
    playing: boolean;
    projectTimeSamples: number;
    projectTimeMusic: number;
    barPositionMusic: number;
    tempo: number;
    timeSigNumerator: number;
    timeSigDenominator: number;
  }

  type Vst3AudioEvent =
    | {
        sampleOffset: number;
        type: "noteOn" | "noteOff";
        channel?: number;
        pitch: number;
        velocity: number;
      }
    | {
        sampleOffset: number;
        type: "parameter";
        id: number;
        value: number;
      };

  interface Vst3Response {
    ok: boolean;
    error?: string;
    cancelled?: boolean;
    event?: string;
    plugin?: string;
    classId?: string;
    parameters?: Vst3Parameter[];
    id?: number;
    normalized?: number;
    plain?: number;
    audio?: boolean;
    offline?: boolean;
    sessionId?: string;
    instrument?: boolean;
    inputBuses?: Vst3InputBus[];
    maxBlock?: number;
    editorOpen?: boolean;
    editorAttached?: boolean;
    parameterRevision?: number;
    sampleRate?: number;
    maxBlock?: number;
    left?: ArrayBuffer;
    right?: ArrayBuffer;
    component?: string;
    controller?: string;
  }

  interface Vst3PluginInfo {
    path: string;
    name: string;
    vendor: string;
    category: string;
    version: string;
    classId: string;
    module: string;
  }

  interface Vst3ScanError {
    path: string;
    message: string;
  }

  interface Vst3ScanResult {
    ok: boolean;
    cancelled?: boolean;
    scanned?: number;
    plugins?: Vst3PluginInfo[];
    errors?: Vst3ScanError[];
    error?: string;
  }

  interface Window {
    katzVst3?: {
      loadPlugin: (pluginPath?: string) => Promise<Vst3Response>;
      scanPlugins: (chooseFolder?: boolean) => Promise<Vst3ScanResult>;
      sendCommand: (request:
        | { action: "parameters" }
        | { action: "openEditor" }
        | { action: "closeEditor" }
        | { action: "editorStatus" }
        | { action: "saveState" }
        | { action: "loadState"; component: string; controller: string }
        | { action: "get"; id: number }
        | { action: "set"; id: number; value: number }
      ) => Promise<Vst3Response>;
      processAudioBlock: (
        left: ArrayBuffer,
        right: ArrayBuffer,
        transport: Vst3TransportContext,
        events?: Vst3AudioEvent[],
        sidechains?: Vst3SidechainAudio[],
      ) => Promise<Vst3Response>;
      beginOfflineRender: (
        sampleRate: 44100 | 48000 | 96000,
      ) => Promise<Vst3Response & {
        offline: true;
        sessionId: string;
        classId: string;
        instrument: boolean;
        sampleRate: number;
        maxBlock: number;
        inputBuses: Vst3InputBus[];
      }>;
      processOfflineAudioBlock: (
        sessionId: string,
        left: ArrayBuffer,
        right: ArrayBuffer,
        transport: Vst3TransportContext,
        events?: Vst3AudioEvent[],
        sidechains?: Vst3SidechainAudio[],
      ) => Promise<Vst3Response>;
      endOfflineRender: (
        sessionId: string,
      ) => Promise<{ ok: boolean; closed: boolean }>;
      getStatus: () => Promise<{
        running: boolean;
        loaded: boolean;
        audioReady: boolean;
        offlineSessions: number;
        editorOpen: boolean;
        instrument: boolean;
        inputBuses: Vst3InputBus[];
        classId: string | null;
        plugin: string | null;
        path: string | null;
      }>;
      unloadPlugin: () => Promise<{ ok: boolean; loaded: boolean }>;
    };
  }
}


declare global {
  interface MusicVaultBridgeStatus {
    configured: boolean;
    unlocked: boolean;
    algorithms: {
      kem: string;
      kdf: string;
      cipher: string;
      passphraseKdf: string;
    } | null;
  }

  interface Window {
    katzMusicVault?: {
      getStatus: () => Promise<MusicVaultBridgeStatus>;
      setup: (passphrase: string) => Promise<MusicVaultBridgeStatus>;
      unlock: (passphrase: string) => Promise<MusicVaultBridgeStatus>;
      lock: () => Promise<{ configured: boolean; unlocked: boolean }>;
      encryptText: (plaintext: string) => Promise<string>;
      decryptText: (envelope: string) => Promise<string>;
      encryptAudioChunk: (
        assetId: string,
        chunkIndex: number,
        chunkCount: number,
        bytes: Uint8Array,
      ) => Promise<string>;
      decryptAudioChunk: (
        assetId: string,
        chunkIndex: number,
        chunkCount: number,
        envelope: string,
      ) => Promise<Uint8Array>;
      exportBackup: () => Promise<{ ok: boolean; cancelled?: boolean }>;
      restoreBackup: () => Promise<{
        ok: boolean;
        cancelled?: boolean;
        status?: MusicVaultBridgeStatus;
      }>;
    };
  }
}


declare global {
  interface StudioModuleRuntimeItem {
    id: "drawing" | "animating" | "video" | "music";
    displayName: string;
    installed: boolean;
    healthy: boolean;
    removable: boolean;
    source: "core" | "external" | "not-installed";
    version?: string | null;
    entryUrl: string | null;
    styleUrls: string[];
  }

  interface StudioModuleRuntimeStatus {
    ok: boolean;
    appVersion: string;
    modules: StudioModuleRuntimeItem[];
  }

  interface Window {
    katzStudioModules?: {
      getStatus: () => Promise<StudioModuleRuntimeStatus>;
      installPackage: () => Promise<{
        ok: boolean;
        cancelled?: boolean;
        changed?: boolean;
        moduleId?: "animating" | "video" | "music";
        displayName?: string;
        entryUrl?: string;
      }>;
      uninstallWithBackup: (
        moduleId: Exclude<StudioModuleRuntimeItem["id"], "drawing">,
      ) => Promise<{
        ok: boolean;
        cancelled?: boolean;
        changed?: boolean;
        moduleId?: "animating" | "video" | "music";
        displayName?: string;
        backupDirectory?: string;
        backupCreatedAt?: string;
        cleanupPending?: boolean;
      }>;
      beginBackup: (moduleId: StudioModuleRuntimeItem["id"]) => Promise<{
        ok: boolean;
        cancelled?: boolean;
        token?: string;
        moduleId?: StudioModuleRuntimeItem["id"];
        nativeFileCount?: number;
        nativeBytes?: number;
      }>;
      writeBackupEntry: (
        token: string,
        relativePath: string,
        contents: string,
      ) => Promise<{ ok: boolean; size: number; sha256: string }>;
      finishBackup: (token: string) => Promise<{
        ok: boolean;
        verified: boolean;
        moduleId: StudioModuleRuntimeItem["id"];
        directoryName: string;
        directoryPath: string;
        fileCount: number;
        totalBytes: number;
      }>;
      abortBackup: (token: string) => Promise<{ ok: boolean }>;
      openRestore: (moduleId: StudioModuleRuntimeItem["id"]) => Promise<{
        ok: boolean;
        cancelled?: boolean;
        token?: string;
        moduleId?: StudioModuleRuntimeItem["id"];
        appVersion?: string;
        createdAt?: string;
        fileCount?: number;
        totalBytes?: number;
        browserEntries?: string[];
        nativeEntries?: string[];
      }>;
      readRestoreEntry: (
        token: string,
        relativePath: string,
      ) => Promise<{
        path: string;
        contents: string;
        size: number;
        sha256: string;
      }>;
      beginRestoreRollback: (token: string) => Promise<{
        ok: boolean;
        token: string;
        moduleId: StudioModuleRuntimeItem["id"];
        nativeFileCount: number;
        nativeBytes: number;
      }>;
      activateRollback: (token: string) => Promise<{
        ok: boolean;
        moduleId: StudioModuleRuntimeItem["id"];
        browserEntries: string[];
        nativeEntries: string[];
      }>;
      applyNativeRestore: (token: string) => Promise<{
        ok: boolean;
        moduleId: StudioModuleRuntimeItem["id"];
        [key: string]: unknown;
      }>;
      finishRestore: (token: string) => Promise<{ ok: boolean }>;
      abortRestore: (token: string) => Promise<{ ok: boolean }>;
    };
  }
}
