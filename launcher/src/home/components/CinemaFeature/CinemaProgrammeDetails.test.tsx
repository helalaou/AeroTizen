import { createRef } from "preact";
import { expect, test } from "vitest";

import type { ContinueItem } from "../../../contracts/launcher";
import { renderWithEnglish } from "../../../test/renderWithEnglish";
import { createCardEnvironment } from "../../test/createCardEnvironment";

import { CinemaProgrammeDetails } from "./CinemaProgrammeDetails";

const programme = "Stremio programme";
const series: ContinueItem = {
  key: "episode",
  title: programme,
  sourceId: "stremio",
  sourceName: "Stremio",
  season: 2,
  episode: 9,
  duration: 300,
  playback: 150,
};

const render = (item: ContinueItem) => {
  const env = {
    ...createCardEnvironment(),
    continueItems: createRef<HTMLDivElement>(),
    viewport: createRef<HTMLDivElement>(),
  };
  const { container } = renderWithEnglish(<CinemaProgrammeDetails env={env} item={item} />);
  const part = (name: string) => container.querySelector<HTMLElement>(`[data-continue-part=${name}]`);
  return { title: container.querySelector("h1"), part };
};

test("names the programme, its app and its episode, with the progress", () => {
  const { title, part } = render(series);
  expect(title?.textContent).toBe(programme);
  expect(part("source-name")?.textContent).toBe("Stremio");
  expect(part("episode")?.textContent).toBe("S2 E9");
  expect(part("progress-fill")?.style.width).toBe("50%");
});

test("leaves out the episode of a film and the bar of an unstarted programme", () => {
  const { part } = render({ ...series, season: 0, episode: 0, playback: 0 });
  expect(part("source-name")?.textContent).toBe("Stremio");
  expect(part("episode")).toBeNull();
  expect(part("progress-fill")).toBeNull();
});
