const assert = require("node:assert/strict");
const { test } = require("node:test");

const { loadTypeScript } = require("./helpers/load_typescript.cjs");
const { catalogues, resolveLanguage } = loadTypeScript("launcher/src/shared/i18n/catalogues.ts");
const { createTranslations } = loadTypeScript("launcher/src/shared/i18n/createTranslations.ts");

test("Swiss German is opt-in and never chosen automatically for Swiss TVs", () => {
  assert.equal(catalogues.gsw.name, "Schwiizerdütsch");
  // Swiss TVs report de-CH. Written Swiss communication uses Standard German, so de-CH must not
  // select the dialect catalogue; viewers choose Schwiizerdütsch in Settings → Language.
  for (const locale of ["de-CH", "de_CH", "de"]) {
    assert.notEqual(resolveLanguage("auto", [locale]), "gsw", locale);
  }
  assert.equal(resolveLanguage("gsw", ["de-CH"]), "gsw");
  assert.equal(resolveLanguage("auto", ["gsw-CH"]), "gsw");
  const translations = createTranslations("gsw");
  assert.equal(translations.getSnapshot().t("home.continueWatching"), "Wiiterluege");
  assert.equal(translations.getSnapshot().t("continue.episode", { season: 2, episode: 5 }), "Staffle 2, Folg 5");
  translations.setLanguage("en");
  assert.equal(translations.getSnapshot().t("home.continueWatching"), "Continue Watching");
});

test("Swiss German catalogue uses ss instead of sharp s", () => {
  for (const [key, text] of Object.entries(catalogues.gsw.messages)) {
    assert.doesNotMatch(text, /ß/, key);
  }
});
