import { act } from "@testing-library/preact";
import { expect, test } from "vitest";

import type { ContinueItem, InputSource, InstalledApp } from "../../../contracts/launcher";
import { renderWithEnglish } from "../../../test/renderWithEnglish";
import { createCardEnvironment } from "../../test/createCardEnvironment";
import type { HomeEnvironment } from "../../types";

import { FocusCaption } from "./FocusCaption";

const programme = "Alpha";
const alpha: ContinueItem = {
  key: "a",
  title: programme,
  sourceId: "stremio",
  sourceName: "Stremio",
  season: 2,
  episode: 9,
  duration: 300,
  playback: 150,
};
const netflix: InstalledApp = { id: "netflix", name: "Netflix" };
const xbox: InputSource = { type: "HDMI", number: 1, editName: "Xbox", connected: true };

const caption = (selected: string) => {
  const cards = createCardEnvironment(selected);
  const config = { FIREPLACE_ID: "fireplace" } as HomeEnvironment["runtime"]["config"];
  const env: HomeEnvironment = { ...cards, runtime: { ...cards.runtime, config } };
  const { container } = renderWithEnglish(
    <FocusCaption env={env} ids={[netflix.id]} apps={[netflix]} items={[alpha]} inputs={[xbox]} />,
  );
  const lines = () =>
    [...container.querySelectorAll("[data-focus-caption] > *")].map((line) => line.textContent).filter(Boolean);
  return { env, lines };
};

test("names the programme in focus with its episode and its source", () => {
  const { lines } = caption("continue:a");
  expect(lines()).toEqual(["Continue Watching", programme, "S2 E9 · Stremio"]);
});

test("names an app under its label", () => {
  const { lines } = caption("app:netflix");
  expect(lines()).toEqual(["Apps", "Netflix"]);
});

test("names an input with its port and state", () => {
  const { lines } = caption("input:HDMI:1");
  expect(lines()).toEqual(["Inputs", "Xbox", expect.stringMatching(/^HDMI 1 · /)]);
});

test("keeps the last item named while the focus is in the header", async () => {
  const { env, lines } = caption("app:netflix");
  await act(() => env.state.set({ ...env.state.getSnapshot(), selected: "gear" }));
  expect(lines()).toEqual(["Apps", "Netflix"]);
});
