# JackWriter — Backlog

## Ticket Format

Each ticket includes: **Goal**, **Deliverable**, **Definition of Done (DoD)**, **Estimate** (S/M/L), **Dependencies**, **Risk**, **Office Usability Checklist**, **Security/Privacy Checklist**.

Estimate guide: **S** = < 1 day, **M** = 1–3 days, **L** = 3–5 days.

---

## Epic 1: Core Engine

### T-001: Document Model with CRDT

- **Goal:** Build the foundational document model backed by Automerge CRDT.
- **Deliverable:** `jackwriter-core` crate with `Document` struct supporting create, insert, delete, merge.
- **DoD:** All CRDT operations pass unit tests; merge of concurrent edits is lossless; proptest suite passes.
- **Estimate:** L
- **Dependencies:** None (foundational)
- **Risk:** Automerge API surface is large; may need time to understand optimal usage.
- **Office Usability Checklist:**
  - [x] Undo/Redo — CRDT supports undo at the operation level
  - [x] Keep users in control — no data loss on merge
  - [N/A] Discoverability — engine layer, no UI
  - [N/A] Screentips — engine layer
  - [N/A] Keyboard — engine layer
- **Security/Privacy Checklist:**
  - [x] Document content never leaves the core engine unless explicitly requested
  - [x] No logging of document content in core
  - [x] Memory zeroized on document close (when encryption is enabled)

### T-002: Command Dispatch System

- **Goal:** Build a command registry and dispatch system that all clients share.
- **Deliverable:** `CommandRegistry` in `jackwriter-core` with registration, lookup, fuzzy search, and execution.
- **DoD:** Commands are registerable, searchable, and executable; command palette integration works.
- **Estimate:** M
- **Dependencies:** T-001
- **Risk:** Low — well-understood pattern.
- **Office Usability Checklist:**
  - [x] Discoverability — command registry IS the discoverability system
  - [x] Consistent naming — enforced verb-noun naming convention
  - [x] Keyboard-first — every command can have a keybinding
  - [N/A] Screentips — added by UI layers
  - [x] Undo — command dispatch supports undo registration
- **Security/Privacy Checklist:**
  - [x] Commands are capability-checked before execution
  - [x] Plugin-contributed commands run in sandbox

### T-003: Configuration System

- **Goal:** Parse and manage workspace + global configuration (TOML).
- **Deliverable:** Config parser with defaults, validation, error reporting with line numbers, live reload.
- **DoD:** Valid and invalid configs handled; fallback to defaults on error; config changes broadcast to clients.
- **Estimate:** S
- **Dependencies:** None
- **Risk:** Low.
- **Office Usability Checklist:**
  - [x] Keep users in control — config is human-editable TOML
  - [x] Undo — config changes can be reverted
  - [N/A] Discoverability — config is a file
  - [N/A] Screentips — N/A
  - [N/A] Keyboard — N/A
- **Security/Privacy Checklist:**
  - [x] API keys referenced by env var name, never stored in config
  - [x] Config file permissions checked on load

### T-004: Workspace Manager

- **Goal:** Manage workspace initialization, file discovery, and directory structure.
- **Deliverable:** `WorkspaceManager` handling `.jackwriter/` creation, file listing, nested workspace detection.
- **DoD:** `jack init` creates valid workspace; file tree is accurate; edge cases (nested, missing) handled.
- **Estimate:** M
- **Dependencies:** T-003
- **Risk:** Low.
- **Office Usability Checklist:**
  - [x] Keep users in control — workspace is a visible directory
  - [x] Consistent naming — "Workspace" everywhere
  - [N/A] Discoverability — CLI command `jack init`
  - [N/A] Screentips — N/A
  - [N/A] Keyboard — N/A
- **Security/Privacy Checklist:**
  - [x] Path traversal checks on all file operations
  - [x] Symlink following is disabled by default

---

## Epic 2: Daemon (wordd)

### T-005: HTTP API Server

- **Goal:** Build the axum-based HTTP REST API for wordd.
- **Deliverable:** `jackwriter-daemon` crate with health, docs CRUD, config endpoints.
- **DoD:** All endpoints return correct responses; auth middleware rejects unauthenticated requests; tests pass.
- **Estimate:** M
- **Dependencies:** T-001, T-002, T-003, T-004
- **Risk:** Medium — first time integrating all core components.
- **Office Usability Checklist:**
  - [N/A] Engine layer — no direct UI
  - [x] Keep users in control — clear error messages on all endpoints
