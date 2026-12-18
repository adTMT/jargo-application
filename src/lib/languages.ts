/** Languages workers can pick. `name` is in Dutch for the dashboard, `native` for the worker. */
export const LANGUAGES = [
  { code: "ar", name: "Arabisch", native: "العربية", rtl: true },
  { code: "so", name: "Somalisch", native: "Soomaali" },
  { code: "tr", name: "Turks", native: "Türkçe" },
  { code: "en", name: "Engels", native: "English" },
  { code: "fr", name: "Frans", native: "Français" },
  { code: "pl", name: "Pools", native: "Polski" },
  { code: "ro", name: "Roemeens", native: "Română" },
  { code: "bg", name: "Bulgaars", native: "Български" },
  { code: "uk", name: "Oekraïens", native: "Українська" },
  { code: "ru", name: "Russisch", native: "Русский" },
  { code: "es", name: "Spaans", native: "Español" },
  { code: "pt", name: "Portugees", native: "Português" },
  { code: "ti", name: "Tigrinya", native: "ትግርኛ" },
  { code: "am", name: "Amhaars", native: "አማርኛ" },
  { code: "fa", name: "Perzisch (Farsi)", native: "فارسی", rtl: true },
  { code: "ps", name: "Pasjtoe", native: "پښتو", rtl: true },
  { code: "ku", name: "Koerdisch", native: "Kurdî" },
  {
    code: "rif",
    name: "Riffijns (Tarifit)",
    native: "Tarifit",
    ai: "Tarifit (Riffian Berber, the Amazigh language of the Rif region in northern Morocco, as spoken by Riffian communities in Belgium and the Netherlands). Write it in Latin script the way Riffian speakers type it, e.g. 'aryaz' (man), 'aman' (water). Do NOT use Central Atlas Tamazight, Kabyle or Tachelhit words.",
  },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]["code"];

export const LANGUAGE_CODES = LANGUAGES.map((l) => l.code) as [LanguageCode, ...LanguageCode[]];

export function languageName(code: string) {
  return LANGUAGES.find((l) => l.code === code)?.name ?? code;
}

/** How we describe a language to the AI: precise, so it picks the right variety. */
export function languageForAi(code: string) {
  const info = LANGUAGES.find((l) => l.code === code);
  if (!info) return code;
  return "ai" in info ? info.ai : info.name;
}

export function languageInfo(code: string) {
  return LANGUAGES.find((l) => l.code === code);
}
