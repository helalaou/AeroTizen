import { expect, test } from "vitest";

import { renderWithEnglish } from "../../../test/renderWithEnglish";

import { AllAppsHint } from "./AllAppsHint";

test("explains the check badge and the held OK with the badge shown inline", () => {
  const { container } = renderWithEnglish(<AllAppsHint visible />);
  const hint = container.querySelector("[data-all-apps-hint]");
  expect(hint?.textContent).toBe("Apps with  show on Home. To add or remove one, hold OK on it.");
  expect(hint?.querySelector("[data-all-apps-hint-badge] svg")).not.toBeNull();
  expect(hint?.textContent).not.toMatch(/[\uE000-\uE002]/);
  expect(hint?.querySelector("[data-all-apps-hint-hold]")?.textContent).toBe("hold OK");
});

test("renders nothing when hidden", () => {
  const { container } = renderWithEnglish(<AllAppsHint visible={false} />);
  expect(container.querySelector("[data-all-apps-hint]")).toBeNull();
});
