export type RenderSnapshot<TClip, TSettings> = {
  clips: TClip[];
  settings: TSettings;
};

/**
 * Captures independent export inputs at enqueue time.
 * Timeline clips contain nested effects, keyframes and transition metadata,
 * so a shallow copy would allow later editor changes to alter queued jobs.
 */
export function createRenderSnapshot<TClip, TSettings>(
  clips: TClip[],
  settings: TSettings
): RenderSnapshot<TClip, TSettings> {
  return structuredClone({ clips, settings });
}