- **Security/Privacy Checklist:**
  - [x] Binds to 127.0.0.1 only
  - [x] Bearer token required on all endpoints except /health and /pair
  - [x] Input validation on all parameters
  - [x] Path traversal protection on doc endpoints
  - [x] Rate limiting on auth endpoints

### T-006: WebSocket Server for Document Sync

- **Goal:** Real-time document sync via WebSocket.
- **Deliverable:** WS endpoint that broadcasts Automerge changes to all connected clients.
- **DoD:** Two clients see each other's edits within 200ms; CRDT merge is lossless; reconnection works.
- **Estimate:** L
- **Dependencies:** T-001, T-005
- **Risk:** Medium — CRDT sync over WebSocket is the core technical challenge.
- **Office Usability Checklist:**
  - [x] Keep users in control — sync status visible to clients
  - [x] Undo — edits are per-client undoable
  - [N/A] Discoverability — transparent sync
  - [N/A] Screentips — N/A
  - [N/A] Keyboard — N/A
- **Security/Privacy Checklist:**
  - [x] WS connections require authenticated upgrade
  - [x] Connection limits per token (max 5 concurrent)
  - [x] Message size limits (max 1MB per frame)

### T-007: Authentication & Pairing Flow

- **Goal:** Implement pairing code → JWT token flow.
- **Deliverable:** `/pair` endpoint, token generation, middleware, token file management.
- **DoD:** Pairing flow works end-to-end; expired/invalid tokens rejected; code is single-use and time-limited.
- **Estimate:** M
- **Dependencies:** T-005
- **Risk:** Low — well-understood JWT pattern.
- **Office Usability Checklist:**
  - [x] Keep users in control — pairing is explicit, not automatic
  - [x] Discoverability — pairing code shown in terminal on `jack start`
  - [N/A] Screentips — N/A
  - [N/A] Keyboard — N/A
  - [N/A] Undo — N/A
- **Security/Privacy Checklist:**
  - [x] Pairing code is crypto-random (6 alphanumeric)
  - [x] Code expires after 5 minutes
  - [x] Code is single-use
  - [x] Token file is 0600 permissions
  - [x] JWT secret is memory-only, regenerated on restart

### T-008: Version Manager (Git-backed)

- **Goal:** Automatic document versioning using git.
- **Deliverable:** `VersionManager` using git2-rs; auto-commit on save; history listing; restore.
- **DoD:** Saves create commits; history is accurate; restore creates new version; `jack doctor` rebuilds.
- **Estimate:** M
- **Dependencies:** T-004
- **Risk:** Low — git2-rs is mature.
- **Office Usability Checklist:**
  - [x] Undo — versioning is "ultimate undo"
  - [x] Keep users in control — restore is non-destructive
  - [x] Discoverability — `jack history` and `Ctrl+H`
  - [N/A] Screentips — added by UI layers
  - [N/A] Keyboard — added by UI layers
- **Security/Privacy Checklist:**
  - [x] Version repo is in `.jackwriter/versions/` (not exposed)
  - [x] Version content encrypted if workspace encryption is enabled
  - [x] No version data sent externally

### T-009: Daemon Lifecycle Manager

- **Goal:** Start, stop, restart, status, daemonization, graceful shutdown.
- **Deliverable:** `jack start/stop/restart/status` commands; PID file management; signal handling.
- **DoD:** Daemon starts in background; stops gracefully; status reports correctly; double-start is prevented.
- **Estimate:** S
- **Dependencies:** T-005
- **Risk:** Low — standard daemon patterns.
- **Office Usability Checklist:**
  - [x] Keep users in control — explicit start/stop
  - [N/A] Discoverability — CLI commands
  - [N/A] Screentips — N/A
  - [N/A] Keyboard — N/A
  - [N/A] Undo — N/A
- **Security/Privacy Checklist:**
  - [x] PID file is in user-writable directory
  - [x] Graceful shutdown flushes all data

---

## Epic 3: CLI

### T-010: CLI Framework & Subcommands

