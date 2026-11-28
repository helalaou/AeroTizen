import { act, fireEvent } from "@testing-library/preact";
import { expect, test, vi } from "vitest";

import type { ContinueArtwork } from "../../../contracts/continueWatching";
import type { ContinueItem } from "../../../contracts/launcher";
import { createStore } from "../../../shared/state/createStore";
import { renderWithEnglish } from "../../../test/renderWithEnglish";
import { createCardEnvironment } from "../../test/createCardEnvironment";
import type { HomeEnvironment } from "../../types";

import { ProgrammeBackdrop } from "./ProgrammeBackdrop";
import { ProgrammeStage } from "./ProgrammeStage";

const programme = (key: string, extra: Partial<ContinueItem> = {}): ContinueItem => ({
  key,
  title: key,
  sourceId: "stremio",
  sourceName: "Stremio",
  season: 0,
  episode: 0,
  duration: 0,
  playback: 0,
  ...extra,
});

const alpha = programme("a", { backdropImage: "/alpha.jpg" });
const bravo = programme("b", { backdropImage: "/bravo-backdrop.jpg", backgroundImage: "/bravo-background.jpg" });

const createEnvironment = (backdrop = true, continueWatching: object = {}) => {
  const env = createCardEnvironment();
  return {
    ...env,
    runtime: { ...env.runtime, continueWatching },
    settings: createStore({ continueWatchingBackdrop: backdrop }),
  } as unknown as HomeEnvironment;
};

const select = (env: HomeEnvironment, selected: string) =>
  act(() => env.state.set({ ...env.state.getSnapshot(), selected }));

const pictures = (container: Element) => [...container.querySelectorAll("img")].map((img) => img.getAttribute("src"));

test("shows the picture of the programme in focus, and none while the focus is elsewhere", async () => {
  const env = createEnvironment();
  const { container } = renderWithEnglish(
    <ProgrammeBackdrop env={env} items={[alpha, bravo]} onBackdropVisibilityChange={vi.fn()} />,
  );
  expect(pictures(container)).toEqual([]);

  await select(env, "continue:b");
  expect(pictures(container)).toEqual(["/bravo-backdrop.jpg"]);

  await select(env, "app:stremio");
  expect(pictures(container)).toEqual([]);

  await select(env, "continue:a");
  expect(pictures(container)).toEqual(["/alpha.jpg"]);
});

test("reports the backdrop visible once its picture has loaded, and gone as soon as the focus leaves the programmes", async () => {
  const env = createEnvironment();
  const onVisibility = vi.fn();
  const { container } = renderWithEnglish(
    <ProgrammeBackdrop env={env} items={[alpha, bravo]} onBackdropVisibilityChange={onVisibility} />,
  );
  await select(env, "continue:b");
  expect(onVisibility).not.toHaveBeenCalledWith(true);

  fireEvent.load(container.querySelector("img")!);
  expect(onVisibility).toHaveBeenLastCalledWith(true);

  await select(env, "app:stremio");
  expect(onVisibility).toHaveBeenLastCalledWith(false);
  expect(container.querySelector("img")?.getAttribute("data-visible")).toBe("false");
});

test("reports the backdrop gone when it leaves", async () => {
  const env = createEnvironment();
  const onVisibility = vi.fn();
  const { container, unmount } = renderWithEnglish(
    <ProgrammeBackdrop env={env} items={[alpha]} onBackdropVisibilityChange={onVisibility} />,
  );
  await select(env, "continue:a");
  fireEvent.load(container.querySelector("img")!);
  expect(onVisibility).toHaveBeenLastCalledWith(true);

  unmount();
  expect(onVisibility).toHaveBeenLastCalledWith(false);
});

test("gives way to the programme's next picture when one does not load", async () => {
  const env = createEnvironment();
  const { container } = renderWithEnglish(
    <ProgrammeBackdrop env={env} items={[bravo]} onBackdropVisibilityChange={vi.fn()} />,
  );
  await select(env, "continue:b");
  fireEvent.error(container.querySelector("img")!);
  expect(pictures(container)).toEqual(["/bravo-background.jpg"]);
});

test("draws nothing when the setting is off", async () => {
  const env = createEnvironment(false);
  const { container } = renderWithEnglish(
    <ProgrammeBackdrop env={env} items={[alpha]} onBackdropVisibilityChange={vi.fn()} />,
  );
  await select(env, "continue:a");
  expect(container.querySelector("img")).toBeNull();
});

const createSingleWatcherService = () => {
  let current: ((result: ContinueArtwork) => void) | undefined;
  return {
    resolve: (url: string) => act(() => current?.({ status: "ready", url })),
    watchBackdrop: (_item: ContinueItem, show: (result: ContinueArtwork) => void) => {
      current = show;
      return () => {
        if (current === show) {
          current = undefined;
        }
      };
    },
  };
};

const renderPair = (env: HomeEnvironment, stageNested: boolean) => {
  const stage = <ProgrammeStage env={env} items={[alpha]} />;
  return renderWithEnglish(
    <>
      <ProgrammeBackdrop env={env} items={[alpha]} onBackdropVisibilityChange={vi.fn()} />
      {stageNested ? (
        <div>
          <div>{stage}</div>
        </div>
      ) : (
        stage
      )}
    </>,
  );
};

test.each([true, false])(
  "shows the looked-up backdrop behind the page when the stage is mounted beside it (stage nested deeper: %s)",
  async (stageNested) => {
    const service = createSingleWatcherService();
    const env = createEnvironment(true, service);
    const { container } = renderPair(env, stageNested);
    await select(env, "continue:a");
    await service.resolve("/alpha-hd.jpg");
    expect(pictures(container)).toEqual(["/alpha-hd.jpg"]);
  },
);

test.each([true, false])(
  "shows the looked-up backdrop in the stage when the backdrop beside it is off (stage nested deeper: %s)",
  async (stageNested) => {
    const service = createSingleWatcherService();
    const env = createEnvironment(false, service);
    const { container } = renderPair(env, stageNested);
    await select(env, "continue:a");
    await service.resolve("/alpha-hd.jpg");
    expect(pictures(container)).toEqual(["/alpha-hd.jpg"]);
  },
);
