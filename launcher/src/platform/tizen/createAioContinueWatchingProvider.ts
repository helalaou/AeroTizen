import type { ContinueWatchingProvider } from "../../contracts/continueWatching";

import type { LauncherRuntime } from "./launcherRuntime";

export const AIO_APP_ID = "io.github.viren070.aiostreams";
const LOCAL_PORT = "aio.aero.resume.v1";
const REMOTE_PORT = "aio.app.resume.v1";
const ITEM_ID = /^[a-zA-Z0-9._:-]{1,128}$/;
const NONCE = /^[a-f0-9]{32}$/;
type Pair = { key: string; value: string };
type LocalPort = {
  addMessagePortListener(listener: (data: Pair[], remote: { appId: string; messagePortName: string }) => void): number;
  removeMessagePortListener(id: number): void;
};
interface Host {
  tizen?: {
    messageport?: {
      requestLocalMessagePort(name: string): LocalPort;
      requestRemoteMessagePort(
        appId: string,
        name: string,
      ): {
        sendMessage(data: Pair[], local: LocalPort): void;
      };
    };
  };
}

const number = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0);

export const decodeAioSnapshot = (raw: string, nonce: string): unknown[] => {
  if (raw.length > 3200 || !NONCE.test(nonce)) {
    return [];
  }
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed) || parsed.length > 3) {
    return [];
  }
  const seen = new Set<string>();
  const records: unknown[] = [];
  for (const item of parsed as unknown[]) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const record = item as Record<string, unknown>;
    const id = record.id;
    const title = record.title;
    const kind = record.kind;
    if (
      typeof id !== "string" ||
      !ITEM_ID.test(id) ||
      seen.has(id) ||
      typeof title !== "string" ||
      !title.trim() ||
      title.length > 100 ||
      (kind !== "movie" && kind !== "episode")
    ) {
      continue;
    }
    const duration = number(record.duration);
    const playback = Math.min(duration, number(record.playback));
    if (!duration || !playback) {
      continue;
    }
    seen.add(id);
    const imdb = typeof record.imdb === "string" && /^tt[0-9]{7,12}$/.test(record.imdb) ? record.imdb : "";
    records.push({
      app_id: AIO_APP_ID,
      content_id: id,
      content_title: title,
      // Stable item identity; the current request nonce lives in the provider.
      payload: JSON.stringify({ id }),
      media_type: kind,
      duration,
      playback,
      season: number(record.season),
      episode: number(record.episode),
      timestamp: number(record.timestamp),
      // Only public artwork identifiers, never a URL supplied by the other app.
      image_url: imdb ? "https://images.metahub.space/poster/small/" + imdb + "/img" : "",
      background_url: imdb ? "https://images.metahub.space/background/medium/" + imdb + "/img" : "",
    });
  }
  return records;
};

export const createAioContinueWatchingProvider = (
  runtime: Pick<LauncherRuntime, "homewatch" | "tizen" | "toast" | "translate">,
  host: Window,
): ContinueWatchingProvider => {
  const mp = (host as unknown as Host).tizen?.messageport;
  let local: LocalPort | undefined;
  let listener: number | undefined;
  let pending: { nonce: string; timer: number; done: (error: boolean, records?: unknown) => void } | undefined;
  let disposed = false;
  let lease: { nonce: string; ids: Set<string>; expires: number } | undefined;

  const settle = (error: boolean, records?: unknown) => {
    if (!pending) {
      return;
    }
    const request = pending;
    pending = undefined;
    host.clearTimeout(request.timer);
    lease =
      !error && Array.isArray(records) && records.length
        ? {
            nonce: request.nonce,
            ids: new Set(records.map((record: { content_id: string }) => record.content_id)),
            expires: Date.now() + 30000,
          }
        : undefined;
    request.done(error, records);
  };
  const cancel = () => {
    lease = undefined;
    settle(true);
  };
  const connect = () => {
    if (!mp) {
      throw new Error("MessagePort unavailable");
    }
    if (!local) {
      local = mp.requestLocalMessagePort(LOCAL_PORT);
      listener = local.addMessagePortListener((data, remote) => {
        if (!pending || remote?.appId !== AIO_APP_ID || remote.messagePortName !== REMOTE_PORT) {
          return;
        }
        const get = (key: string) => data.find((pair) => pair.key === key)?.value;
        if (get("type") !== "result" || get("nonce") !== pending.nonce) {
          return;
        }
        try {
          settle(false, decodeAioSnapshot(get("records") || "", pending.nonce));
        } catch {
          settle(true);
        }
      });
    }
    return local;
  };
  const send = (data: Pair[]) => {
    const reply = connect();
    if (!mp) {
      throw new Error("MessagePort unavailable");
    }
    mp.requestRemoteMessagePort(AIO_APP_ID, REMOTE_PORT).sendMessage(data, reply);
  };
  return {
    discover(inventory) {
      const app = inventory.find((entry) => entry.id === AIO_APP_ID);
      return app && mp && !disposed
        ? [
            {
              id: app.id,
              name: "AIOStreams",
              icon: app.iconPath,
              storeId: "",
              localFeedId: AIO_APP_ID,
              supportsSeparateBackdrop: true,
              status: "Not selected",
            },
          ]
        : [];
    },
    read(_source, done) {
      if (pending) {
        settle(true);
      }
      if (disposed || !mp) {
        done(true);
        return;
      }
      try {
        const nonce = Array.from(host.crypto.getRandomValues(new Uint8Array(16)), (value) =>
          value.toString(16).padStart(2, "0"),
        ).join("");
        pending = { nonce, done, timer: host.setTimeout(() => settle(true), 10000) };
        send([
          { key: "type", value: "read" },
          { key: "nonce", value: nonce },
        ]);
      } catch {
        if (pending) {
          settle(true);
        } else {
          done(true);
        }
      }
    },
    open(item) {
      if (disposed || item.sourceId !== AIO_APP_ID) {
        return;
      }
      const failed = () => runtime.toast(runtime.translate("apps.openFailed", { name: item.title }));
      try {
        const payload = JSON.parse(item.payload) as { id?: string };
        const current = lease;
        if (
          !current ||
          current.expires < Date.now() ||
          !payload.id ||
          !ITEM_ID.test(payload.id) ||
          !current.ids.has(payload.id)
        ) {
          return;
        }
        const nonce = current.nonce;
        const id = payload.id;
        const launch = () => {
          try {
            const tizen = runtime.tizen;
            if (!tizen?.application || !tizen.ApplicationControl || !tizen.ApplicationControlData) {
              failed();
              return;
            }
            const control = new tizen.ApplicationControl(
              "http://tizen.org/appcontrol/operation/view",
              null,
              null,
              null,
              [
                new tizen.ApplicationControlData("aio.cw.nonce", [nonce]),
                new tizen.ApplicationControlData("aio.cw.id", [id]),
              ],
            );
            tizen.application.launchAppControl(control, AIO_APP_ID, null, failed);
          } catch {
            failed();
          }
        };
        if (runtime.homewatch.prepareAppLaunch) {
          runtime.homewatch.prepareAppLaunch(AIO_APP_ID, launch, failed);
        } else {
          runtime.homewatch.watch(AIO_APP_ID);
          launch();
        }
      } catch {
        failed();
      }
    },
    cancel,
    dispose() {
      disposed = true;
      cancel();
      if (local && listener !== undefined) {
        local.removeMessagePortListener(listener);
      }
      local = undefined;
    },
  };
};
