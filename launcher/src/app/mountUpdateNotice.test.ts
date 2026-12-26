import { within } from "@testing-library/preact";
import type { TestContext } from "vitest";
import { expect, test, vi } from "vitest";

import { launcherConfig } from "../launcherConfig";
import { createInputScope } from "../shared/input/createInputScope";

import { bindLauncherKeys } from "./bindLauncherKeys";
import { mountUpdateNotice } from "./mountUpdateNotice";

const { KEY } = launcherConfig;

const showNotice = (onTestFinished: TestContext["onTestFinished"]) => {
  const host = document.createElement("div");
  document.body.append(host);
  const onDismiss = vi.fn();
  const homeKey = vi.fn(() => "handled" as const);
  const notice = mountUpdateNotice(host, { onDismiss, translate: (key) => key });
  const unbind = bindLauncherKeys(document, KEY, [notice.inputScope, createInputScope({ handle: homeKey })]);
  onTestFinished(() => {
    unbind();
    notice.dispose();
    host.remove();
  });
  notice.show({ from: "3.8.0", to: "3.9.0" });
  const press = (keyCode: number) => {
    document.dispatchEvent(new KeyboardEvent("keydown", { keyCode, cancelable: true }));
    document.dispatchEvent(new KeyboardEvent("keyup", { keyCode, cancelable: true }));
  };
  return { homeKey, onDismiss, press, view: within(host) };
};

test("the notice shows both versions and keeps the remote until it is confirmed", ({ onTestFinished }) => {
  const { homeKey, onDismiss, press, view } = showNotice(onTestFinished);
  expect(view.getByRole("alertdialog").textContent).toMatch(/3\.8\.0.*3\.9\.0/);
  expect(document.activeElement).toBe(view.getByRole("button"));

  press(KEY.RIGHT);
  expect(homeKey).not.toHaveBeenCalled();
  expect(onDismiss).not.toHaveBeenCalled();

  press(KEY.ENTER);
  expect(view.queryByRole("alertdialog")).toBeNull();
  expect(onDismiss).toHaveBeenCalledOnce();

  press(KEY.RIGHT);
  expect(homeKey).toHaveBeenCalled();
});

test("Back closes the notice", ({ onTestFinished }) => {
  const { onDismiss, press, view } = showNotice(onTestFinished);
  press(KEY.BACK);
  expect(view.queryByRole("alertdialog")).toBeNull();
  expect(onDismiss).toHaveBeenCalledOnce();
});
