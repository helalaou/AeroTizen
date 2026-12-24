const { test, expect } = require("./launcher_fixture.cjs");
const { openCategory } = require("./drawer_helpers.cjs");

const open = async (page, theme) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.route("https://**/*", (route) => route.fulfill({ json: {} }));
  await page.route("http://127.0.0.1:47790/**", (route) => route.fulfill({ body: "{}" }));
  await page.clock.setFixedTime(new Date("2026-12-23T10:20:00Z"));
  await page.addInitScript((theme) => {
    localStorage.setItem(
      "aerotizen.settings.v1",
      JSON.stringify({ language: "vi", background: "black", theme, performanceMode: true, showWeather: true }),
    );
    localStorage.setItem(
      "aerotizen.weather.v2",
      JSON.stringify({ temp: 12, code: 2, day: 1, at: Date.now(), unit: "C", source: "auto", city: "London" }),
    );
  }, theme);
  await page.goto("/");
  await page.waitForFunction(() => AeroTizen.apps.getSnapshot().ready);
};

for (const theme of ["gloss", "amethyst", "mint", "halo", "pop", "frost", "retro"]) {
  test(`${theme} draws Vietnamese without falling back to a system font`, async ({ page }) => {
    await open(page, theme);
    await page.evaluate(() => AeroTizen.settingsUi.open());
    const pane = '[data-section-pane="appearance"]';
    await openCategory(page, "appearance");
    await page.evaluate(() => document.fonts.ready.then(() => undefined));

    const cdp = await page.context().newCDPSession(page);
    await cdp.send("DOM.enable");
    await cdp.send("CSS.enable");
    const { root } = await cdp.send("DOM.getDocument", { depth: 0 });
    const { nodeIds } = await cdp.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector: `${pane} *` });
    const systemFonts = new Set();
    let bundledLetters = 0;
    for (const nodeId of nodeIds) {
      const { fonts } = await cdp.send("CSS.getPlatformFontsForNode", { nodeId });
      for (const { familyName, isCustomFont, glyphCount } of fonts) {
        if (isCustomFont) {
          bundledLetters += glyphCount;
        } else {
          systemFonts.add(familyName);
        }
      }
    }
    expect([...systemFonts]).toEqual([]);
    expect(bundledLetters).toBeGreaterThan(0);
  });
}

test("the Vietnamese date leaves room for the city in the header", async ({ page }) => {
  await open(page, "pop");
  await expect(page.locator("#date")).toHaveText(/ 23\/12$/);
  const city = page.locator("#weather > span");
  await expect(city).toHaveText("London");
  expect(await city.evaluate((element) => element.clientWidth / element.scrollWidth)).toBeGreaterThan(0.5);
});
