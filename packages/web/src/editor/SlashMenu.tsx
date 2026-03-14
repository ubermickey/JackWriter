/**
 * SlashMenu.tsx
 *
 * Block-insertion menu triggered by typing "/" at the start of a line.
 * The Editor detects the slash pattern on every onUpdate and passes down:
 *   • position  — viewport coords to anchor the menu below the slash
 *   • query     — text typed after the slash (filters the list live)
 *   • onSelect  — receives an insertFn; Editor owns the view and calls it
 *   • onClose   — dismiss without inserting
 *
 * Keyboard: ↑/↓ navigate, Enter selects, Escape cancels.
 * Regular typing is handled by CodeMirror — we read the query reactively.
 */
import { useState, useEffect } from "react";
import type { EditorView } from "@codemirror/view";

export type SlashInsertFn = (view: EditorView, from: number, to: number) => void;

interface SlashMenuProps {
  position: { top: number; left: number };
  query: string;
  onSelect: (insertFn: SlashInsertFn) => void;
  onClose: () => void;
}

interface Block {
  icon: string;
  label: string;
  hint: string;
  insert: SlashInsertFn;
}

const BLOCKS: Block[] = [
  {
    icon: "H1", label: "Heading 1", hint: "Large section title",
    insert: (v, f, t) => v.dispatch({ changes: { from: f, to: t, insert: "# " } }),
  },
  {
    icon: "H2", label: "Heading 2", hint: "Section subtitle",
    insert: (v, f, t) => v.dispatch({ changes: { from: f, to: t, insert: "## " } }),
  },
  {
    icon: "H3", label: "Heading 3", hint: "Subsection title",
    insert: (v, f, t) => v.dispatch({ changes: { from: f, to: t, insert: "### " } }),
  },
  {
    icon: "≡", label: "Bullet List", hint: "Unordered list items",
    insert: (v, f, t) => v.dispatch({ changes: { from: f, to: t, insert: "- " } }),
  },
  {
    icon: "1.", label: "Ordered List", hint: "Numbered list items",
    insert: (v, f, t) => v.dispatch({ changes: { from: f, to: t, insert: "1. " } }),
  },
  {
    icon: "☐", label: "Task List", hint: "Checkbox list items",
    insert: (v, f, t) => v.dispatch({ changes: { from: f, to: t, insert: "- [ ] " } }),
  },
  {
    icon: "❝", label: "Blockquote", hint: "Quote or callout block",
    insert: (v, f, t) => v.dispatch({ changes: { from: f, to: t, insert: "> " } }),
  },
  {
    icon: "</>", label: "Code Block", hint: "Fenced code (triple backtick)",
    insert: (v, f, t) => {
      v.dispatch({ changes: { from: f, to: t, insert: "```\n\n```" } });
      v.dispatch({ selection: { anchor: f + 4 } }); // cursor inside fence
    },
  },
  {
    icon: "━", label: "Divider", hint: "Horizontal rule",
    insert: (v, f, t) => v.dispatch({ changes: { from: f, to: t, insert: "---\n" } }),
  },
  {
    icon: "⊞", label: "Table", hint: "3-column markdown table",
    insert: (v, f, t) => v.dispatch({
      changes: {
        from: f, to: t,
        insert: "| Col 1 | Col 2 | Col 3 |\n|-------|-------|-------|\n| Cell  | Cell  | Cell  |\n",
      },
    }),
  },
];

const ITEM_H = 46;
const MENU_W = 256;

