import { expect, test } from "vitest";

import type { DeviceInfo } from "../../../contracts/deviceInfo";
import type { Translate } from "../../../shared/i18n/createTranslations";

import { tvInfoGroups } from "./tvInfoGroups";

const t = ((key: string) => key) as Translate;

const panel = (width: number, height: number) => {
  const info = { panelResolution: { width, height } } as DeviceInfo;
  const hardware = tvInfoGroups(info, t).find((group) => group.id === "hardware");
  return hardware?.rows.find((row) => row.key === "panelResolution")?.value;
};

test("panel resolution names the common TV sizes", () => {
  expect(panel(7680, 4320)).toBe("7680 × 4320 (8K)");
  expect(panel(3840, 2160)).toBe("3840 × 2160 (4K)");
  expect(panel(4096, 2160)).toBe("4096 × 2160 (4K)");
  expect(panel(2560, 1440)).toBe("2560 × 1440 (QHD)");
  expect(panel(1920, 1080)).toBe("1920 × 1080 (Full HD)");
  expect(panel(1366, 768)).toBe("1366 × 768 (HD)");
  expect(panel(1280, 720)).toBe("1280 × 720 (HD)");
  expect(panel(1024, 600)).toBe("1024 × 600");
});
