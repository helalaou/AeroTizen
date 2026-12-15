import { expect, it } from "vitest";

import { getScrollOffset } from "./createHomeController";

const ROWS = [["gear", "home-tab"], ["app:first"], ["app:second"], ["input:one"]];
const SCREEN_LIMIT = 900;
const BELOW_THE_SCREEN = 1200;
const INSIDE_THE_SCREEN = 800;

const scrollFor = (selected: string, bottom: number, firstRowRests: boolean, previous = 0) =>
  getScrollOffset({
    selected,
    rows: ROWS,
    previous,
    top: bottom - 200,
    bottom,
    origin: 0,
    limit: SCREEN_LIMIT,
    firstRowRests,
  });

it("keeps the first rows at the top when they rest there, even if they run below the screen", () => {
  expect(scrollFor("app:first", BELOW_THE_SCREEN, true)).toBe(0);
});

it("scrolls to show the first rows when they sit at the bottom and run below the screen", () => {
  expect(scrollFor("app:first", BELOW_THE_SCREEN, false)).toBe(BELOW_THE_SCREEN - SCREEN_LIMIT);
});

it("brings the first rows back to the bottom of the screen when the page was scrolled further down", () => {
  const scrolledFurtherDown = 700;
  expect(scrollFor("app:first", BELOW_THE_SCREEN, false, scrolledFurtherDown)).toBe(BELOW_THE_SCREEN - SCREEN_LIMIT);
  expect(scrollFor("app:first", BELOW_THE_SCREEN, true, scrolledFurtherDown)).toBe(0);
});

it("leaves the first rows at the top when they sit at the bottom but fit on the screen", () => {
  expect(scrollFor("app:first", INSIDE_THE_SCREEN, false)).toBe(0);
});

it("scrolls the other rows the same way whether or not the first rows rest at the top", () => {
  const expected = BELOW_THE_SCREEN - SCREEN_LIMIT;
  expect(scrollFor("input:one", BELOW_THE_SCREEN, true)).toBe(expected);
  expect(scrollFor("input:one", BELOW_THE_SCREEN, false)).toBe(expected);
});
