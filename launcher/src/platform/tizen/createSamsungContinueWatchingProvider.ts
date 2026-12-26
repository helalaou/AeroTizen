import type { AppRecord } from "../../contracts/apps";
import type { ContinueWatchingProvider } from "../../contracts/continueWatching";
import type { ContinueSource } from "../../contracts/launcher";
import type { AppCatalog } from "../../shared/apps/appCatalog";
import { shortAppName } from "../../shared/apps/appNames";

import type { LauncherRuntime } from "./launcherRuntime";

const METADATA_PREFIX = "http://samsung.com/tv/metadata/";
const ENDPOINT = "http://localhost:9013/?module=EBHelper&func=GetItems";
const TIMEOUT_MS = 5_000;
const MAX_RESPONSE_CHARACTERS = 2_000_000;

type FeedRequest = Pick<
  XMLHttpRequest,
  | "abort"
  | "onabort"
  | "onerror"
  | "onload"
  | "ontimeout"
  | "open"
  | "responseText"
  | "send"
  | "setRequestHeader"
  | "status"
  | "timeout"
>;

interface Dependencies {
  catalog: Pick<AppCatalog, "storeIds">;
  createRequest(): FeedRequest;
  now(): number;
  runtime: Pick<LauncherRuntime, "config" | "homewatch" | "tizen" | "toast" | "translate">;
}

const supportsContinueWatching = (entry: unknown) => {
  if (!entry || typeof entry !== "object" || !("key" in entry) || !("value" in entry)) {
    return false;
  }
  return (
    (entry.key === METADATA_PREFIX + "app_support_continue_watching" && entry.value === "true") ||
    (entry.key === METADATA_PREFIX + "use.continue_watching" && entry.value === "bg_service")
  );
};
const hasNoRecords = (records: unknown) => Array.isArray(records) && records.length === 0;
const cancelled = (error: unknown) =>
  !!error && typeof error === "object" && "cancelled" in error && error.cancelled === true;

