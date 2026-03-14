# JackWriter — PRD Lite

## 1. MVP Scope

The MVP delivers an end-to-end vertical slice:

- A user can launch `jack tui`, type Markdown, save, and quit.
- A user can launch `jack web`, open a browser, and edit the same file.
- Changes sync in real time via the `wordd` daemon.
- One example plugin (word count) is installed by default.
- Basic file versioning (git-backed snapshots) is available.
- The chat panel is functional for at least "describe a feature → scaffold plugin".

### What Is Explicitly Out of MVP

- Remote/hosted mode
- Plugin marketplace
- Advanced formatting (tables, footnotes, math) — added as plugins post-MVP
- Export to PDF/DOCX — added as plugin post-MVP
- Themes beyond light/dark

---

## 2. User Stories

### US-01: Launch and Type (TUI)

**As** Sam, **I want to** run `jack tui myfile.md` and start typing immediately, **so that** I can capture thoughts with zero friction.

**Acceptance Criteria:**

1. `jack tui myfile.md` opens a full-screen terminal editor with the file loaded (or a new buffer if file doesn't exist).
2. Typing latency is < 16 ms (measured).
3. Cold start is < 500 ms on a modern laptop.
4. The status bar shows filename, cursor position, word count, and mode.
5. Pressing `Ctrl+S` saves; pressing `Ctrl+Q` quits with unsaved-changes warning.

**Edge Cases:**

- File is read-only → status bar shows "[read-only]"; save attempts show an error message with suggestion to save-as.
- File is locked by another `wordd` client → show "[locked by TUI/web]" and offer read-only or force-unlock.
- Terminal is < 80 columns → graceful degradation: hide side panels, show warning.

**Office Usability Checklist:**

- [x] Content over chrome — editor area fills terminal; status bar is one line.
- [x] Keyboard-first — all actions reachable via keyboard shortcuts.
- [x] Discoverability — `Ctrl+/` opens command palette with searchable commands.
- [x] Undo/Redo — `Ctrl+Z` / `Ctrl+Y` work immediately with unlimited history.
- [x] Screentips — hovering/selecting command palette items shows a one-line description.
- [x] Consistent naming — command names match between TUI and web.

---

### US-02: Launch and Type (Web)

**As** Alex, **I want to** open `localhost:7711` in my browser and edit the same file I see in TUI, **so that** I get a richer visual experience when I want it.

**Acceptance Criteria:**

1. `jack web` starts `wordd` (if not running) and opens the default browser.
2. The web UI shows a Markdown editor with live preview pane.
3. Edits from web appear in TUI within 200 ms and vice versa.
4. The web UI works in Chrome, Firefox, Safari (latest two versions).
5. `Ctrl+S` / `Cmd+S` saves; browser tab title shows `*` for unsaved changes.

**Edge Cases:**

- `wordd` is not running → web shows "Connecting to wordd..." with a retry button and instructions to run `jack start`.
- Two browser tabs open the same file → both stay in sync; no data loss.
- Browser goes offline (localhost unreachable) → show "Disconnected" banner; queue edits and reconcile on reconnect.

**Office Usability Checklist:**

- [x] Content over chrome — editor and preview fill viewport; toolbar is compact and collapsible.
- [x] Keyboard-first — Tab order follows: editor → preview → toolbar → panels. All toolbar actions have shortcuts.
- [x] Discoverability — `Ctrl+Shift+P` opens command palette; toolbar buttons have tooltip on hover.
- [x] Undo/Redo — shared undo stack with TUI (via wordd).
- [x] Screentips — every button shows label + shortcut on hover (e.g., "Bold (Ctrl+B)").
- [x] Consistent naming — identical command names and groupings as TUI.

---

### US-03: Real-Time Sync via wordd

**As** Sam, **I want** my TUI and web to always show the same document state, **so that** I can switch contexts freely.

**Acceptance Criteria:**

1. `wordd` maintains a CRDT-backed document model.
2. Any edit from any client is broadcast to all connected clients within 200 ms.
3. Conflicting edits merge automatically without data loss.
4. `wordd` persists the document to disk on every save and auto-saves every 30 s.

**Edge Cases:**

- Client disconnects mid-edit → wordd keeps the last-known state; client reconciles on reconnect.
- wordd crashes → clients show "Daemon lost" error; `jack start` restarts; documents recover from disk.
- Disk full → wordd refuses to auto-save and emits a warning event to all clients.

**Office Usability Checklist:**

- [x] Keep users in control — sync status visible in status bar ("Synced" / "Syncing..." / "Disconnected").
- [x] Undo/Redo — undo is per-client but aware of remote changes (no accidental undo of others' edits in future multi-user).
- [x] No surprise changes — remote edits are visually indicated (subtle highlight for 2 s).

---

### US-04: File Versioning

**As** Sam, **I want** automatic snapshots of my documents, **so that** I can recover from mistakes without manually managing git.

**Acceptance Criteria:**

1. Every save creates a git commit in a hidden `.jackwriter/versions` repo.
2. `jack history myfile.md` lists versions with timestamps and byte-size deltas.
3. `jack restore myfile.md --version <hash>` restores a prior version (creating a new version, not destructive).
4. The TUI and web show a "History" panel listing recent versions.

**Edge Cases:**

- File renamed → version history follows (tracked via inode / content hash).
- Large binary accidentally saved → warn if file > 1 MB; skip auto-versioning for files > 10 MB.
- Corrupt git repo → `jack doctor` detects and rebuilds from file snapshots.

**Office Usability Checklist:**

- [x] Undo/Redo — versioning is the "ultimate undo"; clearly distinguished from in-session undo.
- [x] Discoverability — History panel is accessible via `Ctrl+H` and command palette.
- [x] Keep users in control — restore always creates a new version; never overwrites history.
- [x] Screentips — each version entry shows timestamp, size, and preview on hover/select.

---

### US-05: Command Palette

**As** Sam or Alex, **I want** a searchable command palette, **so that** I can discover and execute any action without memorizing shortcuts.

**Acceptance Criteria:**

1. `Ctrl+/` (TUI) or `Ctrl+Shift+P` (web) opens a fuzzy-searchable command list.
2. Commands show: name, shortcut (if any), one-line description.
3. Commands are grouped by category (File, Edit, View, Plugins, Chat).
4. Typing filters commands in real-time.
5. Enter executes; Esc dismisses.

**Edge Cases:**

- No matching command → show "No results. Try /chat to request a new feature."
- Plugin adds new commands → they appear immediately in the palette under the plugin's category.

**Office Usability Checklist:**

- [x] Discoverability — the palette IS the discoverability mechanism.
- [x] Keyboard-first — fully operable by keyboard; mouse/click optional.
- [x] Consistent naming — command names are verb-noun (e.g., "File: Save", "View: Toggle Preview").
- [x] Screentips — each command row is its own screentip.

---

### US-06: Integrated Chat Panel

**As** Sam, **I want** to open a chat panel inside the editor, describe a feature I need, and have the system build it as a plugin, **so that** I can extend my editor without leaving it.

**Acceptance Criteria:**

1. `Ctrl+J` toggles the chat panel (TUI: right pane; web: right sidebar).
2. I type a feature request in natural language.
3. The system asks at most 3 clarifying questions (one at a time).
4. After confirmation, it generates a plugin spec, shows it for approval, then implements and hot-loads it.
5. The new plugin appears in the command palette and (if UI) in the appropriate panel.

**Edge Cases:**

- Feature request is ambiguous → system asks a clarifying question rather than guessing wrong.
- Generated plugin fails tests → system reports the failure and offers to retry or discard.
- User cancels mid-generation → all artifacts are cleaned up; no partial plugins remain.

**Office Usability Checklist:**

- [x] Keep users in control — every step requires explicit approval before proceeding.
- [x] Content over chrome — chat panel is collapsible; editor never shrinks below 60% width.
- [x] Undo/Redo — "Uninstall last plugin" is a first-class undo action.
- [x] Discoverability — chat panel suggests example requests on first open.
- [x] Screentips — generated plugin shows a summary tooltip in the command palette.

---

### US-07: Word Count Plugin (Default)

**As** Alex, **I want** to see a live word count, **so that** I can track my writing progress.

**Acceptance Criteria:**

1. Word count shows in the status bar by default (words / characters / reading time).
2. Selecting text shows count for selection only.
3. The plugin can be disabled via command palette ("Plugin: Disable Word Count").
4. The plugin serves as the reference implementation for the plugin system.

**Edge Cases:**

- Very large file (100K+ words) → count updates are debounced (every 500 ms).
- Mixed content (code blocks, front matter) → configurable: count all vs. prose only.

**Office Usability Checklist:**

- [x] Content over chrome — status bar integration, not a separate panel.
- [x] Keyboard-first — `Ctrl+Shift+W` toggles word count visibility.
- [x] Screentips — hovering the status bar count shows "Words: X | Chars: Y | ~Z min read".

---

### US-08: Workspace Management

**As** Sam, **I want** to manage multiple documents in a workspace, **so that** I can organize related files together.

**Acceptance Criteria:**

1. `jack init` creates a `.jackwriter/` workspace in the current directory.
2. `jack open` or `jack tui` without a filename opens a file picker.
3. The TUI and web show a file tree panel (toggled via `Ctrl+E`).
4. Workspace settings (`.jackwriter/config.toml`) are human-editable.

**Edge Cases:**

- Nested workspaces → use the closest parent `.jackwriter/` directory.
- No workspace found → create an ephemeral in-memory workspace with a warning.
- Config file is malformed → show error with line number; fall back to defaults.

**Office Usability Checklist:**

- [x] Discoverability — file tree is the primary navigation mechanism.
- [x] Keyboard-first — arrow keys navigate the tree; Enter opens; Delete prompts for confirmation.
- [x] Consistent naming — "Workspace" is always called "Workspace" (not "project" or "folder").
- [x] Keep users in control — deleting a file from the tree asks for confirmation and moves to trash first.

---

### US-09: Basic Markdown Rendering

**As** Alex, **I want** live Markdown preview, **so that** I can see formatted output as I type.

**Acceptance Criteria:**

1. Web: split pane with source left, rendered preview right (togglable).
2. TUI: inline syntax highlighting in the editor buffer; optional preview via `Ctrl+P` in a split pane.
3. Supported elements (MVP): headings, bold, italic, code (inline + block), links, images (web only), lists (ordered + unordered), blockquotes, horizontal rules.
4. Preview scrolls in sync with the editor cursor.

**Edge Cases:**

- Invalid Markdown → render as-is; never hide user content.
- Very long documents → virtualized rendering; only render visible portion.

**Office Usability Checklist:**

- [x] Content over chrome — preview is optional and collapsible.
- [x] Keyboard-first — `Ctrl+P` toggles preview; `Ctrl+\` toggles split orientation.
- [x] Consistent naming — "Preview" in both TUI and web.
- [x] Screentips — preview toolbar shows rendering mode tooltip.

---

## 3. Assumptions & Defaults (Labeled)

| # | Assumption | Rationale |
|---|---|---|
| A1 | CRDT engine: Automerge (Rust) | Mature, Rust-native, handles offline merge well |
| A2 | Git for versioning | Solo dev already knows git; minimal new concepts |
| A3 | TOML for config files | Human-readable, Rust-native serde support |
| A4 | Port 7711 for wordd HTTP | Uncommon port; avoids conflicts |
| A5 | Port 7712 for wordd WebSocket | Adjacent to HTTP port |
| A6 | Plugins are WASM modules | Sandboxed, cross-platform, language-agnostic |
| A7 | MVP targets Linux + macOS | Windows support in v1.1 |
| A8 | No mobile-specific UI | Responsive web covers basic mobile use |
