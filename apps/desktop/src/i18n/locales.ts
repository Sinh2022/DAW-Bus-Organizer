import { LanguageCode } from "../types";

export interface LanguageMeta {
  code: LanguageCode;
  nativeName: string;
  englishName: string;
  dir: "ltr" | "rtl";
}

export const SUPPORTED_LANGUAGES: LanguageMeta[] = [
  { code: "en-US", nativeName: "English (US)", englishName: "English (US)", dir: "ltr" },
  { code: "vi-VN", nativeName: "Tiếng Việt", englishName: "Vietnamese", dir: "ltr" },
  { code: "zh-CN", nativeName: "简体中文", englishName: "Chinese (Simplified)", dir: "ltr" },
  { code: "zh-TW", nativeName: "繁體中文", englishName: "Chinese (Traditional)", dir: "ltr" },
  { code: "ja-JP", nativeName: "日本語", englishName: "Japanese", dir: "ltr" },
  { code: "ko-KR", nativeName: "한국어", englishName: "Korean", dir: "ltr" },
  { code: "es-ES", nativeName: "Español", englishName: "Spanish", dir: "ltr" },
  { code: "fr-FR", nativeName: "Français", englishName: "French", dir: "ltr" },
  { code: "de-DE", nativeName: "Deutsch", englishName: "German", dir: "ltr" },
  { code: "pt-BR", nativeName: "Português (Brasil)", englishName: "Portuguese (Brazil)", dir: "ltr" },
  { code: "pt-PT", nativeName: "Português (Portugal)", englishName: "Portuguese (Portugal)", dir: "ltr" },
  { code: "ru-RU", nativeName: "Русский", englishName: "Russian", dir: "ltr" },
  { code: "it-IT", nativeName: "Italiano", englishName: "Italian", dir: "ltr" },
  { code: "nl-NL", nativeName: "Nederlands", englishName: "Dutch", dir: "ltr" },
  { code: "pl-PL", nativeName: "Polski", englishName: "Polish", dir: "ltr" },
  { code: "tr-TR", nativeName: "Türkçe", englishName: "Turkish", dir: "ltr" },
  { code: "ar-SA", nativeName: "العربية", englishName: "Arabic", dir: "rtl" },
  { code: "hi-IN", nativeName: "हिन्दी", englishName: "Hindi", dir: "ltr" },
  { code: "th-TH", nativeName: "ไทย", englishName: "Thai", dir: "ltr" },
  { code: "id-ID", nativeName: "Bahasa Indonesia", englishName: "Indonesian", dir: "ltr" },
  { code: "ms-MY", nativeName: "Bahasa Melayu", englishName: "Malay", dir: "ltr" },
  { code: "fil-PH", nativeName: "Filipino", englishName: "Filipino", dir: "ltr" },
  { code: "uk-UA", nativeName: "Українська", englishName: "Ukrainian", dir: "ltr" },
  { code: "cs-CZ", nativeName: "Čeština", englishName: "Czech", dir: "ltr" },
  { code: "sv-SE", nativeName: "Svenska", englishName: "Swedish", dir: "ltr" },
  { code: "da-DK", nativeName: "Dansk", englishName: "Danish", dir: "ltr" },
  { code: "fi-FI", nativeName: "Suomi", englishName: "Finnish", dir: "ltr" },
  { code: "nb-NO", nativeName: "Norsk bokmål", englishName: "Norwegian Bokmål", dir: "ltr" },
  { code: "el-GR", nativeName: "Ελληνικά", englishName: "Greek", dir: "ltr" },
  { code: "he-IL", nativeName: "עברית", englishName: "Hebrew", dir: "rtl" },
  { code: "hu-HU", nativeName: "Magyar", englishName: "Hungarian", dir: "ltr" },
  { code: "ro-RO", nativeName: "Română", englishName: "Romanian", dir: "ltr" },
  { code: "sk-SK", nativeName: "Slovenčina", englishName: "Slovak", dir: "ltr" },
  { code: "bg-BG", nativeName: "Български", englishName: "Bulgarian", dir: "ltr" },
  { code: "hr-HR", nativeName: "Hrvatski", englishName: "Croatian", dir: "ltr" },
  { code: "fa-IR", nativeName: "فارسی", englishName: "Persian", dir: "rtl" },
];

const LANG_MAP = new Map<LanguageCode, LanguageMeta>(
  SUPPORTED_LANGUAGES.map((item) => [item.code, item])
);

export function isSupportedLanguage(code: unknown): code is LanguageCode {
  return typeof code === "string" && LANG_MAP.has(code as LanguageCode);
}

export function getLanguageMeta(code: LanguageCode): LanguageMeta {
  return LANG_MAP.get(code) ?? SUPPORTED_LANGUAGES[0];
}
