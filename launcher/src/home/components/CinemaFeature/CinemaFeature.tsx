import type { ContinueItem } from "../../../contracts/launcher";
import type { HomeEnvironment } from "../../types";
import { useFocusedProgramme } from "../ProgrammeBackdrop/useFocusedProgramme";
import { useProgrammeBackdrop } from "../ProgrammeBackdrop/useProgrammeBackdrop";

import { CinemaBackdrop } from "./CinemaBackdrop";
import styles from "./CinemaFeature.module.css";
import { CinemaProgrammeDetails } from "./CinemaProgrammeDetails";

interface Props {
  env: HomeEnvironment;
  items: readonly ContinueItem[];
  onBackdropVisibilityChange(visible: boolean): void;
}

export const CinemaFeature = ({ env, items, onBackdropVisibilityChange }: Props) => {
  const item = useFocusedProgramme(env, items);
  const backdrop = useProgrammeBackdrop(env, item);
  return (
    <div class={styles.feature} aria-hidden="true">
      <CinemaBackdrop {...backdrop} onVisibilityChange={onBackdropVisibilityChange} />
      {item && <CinemaProgrammeDetails env={env} item={item} />}
    </div>
  );
};
