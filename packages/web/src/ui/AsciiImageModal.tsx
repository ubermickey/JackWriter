import { useState, useRef, useEffect, useCallback } from "react";

interface AsciiImageModalProps {
  selectedText: string;
  onInsert: (markdown: string) => void;
  onClose: () => void;
}

export function AsciiImageModal({ selectedText, onInsert, onClose }: AsciiImageModalProps) {
  const [text, setText] = useState(selectedText);
  const [title, setTitle] = useState("");
  const [fg, setFg] = useState("#d4d4d4");
  const [bg, setBg] = useState("#1e1e1e");
  const [fontSize, setFontSize] = useState(14);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const render = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const font = `${fontSize}px 'JetBrains Mono', 'Courier New', monospace`;
    ctx.font = font;

    const allLines = (title ? [title, ""] : []).concat(text.split("\n"));
    const lineHeight = fontSize * 1.5;
    const padding = 20;

    let maxWidth = 0;
    for (const line of allLines) {
      const w = ctx.measureText(line).width;
      if (w > maxWidth) maxWidth = w;
    }

    canvas.width = Math.max(maxWidth + padding * 2, 200);
    canvas.height = allLines.length * lineHeight + padding * 2;

    // Re-apply font after canvas resize (resize resets state)
    ctx.font = font;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = fg;

    allLines.forEach((line, i) => {
      const y = padding + (i + 1) * lineHeight - fontSize * 0.25;
      // Bold the title if present
      if (title && i === 0) {
        ctx.font = `bold ${font}`;
      } else {
        ctx.font = font;
      }
      ctx.fillText(line, padding, y);
    });
  }, [text, title, fg, bg, fontSize]);

  useEffect(() => {
    render();
  }, [render]);

  const handleInsert = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL("image/png");
    onInsert(`![${title || "chart"}](${dataUrl})`);
    onClose();
  };

  const handleCopy = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      try {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      } catch {
        await navigator.clipboard.writeText(canvas.toDataURL("image/png"));
      }
    });
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.65)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          background: "#252526",
          border: "1px solid #3E3E42",
          borderRadius: 8,
          padding: 20,
          width: 580,
          maxHeight: "90vh",
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
          gap: 12,
          fontFamily: "system-ui, sans-serif",
        }}
      >
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ color: "#d4d4d4", fontSize: 14, fontWeight: 600 }}>
            ASCII → Customizable Image
          </span>
          <button
            onClick={onClose}
            style={{
              background: "none",
              border: "none",
              color: "#858585",
              cursor: "pointer",
              fontSize: 20,
              lineHeight: 1,
              padding: 0,
            }}
          >
            ×
          </button>
        </div>

        {/* Controls row */}
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center" }}>
          <label style={{ color: "#858585", fontSize: 12, display: "flex", alignItems: "center", gap: 6 }}>
            Title
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="optional"
              style={{
                background: "#1e1e1e",
                border: "1px solid #3E3E42",
                color: "#d4d4d4",
                borderRadius: 4,
                padding: "3px 8px",
                fontSize: 12,
                width: 130,
                outline: "none",
              }}
            />
          </label>
          <label style={{ color: "#858585", fontSize: 12, display: "flex", alignItems: "center", gap: 6 }}>
            Text
            <input
              type="color"
              value={fg}
              onChange={(e) => setFg(e.target.value)}
              style={{ width: 28, height: 22, border: "none", background: "none", cursor: "pointer", padding: 0 }}
            />
          </label>
          <label style={{ color: "#858585", fontSize: 12, display: "flex", alignItems: "center", gap: 6 }}>
            Background
            <input
              type="color"
              value={bg}
              onChange={(e) => setBg(e.target.value)}
              style={{ width: 28, height: 22, border: "none", background: "none", cursor: "pointer", padding: 0 }}
            />
          </label>
          <label style={{ color: "#858585", fontSize: 12, display: "flex", alignItems: "center", gap: 6 }}>
            Size
            <input
              type="range"
              min={10}
              max={24}
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
              style={{ width: 72 }}
            />
            <span style={{ minWidth: 28 }}>{fontSize}px</span>
          </label>
        </div>

        {/* ASCII text */}
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={6}
          style={{
            background: "#1e1e1e",
            border: "1px solid #3E3E42",
            color: "#d4d4d4",
            borderRadius: 4,
            padding: 10,
            fontFamily: "'JetBrains Mono', 'Courier New', monospace",
            fontSize: 13,
            resize: "vertical",
            outline: "none",
          }}
        />

        {/* Canvas preview */}
        <div
          style={{
            background: "#141414",
            borderRadius: 4,
            padding: 10,
            overflowX: "auto",
          }}
        >
          <div style={{ color: "#555", fontSize: 11, marginBottom: 6 }}>Preview</div>
          <canvas ref={canvasRef} style={{ display: "block", borderRadius: 4 }} />
        </div>

        {/* Actions */}
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button
            onClick={handleCopy}
            style={{
              padding: "6px 14px",
              fontSize: 12,
              background: "none",
              border: "1px solid #3E3E42",
              color: "#858585",
              borderRadius: 4,
              cursor: "pointer",
            }}
          >
            Copy Image
          </button>
          <button
            onClick={handleInsert}
            style={{
              padding: "6px 14px",
              fontSize: 12,
              background: "#0078D4",
              border: "none",
              color: "white",
              borderRadius: 4,
              cursor: "pointer",
            }}
          >
            Insert as Image
          </button>
        </div>
      </div>
    </div>
  );
}
