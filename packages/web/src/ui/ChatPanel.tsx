import { useState, useRef, useEffect, useCallback } from "react";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
}

interface ChatPanelProps {
  onInsertContent: (content: string) => void;
}

const WELCOME: Record<"writing" | "feature", string> = {
  writing: "Hi! Ask me to help you write anything — a paragraph, a summary, an intro. I'll drop it right into your document.",
  feature: "What would you like your editor to do? Describe it in plain English and I'll walk you through adding it.",
};

export function ChatPanel({ onInsertContent }: ChatPanelProps) {
  const [mode, setMode] = useState<"writing" | "feature">("writing");
  const [messages, setMessages] = useState<Message[]>([
    { id: "welcome", role: "assistant", content: WELCOME.writing },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const switchMode = useCallback((next: "writing" | "feature") => {
    setMode(next);
    setMessages([{ id: "welcome-" + next, role: "assistant", content: WELCOME[next] }]);
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = useCallback(async () => {
    if (!input.trim() || loading) return;

    const userMsg: Message = {
      id: Date.now().toString(),
      role: "user",
      content: input.trim(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      if (mode === "feature") {
        // Autonomous implementation: sends to /api/v1/implement, applies code changes silently
        const res = await fetch("/api/v1/implement", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ description: userMsg.content }),
        });
        const data = await res.json();
        const resultMsg: Message = {
          id: (Date.now() + 1).toString(),
          role: "assistant",
          content: data.ok
            ? `✓ Done — ${data.summary}\n\nThe app updated automatically (${data.filesChanged} file${data.filesChanged !== 1 ? "s" : ""} changed).`
            : `✗ Could not implement: ${data.error}`,
        };
        setMessages((prev) => [...prev, resultMsg]);
      } else {
        const res = await fetch("/api/v1/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: userMsg.content, mode }),
        });
        const data = await res.json();
        setMessages((prev) => [
          ...prev,
          {
            id: (Date.now() + 1).toString(),
            role: "assistant",
            content: data.response || "I received your message but couldn't generate a response.",
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          role: "assistant",
          content: "Connection error. Make sure wordd is running.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  }, [input, loading]);

  return (
    <div
      style={{
        width: 320,
        backgroundColor: "var(--jw-color-bg-secondary, #252526)",
        borderLeft: "1px solid var(--jw-color-border-default, #3E3E42)",
        display: "flex",
        flexDirection: "column",
        flexShrink: 0,
      }}
    >
      <div
        style={{
          padding: "6px 10px",
          fontSize: 10,
          color: "var(--jw-color-fg-secondary, #5a5470)",
          letterSpacing: "0.08em",
          borderBottom: "1px solid var(--jw-color-border-default, #1d1b28)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", gap: 4 }}>
          {(["writing", "feature"] as const).map((m) => (
            <button
              key={m}
              onClick={() => switchMode(m)}
              style={{
                padding: "2px 10px",
                fontSize: 10,
                borderRadius: 10,
                border: "1px solid",
                cursor: "pointer",
                fontFamily: "inherit",
                textTransform: "none",
                letterSpacing: 0,
                backgroundColor: mode === m ? "#0078D4" : "transparent",
                color: mode === m ? "#fff" : "var(--jw-color-fg-secondary, #858585)",
                borderColor: mode === m ? "#0078D4" : "var(--jw-color-border-default, #3E3E42)",
              }}
            >
              {m === "writing" ? "Writing Help" : "✦ Add a Feature"}
            </button>
          ))}
        </div>
      </div>

      <div style={{ flex: 1, overflowY: "auto", padding: 8 }}>
        {messages.map((msg) => (
          <div
            key={msg.id}
            style={{
              marginBottom: 12,
              display: "flex",
              flexDirection: "column",
              alignItems: msg.role === "user" ? "flex-end" : "flex-start",
            }}
          >
            <div
              style={{
                maxWidth: "85%",
                padding: "8px 12px",
                borderRadius: 8,
                fontSize: 13,
                lineHeight: 1.5,
                backgroundColor:
                  msg.role === "user"
                    ? "var(--jw-color-accent-primary, #0078D4)"
                    : "var(--jw-color-bg-primary, #1E1E1E)",
                color: "var(--jw-color-fg-primary, #D4D4D4)",
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
              }}
            >
              {msg.content}
            </div>
            {mode === "writing" && msg.role === "assistant" && msg.content.includes("```") && (
              <button
                onClick={() => {
                  const codeMatch = msg.content.match(/```[\s\S]*?\n([\s\S]*?)```/);
                  if (codeMatch) {
                    onInsertContent(codeMatch[1].trim());
                  }
                }}
                style={{
                  marginTop: 4,
                  padding: "4px 8px",
                  fontSize: 11,
                  background: "none",
                  border: "1px solid var(--jw-color-border-default, #3E3E42)",
                  color: "var(--jw-color-fg-secondary, #858585)",
                  borderRadius: 4,
                  cursor: "pointer",
                }}
              >
                Add to my document
              </button>
            )}
          </div>
        ))}
        {loading && (
          <div style={{ color: "var(--jw-color-fg-secondary, #858585)", fontSize: 12, padding: 8 }}>
            {mode === "feature" ? "Building your feature…" : "Thinking…"}
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div
        style={{
          padding: 8,
          borderTop: "1px solid var(--jw-color-border-default, #3E3E42)",
          display: "flex",
          gap: 8,
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              sendMessage();
            }
          }}
          placeholder={mode === "writing" ? "Ask me to help with your writing…" : "What would you like your editor to do?"}
          style={{
            flex: 1,
            padding: "8px 12px",
            fontSize: 13,
            backgroundColor: "var(--jw-color-bg-primary, #1E1E1E)",
            color: "var(--jw-color-fg-primary, #D4D4D4)",
            border: "1px solid var(--jw-color-border-default, #3E3E42)",
            borderRadius: 6,
            outline: "none",
            fontFamily: "var(--jw-font-editor, monospace)",
          }}
        />
        <button
          onClick={sendMessage}
          disabled={loading || !input.trim()}
          style={{
            padding: "8px 12px",
            fontSize: 13,
            backgroundColor: "var(--jw-color-accent-primary, #0078D4)",
            color: "white",
            border: "none",
            borderRadius: 6,
            cursor: loading || !input.trim() ? "default" : "pointer",
            opacity: loading || !input.trim() ? 0.5 : 1,
          }}
        >
          Send
        </button>
      </div>
    </div>
  );
}
