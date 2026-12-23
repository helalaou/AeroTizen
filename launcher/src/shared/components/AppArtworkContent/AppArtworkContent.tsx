import type { AppPresentation } from "../../../contracts/launcher";
import type { useImageSequence } from "../../hooks/useImageSequence";
import type { AppFallbackVariant } from "../AppFallback/AppFallback";
import { AppFallback } from "../AppFallback/AppFallback";

import styles from "./AppArtworkContent.module.css";

// Match the size of Samsung's full-size square artwork.
const MIN_TILE_ARTWORK_SIZE_PX = 304;
// Some apps ship a TV banner, which already shows their name, instead of a square icon.
const MAX_BANNER_ASPECT_RATIO = 16 / 9;

export const AppArtworkContent = ({
  presentation,
  artwork,
  variant = "home",
}: {
  presentation: AppPresentation;
  artwork: ReturnType<typeof useImageSequence>;
  variant?: AppFallbackVariant;
}) => {
  const { size } = artwork;
  const packageIcon = artwork.loaded && !!presentation.appIcon && artwork.src === presentation.appIcon;
  const large = size !== null && Math.min(size.widthPx, size.heightPx) >= MIN_TILE_ARTWORK_SIZE_PX;
  const banner =
    packageIcon &&
    large &&
    size.widthPx > size.heightPx &&
    size.widthPx <= Math.ceil(size.heightPx * MAX_BANNER_ASPECT_RATIO);
  const compact = packageIcon && !banner && !(large && size.widthPx === size.heightPx);
  return (
    <div
      class={styles.content + " " + styles[variant] + (compact ? " " + styles.compact : "")}
      data-app-artwork-kind={compact ? "icon" : "artwork"}
    >
      {banner && (
        <div data-app-artwork-backdrop>
          <div class={styles.edge}>
            <img class={styles.topEdge} alt="" src={artwork.src} />
          </div>
          <div class={styles.edge + " " + styles.lower}>
            <img class={styles.bottomEdge} alt="" src={artwork.src} />
          </div>
        </div>
      )}
      {artwork.src ? (
        <img
          key={artwork.src}
          ref={artwork.ref}
          class={styles.image + (compact ? " " + styles.icon : "")}
          data-app-artwork
          alt=""
          src={artwork.src}
          hidden={!artwork.loaded}
          style={{ display: artwork.loaded ? undefined : "none" }}
          onLoad={artwork.onLoad}
          onError={artwork.onError}
        />
      ) : null}
      <AppFallback title={presentation.title} hidden={artwork.loaded && !compact} variant={variant} compact={compact} />
    </div>
  );
};
