/**
 * jackwriterTheme.ts
 *
 * WYSIWYG Japanese-night CodeMirror 6 theme.
 *
 * Key UX decisions:
 *   • Prose font (Georgia/serif) replaces monospace — writing feel, not code feel
 *   • Heading font-size hierarchy inline: H1=1.9em, H2=1.45em, H3=1.15em
 *   • Syntax hide plugin: replaces `#`, `**`, `_`, `~~` with hairline spans
 *     on any line the cursor isn't on — Obsidian-style Live Preview
 *   • Ink-wash dark background covers every pixel (body bg set in index.html)
 *   • Top/bottom vignette via pseudo-element for depth (set on .cm-scroller)
 */
import { EditorView, ViewPlugin, Decoration, ViewUpdate, WidgetType } from "@codemirror/view";
import type { DecorationSet, PluginValue } from "@codemirror/view";
import type { Extension } from "@codemirror/state";
import { RangeSetBuilder } from "@codemirror/state";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { syntaxTree } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";

// ── Palette ──────────────────────────────────────────────────────────────────

const p = {
  bg:     "#0c0b12",
  bgSel:  "rgba(42,32,64,0.85)",
  bgLine: "#0f0e1b",
  fg:     "#ddd5c4",
  muted:  "#3a3555",
  accent: "#c87b8a",
  blue:   "#9bafd4",
  border: "#1d1b28",
  h1:     "#ede5d3",
  h2:     "#ccbfd8",
  h3:     "#a89ec0",
  bold:   "#f0e8d8",
  ital:   "#d4c8b8",
  code:   "#c87b8a",
  meta:   "#2a2640",
  quote:  "#3d3852",
};

// ── Base theme ────────────────────────────────────────────────────────────────

export const jwTheme = EditorView.theme(
  {
    "&": {
      color: p.fg,
      backgroundColor: p.bg,
      height: "100%",
    },
    "&.cm-focused": {
      outline: "none",
    },
    ".cm-scroller": {
      // Prose font — writing feel not code feel; fall through to Georgia (universal)
      fontFamily: "'iA Writer Quattro', 'Spectral', 'Merriweather', Georgia, serif",
      fontSize: "15px",
      lineHeight: "1.9",
      overflowX: "hidden",
      // Ink-wash depth: soft radial pool of light at center, darker at edges (yugen)
      background: `radial-gradient(ellipse 72% 60% at 50% 35%, #191627 0%, ${p.bg} 100%)`,
    },
    // Centered prose column
    ".cm-content": {
      padding: "var(--jw-editor-v-padding, 64px) 0",
      caretColor: p.accent,
      maxWidth: "var(--jw-editor-max-width, 680px)",
      margin: "0 auto",
    },
    ".cm-line": {
      padding: "0 var(--jw-editor-h-padding, 48px)",
    },
    ".cm-cursor, .cm-dropCursor": {
      borderLeftColor: p.accent,
      borderLeftWidth: "2px",
      borderLeftStyle: "solid",
    },
    "&.cm-focused .cm-cursor": {
      borderLeftColor: p.accent,
    },
    "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection": {
      backgroundColor: p.bgSel,
    },
    ".cm-activeLine": {
      backgroundColor: p.bgLine,
    },
    ".cm-gutters": {
      backgroundColor: p.bg,
      border: "none",
      color: p.muted,
    },
    // Heading LINE classes (line-level: background/border only)
    ".jw-h1-line": { paddingTop: "0.5em", paddingBottom: "0.1em" },
    ".jw-h2-line": { paddingTop: "0.4em" },
    ".jw-h3-line": { paddingTop: "0.25em" },
    // Heading MARK classes (span-level: font-size/weight DOES work on marks)
    ".jw-h1-mark": {
      fontSize: "2.0em",
      fontWeight: "700",
      letterSpacing: "-0.025em",
      lineHeight: "1.2",
      color: p.h1,
      display: "inline-block",
    },
    ".jw-h2-mark": {
      fontSize: "1.5em",
      fontWeight: "600",
      letterSpacing: "-0.01em",
      lineHeight: "1.3",
      color: p.h2,
      display: "inline-block",
    },
    ".jw-h3-mark": {
      fontSize: "1.2em",
      fontWeight: "600",
      lineHeight: "1.4",
      color: p.h3,
      display: "inline-block",
    },
    ".cm-tooltip": {
      backgroundColor: "#16141f",
      border: `1px solid ${p.border}`,
      borderRadius: "8px",
      color: p.fg,
      boxShadow: "0 8px 24px rgba(0,0,0,0.5)",
    },
    ".cm-searchMatch": {
      backgroundColor: "rgba(200,123,138,0.18)",
      outline: "1px solid rgba(200,123,138,0.35)",
      borderRadius: "2px",
    },
    ".cm-searchMatch.cm-searchMatch-selected": {
      backgroundColor: "rgba(200,123,138,0.32)",
    },
    ".cm-panels": {
      backgroundColor: "#12101b",
      borderTop: `1px solid ${p.border}`,
      color: p.fg,
    },
    // Code block line visual container (added by WysiwygPlugin)
    ".jw-code-line": {
      backgroundColor: "#100e1c",
      fontFamily: "'JetBrains Mono', 'Fira Mono', monospace",
      fontSize: "0.88em",
      lineHeight: "1.65",
      borderLeft: `2px solid ${p.accent}`,
    },
    // Syntax chrome dimmed on non-cursor lines — nearly invisible
    ".jw-syntax-mark": {
      opacity: "0.12",
      fontSize: "0.7em",
    },
    ".cm-panels input, .cm-panels button": {
      backgroundColor: "#1a1825",
      border: `1px solid ${p.border}`,
      color: p.fg,
      borderRadius: "4px",
      padding: "2px 8px",
    },
    ".cm-button": {
      backgroundImage: "none",
      backgroundColor: "#1a1825",
      border: `1px solid ${p.border}`,
      color: p.fg,
      borderRadius: "4px",
    },
  },
  { dark: true },
);

