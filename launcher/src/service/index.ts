import type { ClientRequest, IncomingMessage, Server, ServerResponse } from "http";

import type { DiagnosticHealth, DiagnosticRecord, DiagnosticStorage } from "../contracts/diagnostics";
import type contextFactory from "../diagnostics/context";
import type { DiagnosticsStorageHost } from "../diagnostics/service/openDiagnosticsStore";
import type storageFactory from "../diagnostics/storage";

import type artFactory from "./createArtMode";
import type { ArtModeStatus } from "./createArtMode";
import type modeFactory from "./createHomeMode";
import type { HomePreference } from "./createHomeMode";
import type ipControlFactory from "./createIpControl";
import type { IpControlServiceHost } from "./createIpControl";
import type storeFactory from "./openHomeStore";
import {
  LAUNCHER_APP_ID,
  LOOPBACK_HOST,
  SAMSUNG_API_PORT,
  SAMSUNG_APPLICATIONS_PATH,
  SAMSUNG_INFO_PATH,
  WATCHER_PORT,
} from "./protocol";
import type { BootIdentity, WatchSession } from "./watchSession";
import { decodeSession, encodeSession, WATCH_SESSION_FILENAME } from "./watchSession";

type ServiceTimer = ReturnType<typeof setTimeout>;
type ApiReply = Readonly<Record<string, unknown>>;
type TvCapability = "unknown" | "frame" | "non-frame" | "not-advertised";

interface AppStatus {
  readonly running: boolean;
  readonly visible: boolean;
}

interface AppSnapshot {
  complete: boolean;
  running: Record<string, boolean>;
  timedOut?: boolean;
  visible: string | null;
}

interface LaunchCandidate {
  readonly epoch: number;
  readonly reason: string;
  timer: ServiceTimer | undefined;
  readonly watched: string | null;
}

interface WatcherState {
  apps: string[];
  // Off when the viewer asked aerotizen not to come back over other screens. The launcher sends it.
  automaticReturn: boolean;
  epoch: number;
  guard: {
    capability: TvCapability;
    artMode: ArtModeStatus | "not-supported";
    pending: { reason: string; at: number } | null;
    lastBlocked: string | null;
    launchCalls: number;
    history: { at: number; kind: string; detail: string }[];
  };
  heartbeats: number;
  hiddenSince: number;
  last: string | null;
  lastLaunch: number;
  leaving: boolean;
  running: Record<string, boolean>;
  seen: boolean;
  selfVisible: boolean | null;
  snapAt?: number;
  startup?: ApiReply;
  unseenScanAt?: number;
  watchAt: number;
  watched: string | null;
  watchedHiddenSince: number;
  watchedRan?: boolean;
  watchedStoppedSince?: number;
}

interface ServiceDiagnostics {
  attach(storage: DiagnosticStorage): void;
  flushStorage(): void;
  ingest(events: unknown): boolean;
  record(name: string, data?: unknown): void;
  snapshot(): { schema_version: 1; records: DiagnosticRecord[]; health?: DiagnosticHealth };
}

interface ServiceDiagnosticContext {
  accept(value: unknown): void;
  enrich(snapshot: object, control: ReturnType<ReturnType<typeof modeFactory>["read"]>, state: WatcherState): object;
  start(): void;
}

declare const tizen: DiagnosticsStorageHost &
  IpControlServiceHost & {
    readonly application: {
      launch(id: string, ready: () => void, failed: (error?: { message?: string } | null) => void): void;
    };
  };
declare const require: {
  (name: "fs"): typeof import("fs");
  (name: "http"): typeof import("http");
  (name: "os"): typeof import("os");
  (name: "url"): typeof import("url");
  (name: "./artmode"): typeof artFactory;
  (name: "./home-mode"): typeof modeFactory;
  (name: "./home-store"): typeof storeFactory;
  (name: "./ip-control"): typeof ipControlFactory;
  (name: "./diagnostics"): { createDiagnostics(source: "service"): ServiceDiagnostics };
  (name: "./diagnostics-context"): typeof contextFactory;
  (name: "./diagnostics-store"): typeof storageFactory;
};

const idList = (value: unknown) => (typeof value === "string" ? value : "").split(",").filter(Boolean);
const object = (value: unknown): ApiReply | null =>
  value !== null && typeof value === "object" ? (value as ApiReply) : null;
const errorMessage = (value: unknown) => {
  const message = object(value)?.message;
  return typeof message === "string" ? message : undefined;
};
const eventBatch = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value;
  }
  const packet = object(value);
  return packet?.schema_version === DIAGNOSTIC_SCHEMA_VERSION ? packet.records : null;
};

const isAppStatus = (value: ApiReply | null): value is ApiReply & AppStatus =>
  value !== null && typeof value.running === "boolean" && typeof value.visible === "boolean";

const tvCapability = (info: ApiReply | null): TvCapability => {
  const device = object(info?.device);
  const flag = device?.FrameTVSupport;
  if (flag === true || flag === "true") {
    return "frame";
  }
  if (flag === false || flag === "false") {
    return "non-frame";
  }
  const validDevice =
    device &&
    !Array.isArray(device) &&
    ((typeof device.modelName === "string" && device.modelName.length > 0) ||
      (typeof device.model === "string" && device.model.length > 0) ||
      device.PowerState === "on" ||
      device.PowerState === "standby" ||
      device.PowerState === "off");
  return validDevice && !Object.prototype.hasOwnProperty.call(device, "FrameTVSupport") ? "not-advertised" : "unknown";
};

