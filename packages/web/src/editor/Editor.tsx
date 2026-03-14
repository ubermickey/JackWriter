/**
 * Editor.tsx
 *
 * CodeMirror 6 wrapper — the core writing surface of JackWriter.
 *
 * New in this version (pro-quality UX upgrade):
 *   • jwExtensions  — custom JW palette theme replaces oneDark
 *   • FormatToolbar — floating B/I/`/S/link/H1-H3 bar on any selection
 *   • SlashMenu     — type "/" at line-start to open block picker
 *   • ⌘B / ⌘I / ⌘E keymaps for inline bold / italic / code
 *   • EditorView.lineWrapping — no more horizontal scroll
 *   • Expanded toolbar: format + list buttons with dividers
 */
import { useRef, useState, useCallback } from "react";
import CodeMirror, { ReactCodeMirrorRef } from "@uiw/react-codemirror";
import { markdown } from "@codemirror/lang-markdown";
import { keymap, EditorView } from "@codemirror/view";
import { search } from "@codemirror/search";
import { jwExtensions } from "./jackwriterTheme";
import { FormatToolbar } from "./FormatToolbar";
import { SlashMenu } from "./SlashMenu";
import type { SlashInsertFn } from "./SlashMenu";

// ─── Types ────────────────────────────────────────────────────────────────────

interface EditorProps {
  content: string;
  onChange: (value: string) => void;
  onSave: () => void;
  onCursorChange?: (line: number, col: number) => void;
  onSelectionChange?: (selected: string) => void;
}

export type ListType = "ul" | "ol" | "task";

// ─── List marker logic (unchanged from original) ──────────────────────────────

/**
 * Detects whether a line already carries a given list marker.
 * NOTE: check `task` before `ul` — task lines match both patterns.
 */
export const LIST_PATTERN: Record<ListType, RegExp> = {
  ul:   /^(\s*)[-*+] (?!\[[ x]\])/,
  ol:   /^(\s*)\d+\. /,
  task: /^(\s*)- \[[ x]\] /,
};

/**
 * Strip every list marker from a single line, returning bare content.
 * Safe order: task MUST be stripped before ul.
 */
function stripMarkers(text: string): string {
  return text
    .replace(/^(\s*)- \[[ x]\] /, "$1")   // task  (must be first)
    .replace(/^(\s*)\d+\. /,       "$1")   // ol
    .replace(/^(\s*)[-*+] /,       "$1");  // ul
}

/**
 * Toggle list markers on every line in the current selection.
 * Toggle-off when ALL targeted lines already carry `type`.
 */
function applyListMarker(view: EditorView, type: ListType): void {
  const { state } = view;
  const { from, to } = state.selection.main;
  const firstLineNum = state.doc.lineAt(from).number;
  const lastLine     = state.doc.lineAt(to);
  const lastLineNum  =
    to === lastLine.from && to !== from ? lastLine.number - 1 : lastLine.number;

  const lines = Array.from(
    { length: lastLineNum - firstLineNum + 1 },
    (_, i) => state.doc.line(firstLineNum + i),
  );

  const allHave = lines.every(({ text }) => LIST_PATTERN[type].test(text));
  const changes = lines.map(({ from: lFrom, to: lTo, text }, idx) => {
    const bare   = stripMarkers(text);
    const indent = (text.match(/^(\s*)/) ?? ["", ""])[1];
    if (allHave) return { from: lFrom, to: lTo, insert: bare };
    const prefix =
      type === "ul"   ? `${indent}- `           :
      type === "ol"   ? `${indent}${idx + 1}. ` :
    /* task */          `${indent}- [ ] `;
    return { from: lFrom, to: lTo, insert: prefix + bare.trimStart() };
  });
  view.dispatch({ changes });
}

// ─── Inline format helpers ────────────────────────────────────────────────────

/**
 * Wrap / unwrap the current selection in an inline markdown marker.
 * Returns true so it can be used as a CM keymap run() handler.
 */
function toggleInline(view: EditorView, marker: string): boolean {
  const { from, to } = view.state.selection.main;
  if (from === to) return false;
  const text = view.state.doc.sliceString(from, to);
  const ml   = marker.length;
  if (text.startsWith(marker) && text.endsWith(marker) && text.length > ml * 2) {
    view.dispatch({ changes: { from, to, insert: text.slice(ml, -ml) } });
  } else {
    view.dispatch({ changes: { from, to, insert: `${marker}${text}${marker}` } });
  }
  return true;
}

/**
 * Toggle a heading prefix on the cursor line.
 * Removes any existing heading before applying the new level.
 * Toggling the same level twice strips the heading entirely.
 */
