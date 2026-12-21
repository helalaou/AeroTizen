const assert = require("node:assert/strict");
const { test } = require("node:test");

const { loadTypeScript } = require("./helpers/load_typescript.cjs");
const { catalogues, resolveLanguage } = loadTypeScript("launcher/src/shared/i18n/catalogues.ts");
const { createTranslations } = loadTypeScript("launcher/src/shared/i18n/createTranslations.ts");

test("US English is the default English and uses American spelling", () => {
  assert.equal(catalogues.en.name, "English (US)");
  for (const locale of ["en-US", "en_US", "en-CA", "en"]) {
    assert.equal(resolveLanguage("auto", [locale]), "en", locale);
  }
  const translations = createTranslations("en");
  assert.equal(translations.getSnapshot().t("wallpaper.colour"), "Color");
  assert.equal(translations.getSnapshot().t("scene.solid-grey"), "Gray");
});

test("British English has its own catalogue and covers Commonwealth regions", () => {
  assert.equal(catalogues["en-GB"].name, "English (UK)");
  for (const locale of ["en-GB", "en_GB", "en-gb", "en-AU", "en-NZ", "en-IE", "en-IN", "en-ZA"]) {
    assert.equal(resolveLanguage("auto", [locale]), "en-GB", locale);
  }
  assert.equal(resolveLanguage("en-GB", ["en-US"]), "en-GB");
  const translations = createTranslations("en-GB");
  assert.equal(translations.getSnapshot().t("wallpaper.colour"), "Colour");
  assert.equal(translations.getSnapshot().t("scene.solid-grey"), "Grey");
  assert.equal(translations.getSnapshot().t("settings.drawer.customisation"), "CUSTOMISATION");
  assert.equal(translations.getSnapshot().t("common.settings"), "Settings");
});
