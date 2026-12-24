const { test, expect } = require("@playwright/test");
const { closeSettings, openCategory } = require("./drawer_helpers.cjs");

const PREVIEW_URL = "http://127.0.0.1:8172/";
const METAHUB = "https://images.metahub.space";
// Netflix, Stremio, Prime Video, Disney+ and Apple TV provide the programme fixtures for this journey.
const CINEMA_SOURCE_IDS = ["demo1", "demo2", "demo3", "demo6", "demo8"];
const STRANGER_THINGS = {
  id: "tt4574334",
  name: "Stranger Things",
  releaseInfo: "2016",
  background: METAHUB + "/background/medium/tt4574334/img",
  poster: METAHUB + "/poster/small/tt4574334/img",
};
const ROAD_HOUSE = {
  id: "tt3359350",
  name: "Road House",
  releaseInfo: "2024",
  background: METAHUB + "/background/medium/tt3359350/img",
  poster: METAHUB + "/poster/small/tt3359350/img",
};
const THE_EXPANSE = {
  id: "tt3230854",
  background: METAHUB + "/background/medium/tt3230854/img",
};
const CINEMETA_RESPONSES = {
  "/catalog/series/top/search=Stranger Things.json": { metas: [STRANGER_THINGS] },
  "/catalog/movie/top/search=Road House.json": {
    metas: [{ id: "tt0098206", name: "Road House", releaseInfo: "1989" }, ROAD_HOUSE],
  },
  "/meta/series/tt3230854.json": { meta: THE_EXPANSE },
};

