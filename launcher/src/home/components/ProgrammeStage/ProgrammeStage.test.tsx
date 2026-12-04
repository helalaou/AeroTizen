import { act, fireEvent, screen } from "@testing-library/preact";
import { expect, test } from "vitest";

import type { ContinueItem } from "../../../contracts/launcher";
import { createStore } from "../../../shared/state/createStore";
import { renderWithEnglish } from "../../../test/renderWithEnglish";
import { createCardEnvironment } from "../../test/createCardEnvironment";
import type { HomeEnvironment } from "../../types";

import { ProgrammeStage } from "./ProgrammeStage";

const programme = (key: string, title: string, extra: Partial<ContinueItem> = {}): ContinueItem => ({
  key,
  title,
  sourceId: "stremio",
  sourceName: "Stremio",
  season: 2,
  episode: 9,
  duration: 300,
  playback: 150,
  ...extra,
});

const alpha = programme("a", "Alpha");
const bravo = programme("b", "Bravo", { season: 0, episode: 0, playback: 0 });

const createEnvironment = (backdrop = false) => {
  const env = createCardEnvironment();
  return {
    ...env,
    runtime: { ...env.runtime, continueWatching: {} },
    settings: createStore({ continueWatchingBackdrop: backdrop }),
  } as unknown as HomeEnvironment;
};

const focus = (env: HomeEnvironment, selected: string) =>
  act(() => env.state.set({ ...env.state.getSnapshot(), selected }));

test("starts on the first programme, follows the focus and stays on the last programme when it leaves", async () => {
  const env = createEnvironment();
  renderWithEnglish(<ProgrammeStage env={env} items={[alpha, bravo]} />);
  expect(screen.getByText("Alpha")).toBeTruthy();
  expect(screen.getByText("S2 E9 · Stremio")).toBeTruthy();

  await focus(env, "continue:b");
  expect(screen.getByText("Bravo")).toBeTruthy();
  expect(screen.queryByText("Alpha")).toBeNull();
  expect(screen.queryByText(/S2 E9/)).toBeNull();

  await focus(env, "app:stremio");
  expect(screen.getByText("Bravo")).toBeTruthy();
});

test("with the picture in the background, shows what takes its place until a programme is in focus", async () => {
  const env = createEnvironment(true);
  const { container } = renderWithEnglish(
    <ProgrammeStage env={env} items={[alpha, bravo]} idle={<i data-idle-content />} />,
  );
  const idle = () => container.querySelector("[data-idle-content]");
  const hiddenFromReaders = () => container.querySelector("[data-programme-stage]")?.getAttribute("aria-hidden");
  expect(idle()).toBeTruthy();
  expect(hiddenFromReaders()).toBeNull();
  expect(screen.queryByText("Alpha")).toBeNull();

  await focus(env, "continue:a");
  expect(screen.getByText("Alpha")).toBeTruthy();
  expect(idle()).toBeNull();
  expect(hiddenFromReaders()).toBe("true");

  await focus(env, "app:stremio");
  expect(idle()).toBeTruthy();
  expect(hiddenFromReaders()).toBeNull();
  expect(screen.queryByText("Alpha")).toBeNull();
});

test("shows the programme's progress, and its text only when asked to", async () => {
  const env = createEnvironment();
  const { container, rerender } = renderWithEnglish(<ProgrammeStage env={env} items={[alpha, bravo]} />);
  const fill = () => container.querySelector<HTMLElement>("[data-programme-stage] [style]");
  expect(fill()?.style.width).toBe("50%");
  expect(screen.getByText("Continue")).toBeTruthy();

  await focus(env, "continue:b");
  expect(fill()).toBeNull();

  rerender(<ProgrammeStage env={env} items={[alpha, bravo]} text={false} />);
  expect(screen.queryByText("Bravo")).toBeNull();
  expect(screen.queryByText("Continue")).toBeNull();
});

test("shows the backdrop first and gives way to the next picture when one does not load", () => {
  const withPictures = programme("c", "Charlie", {
    backdropImage: "/backdrop.jpg",
    backgroundImage: "/background.jpg",
    thumbnailImage: "/thumbnail.jpg",
  });
  const { container } = renderWithEnglish(<ProgrammeStage env={createEnvironment()} items={[withPictures]} />);
  const picture = () => container.querySelector<HTMLImageElement>("img[src]")!;
  expect(picture().getAttribute("src")).toBe("/backdrop.jpg");

  fireEvent.error(picture());
  expect(picture().getAttribute("src")).toBe("/background.jpg");

  fireEvent.error(picture());
  expect(picture().getAttribute("src")).toBe("/thumbnail.jpg");
});

test("with the picture in the background, the stage keeps only its text", async () => {
  const withPicture = programme("c", "Charlie", { backdropImage: "/backdrop.jpg" });
  const env = createEnvironment(true);
  const { container } = renderWithEnglish(<ProgrammeStage env={env} items={[withPicture]} />);
  await focus(env, "continue:c");
  expect(screen.getByText("Charlie")).toBeTruthy();
  expect(screen.getByText("Continue")).toBeTruthy();
  expect(container.querySelector("img")).toBeNull();
});
