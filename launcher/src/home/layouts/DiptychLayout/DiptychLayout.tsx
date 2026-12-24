import { useTranslation } from "../../../shared/i18n/useTranslation";
import { AppGrid } from "../../components/AppGrid/AppGrid";
import { ContinueScroller } from "../../components/ContinueScroller";
import { FocusCaption } from "../../components/FocusCaption/FocusCaption";
import { InputCard } from "../../components/InputCard/InputCard";
import { PageClock } from "../../components/PageClock/PageClock";
import { clockInPage } from "../../presentation/clockPlace";
import type { HomeLayoutPageProps } from "../types";

import styles from "./DiptychLayout.module.css";

export const diptychRootClass = styles.home;

export const DiptychLayout = ({ env, ids, apps, items, inputs, settings, active }: HomeLayoutPageProps) => {
  const { t } = useTranslation();
  const manyInputs = inputs.length > 4;
  const pageClock = clockInPage(settings, "home");
  return (
    <div
      class={styles.layout}
      data-apps={ids.length ? "true" : "false"}
      data-inputs={inputs.length ? "true" : "false"}
      data-columns={settings.homeCardColumns}
      data-clock={pageClock ? "page" : "header"}
    >
      <div class={styles.text}>
        {pageClock ? <PageClock env={env} settings={settings} className={styles.clock} /> : null}
        <FocusCaption
          env={env}
          ids={ids}
          apps={apps}
          items={items}
          inputs={inputs}
          size={items.length ? "regular" : "large"}
        />
        {inputs.length ? (
          <section data-home-section="inputs" data-layout-block="inputs">
            <div class={styles.inputGrid} data-input-dock data-many={manyInputs ? "true" : "false"}>
              {inputs.map((source) => (
                <InputCard
                  key={env.runtime.inputs.portName(source)}
                  env={env}
                  source={source}
                  compact={false}
                  variant={manyInputs ? "pill" : "inline"}
                />
              ))}
            </div>
          </section>
        ) : null}
      </div>
      <div class={styles.pictures}>
        {items.length ? (
          <div
            class={styles.programmes}
            data-layout-block="continue"
            data-cover-art={settings.continueWatchingCoverArt ? "true" : "false"}
          >
            <ContinueScroller
              coverArt={settings.continueWatchingCoverArt}
              env={env}
              items={items}
              trackClass={styles.programmeTrack}
              details="bare"
            />
          </div>
        ) : null}
        {ids.length ? (
          <section class={styles.apps} data-home-section="apps" data-layout-block="apps">
            <AppGrid
              env={env}
              ids={ids}
              apps={apps}
              settings={settings}
              page="home"
              shown
              active={active}
              label={t("home.homeApps")}
            />
          </section>
        ) : null}
      </div>
    </div>
  );
};
