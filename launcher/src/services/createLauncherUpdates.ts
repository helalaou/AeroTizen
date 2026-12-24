import type {
  LauncherInstaller,
  LauncherInstallStatus,
  LauncherUpdateCheck,
  LauncherUpdateNotice,
  LauncherUpdateSnapshot,
} from "../contracts/updates";
import { createStore } from "../shared/state/createStore";
import { isNewerVersion, isVersion } from "../shared/versions";

const RELEASES = "https://api.github.com/repos/helalaou/aerotizen/releases?per_page=100";
const CACHE_KEY = "aerotizen.launcherUpdate.check";
const ACKNOWLEDGEMENT_KEY = "aerotizen.launcherUpdate.acknowledgement";
// A few requests a day stay far below GitHub's anonymous limit of 60 an hour per address.
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
// Keeps repeated presses of "Check for updates" from spending that limit.
const MANUAL_INTERVAL_MS = 60 * 1000;
const TIMEOUT_MS = 8000;
const HTTP_OK = 200;
const CHECK_FAILED = "Could not check launcher releases";
const MAX_NOTES = 4;
const MAX_NOTE_LENGTH = 120;

const readNotes = (value: unknown): string[] => {
  if (!Array.isArray(value)) {
    return [];
  }
  return (value as unknown[])
    .filter((note): note is string => typeof note === "string" && note.trim().length > 0)
    .slice(0, MAX_NOTES)
    .map((note) => (note.length > MAX_NOTE_LENGTH ? note.slice(0, MAX_NOTE_LENGTH - 1).trim() + "…" : note));
};

const releaseNotes = (body: unknown) => {
  if (typeof body !== "string") {
    return [];
  }
  // Release Please writes one bullet per change, with optional scope and GitHub references.
  const bullets = body.match(/^[*+-] .+$/gm) || [];
  return readNotes(
    bullets.map((bullet) =>
      bullet
        .slice(2)
        .replace(/^\*\*[^*]+:\*\*\s*/, "")
        .replace(/\s*\(\[[^\]]+\]\(https:\/\/github\.com\/[^)]+\)\)/g, "")
        .replace(/,?\s+(?:closes|fixes|resolves)\s+\[#[0-9]+\]\(https:\/\/github\.com\/[^)]+\).*$/i, "")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .replace(/\*\*([^*]+)\*\*|`([^`]+)`/g, "$1$2")
        .trim(),
    ),
  );
};

const readStored = (key: string) => {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) || "null");
    return value && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
};

const saveStored = (key: string, value: object) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Keep the notice usable in this session when storage is unavailable.
  }
};

const createReleaseRequest = () => {
  // Chromium 63 can cancel XMLHttpRequest but has no AbortController for fetch.
  const request = new XMLHttpRequest();
  return {
    readPage: (page: number, timeoutMs: number) =>
      new Promise<{ hasNext: boolean; releases: unknown[] }>((resolve, reject) => {
        const fail = () => reject(new Error(CHECK_FAILED));
        request.open("GET", RELEASES + "&page=" + page);
        request.timeout = timeoutMs;
        request.responseType = "json";
        request.onload = () => {
          const releases: unknown = request.response;
          if (request.status !== HTTP_OK || !Array.isArray(releases)) {
            fail();
            return;
          }
          // Read only exposed headers. A cross-origin response may omit Link.
          const hasNext = /^link:[^\r\n]*;[ \t]*rel="next"/im.test(request.getAllResponseHeaders());
          resolve({ releases, hasNext });
        };
        request.onerror = request.ontimeout = request.onabort = fail;
        request.send();
      }),
    abort: () => request.abort(),
  };
};

type ReleaseRequest = ReturnType<typeof createReleaseRequest>;

const findLatestLauncher = async (request: ReleaseRequest) => {
  // Share one timeout across the paginated check.
  const deadline = performance.now() + TIMEOUT_MS;
  let latest: { version: string; body: unknown } | null = null;
  // CLI and launcher releases share this feed. Compare launcher versions across pages.
  for (let page = 1; ; page++) {
    const remainingMs = Math.ceil(deadline - performance.now());
    if (remainingMs <= 0) {
      throw new Error(CHECK_FAILED);
    }
    const { hasNext, releases } = await request.readPage(page, remainingMs);
    for (const item of releases) {
      if (
        !item ||
        typeof item !== "object" ||
        !("tag_name" in item) ||
        typeof item.tag_name !== "string" ||
        !item.tag_name.startsWith("launcher-v") ||
        !("draft" in item) ||
        item.draft !== false ||
        !("prerelease" in item) ||
        item.prerelease !== false
      ) {
        continue;
      }
      const version = item.tag_name.slice("launcher-v".length);
      if (isVersion(version) && (latest === null || isNewerVersion(version, latest.version))) {
        latest = { version, body: "body" in item ? item.body : null };
      }
    }
    if (!hasNext) {
      return latest;
    }
  }
};

