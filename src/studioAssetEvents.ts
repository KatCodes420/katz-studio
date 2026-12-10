export type StudioWorkspace = "drawing" | "animating" | "video" | "music";
export type DrumSampleTrack = "kick" | "snare" | "hat";
export type MusicAssetAction = "drum" | "slicer";
export type SharedAssetKind = "image" | "audio" | "video";

export type SharedStudioAsset = {
  id: string;
  name: string;
  mime: string;
  kind: SharedAssetKind;
  size: number;
  url: string;
  available?: boolean;
};

export type StudioAssetUseRequest = {
  workspace: StudioWorkspace;
  asset: SharedStudioAsset;
  track?: DrumSampleTrack;
  musicAction?: MusicAssetAction;
};

export const STUDIO_ASSET_USE_EVENT = "katz-studio:use-asset";

export async function fetchStudioAssetFile(asset: SharedStudioAsset): Promise<File> {
  const response = await fetch(asset.url, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Could not download ${asset.name} from the shared library.`);
  }

  const blob = await response.blob();
  const extension = asset.name.toLowerCase().split(".").pop() ?? "";
  const inferredMime: Record<string, string> = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    webp: "image/webp",
    wav: "audio/wav",
  };
  const declaredMime = asset.mime?.toLowerCase();
  const declaredIsGeneric = !declaredMime ||
    declaredMime === "application/octet-stream" ||
    declaredMime === "binary/octet-stream";
  const blobIsGeneric = !blob.type ||
    blob.type === "application/octet-stream" ||
    blob.type === "binary/octet-stream";
  const mime = !declaredIsGeneric
    ? asset.mime
    : !blobIsGeneric
      ? blob.type
      : inferredMime[extension] || asset.mime || blob.type;

  return new File([blob], asset.name, { type: mime });
}