function applyHeading(view: EditorView, level: 1 | 2 | 3): void {
  const pos     = view.state.selection.main.from;
  const line    = view.state.doc.lineAt(pos);
  const prefix  = "#".repeat(level) + " ";
  const stripped = line.text.replace(/^#{1,6} /, "");
  const insert   = line.text.startsWith(prefix) ? stripped : prefix + stripped;
  view.dispatch({ changes: { from: line.from, to: line.to, insert } });
}

// ─── Toolbar helpers ──────────────────────────────────────────────────────────

function ToolbarBtn({
  label, title, onClick,
}: {
  label: string; title: string; onClick: () => void;
}) {
  return (
    <button
      onMouseDown={(e) => { e.preventDefault(); onClick(); }}
      title={title}
      style={{
        background: "none", border: "none",
        color: "var(--jw-color-fg-secondary, #5a5470)",
        cursor: "pointer", padding: "2px 9px",
        fontSize: 11, borderRadius: 3,
        fontFamily: "var(--jw-font-ui, system-ui, sans-serif)",
        letterSpacing: "0.03em", lineHeight: 1,
      }}
      onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.color = "var(--jw-color-fg-primary)"; }}
      onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.color = "var(--jw-color-fg-secondary)"; }}
    >
      {label}
    </button>
  );
}

function TbDivider() {
  return (
    <span style={{
      width: 1, height: 12, flexShrink: 0, margin: "0 3px",
      backgroundColor: "var(--jw-color-border-default)", opacity: 0.9, alignSelf: "center",
    }} />
  );
}

// ─── Editor component ─────────────────────────────────────────────────────────