// Background watcher that makes the launcher behave like the TV's home screen.
// Hidden web apps are frozen on retail TVs, so this runs as a Tizen web service started at
// boot. It polls the TV's local API (port 8001) and relaunches the launcher when Samsung
// Home covers it, while standing aside for apps opened elsewhere (e.g. a phone cast).
//
// Frame TVs get an extra guard: Art Mode also hides the launcher, so every relaunch there
// needs two fresh "Art Mode off" replies and a recheck of the screen. Other TVs keep the
// fast path (short grace period, direct relaunch). The launcher talks to this service over
// http://127.0.0.1:47790.
const http = require("http");
const createArtMode = require("./artmode");
let diagnostics: ServiceDiagnostics = {
  record: function () {},
  flushStorage: function () {},
  attach: function () {},
  ingest: function () {
    return false;
  },
  snapshot: function () {
    return { schema_version: 1, records: [] };
  },
};
try {
  diagnostics = require("./diagnostics").createDiagnostics("service");
} catch (e) {
  /* optional diagnostics */
}
let diagnosticContext: ServiceDiagnosticContext = {
  start: function () {},
  accept: function () {},
  enrich: function (value: object) {
    return value;
  },
};
try {
  diagnosticContext = require("./diagnostics-context")();
} catch (e) {
  /* optional metadata */
}
const SELF = LAUNCHER_APP_ID;
const HIDDEN_GRACE_MS = 250; // non-Frame: Samsung Home appears almost at once
const FRAME_HIDDEN_GRACE_MS = 1500; // Frame: give Art Mode time to report before reclaiming
const WATCHED_HIDDEN_GRACE_MS = 1500; // non-Frame: an app can briefly report invisible during transitions
const APP_GRACE_MS = 2500;
const WATCH_STOP_GRACE_MS = 1500; // a watched app must stay stopped this long before it's dropped
const WATCH_COVER_GRACE_MS = 10000; // an app the launcher opened may take this long to cover it
const INVENTORY_SCAN_INTERVAL_MS = 5000; // same pace as the visible snapshot: other apps while one is unseen
const BOOT_DELAY_MS = 3000;
const BOOT_FALLBACK_MS = 15000; // launch anyway if the TV type is still unknown
const API_REQUEST_TIMEOUT_MS = 1500;
const MAX_API_REPLY_CHARACTERS = 65536;
const LAUNCH_COOLDOWN_MS = 2000;
const ART_FRESH_TIMEOUT_MS = 2500; // longest a fresh Art Mode read waits for its reply (see createArtMode)
const SCAN_WATCHDOG_MS = 2000;
const MAX_PARALLEL_STATUS_REQUESTS = 4; // a slow local API is not asked for the whole inventory at once
const SLOW_SCAN_MS = 4000; // longer inventory scans are logged so slow TVs show up in reports
const CAPABILITY_RETRY_MS = 5000;
const POWER_POLL_INTERVAL_MS = 2000; // how often to look for standby while automatic return is off
const SUSPEND_GAP_MS = 15000; // polls this far apart mean the TV suspended the service in standby
const WAKE_OPEN_WINDOW_MS = 60000; // after the TV wakes, aerotizen may open once within this time
const WATCHER_POLL_INTERVAL_MS = 300;
const GUARD_HISTORY_LIMIT = 100;
const MAX_MODE_REQUEST_CHARACTERS = 4096;
const MAX_EVENT_BATCH_CHARACTERS = 16384;
const MAX_EVENT_BATCH_RECORDS = 24;
const DIAGNOSTIC_SCHEMA_VERSION = 1;
const MAX_STARTUP_TRACE_CHARACTERS = 4096;
const MAX_STARTUP_MARKS = 32;
// Matches AUTOMATIC_RETURN_OFF_QUERY in contracts/homeWatcher.ts.
const AUTOMATIC_RETURN_OFF = "0";
const HOME_CONTROL_PATH = "/control/home";
const BOOT_ID_PATH = "/proc/sys/kernel/random/boot_id";
const WATCH_SESSION_KEY = "aerotizen.watch-session.v1"; // the file store ignores it
const DIAGNOSTIC_PATHS = { logs: "/diagnostics/logs", events: "/diagnostics/events" } as const;
const LOCAL_CONTROL_MARKER = "1";
const HTTP_STATUS = {
  ok: 200,
  badRequest: 400,
  forbidden: 403,
  notFound: 404,
  methodNotAllowed: 405,
  conflict: 409,
  tooLarge: 413,
  unsupportedMedia: 415,
} as const;

// Services on Tizen 5.5 run on Node 4, which lacks Object.values. Samsung's own toURI() calls it, so no storage opens.
if (!Object.values) {
  Object.values = (value: Readonly<Record<string, unknown>>) => Object.keys(value).map((key) => value[key]);
}

let started = false;
let stopped = false;
let server: Server | null = null;
let interval: ServiceTimer | undefined;
let capabilityRetry: ServiceTimer | undefined;
let busy = false;
let scanNumber = 0;
let abortScan: (() => void) | null = null;
let cancelGuardScan: (() => void) | null = null;
let pending: LaunchCandidate | null = null;
let bootUntil = 0;
let bootDone = false;
let bootHeld = false; // the boot fallback waits for the watched app to leave the screen
let otherIds: string[] = []; // store IDs of the watched app, read until one of its IDs is visible
let bootIdentity: BootIdentity | null = null;
let sessionStore: HomePreference | null = null;
let savedSession: WatchSession | null = null; // read from storage, not applied yet
let sessionText = "";
let handedOff = false; // the launcher has spoken to this instance, so it knows better than the saved session
let slept = false; // the TV went to standby, or a Frame showed art, and hasn't been turned on since
let wakeUntil = 0; // with automatic return off, aerotizen may still open until this time
let lastTickAt = 0;
let powerReadAt = 0;
let homeReady = false; // the saved Home mode has been read; until then every watch is refused
let bootFallback: ServiceTimer | undefined;
let bootTimer: ServiceTimer | undefined;
const state: WatcherState = {
  watched: null,
  seen: false,
  leaving: false,
  apps: [],
  automaticReturn: true,
  running: {},
  selfVisible: null,
  hiddenSince: 0,
  watchedHiddenSince: 0,
  watchAt: 0,
  lastLaunch: 0,
  last: null,
  epoch: 0,
  heartbeats: 0,
  guard: {
    capability: "unknown",
    artMode: "unknown",
    pending: null,
    lastBlocked: null,
    launchCalls: 0,
    history: [],
  },
};
const createHomeMode = require("./home-mode");
let homeMode = createHomeMode(null, updateMode, true);
// The TV can start this service twice. Only the instance that owns WATCHER_PORT gets the
// launcher's inventory and watch requests, so no other instance may reclaim Home.
let ownsPort = false;
function watcherEnabled() {
  return !stopped && ownsPort && homeMode.read().mode === "watcher";
}

