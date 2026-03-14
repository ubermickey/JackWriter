import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { Editor } from "./editor/Editor";
import { StatusBar } from "./ui/StatusBar";
import { FileTree } from "./ui/FileTree";
import { CommandPalette, Command } from "./ui/CommandPalette";
import { MarkdownPreview } from "./ui/MarkdownPreview";
import { ChatPanel } from "./ui/ChatPanel";
import { FEATURES } from "./features/registry";
import type { Feature } from "./features/types";
import { api, Document } from "./api/client";
import { useJackWebSocket } from "./api/ws";

function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

export function App() {
  const [doc, setDoc] = useState<Document | null>(null);
  const [content, setContent] = useState("");
  const [saveStatus, setSaveStatus] = useState<"saved" | "modified" | "saving">("saved");
  const [wordCount, setWordCount] = useState(0);
  const [charCount, setCharCount] = useState(0);
  const [cursorLine, setCursorLine] = useState(1);
  const [cursorCol, setCursorCol] = useState(1);
  const [connected, setConnected] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [selectedText, setSelectedText] = useState("");
  const [activeFeature, setActiveFeature] = useState<{ feature: Feature; text: string } | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const contentRef = useRef(content);
  const isRemoteUpdate = useRef(false);

  contentRef.current = content;

  // WebSocket real-time sync
  const { sendUpdate, sendCursor, wsConnected } = useJackWebSocket({
    docId: doc?.id ?? null,
    onRemoteUpdate: useCallback((remoteContent: string) => {
      isRemoteUpdate.current = true;
      setContent(remoteContent);
      setWordCount(countWords(remoteContent));
      setCharCount(remoteContent.length);
      setSaveStatus("saved");
    }, []),
  });

  // Load the first document on mount
  useEffect(() => {
    api
      .listDocs()
      .then((docs) => {
        if (docs.length > 0) return api.getDoc(docs[0].id);
        return api.createDoc("untitled.md", "");
      })
      .then((d) => {
        setDoc(d);
        setContent(d.content);
        setWordCount(d.word_count);
        setCharCount(d.characters);
        setConnected(true);
      })
      .catch(() => setConnected(false));
  }, []);

  const loadDoc = useCallback(async (id: string) => {
    try {
      const d = await api.getDoc(id);
      setDoc(d);
      setContent(d.content);
      setWordCount(d.word_count);
      setCharCount(d.characters);
      setSaveStatus("saved");
    } catch {
      // ignore
    }
  }, []);

  const createNewDoc = useCallback(async () => {
    const name = prompt("Document name (e.g. notes.md):");
    if (!name) return;
    const filename = name.endsWith(".md") ? name : `${name}.md`;
    const d = await api.createDoc(filename, "");
    setDoc(d);
    setContent(d.content);
    setWordCount(0);
    setCharCount(0);
    setSaveStatus("saved");
    setRefreshKey((k) => k + 1);
  }, []);

  const doSave = useCallback(
    async (text?: string) => {
      if (!doc) return;
      const c = text ?? contentRef.current;
      setSaveStatus("saving");
      try {
        const updated = await api.updateDoc(doc.id, c);
        setDoc(updated);
        setSaveStatus("saved");
      } catch {
        setSaveStatus("modified");
      }
    },
    [doc],
  );

  const handleChange = useCallback(
    (value: string) => {
      setContent(value);
      setSaveStatus("modified");
      setWordCount(countWords(value));
      setCharCount(value.length);

      if (isRemoteUpdate.current) {
        isRemoteUpdate.current = false;
        return;
      }

      sendUpdate(value);

      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => doSave(value), 1000);
    },
    [doSave, sendUpdate],
  );

  const handleCursorChange = useCallback(
    (line: number, col: number) => {
      setCursorLine(line);
      setCursorCol(col);
      sendCursor(line, col);
    },
    [sendCursor],
  );

  // Global keyboard shortcut for command palette
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === "p") {
        e.preventDefault();
        setShowPreview((p) => !p);
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === "c") {
        e.preventDefault();
        setShowChat((c) => !c);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const commands: Command[] = useMemo(
    () => [
      { id: "save", label: "Save Document", shortcut: "Cmd+S", action: () => doSave() },
      { id: "new-doc", label: "New Document", shortcut: "Cmd+N", action: () => createNewDoc() },
      {
        id: "toggle-preview",
        label: "Toggle Markdown Preview",
        shortcut: "Cmd+Shift+P",
        action: () => setShowPreview((p) => !p),
      },
      {
        id: "toggle-chat",
        label: "Toggle Chat Panel",
        shortcut: "Cmd+Shift+C",
        action: () => setShowChat((c) => !c),
      },
    ],
    [doSave, createNewDoc],
  );

  if (!connected) {
    return (
      <div
        style={{
          height: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "var(--jw-color-bg-primary, #0c0b12)",
          color: "var(--jw-color-fg-primary, #ddd5c4)",
          fontFamily: "system-ui, sans-serif",
          gap: 16,
        }}
      >
        <h1 style={{ fontSize: 24 }}>Cannot connect to wordd</h1>
        <p>
          Run <code style={{ color: "#4FC1FF" }}>jack start</code> to start the daemon.
        </p>
        <button
          onClick={() => window.location.reload()}
          style={{
            padding: "8px 16px",
            background: "var(--jw-color-accent-primary)",
            color: "var(--jw-color-bg-primary)",
            border: "none",
            borderRadius: 6,
            cursor: "pointer",
          }}
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100vh",
        backgroundColor: "var(--jw-color-bg-primary, #1E1E1E)",
      }}
    >
      <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>
        <FileTree
          activeDocId={doc?.id ?? null}
          onSelectDoc={loadDoc}
          onNewDoc={createNewDoc}
          refreshKey={refreshKey}
        />
        <div style={{ flex: 1, overflow: "hidden", display: "flex" }}>
          <div style={{ flex: 1, overflow: "hidden" }}>
            <Editor
              content={content}
              onChange={handleChange}
              onSave={() => doSave()}
              onCursorChange={handleCursorChange}
              onSelectionChange={setSelectedText}
            />
          </div>
          {showPreview && <MarkdownPreview content={content} />}
        </div>
        {showChat && (
          <ChatPanel
            onInsertContent={(text) => {
              const newContent = content + "\n" + text;
              setContent(newContent);
              handleChange(newContent);
            }}
          />
        )}
      </div>
      <StatusBar
        filename={doc?.name ?? "untitled.md"}
        wordCount={wordCount}
        charCount={charCount}
        cursorLine={cursorLine}
        cursorCol={cursorCol}
        saveStatus={saveStatus}
        wsConnected={wsConnected}
      />
      <CommandPalette
        commands={commands}
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
      />

      {/* Feature pills: one per matching feature in the registry */}
      {selectedText.length > 0 &&
        FEATURES.filter((f) => f.detect(selectedText)).map((f, i) => (
          <button
            key={f.id}
            onClick={() => {
              if (f.action.kind === "modal") {
                setActiveFeature({ feature: f, text: selectedText });
              } else if (f.action.kind === "replace") {
                const transformed = f.action.transform(selectedText);
                const newContent = content.replace(selectedText, transformed);
                setContent(newContent);
                handleChange(newContent);
              } else if (f.action.kind === "insert") {
                const inserted = f.action.build(selectedText);
                const newContent = content + "\n" + inserted;
                setContent(newContent);
                handleChange(newContent);
              }
            }}
            style={{
              position: "fixed",
              bottom: 40,
              left: `calc(50% + ${i * 168 - (FEATURES.filter((f2) => f2.detect(selectedText)).length - 1) * 84}px)`,
              transform: "translateX(-50%)",
              padding: "6px 16px",
              fontSize: 12,
              background: "var(--jw-color-bg-secondary)",
              border: "1px solid var(--jw-color-accent-primary)",
              color: "var(--jw-color-accent-primary)",
              borderRadius: 20,
              cursor: "pointer",
              zIndex: 90,
              boxShadow: "0 4px 16px rgba(0,0,0,0.5)",
              fontFamily: "var(--jw-font-ui)",
              letterSpacing: "0.02em",
              animation: "jw-pill-in 0.15s ease-out",
            }}
          >
            {f.label}
          </button>
        ))}

      {/* Anime cloud avatar — always-visible chat entry point */}
      <button
        onClick={() => setShowChat((c) => !c)}
        title="Ask Claude (Cmd+Shift+C)"
        style={{
          position: "fixed",
          bottom: 28,
          right: showChat ? 332 : 14,
          width: 56,
          height: 44,
          background: "none",
          border: "none",
          cursor: "pointer",
          zIndex: 100,
          transition: "right 0.22s cubic-bezier(.4,0,.2,1)",
          animation: "jw-bob 3.6s ease-in-out infinite",
          padding: 0,
          filter: showChat ? "drop-shadow(0 0 8px rgba(200,123,138,0.55))" : "drop-shadow(0 2px 6px rgba(0,0,0,0.5))",
        }}
      >
        <svg viewBox="0 0 56 42" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ width: 56, height: 44 }}>
          {/* Cloud body */}
          <ellipse cx="28" cy="34" rx="24" ry="9" fill={showChat ? "#f0c8d0" : "#e8e2f2"} />
          <circle cx="16" cy="25" r="11" fill={showChat ? "#f0c8d0" : "#e8e2f2"} />
          <circle cx="28" cy="19" r="13" fill={showChat ? "#f0c8d0" : "#e8e2f2"} />
          <circle cx="40" cy="24" r="10" fill={showChat ? "#f0c8d0" : "#e8e2f2"} />
          {showChat ? (
            /* Happy squint eyes when active */
            <>
              <path d="M20 27 Q23 24 26 27" stroke="#2a1e38" strokeWidth="1.8" fill="none" strokeLinecap="round" />
              <path d="M30 27 Q33 24 36 27" stroke="#2a1e38" strokeWidth="1.8" fill="none" strokeLinecap="round" />
              <path d="M24 32 Q28 35.5 32 32" stroke="#2a1e38" strokeWidth="1.5" fill="none" strokeLinecap="round" />
            </>
          ) : (
            /* Normal eyes at rest */
            <>
              <circle cx="23" cy="27" r="2.4" fill="#2a1e38" />
              <circle cx="33" cy="27" r="2.4" fill="#2a1e38" />
              <circle cx="23.9" cy="26.1" r="0.85" fill="white" />
              <circle cx="33.9" cy="26.1" r="0.85" fill="white" />
              <path d="M25 31.5 Q28 34.5 31 31.5" stroke="#2a1e38" strokeWidth="1.4" fill="none" strokeLinecap="round" />
            </>
          )}
        </svg>
      </button>

      {/* Active feature modal — rendered dynamically from the registry */}
      {activeFeature !== null && activeFeature.feature.action.kind === "modal" && (() => {
        const Modal = activeFeature.feature.action.component;
        return (
          <Modal
            selectedText={activeFeature.text}
            onInsert={(md) => {
              const newContent = content + "\n" + md;
              setContent(newContent);
              handleChange(newContent);
            }}
            onClose={() => setActiveFeature(null)}
          />
        );
      })()}
    </div>
  );
}
