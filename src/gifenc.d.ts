declare module "gifenc" {
  export type Palette = number[][];

  export interface GIFEncoderInstance {
    writeFrame(
      indexedPixels: Uint8Array,
      width: number,
      height: number,
      options?: {
        palette?: Palette;
        delay?: number;
        repeat?: number;
        transparent?: number;
        dispose?: number;
      }
    ): void;

    finish(): void;
    bytes(): Uint8Array;
  }

  export function GIFEncoder(): GIFEncoderInstance;

  export function quantize(
    pixels: Uint8Array | Uint8ClampedArray,
    maxColors?: number
  ): Palette;

  export function applyPalette(
    pixels: Uint8Array | Uint8ClampedArray,
    palette: Palette
  ): Uint8Array;
}
