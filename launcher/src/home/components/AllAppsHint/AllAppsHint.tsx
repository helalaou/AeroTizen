import { Check } from "lucide-preact";

import { useTranslation } from "../../../shared/i18n/useTranslation";
import { Icon } from "../../../shared/icons/Icon/Icon";

import styles from "./AllAppsHint.module.css";

// Private-use characters stand in for the check badge and the bold "hold" phrase,
// so each language can place them where they read naturally.
const CHECK = "\uE000";
const HOLD_START = "\uE001";
const HOLD_END = "\uE002";

export const AllAppsHint = ({ visible }: { visible: boolean }) => {
  const { t } = useTranslation();
  if (!visible) {
    return null;
  }
  const text = t("home.allAppsHint", { check: CHECK, holdStart: HOLD_START, holdEnd: HOLD_END });
  let bold = false;
  return (
    <p id="all-apps-hint" class={styles.hint} data-all-apps-hint>
      {text.split(/([\uE000-\uE002])/).map((part, index) => {
        if (part === CHECK) {
          return (
            <span key={index} class={styles.badge} data-all-apps-hint-badge>
              <Icon icon={Check} />
            </span>
          );
        }
        if (part === HOLD_START || part === HOLD_END) {
          bold = part === HOLD_START;
          return null;
        }
        return bold ? (
          <strong key={index} class={styles.hold} data-all-apps-hint-hold>
            {part}
          </strong>
        ) : (
          part
        );
      })}
    </p>
  );
};
