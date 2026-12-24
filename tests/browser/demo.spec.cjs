const { test, expect } = require("@playwright/test");
const { openCategory } = require("./drawer_helpers.cjs");
const DEMO_URL = "http://127.0.0.1:8174/demo/";
const HOME_APP_COUNT = 6;
const CONTINUE_WATCHING_COUNT = 9;
const CONTINUE_WATCHING_SOURCE_COUNT = 6;
const INPUT_CARD_COUNT = 4;
const GLASS_FOCUS_COLOUR = "rgb(237, 242, 255)";
const SETTINGS_KEY = "aerotizen.settings.v1";
test.beforeEach(async ({ page }) => {
  await page.route("https://api.github.com/repos/helalaou/AeroTizen/releases?*", (route) =>
    route.fulfill({ json: [] }),
  );
  // Keep automatic weather independent of the live geolocation service.
  for (const service of ["https://ipapi.co/json/", "https://get.geojs.io/v1/ip/geo.json", "https://ipwho.is/"]) {
    await page.route(service, (route) => route.fulfill({ json: {} }));
  }
  await page.route(/^https:\/\/(images\.metahub\.space|i\.ytimg\.com)\//, (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="9"/>',
    }),
  );
});
test("static demo loads its own sample data and assets from a project subpath", async ({ page }) => {
  const launcher = page.frameLocator("iframe");
  const errors = [];
  const bridgeRequests = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("response", (response) => {
    if (response.url().startsWith(DEMO_URL) && !response.ok()) errors.push(response.url());
  });
  page.on("request", (request) => {
    if (new URL(request.url()).port === "47790") bridgeRequests.push(request.url());
  });
  await page.goto(DEMO_URL);
  await expect(page).toHaveTitle("AeroTizen");
  await expect(launcher.locator("#grid > [data-id]")).toHaveCount(HOME_APP_COUNT);
  await expect(launcher.locator("#continue-items > [data-key]")).toHaveCount(CONTINUE_WATCHING_COUNT);
  await expect(launcher.locator("#inputs [data-input-card]")).toHaveCount(INPUT_CARD_COUNT);
  await expect(launcher.locator("vite-error-overlay")).toHaveCount(0);
  await expect(launcher.locator('script[src="js/launcher-ui.js"]')).toHaveCount(1);
  await expect(launcher.locator('script[src*="/src/"]')).toHaveCount(0);
  const styles = await page.request.get(DEMO_URL + "js/launcher-ui.css");
  await expect(styles).toBeOK();
  const css = await styles.text();
  expect(css).toMatch(/margin-inline-start:\s*var\(--home-side-padding\)/);
  expect(css).not.toContain("-webkit-margin-start");
  expect(css).not.toContain("-webkit-margin-end");
  await expect(launcher.locator("#grid > [data-id]").first()).toHaveAttribute("data-focused", "true");
  await page.keyboard.press("ArrowRight");
  await expect(launcher.locator("#grid > [data-id]").nth(1)).toHaveAttribute("data-focused", "true");
  await page.keyboard.press("Enter");
  await expect(launcher.locator("#toast-root")).toContainText("Would open Netflix");
  const programme = launcher.locator("#continue-items > [data-key]").first();
  await expect(programme).toHaveAccessibleName(/Stranger Things.*S1 E3.*Netflix/);
  await expect(programme.locator('[data-continue-part="image"]')).toHaveAttribute(
    "src",
    "https://images.metahub.space/background/small/tt4574334/img",
  );
  await programme.click();
  await expect(programme).toHaveAttribute("data-focused", "true");
  await expect.poll(() => programme.evaluate((node) => getComputedStyle(node).boxShadow)).toContain(GLASS_FOCUS_COLOUR);
  await expect(programme.locator('[data-continue-part="progress-fill"]')).toHaveCSS(
    "background-color",
    GLASS_FOCUS_COLOUR,
  );
  await expect(launcher.locator("#toast-root")).toContainText("Would open Stranger Things");
  await launcher.locator("#samsung-home-shortcut").click();
  await expect(launcher.locator("#toast")).toHaveText("Would open Samsung Home");
  await launcher.locator("#gear").click();
  await expect(launcher.locator("#editor")).toBeVisible();
  await expect(launcher.locator("#toast")).toBeHidden();
  await launcher.locator("#escape").click();
  await expect(launcher.locator("#toast")).toHaveText("Would open Samsung Home");
  await test.step("Continue Watching settings load the demo source icons", async () => {
    await openCategory(launcher, "apps");
    const sourceCards = launcher.locator('[data-settings-card="source"]');
    await expect(sourceCards).toHaveCount(CONTINUE_WATCHING_SOURCE_COUNT);
    await expect(sourceCards.locator("[data-app-artwork]:visible")).toHaveCount(CONTINUE_WATCHING_SOURCE_COUNT);
    await page.keyboard.press("Escape");
  });
  await openCategory(launcher, "sources");
  await launcher.getByRole("button", { name: "Find input" }).click();
  await expect(launcher.locator("#toast")).toHaveText("HDMI 5 added to Home.");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(launcher.locator("#editor")).toBeHidden();
  const learnedInput = launcher.getByRole("button", { name: "HDMI 5", exact: true });
  await expect(learnedInput).toBeVisible();
  await learnedInput.click();
  await expect(launcher.locator("#toast")).toHaveText("Would switch to HDMI 5");
  expect(bridgeRequests).toEqual([]);
  expect(errors).toEqual([]);
});