function record(kind: string, detail: string) {
  diagnostics.record("watcher." + kind, { reason: detail });
  state.guard.history.push({ at: Date.now(), kind: kind, detail: detail });
  if (state.guard.history.length > GUARD_HISTORY_LIMIT) {
    state.guard.history.shift();
  }
}
function block(reason: string) {
  if (state.guard.lastBlocked !== reason) {
    record("blocked", reason);
  }
  state.guard.lastBlocked = reason;
}
function invalidate(reason: string) {
  state.epoch += 1;
  // A stale scan stops asking the TV at once and gives `busy` back.
  abortScan?.();
  cancelGuardScan?.();
  cancelGuardScan = null;
  if (pending) {
    clearTimeout(pending.timer);
    record("cancelled", reason);
  }
  pending = null;
  state.guard.pending = null;
}
// Call whenever state.watched changes: what we learned about the previous app doesn't carry over.
function resetWatchedTiming() {
  otherIds = [];
  state.watchedHiddenSince = 0;
  state.watchedRan = false;
  state.watchedStoppedSince = 0;
}
function resetHiddenTiming() {
  state.hiddenSince = 0;
  state.watchedHiddenSince = 0;
  state.watchedStoppedSince = 0;
  state.selfVisible = null;
  state.watchAt = Date.now();
}
function resetTracking() {
  bootHeld = false;
  state.watched = null;
  state.seen = false;
  resetWatchedTiming();
  resetHiddenTiming();
}

function readBootIdentity(): BootIdentity {
  let id: string | null = null;
  try {
    id = require("fs").readFileSync(BOOT_ID_PATH, "utf8").trim() || null;
  } catch (e) {
    /* Some TVs hide it; the uptime decides then. */
  }
  let uptimeSeconds = 0;
  try {
    uptimeSeconds = require("os").uptime();
  } catch (e) {
    /* An unknown uptime counts as a TV boot. */
  }
  return { id, uptimeSeconds };
}
// Only the instance that owns the port uses the session. A TV may start the service twice, and the other
// instance would save the new boot ID first, so that a TV boot looks like a restart.
function readSession() {
  if (!ownsPort || !sessionStore || bootIdentity) {
    return;
  }
  bootIdentity = readBootIdentity();
  try {
    if (sessionStore.exists(WATCH_SESSION_KEY)) {
      savedSession = decodeSession(sessionStore.getValue(WATCH_SESSION_KEY), bootIdentity);
    }
  } catch (e) {
    /* An unreadable session starts afresh. */
  }
}
// Call after any change to what the watcher follows. Unchanged sessions are not written again.
function saveSession() {
  if (!sessionStore || !bootIdentity || savedSession) {
    return;
  }
  const text = encodeSession(Object.assign({ slept }, state), bootIdentity);
  if (text === sessionText) {
    return;
  }
  sessionText = text;
  try {
    sessionStore.setValue(WATCH_SESSION_KEY, text);
  } catch (e) {
    /* Without storage, a restarted service starts afresh. */
  }
}
// The TV can end this service while an app is open and start it again. Carry on from there: the
// launcher must not open over that app as it does when the TV turns on.
function resumeSession() {
  if (!savedSession || !homeReady || !watcherEnabled()) {
    return;
  }
  const saved = savedSession;
  savedSession = null;
  bootDone = true;
  bootUntil = 0;
  clearTimeout(bootFallback);
  clearTimeout(bootTimer);
  if (!state.apps.length) {
    state.apps = saved.apps.slice();
  }
  if (!handedOff) {
    resetTracking();
    state.automaticReturn = saved.automaticReturn;
    slept = saved.slept;
    state.leaving = saved.leaving;
    state.watched = saved.watched;
    state.seen = saved.seen;
  }
  record("resumed", "service restarted");
  saveSession();
}

const art = createArtMode({
  onChange: function (value, reason) {
    const previous = state.guard.artMode;
    state.guard.artMode = value;
    if (value !== "off" || previous !== "off") {
      invalidate("Art status: " + value);
      if (value !== previous) {
        resetHiddenTiming();
        record("art-status", value);
      }
    }
    if (value !== "off") {
      block("Art status: " + value + " (" + reason + ")");
    }
  },
});

