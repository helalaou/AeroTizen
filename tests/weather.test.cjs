const assert = require("node:assert/strict");
const test = require("node:test");
const vm = require("node:vm");

const { loadTypeScript } = require("./helpers/load_typescript.cjs");
const { launcherConfig } = loadTypeScript("launcher/src/launcherConfig.ts");
const { createWeatherPhoto } = loadTypeScript("launcher/src/backgrounds/createWeatherPhoto.ts");

const { createWeatherService } = loadTypeScript("launcher/src/services/createWeatherService.ts");
const { createWeatherPlatform } = loadTypeScript("launcher/src/platform/tizen/createWeatherPlatform.ts");
const CACHE = "aerotizen.weather.v2";
const IP_SERVICES = 3;
const NOW = 1800000000000;
const london = {
  name: "London",
  label: "London, England, United Kingdom",
  latitude: 51.5085,
  longitude: -0.1257,
  country_code: "GB",
};
const boston = { name: "Boston", latitude: 42.3584, longitude: -71.0598, country_code: "US" };
const conditions = (temp = 12) => ({ current: { temperature_2m: temp, weather_code: 3 } });

function harness({ saved, settings = {}, blockedStorage = false, now = NOW } = {}) {
  const requests = [],
    intervals = new Map(),
    storage = new Map();
  let clock = now,
    timerId = 0;
  if (saved !== undefined) {
    storage.set(CACHE, typeof saved === "string" ? saved : JSON.stringify(saved));
  }
  const preferences = {
    tempUnit: "C",
    weatherLocation: null,
    weatherShowLocation: true,
    ...settings,
  };
  class FakeXHR {
    open(method, url) {
      this.url = url;
    }
    send() {
      requests.push(this);
    }
    abort() {
      this.aborted = true;
      this.onabort();
    }
    respond(data, status = 200) {
      this.status = status;
      this.responseText = typeof data === "string" ? data : JSON.stringify(data);
      this.onload();
    }
  }
  const context = vm.createContext({
    window: {},
    document: {
      getElementById() {
        throw new Error("Weather service must not query DOM hosts");
      },
    },
    XMLHttpRequest: FakeXHR,
    Date: class extends Date {
      static now() {
        return clock;
      }
    },
    localStorage: {
      getItem(key) {
        if (blockedStorage) {
          throw new Error("Storage blocked");
        }
        return storage.get(key) || null;
      },
      setItem(key, value) {
        if (blockedStorage) {
          throw new Error("Storage blocked");
        }
        storage.set(key, value);
      },
    },
    setInterval(fn, ms) {
      intervals.set(++timerId, { fn, ms });
      return timerId;
    },
    clearInterval(id) {
      intervals.delete(id);
    },
  });
  const settingListeners = new Set();
  const clockListeners = new Set();
  const weather = createWeatherService({
    platform: createWeatherPlatform({ XMLHttpRequest: FakeXHR }),
    settings: {
      getSnapshot: () => preferences,
      subscribe(listener) {
        settingListeners.add(listener);
        return () => settingListeners.delete(listener);
      },
    },
    clock: {
      getSnapshot: () => clock,
      subscribe(listener) {
        clockListeners.add(listener);
        return () => clockListeners.delete(listener);
      },
    },
    storage: context.localStorage,
    now: () => clock,
    timers: context,
  });
  return {
    weather,
    preferences,
    requests,
    storage,
    intervals,
    context,
    start: weather.start,
    settingListeners,
    clockListeners,
    syncSettings: () => [...settingListeners].forEach((listener) => listener()),
    tick: () => [...clockListeners].forEach((listener) => listener()),
    advance(ms) {
      clock += ms;
    },
    cached: () => JSON.parse(storage.get(CACHE)),
  };
}

function cached(overrides = {}) {
  return { temp: 12, code: 3, city: "London", unit: "C", source: "auto", at: NOW, ...overrides };
}

test("automatic location uses IP coordinates for the forecast", () => {
  const h = harness();
  h.start();
  assert.equal(h.requests[0].url, "https://ipapi.co/json/");
  h.requests[0].respond({ city: "London", latitude: 51.5, longitude: -0.12, country_code: "GB" });
  const url = new URL(h.requests[1].url);
  assert.equal(url.searchParams.get("latitude"), "51.5");
  assert.equal(url.searchParams.get("longitude"), "-0.12");
  h.requests[1].respond(conditions());
  assert.equal(h.weather.getSnapshot().visible, true);
  assert.equal(h.weather.getSnapshot().temperature, 12);
  assert.equal(h.weather.getSnapshot().city, "London");
});

test("automatic location falls back to GeoJS when ipapi answers with a bot check", () => {
  const h = harness();
  h.start();
  h.requests[0].respond("<!DOCTYPE html><title>Just a moment...</title>", 403);
  assert.equal(h.requests[1].url, "https://get.geojs.io/v1/ip/geo.json");
  h.requests[1].respond({
    city: "Pittsburgh",
    latitude: "40.4324",
    longitude: "-79.9247",
    timezone: "America/New_York",
  });
  const url = new URL(h.requests[2].url);
  assert.equal(url.hostname, "api.open-meteo.com");
  assert.equal(url.searchParams.get("latitude"), "40.4324");
  assert.equal(url.searchParams.get("longitude"), "-79.9247");
  h.requests[2].respond(conditions());
  assert.equal(h.weather.getSnapshot().city, "Pittsburgh");
  assert.equal(h.weather.getSnapshot().timeZone, "America/New_York");
});

test("automatic location tries ipwho.is last and reads its time zone id", () => {
  const h = harness();
  h.start();
  h.requests[0].respond({ error: true, reason: "RateLimited" });
  h.requests[1].respond({ city: "Nowhere", latitude: "nil", longitude: "nil" });
  assert.equal(h.requests[2].url, "https://ipwho.is/");
  h.requests[2].respond({
    success: true,
    city: "Pittsburgh",
    latitude: 40.44,
    longitude: -79.99,
    timezone: { id: "America/New_York", utc: "-05:00" },
  });
  assert.equal(new URL(h.requests[3].url).hostname, "api.open-meteo.com");
  h.requests[3].respond(conditions());
  assert.equal(h.weather.getSnapshot().timeZone, "America/New_York");
});

test("automatic location stops quietly when every IP service fails", () => {
  const h = harness();
  h.start();
  h.requests[0].respond("blocked", 403);
  h.requests[1].respond(null, 500);
  h.requests[2].respond({ success: false, message: "Reserved range" });
  assert.equal(h.requests.length, 3);
  assert.equal(h.weather.getSnapshot().visible, false);
});

