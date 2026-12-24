import { ArrowRight, CircleCheck } from "lucide-preact";
import { useLayoutEffect, useRef } from "preact/hooks";

import type { LauncherRuntime } from "../../platform/tizen/launcherRuntime";
import { Icon } from "../../shared/icons/Icon/Icon";
import { focusControl } from "../../shared/navigation/focusControl";
import type { FinishedUpdate } from "../../shared/storedLauncher";

import styles from "./UpdateNotice.module.css";

const TITLE_ID = "update-notice-title";
const VERSIONS_ID = "update-notice-versions";

interface UpdateNoticeProps {
  onDismiss(): void;
  translate: LauncherRuntime["translate"];
  update: FinishedUpdate;
}

export const UpdateNotice = ({ onDismiss, translate, update }: UpdateNoticeProps) => {
  const button = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => focusControl(button.current), []);
  return (
    <div class={styles.backdrop} data-update-notice>
      <div
        class={styles.panel}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={TITLE_ID}
        aria-describedby={VERSIONS_ID}
      >
        <Icon icon={CircleCheck} class={styles.done} />
        <h2 id={TITLE_ID} class={styles.title}>
          {translate("update.finished")}
        </h2>
        <div id={VERSIONS_ID} class={styles.versions}>
          <div class={styles.version}>
            <span class={styles.label}>{translate("update.previousVersion")}</span>
            <bdi class={styles.number}>{update.from}</bdi>
          </div>
          <Icon icon={ArrowRight} class={styles.arrow} mirrorInRtl />
          <div class={styles.version}>
            <span class={styles.label}>{translate("update.newVersion")}</span>
            <bdi class={`${styles.number} ${styles.current}`}>{update.to}</bdi>
          </div>
        </div>
        <button ref={button} type="button" class={styles.dismiss} onClick={onDismiss}>
          {translate("update.dismiss")}
        </button>
      </div>
    </div>
  );
};
