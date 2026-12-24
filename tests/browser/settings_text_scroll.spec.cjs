const { expect, test } = require("@playwright/test");

test("the remote reaches the text below the last button in About", async ({ page }) => {
  await page.route("https://**/*", (route) => route.fulfill({ json: [] }));
  await page.route("http://127.0.0.1:47790/**", (route) => route.fulfill({ body: "{}" }));
  await page.goto("/");
  await page.locator("#gear").click();
  await page.locator('[data-key="section:about"]').click();
  const button = page.locator('[data-key="about:check-updates"]');
  const lastLine = page.getByText("Ideas, bug reports and TV test reports are always welcome.");
  await expect(button).toBeFocused();
  await expect(lastLine).not.toBeInViewport({ ratio: 1 });

  await page.keyboard.press("ArrowDown");
  await expect(lastLine).toBeInViewport({ ratio: 1 });
  await expect(button).toBeFocused();

  await page.keyboard.press("ArrowUp");
  await expect(button).toBeInViewport({ ratio: 1 });
  await expect(button).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(page.locator('[data-key="settings-close"]')).toBeFocused();
});
