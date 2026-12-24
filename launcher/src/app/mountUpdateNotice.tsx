import { render } from "preact";

import type { LauncherRuntime } from "../platform/tizen/launcherRuntime";
import { createInputScope } from "../shared/input/createInputScope";
import { createStore } from "../shared/state/createStore";
import type { FinishedUpdate } from "../shared/storedLauncher";

import { UpdateNotice } from "./UpdateNotice/UpdateNotice";

interface UpdateNoticeOptions {
  onDismiss(): void;
  translate: LauncherRuntime["translate"];
}

// Shown once after an update from the TV, until someone confirms it.
export const mountUpdateNotice = (host: HTMLElement, { onDismiss, translate }: UpdateNoticeOptions) => {
  const visible = createStore(false);
  const hide = () => {
    render(null, host);
    visible.set(false);
  };
  const dismiss = () => {
    if (visible.getSnapshot()) {
      hide();
      onDismiss();
    }
  };
  const inputScope = createInputScope({
    modal: true,
    subscribe: visible.subscribe,
    isActive: visible.getSnapshot,
    handle({ action, phase }) {
      if (phase === "down" && (action === "confirm" || action === "back")) {
        dismiss();
      }
      // Home stays behind the notice, so no key may reach it.
      return "handled";
    },
  });
  return {
    inputScope,
    show(update: FinishedUpdate) {
      render(<UpdateNotice update={update} translate={translate} onDismiss={dismiss} />, host);
      visible.set(true);
    },
    dispose: hide,
  };
};
