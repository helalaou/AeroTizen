import { useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";

interface Attempt {
  settle(loaded: boolean): void;
  token: object;
}

interface ImageSequenceState {
  index: number;
  key: string;
  size: { heightPx: number; widthPx: number } | null;
}

const IMAGE_TIMEOUT_MS = 2000;

// The effect owns one pending attempt. Cleanup invalidates callbacks and clears
// its deadline; the component renders the candidate and fallback from state.
export const useImageSequence = (sources: readonly string[], active: boolean) => {
  const key = JSON.stringify(sources);
  const [state, setState] = useState<ImageSequenceState>({ key, index: 0, size: null });
  const current = state.key === key ? state : { key, index: 0, size: null };
  const loaded = current.size !== null;
  const source = sources[current.index];
  const token = useMemo(() => ({ key, index: current.index, loaded, active }), [key, current.index, loaded, active]);
  const attempt = useRef<Attempt | null>(null);
  const image = useRef<HTMLImageElement | null>(null);
  useLayoutEffect(() => {
    if (!active) {
      // Retry failed sequences from the start next time; keep loaded images cached.
      if (!loaded && current.index !== 0) {
        setState({ key, index: 0, size: null });
      }
      return;
    }
    if (loaded || !source) {
      return;
    }
    const hasLoadedImage = () =>
      image.current?.getAttribute("src") === source && image.current.complete && image.current.naturalWidth > 0;
    let live = true;
    const settle = (succeeded: boolean) => {
      if (!live) {
        return;
      }
      live = false;
      window.clearTimeout(timer);
      const loadedImage = succeeded ? image.current : null;
      const size = loadedImage ? { heightPx: loadedImage.naturalHeight, widthPx: loadedImage.naturalWidth } : null;
      setState({ key, index: size ? current.index : current.index + 1, size });
    };
    const timer = window.setTimeout(() => settle(hasLoadedImage()), IMAGE_TIMEOUT_MS);
    attempt.current = { token, settle };
    // TV cache images can finish before the current attempt receives their load event.
    if (hasLoadedImage()) {
      settle(true);
    }
    return () => {
      live = false;
      window.clearTimeout(timer);
      attempt.current = null;
    };
  }, [key, current.index, loaded, active, source, token]);
  const settle = (loaded: boolean) => {
    if (attempt.current?.token === token) {
      attempt.current.settle(loaded);
    }
  };
  return {
    ref: image,
    src: active || loaded ? source : undefined,
    loaded,
    size: current.size,
    onLoad: () => settle(true),
    onError: () => settle(false),
  };
};