test("Cinema switches layouts and follows remote focus across the Home rails", async ({ page }) => {
  const home = page.locator("[data-home]");
  const header = page.locator("[data-home-header]");
  const feature = page.locator("[data-cinema-feature]");
  const title = feature.locator("h1");
  const sourceName = feature.locator('[data-continue-part="source-name"]');
  const backdrop = page.locator('[data-cinema-backdrop][data-visible="true"]');
  const backing = page.locator("[data-cinema-backing]");
  const wallpaper = page.locator("[data-background-blob]").first();
  const programmes = page.locator("#continue-items > [data-key]");
  const apps = page.locator("#grid > [data-id]");
  const inputs = page.locator("#inputs [data-input-card]");
  const greeting = page.locator("[data-home-greeting]");
  const appearance = page.locator('[data-key="home-app-layout:grid"]');
  const expectDocked = async (card) => {
    await expect(card).toBeInViewport({ ratio: 0.95 });
    await expect
      .poll(() => card.evaluate((node) => document.documentElement.clientHeight - node.getBoundingClientRect().bottom))
      .toBeLessThan(64);
  };

  const expectCentredDetails = async () => {
    await expect
      .poll(() =>
        home.evaluate((node) => {
          const shortcuts = node.querySelector("[data-header-shortcuts]").getBoundingClientRect();
          const tabs = node.querySelector("[data-header-tabs]").getBoundingClientRect();
          const row = node.querySelector("#continue-section").getBoundingClientRect();
          const details = node.querySelector("[data-cinema-feature]").getBoundingClientRect();
          const above = details.top - Math.max(shortcuts.bottom, tabs.bottom);
          const below = row.top - details.bottom;
          return Math.max(Math.abs(above - below), -above, -below);
        }),
      )
      .toBeLessThan(2);
  };

  await page.route("https://api.github.com/repos/helalaou/aerotizen/releases?*", (route) =>
    route.fulfill({ json: [] }),
  );
  await page.route(METAHUB + "/**", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450"><rect width="800" height="450" fill="#284859"/></svg>',
    }),
  );
  await page.route("https://v3-cinemeta.strem.io/**", (route) => {
    const path = decodeURIComponent(new URL(route.request().url()).pathname);
    return route.fulfill({
      headers: { "Access-Control-Allow-Origin": "*" },
      json: CINEMETA_RESPONSES[path] ?? { metas: [] },
    });
  });
  await page.addInitScript((continueWatchingApps) => {
    const key = "aerotizen.settings.v1";
    if (!localStorage.getItem(key)) {
      localStorage.setItem(
        key,
        JSON.stringify({
          home: ["demo0", "demo1", "demo2", "demo3", "demo4", "demo5", "demo6", "demo7", "demo8"],
          homeCardColumns: 4,
          homeAppLayout: "grid",
          background: "aurora",
          continueWatchingApps,
        }),
      );
    }
  }, CINEMA_SOURCE_IDS);
  await page.goto(PREVIEW_URL);
  await expect(home).toHaveAttribute("data-layout", "standard");

  await test.step("Save Cinema and start on the docked Continue Watching rail", async () => {
    await page.locator("#gear").click();
    await openCategory(page, "appearance");
    await page.locator('[data-key="home-layout:cinema"]').click();
    await expect(appearance).toBeHidden();
    await closeSettings(page);
    await page.reload();
    await expect(home).toHaveAttribute("data-layout", "cinema");
    await expect(programmes.first()).toBeFocused();
    await expectDocked(programmes.first());
    await expect(apps.first()).not.toBeInViewport();
    await expect(inputs.first()).not.toBeInViewport();
    await expect(programmes.nth(4)).toBeInViewport();
    await expect(programmes.nth(4)).not.toBeInViewport({ ratio: 0.95 });

    await page.keyboard.press("ArrowUp");
    await expect(page.locator("#home-tab")).toBeFocused();
    const firstCard = await programmes.first().boundingBox();
    expect(firstCard.width / firstCard.height).toBeCloseTo(16 / 9);
  });

  await test.step("Size the apps from the app size setting", async () => {
    const appWidth = () => apps.first().evaluate((node) => node.getBoundingClientRect().width);
    const largeApps = await appWidth();
    await page.evaluate(() => AeroTizen.settings.update({ homeCardColumns: 6 }));
    await expect.poll(appWidth).toBeLessThan(largeApps);
    await page.evaluate(() => AeroTizen.settings.update({ homeCardColumns: 4 }));
    await expect.poll(appWidth).toBe(largeApps);
  });

  await test.step("Show focused programme details and fade between Cinemeta backdrops", async () => {
    await page.keyboard.press("ArrowDown");
    await expect(programmes.first()).toBeFocused();
    await expect(programmes.first().locator('[data-continue-part="title"]')).toHaveText("Stranger Things");
    await expect(programmes.first().locator('[data-continue-part="progress-fill"]')).toBeVisible();
    await expect(programmes.nth(1).locator('[data-continue-part="title"]')).toHaveText("Road House");
    await expect(programmes.nth(1).locator('[data-continue-part="progress-fill"]')).toHaveCount(0);
    await expect(programmes.first()).toHaveAccessibleName(/Stranger Things.*S1 E3/);
    await expect(title).toHaveText("Stranger Things");
    await expect(sourceName).toHaveText("Netflix");
    await expect(feature).toContainText("S1 E3");
    await expect(feature.locator('[data-continue-part="progress-fill"]')).toBeVisible();
    await expect
      .poll(() =>
        home.evaluate((node) => {
          const title = node.querySelector("[data-cinema-feature] h1");
          const row = node.querySelector("#continue-section");
          return Math.abs(title.getBoundingClientRect().left - row.getBoundingClientRect().left);
        }),
      )
      .toBeLessThan(1);
    await expectCentredDetails();
    await expect(backdrop).toHaveAttribute("src", STRANGER_THINGS.background);
    await expect(backdrop).toHaveCSS("opacity", "1");
    await expect(backing).toHaveCSS("background-color", "rgb(0, 0, 0)");
    await expect(backing).toHaveCSS("opacity", "1");
    await expect(wallpaper).toHaveCSS("animation-play-state", "paused");
    const artBounds = await backdrop.boundingBox();
    const homeBounds = await home.boundingBox();
    expect(artBounds.x).toBeCloseTo(homeBounds.x, 0);
    expect(artBounds.x + artBounds.width).toBeCloseTo(homeBounds.x + homeBounds.width, 0);
    expect(artBounds.width / artBounds.height).toBeCloseTo(16 / 9);

    await backdrop.evaluate((image) => {
      image.addEventListener(
        "transitionend",
        (event) => (image.ownerDocument.body.dataset.testFade = event.propertyName),
        { once: true },
      );
    });
    await page.keyboard.press("ArrowRight");
    await expect(title).toHaveText("Road House");
    await expect(backdrop).toHaveAttribute("src", ROAD_HOUSE.background);
    await expect(page.locator("body")).toHaveAttribute("data-test-fade", "opacity");
    await page.keyboard.press("ArrowRight");
    await expect(title).toHaveText("The Expanse");
    await expect(backdrop).toHaveAttribute("src", THE_EXPANSE.background);
    await page.keyboard.press("ArrowRight");
    await expect(title).toHaveText("The Lord of the Rings: The Rings of Power");
    const lines = await title.evaluate((node) => node.clientHeight / parseFloat(getComputedStyle(node).lineHeight));
    expect(Math.round(lines)).toBeGreaterThan(1);
    await expectCentredDetails();
  });

  await test.step("Turn to the home screen on Down and back to the same programme on Up", async () => {
    const headerPosition = await header.boundingBox();
    await page.keyboard.press("ArrowDown");
    const focusedApp = page.locator("#grid [data-focused=true]");
    await expect(focusedApp).toBeFocused();
    await expect(programmes.first()).not.toBeInViewport();
    await expect(greeting).toBeVisible();
    await expect(greeting).toHaveText(/^Good (morning|afternoon|evening)\.$/);
    await expect(focusedApp).toBeInViewport();
    await expect(inputs.first()).toBeInViewport();
    await expectDocked(inputs.first());
    expect(await header.boundingBox()).toEqual(headerPosition);
    await expect(feature).toBeHidden();
    await expect(backing).toHaveCSS("opacity", "0");
    await expect(wallpaper).toHaveCSS("animation-play-state", "running");
    await page.keyboard.press("ArrowDown");
    const focusedInput = page.locator("#inputs [data-focused=true]");
    await expect(focusedInput).toBeFocused();
    await expect(focusedInput).toBeInViewport();
    await expect(apps.first()).toBeInViewport();
    await page.keyboard.press("ArrowUp");
    await expect(focusedApp).toBeFocused();
    await page.keyboard.press("ArrowUp");
    const focusedProgramme = page.locator("#continue-items [data-focused=true]");
    await expect(focusedProgramme).toBeFocused();
    await expect(focusedProgramme.locator('[data-continue-part="title"]')).toHaveText(
      "The Lord of the Rings: The Rings of Power",
    );
    await expectDocked(focusedProgramme);
    await expect(apps.first()).not.toBeInViewport();
    await expect(greeting).not.toBeInViewport();
    await expect(backdrop).toBeVisible();
  });

  await test.step("Centre programme details with taller cards and an expanded header", async () => {
    await page.evaluate(() => AeroTizen.settings.update({ continueWatchingCoverArt: true }));
    await expect(page.locator("#continue-items")).toHaveAttribute("data-cover-art", "true");
    await expect(programmes.first().locator('[data-continue-part="image"]')).toHaveAttribute(
      "src",
      STRANGER_THINGS.poster,
    );
    await expect(programmes.first().locator('[data-continue-part="title"]')).toHaveCount(0);
    await expect(programmes.first().locator('[data-continue-part="progress-fill"]')).toBeVisible();
    await expectCentredDetails();

    await page.evaluate(() => AeroTizen.settings.update({ clockLayout: "custom", aeroClockStyle: "bold" }));
    await expect(header).toHaveAttribute("data-expanded", "true");
    await expectCentredDetails();

    await page.evaluate(() => AeroTizen.settings.update({ clockLayout: "classic", continueWatchingCoverArt: false }));
  });

  await test.step("Start with apps when Continue Watching is off or empty", async () => {
    await page.evaluate(() => AeroTizen.settings.update({ continueWatching: false }));
    await page.reload();
    await expect(programmes.first()).toBeHidden();
    await expect(apps.first()).toBeFocused();
    await expect(greeting).toBeVisible();
    await expect(inputs.first()).toBeInViewport();
    await expectDocked(inputs.first());

    await page.evaluate(() => AeroTizen.settings.update({ continueWatching: true, continueWatchingApps: [] }));
    await page.reload();
    await expect(programmes.first()).toBeHidden();
    await expect(apps.first()).toBeFocused();
    await expect(greeting).toBeVisible();
    await expect(inputs.first()).toBeInViewport();
    await expectDocked(inputs.first());
  });

  await test.step("Use All Apps and restore the saved Standard arrangement", async () => {
    await page.locator("#home-tab").click();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#apps-tab")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#grid")).toHaveAttribute("data-columns", "5");
    await page.locator("#gear").click();
    await openCategory(page, "appearance");
    await page.locator('[data-key="home-layout:standard"]').click();
    await expect(appearance).toHaveAttribute("aria-pressed", "true");
  });
});
