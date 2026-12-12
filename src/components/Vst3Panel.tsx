import { useCallback, useEffect, useRef, useState } from "react";

type Vst3SidechainSource = "kick" | "snare" | "hat" | "melody" | "audioClips";

export type Vst3SavedState = {
  version: 1;
  classId: string;
  component: string;
  controller: string;
};

export function Vst3Panel({
  onPluginChange,
  onPluginStateSave,
  onPluginParametersChange,
  onParameterChange,
  sidechainRouting,
  onSidechainRouteChange,
}: {
  onPluginChange?: (loaded: boolean, audioReady: boolean, instrument: boolean, classId: string | null) => void | Promise<void>;
  onPluginStateSave?: (state: Vst3SavedState) => void | Promise<void>;
  onPluginParametersChange?: (classId: string | null, parameters: Vst3Parameter[]) => void;
  onParameterChange?: (classId: string, id: number, name: string, value: number) => void;
  sidechainRouting?: Record<string, Vst3SidechainSource>;
  onSidechainRouteChange?: (busIndex: number, source: Vst3SidechainSource | null) => void;
} = {}) {
  const [plugin, setPlugin] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [parameters, setParameters] = useState<Vst3Parameter[]>([]);
  const [inputBuses, setInputBuses] = useState<Vst3InputBus[]>([]);
  const [library, setLibrary] = useState<Vst3PluginInfo[]>([]);
  const [scanErrors, setScanErrors] = useState<Vst3ScanError[]>([]);
  const [scanCount, setScanCount] = useState<number | null>(null);
  const [scanBusy, setScanBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const stateSaveTimerRef = useRef<number | null>(null);
  const classIdRef = useRef<string | null>(null);
  const parametersRef = useRef<Vst3Parameter[]>([]);

  const publishParameters = useCallback((
    nextParameters: Vst3Parameter[],
    detectChanges = true,
  ) => {
    const previous = parametersRef.current;
    const classId = classIdRef.current;

    parametersRef.current = nextParameters;
    setParameters(nextParameters);
    onPluginParametersChange?.(classId, nextParameters);

    if (!detectChanges || !classId) return;

    const previousById = new Map(previous.map(parameter => [
      parameter.id,
      parameter,
    ]));

    for (const parameter of nextParameters) {
      const oldParameter = previousById.get(parameter.id);
      if (
        oldParameter &&
        !parameter.readOnly &&
        oldParameter.normalized !== parameter.normalized
      ) {
        onParameterChange?.(
          classId,
          parameter.id,
          parameter.name,
          parameter.normalized,
        );
      }
    }
  }, [onPluginParametersChange, onParameterChange]);

  useEffect(() => () => {
    if (stateSaveTimerRef.current !== null) {
      window.clearTimeout(stateSaveTimerRef.current);
    }
  }, []);

  const preservePluginState = useCallback(async () => {
    const bridge = window.katzVst3;
    if (!bridge) return;

    const status = await bridge.getStatus();
    if (!status.loaded) return;
    if (!status.classId) throw new Error("The loaded VST3 plugin has no class ID.");

    const state = await bridge.sendCommand({ action: "saveState" });
    if (!state.ok || typeof state.component !== "string" ||
        typeof state.controller !== "string") {
      throw new Error(state.error || "Could not preserve VST3 plugin state.");
    }

    await onPluginStateSave?.({
      version: 1,
      classId: status.classId,
      component: state.component,
      controller: state.controller,
    });
  }, [onPluginStateSave]);

  const schedulePluginStateSave = useCallback(() => {
    if (stateSaveTimerRef.current !== null) {
      window.clearTimeout(stateSaveTimerRef.current);
    }
    stateSaveTimerRef.current = window.setTimeout(() => {
      stateSaveTimerRef.current = null;
      void preservePluginState().catch(reason => {
        setError(reason instanceof Error ? reason.message : String(reason));
      });
    }, 300);
  }, [preservePluginState]);

  const refreshParameters = useCallback(async () => {
    const bridge = window.katzVst3;
    if (!bridge) return;

    const result = await bridge.sendCommand({ action: "parameters" });
    if (!result.ok) throw new Error(result.error || "Could not read parameters.");

    publishParameters(result.parameters ?? []);
  }, [publishParameters]);

  useEffect(() => {
    const bridge = window.katzVst3;
    let cancelled = false;

    if (!bridge) return () => { cancelled = true; };

    void bridge.getStatus().then(async status => {
      if (cancelled) return;

      classIdRef.current = status.loaded ? status.classId ?? null : null;
      setInputBuses(status.loaded ? status.inputBuses ?? [] : []);
      publishParameters([], false);
      setEditorOpen(status.editorOpen === true);
      await onPluginChange?.(status.loaded, status.audioReady, status.instrument, status.classId);
      if (!status.loaded) {
        setPlugin(null);
        return;
      }

      setPlugin(status.plugin || "VST3 Plugin");

      try {
        const result = await bridge.sendCommand({ action: "parameters" });
        if (!cancelled && result.ok) {
          publishParameters(result.parameters ?? [], false);
        }
      } catch (reason) {
        if (!cancelled) {
          setError(reason instanceof Error ? reason.message : String(reason));
        }
      }
    }).catch(reason => {
      if (!cancelled) {
        setError(reason instanceof Error ? reason.message : String(reason));
      }
    });

    return () => { cancelled = true; };
  }, [onPluginChange, publishParameters]);

  useEffect(() => {
    const bridge = window.katzVst3;
    if (!bridge || !plugin) return;

    let active = true;
    let lastParameterRevision: number | null = null;

    const refreshEditorStatus = async () => {
      try {
        const status = await bridge.sendCommand({ action: "editorStatus" });
        if (!active || !status.ok) return;

        setEditorOpen(status.editorOpen === true);

        if (typeof status.parameterRevision === "number") {
          const changed = lastParameterRevision !== null &&
            status.parameterRevision !== lastParameterRevision;

          lastParameterRevision = status.parameterRevision;

          if (changed) {
            try {
              await refreshParameters();
              schedulePluginStateSave();
            } catch (reason) {
              if (active) {
                setError(reason instanceof Error ? reason.message : String(reason));
              }
            }
          }
        }
      } catch {
        // The host may be shutting down while the panel is unmounting.
      }
    };

    void refreshEditorStatus();
    const timer = window.setInterval(() => {
      void refreshEditorStatus();
    }, 1000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [plugin, refreshParameters, schedulePluginStateSave]);

  const loadPlugin = async (pluginPath?: string) => {
    const bridge = window.katzVst3;
    if (!bridge) return;

    setBusy(true);
    setError("");

    try {
      if (stateSaveTimerRef.current !== null) {
        window.clearTimeout(stateSaveTimerRef.current);
        stateSaveTimerRef.current = null;
      }
      await preservePluginState();
      const result = await bridge.loadPlugin(pluginPath);
      if (result.cancelled) return;
      if (!result.ok) throw new Error(result.error || "Plugin loading failed.");

      setPlugin(result.plugin || "VST3 Plugin");
      setEditorOpen(false);
      const status = await bridge.getStatus();
      classIdRef.current = status.loaded ? status.classId ?? null : null;
      setInputBuses(status.loaded ? status.inputBuses ?? [] : []);
      publishParameters([], false);
      setEditorOpen(status.editorOpen === true);
      await onPluginChange?.(status.loaded, status.audioReady, status.instrument, status.classId);
      await refreshParameters();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };

  const scanPlugins = async (chooseFolder = false) => {
    const bridge = window.katzVst3;
    if (!bridge) return;

    setScanBusy(true);
    setError("");

    try {
      const result = await bridge.scanPlugins(chooseFolder);
      if (result.cancelled) return;
      if (!result.ok) {
        throw new Error(result.error || "VST3 plugin scanning failed.");
      }

      setLibrary(result.plugins ?? []);
      setScanErrors(result.errors ?? []);
      setScanCount(result.scanned ?? 0);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setScanBusy(false);
    }
  };

  const unloadPlugin = async () => {
    const bridge = window.katzVst3;
    if (!bridge) return;

    setBusy(true);
    setError("");

    try {
      if (stateSaveTimerRef.current !== null) {
        window.clearTimeout(stateSaveTimerRef.current);
        stateSaveTimerRef.current = null;
      }
      await preservePluginState();
      await bridge.unloadPlugin();
      setPlugin(null);
      classIdRef.current = null;
      setInputBuses([]);
      publishParameters([], false);
      setEditorOpen(false);
      await onPluginChange?.(false, false, false, null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };

  const openEditor = async () => {
    const bridge = window.katzVst3;
    if (!bridge) return;

    setBusy(true);
    setError("");

    try {
      const result = await bridge.sendCommand({ action: "openEditor" });
      if (!result.ok) {
        throw new Error(result.error || "Could not open the VST3 editor.");
      }

      let status: Vst3Response | null = null;

      for (let attempt = 0; attempt < 10; attempt += 1) {
        await new Promise(resolve => window.setTimeout(resolve, 50));
        status = await bridge.sendCommand({ action: "editorStatus" });

        if (!status.ok) {
          throw new Error(status.error || "Could not read editor status.");
        }
        if (status.editorAttached || status.error) break;
      }

      setEditorOpen(status?.editorOpen === true);

      if (status?.error) throw new Error(status.error);
      if (!status?.editorAttached) {
        throw new Error("The plugin editor did not attach to its native window.");
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };

  const closeEditor = async () => {
    const bridge = window.katzVst3;
    if (!bridge) return;

    setBusy(true);
    setError("");

    try {
      const result = await bridge.sendCommand({ action: "closeEditor" });
      if (!result.ok) {
        throw new Error(result.error || "Could not close the VST3 editor.");
      }
      setEditorOpen(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };

  const setParameter = async (id: number, value: number) => {
    const bridge = window.katzVst3;
    if (!bridge) return;

    setParameters(current => current.map(parameter =>
      parameter.id === id ? { ...parameter, normalized: value } : parameter
    ));

    try {
      const result = await bridge.sendCommand({ action: "set", id, value });
      if (!result.ok) throw new Error(result.error || "Parameter update failed.");
      schedulePluginStateSave();

      const nextParameters = parametersRef.current.map(parameter =>
        parameter.id === id
          ? {
              ...parameter,
              normalized: result.normalized ?? value,
              plain: result.plain ?? parameter.plain
            }
          : parameter
      );
      publishParameters(nextParameters);
    } catch (reason) {
      setParameters(parametersRef.current);
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  const available = Boolean(window.katzVst3);

  return (
    <section className="music-side-section music-vst3">
      <div className="music-vst3-heading">
        <span className="music-eyebrow">VST3 PLUGINS</span>
        <span className={plugin ? "music-vst3-status is-loaded" : "music-vst3-status"}>
          {plugin ? "LOADED" : "EMPTY"}
        </span>
      </div>

      {plugin ? (
        <>
          <strong className="music-vst3-plugin-name">{plugin}</strong>

          <div className="music-vst3-actions">
            <button type="button" onClick={refreshParameters} disabled={busy}>
              Refresh
            </button>
            <button
              type="button"
              onClick={editorOpen ? closeEditor : openEditor}
              disabled={busy}
            >
              {editorOpen ? "Close Editor" : "Open Editor"}
            </button>
            <button type="button" onClick={unloadPlugin} disabled={busy}>
              Unload
            </button>
          </div>

          {inputBuses
            .filter(bus => bus.type === "aux")
            .sort((left, right) => left.index - right.index).length > 0 && (
            <div className="music-vst3-sidechains">
              <span className="music-vst3-sidechains-title">SIDECHAIN INPUTS</span>
              {inputBuses
                .filter(bus => bus.type === "aux")
                .sort((left, right) => left.index - right.index)
                .map(bus => (
                  <label className="music-vst3-sidechain" key={bus.index}>
                    <span>{bus.name || `Aux ${bus.index}`}</span>
                    <select
                      value={sidechainRouting?.[String(bus.index)] ?? ""}
                      disabled={busy}
                      onChange={event => {
                        const value = event.currentTarget.value;
                        onSidechainRouteChange?.(
                          bus.index,
                          value ? value as Vst3SidechainSource : null,
                        );
                      }}
                    >
                      <option value="">No source (silence)</option>
                      <option value="kick">Kick</option>
                      <option value="snare">Snare</option>
                      <option value="hat">Hi-hat</option>
                      <option value="melody">Melody</option>
                      <option value="audioClips">Audio clips</option>
                    </select>
                  </label>
                ))}
            </div>
          )}

          <div className="music-vst3-parameters">
            {parameters.map(parameter => (
              <label className="music-vst3-parameter" key={parameter.id}>
                <span>
                  <strong>{parameter.name}</strong>
                  <small>
                    {Number(parameter.plain).toFixed(2)} {parameter.unit}
                  </small>
                </span>

                <input
                  type="range"
                  min="0"
                  max="1"
                  step={parameter.stepCount > 0
                    ? 1 / parameter.stepCount
                    : 0.001}
                  value={parameter.normalized}
                  disabled={busy || parameter.readOnly}
                  aria-label={parameter.name}
                  onChange={event => {
                    void setParameter(parameter.id, Number(event.target.value));
                  }}
                />

                {parameter.readOnly && <small>READ ONLY</small>}
              </label>
            ))}

            {parameters.length === 0 && (
              <p>No exposed parameters.</p>
            )}
          </div>
        </>
      ) : (
        <p>Load a VST3 instrument or effect to control its parameters here.</p>
      )}

      <button
        type="button"
        className="music-vst3-load"
        onClick={() => void loadPlugin()}
        disabled={!available || busy}
      >
        {busy ? "Working…" : plugin ? "Replace Plugin" : "Load VST3 Plugin"}
      </button>

      {available && (
        <>
          <div className="music-vst3-actions music-vst3-library-actions">
            <button
              type="button"
              onClick={() => void scanPlugins(false)}
              disabled={busy || scanBusy}
            >
              {scanBusy ? "Scanning…" : "Scan Installed"}
            </button>
            <button
              type="button"
              onClick={() => void scanPlugins(true)}
              disabled={busy || scanBusy}
            >
              Choose Folder
            </button>
          </div>

          {scanCount !== null && (
            <p className="music-vst3-library-summary" role="status">
              Found {library.length} loadable plugin{library.length === 1 ? "" : "s"}
              in {scanCount} bundle{scanCount === 1 ? "" : "s"}.
            </p>
          )}

          {library.length > 0 && (
            <div className="music-vst3-library" aria-label="Discovered VST3 plugins">
              {library.map(item => (
                <article className="music-vst3-library-item" key={item.path}>
                  <div className="music-vst3-library-description">
                    <strong>{item.name}</strong>
                    <small>
                      {item.vendor}
                      {item.version ? ` · ${item.version}` : ""}
                    </small>
                    <small>{item.category}</small>
                  </div>
                  <div className="music-vst3-actions">
                    <button
                      type="button"
                      onClick={() => void loadPlugin(item.path)}
                      disabled={busy || scanBusy}
                    >
                      Load
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}

          {scanErrors.length > 0 && (
            <details className="music-vst3-scan-errors">
              <summary>
                {scanErrors.length} scan warning{scanErrors.length === 1 ? "" : "s"}
              </summary>
              <ul>
                {scanErrors.map((item, index) => (
                  <li key={`${item.path}:${index}`}>
                    <strong>{item.path}</strong>
                    <span>{item.message}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}

      {!available && (
        <p>VST3 hosting is available in the KatZ Studio desktop app.</p>
      )}

      {error && <p className="music-vst3-error" role="alert">{error}</p>}
    </section>
  );
}
