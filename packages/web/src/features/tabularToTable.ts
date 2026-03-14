import type { Feature } from "./types";

/**
 * Returns true when the selection looks like tab- or comma-separated tabular data.
 *
 * Rules (in order):
 *  1. Bail immediately if any `|` is present — the text likely already is a Markdown table.
 *  2. Need at least 2 non-empty lines.
 *  3. Prefer tab delimiter; fall back to comma.
 *  4. Every line must have the same number of columns (≥ 2).
 *  5. For comma-delimited text, require either ≥ 3 columns OR ≥ 3 rows to avoid
 *     treating ordinary prose ("Hello, World\nGoodbye, World") as data.
 *
 * Pure synchronous O(n · cols) — safe to run on every selection change.
 */
function detectTabularData(text: string): boolean {
  if (text.includes("|")) return false; // already a markdown table

  const lines = text.split("\n").filter((l) => l.trim().length > 0);
  if (lines.length < 2) return false;

  const delimiter = lines[0].includes("\t") ? "\t" : ",";
  const firstCols = lines[0].split(delimiter).length;

  if (firstCols < 2) return false;

  // Comma is common in prose — require ≥3 cols OR ≥3 rows to cut false positives.
  if (delimiter === "," && firstCols < 3 && lines.length < 3) return false;

  return lines.every((l) => l.split(delimiter).length === firstCols);
}

/**
 * Converts tab- or comma-separated lines into a GitHub-Flavored Markdown table.
 *   • First line → header row
 *   • Remaining lines → data rows
 *   • Cell content is trimmed
 */
function transformToMarkdownTable(text: string): string {
  const lines = text.split("\n").filter((l) => l.trim().length > 0);
  const delimiter = lines[0].includes("\t") ? "\t" : ",";
  const rows = lines.map((l) => l.split(delimiter).map((c) => c.trim()));

  const [header, ...dataRows] = rows;
  const divider = header.map(() => "---");

  return [
    `| ${header.join(" | ")} |`,
    `| ${divider.join(" | ")} |`,
    ...dataRows.map((row) => `| ${row.join(" | ")} |`),
  ].join("\n");
}

export const tabularToTableFeature: Feature = {
  id: "tabular-to-table",
  label: "→ Table",
  detect: detectTabularData,
  action: { kind: "replace", transform: transformToMarkdownTable },
};
