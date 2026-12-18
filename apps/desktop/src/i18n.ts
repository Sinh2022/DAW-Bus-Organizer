import { LanguageCode } from "./types";
import { EN_US_DICT, VI_VN_DICT } from "./i18n/dictBase";
import { ASIA_DICTS } from "./i18n/dictAsia";
import { EUROPE_DICTS } from "./i18n/dictEurope";
import { MENA_DICTS } from "./i18n/dictMena";
import {
  SUPPORTED_LANGUAGES,
  getLanguageMeta,
  isSupportedLanguage,
  type LanguageMeta,
} from "./i18n/locales";

export { SUPPORTED_LANGUAGES, getLanguageMeta, isSupportedLanguage };
export type { LanguageMeta };

const ALL_DICTS: Record<string, Record<string, string>> = {
  "en-US": EN_US_DICT,
  "vi-VN": VI_VN_DICT,
  ...ASIA_DICTS,
  ...EUROPE_DICTS,
  ...MENA_DICTS,
};

export function createT(lang: LanguageCode) {
  const dict = ALL_DICTS[lang] || EN_US_DICT;
  return (key: string, vars?: Record<string, string | number>): string => {
    let text = dict[key] ?? EN_US_DICT[key] ?? key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        text = text.replace(`{${k}}`, String(v));
      }
    }
    return text;
  };
}