// ── Syntax highlight ──────────────────────────────────────────────────────────

export const jwHighlight = syntaxHighlighting(
  HighlightStyle.define([
    // Headings — colour only; font-size/weight comes from .jw-h*-line line classes
    { tag: t.heading1, color: p.h1 },
    { tag: t.heading2, color: p.h2 },
    { tag: t.heading3, color: p.h3 },

    // Inline emphasis
    { tag: t.strong,        color: p.bold, fontWeight: "700" },
    { tag: t.emphasis,      color: p.ital, fontStyle: "italic" },
    { tag: t.strikethrough, color: p.muted, textDecoration: "line-through" },

    // Links
    { tag: t.link, color: p.blue },
    { tag: t.url,  color: p.blue, textDecoration: "underline" },

    // Code / strings
    { tag: t.monospace, color: p.code, fontFamily: "var(--jw-font-mono, 'JetBrains Mono', monospace)", fontSize: "0.88em" },
    { tag: t.string,    color: p.code },

    // Blockquote / comment
    { tag: t.quote,   color: p.quote, fontStyle: "italic" },
    { tag: t.comment, color: p.muted, fontStyle: "italic" },

    // Syntax chrome — very muted so prose breathes
    { tag: t.meta,                  color: p.meta },
    { tag: t.processingInstruction, color: p.meta },
    { tag: t.punctuation,           color: p.meta },
    { tag: t.operator,              color: p.meta },
    { tag: t.atom,                  color: p.blue },
    { tag: t.keyword,               color: p.accent },
  ]),
);

// ── WYSIWYG decoration plugin ─────────────────────────────────────────────────
// Adds .jw-h*-line classes to heading lines and dims syntax markers on
// any line where the cursor is NOT currently resting.

// ── Decoration instances ──────────────────────────────────────────────────────

// Line-level decorations (for background / padding)
const h1Line   = Decoration.line({ class: "jw-h1-line" });
const h2Line   = Decoration.line({ class: "jw-h2-line" });
const h3Line   = Decoration.line({ class: "jw-h3-line" });
const codeLine = Decoration.line({ class: "jw-code-line" });
// Mark-level: applied to the heading TEXT so font-size scales the actual characters
const h1Mark   = Decoration.mark({ class: "jw-h1-mark" });
const h2Mark   = Decoration.mark({ class: "jw-h2-mark" });
const h3Mark   = Decoration.mark({ class: "jw-h3-mark" });
// Fully hides a range (used for heading marks, code fence marks on non-cursor lines)
const hiddenReplace = Decoration.replace({});

// ── Checkbox widgets ──────────────────────────────────────────────────────────

class CheckboxWidget extends WidgetType {
  constructor(readonly checked: boolean) { super(); }

  toDOM() {
    const el = document.createElement("span");
    el.setAttribute("aria-hidden", "true");
    el.style.cssText = [
      `display:inline-block`,
      `width:0.85em`,
      `height:0.85em`,
      `border:1px solid ${this.checked ? p.accent : p.muted}`,
      `border-radius:2px`,
      `background:${this.checked ? p.accent : "transparent"}`,
      `vertical-align:-0.1em`,
      `margin-right:0.3em`,
      `font-size:0.9em`,
    ].join(";");
    if (this.checked) {
      el.textContent = "✓";
      el.style.color = p.bg;
      el.style.fontSize = "0.7em";
      el.style.display = "inline-flex";
      el.style.alignItems = "center";
      el.style.justifyContent = "center";
    }
    return el;
  }