export const createSamsungContinueWatchingProvider = ({
  catalog,
  runtime,
  createRequest,
  now,
}: Dependencies): ContinueWatchingProvider => {
  const requests = new Map<FeedRequest, () => void>();
  // Successful reads are kept: discovery repeats on every return to the launcher.
  const metadataSupport = new Map<
    string,
    { readonly supported: boolean; readonly version?: string; readonly installTimeMs?: number }
  >();
  let requestId = 0;
  let disposed = false;
  // Updates and reinstalls can change support, even when the version stays the same.
  const knownSupport = ({ id, version, installTimeMs }: AppRecord) => {
    const known = metadataSupport.get(id);
    return known && known.version === version && known.installTimeMs === installTimeMs ? known.supported : undefined;
  };
  const isSupported = (app: AppRecord) => {
    const known = knownSupport(app);
    if (known !== undefined) {
      return known;
    }
    const { id, version, installTimeMs } = app;
    try {
      const metadata = runtime.tizen?.application?.getAppMetaData?.(id);
      if (Array.isArray(metadata)) {
        const supported = (metadata as unknown[]).some(supportsContinueWatching);
        metadataSupport.set(id, { supported, version, installTimeMs });
        return supported;
      }
    } catch {
      /* Unavailable metadata does not establish support. */
    }
    return false;
  };
  const cancel = () => {
    const pending = [...requests];
    requests.clear();
    pending.forEach(([request, finish]) => {
      // Settle first: some TV engines do not deliver onabort, or deliver it late.
      finish();
      try {
        request.abort();
      } catch {
        /* Other pending reads must still be cancelled. */
      }
    });
  };
  const readFeed = (storeId: string, done: (error: boolean, records?: unknown) => void) => {
    if (disposed) {
      done(true);
      return;
    }
    let request: FeedRequest;
    try {
      request = createRequest();
    } catch {
      done(true);
      return;
    }
    let settled = false;
    const finish = (error: boolean, records?: unknown) => {
      if (settled) {
        return;
      }
      settled = true;
      requests.delete(request);
      done(error, records);
    };
    requests.set(request, () => finish(true));
    request.onload = () => {
      let records: unknown;
      try {
        if (request.status !== 200 || request.responseText.length > MAX_RESPONSE_CHARACTERS) {
          finish(true);
          return;
        }
        records = JSON.parse(request.responseText) as unknown;
        // Tizen 6.5 sends null for an empty feed.
        if (records === null) {
          records = [];
        }
      } catch {
        finish(true);
        return;
      }
      finish(!Array.isArray(records), records);
    };
    request.onerror = request.ontimeout = request.onabort = () => finish(true);
    try {
      // app_id alone is not a cache key. Keep every source and retry fresh.
      const key = storeId + "-" + now() + "-" + ++requestId;
      request.open("GET", ENDPOINT + "&_aerotizen=" + encodeURIComponent(key), true);
      request.timeout = TIMEOUT_MS;
      request.setRequestHeader("app_id", storeId);
      request.send();
    } catch {
      finish(true);
    }
  };
  return {
    discover(inventory) {
      if (disposed) {
        return [];
      }
      const groups = Object.create(null) as Record<string, AppRecord[]>;
      const installed = new Set<string>();
      inventory.forEach((app) => {
        const key = app.packageId || app.id;
        (groups[key] || (groups[key] = [])).push(app);
        installed.add(app.id);
      });
      // A removed app can come back as a different version.
      [...metadataSupport.keys()].filter((id) => !installed.has(id)).forEach((id) => metadataSupport.delete(id));
      const found: ContinueSource[] = [];
      Object.keys(groups).forEach((key) => {
        const foreground = groups[key].filter(
          (app) => app.show !== false && app.name && !runtime.config.HIDDEN_APPS.test(app.id),
        );
        // Metadata reads block the UI. Skip packages that could never be offered as a source.
        if (!foreground.length) {
          return;
        }
        // A kept result can settle the package before any unread or denied companion is read.
        if (!groups[key].some(knownSupport) && !groups[key].some(isSupported)) {
          return;
        }
        foreground.sort(
          (left, right) => Number(catalog.storeIds(right.id).length > 0) - Number(catalog.storeIds(left.id).length > 0),
        );
        const app = foreground[0];
        const storeIds = catalog.storeIds(app.id);
        found.push({
          id: app.id,
          name: shortAppName(app.name || ""),
          icon: app.iconPath || "",
          storeIds,
          status: storeIds.length ? "Not selected" : "App ID unavailable",
        });
      });
      return found;
    },
    read(source, done) {
      const { storeIds } = source;
      if (!storeIds.length) {
        done(true);
        return;
      }
      // An alternate ID is read only when the previous one answers with an empty feed.
      const readFrom = (index: number) =>
        readFeed(storeIds[index], (error, records) => {
          if (!error && hasNoRecords(records) && index + 1 < storeIds.length) {
            readFrom(index + 1);
            return;
          }
          done(error, records);
        });
      readFrom(0);
    },
    cancel,
    open(item) {
      if (disposed) {
        return;
      }
      const failed = (error?: unknown) => {
        if (!disposed && !cancelled(error)) {
          runtime.toast(runtime.translate("apps.openFailed", { name: item.title }));
        }
      };
      try {
        const tizen = runtime.tizen;
        if (!tizen?.ApplicationControl || !tizen.ApplicationControlData || !tizen.application) {
          failed();
          return;
        }
        const data = [new tizen.ApplicationControlData("PAYLOAD", [JSON.stringify({ values: item.payload })])];
        const control = new tizen.ApplicationControl(
          "http://tizen.org/appcontrol/operation/view",
          null,
          null,
          null,
          data,
        );
        let launched = false;
        const launch = () => {
          // Feed cancellation on hide must not cancel a valid app handoff.
          if (disposed || launched) {
            return;
          }
          launched = true;
          try {
            tizen.application?.launchAppControl(control, item.sourceId, null, failed);
          } catch {
            failed();
          }
        };
        if (runtime.homewatch.prepareAppLaunch) {
          runtime.homewatch.prepareAppLaunch(item.sourceId, launch, failed);
        } else {
          runtime.homewatch.watch(item.sourceId);
          launch();
        }
      } catch {
        failed();
      }
    },
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      cancel();
    },
  };
};
