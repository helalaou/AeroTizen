import { ArrowRight, CircleCheck } from "lucide-preact";
import { useLayoutEffect, useRef } from "preact/hooks";

import type { LauncherRuntime } from "../../platform/tizen/launcherRuntime";
import { Wordmark } from "../../shared/components/Wordmark/Wordmark";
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
        <Wordmark class={styles.wordmark} />
        <h2 id={TITLE_ID} class={styles.title}>
          <span>{translate("update.finished")}</span>
          <Icon icon={CircleCheck} class={styles.done} />
        </h2>
        <p id={VERSIONS_ID} hidden>
          {`${translate("update.previousVersion")}: ${update.from}. ${translate("update.newVersion")}: ${update.to}.`}
        </p>
        <div class={styles.versions} aria-hidden="true">
          <bdi class={styles.version}>{update.from}</bdi>
          <Icon icon={ArrowRight} class={styles.arrow} mirrorInRtl />
          <bdi class={`${styles.version} ${styles.current}`}>{update.to}</bdi>
        </div>
        <button ref={button} type="button" class={styles.dismiss} onClick={onDismiss}>
          {translate("update.dismiss")}
        </button>
      </div>
    </div>
  );
};
