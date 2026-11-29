import { expect, test } from "vitest";

import { createMoveHistory, nearestLayoutKey } from "./layoutNavigation";

const everyItem = () => true;

test("the opposite arrow goes back to where an Up or Down move came from", () => {
  const history = createMoveHistory();
  history.moved("app:a", "continue:b", "down");

  expect(history.replay("continue:b", "up", everyItem)).toEqual({ kind: "back", to: "app:a" });
  expect(history.replay("continue:b", "down", everyItem)).toBeUndefined();
});

test("moves back unwind one step at a time", () => {
  const history = createMoveHistory();
  history.moved("app:a", "continue:b", "down");
  history.moved("continue:b", "input:c", "down");

  const first = history.replay("input:c", "up", everyItem);
  history.moved("input:c", "continue:b", "up", first);

  expect(first).toEqual({ kind: "back", to: "continue:b" });
  expect(history.replay("continue:b", "up", everyItem)).toEqual({ kind: "back", to: "app:a" });
});

test("repeating the move just undone goes forward to the same item again", () => {
  const history = createMoveHistory();
  history.moved("app:a", "continue:b", "down");
  const back = history.replay("continue:b", "up", everyItem);
  history.moved("continue:b", "app:a", "up", back);

  expect(history.replay("app:a", "down", everyItem)).toEqual({ kind: "redo", to: "continue:b" });
});

test("a new move forgets the move that was undone", () => {
  const history = createMoveHistory();
  history.moved("app:a", "continue:b", "down");
  history.moved("continue:b", "app:a", "up", history.replay("continue:b", "up", everyItem));
  history.moved("app:a", "home-tab", "up");
  history.moved("home-tab", "app:a", "down");

  expect(history.replay("app:a", "down", everyItem)).toBeUndefined();
});

test("Left and Right are not recorded", () => {
  const history = createMoveHistory();
  history.moved("app:a", "app:b", "right");

  expect(history.replay("app:b", "left", everyItem)).toBeUndefined();
  expect(history.replay("app:b", "up", everyItem)).toBeUndefined();
});

test("no move back is offered to an item that is gone", () => {
  const history = createMoveHistory();
  history.moved("app:a", "continue:b", "down");

  expect(history.replay("continue:b", "up", (key) => key !== "app:a")).toBeUndefined();
});

test("only the last moves are kept", () => {
  const history = createMoveHistory(2);
  history.moved("app:a", "continue:b", "down");
  history.moved("continue:b", "input:c", "down");
  history.moved("input:c", "input:d", "down");
  history.moved("input:d", "input:c", "up", history.replay("input:d", "up", everyItem));
  history.moved("input:c", "continue:b", "up", history.replay("input:c", "up", everyItem));

  expect(history.replay("continue:b", "up", everyItem)).toBeUndefined();
});

type Box = readonly [left: number, top: number, width: number, height: number];

type Blocks = Readonly<Record<string, Readonly<Record<string, Box>>>>;

const page = (blocks: Blocks) => {
  const root = document.createElement("div");
  const nodes = new Map<string, HTMLElement>();
  for (const [name, items] of Object.entries(blocks)) {
    const block = document.createElement("div");
    block.setAttribute("data-layout-block", name);
    root.append(block);
    for (const [key, [left, top, width, height]] of Object.entries(items)) {
      const node = document.createElement("div");
      const geometry = {
        offsetLeft: left,
        offsetTop: top,
        offsetWidth: width,
        offsetHeight: height,
        offsetParent: root,
      };
      for (const [property, value] of Object.entries(geometry)) {
        Object.defineProperty(node, property, { value });
      }
      block.append(node);
      nodes.set(key, node);
    }
  }
  return { nodes, root };
};

const diptych = () =>
  page({
    continue: { "continue:one": [600, 100, 250, 300], "continue:two": [880, 100, 250, 300] },
    apps: { "app:one": [600, 440, 200, 200], "app:two": [830, 440, 200, 200] },
    inputs: { "input:one": [60, 440, 250, 80], "input:two": [330, 440, 250, 80], "input:three": [60, 540, 250, 80] },
  });

test.each([
  { from: "continue:one", direction: "down", to: "app:one" },
  { from: "continue:two", direction: "down", to: "app:two" },
  { from: "app:two", direction: "up", to: "continue:two" },
  { from: "app:one", direction: "left", to: "input:two" },
  { from: "input:two", direction: "right", to: "app:one" },
  { from: "input:one", direction: "down", to: "input:three" },
  { from: "input:one", direction: "right", to: "input:two" },
] as const)("$direction from $from goes to $to", ({ from, direction, to }) => {
  const { nodes, root } = diptych();

  expect(nearestLayoutKey(nodes, root, from, direction, false)).toBe(to);
});

test.each([
  { from: "continue:one", direction: "up" },
  { from: "input:one", direction: "left" },
  { from: "input:three", direction: "down" },
  { from: "app:two", direction: "right" },
] as const)("$direction from $from has nowhere to go", ({ from, direction }) => {
  const { nodes, root } = diptych();

  expect(nearestLayoutKey(nodes, root, from, direction, false)).toBeUndefined();
});

test("an item that is not on the page has no neighbour", () => {
  const { nodes, root } = diptych();

  expect(nearestLayoutKey(nodes, root, "app:gone", "left", false)).toBeUndefined();
});

test("Down goes to the next band, even when an item of a lower band sits right below", () => {
  const { nodes, root } = page({
    top: { "top:item": [600, 0, 200, 100] },
    middle: { "middle:item": [100, 150, 200, 100] },
    bottom: { "bottom:item": [600, 300, 200, 100] },
  });

  expect(nearestLayoutKey(nodes, root, "top:item", "down", false)).toBe("middle:item");
  expect(nearestLayoutKey(nodes, root, "bottom:item", "up", false)).toBe("middle:item");
});
