import { useState, useEffect } from "react";
import { api, DocumentSummary } from "../api/client";

interface FileTreeProps {
  activeDocId: string | null;
  onSelectDoc: (id: string) => void;
  onNewDoc: () => void;
  refreshKey: number;
}

export function FileTree({ activeDocId, onSelectDoc, onNewDoc, refreshKey }: FileTreeProps) {
  const [docs, setDocs] = useState<DocumentSummary[]>([]);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    api.listDocs().then(setDocs).catch(() => {});
  }, [refreshKey]);

  return (
    // ── 4px strip by default; hover reveals the full 200px panel ─────────────
    // The inner 200px div is always mounted (preserves scroll state), clipped
    // by `overflow: hidden` on the parent while the parent width is 4px.
    // A faint accent border provides a visual "there's something here" hint.
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        width: hovered ? 200 : 4,
        flexShrink: 0,
        overflow: "hidden",
        position: "relative",
        backgroundColor: "var(--jw-color-bg-secondary, #252526)",
        borderRight: hovered
          ? "1px solid var(--jw-color-border-default, #3E3E42)"
          : "1px solid rgba(200, 123, 138, 0.18)", // faint accent line when strip
        transition:
          "width 0.2s cubic-bezier(0.4, 0, 0.2, 1), border-color 0.3s ease",
        cursor: hovered ? "default" : "pointer",
      }}
    >
      {/* ── Inner panel — always 200px wide, clipped by parent ─────────────── */}
      <div
        style={{
          width: 200,
          height: "100%",
          display: "flex",
          flexDirection: "column",
          // Fade content in slightly after width starts opening to avoid text
          // "spilling out" during the first frames of the transition.
          opacity: hovered ? 1 : 0,
          transition: "opacity 0.15s ease 0.04s",
          pointerEvents: hovered ? "auto" : "none",
        }}
      >
        {/* Header row */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "8px 12px",
            fontSize: "var(--jw-font-size-sm, 11px)",
            color: "var(--jw-color-fg-secondary, #858585)",
            textTransform: "uppercase",
            letterSpacing: "0.5px",
          }}
        >
          <span>Documents</span>
          <button
            onClick={onNewDoc}
            style={{
              background: "none",
              border: "none",
              color: "var(--jw-color-fg-secondary, #858585)",
              cursor: "pointer",
              fontSize: 14,
              padding: "0 4px",
            }}
            title="New document"
          >
            +
          </button>
        </div>

        {/* Document list */}
        <div style={{ flex: 1, overflowY: "auto" }}>
          {docs.map((doc) => (
            <div
              key={doc.id}
              onClick={() => onSelectDoc(doc.id)}
              style={{
                padding: "6px 12px",
                fontSize: "var(--jw-font-size-sm, 13px)",
                color:
                  doc.id === activeDocId
                    ? "var(--jw-color-fg-primary, #D4D4D4)"
                    : "var(--jw-color-fg-secondary, #858585)",
                backgroundColor:
                  doc.id === activeDocId
                    ? "var(--jw-color-bg-hover, #2A2D2E)"
                    : "transparent",
                cursor: "pointer",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                fontFamily: "var(--jw-font-editor, monospace)",
              }}
            >
              {doc.name}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