test("saved location bypasses IP lookup and retains its chosen coordinates", () => {
  const h = harness({ settings: { weatherLocation: london } });
  h.start();
  assert.equal(h.requests.length, 1);
  const url = new URL(h.requests[0].url);
  assert.equal(url.hostname, "api.open-meteo.com");
  assert.equal(url.searchParams.get("latitude"), String(london.latitude));
  assert.equal(url.searchParams.get("longitude"), String(london.longitude));
  h.requests[0].respond(conditions());
  assert.equal(h.weather.getSnapshot().city, "London");
});

test("changing location visibility preserves the cached reading without fetching", () => {
  const h = harness({ saved: cached() });
  h.start();
  assert.equal(h.weather.getSnapshot().city, "London");
  h.preferences.weatherShowLocation = false;
  h.tick();
  const { city, code, showLocation, temperature, visible } = h.weather.getSnapshot();
  assert.deepEqual(
    { city, code, showLocation, temperature, visible },
    {
      city: "London",
      code: 3,
      showLocation: false,
      temperature: 12,
      visible: true,
    },
  );
  assert.equal(h.requests.length, 0);
  h.preferences.weatherShowLocation = true;
  h.tick();
  assert.equal(h.weather.getSnapshot().showLocation, true);
  assert.equal(h.weather.getSnapshot().city, "London");
});

test("location visibility survives a forecast and restart from cache", () => {
  const h = harness({
    saved: cached(),
    settings: { weatherShowLocation: false, weatherLocation: london },
  });
  h.start();
  h.requests[0].respond(conditions());
  assert.equal(h.weather.getSnapshot().showLocation, false);
  const reboot = harness({ saved: h.cached(), settings: h.preferences });
  reboot.start();
  assert.equal(reboot.requests.length, 0);
  assert.equal(reboot.weather.getSnapshot().showLocation, false);
  assert.equal(reboot.weather.getSnapshot().temperature, 12);
});

test("changing location clears the old reading and ignores an old forecast response", () => {
  const h = harness({ settings: { weatherLocation: london } });
  h.start();
  const old = h.requests[0];
  old.respond(conditions());
  h.weather.refresh();
  const delayed = h.requests[1];
  h.preferences.weatherLocation = boston;
  h.weather.refresh();
  assert.equal(h.weather.getSnapshot().visible, false);
  h.requests[2].respond(conditions(55));
  delayed.respond(conditions(1));
  assert.equal(h.weather.getSnapshot().temperature, 55);
  assert.equal(h.weather.getSnapshot().city, "Boston");
  assert.equal(h.cached().city, "Boston");
});

test("an old IP response cannot replace a newly selected location", () => {
  const h = harness();
  h.start();
  const ip = h.requests[0];
  h.preferences.weatherLocation = london;
  h.weather.refresh();
  ip.respond({ city: "Wrong city", latitude: 1, longitude: 1, country_code: "US" });
  assert.equal(h.requests.length, 2);
  h.requests[1].respond(conditions());
  assert.equal(h.weather.getSnapshot().city, "London");
});

test("switching back to automatic location makes a fresh IP lookup", () => {
  const h = harness({ settings: { weatherLocation: london } });
  h.start();
  h.requests[0].respond(conditions());
  h.preferences.weatherLocation = null;
  h.weather.refresh();
  assert.equal(h.weather.getSnapshot().visible, false);
  assert.equal(h.requests[1].url, "https://ipapi.co/json/");
});

test("explicit units override the selected country", () => {
  for (const [unit, country, fahrenheit] of [
    ["auto", "US", false],
    ["auto", "LR", false],
    ["auto", "MM", false],
    ["auto", "GB", false],
    ["C", "US", false],
    ["F", "GB", true],
  ]) {
    const h = harness({
      settings: { weatherLocation: { ...london, country_code: country }, tempUnit: unit },
    });
    h.start();
    assert.equal(new URL(h.requests[0].url).searchParams.get("temperature_unit") === "fahrenheit", fahrenheit);
  }
});

test("unit changes convert the old value and discard its pending request", () => {
  const h = harness({ settings: { weatherLocation: london } });
  h.start();
  h.requests[0].respond(conditions());
  h.weather.refresh();
  const delayed = h.requests[1];
  h.preferences.tempUnit = "F";
  h.weather.refresh();
  assert.equal(h.weather.getSnapshot().visible, true);
  assert.equal(h.weather.getSnapshot().temperature, 53.6);
  h.requests[2].respond(conditions(54));
  delayed.respond(conditions(12));
  assert.equal(h.weather.getSnapshot().temperature, 54);
});

test("matching cache avoids requests, other units convert and wrong locations hide", () => {
  const h = harness({ saved: cached() });
  h.start();
  assert.equal(h.requests.length, 0);
  assert.equal(h.weather.getSnapshot().visible, true);
  for (const settings of [{ tempUnit: "F" }, { weatherLocation: london }]) {
    const changed = harness({ saved: cached(), settings });
    changed.start();
    assert.equal(changed.weather.getSnapshot().visible, !settings.weatherLocation);
    if (settings.tempUnit === "F") {
      assert.equal(changed.weather.getSnapshot().temperature, 53.6);
    }
    assert.equal(changed.requests.length, 1);
  }
});

test("old, future, corrupt and malformed cached weather cannot appear", () => {
  for (const saved of [
    cached({ at: NOW - 3 * 3600000 }),
    cached({ at: NOW + 1 }),
    cached({ temp: null }),
    cached({ code: null }),
    cached({ at: null }),
    "{invalid",
    { temp: 12 },
    [],
  ]) {
    const h = harness({ saved });
    h.start();
    assert.equal(h.weather.getSnapshot().visible, false);
    assert.equal(h.requests.length, 1);
  }
});

test("recent cached weather remains through an outage and expires after two hours", () => {
  const h = harness({ saved: cached({ at: NOW - 30 * 60000 }) });
  h.start();
  assert.equal(h.weather.getSnapshot().visible, true);
  h.requests[0].ontimeout();
  assert.equal(h.weather.getSnapshot().visible, true);
  h.advance(2 * 3600000);
  h.weather.refresh();
  assert.equal(h.weather.getSnapshot().visible, false);
});

test("bad IP coordinates do not make a forecast request; zero is a valid coordinate", () => {
  for (const geo of [
    { latitude: null, longitude: 1 },
    { latitude: 51 },
    { latitude: "51", longitude: -1 },
    { latitude: 91, longitude: 0 },
    { latitude: 0, longitude: -181 },
    { error: true, latitude: 1, longitude: 1 },
  ]) {
    const h = harness();
    h.start();
    // Every IP service gives the same bad answer.
    for (let i = 0; i < IP_SERVICES; i++) h.requests[i].respond(geo);
    assert.equal(h.requests.length, IP_SERVICES);
    assert.equal(h.weather.getSnapshot().visible, false);
  }
  const h = harness();
  h.start();
  h.requests[0].respond({ latitude: 0, longitude: 0 });
  assert.equal(h.requests.length, 2);
});

