const BLOCK = /[█▀▄░▒▓]/;
const BOX = /[┌┐└┘─│├┤┬┴┼╔╗╚╝═║╠╣╦╩╬]/;
const TABLE_ROW = /^\s*[|+][^|\n]+[|+]\s*$/;
const TABLE_SEP = /^\s*[|+][-=+|]+[|+]\s*$/;
const BAR_CHART = /^\S[^\n]*\s{2,}[=#\-*█]+\s*\d*\s*$/;

export function detectAsciiChart(text: string): boolean {
  if (!text || text.trim().length === 0) return false;
  const lines = text.split("\n").filter((l) => l.trim().length > 0);
  if (lines.length < 2) return false;

  let matches = 0;
  for (const line of lines) {
    if (
      BLOCK.test(line) ||
      BOX.test(line) ||
      TABLE_ROW.test(line) ||
      TABLE_SEP.test(line) ||
      BAR_CHART.test(line)
    ) {
      matches++;
    }
  }
  return matches >= Math.min(2, lines.length);
}
