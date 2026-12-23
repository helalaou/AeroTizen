// What the watcher was following, kept so a service the TV restarts can carry on. Without it, a
// restart looks like the TV turning on and opens the launcher over whatever is on screen.
export interface WatchSession {
  readonly apps: readonly string[];
  readonly leaving: boolean;
  readonly seen: boolean;
  readonly watched: string | null;
}

export interface BootIdentity {
  readonly id: string | null;
  readonly uptimeSeconds: number;
}

export const WATCH_SESSION_FILENAME = "aerotizen-watch-session-v1.json";

// The store accepts 4096 characters. This leaves room for the other fields.
const MAX_INVENTORY_CHARACTERS = 3500;
const MAX_APP_ID_CHARACTERS = 200;
// Used only when the TV hides its boot ID: the TV starts the service well before this.
const RESTART_UPTIME_SECONDS = 300;

const isAppId = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= MAX_APP_ID_CHARACTERS;

export const encodeSession = (session: WatchSession, boot: BootIdentity) => {
  let left = MAX_INVENTORY_CHARACTERS;
  const apps = session.apps.filter((id) => {
    left -= id.length + 3;
    return left >= 0;
  });
  return JSON.stringify({
    boot: boot.id,
    apps,
    leaving: session.leaving,
    seen: session.seen,
    watched: session.watched,
  });
};

// Returns null after a real TV boot, or when the saved text can't be trusted.
export const decodeSession = (text: string, boot: BootIdentity): WatchSession | null => {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (value === null || typeof value !== "object") {
    return null;
  }
  const saved = value as Readonly<Record<string, unknown>>;
  const sameBoot = boot.id ? saved.boot === boot.id : boot.uptimeSeconds > RESTART_UPTIME_SECONDS;
  if (
    !sameBoot ||
    !Array.isArray(saved.apps) ||
    !saved.apps.every(isAppId) ||
    typeof saved.leaving !== "boolean" ||
    typeof saved.seen !== "boolean" ||
    (saved.watched !== null && !isAppId(saved.watched))
  ) {
    return null;
  }
  return { apps: saved.apps, leaving: saved.leaving, seen: saved.seen, watched: saved.watched };
};
