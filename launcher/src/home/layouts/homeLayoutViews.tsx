import type { HomeLayoutId } from "../../shared/homeLayout";
import { ProgrammeBackdrop } from "../components/ProgrammeBackdrop/ProgrammeBackdrop";

import { cinemaLayout } from "./CinemaLayout/CinemaLayout";
import { DiptychLayout, diptychRootClass } from "./DiptychLayout/DiptychLayout";
import type { HomeLayoutSectionsProps, HomeLayoutView } from "./types";

const FlowSections = ({ definition, sections }: HomeLayoutSectionsProps) => (
  <>{[...definition.main, ...definition.belowFold].map((section) => sections[section].content)}</>
);

const homeLayoutViews: Readonly<Record<HomeLayoutId, HomeLayoutView>> = {
  standard: { Sections: FlowSections, programmeCardDetails: "below" },
  cinema: cinemaLayout,
  diptych: {
    Page: DiptychLayout,
    ProgrammeFeature: ProgrammeBackdrop,
    Sections: FlowSections,
    programmeCardDetails: "bare",
    rootClass: diptychRootClass,
  },
};

export const getHomeLayoutView = (id: HomeLayoutId): HomeLayoutView => homeLayoutViews[id];