test("invalid forecasts and failed requests do not replace a valid reading", () => {
  for (const data of [
    { current: { temperature_2m: null, weather_code: 3 } },
    { current: { temperature_2m: 12, weather_code: null } },
    { error: true },
    "invalid JSON",
  ]) {
    const h = harness({ settings: { weatherLocation: london } });
    h.start();
    h.requests[0].respond(conditions());
    h.weather.refresh();
    h.requests[1].respond(data);
    assert.equal(h.weather.getSnapshot().temperature, 12);
  }
});

test("location search encodes queries and returns distinct labels and validated coordinates", () => {
  const h = harness();
  let found;
  h.weather.searchLocations("  Paris, France & region  ", (result) => {
    found = result;
  });
  assert.equal(new URL(h.requests[0].url).searchParams.get("name"), "Paris, France & region");
  h.requests[0].respond({
    results: [
      { ...london, admin1: "England", admin2: "Greater London", country: "United Kingdom" },
      { ...london, latitude: null },
      { ...london, name: "" },
    ],
  });
  assert.equal(found.length, 1);
  assert.equal(found[0].label, "London, Greater London, England, United Kingdom");
  assert.equal(found[0].latitude, london.latitude);
  assert.equal(found[0].country_code, "GB");
});

test("location search distinguishes no matches from service or network failures", () => {
  for (const [data, status, expected] of [
    [{}, 200, "empty"],
    [{ results: [] }, 200, "empty"],
    [{ error: true }, 200, "error"],
    [{ results: {} }, 200, "error"],
    ["invalid JSON", 200, "error"],
    [{}, 429, "error"],
  ]) {
    const h = harness();
    let result;
    h.weather.searchLocations("London", (value) => {
      result = value;
    });
    h.requests[0].respond(data, status);
    assert.equal(expected === "error" ? result === null : result.length === 0, true);
  }
  const h = harness();
  let count = 0;
  h.weather.searchLocations("London", (value) => {
    assert.equal(value, null);
    count++;
  });
  h.requests[0].ontimeout();
  h.requests[0].onerror();
  assert.equal(count, 1);
});

test("a short search makes no network request", () => {
  const h = harness();
  let found;
  h.weather.searchLocations(" x ", (value) => {
    found = value;
  });
  assert.equal(found.length, 0);
  assert.equal(h.requests.length, 0);
});

test("blocked storage does not prevent weather; repeated start keeps one refresh timer", () => {
  const h = harness({ settings: { weatherLocation: london }, blockedStorage: true });
  h.start();
  h.requests[0].respond(conditions());
  assert.equal(h.weather.getSnapshot().visible, true);
  h.start();
  assert.equal(h.intervals.size, 1);
  assert.equal([...h.intervals.values()][0].ms, 20 * 60000);
});

test("weather off at startup hides fresh or stale cache and makes no automatic requests", () => {
  for (const saved of [
    undefined,
    cached(),
    cached({ at: NOW - 30 * 60000 }),
    cached({ unit: "F" }),
    cached({ unit: "auto" }),
  ]) {
    const h = harness({ saved, settings: { showWeather: false } });
    h.start();
    assert.equal(h.weather.getSnapshot().visible, false);
    assert.equal(h.requests.length, 0);
    assert.equal(h.intervals.size, 0);
    if (saved) {
      assert.deepEqual(h.cached(), saved);
    }
  }
});

test("hiding weather removes it at once and restores matching cache with saved preferences", () => {
  const saved = cached({
    unit: "F",
    source: JSON.stringify([london.latitude, london.longitude, london.name, london.country_code]),
  });
  const h = harness({
    saved,
    settings: { weatherLocation: london, tempUnit: "F", weatherShowLocation: false },
  });
  h.start();
  const queuedRefresh = [...h.intervals.values()][0].fn;
  h.preferences.showWeather = false;
  h.syncSettings();
  assert.equal(h.weather.getSnapshot().visible, false);
  assert.equal(h.intervals.size, 0);
  queuedRefresh();
  assert.equal(h.requests.length, 0);
  assert.deepEqual(h.cached(), saved);
  assert.equal(h.preferences.weatherLocation, london);
  assert.equal(h.preferences.tempUnit, "F");
  h.preferences.showWeather = true;
  h.syncSettings();
  assert.equal(h.weather.getSnapshot().visible, true);
  assert.equal(h.weather.getSnapshot().temperature, 12);
  assert.equal(h.weather.getSnapshot().showLocation, false);
  assert.equal(h.requests.length, 0);
  assert.equal(h.intervals.size, 1);
});

test("hiding weather aborts pending IP lookup and a late response cannot start a forecast", () => {
  const h = harness();
  h.start();
  const ip = h.requests[0];
  h.preferences.showWeather = false;
  h.syncSettings();
  assert.equal(ip.aborted, true);
  ip.respond({ city: "London", latitude: 51.5, longitude: -0.12, country_code: "GB" });
  assert.equal(h.requests.length, 1);
  assert.equal(h.weather.getSnapshot().visible, false);
  assert.equal(h.intervals.size, 0);
  assert.equal(h.storage.has(CACHE), false);
});

test("hiding weather aborts pending forecast and a late response cannot replace its cache", () => {
  const saved = cached({ at: NOW - 30 * 60000 });
  const h = harness({ saved });
  h.start();
  h.requests[0].respond({ city: "London", latitude: 51.5, longitude: -0.12, country_code: "GB" });
  const forecast = h.requests[1];
  h.preferences.showWeather = false;
  h.syncSettings();
  assert.equal(forecast.aborted, true);
  forecast.respond(conditions(99));
  assert.equal(h.weather.getSnapshot().visible, false);
  assert.equal(h.intervals.size, 0);
  assert.deepEqual(h.cached(), saved);
});

test("an IP response from before off/on cannot start another forecast after weather resumes", () => {
  const h = harness();
  h.start();
  const oldIP = h.requests[0];
  h.preferences.showWeather = false;
  h.syncSettings();
  h.preferences.showWeather = true;
  h.syncSettings();
  assert.equal(h.requests.length, 2);
  oldIP.respond({ city: "Wrong city", latitude: 1, longitude: 1 });
  assert.equal(h.requests.length, 2);
  h.requests[1].respond({ city: "London", latitude: 51.5, longitude: -0.12, country_code: "GB" });
  h.requests[2].respond(conditions());
  assert.equal(h.weather.getSnapshot().city, "London");
  assert.equal(h.cached().city, "London");
  assert.equal(h.intervals.size, 1);
});

