export type MusicSampleAssetCandidate = {
  kind: string;
  name: string;
  mime: string;
  size: number;
  duration?: number;
  available?: boolean;
};

const WAV_MIME_TYPES = new Set([
  "audio/wav",
  "audio/x-wav",
  "audio/wave",
  "audio/vnd.wave",
]);

export function isAvailableWavAsset(
  asset: MusicSampleAssetCandidate
): boolean {
  if (asset.kind !== "audio" || asset.available === false) return false;
  return asset.name.toLowerCase().endsWith(".wav") ||
    WAV_MIME_TYPES.has(asset.mime.toLowerCase().trim());
}

export function canAssignDrumSampleAsset(
  asset: MusicSampleAssetCandidate
): boolean {
  return isAvailableWavAsset(asset) &&
    Number.isFinite(asset.size) &&
    asset.size > 0 &&
    asset.size <= 512 * 1024;
}

export function canOpenSampleSlicerAsset(
  asset: MusicSampleAssetCandidate
): boolean {
  const durationKnown = Number.isFinite(asset.duration) &&
    (asset.duration ?? 0) > 0;
  return isAvailableWavAsset(asset) &&
    Number.isFinite(asset.size) &&
    asset.size > 0 &&
    asset.size <= 8 * 1024 * 1024 &&
    (!durationKnown || (asset.duration ?? 0) <= 60);
}