  eq(other: CheckboxWidget) { return other.checked === this.checked; }
  ignoreEvent() { return false; }
}

// ── WYSIWYG decoration plugin ─────────────────────────────────────────────────

class WysiwygPlugin implements PluginValue {
  decorations: DecorationSet;

  constructor(view: EditorView) {
    this.decorations = this.buildDecorations(view);
  }

  update(update: ViewUpdate) {
    if (update.docChanged || update.selectionSet || update.viewportChanged) {
      this.decorations = this.buildDecorations(update.view);
    }
  }

  buildDecorations(view: EditorView): DecorationSet {
    const { state } = view;
    const cursorLine = state.doc.lineAt(state.selection.main.head).number;

    // Collect all ranges first, then sort, then build in order
    const ranges: Array<{ from: number; to: number; dec: Decoration }> = [];

    for (const { from, to } of view.visibleRanges) {
      // ── Headings: line scan (regex-based, avoids Lezer node name issues) ──
      let pos = from;
      while (pos <= to) {
        const line = state.doc.lineAt(pos);
        const { text, from: lf, to: lt } = line;
        const onCursor = line.number === cursorLine;

        let prefixLen = 0;
        let lineDec: Decoration | null = null;
        let markDec: Decoration | null = null;

        if (text.startsWith("# "))    { prefixLen = 2; lineDec = h1Line; markDec = h1Mark; }
        else if (text.startsWith("## "))  { prefixLen = 3; lineDec = h2Line; markDec = h2Mark; }
        else if (text.startsWith("### ")) { prefixLen = 4; lineDec = h3Line; markDec = h3Mark; }

        if (lineDec && markDec) {
          ranges.push({ from: lf, to: lf, dec: lineDec });
          if (onCursor) {
            if (lf + prefixLen < lt)
              ranges.push({ from: lf + prefixLen, to: lt, dec: markDec });
          } else {
            ranges.push({ from: lf, to: lf + prefixLen, dec: hiddenReplace });
            if (lf + prefixLen < lt)
              ranges.push({ from: lf + prefixLen, to: lt, dec: markDec });
          }
        }

        pos = line.to + 1;
      }

      // ── Syntax tree: code blocks, task markers, inline chrome ────────────
      syntaxTree(state).iterate({
        from, to,
        enter(node) {
          const { name, from: nFrom, to: nTo } = node;
          const onCursorLine = state.doc.lineAt(nFrom).number === cursorLine;

          if (name === "FencedCode") {
            const firstLn = state.doc.lineAt(nFrom).number;
            const lastLn  = state.doc.lineAt(nTo).number;
            for (let ln = firstLn; ln <= lastLn; ln++) {
              const { from: lf } = state.doc.line(ln);
              ranges.push({ from: lf, to: lf, dec: codeLine });
            }
          } else if ((name === "CodeMark" || name === "CodeInfo") && !onCursorLine) {
            ranges.push({ from: nFrom, to: nTo, dec: hiddenReplace });
          } else if (name === "TaskMarker" && !onCursorLine) {
            const raw = state.doc.sliceString(nFrom, nTo);
            const checked = /x/i.test(raw);
            ranges.push({ from: nFrom, to: nTo, dec: Decoration.replace({ widget: new CheckboxWidget(checked) }) });
          } else if (
            (name === "EmphasisMark" || name === "StrikethroughMark" || name === "LinkMark") &&
            !onCursorLine
          ) {
            ranges.push({ from: nFrom, to: nTo, dec: Decoration.mark({ class: "jw-syntax-mark" }) });
          }
        },
      });
    }

    // Sort by from asc, then to asc (RangeSetBuilder requirement)
    ranges.sort((a, b) => a.from - b.from || a.to - b.to);

    const builder = new RangeSetBuilder<Decoration>();
    for (const { from, to, dec } of ranges) {
      try { builder.add(from, to, dec); } catch { /* skip conflicting ranges */ }
    }
    return builder.finish();
  }
}

export const wysiwygPlugin = ViewPlugin.fromClass(WysiwygPlugin, {
  decorations: (v) => v.decorations,
});

// ── Convenience export ────────────────────────────────────────────────────────

export const jwExtensions: Extension[] = [jwTheme, jwHighlight, wysiwygPlugin];