test("a forecast from before off/on cannot replace the resumed forecast or cache", () => {
  const h = harness({ settings: { weatherLocation: london } });
  h.start();
  const oldForecast = h.requests[0];
  h.preferences.showWeather = false;
  h.syncSettings();
  h.preferences.showWeather = true;
  h.syncSettings();
  h.requests[1].respond(conditions(15));
  oldForecast.respond(conditions(99));
  assert.equal(h.weather.getSnapshot().visible, true);
  assert.equal(h.weather.getSnapshot().temperature, 15);
  assert.equal(h.cached().temp, 15);
  assert.equal(h.intervals.size, 1);
});

test("refresh and location or unit changes while off do not request data; resume uses current settings", () => {
  const saved = cached();
  const h = harness({ saved, settings: { showWeather: false } });
  h.start();
  h.weather.refresh();
  h.preferences.tempUnit = "F";
  h.weather.refresh();
  h.preferences.weatherLocation = boston;
  h.weather.refresh();
  h.preferences.weatherShowLocation = false;
  h.tick();
  assert.equal(h.requests.length, 0);
  assert.equal(h.intervals.size, 0);
  assert.equal(h.weather.getSnapshot().visible, false);
  assert.deepEqual(h.cached(), saved);
  h.preferences.showWeather = true;
  h.syncSettings();
  assert.equal(h.requests.length, 1);
  const url = new URL(h.requests[0].url);
  assert.equal(url.hostname, "api.open-meteo.com");
  assert.equal(url.searchParams.get("latitude"), String(boston.latitude));
  assert.equal(url.searchParams.get("temperature_unit"), "fahrenheit");
  h.requests[0].respond(conditions(55));
  assert.equal(h.weather.getSnapshot().temperature, 55);
  assert.equal(h.weather.getSnapshot().showLocation, false);
});

test("resume refreshes stale cache and repeated visibility updates keep one timer and request", () => {
  const h = harness({ saved: cached(), settings: { showWeather: false } });
  h.start();
  h.advance(21 * 60000);
  h.preferences.showWeather = true;
  h.syncSettings();
  h.syncSettings();
  h.syncSettings();
  assert.equal(h.weather.getSnapshot().visible, true);
  assert.equal(h.requests.length, 1);
  assert.equal(h.intervals.size, 1);
  assert.equal([...h.intervals.values()][0].ms, 20 * 60000);
  for (let i = 0; i < 3; i++) {
    h.preferences.showWeather = false;
    h.syncSettings();
    assert.equal(h.intervals.size, 0);
    h.preferences.showWeather = true;
    h.syncSettings();
    assert.equal(h.intervals.size, 1);
  }
  assert.equal(
    h.requests.slice(0, -1).every((request) => request.aborted),
    true,
  );
});

test("resume converts fresh cache after a unit change while off and fetches the selected scale", () => {
  for (const [oldUnit, oldTemp, newUnit, newTemp] of [
    ["C", 10, "F", 50],
    ["F", 50, "C", 10],
  ]) {
    const saved = cached({ unit: oldUnit, temp: oldTemp });
    const h = harness({ saved, settings: { tempUnit: oldUnit } });
    h.start();
    h.preferences.showWeather = false;
    h.syncSettings();
    h.preferences.tempUnit = newUnit;
    h.weather.refresh();
    assert.equal(h.requests.length, 0);
    assert.equal(h.intervals.size, 0);
    assert.equal(h.weather.getSnapshot().visible, false);
    assert.deepEqual(h.cached(), saved);
    h.preferences.showWeather = true;
    h.syncSettings();
    h.syncSettings();
    assert.equal(h.weather.getSnapshot().temperature, newTemp);
    assert.equal(h.requests.length, 1);
    assert.equal(h.intervals.size, 1);
    assert.deepEqual(h.cached(), saved);
    h.requests[0].respond({ latitude: 51.5, longitude: -0.12, city: "London", country_code: "GB" });
    assert.equal(new URL(h.requests[1].url).searchParams.get("temperature_unit") === "fahrenheit", newUnit === "F");
    h.requests[1].respond(conditions(newTemp));
    assert.equal(h.cached().unit, newUnit);
    assert.equal(h.weather.getSnapshot().temperature, newTemp);
  }
});

test("visibility guards reject automatic responses even before the visibility handler runs", () => {
  for (const settings of [{}, { weatherLocation: london }]) {
    const h = harness({ settings });
    h.start();
    h.preferences.showWeather = false;
    h.requests[0].respond(settings.weatherLocation ? conditions(99) : london);
    h.tick();
    assert.equal(h.requests.length, 1);
    assert.equal(h.weather.getSnapshot().visible, false);
    assert.equal(h.storage.has(CACHE), false);
  }
});

test("explicit location search remains available while off and is not canceled by hiding weather", () => {
  const h = harness({ settings: { showWeather: false } });
  h.start();
  let found;
  h.weather.searchLocations("London", (value) => {
    found = value;
  });
  h.syncSettings();
  assert.equal(h.requests.length, 1);
  assert.equal(h.requests[0].aborted, undefined);
  h.requests[0].respond({ results: [london] });
  assert.equal(found[0].name, "London");
  assert.equal(h.weather.getSnapshot().visible, false);
  assert.equal(h.intervals.size, 0);
});

test("old preferences keep the default visibility; location and visibility persist on save", () => {
  const data = new Map([["aerotizen.settings.v1", JSON.stringify({ tempUnit: "C", background: "aurora" })]]);
  const context = vm.createContext({
    window: {},
    localStorage: {
      getItem: (key) => data.get(key),
      setItem: (key, value) => data.set(key, value),
    },
  });
  context.AeroTizen = context.window.AeroTizen = { config: launcherConfig };
  require("./helpers/clock.cjs").installClock(context);
  require("./helpers/settings.cjs").installSettings(context);
  const settings = context.AeroTizen.settings;
  settings.load();
  assert.equal(settings.getSnapshot().weatherShowLocation, true);
  assert.equal(settings.getSnapshot().weatherLocation, null);
  settings.update({ weatherLocation: london });
  settings.update({ weatherShowLocation: false });

  const restarted = require("./helpers/settings.cjs").installSettings(context);
  restarted.load();
  assert.equal(restarted.getSnapshot().weatherLocation.name, "London");
  assert.equal(restarted.getSnapshot().weatherShowLocation, false);
  assert.equal(restarted.getSnapshot().tempUnit, "C");
});

function preferences({ locale = "en-GB", intl = Intl, saved = {} } = {}) {
  const storage = new Map([["aerotizen.settings.v1", JSON.stringify(saved)]]);
  const A = { config: launcherConfig };
  const context = vm.createContext({
    AeroTizen: A,
    window: { AeroTizen: A, navigator: { languages: [locale], language: locale }, Intl: intl },
    localStorage: {
      getItem: (key) => storage.get(key),
      setItem: (key, value) => storage.set(key, value),
    },
  });
  require("./helpers/clock.cjs").installClock(context);
  require("./helpers/settings.cjs").installSettings(context);
  A.settings.load();
  return { A, storage, context };
}

