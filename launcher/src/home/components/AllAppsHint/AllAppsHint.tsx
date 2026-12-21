import { Check } from "lucide-preact";

import { useTranslation } from "../../../shared/i18n/useTranslation";
import { Icon } from "../../../shared/icons/Icon/Icon";

import styles from "./AllAppsHint.module.css";

// Stands in for the check badge so each language can place it where it reads naturally.
const CHECK_MARKER = "\uE000";

export const AllAppsHint = ({ visible }: { visible: boolean }) => {
  const { t } = useTranslation();
  if (!visible) {
    return null;
  }
  const [before, after = ""] = t("home.allAppsHint", { check: CHECK_MARKER }).split(CHECK_MARKER);
  return (
    <p id="all-apps-hint" class={styles.hint} data-all-apps-hint>
      {before}
      <span class={styles.badge} data-all-apps-hint-badge>
        <Icon icon={Check} />
      </span>
      {after}
    </p>
  );
};
