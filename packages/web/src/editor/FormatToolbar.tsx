/**
 * FormatToolbar.tsx
 *
 * A floating format bar that appears above a text selection.
 * Positioned using viewport coordinates from view.coordsAtPos().
 *
 * Buttons: Bold · Italic · Code · Strikethrough · Link · H1 · H2 · H3
 *
 * Uses onMouseDown + preventDefault to avoid collapsing the editor selection
 * before the format action fires.
 */
import type { CSSProperties, MouseEvent, ReactNode } from "react";

interface FormatToolbarProps {
  /** Viewport coords of the selection start (from view.coordsAtPos) */
  position: { top: number; left: number };
  /** Called with a format key — Editor.tsx owns the EditorView and applies the change */
  onFormat: (kind: string) => void;
}

const TOOLBAR_W = 316;
const TOOLBAR_H = 38;

export function FormatToolbar({ position, onFormat }: FormatToolbarProps) {
  // Place above the selection; clamp so it never leaves the viewport
  let top  = position.top - TOOLBAR_H - 10;
  let left = position.left - TOOLBAR_W / 2;
  top  = Math.max(6, top);
  left = Math.max(6, Math.min(left, window.innerWidth - TOOLBAR_W - 6));

  const act = (kind: string) => (e: MouseEvent) => {
    e.preventDefault();   // keep editor selection alive
    e.stopPropagation();
    onFormat(kind);
  };

  return (
    <div
      style={{
        position:        "fixed",
        top, left,
        width:           TOOLBAR_W,
        height:          TOOLBAR_H,
        backgroundColor: "var(--jw-color-bg-secondary)",
        border:          "1px solid rgba(90,84,112,0.45)",
        borderRadius:    10,
        boxShadow:       "0 8px 32px rgba(0,0,0,0.6), 0 2px 6px rgba(0,0,0,0.3)",
        display:         "flex",
        alignItems:      "center",
        padding:         "0 8px",
        gap:             1,
        zIndex:          200,
        animation:       "jw-fbar-in 0.12s ease-out",
        backdropFilter:  "blur(12px)",
        WebkitBackdropFilter: "blur(12px)",
      }}
    >
      <FBtn title="Bold (⌘B)"      onMouseDown={act("bold")}   style={{ fontWeight: 700 }}>B</FBtn>
      <FBtn title="Italic (⌘I)"    onMouseDown={act("italic")} style={{ fontStyle: "italic" }}>I</FBtn>
      <FBtn
        title="Inline code (⌘E)"
        onMouseDown={act("code")}
        style={{ color: "var(--jw-color-accent-primary)", fontFamily: "var(--jw-font-editor)" }}
      >`</FBtn>
      <FBtn title="Strikethrough"  onMouseDown={act("strike")} style={{ textDecoration: "line-through" }}>S</FBtn>
      <FBtn title="Link (⌘K)"      onMouseDown={act("link")}   style={{}}>⌘K</FBtn>

      <Divider />

      <FBtn title="Heading 1" onMouseDown={act("h1")} style={{ fontWeight: 700, fontSize: 11 }}>H1</FBtn>
      <FBtn title="Heading 2" onMouseDown={act("h2")} style={{ fontSize: 11 }}>H2</FBtn>
      <FBtn title="Heading 3" onMouseDown={act("h3")} style={{ fontSize: 11 }}>H3</FBtn>
    </div>
  );
}

// ─── Internal helpers ─────────────────────────────────────────────────────────

function Divider() {
  return (
    <span
      style={{
        width:           1,
        height:          16,
        flexShrink:      0,
        margin:          "0 4px",
        backgroundColor: "rgba(90,84,112,0.45)",
      }}
    />
  );
}

function FBtn({
  title,
  onMouseDown,
  style,
  children,
}: {
  title: string;
  onMouseDown: (e: MouseEvent<HTMLButtonElement>) => void;
  style: CSSProperties;
  children: ReactNode;
}) {
  const baseColor = (style.color as string) || "var(--jw-color-fg-secondary)";

  return (
    <button
      title={title}
      onMouseDown={onMouseDown}
      style={{
        background:  "none",
        border:      "none",
        cursor:      "pointer",
        padding:     "4px 8px",
        borderRadius: 5,
        fontSize:    12,
        color:       baseColor,
        fontFamily:  "var(--jw-font-ui)",
        lineHeight:  1,
        transition:  "color 0.1s, background 0.1s",
        ...style,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.color      = "var(--jw-color-fg-primary)";
        e.currentTarget.style.background = "rgba(255,255,255,0.07)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.color      = baseColor;
        e.currentTarget.style.background = "none";
      }}
    >
      {children}
    </button>
  );
}
