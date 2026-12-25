import ar from "./ar.json";
import de from "./de.json";
import deCH from "./de-CH.json";
import en from "./en.json";
import enGB from "./en-GB.json";
import es419 from "./es-419.json";
import esES from "./es-ES.json";
import fr from "./fr.json";
import gsw from "./gsw.json";
import he from "./he.json";
import hi from "./hi.json";
import id from "./id.json";
import it from "./it.json";
import ko from "./ko.json";
import ptBR from "./pt-BR.json";
import ptPT from "./pt-PT.json";
import ru from "./ru.json";
import tr from "./tr.json";
import vi from "./vi.json";
import zhCN from "./zh-CN.json";

export type MessageKey = keyof typeof en;

const arabic = { name: "العربية", messages: ar, direction: "rtl" as const };
const german = { name: "Deutsch", messages: de };
const swissStandardGerman = { name: "Deutsch (Schweiz)", messages: deCH };
const english = { name: "English (US)", messages: en };
const britishEnglish = { name: "English (UK)", messages: enGB };
const europeanSpanish = { name: "Español (España)", messages: esES };
const latinAmericanSpanish = { name: "Español (Latinoamérica)", messages: es419 };
const french = { name: "Français", messages: fr };
const swissGerman = { name: "Schwiizerdütsch", messages: gsw };
const hebrew = { name: "עברית", messages: he, direction: "rtl" as const };
const hindi = { name: "हिन्दी", messages: hi };
const indonesian = { name: "Bahasa Indonesia", messages: id };
const italian = { name: "Italiano", messages: it };
const korean = { name: "한국어", messages: ko };
const brazilianPortuguese = { name: "Português (Brasil)", messages: ptBR };
const europeanPortuguese = { name: "Português (Portugal)", messages: ptPT };
const russian = { name: "Русский", messages: ru };
const turkish = { name: "Türkçe", messages: tr };
const vietnamese = { name: "Tiếng Việt", messages: vi };
const simplifiedChinese = { name: "简体中文", messages: zhCN };

export const catalogues: Readonly<
  Record<string, { name: string; messages: Partial<Record<MessageKey, string>>; direction?: "rtl" }>
> = {
  ar: arabic,
  de: german,
  "de-CH": swissStandardGerman,
  en: english,
  "en-GB": britishEnglish,
  "es-ES": europeanSpanish,
  "es-419": latinAmericanSpanish,
  fr: french,
  gsw: swissGerman,
  he: hebrew,
  hi: hindi,
  id: indonesian,
  it: italian,
  ko: korean,
  "pt-BR": brazilianPortuguese,
  "pt-PT": europeanPortuguese,
  ru: russian,
  tr: turkish,
  vi: vietnamese,
  "zh-CN": simplifiedChinese,
};
export const fallbackLanguage = "en";

// English regions that spell the British way, with no catalogue of their own.
const britishSpellingRegions = ["en-au", "en-nz", "en-ie", "en-in", "en-za"];

// CLDR parent locales for es-419 in common/supplemental/supplementalData.xml.
const latinAmericanSpanishLocales = [
  "es-ar",
  "es-bo",
  "es-br",
  "es-bz",
  "es-cl",
  "es-co",
  "es-cr",
  "es-cu",
  "es-do",
  "es-ec",
  "es-gt",
  "es-hn",
  "es-jp",
  "es-mx",
  "es-ni",
  "es-pa",
  "es-pe",
  "es-pr",
  "es-py",
  "es-sv",
  "es-us",
  "es-uy",
  "es-ve",
];

// CLDR parent locales for pt-PT in the same file.
const europeanPortugueseLocales = [
  "pt-ao",
  "pt-ch",
  "pt-cv",
  "pt-fr",
  "pt-gq",
  "pt-gw",
  "pt-lu",
  "pt-mo",
  "pt-mz",
  "pt-st",
  "pt-tl",
];

export const resolveLanguage = (preference: unknown, systemLanguages: readonly string[]) => {
  const requested =
    typeof preference === "string" && preference !== "auto" ? [preference, ...systemLanguages] : systemLanguages;
  const supported = Object.keys(catalogues);
  for (const locale of requested) {
    const normalizedLocale = locale.replace(/_/g, "-").toLowerCase();
    const parts = normalizedLocale.replace(/^es-latn-/, "es-").split("-");
    while (parts.length > 0) {
      const tag = parts.join("-");
      // Older systems still report Hebrew under its former code, "iw".
      const current = tag === "iw" ? "he" : tag;
      const match = supported.find((language) => language.toLowerCase() === current);
      if (match) {
        return match;
      }
      if (britishSpellingRegions.includes(tag)) {
        return "en-GB";
      }
      if (latinAmericanSpanishLocales.includes(tag)) {
        return "es-419";
      }
      if (europeanPortugueseLocales.includes(tag)) {
        return "pt-PT";
      }
      parts.pop();
    }
  }
  return fallbackLanguage;
};