export function SlashMenu({ position, query, onSelect, onClose }: SlashMenuProps) {
  const [selected, setSelected] = useState(0);

  const q = query.toLowerCase();
  const filtered = BLOCKS.filter(
    (b) => q === "" || b.label.toLowerCase().includes(q) || b.hint.toLowerCase().includes(q),
  );

  // Reset highlighted item whenever the filter changes
  useEffect(() => { setSelected(0); }, [query]);

  // Keyboard navigation — capture phase so CM doesn't handle these
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        e.preventDefault(); e.stopPropagation();
        setSelected((s) => Math.min(s + 1, filtered.length - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault(); e.stopPropagation();
        setSelected((s) => Math.max(s - 1, 0));
      } else if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault(); e.stopPropagation();
        if (filtered[selected]) onSelect(filtered[selected].insert);
      } else if (e.key === "Escape") {
        e.preventDefault(); e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", handler, { capture: true });
    return () => window.removeEventListener("keydown", handler, { capture: true });
  }, [selected, filtered, onSelect, onClose]);

  // Clamp position so menu stays on screen
  const contentH = Math.min(filtered.length * ITEM_H, 280);
  const headerH  = query ? 28 : 0;
  const menuH    = contentH + headerH + 8;

  let top  = position.top + 6;
  let left = position.left;
  if (top + menuH > window.innerHeight - 12) top = position.top - menuH - 4;
  left = Math.max(8, Math.min(left, window.innerWidth - MENU_W - 8));

  return (
    <div
      style={{
        position:        "fixed",
        top, left,
        width:           MENU_W,
        maxHeight:       320,
        backgroundColor: "var(--jw-color-bg-secondary)",
        border:          "1px solid rgba(90,84,112,0.4)",
        borderRadius:    10,
        boxShadow:       "0 10px 40px rgba(0,0,0,0.6), 0 2px 8px rgba(0,0,0,0.3)",
        overflowY:       "auto",
        zIndex:          300,
        padding:         "4px 0",
        animation:       "jw-fbar-in 0.1s ease-out",
      }}
    >
      {/* Live query echo */}
      {query && (
        <div
          style={{
            padding:      "5px 12px",
            fontSize:     11,
            color:        "var(--jw-color-fg-secondary)",
            borderBottom: "1px solid var(--jw-color-border-default)",
            marginBottom: 2,
            fontFamily:   "var(--jw-font-editor)",
            letterSpacing: "0.05em",
          }}
        >
          /{query}
        </div>
      )}

      {/* Empty state */}
      {filtered.length === 0 ? (
        <div
          style={{
            padding:    "14px 12px",
            textAlign:  "center",
            color:      "var(--jw-color-fg-secondary)",
            fontSize:   12,
            fontFamily: "var(--jw-font-ui)",
          }}
        >
          No blocks match "{query}"
        </div>
      ) : (
        filtered.map((block, i) => (
          <div
            key={block.label}
            onMouseDown={(e) => { e.preventDefault(); onSelect(block.insert); }}
            onMouseEnter={() => setSelected(i)}
            style={{
              display:         "flex",
              alignItems:      "center",
              gap:             10,
              padding:         "7px 12px",
              cursor:          "pointer",
              backgroundColor: i === selected ? "rgba(200,123,138,0.09)" : "transparent",
              borderLeft:      i === selected
                ? "2px solid var(--jw-color-accent-primary)"
                : "2px solid transparent",
              transition: "background 0.08s",
            }}
          >
            {/* Icon badge */}
            <span
              style={{
                width:           30, height: 30, flexShrink: 0,
                display:         "flex", alignItems: "center", justifyContent: "center",
                backgroundColor: "rgba(255,255,255,0.04)",
                borderRadius:    7,
                fontSize:        10,
                fontFamily:      "var(--jw-font-editor)",
                color:           "var(--jw-color-accent-primary)",
                fontWeight:      700,
              }}
            >
              {block.icon}
            </span>

            {/* Labels */}
            <div>
              <div style={{ fontSize: 13, color: "var(--jw-color-fg-primary)", fontFamily: "var(--jw-font-ui)", lineHeight: 1.3 }}>
                {block.label}
              </div>
              <div style={{ fontSize: 11, color: "var(--jw-color-fg-secondary)", fontFamily: "var(--jw-font-ui)" }}>
                {block.hint}
              </div>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