function get(path: string, cb: (value: ApiReply | null, unavailable: boolean) => void): () => void {
  let settled = false;
  let req: ClientRequest | null = null;
  const timer = setTimeout(function () {
    finish(null, false);
    if (req) {
      req?.destroy();
    }
  }, API_REQUEST_TIMEOUT_MS);
  function finish(value: ApiReply | null, unavailable: boolean) {
    if (settled) {
      return;
    }
    settled = true;
    clearTimeout(timer);
    cb(value, unavailable);
  }
  try {
    // A new connection per request: the TV closes the socket after each reply without sending
    // "Connection: close", so a reused keep-alive socket fails with "socket hang up".
    const options = {
      host: LOOPBACK_HOST,
      port: SAMSUNG_API_PORT,
      path: path,
      agent: false,
      headers: { Connection: "close" },
    };
    req = http.get(options, function (res) {
      let body = "";
      res.on("data", function (chunk: string | Buffer) {
        body += chunk.toString();
        if (body.length > MAX_API_REPLY_CHARACTERS) {
          finish(null, false);
          req?.destroy();
        }
      });
      res.on("error", function () {
        finish(null, false);
      });
      res.on("end", function () {
        if (res.statusCode === HTTP_STATUS.notFound) {
          finish(null, true);
          return;
        }
        if (res.statusCode !== HTTP_STATUS.ok) {
          finish(null, false);
          return;
        }
        let value: ApiReply | null = null;
        try {
          value = object(JSON.parse(body));
        } catch (e) {
          /* Invalid data blocks a relaunch. */
        }
        finish(value, false);
      });
    });
    req.on("error", function () {
      finish(null, false);
    });
  } catch (e) {
    finish(null, false);
  }
  // Drops the request without calling back.
  return function () {
    if (settled) {
      return;
    }
    settled = true;
    clearTimeout(timer);
    req?.destroy();
  };
}
function appStatus(id: string, cb: (value: AppStatus | null, unavailable: boolean) => void): () => void {
  return get(SAMSUNG_APPLICATIONS_PATH + encodeURIComponent(id), function (value, unavailable) {
    cb(isAppStatus(value) ? value : null, unavailable);
  });
}
// Some TVs report an app as visible only under one of its store IDs. Reading those too notices
// the app at once, also when Home is pressed right after it opens.
function watchedStatus(id: string, cb: (value: AppStatus | null, visibleId: string) => void) {
  const reading = !state.seen && Date.now() - state.watchAt < WATCH_COVER_GRACE_MS;
  const ids = [id].concat(reading ? otherIds : []);
  let left = ids.length;
  let status: AppStatus | null = null;
  let visibleId = id;
  ids.forEach(function (candidate) {
    appStatus(candidate, function (value) {
      if (value && (candidate === id ? !status?.visible : value.visible)) {
        status = value;
        visibleId = candidate;
      }
      left -= 1;
      if (!left) {
        cb(status, visibleId);
      }
    });
  });
}
// Requests go out MAX_PARALLEL_STATUS_REQUESTS at a time, each with its own timeout, so a scan
// gets one request timeout per batch. Direct status checks keep the shorter SCAN_WATCHDOG_MS.
function inventoryDeadline(count: number) {
  return Math.max(1, Math.ceil(count / MAX_PARALLEL_STATUS_REQUESTS)) * API_REQUEST_TIMEOUT_MS;
}
// A Frame relaunch runs two fresh Art reads around the recheck: the launcher status, the watched
// app's status when there is one, the batched inventory (when any apps are registered) and the
// power check. Each step keeps its own timeout, so the guard is the sum of them rather than a
// fixed number that a long inventory would outrun.
function guardDeadline(watched: string | null) {
  const inventory = state.apps.length ? inventoryDeadline(state.apps.length) : 0;
  return 2 * ART_FRESH_TIMEOUT_MS + (watched ? 3 : 2) * API_REQUEST_TIMEOUT_MS + inventory;
}
// Returns a function that cancels the scan: no more requests start, open ones are destroyed and
// `cb` is not called. A scan that reaches its deadline is cancelled the same way, then reported
// as incomplete.
function snapshot(cb: (value: AppSnapshot) => void, watchedId?: string): () => void {
  const ids = state.apps.slice();
  if (watchedId && ids.indexOf(watchedId) < 0) {
    ids.push(watchedId);
  }
  const result: AppSnapshot = { running: {}, visible: null, complete: true };
  function report() {
    cb({
      running: Object.assign({}, result.running),
      visible: result.visible,
      complete: result.complete,
      timedOut: result.timedOut,
    });
  }
  if (!ids.length) {
    report();
    return function () {};
  }
  const startedAt = Date.now();
  const aborts: (() => void)[] = [];
  let left = ids.length;
  let active = 0;
  let index = 0;
  let over = false;
  function stop() {
    over = true;
    clearTimeout(deadline);
    // Answered requests are already settled, so only the open ones are destroyed.
    aborts.forEach(function (abort) {
      abort();
    });
  }
  function settle() {
    while (!over && active < MAX_PARALLEL_STATUS_REQUESTS && index < ids.length) {
      const id = ids[index];
      index += 1;
      request(id);
    }
    if (!over && !left) {
      stop();
      report();
    }
  }
  function request(id: string) {
    active += 1;
    const abort = appStatus(id, function (value, unavailable) {
      active -= 1;
      left -= 1;
      if (!value && !unavailable) {
        result.complete = false;
      }
      result.running[id] = !!(value && value.running);
      if (value && value.visible) {
        result.visible = id;
      }
      settle();
    });
    aborts.push(abort);
  }
  const deadline = setTimeout(function () {
    if (over) {
      return;
    }
    result.complete = false;
    result.timedOut = true;
    record(
      "scan-timeout",
      "app inventory timed out after " +
        (Date.now() - startedAt) +
        " ms, " +
        (ids.length - left) +
        " of " +
        ids.length +
        " answered",
    );
    stop();
    report();
  }, inventoryDeadline(ids.length));
  settle();
  return stop;
}
// With visibleOnly, an app that only started running does not count: Samsung Home starts apps
// such as YouTube in the background when Home is pressed in another app.
function standAside(result: AppSnapshot, knownApp?: string | null, visibleOnly = false) {
  let id = result.visible;
  if (!id && !visibleOnly) {
    for (const key in result.running) {
      if (key !== knownApp && result.running[key] && !state.running[key]) {
        id = key;
        break;
      }
    }
  }
  state.running = result.running;
  if (!id) {
    return false;
  }
  invalidate("another app is active");
  wakeUntil = 0;
  state.watched = id;
  state.seen = result.visible === id;
  resetWatchedTiming();
  state.last = "stand aside: " + id;
  saveSession();
  return true;
}
function isFrame() {
  return state.guard.capability === "frame";
}
function hiddenGrace() {
  return isFrame() ? FRAME_HIDDEN_GRACE_MS : HIDDEN_GRACE_MS;
}
function launchNow(why: string) {
  if (!watcherEnabled() || state.leaving) {
    return;
  }
  if (Date.now() - state.lastLaunch < LAUNCH_COOLDOWN_MS) {
    return;
  }
  commitLaunch(why);
}
function commitLaunch(why: string) {
  state.lastLaunch = Date.now();
  bootHeld = false;
  wakeUntil = 0;
  state.watched = null;
  state.seen = false;
  state.guard.lastBlocked = null;
  state.guard.launchCalls += 1;
  record("launch", why);
  saveSession();
  try {
    tizen.application.launch(
      SELF,
      function () {
        state.last = "relaunched: " + why;
      },
      function (e?: { message?: string } | null) {
        state.last = "relaunch failed: " + (e && e.message);
      },
    );
  } catch (e) {
    state.last = "relaunch threw: " + errorMessage(e);
  }
}
// Open the launcher once at boot on non-Frame TVs. Frame TVs leave this to the guarded
// watcher, so a Frame booting into Art Mode stays there. If the type never resolves, launch
// anyway: a TV that boots to Samsung Home is worse than a rare Art interruption. Neither may
// cover an app the launcher has opened, so the fallback is held until that app leaves the screen.
function bootLaunch() {
  if (bootDone || !watcherEnabled() || state.leaving) {
    return;
  }
  bootDone = true;
  clearTimeout(bootFallback);
  bootTimer = setTimeout(
    function () {
      if (!watcherEnabled() || state.leaving) {
        return;
      }
      if (state.guard.capability === "unknown") {
        if (state.watched) {
          bootHeld = true;
        } else {
          launchNow("boot (TV type unknown)");
        }
      } else if (!isFrame() && !state.watched) {
        launchSelf("boot");
      }
    },
    Math.max(0, bootUntil - Date.now()),
  );
}
function permitted() {
  if (!watcherEnabled()) {
    block("Native Home or handoff mode");
    return false;
  }
  if (state.guard.capability === "non-frame" || state.guard.capability === "not-advertised") {
    return true;
  }
  if (state.guard.capability !== "frame") {
    if (bootHeld) {
      return true;
    }
    block("TV capability unknown");
    return false;
  }
  if (state.guard.artMode !== "off") {
    block("Art status: " + state.guard.artMode);
    return false;
  }
  return true;
}
function freshOff(cb: (value: ArtModeStatus) => void) {
  if (state.guard.capability === "non-frame" || state.guard.capability === "not-advertised") {
    cb("off");
    return;
  }
  if (state.guard.capability !== "frame") {
    cb("unknown");
    return;
  }
  art.fresh(cb);
}
function current(candidate: LaunchCandidate) {
  return (
    watcherEnabled() &&
    !state.leaving &&
    pending === candidate &&
    candidate.epoch === state.epoch &&
    candidate.watched === state.watched
  );
}
function cancel(candidate: LaunchCandidate, reason: string) {
  if (pending !== candidate) {
    return;
  }
  block(reason);
  invalidate(reason);
}
function recheck(candidate: LaunchCandidate, cb: () => void) {
  function ready() {
    if (state.guard.capability !== "frame") {
      cb();
      return;
    }
    get(SAMSUNG_INFO_PATH, function (info) {
      if (!current(candidate)) {
        return;
      }
      if (!info || object(info.device)?.PowerState !== "on") {
        cancel(candidate, "TV power state unavailable or not on");
        return;
      }
      cb();
    });
  }
  appStatus(SELF, function (me) {
    if (!current(candidate)) {
      return;
    }
    if (!me || me.visible) {
      cancel(candidate, "launcher visible or status unavailable");
      return;
    }
    if (candidate.watched) {
      appStatus(candidate.watched, function (watched) {
        if (!current(candidate)) {
          return;
        }
        if (!watched || watched.visible || !state.seen) {
          cancel(candidate, "watched app visible or status unavailable");
          return;
        }
        // Also check other apps: a cast can start while a watched app closes.
        cancelGuardScan = snapshot(function (result) {
          if (!current(candidate)) {
            return;
          }
          if (!result.complete) {
            cancel(candidate, "app inventory unavailable");
            return;
          }
          if (standAside(result, candidate.watched, true)) {
            return;
          }
          ready();
        });
      });
    } else {
      cancelGuardScan = snapshot(function (result) {
        if (!current(candidate)) {
          return;
        }
        if (!result.complete) {
          cancel(candidate, "app inventory unavailable");
          return;
        }
        if (standAside(result)) {
          return;
        }
        ready();
      });
    }
  });
}
function returnAllowed() {
  return state.automaticReturn || Date.now() < wakeUntil;
}
// Turning the TV on counts as startup, which works even while automatic return is off. The
// service can run through standby, so bootLaunch() alone would miss it.
function noticeWake(sinceLastTick: number) {
  if (sinceLastTick > SUSPEND_GAP_MS || state.guard.artMode === "on") {
    slept = true;
    saveSession();
  }
  const now = Date.now();
  if (now - powerReadAt < POWER_POLL_INTERVAL_MS) {
    return;
  }
  powerReadAt = now;
  get(SAMSUNG_INFO_PATH, function (info) {
    const power = object(info?.device)?.PowerState;
    if (!info || state.automaticReturn || !watcherEnabled()) {
      return;
    }
    if (power === "standby" || power === "off") {
      slept = true;
      wakeUntil = 0;
      saveSession();
    } else if (slept && state.guard.artMode !== "on") {
      slept = false;
      wakeUntil = Date.now() + WAKE_OPEN_WINDOW_MS;
      resetHiddenTiming();
      saveSession();
    }
  });
}
function launchSelf(why: string) {
  if (pending || state.leaving || stopped || !permitted()) {
    return;
  }
  if (why !== "boot" && !returnAllowed()) {
    block("automatic return is off");
    return;
  }
  if (!isFrame()) {
    launchNow(why);
    return;
  }
  if (Date.now() - state.lastLaunch < LAUNCH_COOLDOWN_MS) {
    return;
  }
  const candidate: LaunchCandidate = { epoch: state.epoch, watched: state.watched, reason: why, timer: undefined };
  pending = candidate;
  state.guard.pending = { reason: why, at: Date.now() };
  record("checking", why);
  candidate.timer = setTimeout(function () {
    cancel(candidate, "guard deadline");
  }, guardDeadline(candidate.watched));
  // First read protects the app checks; a second read authorizes the launch itself.
  freshOff(function (value) {
    if (!current(candidate)) {
      return;
    }
    if (value !== "off") {
      cancel(candidate, "fresh Art status: " + value);
      return;
    }
    recheck(candidate, function () {
      if (!current(candidate)) {
        return;
      }
      freshOff(function (finalValue) {
        if (!current(candidate)) {
          return;
        }
        if (finalValue !== "off" || !permitted()) {
          cancel(candidate, "final Art check blocked");
          return;
        }
        // Let a veto frame already buffered after this reply cancel the candidate.
        setTimeout(function () {
          if (!current(candidate) || !permitted()) {
            return;
          }
          clearTimeout(candidate.timer);
          pending = null;
          state.guard.pending = null;
          commitLaunch(why);
        }, 0);
      });
    });
  });
}