- **Goal:** Build the `jack` CLI binary with subcommands.
- **Deliverable:** `jackwriter-cli` crate using clap; subcommands: `init`, `start`, `stop`, `status`, `tui`, `web`, `history`, `restore`, `plugin`, `chat`, `doctor`, `clean`, `purge`.
- **DoD:** All subcommands parse correctly; help text is accurate; shell completions generated.
- **Estimate:** M
- **Dependencies:** T-005
- **Risk:** Low.
- **Office Usability Checklist:**
  - [x] Discoverability — `jack --help` and `jack <cmd> --help`
  - [x] Consistent naming — command names match palette names
  - [N/A] Screentips — help text serves this role
  - [N/A] Keyboard — N/A (CLI)
  - [N/A] Undo — N/A (CLI)
- **Security/Privacy Checklist:**
  - [x] No secrets in help output
  - [x] File operations check permissions

---

## Epic 4: TUI

### T-011: TUI Editor Core

- **Goal:** Full-screen terminal Markdown editor with ratatui.
- **Deliverable:** `jackwriter-tui` crate; text buffer, cursor movement, insert/delete, syntax highlighting.
- **DoD:** User can open, type, navigate, and see highlighted Markdown; typing latency < 16ms.
- **Estimate:** L
- **Dependencies:** T-001, T-002
- **Risk:** High — TUI text editing is complex; cursor movement, scrolling, Unicode handling.
- **Office Usability Checklist:**
  - [x] Content over chrome — editor fills terminal
  - [x] Keyboard-first — all operations via keyboard
  - [x] Undo/Redo — Ctrl+Z / Ctrl+Y
  - [x] Consistent naming — commands match web
  - [x] Screentips — status bar hints show available actions
- **Security/Privacy Checklist:**
  - [x] No document content in logs
  - [x] Terminal state restored on exit (no leftover content on screen)

### T-012: TUI Status Bar

- **Goal:** Status bar showing filename, cursor position, word count, sync status, mode.
- **Deliverable:** Status bar widget; plugin contribution slots.
- **DoD:** All info displays correctly; updates in real-time; plugins can contribute segments.
- **Estimate:** S
- **Dependencies:** T-011
- **Risk:** Low.
- **Office Usability Checklist:**
  - [x] Content over chrome — single line, information-dense
  - [x] Screentips — status bar items show extended info on focus
  - [x] Consistent naming — labels match web status bar
  - [N/A] Keyboard — not directly interactive
  - [N/A] Undo — N/A
- **Security/Privacy Checklist:**
  - [x] Plugin-contributed segments are length-limited (prevent overflow)

### T-013: TUI Command Palette

- **Goal:** Searchable command palette overlay in the TUI.
- **Deliverable:** Popup overlay with fuzzy search, command execution, shortcut display.
- **DoD:** Ctrl+/ opens palette; typing filters; Enter executes; Esc closes; all registered commands appear.
- **Estimate:** M
- **Dependencies:** T-002, T-011
- **Risk:** Low — overlay rendering is straightforward in ratatui.
- **Office Usability Checklist:**
  - [x] Discoverability — this IS discoverability
  - [x] Keyboard-first — fully keyboard-operated
  - [x] Consistent naming — same command names as web
  - [x] Screentips — each item shows description + shortcut
  - [N/A] Undo — N/A
- **Security/Privacy Checklist:**
  - [x] Palette does not expose disabled/hidden commands

### T-014: TUI File Tree Panel

- **Goal:** Toggleable file tree panel in TUI (left side).
- **Deliverable:** Tree widget showing workspace files; arrow key navigation; open on Enter.
- **DoD:** Ctrl+E toggles; navigation works; files open in editor; panel width respects terminal size.
- **Estimate:** M
- **Dependencies:** T-004, T-011
- **Risk:** Low.
- **Office Usability Checklist:**
  - [x] Content over chrome — collapsible; editor reclaims space
  - [x] Keyboard-first — arrow keys, Enter, Delete with confirmation
  - [x] Discoverability — Ctrl+E shown in status bar
  - [x] Consistent naming — "File Tree" in both TUI and web
  - [x] Keep users in control — delete asks for confirmation
- **Security/Privacy Checklist:**
  - [x] Only shows files within workspace (no path traversal)

### T-015: TUI Chat Panel

