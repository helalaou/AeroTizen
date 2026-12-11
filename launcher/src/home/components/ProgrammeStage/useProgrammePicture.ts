import { useLayoutEffect, useState } from "preact/hooks";

import type { ContinueItem } from "../../../contracts/launcher";
import type { HomeEnvironment } from "../../types";

const pictures = (item: ContinueItem) =>
  [item.backdropImage, item.backgroundImage, item.thumbnailImage, item.image].filter((src): src is string => !!src);

const useBackdropLookup = (env: HomeEnvironment, item: ContinueItem | undefined) => {
  const service = env.runtime.continueWatching;
  const [lookup, setLookup] = useState<{ item: ContinueItem; url?: string }>();
  useLayoutEffect(() => {
    if (item) {
      return service.watchBackdrop?.(item, (result) =>
        setLookup({ item, url: result.status === "ready" ? result.url : undefined }),
      );
    }
  }, [item, service]);
  return lookup?.item === item ? lookup?.url : undefined;
};

export const useProgrammePicture = (env: HomeEnvironment, item: ContinueItem | undefined) => {
  const lookedUp = useBackdropLookup(env, item);
  const [broken, setBroken] = useState<{ item: ContinueItem; urls: readonly string[] }>();
  const brokenUrls = broken && broken.item === item ? broken.urls : [];
  const sources = item ? [...(lookedUp ? [lookedUp] : []), ...pictures(item)] : [];
  const fail = (url: string) => {
    if (item) {
      setBroken((previous) => ({ item, urls: [...(previous?.item === item ? previous.urls : []), url] }));
    }
  };
  return { fail, src: sources.find((url) => !brokenUrls.includes(url)) };
};