test("temperature defaults follow regional weather conventions, including non-US Fahrenheit regions", () => {
  for (const [locale, unit] of [
    ["en-GB", "C"],
    ["en-US", "F"],
    ["es-US", "F"],
    ["fr-CA", "C"],
    ["en-AU", "C"],
    ["de-DE", "C"],
    ["en-BS", "F"],
    ["en-BZ", "F"],
    ["en-KY", "F"],
    ["es-PR", "F"],
    ["en-PW", "F"],
    ["en-LR", "C"],
    ["my-MM", "C"],
    ["ar-EG", "C"],
    ["fa-IR", "C"],
    ["hi-IN", "C"],
    ["ja-JP", "C"],
    ["zh-TW", "C"],
  ]) {
    const { A, storage } = preferences({ locale });
    assert.equal(A.settings.getSnapshot().tempUnit, unit, locale);
    assert.equal(JSON.parse(storage.get(A.config.STORAGE_KEY)).tempUnit, unit);
  }
});

test("explicit locale temperature and regional overrides take precedence", () => {
  for (const [locale, unit] of [
    ["en-US-u-mu-celsius", "C"],
    ["en-GB-u-mu-fahrenhe", "F"],
    ["fr-CA-u-rg-uszzzz", "F"],
    ["en-US-u-rg-gbzzzz", "C"],
    ["en-US-u-rg-gbzzzz-mu-fahrenhe", "F"],
    ["es-Latn-US", "F"],
    ["en-US-x-u-mu-celsius", "F"],
  ]) {
    assert.equal(preferences({ locale }).A.settings.getSnapshot().tempUnit, unit, locale);
  }
});

test("older browsers can read explicit regions without Intl", () => {
  assert.equal(preferences({ locale: "en-US", intl: null }).A.settings.getSnapshot().tempUnit, "F");
  assert.equal(preferences({ locale: "en-GB", intl: null }).A.settings.getSnapshot().tempUnit, "C");
  assert.equal(preferences({ locale: "unknown", intl: null }).A.settings.getSnapshot().tempUnit, "C");
});

test("invalid temperature units use the device default, while saved manual choices remain", () => {
  for (const [previous, expected] of [
    ["auto", "C"],
    [null, "C"],
    ["invalid", "C"],
    ["F", "F"],
    ["C", "C"],
  ]) {
    const { A, storage, context } = preferences({ saved: { tempUnit: previous } });
    assert.equal(A.settings.getSnapshot().tempUnit, expected);

    assert.equal(JSON.parse(storage.get(A.config.STORAGE_KEY)).tempUnit, expected);
    context.window.navigator.languages = ["en-US"];
    context.window.navigator.language = "en-US";
    A.settings.load();
    assert.equal(A.settings.getSnapshot().tempUnit, expected);
  }
});

test("IP country cannot change either explicit temperature scale", () => {
  for (const [unit, temp] of [
    ["C", 10],
    ["F", 50],
  ]) {
    const h = harness({ settings: { tempUnit: unit } });
    h.start();
    h.requests[0].respond({ latitude: 0, longitude: 0, country_code: unit === "C" ? "US" : "GB" });
    assert.equal(new URL(h.requests[1].url).searchParams.get("temperature_unit") === "fahrenheit", unit === "F");
    h.requests[1].respond(conditions(temp));
    assert.equal(h.weather.getSnapshot().temperature, temp);
    assert.equal(h.cached().unit, unit);
  }
});

test("unit switches convert cached weather both ways through an outage", () => {
  const h = harness({ saved: cached({ temp: 10 }) });
  h.start();
  h.preferences.tempUnit = "F";
  h.weather.refresh();
  assert.equal(h.weather.getSnapshot().temperature, 50);
  h.requests[0].onerror();
  assert.equal(h.weather.getSnapshot().temperature, 50);
  h.preferences.tempUnit = "C";
  h.weather.refresh();
  assert.equal(h.weather.getSnapshot().temperature, 10);
});

test("Celsius converts a stored Fahrenheit reading before a fresh response", () => {
  const h = harness({ saved: cached({ unit: "F", temp: 50 }) });
  h.start();
  assert.equal(h.weather.getSnapshot().temperature, 10);
  assert.equal(h.requests.length, 1);
  assert.equal(h.cached().unit, "F");
});

test("legacy Automatic and invalid cache units cannot appear", () => {
  for (const unit of ["auto", null, "invalid"]) {
    const h = harness({ saved: cached({ unit, temp: 50 }) });
    h.start();
    assert.equal(h.weather.getSnapshot().visible, false);
    h.requests[0].respond({ latitude: 0, longitude: 0, country_code: "US" });
    h.requests[1].respond(conditions(10));
    assert.equal(h.weather.getSnapshot().temperature, 10);
    assert.equal(h.cached().unit, "C");
  }
});

test("zero is a valid temperature and null cannot appear as zero", () => {
  const h = harness({ settings: { weatherLocation: london } });
  h.start();
  h.requests[0].respond(conditions(null));
  assert.equal(h.weather.getSnapshot().visible, false);
  h.weather.refresh();
  h.requests[1].respond(conditions(0));
  assert.equal(h.weather.getSnapshot().temperature, 0);
});

test("wallpaper is a weather consumer even when the widget is hidden; turning both off aborts polling", () => {
  const h = harness({
    settings: { showWeather: false, weatherPhoto: true, weatherLocation: london },
  });
  h.start();
  assert.equal(h.requests.length, 1);
  assert.equal(h.weather.getSnapshot().visible, false);
  const url = new URL(h.requests[0].url);
  assert.equal(url.searchParams.get("daily"), "sunrise,sunset,temperature_2m_max,temperature_2m_min");
  assert.equal(url.searchParams.get("timezone"), "auto");
  assert.equal(url.searchParams.get("timeformat"), "unixtime");
  h.preferences.weatherPhoto = false;
  h.syncSettings();
  assert.equal(h.requests[0].aborted, true);
  assert.equal(h.intervals.size, 0);
});
test("solar timestamps are UTC epochs, including explicit offsets, and old caches need no migration", () => {
  const h = harness({ settings: { weatherLocation: london } });
  h.start();
  h.requests[0].respond({
    ...conditions(),
    current: { temperature_2m: 12, weather_code: 0, is_day: 1 },
    daily: {
      sunrise: ["2026-10-24T06:00", "2026-10-25T06:00+02:00"],
      sunset: ["2026-10-24T17:00", "2026-10-25T17:00+02:00"],
    },
  });
  const reading = h.weather.currentReading();
  assert.equal(reading.solar[0].sunrise, Date.parse("2026-10-24T06:00Z"));
  assert.equal(reading.solar[1].sunset, Date.parse("2026-10-25T15:00Z"));
  const old = harness({ saved: cached() });
  old.start();
  assert.equal(old.weather.currentReading().code, 3);
  old.advance(2 * 3600000 + 1);
  assert.equal(old.weather.currentReading(), null);
});

