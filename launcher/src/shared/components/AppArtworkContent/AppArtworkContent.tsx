import type { AppPresentation } from "../../../contracts/launcher";
import { isFullIconSize, isWideIconSize } from "../../apps/appArtwork";
import type { useImageSequence } from "../../hooks/useImageSequence";
import type { AppFallbackVariant } from "../AppFallback/AppFallback";
import { AppFallback } from "../AppFallback/AppFallback";

import styles from "./AppArtworkContent.module.css";

export const AppArtworkContent = ({
  presentation,
  artwork,
  variant = "home",
}: {
  presentation: AppPresentation;
  artwork: ReturnType<typeof useImageSequence>;
  variant?: AppFallbackVariant;
}) => {
  const packageIcon = artwork.loaded && !!presentation.appIcon && artwork.src === presentation.appIcon;
  const image = artwork.ref.current;
  const full = !!image && isFullIconSize(image.naturalWidth, image.naturalHeight);
  const extended = packageIcon && !full && !!image && isWideIconSize(image.naturalWidth, image.naturalHeight);
  const compact = packageIcon && !full && !extended;
  let kind = "artwork";
  if (compact) {
    kind = "icon";
  } else if (extended) {
    kind = "extended";
  }
  return (
    <div
      class={
        styles.content +
        " " +
        styles[variant] +
        (compact ? " " + styles.compact : "") +
        (extended ? " " + styles.extended : "")
      }
      data-app-artwork-kind={kind}
      style={extended ? { "--app-edge-image": "url(" + JSON.stringify(artwork.src) + ")" } : undefined}
    >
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
