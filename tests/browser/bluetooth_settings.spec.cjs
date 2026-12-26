const { test, expect } = require("./launcher_fixture.cjs");
const arabic = require("../../launcher/src/shared/i18n/ar.json");
const english = require("../../launcher/src/shared/i18n/en.json");
const hebrew = require("../../launcher/src/shared/i18n/he.json");

// Loading both languages at the same moment can overwhelm the test server.
test.describe.configure({ mode: "default" });

for (const { locale, messages, back, forward } of [
  { locale: "en-US", messages: english, back: "ArrowLeft", forward: "ArrowRight" },
  { locale: "ar", messages: arabic, back: "ArrowRight", forward: "ArrowLeft" },
  { locale: "he-IL", messages: hebrew, back: "ArrowRight", forward: "ArrowLeft" },
]) {
  test.describe(locale, () => {
    test.use({ locale });

    test("the remote reaches Reset name and Remove on a renamed device", async ({ page }, testInfo) => {
      await page.route("https://**/*", (route) => route.fulfill({ json: {} }));
      await page.route("http://127.0.0.1:47790/**", (route) => route.fulfill({ body: "{}" }));
      await page.goto("/");
      await page.getByRole("button", { name: messages["common.settings"], exact: true }).click();
      const category = page.locator('[data-key="section:bluetooth"]');
      await category.click();

      // Renaming can re-sort the list, so follow the device by address.
      const address = await page.locator("[data-bluetooth-device]").first().getAttribute("data-bluetooth-device");
      const row = page.locator(`[data-bluetooth-device="${address}"]`);
      await row.getByRole("button").first().click();
      await row.locator("input").fill("Player one");
      await row.locator("input").press("Enter");

      const buttons = row.locator("#bluetooth-device-buttons").getByRole("button");
      await expect(buttons).toHaveCount(2);
      const [reset, remove] = [buttons.first(), buttons.last()];
      await remove.focus();
      await page.keyboard.press(back);
      await expect(reset).toBeFocused();
      await page.keyboard.press(forward);
      await expect(remove).toBeFocused();
      await page.screenshot({ path: testInfo.outputPath("manage.png") });
      await page.keyboard.press(back);
      await page.keyboard.press(back);
      await expect(category).toBeFocused();
    });
  });
}