const ELEVEN_PM = Date.parse("2026-10-28T23:00:00Z");
const solarDays = (now = ELEVEN_PM) => {
  const midnight = Math.floor(now / 86400000) * 86400000;
  return [0, 1].map((offset) => ({
    sunrise: midnight + offset * 86400000 + 6 * 3600000,
    sunset: midnight + offset * 86400000 + 18 * 3600000,
  }));
};
const solarForecast = (code = 0, now = ELEVEN_PM) => ({
  current: { temperature_2m: 15, weather_code: code, is_day: 1 },
  daily: {
    sunrise: solarDays(now).map((day) => new Date(day.sunrise).toISOString()),
    sunset: solarDays(now).map((day) => new Date(day.sunset).toISOString()),
  },
});
const wallpaperRuntime = (h) => {
  const images = [];
  const photo = createWeatherPhoto(h.weather, () => h.preferences.weatherPhoto === true, {
    document: { addEventListener() {} },
    Date: { now: () => vm.runInContext("Date.now()", h.context) },
    Image: function () {
      images.push(this);
    },
    setInterval: () => 1,
    clearInterval() {},
  });
  return {
    images,
    get scene() {
      return photo.getSnapshot();
    },
  };
};

test("enabling wallpapers at 23:00 refreshes a fresh legacy cache immediately and never flashes daylight", () => {
  for (const day of [undefined, 1]) {
    const h = harness({
      now: ELEVEN_PM,
      saved: cached({ at: ELEVEN_PM - 5 * 60000, code: 0, day }),
    });
    const photo = wallpaperRuntime(h);
    h.start();
    assert.equal(h.requests.length, 0);
    assert.equal(h.weather.getSnapshot().temperature, 12);
    h.preferences.weatherPhoto = true;
    h.syncSettings();
    assert.equal(h.requests.length, 1);
    assert.equal(h.intervals.size, 1);
    assert.equal(photo.images.length, 0);
    assert.equal(photo.scene, null);
    h.requests[0].respond(london);
    h.requests[1].respond(solarForecast());
    assert.equal(photo.images.length, 1);
    assert.match(photo.images[0].src, /night.jpg$/);
    photo.images[0].onload();
    assert.equal(photo.scene, "night");
    assert.equal(h.weather.getSnapshot().temperature, 15);
  }
});

test("current solar cache does not refresh just because wallpapers are enabled, even with cached day=1 at night", () => {
  const h = harness({
    now: ELEVEN_PM,
    saved: cached({ at: ELEVEN_PM - 60000, day: 1, solar: solarDays() }),
  });
  h.start();
  h.preferences.weatherPhoto = true;
  for (let i = 0; i < 4; i++) h.syncSettings();
  assert.equal(h.requests.length, 0);
  assert.equal(h.intervals.size, 1);
  assert.equal(h.weather.solarPhase(h.weather.currentReading(), ELEVEN_PM), "night");
});

test("missing, empty, malformed, wrong-day and expired solar caches request one repair at startup", () => {
  for (const solar of [
    undefined,
    null,
    [],
    {},
    [null],
    [{ sunrise: NaN, sunset: ELEVEN_PM }],
    [{ sunrise: null, sunset: ELEVEN_PM }],
    [{ sunrise: "1", sunset: "2" }],
    [{ sunrise: ELEVEN_PM, sunset: ELEVEN_PM }],
    solarDays(ELEVEN_PM - 3 * 86400000),
    solarDays(ELEVEN_PM + 3 * 86400000),
  ]) {
    const h = harness({
      now: ELEVEN_PM,
      saved: cached({ at: ELEVEN_PM, solar }),
      settings: { weatherPhoto: true },
    });
    h.start();
    h.syncSettings();
    h.syncSettings();
    assert.equal(h.requests.length, 1);
    assert.equal(h.intervals.size, 1);
  }
});

test("failed solar repair keeps widget cache and fallback, and toggles cannot cause a retry loop", () => {
  const saved = cached({ at: ELEVEN_PM - 60000, day: 1 });
  const h = harness({ now: ELEVEN_PM, saved, settings: { weatherPhoto: true } });
  const photo = wallpaperRuntime(h);
  h.start();
  for (let i = 0; i < IP_SERVICES; i++) h.requests[i].ontimeout();
  for (let i = 0; i < 5; i++) {
    h.preferences.weatherPhoto = false;
    h.syncSettings();
    h.preferences.weatherPhoto = true;
    h.syncSettings();
  }
  assert.equal(h.requests.length, IP_SERVICES);
  assert.equal(h.intervals.size, 1);
  assert.deepEqual(h.cached(), saved);
  assert.equal(h.weather.getSnapshot().temperature, 12);
  assert.equal(photo.images.length, 0);
  h.advance(20 * 60000);
  [...h.intervals.values()][0].fn();
  assert.equal(h.requests.length, IP_SERVICES + 1, "existing twenty-minute timer retries");
});

test("malformed fresh forecast solar data updates temperature but neither picks daylight nor retries on every render", () => {
  const h = harness({ now: ELEVEN_PM, settings: { weatherLocation: london, weatherPhoto: true } });
  const photo = wallpaperRuntime(h);
  h.start();
  h.requests[0].respond(conditions(21));
  for (let i = 0; i < 5; i++) h.syncSettings();
  assert.equal(h.requests.length, 1);
  assert.equal(h.weather.getSnapshot().temperature, 21);
  assert.equal(h.weather.solarPhase(h.weather.currentReading(), ELEVEN_PM), "");
  assert.equal(photo.images.length, 0);
});

test("a solar repair reuses the matching in-flight widget forecast", () => {
  const h = harness({ now: ELEVEN_PM, settings: { weatherLocation: london } });
  h.start();
  h.preferences.weatherPhoto = true;
  h.syncSettings();
  h.syncSettings();
  assert.equal(h.requests.length, 1);
  assert.equal(h.requests[0].aborted, undefined);
  h.requests[0].respond(solarForecast());
  h.syncSettings();
  assert.equal(h.requests.length, 1);
});

test("a location change cancels repair and a late old-city response cannot choose a wallpaper", () => {
  const h = harness({ now: ELEVEN_PM, settings: { weatherLocation: london, weatherPhoto: true } });
  const photo = wallpaperRuntime(h);
  h.start();
  const old = h.requests[0];
  h.preferences.weatherLocation = boston;
  h.weather.refresh();
  assert.equal(old.aborted, true);
  old.respond(solarForecast(95));
  assert.equal(photo.images.length, 0);
  h.requests[1].respond(solarForecast());
  assert.match(photo.images[0].src, /night.jpg$/);
  assert.equal(
    h.cached().source,
    JSON.stringify([boston.latitude, boston.longitude, boston.name, boston.country_code]),
  );
});

