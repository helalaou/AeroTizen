const assert = require("node:assert/strict");
const { test } = require("node:test");

const { loadTypeScript } = require("./helpers/load_typescript.cjs");
const { catalogues, resolveLanguage } = loadTypeScript("launcher/src/shared/i18n/catalogues.ts");
const { createTranslations } = loadTypeScript("launcher/src/shared/i18n/createTranslations.ts");

test("German uses the shared catalogue, regional locale resolution and interpolation", () => {
  assert.equal(catalogues.de.name, "Deutsch");
  for (const locale of ["de-DE", "de-CH", "de-AT", "de_CH", "de"]) {
    assert.equal(resolveLanguage("auto", [locale]), "de", locale);
  }
  assert.equal(resolveLanguage("de", ["en-US"]), "de");
  assert.equal(resolveLanguage("fr", ["de-CH"]), "fr");
  const translations = createTranslations("de");
  assert.equal(translations.getSnapshot().t("common.samsungHome"), "Samsung Home");
  assert.equal(
    translations.getSnapshot().t("weather.location", { location: "Luzern <Zentrum>" }),
    "Standort: Luzern <Zentrum>",
  );
  assert.equal(
    translations.getSnapshot().t("apps.openFailedDetail", { name: "My App", reason: "test" }),
    "My App konnte nicht geöffnet werden: test",
  );
  translations.setLanguage("en");
  assert.equal(translations.getSnapshot().t("common.settings"), "Settings");
});

test("German catalogue follows Swiss spelling without sharp s", () => {
  for (const [key, text] of Object.entries(catalogues.de.messages)) {
    assert.doesNotMatch(text, /ß/, key);
  }
});
