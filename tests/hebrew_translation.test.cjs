const assert = require("node:assert/strict");
const { test } = require("node:test");

const { loadTypeScript } = require("./helpers/load_typescript.cjs");
const { catalogues, resolveLanguage } = loadTypeScript("launcher/src/shared/i18n/catalogues.ts");
const { createTranslations } = loadTypeScript("launcher/src/shared/i18n/createTranslations.ts");

test("Hebrew resolves from current and former language codes", () => {
  assert.equal(catalogues.he.name, "עברית");
  for (const locale of ["he", "he-IL", "iw", "iw-IL", "iw_IL"]) {
    assert.equal(resolveLanguage("auto", [locale]), "he", locale);
  }
  assert.equal(resolveLanguage("he", ["en-US"]), "he");
  assert.equal(resolveLanguage("ar", ["he-IL"]), "ar");
});

test("Hebrew and Arabic read right to left, other languages left to right", () => {
  const translations = createTranslations("en");
  for (const language of Object.keys(catalogues)) {
    translations.setLanguage(language);
    assert.equal(translations.getSnapshot().rtl, language === "he" || language === "ar", language);
  }
});

test("Hebrew keeps placeholder values in translated phrases", () => {
  const { t } = createTranslations("he").getSnapshot();
  assert.equal(t("common.samsungHome"), "מסך הבית של Samsung");
  assert.equal(t("settings.bluetooth.title"), "בלוטות׳");
  assert.equal(t("apps.openFailedDetail", { name: "My App", reason: "test" }), "לא ניתן היה לפתוח את My App: test");
});

test("right-to-left weather text keeps signs and units on the correct side", () => {
  for (const { direction, messages } of Object.values(catalogues)) {
    if (direction === "rtl") {
      assert.match(messages["home.dayWeather"], /\u200e\{\{low\}\}.*\u200e\{\{high\}\}/);
      assert.match(messages["weather.celsius"], /^\u200e°C/);
      assert.match(messages["weather.fahrenheit"], /^\u200e°F/);
    }
  }
});
