import type { Feature } from "./types";

// ─── Detection ───────────────────────────────────────────────────────────────

/**
 * Returns true when the selection looks like source code that is NOT yet
 * wrapped in a fenced code block.  Called on every selection change, so it
 * must stay well under 1 ms — no backtracking regexes, no allocation loops.
 */
function detectUnfencedCode(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length === 0) return false;
  if (trimmed.startsWith("```")) return false; // already fenced — no-op guard

  const hasKeyword =
    /\b(const|let|var|function|class|def|import|export|return|if|for|while|fn|pub|impl|use|package|func)\b/.test(
      trimmed
    );
  const hasMethodCall = /\w+\.\w+\(/.test(trimmed);
  const hasOperatorsWithIndent = /[{};]/.test(trimmed) && /^[ \t]{2,}\S/m.test(trimmed);

  return hasKeyword || hasMethodCall || hasOperatorsWithIndent;
}

// ─── Language tag ─────────────────────────────────────────────────────────────

/**
 * Heuristically guess the language tag for the fenced block opener (e.g. "ts",
 * "python", "rust").  Return "" to emit ``` with no specifier.
 *
 * TODO — implement your language detection below (5–10 lines).
 *
 * The function receives the raw selected text.  Consider:
 *   TypeScript / JS  →  `const`, `let`, `=>`, `interface`, `import … from`
 *   Python           →  `def `, `print(`, `elif`, `__init__`, `:#`
 *   Rust             →  `fn `, `let mut`, `impl`, `pub `, `use `, `::`
 *   Go               →  `func `, `fmt.`, `package `, `:=`
 *   Shell            →  lines that start with `$` or `#!/`
 *
 * Over-detecting is fine — the user can delete the tag.
 * Under-detecting just means a plain ``` block (still valid).
 */
function guessLanguage(text: string): string {
  if (/^(\$\s|#!\/)/m.test(text)) return "sh";
  if (/\b(fn |let mut |impl |pub |use )\b|::/.test(text)) return "rust";
  if (/\b(func |package |fmt\.)|:=/.test(text)) return "go";
  if (/\b(def |elif |__init__|print\()/.test(text) || /:\s*$/.test(text.trimEnd())) return "python";
  if (/\b(const|let|interface|import .+ from|=>)/.test(text)) return "ts";
  return "";
}

// ─── Transform ────────────────────────────────────────────────────────────────

function wrapInCodeFence(text: string): string {
  const lang = guessLanguage(text);
  // Trim trailing whitespace inside the fence for clean rendering
  return `\`\`\`${lang}\n${text.trimEnd()}\n\`\`\``;
}

// ─── Feature export ───────────────────────────────────────────────────────────

export const codeBlockFeature: Feature = {
  id: "code-block",
  label: "→ Code Block",
  detect: detectUnfencedCode,
  action: { kind: "replace", transform: wrapInCodeFence },
};