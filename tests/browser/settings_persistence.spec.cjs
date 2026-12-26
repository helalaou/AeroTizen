const { test, expect } = require("./launcher_fixture.cjs");
const { openCategory, closeSettings } = require("./drawer_helpers.cjs");

test("compiled preferences load, update through Settings, and retain an empty Home after reload", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.route("https://**/*", (route) => route.fulfill({ body: "{}" }));
  await page.route("http://127.0.0.1:47790/**", (route) => route.fulfill({ body: "{}" }));
  await page.addInitScript(() => {
    if (localStorage.getItem("aerotizen.settings.v1") !== null) return;
    localStorage.setItem(
      "aerotizen.settings.v1",
      JSON.stringify({
        home: ["demo0"],
        homeCardColumns: 5,
        background: "black",
        showWeather: false,
        tempUnit: "F",
        timeFormat: "24",
        inputNames: { "HDMI 1": "Console" },
      }),
    );
  });
  await page.goto("/");
  await expect(page).toHaveTitle("aerotizen");
  await expect(page.locator("#grid > [data-id]")).toHaveCount(1);
  await expect(page.locator("#grid")).toHaveAttribute("data-columns", "5");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("aerotizen.settings.v1")));
  expect(saved.home).toEqual(["demo0"]);
  expect(saved.inputNames).toEqual({ "HDMI 1": "Console" });
  expect(saved.tempUnit).toBe("F");
  expect(saved).not.toHaveProperty("homeInitialized");
  expect(saved).not.toHaveProperty("favorites");
  expect(saved).not.toHaveProperty("cardSize");

  await page.locator("#gear").click();
  await openCategory(page, "appearance");
  await page.locator('[data-key="home-card-columns:4"]').click();
  await closeSettings(page);
  await page.reload();
  await expect(page.locator("#grid")).toHaveAttribute("data-columns", "4");
  await page.locator("#gear").click();
  await openCategory(page, "apps");
  await page.locator('[data-key="app:demo0"]').click();
  await closeSettings(page);
  await page.reload();
  await expect(page.locator("#grid > [data-id]")).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("aerotizen.settings.v1")).home)).toEqual([]);
  expect(errors).toEqual([]);
});

test("the largest text size chosen by remote enlarges Settings and Home, stays in view and survives a reload", async ({
  page,
}) => {
  await page.route("https://**/*", (route) => route.fulfill({ body: "{}" }));
  await page.route("http://127.0.0.1:47790/**", (route) => route.fulfill({ body: "{}" }));
  await page.goto("/");
  const gear = page.locator("#gear > svg");
  const label = page.locator('[data-key="section:appearance"] strong');
  const largest = page.locator('[data-key="text-size:veryLarge"]');
  const pane = page.locator("[data-settings-drawer=scroll]");
  const height = async (locator) => (await locator.boundingBox()).height;
  await page.locator("#gear").click();
  const before = { gear: await height(gear), label: await height(label) };

  await test.step("the remote reaches the setting and the chosen size stays in view", async () => {
    await page.keyboard.press("ArrowRight");
    for (let press = 0; press < 6; press += 1) await page.keyboard.press("ArrowDown");
    await expect(page.locator('[data-key^="text-size:"][data-focused="true"]')).toHaveCount(1);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(largest).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(largest).toHaveAttribute("aria-pressed", "true");
    const [option, visible] = [await largest.boundingBox(), await pane.boundingBox()];
    expect(option.y).toBeGreaterThanOrEqual(visible.y);
    expect(option.y + option.height).toBeLessThanOrEqual(visible.y + visible.height);
  });

  await test.step("Settings and the Home header are larger before and after a reload", async () => {
    expect(await height(label)).toBeGreaterThan(before.label);
    expect(await height(gear)).toBeGreaterThan(before.gear);
    await closeSettings(page);
    await page.reload();
    await expect.poll(() => height(gear)).toBeGreaterThan(before.gear);
  });
});
