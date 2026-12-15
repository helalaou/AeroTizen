const { test, expect } = require("@playwright/test");
const { closeSettings, openCategory } = require("./drawer_helpers.cjs");

const PREVIEW_URL = "http://127.0.0.1:8172/";
const METAHUB = "https://images.metahub.space";
const STRANGER_THINGS = {
  id: "tt4574334",
  name: "Stranger Things",
  releaseInfo: "2016",
  background: METAHUB + "/background/medium/tt4574334/img",
};
const APPS_BOTTOM_TOLERANCE_PX = 32;
const DOCKED_ROWS_TOLERANCE_PX = 128;
const INPUTS_HEADING_TOLERANCE_PX = 8;

test("Lounge keeps the apps at the bottom of the first screen and moves the programme picture with the focus", async ({
  page,
}) => {
  const home = page.locator("[data-home]");
  const stage = page.locator("[data-programme-stage]");
  const backdrop = page.locator('[data-cinema-backdrop][data-visible="true"]');
  const programmes = page.locator("#continue-items > [data-key]");
  const apps = page.locator("#grid > [data-id]");
  const inputs = page.locator("#inputs [data-input-card]");
  const inputsSection = page.locator("#inputs-section");
  const focusedApp = page.locator("#grid [data-focused=true]");
  const focusedInput = page.locator("#inputs [data-focused=true]");
  const appearance = page.locator('[data-key="home-app-layout:grid"]');
  const pixelsBelowApps = () =>
    home.evaluate((node) => {
      const bottoms = [...node.querySelectorAll("#grid > [data-id]")].map(
        (tile) => tile.getBoundingClientRect().bottom,
      );
      return document.documentElement.clientHeight - Math.max(...bottoms);
    });
  const expectAppsAtBottom = async () => {
    await expect.poll(pixelsBelowApps).toBeGreaterThanOrEqual(0);
    await expect.poll(pixelsBelowApps).toBeLessThan(APPS_BOTTOM_TOLERANCE_PX);
  };
  const expectInputsBelowScreen = () =>
    expect
      .poll(() =>
        inputsSection.evaluate((node) => node.getBoundingClientRect().top - document.documentElement.clientHeight),
      )
      .toBeGreaterThanOrEqual(-INPUTS_HEADING_TOLERANCE_PX);

  await page.route("https://api.github.com/repos/helalaou/AeroTizen/releases?*", (route) =>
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
      json: path === "/catalog/series/top/search=Stranger Things.json" ? { metas: [STRANGER_THINGS] } : { metas: [] },
    });
  });
  await page.addInitScript(() => {
    const key = "aerotizen.settings.v1";
    if (!localStorage.getItem(key)) {
      localStorage.setItem(
        key,
        JSON.stringify({
          home: ["demo0", "demo1", "demo2", "demo3", "demo4", "demo5", "demo6", "demo7", "demo8"],
          homeCardColumns: 4,
          homeAppLayout: "grid",
          background: "aurora",
        }),
      );
    }
  });
  await page.goto(PREVIEW_URL);
  await expect(home).toHaveAttribute("data-layout", "standard");

  await test.step("Save Lounge, start on the apps and move up to the programme with its picture behind the page", async () => {
    await page.locator("#gear").click();
    await openCategory(page, "appearance");
    await page.locator('[data-key="home-layout:lounge"]').click();
    await expect(appearance).toBeHidden();
    await closeSettings(page);
    await page.reload();
    await expect(home).toHaveAttribute("data-layout", "lounge");
    await expect(focusedApp).toBeFocused();
    await expect(programmes.first()).toBeVisible();
    await expect(home).toHaveAttribute("data-backdrop", "false");
    await page.keyboard.press("ArrowUp");
    await expect(programmes.first()).toBeFocused();
    await expect(backdrop).toHaveAttribute("src", STRANGER_THINGS.background);
    await expect(home).toHaveAttribute("data-backdrop", "true");
    await expect(stage).toHaveAttribute("data-in-background", "true");
    await expect(stage).toContainText("Stranger Things");
    await expect(stage).toHaveCSS("background-image", "none");
    await expectAppsAtBottom();
    await expectInputsBelowScreen();
    await expect(inputs.first()).not.toBeInViewport();
    const programmeBounds = await programmes.first().boundingBox();
    const appBounds = await apps.first().boundingBox();
    expect(programmeBounds.y + programmeBounds.height).toBeLessThanOrEqual(appBounds.y);
  });

  await test.step("Bring the wallpaper back on the apps and reach the inputs", async () => {
    await page.keyboard.press("ArrowDown");
    await expect(focusedApp).toBeFocused();
    await expect(home).toHaveAttribute("data-backdrop", "false");
    await expect(backdrop).toHaveCount(0);
    await expect(apps.first()).toBeInViewport({ ratio: 0.95 });
    await expectInputsBelowScreen();
    await page.keyboard.press("ArrowDown");
    await expect(focusedInput).toBeFocused();
    await expect(focusedInput).toBeInViewport();
    await page.keyboard.press("ArrowUp");
    await expect(focusedApp).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(programmes.first()).toBeFocused();
    await expect(backdrop).toHaveAttribute("src", STRANGER_THINGS.background);
    await expectAppsAtBottom();
    await expectInputsBelowScreen();
  });

  await test.step("Keep the apps at the bottom with an expanded clock, which hides the stage", async () => {
    await page.evaluate(() => AeroTizen.settings.update({ clockLayout: "custom", aeroClockStyle: "vertical" }));
    await page.reload();
    await expect(page.locator("[data-home-header]")).toHaveAttribute("data-expanded", "true");
    await expect(programmes.first()).toBeVisible();
    await page.keyboard.press("ArrowUp");
    await expect(programmes.first()).toBeFocused();
    await expect(stage).toBeHidden();
    await expectAppsAtBottom();
    await expectInputsBelowScreen();
    await page.evaluate(() => AeroTizen.settings.update({ clockLayout: "classic" }));
  });

  await test.step("Keep the picture in the stage when the artwork in the background is off", async () => {
    await page.locator("#gear").click();
    await openCategory(page, "apps");
    await page.locator('[data-key="continue-watching-backdrop"]').click();
    await closeSettings(page);
    await page.reload();
    await expect(programmes.first()).toBeVisible();
    await page.keyboard.press("ArrowUp");
    await expect(programmes.first()).toBeFocused();
    await expect(stage).toHaveAttribute("data-in-background", "false");
    await expect(stage.locator('img[data-visible="true"]')).toHaveAttribute("src", STRANGER_THINGS.background);
    await expect(stage).toContainText("Stranger Things");
    await expect(backdrop).toHaveCount(0);
    await expect(home).toHaveAttribute("data-backdrop", "false");
    await expectAppsAtBottom();
  });

  await test.step("Put the apps and the inputs at the bottom when Continue Watching is off", async () => {
    await page.evaluate(() => AeroTizen.settings.update({ continueWatching: false }));
    await page.reload();
    await expect(programmes.first()).toBeHidden();
    await expect(stage).toHaveCount(0);
    await expect(apps.first()).toBeFocused();
    await expect(inputs.first()).toBeInViewport();
    const appBounds = await apps.first().boundingBox();
    const inputBounds = await inputs.first().boundingBox();
    expect(appBounds.y + appBounds.height).toBeLessThanOrEqual(inputBounds.y);
    const gapBelowInputs = await home.evaluate(
      (node, bottom) => document.documentElement.clientHeight - bottom,
      inputBounds.y + inputBounds.height,
    );
    expect(gapBelowInputs).toBeLessThan(DOCKED_ROWS_TOLERANCE_PX);
  });
});
