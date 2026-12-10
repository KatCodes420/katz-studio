import { useEffect, useMemo, useRef, useState } from "react";
import {
  AudioLines, Film, Image as ImageIcon, Upload,
  RefreshCw, Search, X, FolderOpen, Plus
} from "lucide-react";
import "./AssetBrowser.css";
import {
  canAssignDrumSampleAsset,
  canOpenSampleSlicerAsset,
} from "../music/sampleLibrary";
import {
  STUDIO_ASSET_USE_EVENT,
  type DrumSampleTrack,
  type StudioAssetUseRequest,
  type StudioWorkspace,
} from "../studioAssetEvents";

type AssetKind = "video" | "audio" | "image";
type FilterKind = "all" | AssetKind;

type Asset = {
  id: string;
  name: string;
  mime: string;
  kind: AssetKind;
  size: number;
  duration: number;
  width: number;
  height: number;
  hasAudio: boolean;
  url: string;
  available?: boolean;
};

type Props = {
  workspace: StudioWorkspace;
  onClose: () => void;
};

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  );
  return `${(bytes / Math.pow(1024, index)).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "—";
  const minutes = Math.floor(seconds / 60);
  const remaining = Math.floor(seconds % 60);
  return `${minutes}:${String(remaining).padStart(2, "0")}`;
}

function AssetIcon({ kind }: { kind: AssetKind }) {
  if (kind === "video") return <Film size={19} />;
  if (kind === "audio") return <AudioLines size={19} />;
  return <ImageIcon size={19} />;
}

export default function AssetBrowser({ workspace, onClose }: Props) {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [filter, setFilter] = useState<FilterKind>("all");
  const [query, setQuery] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [musicTrack, setMusicTrack] = useState<DrumSampleTrack>("kick");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;

    async function loadAssets() {
      setLoading(true);
      setError("");

      try {
        const response = await fetch("/api/media", { cache: "no-store" });
        const data: unknown = await response.json();

        if (!response.ok) {
          const message =
            typeof data === "object" && data !== null && "error" in data
              ? String(data.error)
              : "Could not load the asset library.";
          throw new Error(message);
        }

        if (!Array.isArray(data)) {
          throw new Error("The media service returned an invalid library response.");
        }

        if (alive) {
          const nextAssets = data as Asset[];
          setAssets(nextAssets);
          setSelectedId((current) =>
            nextAssets.some((asset) => asset.id === current)
              ? current
              : nextAssets[0]?.id ?? ""
          );
        }
      } catch (loadError) {
        if (alive) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Could not connect to the local media service."
          );
        }
      } finally {
        if (alive) setLoading(false);
      }
    }

    void loadAssets();
    return () => { alive = false; };
  }, [refreshKey]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const filteredAssets = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();

    return assets
      .filter((asset) => filter === "all" || asset.kind === filter)
      .filter((asset) => {
        if (!normalizedQuery) return true;
        return [asset.name, asset.kind, asset.mime]
          .some((value) => value.toLocaleLowerCase().includes(normalizedQuery));
      })
      .sort((a, b) =>
        a.name.localeCompare(b.name, undefined, {
          numeric: true,
          sensitivity: "base",
        })
      );
  }, [assets, filter, query]);

  const selectedAsset = assets.find((asset) => asset.id === selectedId);
  const workspaceLabel = {
    drawing: "Drawing",
    animating: "Animation Studio",
    video: "Video Studio",
    music: "Music Studio",
  }[workspace];

  const selectedName = selectedAsset?.name.toLowerCase() ?? "";
  const selectedMime = selectedAsset?.mime.toLowerCase() ?? "";
  const isAnimationImage = selectedAsset?.kind === "image" && (
    ["image/png", "image/jpeg", "image/webp"].includes(selectedMime) ||
    /\\.(png|jpe?g|webp)$/.test(selectedName)
  ) && (selectedAsset?.size ?? 0) > 0 &&
    (selectedAsset?.size ?? 0) <= 25 * 1024 * 1024;
  const isDrumWav = selectedAsset
    ? canAssignDrumSampleAsset(selectedAsset)
    : false;
  const canOpenWavSlicer = selectedAsset
    ? canOpenSampleSlicerAsset(selectedAsset)
    : false;

  const canUseSelectedAsset = Boolean(
    selectedAsset &&
    selectedAsset.available !== false &&
    (
      workspace === "video" ||
      (workspace === "drawing" && isAnimationImage) ||
      (workspace === "animating" && isAnimationImage) ||
      (workspace === "music" && isDrumWav)
    )
  );

  const useHint = !selectedAsset
    ? "Select an asset to use it in the active studio."
    : selectedAsset.available === false
      ? "This file is unavailable in the shared library."
      : workspace === "drawing" && !isAnimationImage
        ? "Drawing accepts PNG, JPEG or WebP images up to 25 MB."
        : workspace === "drawing"
          ? "Imports this image as a new, editable Drawing layer."
          : workspace === "animating" && !isAnimationImage
          ? "Animation accepts PNG, JPEG or WebP images up to 25 MB."
          : workspace === "music" && !isDrumWav
            ? canOpenWavSlicer
              ? "This WAV is too large for a drum lane. Open it in the WAV Slicer (up to 8 MB / 60 seconds)."
              : "Music accepts WAV drum samples up to 512 KB; the WAV Slicer accepts files up to 8 MB / 60 seconds."
            : workspace === "video"
              ? "Adds this asset at the end of an unlocked matching timeline track."
              : workspace === "music"
                ? "Loads this WAV into the selected drum lane."
                : "Imports this image as an Animation Studio object.";

  function dispatchSelectedAsset(musicAction: "drum" | "slicer" = "drum") {
    const canUse = workspace === "music" && musicAction === "slicer"
      ? canOpenWavSlicer
      : canUseSelectedAsset;
    if (!selectedAsset || !canUse) return;

    const request: StudioAssetUseRequest = {
      workspace,
      asset: selectedAsset,
      ...(workspace === "music"
        ? { track: musicTrack, musicAction }
        : {}),
    };
    window.dispatchEvent(new CustomEvent(STUDIO_ASSET_USE_EVENT, { detail: request }));
    onClose();
  }

  const totalBytes = assets.reduce(
    (total, asset) => total + (asset.available === false ? 0 : asset.size || 0),
    0
  );

  async function uploadFiles(fileList: FileList | null) {
    if (!fileList?.length) return;

    const files = Array.from(fileList);
    setUploading(true);
    setError("");
    setStatus(`Uploading ${files.length} file(s)…`);

    let successful = 0;
    const failures: string[] = [];

    for (const file of files) {
      try {
        const response = await fetch(
          `/api/media?name=${encodeURIComponent(file.name)}`,
          {
            method: "POST",
            headers: { "X-File-Type": file.type },
            body: file,
          }
        );

        const data: unknown = await response.json();
        if (!response.ok) {
          const message =
            typeof data === "object" && data !== null && "error" in data
              ? String(data.error)
              : `Could not upload ${file.name}.`;
          throw new Error(message);
        }

        const asset = data as Asset;
        setAssets((current) =>
          current.some((item) => item.id === asset.id)
            ? current
            : [...current, asset]
        );
        setSelectedId(asset.id);
        successful += 1;
      } catch (uploadError) {
        failures.push(
          `${file.name}: ${
            uploadError instanceof Error ? uploadError.message : "Upload failed"
          }`
        );
      }
    }

    setUploading(false);
    setStatus(
      successful
        ? `Uploaded ${successful} of ${files.length} file(s).`
        : ""
    );
    if (failures.length) setError(failures.join("\n"));
    if (successful) setFilter("all");
  }

  return (
    <div
      className="asset-browser-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="asset-browser-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="KatZ Studio Asset Browser"
      >
        <header className="asset-browser-header">
          <div className="asset-browser-title">
            <span className="asset-browser-title-icon"><FolderOpen size={19} /></span>
            <div>
              <strong>Asset Browser</strong>
              <small>Shared local library · Drawing · Animation · Video · Music</small>
            </div>
          </div>
          <div className="asset-browser-header-actions">
            <button
              type="button"
              className="asset-browser-icon-button"
              title="Refresh library"
              aria-label="Refresh library"
              disabled={loading || uploading}
              onClick={() => setRefreshKey((value) => value + 1)}
            >
              <RefreshCw size={17} />
            </button>
            <button
              type="button"
              className="asset-browser-icon-button"
              title="Close"
              aria-label="Close asset browser"
              onClick={onClose}
            >
              <X size={19} />
            </button>
          </div>
        </header>

        <div className="asset-browser-toolbar">
          <label className="asset-browser-search">
            <Search size={16} />
            <input
              type="search"
              placeholder="Search files, formats and types…"
              value={query}
              onChange={(event) => setQuery(event.currentTarget.value)}
              autoComplete="off"
            />
          </label>
          <div className="asset-browser-filters" aria-label="Filter asset type">
            {([
              ["all", "All"],
              ["image", "Images"],
              ["audio", "Audio"],
              ["video", "Video"],
            ] as const).map(([value, label]) => (
              <button
                type="button"
                key={value}
                className={filter === value ? "active" : ""}
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <input
            ref={fileInputRef}
            className="asset-browser-file-input"
            type="file"
            multiple
            accept="image/*,audio/*,video/*,.mkv,.mov,.flac,.wav,.mp3,.m4a,.aac,.webm,.ogg,.opus"
            onChange={(event) => {
              void uploadFiles(event.currentTarget.files);
              event.currentTarget.value = "";
            }}
          />
          <button
            type="button"
            className="asset-browser-upload"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={15} />
            {uploading ? "Uploading…" : "Import assets"}
          </button>
        </div>

        <div className="asset-browser-status">
          <span>
            {loading
              ? "Loading library…"
              : `${filteredAssets.length} shown · ${assets.length} total`}
          </span>
          <span>{formatBytes(totalBytes)} stored locally</span>
        </div>

        {error && <div className="asset-browser-error" role="alert">{error}</div>}
        {status && <div className="asset-browser-message" role="status">{status}</div>}

        <div className="asset-browser-content">
          <div className="asset-browser-grid">
            {loading ? (
              <div className="asset-browser-empty">Loading assets…</div>
            ) : filteredAssets.length === 0 ? (
              <div className="asset-browser-empty">
                <FolderOpen size={29} />
                <strong>{assets.length ? "No matching assets" : "Your library is empty"}</strong>
                <span>
                  {assets.length
                    ? "Try another search or filter."
                    : "Import images, audio and video to build your shared library."}
                </span>
              </div>
            ) : (
              filteredAssets.map((asset) => (
                <button
                  type="button"
                  key={asset.id}
                  className={`asset-browser-card${selectedId === asset.id ? " selected" : ""}`}
                  aria-pressed={selectedId === asset.id}
                  onClick={() => setSelectedId(asset.id)}
                >
                  <span className={`asset-browser-card-icon ${asset.kind}`}>
                    <AssetIcon kind={asset.kind} />
                  </span>
                  <span className="asset-browser-card-name" title={asset.name}>
                    {asset.name}
                  </span>
                  <span className="asset-browser-card-meta">
                    {asset.kind.toUpperCase()} · {formatBytes(asset.size)}
                  </span>
                  {asset.available === false && (
                    <span className="asset-browser-unavailable">Unavailable</span>
                  )}
                </button>
              ))
            )}
          </div>

          <aside className="asset-browser-preview">
            {selectedAsset ? (
              <>
                <div className="asset-browser-preview-heading">
                  <strong>Preview</strong>
                  <span>{selectedAsset.kind.toUpperCase()}</span>
                </div>
                <div className="asset-browser-preview-stage">
                  {selectedAsset.available === false ? (
                    <span className="asset-browser-preview-empty">File unavailable</span>
                  ) : selectedAsset.kind === "image" ? (
                    <img src={selectedAsset.url} alt={selectedAsset.name} />
                  ) : selectedAsset.kind === "video" ? (
                    <video src={selectedAsset.url} controls preload="metadata" />
                  ) : (
                    <audio src={selectedAsset.url} controls preload="metadata" />
                  )}
                </div>
                <div className="asset-browser-details">
                  <strong title={selectedAsset.name}>{selectedAsset.name}</strong>
                  <span>{selectedAsset.mime || "Unknown format"}</span>
                  <span>{formatBytes(selectedAsset.size)}</span>
                  {selectedAsset.duration > 0 && (
                    <span>Duration: {formatDuration(selectedAsset.duration)}</span>
                  )}
                  {selectedAsset.width > 0 && selectedAsset.height > 0 && (
                    <span>{selectedAsset.width} × {selectedAsset.height}</span>
                  )}
                  <span className="asset-browser-local-note">
                    Stored in the shared local media library.
                  </span>
                </div>
                <div className="asset-browser-use">
                  {workspace === "music" && (
                    <label className="asset-browser-track-target">
                      <span>Drum lane</span>
                      <select
                        value={musicTrack}
                        onChange={(event) => setMusicTrack(event.currentTarget.value as DrumSampleTrack)}
                      >
                        <option value="kick">Kick</option>
                        <option value="snare">Snare</option>
                        <option value="hat">Closed Hat</option>
                      </select>
                    </label>
                  )}
                  {workspace === "music" && (
                    <button
                      type="button"
                      className="asset-browser-use-button asset-browser-use-slicer"
                      disabled={!canOpenWavSlicer}
                      onClick={() => dispatchSelectedAsset("slicer")}
                    >
                      <AudioLines size={15} />
                      Open in WAV Slicer
                    </button>
                  )}
                  <button
                    type="button"
                    className="asset-browser-use-button"
                    disabled={!canUseSelectedAsset}
                    onClick={() => dispatchSelectedAsset("drum")}
                  >
                    <Plus size={15} />
                    Use in {workspaceLabel}
                  </button>
                  <small className="asset-browser-use-hint">{useHint}</small>
                </div>
              </>
            ) : (
              <div className="asset-browser-preview-empty">
                <AssetIcon kind="image" />
                <span>Select an asset to preview it.</span>
              </div>
            )}
          </aside>
        </div>

        <footer className="asset-browser-footer">
          <span>Shared library · Local storage</span>
          <span>Deleting assets is disabled to protect saved project references.</span>
        </footer>
      </section>
    </div>
  );
}
