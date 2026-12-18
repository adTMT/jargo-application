import ExcelJS from "exceljs";

/**
 * Reads a list of Dutch words from what a company uploads:
 *  - Excel (.xlsx): first column, one word per row
 *  - CSV (.csv): first column
 *  - Text (.txt) or pasted text: one word per line (commas/semicolons also split)
 * A header row like "woord" or "Nederlands" is skipped automatically.
 */

const HEADER_WORDS = new Set(["woord", "woorden", "nederlands", "dutch", "word", "words", "term", "begrip"]);
export const MAX_WORDS_PER_UPLOAD = 300;

function clean(list: string[]) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const word = raw.replace(/^["'\s]+|["'\s]+$/g, "").replace(/\s+/g, " ");
    if (!word || word.length > 60) continue;
    if (/^\d+([.,]\d+)?$/.test(word)) continue; // skip plain numbers
    const key = word.toLowerCase();
    if (HEADER_WORDS.has(key) || seen.has(key)) continue;
    seen.add(key);
    out.push(word);
  }
  return out.slice(0, MAX_WORDS_PER_UPLOAD);
}

export function parseText(text: string) {
  return clean(text.split(/[\n\r;,\t]+/));
}

function parseCsv(text: string) {
  const firstColumn = text
    .split(/\r?\n/)
    .map((line) => line.split(/[;,\t]/)[0] ?? "");
  return clean(firstColumn);
}

async function parseXlsx(buffer: ArrayBuffer) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) return [];
  const values: string[] = [];
  sheet.eachRow((row) => {
    const cell = row.getCell(1).value;
    if (cell == null) return;
    if (typeof cell === "object" && "richText" in cell) {
      values.push(cell.richText.map((r) => r.text).join(""));
    } else if (typeof cell === "object" && "text" in cell) {
      values.push(String(cell.text));
    } else {
      values.push(String(cell));
    }
  });
  return clean(values);
}

export async function parseWordFile(file: File) {
  const name = file.name.toLowerCase();
  if (name.endsWith(".xlsx")) return parseXlsx(await file.arrayBuffer());
  if (name.endsWith(".csv")) return parseCsv(await file.text());
  if (name.endsWith(".txt")) return parseText(await file.text());
  throw new Error("Dit bestandstype kennen we niet. Gebruik Excel (.xlsx), .csv of .txt.");
}
