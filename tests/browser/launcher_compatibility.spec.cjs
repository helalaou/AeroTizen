const { test, expect } = require("./launcher_fixture.cjs");

test("the packaged launcher starts, moves focus and checks for updates without selected newer APIs", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.route("https://**/*", (route) => route.fulfill({ body: "{}" }));
  await page.route("http://127.0.0.1:47790/**", (route) => route.fulfill({ body: "{}" }));
  await page.route("https://api.github.com/repos/helalaou/aerotizen/releases?*", (route) =>
    route.fulfill({ json: [] }),
  );
  await page.addInitScript(() => {
    // Chrome 63 lacks these APIs. Leave the supported platform features available.
    for (const [object, names] of [
      [window, ["AbortController", "ResizeObserver", "queueMicrotask", "structuredClone"]],
      [Array.prototype, ["at", "flat", "flatMap"]],
      [Element.prototype, ["replaceChildren", "toggleAttribute"]],
      [Intl, ["ListFormat", "Locale", "RelativeTimeFormat"]],
      [Object, ["fromEntries", "hasOwn"]],
      [Promise, ["allSettled"]],
      [String.prototype, ["replaceAll"]],
    ]) {
      for (const name of names) Reflect.deleteProperty(object, name);
    }
    const focus = HTMLElement.prototype.focus;
    HTMLElement.prototype.focus = function () {
      focus.call(this);
    };
    localStorage.setItem(
      "aerotizen.settings.v1",
      JSON.stringify({
        home: ["demo0", "demo1"],
        theme: "gloss",
        language: "en",
        background: "black",
        showWeather: false,
      }),
    );
  });

  await page.goto("/");
  const cards = page.locator("#grid > [data-id]");
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(cards.nth(1)).toBeFocused();

  await page.locator("#gear").click();
  await page.locator('[data-key="section:about"]').click();
  const about = page.locator('[data-section-pane="about"]');
  await about.getByRole("button", { name: "Check for updates" }).click();
  await expect(about.getByText("You have the latest version.")).toBeVisible();
  expect(errors).toEqual([]);
});

test("a launcher stored on the TV counts as started once it shows Home", async ({ page }) => {
  await page.route("https://**/*", (route) => route.fulfill({ json: [] }));
  await page.route("http://127.0.0.1:47790/**", (route) => route.fulfill({ body: "{}" }));
  await page.addInitScript(() => {
    localStorage.setItem(
      "aerotizen.storedLauncher",
      JSON.stringify({
        version: "3.9.0",
        page: location.href,
        pageFile: "wgt-private/launcher/3.9.0/index.html",
        installedAt: 1,
        installedVersion: "3.8.0",
        installedPage: location.origin + "/installed.html",
        failed: false,
        unconfirmedStarts: 1,
      }),
    );
  });

  await page.goto("/");
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("aerotizen.storedLauncher")));
  expect(stored).toMatchObject({ failed: false, unconfirmedStarts: 0 });
  await expect(page.locator("#grid")).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/");
});

test("Home opens on a TV that can't read its update storage", async ({ page }) => {
  await page.route("https://**/*", (route) => route.fulfill({ json: [] }));
  await page.route("http://127.0.0.1:47790/**", (route) => route.fulfill({ body: "{}" }));
  await page.addInitScript(() => {
    window.tizen = {
      get filesystem() {
        throw new Error("NotSupportedError");
      },
    };
  });

  await page.goto("/");
  await page.locator("#gear").click();
  await expect(page.locator('[data-key="section:about"]')).toBeVisible();
});

test("the first start after an update from the TV shows both versions once", async ({ page }) => {
  await page.route("https://**/*", (route) => route.fulfill({ json: [] }));
  await page.route("http://127.0.0.1:47790/**", (route) => route.fulfill({ body: "{}" }));
  await page.goto("/");
  await page.evaluate(() =>
    localStorage.setItem(
      "aerotizen.storedLauncher",
      JSON.stringify({
        version: "3.9.0",
        page: location.href,
        pageFile: "wgt-private/launcher/3.9.0/index.html",
        installedAt: 1,
        installedVersion: "3.8.0",
        installedPage: location.origin + "/installed.html",
        failed: false,
        unconfirmedStarts: 1,
        updatedFrom: "3.8.0",
      }),
    ),
  );

  const notice = page.getByRole("alertdialog");
  await page.reload();
  await expect(notice).toContainText("3.8.0");
  await expect(notice).toContainText("3.9.0");
  await page.reload();
  await expect(notice).toBeVisible();

  await page.keyboard.press("Enter");
  await expect(notice).toBeHidden();
  await page.reload();
  await expect(page.locator("#grid")).toBeVisible();
  await expect(notice).toBeHidden();
});

test("the packaged launcher refuses an update without a valid signature", async ({ page }) => {
  const release = "https://github.com/helalaou/aerotizen/releases/download/launcher-v99.0.0/";
  const manifest = { schema_version: 1, version: "99.0.0", min_installed_version: "3.8.0", sha256: "0".repeat(64) };
  const downloads = [];
  await page.route("https://**/*", (route) => route.fulfill({ json: [] }));
  await page.route("http://127.0.0.1:47790/**", (route) => route.fulfill({ body: "{}" }));
  await page.route(release + "*", (route) => {
    const name = route.request().url().slice(release.length);
    downloads.push(name);
    return route.fulfill({
      headers: { "Access-Control-Allow-Origin": "*" },
      body: name.endsWith(".sig") ? Buffer.alloc(64, 1) : JSON.stringify(manifest),
    });
  });
  await page.addInitScript(() => {
    const missing = () => {
      throw new Error("NotFoundError");
    };
    window.tizen = {
      application: { getAppInfo: () => ({ installDate: new Date(1) }) },
      filesystem: {
        deleteDirectory: missing,
        listDirectory: missing,
        openFile: missing,
        pathExists: () => false,
        toURI: (path) => (path === "wgt-package/index.html" ? location.href : missing()),
      },
    };
    localStorage.setItem(
      "aerotizen.launcherUpdate.check",
      JSON.stringify({ latest: "99.0.0", notes: [], attemptedAt: Date.now() }),
    );
  });

  await page.goto("/");
  await page.locator("#gear").click();
  await page.locator('[data-key="section:about"]').click();
  await page.locator('[data-key="about:install-update"]').click();
  await expect(page.locator('[data-update-install="failed"]')).toBeVisible();
  expect(downloads.sort()).toEqual(["launcher-release.json", "launcher-release.json.sig"]);
});
