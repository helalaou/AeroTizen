import { render } from "@testing-library/preact";
import { expect, test, vi } from "vitest";

import type { BackgroundGraphics } from "../../contracts/backgrounds";
import { createStore } from "../../shared/state/createStore";
import { SCENES } from "../scenes";

import { BackgroundSceneView } from "./BackgroundSceneView";

test("performance mode keeps a static nebula even when WebGL is unavailable", () => {
  const scene = SCENES.find(({ id }) => id === "nebula")!;
  const webGL: BackgroundGraphics = { ...createStore(false), check: vi.fn() };
  const { container } = render(
    <BackgroundSceneView scene={scene} speed={1} webGL={webGL} reportWebGL={vi.fn()} performanceMode />,
  );
  expect(container.querySelectorAll('[data-background-blob][data-static="true"]')).toHaveLength(4);
  expect(container.querySelector("canvas")).toBeNull();
});

test("Stage is not drawn when WebGL is unavailable, so its static fallback shows", () => {
  const scene = SCENES.find(({ id }) => id === "stage")!;
  const webGL: BackgroundGraphics = { ...createStore(false), check: vi.fn() };
  const { container } = render(<BackgroundSceneView scene={scene} speed={1} webGL={webGL} reportWebGL={vi.fn()} />);
  expect(container.querySelector("[data-stage-background]")).toBeNull();
  expect(container.querySelector("canvas")).toBeNull();
});

test("performance mode keeps Stage still on its static fallback", () => {
  const scene = SCENES.find(({ id }) => id === "stage")!;
  const webGL: BackgroundGraphics = { ...createStore(true), check: vi.fn() };
  const { container } = render(
    <BackgroundSceneView scene={scene} speed={1} webGL={webGL} reportWebGL={vi.fn()} performanceMode />,
  );
  expect(container.querySelector("[data-stage-background]")).toBeNull();
  expect(container.querySelector("canvas")).toBeNull();
});

test("Stage reports that WebGL is unavailable when the TV cannot create a WebGL context", () => {
  const scene = SCENES.find(({ id }) => id === "stage")!;
  const webGL: BackgroundGraphics = { ...createStore(undefined), check: vi.fn() };
  const reportWebGL = vi.fn();
  const getContext = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  const { container } = render(<BackgroundSceneView scene={scene} speed={1} webGL={webGL} reportWebGL={reportWebGL} />);
  expect(container.querySelector("[data-stage-background]")).not.toBeNull();
  expect(reportWebGL).toHaveBeenCalledWith(false);
  expect(reportWebGL).not.toHaveBeenCalledWith(true);
  getContext.mockRestore();
});

test("Retro Stripes follows the speed setting and stays on its still version in performance mode", () => {
  const scene = SCENES.find(({ id }) => id === "retrostripes")!;
  const webGL: BackgroundGraphics = { ...createStore(false), check: vi.fn() };
  const view = (speed: number, performanceMode = false) => (
    <BackgroundSceneView
      scene={scene}
      speed={speed}
      webGL={webGL}
      reportWebGL={vi.fn()}
      performanceMode={performanceMode}
    />
  );
  const { container, rerender } = render(view(1));
  const discs = () => [...container.querySelectorAll<HTMLElement>("[data-background-stripe]")];
  expect(discs()).toHaveLength(6);
  expect(discs()[0].style.animationDuration).toBe("7s");
  rerender(view(2));
  expect(discs()[0].style.animationDuration).toBe("3.5s");
  rerender(view(1, true));
  expect(discs()).toHaveLength(0);
});
