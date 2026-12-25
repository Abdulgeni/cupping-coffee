import { type BowlOptions, bowlPixels } from '@addis/brand';

export function drawBowl(canvas: HTMLCanvasElement, options: BowlOptions) {
  canvas.width = options.pixels;
  canvas.height = options.pixels;
  canvas
    .getContext('2d')
    ?.putImageData(new ImageData(bowlPixels(options), options.pixels, options.pixels), 0, 0);
}
