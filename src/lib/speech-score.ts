/**
 * Decides whether what the worker said matches the sentence or word they had to say.
 *
 * Speech-to-text turns the recording into text; this compares that text with
 * the expected text. It is deliberately forgiving, for three reasons:
 *  - speech recognition makes small mistakes, especially with accents
 *  - workers are beginners: "close enough to be understood" is the goal
 *  - Dutch compounds may be heard as two words ("veiligheids schoenen")
 */

export type WordCheck = { word: string; ok: boolean };
export type SpeechScore = { passed: boolean; score: number; words: WordCheck[]; heardAnything: boolean };

/** Lower case, no accents, no punctuation, single spaces. */
export function normalizeText(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function distance(a: string, b: string) {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return prev[b.length];
}

/**
 * How a word sounds, roughly, for loan words that speech recognition writes the Dutch way:
 * "reachtruck" is heard as "rietstruck", "checklist" as "tsjeklist", "container" as "kontener".
 * Applied to both sides, so only spelling differences that sound alike disappear.
 */
function soundKey(word: string) {
  return word
    .replace(/tsch|tsj|tch|ch|ts/g, "s")
    .replace(/ea|ee|ie|ij|ei|y/g, "i")
    .replace(/oo|ou|oe|u/g, "u")
    .replace(/ck|c(?=[aou])|q/g, "k")
    .replace(/c/g, "s")
    .replace(/ph/g, "f")
    .replace(/(.)\1+/g, "$1");
}

/** Same word, allowing a small slip. Longer words may differ by more letters. */
function sameWord(expected: string, heard: string) {
  if (expected === heard) return true;
  // Long words that only differ in spelling, not in sound (mostly English loan words).
  if (expected.length >= 6 && closeEnough(soundKey(expected), soundKey(heard))) return true;
  return closeEnough(expected, heard);
}

function closeEnough(expected: string, heard: string) {
  if (expected === heard) return true;
  const longest = Math.max(expected.length, heard.length);
  // Short words must be exact ("helm" and "hem" are different words); long words may slip a little.
  const allowed = expected.length <= 4 ? 0 : expected.length <= 7 ? 1 : 2;
  return distance(expected, heard) <= allowed && distance(expected, heard) / longest <= 0.34;
}

export function scoreSpeech(expectedText: string, heardText: string): SpeechScore {
  const expected = normalizeText(expectedText).split(" ").filter(Boolean);
  const heard = normalizeText(heardText).split(" ").filter(Boolean);
  const originals = expectedText.replace(/[.,!?;:]+$/g, "").trim().split(/\s+/);
  if (expected.length === 0) return { passed: false, score: 0, words: [], heardAnything: false };
  if (heard.length === 0) {
    return { passed: false, score: 0, words: expected.map((_, i) => ({ word: originals[i] ?? expected[i], ok: false })), heardAnything: false };
  }

  // Walk through the expected words and find each one in what was heard, in order.
  const checks: WordCheck[] = [];
  let cursor = 0;
  let matched = 0;
  for (let i = 0; i < expected.length; i++) {
    const want = expected[i];
    let found = -1;
    let used = 1;
    // Look a little ahead (people add filler words) and let 1-3 heard words glue into one expected word.
    for (let start = cursor; start < Math.min(heard.length, cursor + 3) && found < 0; start++) {
      for (let span = 1; span <= 3 && start + span <= heard.length; span++) {
        if (sameWord(want, heard.slice(start, start + span).join(""))) {
          found = start;
          used = span;
          break;
        }
      }
    }
    // The other way round: one heard word that is two expected words glued together.
    if (found < 0 && i + 1 < expected.length && cursor < heard.length && sameWord(expected[i] + expected[i + 1], heard[cursor])) {
      checks.push({ word: originals[i] ?? want, ok: true }, { word: originals[i + 1] ?? expected[i + 1], ok: true });
      matched += 2;
      cursor += 1;
      i += 1;
      continue;
    }
    if (found >= 0) {
      matched++;
      cursor = found + used;
    }
    checks.push({ word: originals[i] ?? want, ok: found >= 0 });
  }

  const score = matched / expected.length;
  // One word: it has to be right. Up to four words: all of them. Longer sentences: one miss is fine.
  const passed = expected.length >= 5 ? matched >= expected.length - 1 : matched === expected.length;
  return { passed, score, words: checks, heardAnything: true };
}