export function Editor({
  content, onChange, onSave, onCursorChange, onSelectionChange,
}: EditorProps) {
  const editorRef = useRef<ReactCodeMirrorRef>(null);

  // Format toolbar: shown when text is selected
  const [toolbarPos, setToolbarPos] = useState<{ top: number; left: number } | null>(null);

  // Slash menu: shown when "/" is detected at line start
  const [slashState, setSlashState] = useState<{
    position: { top: number; left: number };
    lineFrom: number;
    slashCol: number;
    query: string;
  } | null>(null);

  // Stable ref so slash-select callback doesn't re-create on every state change
  const slashStateRef = useRef(slashState);
  slashStateRef.current = slashState;

  // ── Proximity-hide toolbar ──────────────────────────────────────────────────
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [toolbarVisible, setToolbarVisible] = useState(false);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!wrapperRef.current) return;
    setToolbarVisible(e.clientY - wrapperRef.current.getBoundingClientRect().top <= 44);
  }, []);

  const handleMouseLeave = useCallback(() => setToolbarVisible(false), []);

  const getView = useCallback(() => editorRef.current?.view, []);

  // ── Format dispatch (FormatToolbar → here → EditorView) ─────────────────────
  const handleFormat = useCallback((kind: string) => {
    const v = getView();
    if (!v) return;
    switch (kind) {
      case "bold":   toggleInline(v, "**"); break;
      case "italic": toggleInline(v, "*");  break;
      case "code":   toggleInline(v, "`");  break;
      case "strike": toggleInline(v, "~~"); break;
      case "link": {
        const { from, to } = v.state.selection.main;
        if (from === to) return;
        const text = v.state.doc.sliceString(from, to);
        const url  = window.prompt("Link URL:", "https://");
        if (url) v.dispatch({ changes: { from, to, insert: `[${text}](${url})` } });
        break;
      }
      case "h1": applyHeading(v, 1); break;
      case "h2": applyHeading(v, 2); break;
      case "h3": applyHeading(v, 3); break;
    }
    v.focus();
    setToolbarPos(null);
  }, [getView]);

  // ── Slash select (SlashMenu → here → EditorView) ────────────────────────────
  const handleSlashSelect = useCallback((insertFn: SlashInsertFn) => {
    const v = getView();
    const s = slashStateRef.current;
    if (!v || !s) return;
    const pos = v.state.selection.main.head;
    insertFn(v, s.lineFrom + s.slashCol, pos);
    v.focus();
    setSlashState(null);
  }, [getView]);

  // ── Keymaps ──────────────────────────────────────────────────────────────────
  const saveKeymap = keymap.of([
    { key: "Mod-s",       run: ()  => { onSave(); return true; } },
    { key: "Mod-b",       run: (v) => toggleInline(v, "**") },
    { key: "Mod-i",       run: (v) => toggleInline(v, "*")  },
    { key: "Mod-e",       run: (v) => toggleInline(v, "`")  },
    { key: "Mod-Shift-8", run: (v) => { applyListMarker(v, "ul");   return true; } },
    { key: "Mod-Shift-7", run: (v) => { applyListMarker(v, "ol");   return true; } },
    { key: "Mod-Shift-9", run: (v) => { applyListMarker(v, "task"); return true; } },
  ]);

  // ── Toolbar shorthand helpers ────────────────────────────────────────────────
  const listAction = (type: ListType) => { const v = getView(); if (v) applyListMarker(v, type); };
  const fmtAction  = (kind: string)    => { const v = getView(); if (v) handleFormat(kind); };

  return (
    <div
      ref={wrapperRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{ position: "relative", height: "100%", overflow: "hidden" }}
    >

      {/* ── Proximity toolbar — absolute overlay, fades in within 44 px of top ── */}
      <div
        style={{
          position: "absolute",
          top: 0, left: 0, right: 0,
          zIndex: 10,
          display: "flex", alignItems: "center", gap: 0,
          padding: "0 8px",
          height: 32,
          borderBottom: "1px solid var(--jw-color-border-default)",
          backgroundColor: "var(--jw-color-bg-secondary)",
          opacity: toolbarVisible ? 1 : 0,
          transform: toolbarVisible ? "translateY(0)" : "translateY(-4px)",
          transition: "opacity 0.18s ease, transform 0.18s ease",
          pointerEvents: toolbarVisible ? "auto" : "none",
        }}
      >
        {/* Inline format */}
        <ToolbarBtn label="B"  title="Bold (⌘B)"    onClick={() => fmtAction("bold")} />
        <ToolbarBtn label="I"  title="Italic (⌘I)"  onClick={() => fmtAction("italic")} />
        <ToolbarBtn label="`"  title="Code (⌘E)"    onClick={() => fmtAction("code")} />
        <TbDivider />
        {/* Headings */}
        <ToolbarBtn label="H1" title="Heading 1"    onClick={() => fmtAction("h1")} />
        <ToolbarBtn label="H2" title="Heading 2"    onClick={() => fmtAction("h2")} />
        <ToolbarBtn label="H3" title="Heading 3"    onClick={() => fmtAction("h3")} />
        <TbDivider />
        {/* Lists */}
        <ToolbarBtn label="≡ list"  title="Bullet list (⌘⇧8)"   onClick={() => listAction("ul")} />
        <ToolbarBtn label="1. list" title="Numbered list (⌘⇧7)"  onClick={() => listAction("ol")} />
        <ToolbarBtn label="☐ tasks" title="Task list (⌘⇧9)"      onClick={() => listAction("task")} />

        {/* Hint — always visible */}
        <span style={{
          marginLeft: "auto",
          fontSize: 10,
          color: "var(--jw-color-fg-secondary)",
          fontFamily: "var(--jw-font-ui)",
          opacity: 0.55,
          userSelect: "none",
          paddingRight: 4,
        }}>
          type / for blocks
        </span>
      </div>

      {/* ── CodeMirror — fills entire container height; toolbar overlays it ── */}
      <div style={{ height: "100%", overflow: "hidden", backgroundColor: "var(--jw-color-bg-primary)" }}>
        <CodeMirror
          ref={editorRef}
          value={content}
          height="100%"
          theme="none"
          extensions={[
            markdown(),
            saveKeymap,
            search(),
            EditorView.lineWrapping,
            ...jwExtensions,
          ]}
          onChange={onChange}
          onUpdate={(viewUpdate) => {
            if (!viewUpdate.selectionSet && !viewUpdate.docChanged) return;

            const state = viewUpdate.state;
            const { from, to } = state.selection.main;
            const pos  = state.selection.main.head;

            // ── Cursor position ──────────────────────────────────────────────
            if (onCursorChange) {
              const line = state.doc.lineAt(pos);
              onCursorChange(line.number, pos - line.from + 1);
            }

            // ── Selection text → feature pill system ─────────────────────────
            if (onSelectionChange) {
              onSelectionChange(from !== to ? state.doc.sliceString(from, to) : "");
            }

            // ── Format toolbar ───────────────────────────────────────────────
            if (from !== to) {
              // anchor at the selection-start character's viewport position
              const coords = viewUpdate.view.coordsAtPos(from);
              if (coords) setToolbarPos({ top: coords.top, left: coords.left });
            } else {
              setToolbarPos(null);
            }

            // ── Slash menu ───────────────────────────────────────────────────
            if (from === to) {
              const line       = state.doc.lineAt(pos);
              const textUpTo   = line.text.slice(0, pos - line.from);
              const m          = textUpTo.match(/^(\s*)\/(.*)$/);

              if (m) {
                // Anchor below the slash character itself
                const slashPos = line.from + (m[1]?.length ?? 0);
                const coords   = viewUpdate.view.coordsAtPos(slashPos);
                if (coords) {
                  setSlashState({
                    position:  { top: coords.bottom, left: coords.left },
                    lineFrom:  line.from,
                    slashCol:  (m[1]?.length ?? 0),
                    query:     m[2] ?? "",
                  });
                }
              } else {
                setSlashState(null);
              }
            }
          }}
          basicSetup={{
            lineNumbers:       false,
            foldGutter:        false,
            highlightActiveLine: true,
            bracketMatching:   true,
            autocompletion:    false,
            history:           true,
          }}
          style={{
            fontFamily: "var(--jw-font-editor, 'JetBrains Mono', monospace)",
            fontSize:   "var(--jw-font-size-base, 14px)",
            height:     "100%",
          }}
        />
      </div>

      {/* ── Floating format toolbar ──────────────────────────────────────────── */}
      {toolbarPos && (
        <FormatToolbar
          position={toolbarPos}
          onFormat={handleFormat}
        />
      )}

      {/* ── Slash command menu ───────────────────────────────────────────────── */}
      {slashState && (
        <SlashMenu
          position={slashState.position}
          query={slashState.query}
          onSelect={handleSlashSelect}
          onClose={() => { setSlashState(null); getView()?.focus(); }}
        />
      )}
    </div>
  );
}