- **Goal:** Chat panel in TUI (right side) for feature requests.
- **Deliverable:** Split pane with text input, message history, and feature builder integration.
- **DoD:** Ctrl+J toggles; user can type and send; responses display; approval prompts work.
- **Estimate:** M
- **Dependencies:** T-011, T-005
- **Risk:** Medium — text input within a panel can be tricky.
- **Office Usability Checklist:**
  - [x] Content over chrome — collapsible; editor ≥ 60% width
  - [x] Keyboard-first — Ctrl+J toggle; Tab switches between editor and chat
  - [x] Keep users in control — approval prompts are clear
  - [x] Discoverability — example suggestions on first open
  - [N/A] Undo — N/A (chat is append-only)
- **Security/Privacy Checklist:**
  - [x] Chat input is sanitized before sending to LLM
  - [x] Document content not sent unless user explicitly pastes it

### T-016: TUI Markdown Preview

- **Goal:** Optional split-pane Markdown preview in TUI.
- **Deliverable:** Rendered Markdown in a read-only pane; sync-scrolled with editor.
- **DoD:** Ctrl+P toggles; headings, bold, italic, code, lists render; scrolls in sync.
- **Estimate:** M
- **Dependencies:** T-011
- **Risk:** Medium — terminal Markdown rendering is limited; must gracefully degrade.
- **Office Usability Checklist:**
  - [x] Content over chrome — optional, collapsible
  - [x] Keyboard-first — Ctrl+P to toggle
  - [x] Consistent naming — "Preview" same as web
  - [N/A] Screentips — preview is read-only display
  - [N/A] Undo — N/A (read-only)
- **Security/Privacy Checklist:**
  - [x] Preview renders locally; no external resources fetched

---

## Epic 5: Web App

### T-017: Web App Shell & Routing

- **Goal:** React + Vite app shell with routing and wordd API connection.
- **Deliverable:** `packages/web` with Vite config, React Router, API client, auth flow (pairing code entry).
- **DoD:** App loads; connects to wordd; handles auth; shows editor or pairing screen.
- **Estimate:** M
- **Dependencies:** T-005, T-007
- **Risk:** Low.
- **Office Usability Checklist:**
  - [x] Content over chrome — minimal shell; editor fills viewport
  - [x] Discoverability — pairing screen has clear instructions
  - [x] Keep users in control — auth state visible
  - [N/A] Screentips — added in component tickets
  - [N/A] Keyboard — added in component tickets
- **Security/Privacy Checklist:**
  - [x] Token stored in sessionStorage (not localStorage)
  - [x] All API calls use Bearer token
  - [x] CSP headers: no inline scripts, no external resources

### T-018: Web Markdown Editor (CodeMirror 6)

- **Goal:** Markdown editor with syntax highlighting, keybindings, and wordd sync.
- **Deliverable:** CodeMirror 6 integration with Markdown mode, custom keybindings, CRDT sync via WS.
- **DoD:** Editing works; syntax highlighting correct; Ctrl+S saves; sync with TUI works within 200ms.
- **Estimate:** L
- **Dependencies:** T-006, T-017
- **Risk:** Medium — CodeMirror 6 + Automerge integration is non-trivial.
- **Office Usability Checklist:**
  - [x] Content over chrome — editor fills available space
  - [x] Keyboard-first — standard shortcuts (Ctrl+B bold, etc.)
  - [x] Undo/Redo — Ctrl+Z / Ctrl+Y with undo grouping
  - [x] Consistent naming — same commands as TUI
  - [x] Screentips — toolbar buttons have tooltips with shortcuts
- **Security/Privacy Checklist:**
  - [x] No document content sent to external services
  - [x] XSS protection on rendered Markdown (sanitize HTML)

### T-019: Web Live Preview

- **Goal:** Split-pane Markdown preview synced with editor.
- **Deliverable:** React component rendering Markdown to HTML; sync-scrolled with CodeMirror.
- **DoD:** Preview shows formatted Markdown; scroll sync works; all MVP elements render.
- **Estimate:** M
- **Dependencies:** T-018
- **Risk:** Low — markdown-it or similar is well-tested.
- **Office Usability Checklist:**
  - [x] Content over chrome — optional split, collapsible
  - [x] Keyboard-first — Ctrl+P toggles
  - [x] Consistent naming — "Preview"
  - [N/A] Screentips — N/A
  - [N/A] Undo — N/A (read-only)
- **Security/Privacy Checklist:**
  - [x] HTML output sanitized (DOMPurify)
  - [x] No external image loading without user consent

### T-020: Web Toolbar & Command Palette

