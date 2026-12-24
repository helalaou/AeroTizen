import type { LauncherConfig, SettingsBridge } from "../contracts/launcher";
import type { InputScope } from "../contracts/remoteInput";

interface Options {
  readonly document: Document;
  readonly holdMs: number;
  readonly keys: Pick<LauncherConfig["KEY"], "BACK" | "ESC">;
  // The app's input roots in priority order, so a screen above Settings keeps its own Back.
  readonly scopes: readonly InputScope[];
  readonly settings: Pick<SettingsBridge, "close" | "inputScope">;
}

// The TV doesn't report Home while the launcher is on screen, so holding Back is the quick way out.
// The press itself still goes one step back. That step can replace the scope that received the press,
// so the hold is timed here. Bind this before the launcher keys to see the screen as it was pressed.
export const bindSettingsBackHold = ({ document, holdMs, keys, scopes, settings }: Options) => {
  const window = document.defaultView;
  let heldCode: number | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const isSettingsOnTop = () => scopes.find((scope) => scope.getPath().length > 0) === settings.inputScope;
  const cancel = () => {
    clearTimeout(timer);
    timer = undefined;
    heldCode = undefined;
  };
  const keydown = ({ keyCode }: KeyboardEvent) => {
    if (keyCode === heldCode) {
      return;
    }
    cancel();
    if ((keyCode !== keys.BACK && keyCode !== keys.ESC) || !isSettingsOnTop()) {
      return;
    }
    heldCode = keyCode;
    timer = setTimeout(() => {
      if (isSettingsOnTop()) {
        settings.close();
      }
    }, holdMs);
  };
  const keyup = ({ keyCode }: KeyboardEvent) => {
    if (keyCode === heldCode) {
      cancel();
    }
  };
  const visibility = () => {
    if (document.hidden) {
      cancel();
    }
  };
  document.addEventListener("keydown", keydown);
  document.addEventListener("keyup", keyup);
  document.addEventListener("visibilitychange", visibility);
  window?.addEventListener("blur", cancel);
  return () => {
    cancel();
    document.removeEventListener("keydown", keydown);
    document.removeEventListener("keyup", keyup);
    document.removeEventListener("visibilitychange", visibility);
    window?.removeEventListener("blur", cancel);
  };
};
