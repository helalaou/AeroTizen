import ar from "./ar.json";
import de from "./de.json";
import deCH from "./de-CH.json";
import en from "./en.json";
import fr from "./fr.json";
import it from "./it.json";
import ptBR from "./pt-BR.json";
import ru from "./ru.json";

export type MessageKey = keyof typeof en;

const arabic = { name: "العربية", messages: ar, direction: "rtl" as const };
const german = { name: "Deutsch", messages: de };
// Swiss Standard German only overrides the strings that differ from German (ss instead of ß, «» quotes).
const swissStandardGerman = { name: "Deutsch (Schweiz)", messages: { ...de, ...deCH } };
const english = { name: "English", messages: en };
const french = { name: "Français", messages: fr };
const italian = { name: "Italiano", messages: it };
const brazilianPortuguese = { name: "Português (Brasil)", messages: ptBR };
const russian = { name: "Русский", messages: ru };

export const catalogues: Readonly<
  Record<string, { name: string; messages: Partial<Record<MessageKey, string>>; direction?: "rtl" }>
> = {
  ar: arabic,
  de: german,
  "de-CH": swissStandardGerman,
  en: english,
  fr: french,
  it: italian,
  "pt-BR": brazilianPortuguese,
  ru: russian,
};
export const fallbackLanguage = "en";

export const resolveLanguage = (preference: unknown, systemLanguages: readonly string[]) => {
  const requested =
    typeof preference === "string" && preference !== "auto" ? [preference, ...systemLanguages] : systemLanguages;
  const supported = Object.keys(catalogues);
  for (const locale of requested) {
    const parts = locale.replace(/_/g, "-").toLowerCase().split("-");
    while (parts.length > 0) {
      const tag = parts.join("-");
      const match = supported.find((language) => language.toLowerCase() === tag);
      if (match) {
        return match;
      }
      parts.pop();
    }
  }
  return fallbackLanguage;
};
