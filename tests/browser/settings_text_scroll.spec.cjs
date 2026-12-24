const { expect, test } = require("@playwright/test");

test("the remote reaches the text below the last button in About", async ({ page }) => {
  await page.route("https://**/*", (route) => route.fulfill({ json: [] }));
  await page.route("http://127.0.0.1:47790/**", (route) => route.fulfill({ body: "{}" }));
  // Release notes make the page longer than the screen.
  await page.addInitScript(() => {
    const notes = Array.from({ length: 6 }, (_, index) => `Change ${index + 1}`);
    localStorage.setItem(
      "aerotizen.launcherUpdate.check",
      JSON.stringify({ latest: "99.0.0", notes, attemptedAt: Date.now() }),
    );
  });
  await page.goto("/");
  await page.locator("#gear").click();
  await page.locator('[data-key="section:about"]').click();
  const button = page.locator('[data-key="about:check-updates"]');
  const lastLine = page.getByText("Ideas, bug reports and TV test reports are always welcome.");
  await expect(button).toBeFocused();
  await expect(lastLine).not.toBeInViewport({ ratio: 1 });

  for (let press = 0; press < 5; press += 1) {
    await page.keyboard.press("ArrowDown");
  }
  await expect(lastLine).toBeInViewport({ ratio: 1 });
  await expect(button).toBeFocused();

  // Up scrolls back to the button before it moves on to the close button.
  await page.keyboard.press("ArrowUp");
  await expect(button).toBeFocused();
  for (let press = 0; press < 5; press += 1) {
    await page.keyboard.press("ArrowUp");
  }
  await expect(button).toBeInViewport({ ratio: 1 });
  await expect(page.locator('[data-key="settings-close"]')).toBeFocused();
});
