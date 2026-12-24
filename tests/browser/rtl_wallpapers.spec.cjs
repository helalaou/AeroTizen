const { test, expect } = require("./launcher_fixture.cjs");

const open = async (page, language, background, settings = {}) => {
  await page.route("https://**/*", (route) => route.fulfill({ json: {} }));
  await page.route("http://127.0.0.1:47790/**", (route) => route.fulfill({ body: "{}" }));
  await page.addInitScript((settings) => localStorage.setItem("aerotizen.settings.v1", JSON.stringify(settings)), {
    language,
    background,
    performanceMode: true,
    ...settings,
  });
  await page.goto("/");
  await page.waitForFunction(() => AeroTizen.apps.getSnapshot().ready);
};

for (const [language, background, mirrored] of [
  ["ar", "borealis", true],
  ["ar", "retrostripes", true],
  ["ar", "afterglow", false],
  ["en", "borealis", false],
]) {
  test(`${background} in ${language} is ${mirrored ? "mirrored" : "left as drawn"}`, async ({ page }) => {
    await open(page, language, background);
    await expect(page.locator("#bg")).toHaveCSS("transform", mirrored ? "matrix(-1, 0, 0, 1, 0, 0)" : "none");
  });
}

for (const clockLayout of ["classic", "custom"]) {
  test(`Arabic keeps a gap between the weather icon and temperature in the ${clockLayout} header`, async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem(
        "aerotizen.weather.v2",
        JSON.stringify({ temp: -5, code: 3, day: 1, at: Date.now(), unit: "C", source: "auto", city: "London" }),
      ),
    );
    await open(page, "ar", "black", { clockLayout, showWeather: true, tempUnit: "C" });
    const reading = page.locator("[data-weather-part] bdi:visible");
    await expect(reading).toHaveText("-5°");
    const icon = await page.locator("[data-weather-part] svg:visible").first().boundingBox();
    const number = await reading.boundingBox();
    expect(icon.x - (number.x + number.width)).toBeGreaterThanOrEqual(11);
  });
}
