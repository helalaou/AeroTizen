import { expect, test } from "vitest";

import { getContinueProgress } from "./continueWatchingProgress";

test.each([
  { name: "a known duration", duration: 200, playback: 50, expected: 25 },
  { name: "an unknown duration", duration: 0, playback: 50, expected: 0 },
  { name: "less than a second played", duration: 300, playback: 0.5, expected: 0 },
  { name: "playback past the end", duration: 100, playback: 120, expected: 100 },
])("reports the progress for $name", ({ duration, playback, expected }) => {
  expect(getContinueProgress({ duration, playback })).toBe(expected);
});