test("turning both consumers off cancels repair; re-enable starts one usable request and one timer", () => {
  const h = harness({
    now: ELEVEN_PM,
    saved: cached({ at: ELEVEN_PM }),
    settings: { showWeather: false, weatherPhoto: true },
  });
  h.start();
  const old = h.requests[0];
  h.preferences.weatherPhoto = false;
  h.syncSettings();
  assert.equal(old.aborted, true);
  assert.equal(h.intervals.size, 0);
  h.preferences.weatherPhoto = true;
  h.syncSettings();
  h.syncSettings();
  assert.equal(h.requests.length, 2);
  assert.equal(h.intervals.size, 1);
  assert.equal(h.requests.filter((r) => !r.aborted).length, 1);
});

test("offline solar cache stays usable until its weather expiry, then falls back without hiding the widget early", () => {
  const h = harness({
    now: ELEVEN_PM,
    saved: cached({ at: ELEVEN_PM - 30 * 60000, solar: solarDays(), day: 1 }),
    settings: { weatherPhoto: true },
  });
  const photo = wallpaperRuntime(h);
  h.start();
  photo.images[0].onload();
  h.requests[0].onerror();
  assert.equal(photo.scene, "night");
  assert.equal(h.weather.getSnapshot().visible, true);
  h.advance(2 * 3600000);
  h.tick();
  assert.equal(photo.scene, null);
  assert.equal(h.weather.getSnapshot().visible, false);
});

test("fresh solar forecasts select sunset, daytime weather and night rather than stale is_day", () => {
  for (const [time, code, scene] of [
    ["12:00", 61, "rain"],
    ["17:30", 0, "sunset"],
    ["17:30", 95, "storm"],
    ["23:00", 73, "night"],
  ]) {
    const now = Date.parse("2026-10-28T" + time + ":00Z");
    const h = harness({ now, settings: { weatherPhoto: true, weatherLocation: london } });
    const photo = wallpaperRuntime(h);
    h.start();
    h.requests[0].respond(solarForecast(code, now));
    assert.match(photo.images[0].src, new RegExp("/" + scene + "\\.jpg$"));
  }
});

test("wallpapers disabled leave a fresh legacy widget cache usable without solar requests", () => {
  const h = harness({ now: ELEVEN_PM, saved: cached({ at: ELEVEN_PM - 60000, day: 1 }) });
  h.start();
  for (let i = 0; i < 4; i++) h.syncSettings();
  assert.equal(h.requests.length, 0);
  assert.equal(h.weather.getSnapshot().temperature, 12);
  assert.equal(h.intervals.size, 1);
});

test("failed stale-cache repair is also throttled across wallpaper-only off/on toggles", () => {
  const h = harness({
    now: ELEVEN_PM,
    saved: cached({ at: ELEVEN_PM - 30 * 60000 }),
    settings: { showWeather: false, weatherPhoto: true },
  });
  h.start();
  for (let i = 0; i < IP_SERVICES; i++) h.requests[i].onerror();
  for (let i = 0; i < 4; i++) {
    h.preferences.weatherPhoto = false;
    h.syncSettings();
    h.preferences.weatherPhoto = true;
    h.syncSettings();
  }
  assert.equal(h.requests.length, IP_SERVICES);
  assert.equal(h.intervals.size, 1);
});

test("solar-day validation uses epochs across UTC midnight and does not depend on the TV timezone", () => {
  const h = harness();
  const sunrise = Date.parse("2026-10-27T22:00Z"),
    sunset = Date.parse("2026-10-28T10:00Z");
  for (const [time, phase] of [
    ["2026-10-28T02:00Z", "day"],
    ["2026-10-28T09:30Z", "sunset"],
    ["2026-10-28T14:00Z", "night"],
  ]) {
    const now = Date.parse(time);
    assert.equal(h.weather.solarPhase({ at: now, solar: [{ sunrise, sunset }, null] }, now), phase);
  }
  const now = Date.parse("2026-10-29T02:00Z");
  assert.equal(h.weather.solarPhase({ at: now, solar: [{ sunrise, sunset }] }, now), "");
});

test("weather snapshots convert matching cache data and expire without reading or writing markup", () => {
  const h = harness({ saved: cached() });
  h.context.document.getElementById = () => {
    throw new Error("Weather data must not query view hosts");
  };
  let updates = 0;
  const unsubscribe = h.weather.subscribe(() => updates++);
  h.start();
  const initial = h.weather.getSnapshot();
  assert.equal(initial.temperature, 12);
  assert.equal(initial.city, "London");
  assert.equal(initial.visible, true);
  assert.equal(Object.isFrozen(initial), true);
  assert.equal(h.weather.getSnapshot(), initial);
  h.preferences.tempUnit = "F";
  h.tick();
  assert.equal(h.weather.getSnapshot().temperature, 53.6);
  assert.equal(initial.temperature, 12);
  assert.equal(h.requests.length, 0);
  h.advance(2 * 3600000 + 1);
  const expired = h.weather.getSnapshot();
  assert.equal(expired.visible, false);
  assert.equal(expired.temperature, null);
  assert.equal(h.weather.getSnapshot(), expired);
  unsubscribe();
  const before = updates;
  h.tick();
  assert.equal(updates, before);
  assert.equal(h.requests.length, 0);
});

test("weather owns one settings and clock subscription, and reads do no network work", () => {
  const h = harness({ saved: cached() });
  const unsubscribe = h.weather.subscribe(() => {});
  h.weather.getSnapshot();
  h.weather.currentReading();
  assert.equal(h.requests.length, 0);
  assert.equal(h.intervals.size, 0);
  assert.equal(h.settingListeners.size, 0);
  assert.equal(h.clockListeners.size, 0);
  h.start();
  h.start();
  assert.equal(h.settingListeners.size, 1);
  assert.equal(h.clockListeners.size, 1);
  assert.equal(h.intervals.size, 1);
  assert.equal(h.requests.length, 0);
  unsubscribe();
  h.weather.dispose();
  assert.equal(h.settingListeners.size, 0);
  assert.equal(h.clockListeners.size, 0);
  assert.equal(h.intervals.size, 0);
});

