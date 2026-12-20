const { test, expect } = require("@playwright/test");
const { closeSettings, openCategory } = require("./drawer_helpers.cjs");

const PREVIEW_URL = "http://127.0.0.1:8172/";
const METAHUB = "https://images.metahub.space";
const SCREEN_WIDTH = 1920;
const SIDE_PADDING = 64;
const ROW_SPACE = 48;
const MIDDLE_TOLERANCE = 2;

test("Diptych names what is in focus and moves by nearest item across its two columns", async ({ page }) => {
  const home = page.locator("[data-home]");
  const header = page.locator("[data-home-header]");
  const caption = page.locator("[data-focus-caption]");
  const programmes = page.locator("#continue-items > [data-key]");
  const apps = page.locator("#grid > [data-id]");
  const focusedProgramme = page.locator('#continue-items [data-focused="true"]');
  const focusedApp = page.locator('#grid [data-focused="true"]');
  const focusedInput = page.locator('[data-input-card][data-focused="true"]');
  const inputs = page.locator("[data-input-dock]");
  const inputCards = inputs.locator("[data-input-card]");
  const edges = async (locator) => {
    await locator.evaluate((node) => Promise.allSettled(node.getAnimations().map((animation) => animation.finished)));
    const box = await locator.boundingBox();
    return {
      left: Math.round(box.x),
      right: Math.round(box.x + box.width),
      top: Math.round(box.y),
      bottom: Math.round(box.y + box.height),
      middle: box.y + box.height / 2,
    };
  };
  const expectSameLine = (side, first, second) =>
    expect.poll(async () => (await edges(first))[side] - (await edges(second))[side]).toBe(0);
  const expectSameMiddle = (first, second) =>
    expect
      .poll(async () => Math.abs((await edges(first)).middle - (await edges(second)).middle))
      .toBeLessThanOrEqual(MIDDLE_TOLERANCE);

  await page.route("https://api.github.com/repos/helalaou/AeroTizen/releases?*", (route) =>
    route.fulfill({ json: [] }),
  );
  await page.route(METAHUB + "/**", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450"><rect width="800" height="450" fill="#284859"/></svg>',
    }),
  );
  await page.route("https://v3-cinemeta.strem.io/**", (route) =>
    route.fulfill({ headers: { "Access-Control-Allow-Origin": "*" }, json: { metas: [] } }),
  );
  await page.addInitScript(() => {
    const key = "aerotizen.settings.v1";
    if (!localStorage.getItem(key)) {
      localStorage.setItem(
        key,
        JSON.stringify({
          home: ["demo0", "demo1", "demo2", "demo3", "demo4"],
          homeCardColumns: 5,
          background: "aurora",
          showWeather: false,
        }),
      );
    }
  });
  await page.goto(PREVIEW_URL);
  await expect(home).toHaveAttribute("data-layout", "standard");

  await test.step("Save Diptych and start on the first programme, named in the caption", async () => {
    await page.locator("#gear").click();
    await openCategory(page, "appearance");
    await page.locator('[data-key="home-layout:diptych"]').click();
    await closeSettings(page);
    await page.reload();
    await expect(home).toHaveAttribute("data-layout", "diptych");
    await expect(programmes.first()).toBeFocused();
    await expect(caption).toContainText("Stranger Things");
    await expect(caption).toContainText("S1 E3 · Netflix");
    await expect(home).toHaveAttribute("data-backdrop", "true");
  });

  await test.step("Grow the programme in focus from the corner it shares with the apps", async () => {
    await expectSameLine("left", programmes.first(), apps.first());
    const focused = await edges(programmes.first());
    expect(focused.bottom).toBe((await edges(apps.first())).top - ROW_SPACE);
    expect(focused.left).toBeGreaterThan((await edges(inputs)).right);
    expect(focused.right).toBeLessThan((await edges(programmes.nth(1))).left);
  });

  await test.step("Stop the row with a programme in line with the apps, the last one inside the side padding", async () => {
    const last = (await programmes.count()) - 1;
    for (let index = 0; index < last; index += 1) {
      await page.keyboard.press("ArrowRight");
    }
    await expect(programmes.nth(last)).toBeFocused();
    await expect.poll(async () => (await edges(programmes.nth(last))).right).toBeLessThan(SCREEN_WIDTH - SIDE_PADDING);
    await expectSameLine("left", programmes.nth(last - 1), apps.first());
    for (let index = 0; index < last; index += 1) {
      await page.keyboard.press("ArrowLeft");
    }
    await expect(programmes.first()).toBeFocused();
  });

  await test.step("Name the app in focus and bring the wallpaper back", async () => {
    await page.keyboard.press("ArrowDown");
    await expect(focusedApp).toBeFocused();
    await expect(caption).toContainText("YouTube");
    await expect(home).toHaveAttribute("data-backdrop", "false");
  });

  await test.step("Reach the inputs beside the apps and come back along the same moves", async () => {
    const firstApp = await focusedApp.getAttribute("data-id");
    await page.keyboard.press("ArrowLeft");
    await expect(focusedInput).toBeFocused();
    await expect(caption).toContainText("Inputs");
    await expectSameLine("left", programmes.first(), apps.first());
    await page.keyboard.press("ArrowRight");
    await expect(focusedApp).toHaveAttribute("data-id", firstApp);
    await page.keyboard.press("ArrowUp");
    await expect(focusedProgramme).toBeFocused();
    await expect(caption).toContainText("Stranger Things");
  });

  await test.step("Line the inputs up with the caption and the apps in a theme without an input panel", async () => {
    const savedTheme = await page.evaluate(() => AeroTizen.settings.getSnapshot().theme);
    for (const theme of ["classic", "gloss"]) {
      await page.evaluate((id) => AeroTizen.settings.update({ theme: id }), theme);
      await expectSameLine("left", inputCards.first(), caption);
      await expectSameLine("bottom", inputCards.last(), apps.first());
    }
    await page.evaluate((id) => AeroTizen.settings.update({ theme: id }), savedTheme);
  });

  await test.step("Keep the names of the inputs on one line, with or without a port under them", async () => {
    const nameOf = (status) => inputs.locator(`[data-status="${status}"] [data-input-part="label"]`);
    await expectSameLine("top", nameOf("empty"), nameOf("connected"));
  });

  await test.step("Centre the text of an input on its icon, with its state on the line of its port", async () => {
    const partOf = (name) => inputs.locator(`[data-status="connected"] [data-input-part="${name}"]`);
    await expectSameMiddle(partOf("label"), partOf("icon"));
    await expectSameMiddle(partOf("status"), partOf("subtitle"));
  });

  await test.step("Bring a custom clock down into the page", async () => {
    await expect(page.locator("[data-page-clock]")).toHaveCount(0);
    await page.evaluate(() => AeroTizen.settings.update({ clockLayout: "custom", aeroClockStyle: "bold" }));
    await expect(page.locator("[data-page-clock]")).toBeVisible();
    await expect(header).toHaveAttribute("data-clock-in-page", "true");
    await expect(header.locator("> [data-header-status]")).toBeHidden();
    await page.evaluate(() => AeroTizen.settings.update({ clockLayout: "classic" }));
    await expect(header).toHaveAttribute("data-clock-in-page", "false");
  });

  await test.step("Line the programmes up with the inputs when Home has no apps", async () => {
    const homeApps = await page.evaluate(() => AeroTizen.settings.getSnapshot().home);
    for (const clockLayout of ["classic", "custom"]) {
      await page.evaluate((layout) => AeroTizen.settings.update({ home: [], clockLayout: layout }), clockLayout);
      await expect(apps).toHaveCount(0);
      await expectSameLine("bottom", programmes.first(), inputs);
    }
    await page.evaluate((ids) => AeroTizen.settings.update({ home: ids, clockLayout: "classic" }), homeApps);
    await expect(programmes.first()).toBeFocused();
  });

  await test.step("Mirror the input cards and the programmes in right to left", async () => {
    await page.evaluate(() => AeroTizen.settings.update({ language: "ar" }));
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    const input = page.locator('[data-input-card][data-status="recognized"]').first();
    const icon = await input.locator('[data-input-part="icon"]').boundingBox();
    const state = await input.locator('[data-input-part="status"]').boundingBox();
    expect(state.x + state.width).toBeLessThan(icon.x);
    await expectSameLine("right", programmes.first(), apps.first());
    expect((await edges(programmes.first())).left).toBeGreaterThan((await edges(programmes.nth(1))).right);
    await page.evaluate(() => AeroTizen.settings.update({ language: "en" }));
  });

  await test.step("Start on the first app when Continue Watching is off", async () => {
    await page.evaluate(() => AeroTizen.settings.update({ continueWatching: false }));
    await page.reload();
    await expect(programmes).toHaveCount(0);
    await expect(apps.first()).toBeFocused();
    await expect(caption).toContainText("YouTube");
  });
});
