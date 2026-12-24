import { afterEach, expect, test, vi } from "vitest";

import { BLUR_HEIGHT, BLUR_WIDTH, drawBlurredArtwork } from "./drawBlurredArtwork";

afterEach(() => vi.restoreAllMocks());

test.each([
  ["wide", 1280, 720],
  ["upright", 400, 900],
])(
  "a %s picture keeps its proportions and covers the canvas past every edge",
  (_shape, naturalWidth, naturalHeight) => {
    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage } as unknown as RenderingContext);
    const artwork = { naturalWidth, naturalHeight } as HTMLImageElement;
    drawBlurredArtwork(document.createElement("canvas"), artwork);
    const [picture, left, top, width, height] = drawImage.mock.lastCall as [HTMLImageElement, ...number[]];
    expect(picture).toBe(artwork);
    expect(width / height).toBeCloseTo(naturalWidth / naturalHeight);
    expect(left).toBeLessThan(0);
    expect(top).toBeLessThan(0);
    expect(left + width).toBeGreaterThan(BLUR_WIDTH);
    expect(top + height).toBeGreaterThan(BLUR_HEIGHT);
  },
);
