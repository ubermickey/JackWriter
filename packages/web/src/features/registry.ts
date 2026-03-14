import { AsciiImageModal } from "../ui/AsciiImageModal";
import { detectAsciiChart } from "../utils/asciiDetector";
import { codeBlockFeature } from "./codeBlock";
import { sectionSpacingFeature } from "./sectionSpacing";
import { tabularToTableFeature } from "./tabularToTable";
import type { Feature } from "./types";

// ─── "→ List" helpers ────────────────────────────────────────────────────────

/**
 * Returns true when the selected text spans multiple meaningful lines
 * and at least one of those lines is not already a "- …" bullet.
 * Called on every selection change — keep it fast (no regex backtracking).
 */
function detectMultiLine(text: string): boolean {
  const nonEmpty = text.split("\n").filter((l) => l.trim().length > 0);
  if (nonEmpty.length < 2) return false;
  // Hide the pill when every non-empty line is already a bullet (no-op guard)
  return !nonEmpty.every((l) => /^\s*- /.test(l));
}

/**
 * Converts each line of `text` into a "- item" bullet.
 * Empty lines are preserved as-is (enables visual paragraph breaks in lists).
 * Lines that already start with "- " are left untouched to avoid double-prefixing.
 */
function transformToList(text: string): string {
  return text
    .split("\n")
    .map((line) => {
      if (line.trim().length === 0) return line;   // preserve blank lines
      if (/^\s*- /.test(line)) return line;         // already a bullet — skip
      return `- ${line}`;
    })
    .join("\n");
}

// ─── Registry ────────────────────────────────────────────────────────────────

export const FEATURES: Feature[] = [
  {
    id: "ascii-to-image",
    label: "ASCII → Image",
    detect: detectAsciiChart,
    action: { kind: "modal", component: AsciiImageModal },
  },
  {
    id: "lines-to-list",
    label: "→ List",
    detect: detectMultiLine,
    action: { kind: "replace", transform: transformToList },
  },
  codeBlockFeature,
  sectionSpacingFeature,
  tabularToTableFeature,
];