- **Goal:** Compact toolbar + Ctrl+Shift+P command palette for web.
- **Deliverable:** Toolbar component with tooltips; command palette modal with fuzzy search.
- **DoD:** All core commands accessible; every button has tooltip with shortcut; palette shows all commands.
- **Estimate:** M
- **Dependencies:** T-002, T-018
- **Risk:** Low.
- **Office Usability Checklist:**
  - [x] Discoverability — toolbar + palette = full discoverability
  - [x] Keyboard-first — all actions reachable via keyboard
  - [x] Screentips — every button: "Label (Shortcut)"
  - [x] Consistent naming — verb-noun, matches TUI
  - [x] Content over chrome — toolbar is compact and collapsible
- **Security/Privacy Checklist:**
  - [x] No user data in toolbar analytics

### T-021: Web File Tree Panel

- **Goal:** File tree sidebar for workspace navigation.
- **Deliverable:** React tree component with open/close/delete; connected to wordd API.
- **DoD:** Ctrl+E toggles; files open in editor; tree updates on file changes.
- **Estimate:** M
- **Dependencies:** T-004, T-017
- **Risk:** Low.
- **Office Usability Checklist:**
  - [x] Content over chrome — collapsible sidebar
  - [x] Keyboard-first — arrow keys, Enter, Delete
  - [x] Consistent naming — "File Tree"
  - [x] Keep users in control — delete confirmation dialog
  - [x] Screentips — file items show size, modified date
- **Security/Privacy Checklist:**
  - [x] Only workspace files shown
  - [x] No path traversal in API calls

### T-022: Web Chat Panel

- **Goal:** Chat sidebar for feature requests in web UI.
- **Deliverable:** Chat component with message history, input, approval UI, progress indicators.
- **DoD:** Feature builder pipeline works end-to-end via web chat; same flow as TUI.
- **Estimate:** M
- **Dependencies:** T-015 (protocol compatibility), T-017
- **Risk:** Low — web chat UI is straightforward.
- **Office Usability Checklist:**
  - [x] Content over chrome — collapsible; editor ≥ 60%
  - [x] Keyboard-first — Ctrl+J toggle
  - [x] Keep users in control — approval buttons are large and clear
  - [x] Discoverability — example suggestions shown
  - [N/A] Undo — N/A
- **Security/Privacy Checklist:**
  - [x] Chat input sanitized
  - [x] No document content auto-included in chat

### T-023: Web Status Bar

- **Goal:** Footer status bar matching TUI status bar.
- **Deliverable:** Status bar component with sync status, cursor position, word count, plugin slots.
- **DoD:** Matches TUI layout; plugin contributions render; updates in real-time.
- **Estimate:** S
- **Dependencies:** T-017
- **Risk:** Low.
- **Office Usability Checklist:**
  - [x] Content over chrome — single-line footer
  - [x] Screentips — status items show extended info on hover
  - [x] Consistent naming — matches TUI labels exactly
  - [N/A] Keyboard — not interactive
  - [N/A] Undo — N/A
- **Security/Privacy Checklist:**
  - [x] Plugin-contributed segments HTML-escaped

---

## Epic 6: Plugin System

### T-024: WASM Plugin Runtime

- **Goal:** wasmtime-based plugin runtime with capability enforcement.
- **Deliverable:** Plugin host in `jackwriter-daemon` that loads WASM, enforces capabilities, exposes host functions.
- **DoD:** Plugins load and execute; capabilities enforced; sandbox prevents escape; fuel metering works.
- **Estimate:** L
- **Dependencies:** T-005
- **Risk:** High — WASM host integration is complex; thorough testing required.
- **Office Usability Checklist:**
  - [N/A] Engine layer — no direct UI
  - [x] Keep users in control — capabilities require approval
- **Security/Privacy Checklist:**
  - [x] Deny-all default
  - [x] Memory limit enforced (64MB)
  - [x] CPU fuel metering
  - [x] No ambient authority
  - [x] Capability checks on every host function call

### T-025: Plugin SDK

- **Goal:** Rust SDK crate for authoring plugins.
- **Deliverable:** `jackwriter-plugin-sdk` with host function bindings, derive macros, types, documentation.
- **DoD:** SDK compiles to WASM; host functions callable; documentation covers all APIs.
- **Estimate:** M
- **Dependencies:** T-024
- **Risk:** Medium — API design must be stable and ergonomic.
- **Office Usability Checklist:**
  - [N/A] SDK, not UI
