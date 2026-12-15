import type { ContinueItem } from "../../../contracts/launcher";
import { useStore } from "../../../shared/hooks/useStore";
import type { HomeEnvironment } from "../../types";
import { CinemaBackdrop } from "../CinemaFeature/CinemaBackdrop";

import styles from "./ProgrammeBackdrop.module.css";
import { useFocusedProgramme } from "./useFocusedProgramme";
import { useProgrammePicture } from "./useProgrammePicture";

export const backdropRootClass = styles.home;

export const ProgrammeBackdrop = ({
  env,
  items,
  onBackdropVisibilityChange,
}: {
  env: HomeEnvironment;
  items: readonly ContinueItem[];
  onBackdropVisibilityChange(visible: boolean): void;
}) => {
  const enabled = useStore(env.settings).continueWatchingBackdrop;
  const focused = useFocusedProgramme(env, items, false);
  const { fail, src } = useProgrammePicture(env, enabled ? focused : undefined);
  return enabled ? (
    <div class={styles.feature} aria-hidden="true">
      <CinemaBackdrop src={src} onError={fail} onVisibilityChange={onBackdropVisibilityChange} />
    </div>
  ) : null;
};
