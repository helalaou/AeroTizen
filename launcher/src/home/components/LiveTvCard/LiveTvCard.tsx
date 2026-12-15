import { Tv } from "lucide-preact";

import { LIVE_TV_HOME_ID } from "../../../shared/apps/homeAppIds";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { Icon } from "../../../shared/icons/Icon/Icon";
import type { HomeEnvironment } from "../../types";
import { HomeAppCard } from "../HomeAppCard/HomeAppCard";

import styles from "./LiveTvCard.module.css";

export const LiveTvCard = ({ env, registered }: { env: HomeEnvironment; registered: boolean }) => {
  const { t } = useTranslation();
  const title = t("inputs.liveTv");
  return (
    <HomeAppCard env={env} id={LIVE_TV_HOME_ID} registered={registered} title={title}>
      <div class={styles.content}>
        <Icon class={styles.glyph} icon={Tv} strokeWidth={1.6} />
        <span class={styles.label}>{title}</span>
      </div>
    </HomeAppCard>
  );
};