function tick() {
  state.heartbeats += 1;
  const sinceLastTick = lastTickAt ? Date.now() - lastTickAt : 0;
  lastTickAt = Date.now();
  if (!state.automaticReturn && watcherEnabled()) {
    noticeWake(sinceLastTick);
  }
  if (!watcherEnabled() || state.leaving || busy || pending || (Date.now() < bootUntil && !state.watched)) {
    return;
  }
  // Follow an opened app even before the TV type or Art status is known, so Home pressed meanwhile is noticed.
  const undecided = state.guard.capability === "unknown" || (isFrame() && state.guard.artMode === "unknown");
  if (!permitted() && !(undecided && state.watched)) {
    return;
  }
  busy = true;
  const number = ++scanNumber;
  const epoch = state.epoch;
  let finished = false;
  let cancelScan: (() => void) | null = null;
  // Direct status checks keep this watchdog; an inventory scan swaps it for its own deadline.
  const watchdog = setTimeout(done, SCAN_WATCHDOG_MS);
  function done() {
    if (finished) {
      return;
    }
    finished = true;
    clearTimeout(watchdog);
    // Stop the scan's queue and open requests before `busy` is released, so the next poll's scan
    // never runs beside a stale one.
    cancelScan?.();
    if (abortScan === done) {
      abortScan = null;
    }
    if (number === scanNumber) {
      busy = false;
    }
  }
  abortScan = done;
  function scan(cb: (value: AppSnapshot) => void, watchedId?: string) {
    clearTimeout(watchdog);
    cancelScan = snapshot(cb, watchedId);
  }
  function valid() {
    return !finished && watcherEnabled() && !state.leaving && epoch === state.epoch && number === scanNumber;
  }
  function scanBeforeBootFallback(cb: (value: AppSnapshot) => void, watchedId?: string) {
    scan(function (result) {
      // An app can become visible during the scan. Confirm an empty result before opening.
      if (valid() && result.complete && result.visible === null) {
        scan(cb, watchedId);
      } else {
        cb(result);
      }
    }, watchedId);
  }
  appStatus(SELF, function (me) {
    if (!valid() || !me) {
      done();
      return;
    }
    const now = Date.now();
    if (me.visible) {
      state.selfVisible = true;
      state.hiddenSince = 0;
      wakeUntil = 0;
      // The launcher stays on screen for a moment after opening an app; keep that watch until the
      // app has had time to cover it. A real return to the launcher resets it through /home.
      if (now - state.watchAt >= WATCH_COVER_GRACE_MS) {
        bootHeld = false;
        state.watched = null;
        state.seen = false;
        resetWatchedTiming();
        saveSession();
      }
      if (now - (state.snapAt || 0) > INVENTORY_SCAN_INTERVAL_MS) {
        state.snapAt = now;
        scan(function (result) {
          if (valid() && (result.complete || !isFrame())) {
            state.running = result.running;
          }
          done();
        });
      } else {
        done();
      }
      return;
    }
    if (state.selfVisible !== false) {
      state.hiddenSince = now;
    }
    state.selfVisible = false;
    const settling = now - state.hiddenSince < hiddenGrace() || now - state.watchAt < APP_GRACE_MS;
    if (state.watched) {
      const id = state.watched;
      watchedStatus(id, function (watched, visibleId) {
        if (!valid() || state.watched !== id || !watched) {
          done();
          return;
        }
        if (settling && isFrame() && !watched.visible) {
          // Frame gives Art Mode time to report before a hidden app can mean Home; other TVs act at once.
          done();
          return;
        }
        if (watched.visible) {
          state.watched = visibleId;
          state.seen = true;
          wakeUntil = 0;
          state.watchedHiddenSince = 0;
          saveSession();
        } else if (state.seen) {
          if (!state.watchedHiddenSince) {
            state.watchedHiddenSince = Date.now();
          }
          const grace = isFrame() ? FRAME_HIDDEN_GRACE_MS : WATCHED_HIDDEN_GRACE_MS;
          if (Date.now() - state.watchedHiddenSince >= grace) {
            const reason = "home pressed in " + id;
            if (!returnAllowed()) {
              block("automatic return is off");
              done();
              return;
            }
            if ((bootHeld && state.guard.capability === "unknown") || !state.automaticReturn) {
              // A TV shortcut can replace the watched app while the boot fallback waits, and a TV
              // can wake up to a different app than the one it slept with.
              scanBeforeBootFallback(function (result) {
                if (valid() && (result.complete || result.visible) && !standAside(result, id, true)) {
                  launchSelf(reason);
                }
                done();
              }, id);
              return;
            }
            launchSelf(reason);
          }
        } else if (watched.running) {
          state.watchedRan = true;
          state.watchedStoppedSince = 0;
          if (Date.now() - (state.unseenScanAt || 0) >= INVENTORY_SCAN_INTERVAL_MS) {
            // Some apps (YouTube, some third-party players) never report themselves visible.
            // Meanwhile, follow any app that does, e.g. one opened from Samsung Home, so Home in
            // it still returns.
            state.unseenScanAt = Date.now();
            scan(function (result) {
              if (valid() && state.watched === id && result.visible && result.visible !== id) {
                record("unseen", id + " never reported visible; following " + result.visible);
                standAside(result, id);
              }
              done();
            });
            return;
          }
        } else if (state.watchedRan) {
          // It ran and has stayed stopped, so it closed and can't be covering the launcher.
          // Without this, an app that never reports itself visible held the watcher forever.
          if (!state.watchedStoppedSince) {
            state.watchedStoppedSince = Date.now();
          }
          if (Date.now() - (state.watchedStoppedSince || 0) >= WATCH_STOP_GRACE_MS) {
            record("unwatched", id + " stopped running");
            state.watched = null;
            state.watchedHiddenSince = 0;
            saveSession();
          }
        }
        done();
      });
      return;
    }
    if (settling) {
      done();
      return;
    }
    if (!returnAllowed()) {
      block("automatic return is off");
      done();
      return;
    }
    // Apps may have started in the background meanwhile; only one on screen counts then.
    const visibleOnly = !state.automaticReturn;
    const scanAt = Date.now();
    const scanInventory = state.guard.capability === "unknown" ? scanBeforeBootFallback : scan;
    scanInventory(function (result) {
      if (!valid()) {
        done();
        return;
      }
      // While the TV type is unknown, a partial scan can identify a visible app.
      // Wait for a complete scan before using it to open aerotizen.
      const allowPartial = !isFrame() && (state.guard.capability !== "unknown" || result.visible !== null);
      if ((result.complete || allowPartial) && !standAside(result, null, visibleOnly)) {
        launchSelf("covered without an app");
      }
      // Scans that hit their deadline are logged by snapshot() as scan-timeout.
      if (!result.timedOut && Date.now() - scanAt >= SLOW_SCAN_MS) {
        record(
          "slow-scan",
          "app inventory took " + (Date.now() - scanAt) + " ms" + (result.complete ? "" : ", incomplete"),
        );
      }
      done();
    });
  });
}

