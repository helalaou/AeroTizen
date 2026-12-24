import { expect, test, vi } from "vitest";

import { createLauncherUpdates } from "./createLauncherUpdates";

test("a release check keeps the updater busy until the current install ends", async () => {
  let finishCheck: (() => void) | undefined;
  class ReleaseRequest {
    status = 200;
    response = [{ tag_name: "launcher-v4.2.0", draft: false, prerelease: false }];
    onload: (() => void) | undefined;
    open() {}
    getAllResponseHeaders() {
      return "";
    }
    send() {
      finishCheck = () => this.onload?.();
    }
  }
  vi.stubGlobal("XMLHttpRequest", ReleaseRequest);
  const cacheKey = "aerotizen.launcherUpdate.check";
  localStorage.setItem(cacheKey, JSON.stringify({ latest: "4.1.0" }));
  let rejectInstall: (error: Error) => void = () => {};
  const firstInstall = new Promise<never>((_, reject) => {
    rejectInstall = reject;
  });
  const install = vi.fn(() => new Promise<"restarting">(() => {})).mockReturnValueOnce(firstInstall);
  const updates = createLauncherUpdates("4.0.0", { failedVersion: null, install });

  try {
    const checking = updates.check();
    updates.install();
    expect(install).toHaveBeenCalledExactlyOnceWith("4.1.0");

    finishCheck?.();
    await checking;
    expect(updates.getSnapshot()).toMatchObject({ latestVersion: "4.2.0", install: "installing" });
    updates.install();
    expect(install).toHaveBeenCalledTimes(1);

    rejectInstall(new Error("Offline"));
    await firstInstall.catch(() => {});
    expect(updates.getSnapshot().install).toBe("ready");
    updates.install();
    expect(install).toHaveBeenLastCalledWith("4.2.0");
  } finally {
    updates.dispose();
    vi.unstubAllGlobals();
    localStorage.removeItem(cacheKey);
  }
});
