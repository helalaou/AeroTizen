import type { ContinueItem } from "../../../contracts/launcher";
import type { HomeEnvironment } from "../../types";
import { CinemaBackdrop } from "../CinemaFeature/CinemaBackdrop";

import styles from "./ProgrammeBackdrop.module.css";
import { useFocusedProgramme } from "./useFocusedProgramme";
import { useProgrammeBackdrop } from "./useProgrammeBackdrop";

export const ProgrammeBackdrop = ({
  env,
  items,
  onBackdropVisibilityChange,
}: {
  env: HomeEnvironment;
  items: readonly ContinueItem[];
  onBackdropVisibilityChange(visible: boolean): void;
}) => {
  const backdrop = useProgrammeBackdrop(env, useFocusedProgramme(env, items));
  return (
    <div class={styles.layer} aria-hidden="true">
      <CinemaBackdrop {...backdrop} onVisibilityChange={onBackdropVisibilityChange} />
    </div>
  );
};