- **Security/Privacy Checklist:**
  - [x] SDK cannot bypass capability checks
  - [x] SDK types prevent common mistakes (e.g., path traversal)

### T-026: Word Count Plugin (Reference Implementation)

- **Goal:** Ship a default word count plugin as the reference implementation.
- **Deliverable:** `plugins/word-count/` with manifest, source, tests, compiled WASM.
- **DoD:** Status bar shows word count; selection count works; configurable; serves as documentation.
- **Estimate:** S
- **Dependencies:** T-024, T-025
- **Risk:** Low.
- **Office Usability Checklist:**
  - [x] Content over chrome — status bar only
  - [x] Keyboard-first — Ctrl+Shift+W toggles
  - [x] Screentips — hover shows "Words: X | Chars: Y | ~Z min read"
  - [x] Consistent naming — "Word Count" everywhere
  - [N/A] Undo — N/A (read-only display)
- **Security/Privacy Checklist:**
  - [x] Only `read_document` and `ui_status_bar` capabilities
  - [x] No filesystem or network access

### T-027: Plugin Install / Uninstall CLI

- **Goal:** `jack plugin install/uninstall/list/enable/disable` commands.
- **Deliverable:** CLI subcommands for full plugin lifecycle management.
- **DoD:** Install from local path works; uninstall cleans up; list shows status; enable/disable toggles.
- **Estimate:** S
- **Dependencies:** T-024, T-010
- **Risk:** Low.
- **Office Usability Checklist:**
  - [x] Discoverability — `jack plugin --help`
  - [x] Keep users in control — uninstall asks confirmation
  - [N/A] Screentips — CLI help text
  - [N/A] Keyboard — N/A (CLI)
  - [x] Undo — disable is reversible
- **Security/Privacy Checklist:**
  - [x] Hash verification on install
  - [x] Capability approval prompt on install

---

## Epic 7: Agentic Feature Builder

### T-028: Chat Protocol & Pipeline

- **Goal:** Implement the chat → clarify → spec → plan → implement → test → review → gate → load pipeline.
- **Deliverable:** Chat handler in wordd that orchestrates all pipeline steps.
- **DoD:** Full pipeline works via both TUI and web; approval gates function; generated plugins install.
- **Estimate:** L
- **Dependencies:** T-024, T-025, T-015, T-022
- **Risk:** High — LLM integration, code generation, test execution, hot-loading all in one pipeline.
- **Office Usability Checklist:**
  - [x] Keep users in control — 3 approval gates
  - [x] Discoverability — example suggestions
  - [x] Content over chrome — chat panel is collapsible
  - [x] Undo — `jack undo-last-plugin`
  - [N/A] Screentips — chat messages are self-explanatory
- **Security/Privacy Checklist:**
  - [x] Prompt injection defenses active
  - [x] Generated code undergoes security review
  - [x] Document content not sent to LLM
  - [x] API key never logged
  - [x] Rate limiting on chat

### T-029: LLM Integration Layer

- **Goal:** Abstraction layer for LLM providers (Anthropic, OpenAI, local).
- **Deliverable:** `LlmClient` trait with Anthropic implementation; config for model/key.
- **DoD:** Can send structured prompts and receive structured responses; errors handled; key stored securely.
- **Estimate:** M
- **Dependencies:** T-003
- **Risk:** Medium — API rate limits, error handling, prompt engineering.
- **Office Usability Checklist:**
  - [N/A] Backend layer
- **Security/Privacy Checklist:**
  - [x] API key read from env var only
  - [x] API key never logged
  - [x] Requests go over HTTPS
  - [x] No document content in prompts (unless user-initiated)

### T-030: Code Generation Templates

- **Goal:** Templates for generating plugin manifest, source, and tests from a spec.
- **Deliverable:** Template system that produces valid Rust plugin code from structured spec.
- **DoD:** Generated code compiles; tests pass; manifest is valid; templates cover all plugin types.
- **Estimate:** M
- **Dependencies:** T-025
- **Risk:** Medium — template quality directly affects user experience.
- **Office Usability Checklist:**
  - [x] Generated plugins include tooltips and keyboard shortcuts
  - [x] Generated plugins follow verb-noun naming
  - [N/A] Other checklist items — this is code generation infrastructure