test("a Pages demo preset reaches the launcher and preserves saved preferences", async ({ page }) => {
  const launcher = page.frameLocator("iframe");
  const saved = {
    theme: "frost",
    homeLayout: "standard",
    continueWatching: false,
    showWeather: false,
  };
  await page.goto(DEMO_URL);
  await expect(launcher.locator("#grid")).toBeVisible();
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [SETTINGS_KEY, JSON.stringify(saved)]);

  await test.step("open the preset from the Pages URL", async () => {
    await page.goto(
      DEMO_URL +
        "?theme=halo&layout=cinema&coverArt=1&continueWatching=1&continueWatchingHeading=0&continueWatchingApps=netflix,youtube",
    );
    await expect(launcher.locator("body")).toHaveAttribute("data-theme", "halo");
    await expect(launcher.locator("[data-home]")).toHaveAttribute("data-layout", "cinema");
    const row = launcher.locator("#continue-items");
    await expect(row).toHaveAttribute("data-cover-art", "true");
    const programmes = row.locator("[data-key]");
    await expect(programmes).toHaveCount(3);
    await expect(programmes.first()).toHaveAccessibleName(/Stranger Things.*Netflix/);
    const youtubeVideos = row.getByRole("button", { name: /YouTube$/ });
    await expect(youtubeVideos).toHaveCount(2);
    await expect(youtubeVideos.first().locator('[data-continue-part="image"]')).toHaveAttribute(
      "src",
      "https://i.ytimg.com/vi/AFdQxkoKGJA/maxresdefault.jpg",
    );
  });

  await test.step("edit Settings for the visit and return to the saved preferences", async () => {
    await launcher.locator("#gear").click();
    await openCategory(launcher, "apps");
    await expect(launcher.getByRole("switch", { name: "Show Continue Watching heading" })).not.toBeChecked();
    const toggle = launcher.getByRole("switch", { name: "Continue Watching", exact: true });
    await expect(toggle).toBeChecked();
    await toggle.click();
    await expect(toggle).not.toBeChecked();
    expect(await page.evaluate((key) => localStorage.getItem(key), SETTINGS_KEY)).toBe(JSON.stringify(saved));

    await page.goto(DEMO_URL);
    await expect(launcher.locator("body")).toHaveAttribute("data-theme", "frost");
    await expect(launcher.locator("[data-home]")).toHaveAttribute("data-layout", "standard");
    await expect(launcher.locator("#continue-section")).toBeHidden();
  });
});