test("settings alone update weather, replace location requests and preserve fresh cache on unit changes", () => {
  const h = harness({ saved: cached() });
  h.start();
  h.preferences.weatherShowLocation = false;
  h.syncSettings();
  assert.equal(h.weather.getSnapshot().city, "London");
  assert.equal(h.requests.length, 0);
  h.preferences.tempUnit = "F";
  h.syncSettings();
  assert.equal(h.weather.getSnapshot().temperature, 53.6);
  assert.equal(h.requests.length, 1);
  const oldLookup = h.requests[0];
  h.preferences.weatherLocation = london;
  h.syncSettings();
  assert.equal(oldLookup.aborted, true);
  assert.equal(h.weather.getSnapshot().visible, false);
  h.requests[1].respond(conditions(55));
  assert.equal(h.weather.getSnapshot().temperature, 55);
  h.syncSettings();
  assert.equal(h.requests.length, 2);
  h.preferences.showWeather = false;
  h.syncSettings();
  assert.equal(h.weather.getSnapshot().visible, false);
  assert.equal(h.intervals.size, 0);
  h.preferences.showWeather = true;
  h.syncSettings();
  assert.equal(h.weather.getSnapshot().visible, true);
  assert.equal(h.intervals.size, 1);
  assert.equal(h.requests.length, 2);
});

test("clock expiry notifies consumers even after a direct read; unrelated changes keep snapshot identity", () => {
  const h = harness({ saved: cached() });
  h.start();
  let notifications = 0;
  h.weather.subscribe(() => notifications++);
  const snapshot = h.weather.getSnapshot();
  h.preferences.background = "black";
  h.syncSettings();
  h.tick();
  assert.equal(h.weather.getSnapshot(), snapshot);
  assert.equal(notifications, 0);
  h.advance(2 * 3600000 + 1);
  assert.equal(h.weather.getSnapshot().visible, false);
  h.tick();
  assert.equal(notifications, 1);
  h.tick();
  assert.equal(notifications, 1);
  assert.equal(h.requests.length, 0);
});

test("search cancellation aborts transport; disposal cancels all work and ignores late callbacks", () => {
  const h = harness({ settings: { weatherLocation: london } });
  h.start();
  let deliveries = 0;
  const cancel = h.weather.searchLocations("London", () => deliveries++);
  cancel();
  cancel();
  assert.equal(h.requests[1].aborted, true);
  h.requests[1].respond({ results: [london] });
  assert.equal(deliveries, 0);
  h.weather.searchLocations("Boston", () => deliveries++);
  let notifications = 0;
  h.weather.subscribe(() => notifications++);
  h.weather.dispose();
  h.weather.dispose();
  assert.equal(h.requests[0].aborted, true);
  assert.equal(h.requests[2].aborted, true);
  h.requests[0].respond(conditions());
  h.requests[2].respond({ results: [boston] });
  h.weather.subscribe(() => notifications++);
  h.weather.start();
  h.weather.refresh();
  h.weather.searchLocations("London", () => deliveries++);
  h.syncSettings();
  h.tick();
  assert.equal(h.requests.length, 3);
  assert.equal(h.intervals.size, 0);
  assert.equal(h.settingListeners.size, 0);
  assert.equal(h.clockListeners.size, 0);
  assert.equal(deliveries, 0);
  assert.equal(notifications, 0);
});

test("new solar readings notify photo consumers even when widget fields do not change", () => {
  const h = harness({ settings: { weatherLocation: london } });
  h.start();
  h.requests[0].respond(conditions());
  const snapshot = h.weather.getSnapshot();
  let notifications = 0;
  h.weather.subscribe(() => notifications++);
  h.weather.refresh();
  h.requests[1].respond({ ...conditions(), daily: { sunrise: ["2026-10-28T06:00"], sunset: ["2026-10-28T18:00"] } });
  assert.equal(h.weather.getSnapshot(), snapshot);
  assert.equal(notifications, 1);
  const reading = h.weather.currentReading();
  assert.equal(Object.isFrozen(reading), true);
  assert.equal(Object.isFrozen(reading.solar), true);
  assert.equal(Object.isFrozen(reading.solar[0]), true);
});

test("synchronous transport callbacks and disposal cannot leave a refresh timer or subscriptions", () => {
  const listeners = new Set();
  const timers = new Set();
  let aborts = 0;
  const weather = createWeatherService({
    platform: {
      requestJSON(url, done) {
        done(conditions());
        return () => aborts++;
      },
    },
    settings: {
      getSnapshot: () => ({ weatherLocation: london }),
      subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
    clock: { getSnapshot: () => NOW, subscribe: () => () => {} },
    storage: { getItem: () => null, setItem() {} },
    now: () => NOW,
    timers: { setInterval: () => timers.add(1), clearInterval: () => timers.clear() },
  });
  weather.subscribe(() => {
    if (weather.getSnapshot().visible) weather.dispose();
  });
  weather.start();
  assert.equal(aborts, 1);
  assert.equal(timers.size, 0);
  assert.equal(listeners.size, 0);
});
test("the forecast publishes today's range and the next sun event, converts the range with the unit and keeps them in the cache", () => {
  const h = harness({ settings: { weatherLocation: london } });
  h.start();
  const daily = {
    sunrise: [1799999880, 1800086220],
    sunset: [1800030060, 1800116580],
    temperature_2m_max: [8.4, 9.1],
    temperature_2m_min: [1.6, 2.2],
  };
  h.requests[0].respond({ ...conditions(), daily });
  const today = h.weather.getSnapshot();
  assert.equal(today.high, 8.4);
  assert.equal(today.low, 1.6);
  assert.equal(today.nextSun, "sunset");
  assert.equal(today.nextSunAt, Date.parse("2027-01-15T16:21Z"));

  const reboot = harness({ saved: h.cached(), settings: { weatherLocation: london } });
  reboot.start();
  assert.equal(reboot.weather.getSnapshot().high, 8.4);
  assert.equal(reboot.weather.getSnapshot().nextSunAt, Date.parse("2027-01-15T16:21Z"));

  h.preferences.tempUnit = "F";
  h.syncSettings();
  assert.equal(Math.round(h.weather.getSnapshot().high * 10) / 10, 47.1);
  assert.equal(Math.round(h.weather.getSnapshot().low * 10) / 10, 34.9);

  const evening = harness({ now: Date.parse("2027-01-15T17:00Z"), settings: { weatherLocation: london } });
  evening.start();
  evening.requests[0].respond({ ...conditions(), daily });
  assert.equal(evening.weather.getSnapshot().nextSun, "sunrise");
  assert.equal(evening.weather.getSnapshot().nextSunAt, Date.parse("2027-01-16T07:57Z"));
});

test("a forecast without a usable daily range still publishes the next sunset", () => {
  const h = harness({ settings: { weatherLocation: london } });
  h.start();
  h.requests[0].respond({
    ...conditions(),
    daily: {
      sunrise: ["2027-01-15T07:58"],
      sunset: ["2027-01-15T16:21"],
      temperature_2m_max: [1],
      temperature_2m_min: [5],
    },
  });
  assert.equal(h.weather.getSnapshot().high, null);
  assert.equal(h.weather.getSnapshot().low, null);
  assert.equal(h.weather.getSnapshot().nextSun, "sunset");
});