- **Security/Privacy Checklist:**
  - [x] Templates enforce minimal capabilities
  - [x] Generated code scanned for suspicious patterns

---

## Epic 8: Design System

### T-031: Shared Design Tokens

- **Goal:** JSON design tokens that generate CSS variables (web) and Rust constants (TUI).
- **Deliverable:** `packages/shared-tokens/` with token definitions and build scripts.
- **DoD:** Tokens generate valid CSS and Rust; web and TUI use the same values; light/dark themes.
- **Estimate:** M
- **Dependencies:** None
- **Risk:** Low.
- **Office Usability Checklist:**
  - [x] Content over chrome — spacing tokens enforce generous content areas
  - [x] Consistent naming — token names are the shared vocabulary
  - [N/A] Keyboard — N/A
  - [N/A] Screentips — N/A
  - [N/A] Undo — N/A
- **Security/Privacy Checklist:**
  - [x] No user data in tokens

### T-032: Tooltip / Screentip System

- **Goal:** Unified tooltip system for both TUI and web.
- **Deliverable:** Tooltip registry; TUI help-line renderer; web tooltip component.
- **DoD:** Every actionable control has a tooltip; tooltips show label + shortcut; consistent timing.
- **Estimate:** M
- **Dependencies:** T-031, T-011, T-017
- **Risk:** Low.
- **Office Usability Checklist:**
  - [x] Screentips — this IS the screentip system
  - [x] Discoverability — tooltips enhance discoverability
  - [x] Consistent naming — tooltips use command palette names
  - [N/A] Keyboard — N/A
  - [N/A] Undo — N/A
- **Security/Privacy Checklist:**
  - [x] Plugin tooltips are HTML-escaped (web)

---

## Epic 9: Encryption & Security

### T-033: Encryption at Rest

- **Goal:** Optional workspace encryption with XChaCha20-Poly1305.
- **Deliverable:** Key derivation, encryption/decryption of document files and version blobs.
- **DoD:** `jack init --encrypt` works; documents are encrypted on disk; passphrase unlock works.
- **Estimate:** L
- **Dependencies:** T-001, T-004
- **Risk:** High — cryptography must be correct; key management is critical.
- **Office Usability Checklist:**
  - [x] Keep users in control — encryption is opt-in; passphrase is user-chosen
  - [x] Discoverability — `jack init --encrypt` in help
  - [N/A] Screentips — N/A
  - [N/A] Keyboard — N/A
  - [x] Undo — decryption is always possible with passphrase
- **Security/Privacy Checklist:**
  - [x] Argon2id key derivation
  - [x] DEK zeroized on lock
  - [x] Passphrase never stored or logged
  - [x] Encrypted at blob level in git

### T-034: Secrets Scanning Pre-Commit Hook

- **Goal:** Prevent accidental secret commits.
- **Deliverable:** Pre-commit hook script + CI check.
- **DoD:** Hook catches test API keys; CI catches secrets in PRs; false positive rate < 5%.
- **Estimate:** S
- **Dependencies:** None
- **Risk:** Low.
- **Office Usability Checklist:**
  - [N/A] Developer tooling
- **Security/Privacy Checklist:**
  - [x] Prevents accidental secret exposure
  - [x] Configurable exclusions for test data

### T-035: Dependency Auditing CI

- **Goal:** Automated dependency vulnerability scanning.
- **Deliverable:** CI jobs running `cargo audit`, `npm audit`, `cargo deny`.
- **DoD:** CI blocks PRs with known vulnerabilities; nightly scan on main.
- **Estimate:** S
- **Dependencies:** None
- **Risk:** Low.
- **Office Usability Checklist:**
  - [N/A] Developer tooling
- **Security/Privacy Checklist:**
  - [x] Supply chain risk mitigation
  - [x] License compliance checking

---

## Epic 10: Testing Infrastructure

### T-036: TUI E2E Test Harness

- **Goal:** PTY-based test harness for TUI end-to-end testing.
- **Deliverable:** `TuiHarness` struct that launches TUI in a PTY, sends keys, reads screen.
- **DoD:** Can open TUI, type, verify screen content, and quit; used by E2E tests.
- **Estimate:** M
- **Dependencies:** T-011
- **Risk:** Medium — PTY handling varies across OS.
- **Office Usability Checklist:**
  - [N/A] Test infrastructure
- **Security/Privacy Checklist:**
  - [N/A] Test infrastructure

