import { expect, test } from "vitest";

import { readTizenVersion } from "./readTizenVersion";

const host = (getCapability: () => unknown) => ({ systeminfo: { getCapability } });

test("reads the major and minor Tizen version", () => {
  expect(readTizenVersion(host(() => "5.0.0"))).toBe("5.0");
  expect(readTizenVersion(host(() => "10.0"))).toBe("10.0");
});

test("returns null when the TV doesn't report a version", () => {
  expect(readTizenVersion(null)).toBeNull();
  expect(readTizenVersion(host(() => undefined))).toBeNull();
  expect(
    readTizenVersion(
      host(() => {
        throw new Error("denied");
      }),
    ),
  ).toBeNull();
});
