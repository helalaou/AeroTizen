import { expect, test } from "vitest";

import { clockInPage } from "./clockPlace";

test("a layout that brings the custom clock into the page keeps it there on Home", () => {
  expect(clockInPage({ homeLayout: "diptych", clockLayout: "custom" }, "home")).toBe(true);
});

test("the clock stays in the header with the classic style, on the apps page and in other layouts", () => {
  expect(clockInPage({ homeLayout: "diptych", clockLayout: "classic" }, "home")).toBe(false);
  expect(clockInPage({ homeLayout: "diptych", clockLayout: "custom" }, "apps")).toBe(false);
  expect(clockInPage({ homeLayout: "standard", clockLayout: "custom" }, "home")).toBe(false);
});