### T-037: Performance Benchmark Suite

- **Goal:** criterion-based benchmarks for latency, startup, memory.
- **Deliverable:** Benchmark crate with all performance targets as tests.
- **DoD:** `cargo bench` runs all benchmarks; results compared to baselines; regressions detected.
- **Estimate:** S
- **Dependencies:** T-001, T-011
- **Risk:** Low.
- **Office Usability Checklist:**
  - [N/A] Test infrastructure
- **Security/Privacy Checklist:**
  - [N/A] Test infrastructure

### T-038: Web E2E Test Suite (Playwright)

- **Goal:** Playwright-based E2E tests for web app.
- **Deliverable:** Playwright tests for core web workflows.
- **DoD:** Tests run in CI; cover open/type/save, sync, command palette, panels.
- **Estimate:** M
- **Dependencies:** T-017, T-018
- **Risk:** Low — Playwright is well-documented.
- **Office Usability Checklist:**
  - [N/A] Test infrastructure (but tests verify usability)
- **Security/Privacy Checklist:**
  - [N/A] Test infrastructure

---

## Epic 11: Auto-Optimization & Maintenance

### T-039: Idle Auto-Optimization

- **Goal:** On idle, run indexing, cache cleanup, and perf snapshot.
- **Deliverable:** Idle detector in wordd; optimization tasks; logging.
- **DoD:** After 5 min idle: index rebuilt, cache cleaned, perf logged; no behavioral changes.
- **Estimate:** S
- **Dependencies:** T-005
- **Risk:** Low.
- **Office Usability Checklist:**
  - [x] Keep users in control — optimization is silent but non-behavioral
  - [N/A] Others — background process
- **Security/Privacy Checklist:**
  - [x] No document content in optimization logs
  - [x] No behavioral changes without user approval

### T-040: `jack doctor` Diagnostic Tool

- **Goal:** Detect and repair workspace issues.
- **Deliverable:** `jack doctor` command that checks index, git repo, config, plugins.
- **DoD:** Detects common issues; repairs what's safe; reports what needs manual intervention.
- **Estimate:** S
- **Dependencies:** T-004, T-008
- **Risk:** Low.
- **Office Usability Checklist:**
  - [x] Keep users in control — reports findings before acting
  - [x] Discoverability — `jack doctor` in help
  - [N/A] Others
- **Security/Privacy Checklist:**
  - [x] Doctor output does not include document content

---

## Epic 12: Shared Protocol

### T-041: TypeScript API Client (Auto-Generated)

- **Goal:** TypeScript types and API client matching the Rust API.
- **Deliverable:** `packages/shared-protocol/` with generated types and fetch/WS wrappers.
- **DoD:** Types match Rust exactly; web app uses this client; changes to Rust API auto-update TS.
- **Estimate:** M
- **Dependencies:** T-005
- **Risk:** Low — tooling like `typeshare` or OpenAPI generators exist.
- **Office Usability Checklist:**
  - [N/A] Developer infrastructure
- **Security/Privacy Checklist:**
  - [x] Types enforce correct auth header usage

---

## Week 1 Sprint (End-to-End Slice)

| Ticket | Title | Estimate | Rationale |
|---|---|---|---|
| **T-001** | Document Model with CRDT | L | Foundational — everything depends on this |
| **T-003** | Configuration System | S | Quick win; needed by daemon and clients |
| **T-004** | Workspace Manager | M | Needed before any file operations |
| **T-005** | HTTP API Server | M | Core infrastructure for all clients |
| **T-011** | TUI Editor Core | L | Primary user interface |
| **T-017** | Web App Shell & Routing | M | Parallel with TUI work |
| **T-018** | Web Markdown Editor | L | End-to-end web editing |
| **T-031** | Shared Design Tokens | M | Establishes shared UX language early |
| **T-026** | Word Count Plugin | S | Validates plugin system minimally |

**Sprint Goal:** A user can `jack tui` to open a Markdown file, type, save, and see the same file in a browser via `jack web`. A word count shows in the status bar. Design tokens ensure TUI and web share the same visual language.

**Note:** T-006 (WebSocket sync) is deferred to Week 2 — Week 1 uses polling or REST for sync as a simplification. T-024 (WASM runtime) is partially needed for T-026 but can be simplified for Week 1 (load a pre-compiled WASM without full capability system).
