import { expect, test } from "vitest";

import { getGreetingKey } from "./greetingKey";

test.each([
  { hour: 5, key: "home.greetingMorning" },
  { hour: 11, key: "home.greetingMorning" },
  { hour: 12, key: "home.greetingAfternoon" },
  { hour: 17, key: "home.greetingAfternoon" },
  { hour: 18, key: "home.greetingEvening" },
  { hour: 23, key: "home.greetingEvening" },
  { hour: 0, key: "home.greetingEvening" },
  { hour: 4, key: "home.greetingEvening" },
])("greets at $hour o'clock with $key", ({ hour, key }) => {
  expect(getGreetingKey(hour)).toBe(key);
});
