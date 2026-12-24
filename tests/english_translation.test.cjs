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

const usSpelling =
  /\b(colou?rs?|favou?rites?|gray|grey|programs?|programmes?|recogni[sz]ed|customi[sz]ation|optimi[sz]e)\b/gi;
const british = {
  color: "colour",
  favorite: "favourite",
  gray: "grey",
  program: "programme",
  recognized: "recognised",
  customization: "customisation",
  optimize: "optimise",
};

const spellings = (text) => (text.match(usSpelling) || []).map((word) => word.toLowerCase().replace(/s$/, ""));

test("US English uses only American spelling", () => {
  for (const [key, text] of Object.entries(catalogues.en.messages)) {
    for (const word of spellings(text)) {
      assert.ok(word in british, `en: ${key} uses the British spelling "${word}"`);
    }
  }
});

test("British English uses only British spelling", () => {
  for (const [key, text] of Object.entries(catalogues["en-GB"].messages)) {
    for (const word of spellings(text)) {
      assert.ok(!(word in british), `en-GB: ${key} uses the American spelling "${word}"`);
    }
  }
});

test("British English says the same thing as US English, apart from spelling", () => {
  const american = Object.fromEntries(Object.entries(british).map(([us, uk]) => [uk, us]));
  const ukSpelling = new RegExp(Object.keys(american).join("|"), "g");
  const inUsSpelling = (text) => text.toLowerCase().replace(ukSpelling, (word) => american[word]);
  for (const [key, text] of Object.entries(catalogues.en.messages)) {
    assert.equal(inUsSpelling(catalogues["en-GB"].messages[key]), text.toLowerCase(), key);
  }
});
