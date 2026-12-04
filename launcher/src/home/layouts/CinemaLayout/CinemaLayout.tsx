import type { HomeSection } from "../../../shared/homeLayout";
import { CinemaFeature } from "../../components/CinemaFeature/CinemaFeature";
import { HomeGreeting } from "../../components/HomeGreeting/HomeGreeting";
import type { HomeLayoutSectionsProps, HomeLayoutView } from "../types";

import styles from "./CinemaLayout.module.css";

const CinemaSections = ({ definition, env, sections }: HomeLayoutSectionsProps) => {
  const visible = (list: readonly HomeSection[]) => list.filter((section) => sections[section].visible);
  const programmes = visible(definition.main);
  const home = visible(definition.belowFold);
  const rail = (section: HomeSection) => (
    <div key={section} class={styles.rail} data-home-scroll-anchor>
      {sections[section].content}
    </div>
  );
  return (
    <>
      {programmes.length > 0 && (
        <div key="programmes" class={styles.screen} data-home-screen="programmes">
          {programmes.map(rail)}
        </div>
      )}
      {home.length > 0 && (
        <div key="home" class={styles.screen} data-home-screen="home">
          <HomeGreeting env={env} />
          {home.map(rail)}
        </div>
      )}
    </>
  );
};

export const cinemaLayout: HomeLayoutView = {
  ProgrammeFeature: CinemaFeature,
  Sections: CinemaSections,
  programmeCardDetails: "overlay",
  rootClass: styles.home,
};
