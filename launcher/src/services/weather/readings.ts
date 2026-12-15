import type { TemperatureUnit } from "../../contracts/preferences";
import type { SolarDay, SolarPhase, SunEvent, WeatherReading } from "../../contracts/status";

export const MAX_AGE_MS = 2 * 60 * 60 * 1000;
const SECOND_MS = 1000;
const HOUR_MS = 3600000;
const DAY_MS = 24 * HOUR_MS;

export interface CachedWeather extends WeatherReading {
  readonly city: string;
  readonly day?: unknown;
  readonly source: string;
  readonly temp: number;
  readonly unit: TemperatureUnit;
  readonly zone?: string;
}

export const record = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

export const finiteNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

export const text = (value: unknown): string => (typeof value === "string" ? value : "");

export const locationCoordinates = (value: unknown) => {
  const geo = record(value);
  if (
    !geo ||
    geo.error ||
    !finiteNumber(geo.latitude) ||
    Math.abs(geo.latitude) > 90 ||
    !finiteNumber(geo.longitude) ||
    Math.abs(geo.longitude) > 180
  ) {
    return null;
  }
  return { latitude: geo.latitude, longitude: geo.longitude };
};

const solarDay = (sunrise: number, sunset: number, high: unknown, low: unknown): SolarDay =>
  Object.freeze({
    sunrise,
    sunset,
    ...(finiteNumber(high) && finiteNumber(low) && high >= low ? { high, low } : {}),
  });

const solarDays = (value: unknown): NonNullable<WeatherReading["solar"]> => {
  if (!Array.isArray(value)) {
    return Object.freeze([]);
  }
  const days: SolarDay[] = [];
  for (const item of value) {
    const day = record(item);
    if (day && finiteNumber(day.sunrise) && finiteNumber(day.sunset)) {
      days.push(solarDay(day.sunrise, day.sunset, day.high, day.low));
    }
  }
  return Object.freeze(days);
};

export const cachedWeather = (value: unknown): CachedWeather | null => {
  const data = record(value);
  if (
    !data ||
    !finiteNumber(data.temp) ||
    !finiteNumber(data.code) ||
    !finiteNumber(data.at) ||
    (data.unit !== "C" && data.unit !== "F") ||
    typeof data.source !== "string"
  ) {
    return null;
  }
  return Object.freeze({
    temp: data.temp,
    code: data.code,
    at: data.at,
    city: text(data.city),
    zone: text(data.zone),
    unit: data.unit,
    source: data.source,
    day: data.day,
    solar: solarDays(data.solar),
  });
};

const solarEpoch = (value: unknown) => {
  if (finiteNumber(value)) {
    return value * SECOND_MS;
  }
  const time = typeof value === "string" ? value : "";
  return Date.parse(time + (/[zZ]|[+-]\d\d:\d\d$/.test(time) ? "" : "Z"));
};

export const parseSolar = (value: unknown): NonNullable<WeatherReading["solar"]> => {
  const daily = record(value);
  if (!daily || !Array.isArray(daily.sunrise) || !Array.isArray(daily.sunset)) {
    return Object.freeze([]);
  }
  const highs: readonly unknown[] = Array.isArray(daily.temperature_2m_max) ? daily.temperature_2m_max : [];
  const lows: readonly unknown[] = Array.isArray(daily.temperature_2m_min) ? daily.temperature_2m_min : [];
  const days: SolarDay[] = [];
  for (let index = 0; index < Math.min(daily.sunrise.length, daily.sunset.length); index++) {
    // Requests ask for Unix times; text without an offset is read as UTC. Epochs keep the solar phase independent of the TV timezone.
    const sunrise = solarEpoch(daily.sunrise[index]);
    const sunset = solarEpoch(daily.sunset[index]);
    if (Number.isFinite(sunrise) && Number.isFinite(sunset) && sunset > sunrise) {
      days.push(solarDay(sunrise, sunset, highs[index], lows[index]));
    }
  }
  return Object.freeze(days);
};

const freshSolarDays = (reading: WeatherReading | null, now: number): readonly unknown[] => {
  if (
    !reading ||
    !finiteNumber(reading.at) ||
    !finiteNumber(now) ||
    now < reading.at ||
    now - reading.at > MAX_AGE_MS
  ) {
    return [];
  }
  return Array.isArray(reading.solar) ? reading.solar : [];
};

interface SunEventAt {
  readonly at: number;
  readonly kind: SunEvent;
}

const sunEvents = (value: unknown): readonly SunEventAt[] => {
  const day = record(value);
  if (!day || !finiteNumber(day.sunrise) || !finiteNumber(day.sunset) || day.sunset <= day.sunrise) {
    return [];
  }
  return [
    { at: day.sunrise, kind: "sunrise" },
    { at: day.sunset, kind: "sunset" },
  ];
};

export const nextSunEvent = (reading: WeatherReading | null, now: number): SunEventAt | undefined =>
  freshSolarDays(reading, now)
    .reduce<readonly SunEventAt[]>((events, value) => [...events, ...sunEvents(value)], [])
    .filter((event) => event.at > now)
    .sort((left, right) => left.at - right.at)[0];

export const currentSolarDay = (reading: WeatherReading | null, now: number): SolarDay | undefined => {
  for (const value of freshSolarDays(reading, now)) {
    const day = record(value);
    const rise = day?.sunrise;
    const set = day?.sunset;
    if (!finiteNumber(rise) || !finiteNumber(set) || rise <= 0 || set <= rise || set - rise >= DAY_MS) {
      continue;
    }
    // A solar pair describes the day centred on solar noon, not the TV's calendar day.
    const noon = rise + (set - rise) / 2;
    if (now >= noon - DAY_MS / 2 && now < noon + DAY_MS / 2) {
      return solarDay(rise, set, day?.high, day?.low);
    }
  }
  return undefined;
};

export const solarPhase = (reading: WeatherReading | null, now: number): SolarPhase => {
  const day = currentSolarDay(reading, now);
  if (!day) {
    return "";
  }
  if (now >= day.sunset - 45 * 60000 && now < day.sunset + 20 * 60000) {
    return "sunset";
  }
  if (now >= day.sunrise - 10 * 60000 && now < day.sunset - 45 * 60000) {
    return "day";
  }
  return "night";
};
