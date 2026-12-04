import { useLayoutEffect, useState } from "preact/hooks";

interface Layer {
  readonly ready: boolean;
  readonly src: string;
}

export const useCrossfade = (src: string | undefined) => {
  const [layers, setLayers] = useState<readonly Layer[]>([]);
  useLayoutEffect(() => {
    setLayers((previous) => {
      const outgoing = previous.filter((layer) => layer.ready && layer.src !== src).slice(-1);
      if (!src) {
        return outgoing;
      }
      return [...outgoing, previous.find((layer) => layer.src === src) ?? { src, ready: false }];
    });
  }, [src]);
  const current = src
    ? (layers.find((layer) => layer.ready && layer.src === src) ?? layers.find((layer) => layer.ready))
    : undefined;
  const loaded = (url: string) =>
    setLayers((all) => all.map((layer) => (layer.src === url ? { ...layer, ready: true } : layer)));
  const failed = (url: string) => setLayers((all) => all.filter((layer) => layer.src !== url));
  const faded = (url: string) => {
    if (url !== src && url !== current?.src) {
      failed(url);
    }
  };
  return { current: current?.src, faded, failed, layers: layers.map((layer) => layer.src), loaded };
};
