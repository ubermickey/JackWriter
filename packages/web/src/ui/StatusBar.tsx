import { useState, useRef, useEffect, useCallback } from "react";

interface StatusBarProps {
  filename: string;
  wordCount: number;
  charCount: number;
  cursorLine: number;
  cursorCol: number;
  saveStatus: "saved" | "modified" | "saving";
  wsConnected?: boolean;
}

// ─── TODO: Customize this function ───────────────────────────────────────────
// It receives the current word count and the user's goal (null if unset).
// Return any CSS color string. Consider:
//   • No goal      → neutral (default text color)
//   • < 80% of way → maybe still neutral, or a subtle tint
//   • 80–99%       → "getting close" — amber? #CCA700?
//   • ≥ 100%       → goal reached — green?
//   • Way over?    → maybe the same green, or a different hue?
// ─────────────────────────────────────────────────────────────────────────────
function getWordCountColor(wordCount: number, goal: number | null): string {
  if (!goal) return "var(--jw-color-fg-primary, #D4D4D4)";
  const pct = wordCount / goal;
  if (pct >= 1)   return "#89D185";  // reached — green
  if (pct >= 0.8) return "#CCA700";  // getting close — amber
  return "var(--jw-color-fg-primary, #D4D4D4)";
}

export function StatusBar({
  filename,
  wordCount,
  charCount,
  cursorLine,
  cursorCol,
  saveStatus,
  wsConnected,
}: StatusBarProps) {
  const readingMins = Math.floor(wordCount / 250);

  const [goalWords, setGoalWords] = useState<number | null>(null);
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalInput, setGoalInput] = useState("");
  const goalInputRef = useRef<HTMLInputElement>(null);

  // ─── Idle detection ─────────────────────────────────────────────────────────
  // After IDLE_MS of no mouse or keyboard activity the full status bar fades
  // away, leaving only a tiny word-count pill at the centre.
  const IDLE_MS = 3000;
  const [isIdle, setIsIdle] = useState(false);
  const idleTimerRef   = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastActivityRef = useRef(0);

  const resetIdle = useCallback(() => {
    // Throttle resets to ≤5 Hz so we don't hammer clearTimeout / setTimeout
    // on every pixel of mouse movement (120 Hz on modern displays).
    const now = Date.now();
    if (now - lastActivityRef.current < 200) return;
    lastActivityRef.current = now;

    setIsIdle(false);
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = setTimeout(() => setIsIdle(true), IDLE_MS);
  }, []);

  useEffect(() => {
    resetIdle(); // arm the timer immediately on mount
    window.addEventListener("mousemove", resetIdle, { passive: true });
    window.addEventListener("keydown",   resetIdle, { passive: true });
    return () => {
      window.removeEventListener("mousemove", resetIdle);
      window.removeEventListener("keydown",   resetIdle);
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
  }, [resetIdle]);

  // ─── Goal editor ────────────────────────────────────────────────────────────

  useEffect(() => {
    if (editingGoal) {
      goalInputRef.current?.focus();
      goalInputRef.current?.select();
    }
  }, [editingGoal]);

  const openGoalEditor = () => {
    setGoalInput(goalWords != null ? String(goalWords) : "");
    setEditingGoal(true);
  };

  const commitGoal = () => {
    const n = parseInt(goalInput, 10);
    setGoalWords(!isNaN(n) && n > 0 ? n : null);
    setEditingGoal(false);
  };

  const statusLabel = { saved: "Saved", modified: "Modified", saving: "Saving..." }[saveStatus];
  const statusColor = saveStatus === "modified" ? "#CCA700" : "#89D185";
  const wordColor   = getWordCountColor(wordCount, goalWords);
  const goalReached = goalWords != null && wordCount >= goalWords;

  return (
    <div
      onMouseEnter={resetIdle}
      style={{
        height: "var(--jw-layout-statusBarHeight, 24px)",
        fontFamily: "var(--jw-font-editor, monospace)",
        fontSize: "var(--jw-font-size-sm, 12px)",
        flexShrink: 0,
        position: "relative",
        // On idle: background and border dissolve so only the pill remains
        backgroundColor: isIdle
          ? "transparent"
          : "var(--jw-color-bg-secondary, #252526)",
        borderTop: `1px solid ${
          isIdle
            ? "transparent"
            : "var(--jw-color-border-default, #3E3E42)"
        }`,
        transition: "background-color 0.5s ease, border-color 0.5s ease",
      }}
    >
      {/* ── Full content bar ── fades out when idle ──────────────────────────── */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          height: "100%",
          padding: "0 var(--jw-spacing-sm, 8px)",
          gap: "var(--jw-spacing-md, 16px)",
          color: "var(--jw-color-fg-primary, #D4D4D4)",
          opacity: isIdle ? 0 : 1,
          transition: "opacity 0.4s ease",
          pointerEvents: isIdle ? "none" : "auto",
        }}
      >
        {/* Writer-centric: filename + words + save status only */}
        <span style={{ opacity: 0.7 }}>{filename}</span>

        {/* Word count — clickable to set goal */}
        <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
          {editingGoal ? (
            <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <span style={{ opacity: 0.7 }}>goal:</span>
              <input
                ref={goalInputRef}
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value)}
                onBlur={commitGoal}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commitGoal();
                  if (e.key === "Escape") setEditingGoal(false);
                }}
                placeholder="500"
                style={{
                  width: 48,
                  fontSize: "inherit",
                  fontFamily: "inherit",
                  backgroundColor: "var(--jw-color-bg-primary)",
                  color: "var(--jw-color-fg-primary)",
                  border: "1px solid var(--jw-color-accent-primary)",
                  borderRadius: 3,
                  padding: "0 4px",
                  height: 16,
                  outline: "none",
                }}
              />
              {goalWords != null && (
                <button
                  onMouseDown={(e) => { e.preventDefault(); setGoalWords(null); setEditingGoal(false); }}
                  style={{ background: "none", border: "none", color: "#858585", cursor: "pointer", padding: "0 2px", fontSize: 11 }}
                >×</button>
              )}
            </span>
          ) : (
            <span
              onClick={openGoalEditor}
              title={goalWords == null ? "Click to set a word goal" : goalReached ? `Goal reached!` : `${goalWords - wordCount} to go`}
              style={{ color: wordColor, cursor: "pointer", borderBottom: `1px dashed ${goalWords != null ? wordColor : "transparent"}` }}
            >
              {wordCount.toLocaleString()} words
              {goalWords != null && <span style={{ opacity: 0.55 }}>/{goalWords}</span>}
              {goalReached && <span style={{ marginLeft: 4 }}>✓</span>}
            </span>
          )}
        </span>

        {/* Detail items — dim, revealed on hover */}
        <span
          style={{ opacity: 0, transition: "opacity 0.2s" }}
          onMouseEnter={(e) => (e.currentTarget.style.opacity = "0.55")}
          onMouseLeave={(e) => (e.currentTarget.style.opacity = "0")}
        >
          Ln {cursorLine} · {charCount} chars · ~{readingMins}min
        </span>

        <span style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8 }}>
          {wsConnected !== undefined && (
            <span title={wsConnected ? "Live sync" : "Offline"} style={{ color: wsConnected ? "#89D185" : "#F14C4C", fontSize: 10 }}>
              {wsConnected ? "⬤" : "○"}
            </span>
          )}
          <span style={{ color: statusColor }}>{statusLabel}</span>
        </span>
      </div>

      {/* ── Idle word-count pill ── centred, fades in when idle ──────────────── */}
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          transform: "translate(-50%, -50%)",
          // Delayed fade-in so it doesn't flash during quick mouse-stop pauses
          opacity: isIdle ? 0.55 : 0,
          transition: "opacity 0.5s ease 0.1s",
          pointerEvents: "none",
          fontSize: 10,
          letterSpacing: "0.06em",
          color: "var(--jw-color-fg-secondary, #5a5470)",
          whiteSpace: "nowrap",
          userSelect: "none",
        }}
      >
        {wordCount.toLocaleString()} {wordCount === 1 ? "word" : "words"}
      </div>
    </div>
  );
}
