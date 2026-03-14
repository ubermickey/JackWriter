import type { Feature } from "./types";

/**
 * Returns true when the selection contains headings (h1–h3) that lack
 * deliberate whitespace before or after them — a sign the text was pasted
 * or typed without typographic breathing room.
 *
 * Pure function, no regex backtracking, O(n) in line count.
 */
function detectDenseMarkdown(text: string): boolean {
  if (!text.includes("#")) return false;
  const lines = text.split("\n");
  for (let i = 0; i < lines.length - 1; i++) {
    const curr = lines[i].trim();
    const next = lines[i + 1].trim();
    // Heading followed immediately by non-empty content
    if (/^#{1,3} /.test(curr) && next.length > 0) return true;
    // Non-empty, non-heading line immediately before a heading
    if (curr.length > 0 && !/^#{1,3} /.test(curr) && /^#{1,3} /.test(next))
      return true;
  }
  return false;
}

/**
 * Normalises blank lines around headings so every section break reads as
 * deliberate silence rather than missing content.
 *
 * Policy (idempotent — safe to apply twice):
 *   h1       →  two blank lines before, one blank line after
 *   h2 / h3  →  one blank line before, one blank line after
 *
 * Existing stray blank lines adjacent to headings are drained before the
 * canonical count is inserted, keeping the transform idempotent.
 */
function spaceSections(text: string): string {
  const lines = text.split("\n");
  const out: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const t = line.trim();
    const isH1 = /^# /.test(t);
    const isSubHead = !isH1 && /^#{2,3} /.test(t);

    if (isH1 || isSubHead) {
      // Drain any trailing blank lines already buffered
      while (out.length > 0 && out[out.length - 1].trim() === "") out.pop();

      // TODO: emit the right number of blank lines before this heading.
      // h1 should feel like a chapter break; h2/h3 like a section pause.
      // Consider: isH1 ? ["", ""] : [""]
      out.push(...(isH1 ? ["", ""] : [""]));

      out.push(line);

      // TODO: decide whether to always emit one blank line after the heading,
      // or only when the very next source line is non-empty.
      // Hint: check lines[i + 1]?.trim() to avoid a trailing blank at EOF.
      if (i + 1 < lines.length && lines[i + 1].trim() !== "") {
        out.push("");
      }
    } else {
      out.push(line);
    }
  }

  return out.join("\n");
}

export const sectionSpacingFeature: Feature = {
  id: "section-spacing",
  label: "↕ Breathe",
  detect: detectDenseMarkdown,
  action: { kind: "replace", transform: spaceSections },
};