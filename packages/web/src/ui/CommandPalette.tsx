import { useState, useEffect, useRef, useMemo } from "react";

export interface Command {
  id: string;
  label: string;
  shortcut?: string;
  action: () => void;
}

interface CommandPaletteProps {
  commands: Command[];
  open: boolean;
  onClose: () => void;
}

export function CommandPalette({ commands, open, onClose }: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    if (!query) return commands;
    const q = query.toLowerCase();
    return commands.filter((c) => c.label.toLowerCase().includes(q));
  }, [commands, query]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIndex(0);
      // Focus after render
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [filtered.length]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setSelectedIndex((i) => Math.min(i + 1, filtered.length - 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        setSelectedIndex((i) => Math.max(i - 1, 0));
        break;
      case "Enter":
        e.preventDefault();
        if (filtered[selectedIndex]) {
          filtered[selectedIndex].action();
          onClose();
        }
        break;
      case "Escape":
        e.preventDefault();
        onClose();
        break;
    }
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        display: "flex",
        justifyContent: "center",
        paddingTop: "15vh",
        zIndex: 1000,
        backgroundColor: "rgba(0,0,0,0.5)",
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: 500,
          maxHeight: 400,
          backgroundColor: "var(--jw-color-bg-secondary, #252526)",
          border: "1px solid var(--jw-color-border-default, #3E3E42)",
          borderRadius: 8,
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          boxShadow: "0 8px 32px rgba(0,0,0,0.5)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Type a command..."
          style={{
            width: "100%",
            padding: "12px 16px",
            fontSize: 14,
            border: "none",
            borderBottom: "1px solid var(--jw-color-border-default, #3E3E42)",
            backgroundColor: "transparent",
            color: "var(--jw-color-fg-primary, #D4D4D4)",
            outline: "none",
            fontFamily: "var(--jw-font-editor, monospace)",
            boxSizing: "border-box",
          }}
        />
        <div style={{ flex: 1, overflowY: "auto" }}>
          {filtered.map((cmd, i) => (
            <div
              key={cmd.id}
              onClick={() => {
                cmd.action();
                onClose();
              }}
              style={{
                padding: "8px 16px",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                cursor: "pointer",
                backgroundColor:
                  i === selectedIndex
                    ? "var(--jw-color-bg-hover, #2A2D2E)"
                    : "transparent",
                color: "var(--jw-color-fg-primary, #D4D4D4)",
                fontSize: 13,
                fontFamily: "var(--jw-font-editor, monospace)",
              }}
            >
              <span>{cmd.label}</span>
              {cmd.shortcut && (
                <span
                  style={{
                    fontSize: 11,
                    color: "var(--jw-color-fg-secondary, #858585)",
                    padding: "2px 6px",
                    borderRadius: 3,
                    backgroundColor: "var(--jw-color-bg-primary, #1E1E1E)",
                  }}
                >
                  {cmd.shortcut}
                </span>
              )}
            </div>
          ))}
          {filtered.length === 0 && (
            <div
              style={{
                padding: "16px",
                color: "var(--jw-color-fg-secondary, #858585)",
                textAlign: "center",
                fontSize: 13,
              }}
            >
              No matching commands
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
