const { test, expect } = require("./launcher_fixture.cjs");

const open = async (page, language, background) => {
  await page.route("https://**/*", (route) => route.fulfill({ json: {} }));
  await page.route("http://127.0.0.1:47790/**", (route) => route.fulfill({ body: "{}" }));
  await page.addInitScript((settings) => localStorage.setItem("aerotizen.settings.v1", JSON.stringify(settings)), {
    language,
    background,
    performanceMode: true,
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
