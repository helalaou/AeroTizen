const { test } = require("node:test");
const assert = require("node:assert/strict");
const { loadTypeScript } = require("./helpers/load_typescript.cjs");
const { createNavigation } = loadTypeScript("launcher/src/shared/navigation/createNavigation.ts");

const element = (top, left, height = 50) => ({
  offsetParent: {},
  offsetTop: top,
  offsetLeft: left,
  offsetHeight: height,
});

test("navigation publishes a focus key and follows registered visual rows without writing DOM", () => {
  const a = element(0, 0),
    b = element(0, 100),
    c = element(100, 0),
    d = element(200, 0);
  let reads = 0;
  Object.defineProperty(a, "offsetTop", {
    get() {
      reads++;
      return 0;
    },
  });
  const scrolled = [],
    states = [];
  const nav = createNavigation((node) => scrolled.push(node));
  // Registration order differs from visual order (for example async results).
  for (const [key, node] of [
    ["d", d],
    ["b", b],
    ["a", a],
    ["c", c],
  ])
    nav.register(key, node);
  const unsubscribe = nav.subscribe(() => states.push(nav.getSnapshot()));
  nav.reset("b");
  assert.equal(nav.focus(), b);
  assert.equal(nav.getSnapshot(), "b");
  nav.move("down");
  assert.equal(nav.current(), c);
  nav.move("down");
  nav.move("down");
  assert.equal(nav.current(), d);
  nav.move("right");
  nav.move("left");
  assert.equal(nav.current(), d);
  assert.equal(reads, 1, "arrows use cached geometry");
  assert.deepEqual(states, ["b", "c", "d"], "unchanged focus does not publish");
  d.offsetTop = -100;
  nav.invalidate();
  assert.equal(nav.focus(), d, "selection survives a row change");
  nav.select("b");
  nav.focus();
  assert.equal(nav.current(), b);
  b.offsetParent = null;
  nav.invalidate();
  assert.equal(nav.focus(), a, "hidden controls leave navigation");
  nav.clear();
  assert.equal(nav.getSnapshot(), undefined);
  for (const key of ["a", "b", "c", "d"]) nav.register(key, null);
  assert.equal(nav.focus(), undefined);
  nav.move("up");
  nav.move("down");
  assert.equal(nav.current(), undefined);
  assert.ok(scrolled.length > 0);
  const focusCalls = scrolled.length;
  nav.select("pointer");
  assert.equal(nav.getSnapshot(), "pointer", "pointer selection publishes focus styling");
  assert.equal(scrolled.length, focusCalls, "selection does not request browser focus or scrolling");
  unsubscribe();
});

test("navigation groups vertically centred controls of different heights in left-to-right order", () => {
  const first = element(0, 0),
    speed = element(101, 0, 62),
    preview = element(100, 900, 64),
    next = element(200, 0);
  const nav = createNavigation(() => {});
  for (const [key, node] of [
    ["first", first],
    ["preview", preview],
    ["speed", speed],
    ["next", next],
  ])
    nav.register(key, node);
  nav.reset("first");
  nav.focus();
  nav.move("down");
  assert.equal(nav.current(), speed);
  nav.move("right");
  assert.equal(nav.current(), preview);
  nav.move("down");
  assert.equal(nav.current(), next);
  nav.move("up");
  assert.equal(nav.current(), speed);
});

test("vertical navigation follows aligned controls in rows with different lengths", () => {
  const nav = createNavigation(() => {});
  for (const [key, top, left] of [
    ["frost", 0, 0],
    ["gloss", 0, 100],
    ["amethyst", 0, 200],
    ["mint", 100, 100],
    ["halo", 100, 200],
    ["single", 200, 200],
  ]) {
    nav.register(key, element(top, left));
  }

  for (const [from, direction, expected] of [
    ["gloss", "down", "mint"],
    ["amethyst", "down", "halo"],
    ["mint", "up", "gloss"],
    ["halo", "up", "amethyst"],
    ["frost", "down", "mint"],
    ["mint", "down", "single"],
    ["single", "up", "halo"],
    ["gloss", "up", "gloss"],
    ["single", "down", "single"],
    ["mint", "right", "halo"],
    ["halo", "left", "mint"],
  ]) {
    nav.select(from);
    nav.move(direction);
    assert.equal(nav.getSnapshot(), expected, `${from} -> ${direction}`);
  }
});

test("a pane measured while scrolled keeps its rows below the controls outside it", () => {
  const scope = { contains: () => true };
  const header = { scrollTop: 0, parentElement: scope };
  const pane = { scrollTop: 300, parentElement: scope };
  // Positions on the screen: the first row has scrolled away and the second is level with Close.
  const onScreen = (parentElement, top, left) => ({
    ...element(top, left),
    parentElement,
    getBoundingClientRect: () => ({ top, left }),
  });
  const nav = createNavigation(() => {});
  nav.setScope(scope);
  nav.register("close", onScreen(header, 40, 900));
  nav.register("first", onScreen(pane, -60, 0));
  nav.register("second", onScreen(pane, 40, 0));
  nav.register("third", onScreen(pane, 140, 0));
  nav.select("third");
  nav.move("up");
  nav.move("right");
  assert.equal(nav.getSnapshot(), "second");
  nav.move("up");
  assert.equal(nav.getSnapshot(), "first");
  nav.move("up");
  assert.equal(nav.getSnapshot(), "close");
});

test("category entry uses the first visible registered control inside its pane", () => {
  const close = element(0, 0),
    hidden = element(50, 0),
    second = element(200, 0),
    first = element(100, 0);
  hidden.offsetParent = null;
  const pane = { contains: (node) => [hidden, first, second].includes(node) };
  const nav = createNavigation(() => {});
  nav.register("close", close);
  nav.register("second", second);
  nav.register("hidden", hidden);
  nav.register("first", first);
  assert.equal(nav.firstKey(pane), "first", "the close button and hidden choices are excluded");
  nav.register("first", null);
  assert.equal(nav.firstKey(pane), "second", "removed controls do not retain category entry focus");
  nav.register("second", null);
  assert.equal(nav.firstKey(pane), undefined);
  assert.equal(nav.firstKey(), undefined);
});