export interface LauncherUpdates extends LauncherUpdateNotice {
  check(): Promise<void>;
  dispose(): void;
}

export const createLauncherUpdates = (
  installedVersion: string,
  installer: LauncherInstaller | null = null,
  tizenVersion: string | null = null,
): LauncherUpdates => {
  const cached = readStored(CACHE_KEY);
  const storedAck = readStored(ACKNOWLEDGEMENT_KEY);
  let latest = cached && "latest" in cached && isVersion(cached.latest) ? cached.latest : null;
  let notes = readNotes(cached && "notes" in cached ? cached.notes : null);
  let attemptedAt =
    cached && "attemptedAt" in cached && typeof cached.attemptedAt === "number" ? cached.attemptedAt : 0;
  let acknowledged =
    storedAck &&
    "installedVersion" in storedAck &&
    isVersion(storedAck.installedVersion) &&
    "latestVersion" in storedAck &&
    isVersion(storedAck.latestVersion)
      ? { installedVersion: storedAck.installedVersion, latestVersion: storedAck.latestVersion }
      : null;
  let request: ReleaseRequest | undefined;
  let disposed = false;
  let manual: LauncherUpdateCheck = "idle";
  let attempt: { status: LauncherInstallStatus; version: string } | null = null;

  const installStatus = (latestVersion: string | null): LauncherInstallStatus => {
    if (!installer) {
      return "unsupported";
    }
    if (attempt && (attempt.status === "installing" || attempt.version === latestVersion)) {
      return attempt.status;
    }
    return latestVersion && installer.failedVersion === latestVersion ? "reverted" : "ready";
  };
  const snapshot = (): LauncherUpdateSnapshot => {
    const latestVersion =
      latest && isVersion(installedVersion) && isNewerVersion(latest, installedVersion) ? latest : null;
    const unread = Boolean(
      latestVersion &&
      (!acknowledged ||
        (isNewerVersion(installedVersion, acknowledged.installedVersion) &&
          isNewerVersion(latestVersion, acknowledged.latestVersion))),
    );
    return {
      check: manual,
      install: installStatus(latestVersion),
      installedVersion,
      latestVersion,
      releaseNotes: latestVersion ? notes : [],
      unread,
    };
  };
  const store = createStore(snapshot());
  const publish = (check: LauncherUpdateCheck) => {
    manual = check;
    store.set(snapshot());
  };
  const publishInstall = (version: string, status: LauncherInstallStatus) => {
    if (!disposed) {
      attempt = { version, status };
      store.set(snapshot());
    }
  };
  // After a check from Settings, an update shows its own notice; otherwise confirm the version is current.
  const settledCheck = (): LauncherUpdateCheck => (snapshot().latestVersion ? "idle" : "current");
  const run = async (intervalMs: number, fromSettings: boolean) => {
    const now = Date.now();
    if (disposed || request || !isVersion(installedVersion)) {
      return;
    }
    if (now >= attemptedAt && now - attemptedAt < intervalMs) {
      if (fromSettings) {
        // Checked moments ago. Report that result instead of asking GitHub again.
        publish(settledCheck());
      }
      return;
    }
    if (fromSettings) {
      publish("checking");
    }
    attemptedAt = now;
    saveStored(CACHE_KEY, { latest, notes, attemptedAt });
    try {
      request = createReleaseRequest();
      const found = await findLatestLauncher(request);
      if (!disposed) {
        latest = found?.version ?? null;
        notes = releaseNotes(found?.body);
        saveStored(CACHE_KEY, { latest, notes, attemptedAt });
        publish(manual === "checking" ? settledCheck() : manual);
      }
    } catch {
      // Keep the last known result. A failed request also waits for the next interval.
      if (manual === "checking" && !disposed) {
        publish("failed");
      }
    } finally {
      request = undefined;
    }
  };
  return {
    tizenVersion,
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    acknowledge() {
      const { latestVersion, unread } = store.getSnapshot();
      if (latestVersion && unread) {
        acknowledged = { installedVersion, latestVersion };
        saveStored(ACKNOWLEDGEMENT_KEY, acknowledged);
        store.set(snapshot());
      }
    },
    check: () => run(CHECK_INTERVAL_MS, false),
    checkNow() {
      if (request) {
        // A background check is already running. Show its result when it finishes.
        publish("checking");
        return;
      }
      void run(MANUAL_INTERVAL_MS, true);
    },
    install() {
      const { install, latestVersion } = store.getSnapshot();
      if (!installer || !latestVersion || install === "installing") {
        return;
      }
      publishInstall(latestVersion, "installing");
      installer.install(latestVersion).then(
        // A finished install restarts the launcher, so the page stays busy until then.
        (result) => publishInstall(latestVersion, result === "restarting" ? "installing" : "needsComputer"),
        () => publishInstall(latestVersion, "failed"),
      );
    },
    dispose() {
      disposed = true;
      request?.abort();
    },
  };
};
