import { act } from "@testing-library/preact";
import { expect, test, vi } from "vitest";

import type { ClockService } from "../../../contracts/launcher";
import type { TimeFormat } from "../../../contracts/preferences";
import type { WeatherSnapshot } from "../../../contracts/status";
import { createSettingsService } from "../../../services/createSettingsService";
import { createTestStatus } from "../../../test/createTestStatus";
import { renderWithEnglish } from "../../../test/renderWithEnglish";
import type { HomeEnvironment } from "../../types";

import { HomeGreeting } from "./HomeGreeting";

const SUN_EVENT = Date.UTC(2027, 0, 15, 16, 21);
const SUN_EVENT_TIMES: Readonly<Record<TimeFormat, string>> = { "12": "4:21 PM", "24": "16:21" };

const renderGreeting = (weather: Partial<WeatherSnapshot>) => {
  const status = createTestStatus(Date.UTC(2027, 0, 15, 12, 0));
  status.weather.set({
    ...status.weather.getSnapshot(),
    code: 3,
    high: 12.4,
    low: 3.6,
    nextSun: "sunset",
    nextSunAt: SUN_EVENT,
    temperature: 6,
    visible: true,
    ...weather,
  });
  const formatTime = vi.fn((date: Date, format: TimeFormat) =>
    date.getTime() === SUN_EVENT ? SUN_EVENT_TIMES[format] : "?",
  );
  const clock = { ...status.time, formatTime } as unknown as ClockService;
  const settings = createSettingsService({
    defaults: { showWeather: true, timeFormat: "24" },
    locale: { timeFormat: () => "24", tempUnit: () => "C" },
    speedRange: { MIN: 1, MAX: 10 },
    storage: { getItem: () => null, setItem: () => undefined },
    storageKey: "aerotizen.settings.test",
  });
  const env = { settings, status, runtime: { clock } } as unknown as HomeEnvironment;
  const { container } = renderWithEnglish(<HomeGreeting env={env} />);
  const part = (name: string) => container.querySelector<HTMLElement>(`[data-home-${name}]`);
  return { part, settings, status };
};

test("puts the day's weather and the next sunset under the greeting, in the time format of the clock", async () => {
  const { part, settings } = renderGreeting({});
  expect(part("greeting")?.textContent).toMatch(/^Good (morning|afternoon|evening)\.$/);
  expect(part("day-weather")?.textContent).toMatch(/, 4° to 12°\.$/);
  expect(part("sun")?.textContent).toBe("Sunset at 16:21");

  await act(() => settings.update({ timeFormat: "12" }));
  expect(part("sun")?.textContent).toBe("Sunset at 4:21 PM");
});

test("names the sunrise once the sun has set", () => {
  const { part } = renderGreeting({ nextSun: "sunrise" });
  expect(part("sun")?.textContent).toBe("Sunrise at 16:21");
});

test("keeps the condition alone without a range, and only the greeting when the weather is hidden", async () => {
  const { part, status } = renderGreeting({ high: null, low: null, nextSun: null, nextSunAt: null });
  expect(part("day-weather")?.textContent).not.toContain("°");
  expect(part("sun")).toBeNull();

  await act(() => status.weather.set({ ...status.weather.getSnapshot(), visible: false }));
  expect(part("greeting")).not.toBeNull();
  expect(part("day-weather")).toBeNull();
  expect(part("sun")).toBeNull();
});
