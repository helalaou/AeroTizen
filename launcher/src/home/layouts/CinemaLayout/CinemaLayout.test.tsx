import { render } from "@testing-library/preact";
import { expect, test, vi } from "vitest";

import { getHomeLayout } from "../../../shared/homeLayout";
import type { HomeEnvironment } from "../../types";
import type { HomeLayoutSectionsProps } from "../types";

import { cinemaLayout } from "./CinemaLayout";

vi.mock("../../components/HomeGreeting/HomeGreeting", () => ({ HomeGreeting: () => <p data-home-greeting /> }));

const { Sections } = cinemaLayout;

const renderSections = (visible: { continueWatching: boolean }) => {
  const section = (name: string, shown = true) => ({ visible: shown, content: <section data-section={name} /> });
  const sections: HomeLayoutSectionsProps["sections"] = {
    apps: section("apps"),
    continueWatching: section("continueWatching", visible.continueWatching),
    inputs: section("inputs"),
  };
  const { container } = render(
    <Sections definition={getHomeLayout("cinema")} env={{} as HomeEnvironment} sections={sections} />,
  );
  const screen = (name: string) => container.querySelector(`[data-home-screen=${name}]`);
  const sectionsOf = (name: string) =>
    Array.from(screen(name)?.querySelectorAll("[data-section]") ?? []).map((node) => node.getAttribute("data-section"));
  return { greeting: container.querySelector("[data-home-greeting]"), screen, sectionsOf };
};

test("puts Continue Watching on its own screen, apart from the greeting, apps and inputs", () => {
  const { greeting, screen, sectionsOf } = renderSections({ continueWatching: true });
  expect(sectionsOf("programmes")).toEqual(["continueWatching"]);
  expect(sectionsOf("home")).toEqual(["apps", "inputs"]);
  expect(screen("home")?.contains(greeting)).toBe(true);
  expect(screen("programmes")?.querySelector("[data-home-scroll-anchor]")).toBeTruthy();
});

test("shows only the home screen when Continue Watching is hidden", () => {
  const { screen, sectionsOf } = renderSections({ continueWatching: false });
  expect(screen("programmes")).toBeNull();
  expect(sectionsOf("home")).toEqual(["apps", "inputs"]);
});
