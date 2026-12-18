/**
 * One key per spoken text: case, spacing and closing punctuation don't change how it sounds,
 * so "Reachtruck." and "reachtruck" share one clip. The phone (mobile/src/lib/speech.ts) uses the same rules.
 */
export function audioKey(text: string) {
  return text
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!?…]+$/u, "")
    .trim()
    .toLowerCase();
}
