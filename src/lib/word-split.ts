/**
 * Splits a word (or short phrase) into two lines at the most natural place.
 * Used only when a word is too long to fit on one line at a readable size.
 * Same file lives in mobile/src/lib/word-split.ts — keep them in sync.
 *
 * Preference order:
 *  1. Phrases: at the space closest to the middle ("helm / opzetten").
 *  2. The AI's syllables, if they spell the word exactly ("veilig·heids…").
 *  3. Dutch-ish rules: between consonants or before a consonant+vowel, with a
 *     bonus for compound joints like "…heids|schoenen" or "…|sch…".
 * A hyphen is added to the first line when a single word is split.
 */

const VOWEL = /[aeiouyàáâäèéêëìíîïòóôöùúûü]/i;
const isVowel = (c: string | undefined) => !!c && VOWEL.test(c);

export function splitWord(text: string, syllables?: string | null): [string] | [string, string] {
  const word = text.trim();
  if (word.length < 8) return [word];

  // 1. Phrases: break between words.
  if (word.includes(" ")) {
    const spaces = [...word].map((c, i) => (c === " " ? i : -1)).filter((i) => i > 0);
    const mid = word.length / 2;
    const at = spaces.reduce((best, i) => (Math.abs(i - mid) < Math.abs(best - mid) ? i : best), spaces[0]);
    return [word.slice(0, at), word.slice(at + 1)];
  }

  const lower = word.toLowerCase();
  const mid = word.length / 2;
  const candidates: { at: number; bonus: number }[] = [];

  // 2. Syllable boundaries, only when they spell the word exactly.
  const parts = syllables?.split(/\s*[·•|-]\s*/).filter(Boolean) ?? [];
  if (parts.length > 1 && parts.join("").toLowerCase() === lower) {
    let pos = 0;
    for (const part of parts.slice(0, -1)) {
      pos += part.length;
      candidates.push({ at: pos, bonus: 1 });
    }
  }

  // 3. Rule-based boundaries.
  for (let i = 3; i <= word.length - 3; i++) {
    const a = lower[i - 1];
    const b = lower[i];
    const left = lower.slice(0, i);
    // Compound joint after a linking "s": arbeids|ongeval, veiligheids|instructies.
    if (/(heids|eids|ings|tijds|aats|ers)$/.test(left) && !lower.startsWith("s", i)) {
      candidates.push({ at: i, bonus: 2.5 });
      continue;
    }
    const consonantPair = !isVowel(a) && !isVowel(b);
    const beforeCv = isVowel(a) && !isVowel(b) && isVowel(lower[i + 1]);
    if (!consonantPair && !beforeCv) continue;
    // Never split inside "ch", "ng", "sch" or doubled vowels' neighbours.
    if ((a === "c" && b === "h") || (a === "n" && b === "g") || (a === "s" && lower.slice(i, i + 2) === "ch")) continue;
    let bonus = 0;
    if (lower.startsWith("sch", i)) bonus += 2; // ...heids|schoenen, brand|scherm
    // Don't leave a linking "s" at the start of the second line: veiligheid|sinstructies.
    if (b === "s" && /(heid|eid|ing|tijd)$/.test(left) && !lower.startsWith("sch", i)) bonus -= 3;
    candidates.push({ at: i, bonus });
  }

  if (candidates.length === 0) return [word];
  const score = (c: { at: number; bonus: number }) => Math.abs(c.at - mid) - c.bonus;
  const best = candidates.reduce((x, y) => (score(y) < score(x) ? y : x));
  return [`${word.slice(0, best.at)}-`, word.slice(best.at)];
}
