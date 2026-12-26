const assert = require("node:assert/strict");
const { test } = require("node:test");

const { loadTypeScript } = require("./helpers/load_typescript.cjs");
const { FIXED_NAMES } = loadTypeScript("launcher/src/shared/fixedNames.ts");
const { catalogues, resolveLanguage } = loadTypeScript("launcher/src/shared/i18n/catalogues.ts");
const { createTranslations } = loadTypeScript("launcher/src/shared/i18n/createTranslations.ts");
const { messages: english } = catalogues.en;
const placeholders = (text) => [...text.matchAll(/\{\{\s*([^}, ]+)/g)].map((match) => match[1]).sort();
const dynamicPlaceholders = (text) => placeholders(text).filter((name) => !Object.hasOwn(FIXED_NAMES, name));
const fixedNamePattern = new RegExp(
  "\\b(?:" +
    Object.values(FIXED_NAMES)
      .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("|") +
    ")\\b",
  "i",
);

test("registered translations cover English message keys and preserve dynamic placeholders", () => {
  for (const [language, { messages }] of Object.entries(catalogues)) {
    assert.equal(Intl.getCanonicalLocales(language)[0], language, "use canonical catalogue tags");
    assert.deepEqual(Object.keys(messages).sort(), Object.keys(english).sort(), language);
    for (const [key, text] of Object.entries(messages)) {
      assert.ok(typeof text === "string" && text.trim(), `${language}: ${key} is empty`);
      assert.deepEqual(dynamicPlaceholders(text), dynamicPlaceholders(english[key]), `${language}: ${key}`);
    }
  }
});

test("all catalogues use shared fixed names and render without unresolved placeholders", () => {
  const translations = createTranslations("en");
  for (const [language, { messages }] of Object.entries(catalogues)) {
    translations.setLanguage(language);
    for (const [key, text] of Object.entries(messages)) {
      const literalText = text.replace(/\{\{[^}]+\}\}/g, "");
      assert.doesNotMatch(literalText, fixedNamePattern, `${language}: ${key} contains a fixed name`);
      const values = Object.fromEntries(dynamicPlaceholders(text).map((name) => [name, `<${name} & value>`]));
      const rendered = translations.getSnapshot().t(key, values);
      assert.doesNotMatch(rendered, /\{\{/, `${language}: ${key}`);
      for (const name of placeholders(text)) {
        assert.ok(rendered.includes(FIXED_NAMES[name] ?? values[name]), `${language}: ${key} lost ${name}`);
      }
    }
  }
});

test("fixed names work with caller values, language changes and the English fallback", () => {
  const translations = createTranslations("en");
  const version = "9.9.9 <test>";
  assert.equal(translations.getSnapshot().t("settings.about.title"), "About aerotizen");
  assert.equal(translations.getSnapshot().t("settings.about.heading"), "About");
  assert.equal(translations.getSnapshot().t("settings.about.installedVersion", { version }), `Version: ${version}`);
  assert.equal(translations.getSnapshot().t("handoff.watcherHttp", { status: 503 }), "HomeWatcher HTTP 503");
  assert.equal(translations.getSnapshot().t("network.signalUnavailable"), "Wi-Fi (signal unavailable)");

  translations.setLanguage("fr");
  assert.equal(translations.getSnapshot().t("common.samsungHome"), "Accueil Samsung");
  assert.equal(
    translations.getSnapshot().t("settings.about.installedVersion", { version }),
    `Version\u00a0: ${version}`,
  );

  translations.setLanguage("ar");
  assert.equal(translations.getSnapshot().t("common.samsungHome"), "واجهة Samsung الرئيسية");
  assert.equal(translations.getSnapshot().t("network.ethernet"), "إيثرنت");
  assert.equal(translations.getSnapshot().t("settings.bluetooth.title"), "بلوتوث");

  translations.setLanguage("und");
  assert.equal(translations.getSnapshot().t("settings.about.installedVersion", { version }), `Version: ${version}`);
});

test("Spanish for Spain uses a regional catalogue and Spain's terminology", () => {
  assert.equal(resolveLanguage("auto", ["es-ES"]), "es-ES");
  assert.equal(resolveLanguage("auto", ["es-GQ", "en-GB"]), "en-GB");
  assert.equal(resolveLanguage("es-ES", ["es-MX"]), "es-ES");

  const { t } = createTranslations("es-ES").getSnapshot();
  assert.equal(t("settings.bluetooth.kind.computer"), "Ordenador");
  assert.equal(t("inputs.liveTv"), "TV en directo");
  assert.equal(t("weather.title"), "El tiempo");
});

test("Latin American Spanish matches regional preferences and uses local terminology", () => {
  for (const locale of ["es-419", "es-MX", "es_AR", "es-US", "es-Latn-CO-u-hc-h23", "es-PR"]) {
    assert.equal(resolveLanguage("auto", [locale, "en"]), "es-419", locale);
  }
  assert.equal(resolveLanguage("es-419", ["es-ES"]), "es-419");

  const { t } = createTranslations("es-419").getSnapshot();
  assert.equal(t("settings.bluetooth.kind.computer"), "Computadora");
  assert.equal(t("inputs.liveTv"), "TV en vivo");
  assert.equal(t("weather.title"), "Clima");
});

test("Portuguese for Portugal stays separate from Brazil and covers the regions that follow it", () => {
  for (const locale of ["pt-PT", "pt_PT", "pt-AO", "pt-MZ", "pt-CV"]) {
    assert.equal(resolveLanguage("auto", [locale, "en"]), "pt-PT", locale);
  }
  assert.equal(resolveLanguage("auto", ["pt-BR", "pt-PT"]), "pt-BR");
  assert.equal(resolveLanguage("pt-PT", ["pt-BR"]), "pt-PT");

  const { t } = createTranslations("pt-PT").getSnapshot();
  assert.equal(t("common.settings"), "Definições");
  assert.equal(t("settings.bluetooth.kind.phone"), "Telemóvel");
  assert.equal(t("inputs.liveTv"), "TV em direto");
});