function discoverCapability() {
  if (!watcherEnabled()) {
    return;
  }
  get(SAMSUNG_INFO_PATH, function (info) {
    if (!watcherEnabled()) {
      return;
    }
    // Missing optional flags on a valid TV keep the non-Frame path.
    const capability = tvCapability(info);
    state.guard.capability = capability;
    record("capability", capability);
    if (capability === "frame") {
      art.start();
      bootLaunch();
    } else if (capability === "non-frame" || capability === "not-advertised") {
      state.guard.artMode = "not-supported";
      bootLaunch();
    } else {
      block("TV capability unknown");
      capabilityRetry = setTimeout(discoverCapability, CAPABILITY_RETRY_MS);
    }
  });
}
function updateMode() {
  diagnostics.record("service.mode", { mode: homeMode.read().mode });
  invalidate("Home routing mode changed");
  resetTracking();
  scanNumber += 1;
  busy = false;
  clearInterval(interval);
  clearTimeout(capabilityRetry);
  clearTimeout(bootFallback);
  clearTimeout(bootTimer);
  if (interval || capabilityRetry || bootFallback || bootTimer) {
    art.stop();
  }
  interval = undefined;
  capabilityRetry = undefined;
  bootFallback = undefined;
  bootTimer = undefined;
  if (!started || !watcherEnabled()) {
    return;
  }
  bootUntil = Date.now() + BOOT_DELAY_MS;
  bootDone = false;
  interval = setInterval(tick, WATCHER_POLL_INTERVAL_MS);
  bootFallback = setTimeout(bootLaunch, BOOT_FALLBACK_MS);
  resumeSession();
  discoverCapability();
}
function controlHome(req: IncomingMessage, res: ServerResponse) {
  function reply(code: number, value: unknown) {
    res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify(value));
  }
  const headers = req.headers || {};
  if (req.method !== "POST") {
    reply(HTTP_STATUS.methodNotAllowed, { error: "POST required" });
    return;
  }
  if (headers.origin || headers["x-aerotizen-home"] !== LOCAL_CONTROL_MARKER) {
    reply(HTTP_STATUS.forbidden, { error: "Local native control required" });
    return;
  }
  if (headers["content-type"] !== "application/json") {
    reply(HTTP_STATUS.unsupportedMedia, { error: "JSON required" });
    return;
  }
  let body = "";
  let finished = false;
  if (req.setEncoding) {
    req.setEncoding("utf8");
  }
  req.on("data", function (chunk: string | Buffer) {
    if (finished) {
      return;
    }
    body += chunk.toString();
    if (body.length > MAX_MODE_REQUEST_CHARACTERS) {
      finished = true;
      reply(HTTP_STATUS.tooLarge, { error: "Request too large" });
    }
  });
  req.on("error", function () {
    if (!finished) {
      finished = true;
      reply(HTTP_STATUS.badRequest, { error: "Request failed" });
    }
  });
  req.on("end", function () {
    if (finished) {
      return;
    }
    finished = true;
    try {
      reply(HTTP_STATUS.ok, homeMode.change(JSON.parse(body)));
    } catch (e) {
      reply(HTTP_STATUS.conflict, { error: errorMessage(e), homeControl: homeMode.read() });
    }
  });
}
function diagnosticRequest(req: IncomingMessage, res: ServerResponse, pathname: string) {
  const headers = req.headers || {};
  function reply(code: number, data: unknown) {
    const responseHeaders: Record<string, string | string[]> = {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    };
    if (headers.origin === "null" || headers.origin === "file://") {
      responseHeaders["Access-Control-Allow-Origin"] = headers.origin;
    }
    res.writeHead(code, responseHeaders);
    res.end(JSON.stringify(data));
  }
  if (pathname === DIAGNOSTIC_PATHS.logs) {
    if (req.method !== "GET" || headers.origin || headers["x-aerotizen-diagnostics"] !== LOCAL_CONTROL_MARKER) {
      reply(HTTP_STATUS.forbidden, { error: "Developer connection required" });
      return;
    }
    reply(HTTP_STATUS.ok, diagnosticContext.enrich(diagnostics.snapshot(), homeMode.read(), state));
    return;
  }
  if (req.method !== "POST" || (headers.origin && headers.origin !== "null" && headers.origin !== "file://")) {
    reply(HTTP_STATUS.forbidden, { error: "Local launcher events required" });
    return;
  }
  let body = "";
  let finished = false;
  if (req.setEncoding) {
    req.setEncoding("utf8");
  }
  req.on("data", function (chunk: string | Buffer) {
    if (finished) {
      return;
    }
    body += chunk.toString();
    if (body.length > MAX_EVENT_BATCH_CHARACTERS) {
      finished = true;
      reply(HTTP_STATUS.tooLarge, { error: "Event batch too large" });
    }
  });
  req.on("error", function () {
    if (!finished) {
      finished = true;
      reply(HTTP_STATUS.badRequest, { error: "Event batch failed" });
    }
  });
  req.on("end", function () {
    if (finished) {
      return;
    }
    finished = true;
    try {
      const packet: unknown = JSON.parse(body);
      const events = eventBatch(packet);
      if (
        !Array.isArray(events) ||
        events.length > MAX_EVENT_BATCH_RECORDS ||
        events.some(function (item) {
          return object(item)?.source !== "ui";
        }) ||
        !diagnostics.ingest(events)
      ) {
        reply(HTTP_STATUS.badRequest, { error: "Invalid event batch" });
        return;
      }
      diagnosticContext.accept(packet);
      reply(HTTP_STATUS.ok, { schema_version: 1, accepted: events.length });
    } catch (e) {
      reply(HTTP_STATUS.badRequest, { error: "Invalid event batch" });
    }
  });
}
let disposeIpControl: (() => void) | undefined;
export const onStart = () => {
  if (started) {
    return;
  }
  started = true;
  diagnostics.record("service.start");
  try {
    disposeIpControl = require("./ip-control")(typeof tizen !== "undefined" ? tizen : null, (event, data) =>
      diagnostics.record(event, data),
    );
  } catch (error) {
    diagnostics.record("ip_control.start_failed", {
      reason: "ip_control_initialization_failed",
      error: object(error)?.name,
    });
  }
  setTimeout(function () {
    diagnosticContext.start();
  }, 0);
  try {
    require("./diagnostics-store")(typeof tizen !== "undefined" ? tizen : null, function (storage) {
      if (storage) {
        diagnostics.attach(storage);
      }
    });
  } catch (e) {
    /* optional log storage */
  }
  server = http.createServer(function (req, res) {
    const url = require("url").parse(req.url || "", true);
    const query = url.query;
    const pathname = url.pathname || "";
    if (pathname === DIAGNOSTIC_PATHS.logs || pathname === DIAGNOSTIC_PATHS.events) {
      diagnosticRequest(req, res, pathname);
      return;
    }
    if (["/home", "/leave", "/watch"].indexOf(pathname) >= 0) {
      diagnostics.record("service.request", { action: pathname.slice(1) });
    }
    if (pathname === HOME_CONTROL_PATH) {
      controlHome(req, res);
      return;
    }
    if (
      (pathname === "/watch" &&
        [query.id, query.other_ids].some((value) => value !== undefined && typeof value !== "string")) ||
      (pathname === "/apps" && query.ids !== undefined && typeof query.ids !== "string")
    ) {
      res.writeHead(HTTP_STATUS.badRequest, {
        "Access-Control-Allow-Origin": "*",
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify({ error: "Invalid app identifiers" }));
      return;
    }
    if (
      pathname === "/startup" &&
      typeof query.data === "string" &&
      query.data.length <= MAX_STARTUP_TRACE_CHARACTERS
    ) {
      try {
        const trace = object(JSON.parse(query.data));
        if (
          trace &&
          typeof trace.script_at === "number" &&
          Array.isArray(trace.marks) &&
          trace.marks.length <= MAX_STARTUP_MARKS
        ) {
          state.startup = trace;
        }
      } catch (e) {
        /* Ignore malformed diagnostics. */
      }
    }
    if (pathname === "/watch" || pathname === "/home") {
      state.automaticReturn = query.return !== AUTOMATIC_RETURN_OFF;
      slept = false;
      wakeUntil = 0;
    }
    if (pathname === "/watch" && watcherEnabled()) {
      invalidate("app launch requested");
      state.watched = typeof query.id === "string" ? query.id || null : null;
      state.seen = false;
      state.leaving = false;
      resetWatchedTiming();
      otherIds = idList(query.other_ids);
      state.watchAt = Date.now();
    } else if (pathname === "/apps") {
      invalidate("app inventory changed");
      state.apps = idList(query.ids);
      state.snapAt = 0; // re-read what is running before Home can be pressed
    } else if (pathname === "/leave") {
      invalidate("Samsung Home escape");
      state.leaving = true;
      resetTracking();
    } else if (pathname === "/home") {
      invalidate("launcher returned");
      state.leaving = false;
      resetTracking();
    }
    if (pathname === "/watch" || pathname === "/home" || pathname === "/leave") {
      handedOff = true;
    }
    if (handedOff || pathname === "/apps") {
      saveSession();
    }
    const response = Object.assign({}, state, { art: art.getState(), homeControl: homeMode.read(), homeReady });
    res.writeHead(HTTP_STATUS.ok, {
      "Access-Control-Allow-Origin": "*",
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(response));
  });
  server.on("listening", function () {
    ownsPort = true;
    readSession();
    updateMode();
  });
  server.on("error", function (e?: { code?: string } | null) {
    if (e && e.code === "EADDRINUSE") {
      diagnostics.record("service.duplicate");
    }
    ownsPort = false;
    updateMode();
  });
  server.listen(WATCHER_PORT, LOOPBACK_HOST);
  require("./home-store")(typeof tizen !== "undefined" ? tizen : null, function (storage, failed, open) {
    if (stopped) {
      return;
    }
    homeMode = createHomeMode(storage, updateMode, failed);
    homeReady = true;
    sessionStore = open ? open(WATCH_SESSION_FILENAME) : null;
    readSession();
    updateMode();
    saveSession();
  });
};
export const onRequest = () => {};
export const onExit = () => {
  disposeIpControl?.();
  diagnostics.record("service.exit");
  diagnostics.flushStorage();
  stopped = true;
  invalidate("service exit");
  scanNumber += 1;
  clearInterval(interval);
  clearTimeout(capabilityRetry);
  clearTimeout(bootFallback);
  clearTimeout(bootTimer);
  art.stop();
  if (server) {
    server.close();
    server = null;
  }
};
