import { backdropRootClass, ProgrammeBackdrop } from "../../components/ProgrammeStage/ProgrammeBackdrop";
import { ProgrammeStage } from "../../components/ProgrammeStage/ProgrammeStage";
import type { HomeLayoutSectionsProps, HomeLayoutView } from "../types";

import styles from "./LoungeLayout.module.css";

const LoungeSections = ({ env, items, sections }: HomeLayoutSectionsProps) => {
  const programmes = items.length > 0;
  return (
    <div class={styles.sections}>
      <div class={styles.first} data-programmes={programmes ? "true" : "false"}>
        {programmes && (
          <div class={styles.programmes}>
            <ProgrammeStage env={env} items={items} className={styles.stage} />
            {sections.continueWatching.content}
          </div>
        )}
        <section data-home-section="apps" hidden={!sections.apps.visible}>
          {sections.apps.content}
        </section>
      </div>
      {sections.inputs.content}
    </div>
  );
};

export const loungeLayout: HomeLayoutView = {
  ProgrammeFeature: ProgrammeBackdrop,
  rootClass: backdropRootClass,
  Sections: LoungeSections,
  showProgrammeDetails: true,
};
