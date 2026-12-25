export const BLUR_WIDTH = 36;
export const BLUR_HEIGHT = 54;
const BLUR_FILTER = "blur(3px) brightness(0.62) saturate(1.25)";
const BLUR_OVERSCAN = 1.3;

export const drawBlurredArtwork = (canvas: HTMLCanvasElement | null, artwork: HTMLImageElement) => {
  const context = canvas?.getContext("2d");
  if (!context) {
    return;
  }
  const { naturalWidth, naturalHeight } = artwork;
  const scale = BLUR_OVERSCAN * Math.max(BLUR_WIDTH / naturalWidth, BLUR_HEIGHT / naturalHeight);
  const width = naturalWidth * scale;
  const height = naturalHeight * scale;
  context.filter = BLUR_FILTER;
  context.drawImage(artwork, (BLUR_WIDTH - width) / 2, (BLUR_HEIGHT - height) / 2, width, height);
};
