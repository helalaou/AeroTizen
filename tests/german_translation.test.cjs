const assert = require("node:assert/strict");
const { test } = require("node:test");

const { loadTypeScript } = require("./helpers/load_typescript.cjs");
const { catalogues, resolveLanguage } = loadTypeScript("launcher/src/shared/i18n/catalogues.ts");
const { createTranslations } = loadTypeScript("launcher/src/shared/i18n/createTranslations.ts");

test("German uses the shared catalogue, regional locale resolution and interpolation", () => {
  assert.equal(catalogues.de.name, "Deutsch");
  for (const locale of ["de-DE", "de-AT", "de-LI", "de_DE", "de"]) {
    assert.equal(resolveLanguage("auto", [locale]), "de", locale);
  }
  assert.equal(resolveLanguage("de", ["en-US"]), "de");
  assert.equal(resolveLanguage("fr", ["de-DE"]), "fr");
  const translations = createTranslations("de");
  assert.equal(translations.getSnapshot().t("common.samsungHome"), "Samsung Home");
  assert.equal(translations.getSnapshot().t("appearance.size"), "App-Größe");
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

test("Swiss TVs get Swiss Standard German built on the German catalogue", () => {
  assert.equal(catalogues["de-CH"].name, "Deutsch (Schweiz)");
  for (const locale of ["de-CH", "de_CH", "de-ch"]) {
    assert.equal(resolveLanguage("auto", [locale]), "de-CH", locale);
  }
  const translations = createTranslations("de-CH");
  assert.equal(translations.getSnapshot().t("appearance.size"), "App-Grösse");
  assert.equal(translations.getSnapshot().t("continue.showHeading"), "Überschrift «Weiterschauen» anzeigen");
  // Strings without spelling differences come straight from the German catalogue.
  assert.equal(translations.getSnapshot().t("home.continueWatching"), catalogues.de.messages["home.continueWatching"]);
});

test("German uses ß and „“ quotes, Swiss Standard German uses ss and «» quotes", () => {
  for (const [key, text] of Object.entries(catalogues.de.messages)) {
    assert.doesNotMatch(text, /[«»]/, `de: ${key}`);
  }
  for (const [key, text] of Object.entries(catalogues["de-CH"].messages)) {
    assert.doesNotMatch(text, /[ß„“]/, `de-CH: ${key}`);
  }
});
