# JackWriter — Architecture

## 1. System Overview (ASCII Diagram)

```
┌─────────────────────────────────────────────────────────────────────┐
│                        USER INTERFACES                              │
│                                                                     │
│  ┌──────────┐   ┌──────────────┐   ┌────────────────────────────┐  │
│  │  CLI      │   │  TUI         │   │  Web App                   │  │
│  │  (jack)   │   │  (jack tui)  │   │  (jack web → browser)      │  │
│  │           │   │              │   │                            │  │
│  │ Rust      │   │ Rust         │   │ TypeScript / React         │  │
│  │ clap      │   │ ratatui      │   │ Vite + CodeMirror 6        │  │
│  │           │   │ crossterm    │   │                            │  │
│  └─────┬─────┘   └──────┬───────┘   └────────────┬───────────────┘  │
│        │                │                        │                  │
│        │     HTTP/WS    │      HTTP/WS           │   HTTP/WS       │
│        │    :7711/:7712 │     :7711/:7712        │  :7711/:7712    │
└────────┼────────────────┼────────────────────────┼──────────────────┘
         │                │                        │
         ▼                ▼                        ▼
┌─────────────────────────────────────────────────────────────────────┐
│                         wordd DAEMON                                │
│                                                                     │
│  ┌────────────┐  ┌────────────┐  ┌────────────┐  ┌──────────────┐ │
│  │ API Server │  │ Doc Engine │  │ Plugin Host│  │ Version Mgr  │ │
│  │            │  │            │  │            │  │              │ │
│  │ axum       │  │ Automerge  │  │ wasmtime   │  │ git2-rs      │ │
│  │ tower      │  │ CRDT       │  │ sandbox    │  │ snapshots    │ │
│  │ tokio-     │  │            │  │ cap-std    │  │              │ │
│  │ tungstenite│  │            │  │            │  │              │ │
│  └─────┬──────┘  └─────┬──────┘  └─────┬──────┘  └──────┬───────┘ │
│        │               │               │                │         │
│        ▼               ▼               ▼                ▼         │
│  ┌──────────────────────────────────────────────────────────────┐  │
│  │                    Core Engine (lib)                          │  │
│  │                                                              │  │
│  │  Document Model │ Command Dispatch │ Event Bus │ Config Mgr  │  │
│  │  Index/Search   │ Workspace Mgr    │ Migration │ Secrets     │  │
│  └──────────────────────────────────────────────────────────────┘  │
│                                                                     │
│  ┌──────────────────────────────────────────────────────────────┐  │
│  │                    Storage Layer                              │  │
│  │                                                              │  │
│  │  Filesystem (docs)  │  SQLite (index/meta)  │  Git (versions)│  │
│  │  .jackwriter/       │  .jackwriter/index.db  │  .jw/versions/ │  │
│  └──────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────┘

Legend:
  CLI   = Non-interactive commands (jack save, jack history, jack plugin install)
  TUI   = Full-screen terminal editor (ratatui)
  Web   = Browser-based editor (React + CodeMirror 6)
  wordd = Headless daemon that owns workspace state
```

## 2. Monorepo Layout

```
JackWriter/
├── Cargo.toml                  # Workspace root (Rust)
├── package.json                # pnpm workspace root (JS/TS)
├── pnpm-workspace.yaml
├── crates/
│   ├── jackwriter-core/        # Pure library: document model, CRDT, commands
│   ├── jackwriter-daemon/      # wordd binary: API server, plugin host, versioning
│   ├── jackwriter-cli/         # jack binary: CLI subcommands
│   ├── jackwriter-tui/         # TUI binary: ratatui frontend
│   └── jackwriter-plugin-sdk/  # Plugin authoring SDK (Rust → WASM)
├── packages/
│   ├── web/                    # React + Vite web app
│   ├── shared-protocol/        # TypeScript types matching Rust API (auto-generated)
│   └── shared-tokens/          # Design tokens (JSON → CSS vars + TUI constants)
├── plugins/
│   └── word-count/             # Default plugin (Rust → WASM)
├── docs/                       # This documentation
├── tests/
│   ├── integration/            # Cross-crate integration tests
│   ├── e2e/                    # Full-stack e2e (TUI + web + wordd)
│   └── perf/                   # Performance benchmarks
└── .jackwriter/                # Example workspace (gitignored)
```

## 3. Technology Choices & Justification

| Layer | Choice | Why (Solo Dev) |
|---|---|---|
| Core engine | Rust | Safety, speed, single binary deployment, excellent WASM target |
| CRDT | Automerge-rs | Mature Rust library, handles offline merge, document-level granularity |
| Daemon HTTP | axum + tower | Async, composable middleware, Tokio ecosystem |
| Daemon WS | tokio-tungstenite | Lightweight, integrates with axum |
| TUI framework | ratatui + crossterm | Active community, cross-platform terminal rendering |
| CLI framework | clap (derive) | Declarative, auto-generates help/completions |
| Web framework | React 18 + Vite | Fast HMR, huge ecosystem, familiar |
| Web editor | CodeMirror 6 | Extensible, performant, Markdown mode built-in |
| Plugin sandbox | wasmtime + cap-std | WASI-based, capability-oriented, memory-safe |
| Versioning | git2-rs (libgit2) | No external git dependency; programmatic control |
| Index/metadata | SQLite (rusqlite) | Embedded, zero-config, ACID |
| Config format | TOML | Readable, Rust-native serde support |
| Design tokens | JSON (style-dictionary) | Shared source of truth → CSS vars + Rust constants |
| Serialization | serde + JSON (API), MessagePack (internal) | JSON for debugging; MessagePack for speed |

## 4. API Protocol Design

### 4.1 Transport

- **HTTP REST** on port `7711` — stateless operations (file CRUD, config, plugin management).
- **WebSocket** on port `7712` — stateful streams (document sync, events, chat).
- Both require a **bearer token** obtained via the pairing flow (see Security doc).

### 4.2 Authentication & Pairing

```
1. User runs `jack start` → wordd generates a one-time pairing code (6 alphanumeric chars).
2. Pairing code is displayed in terminal AND written to ~/.jackwriter/pairing.
3. Web client prompts for pairing code on first connect.
4. On valid code → wordd issues a JWT (HS256, 24h expiry, auto-refresh).
5. Subsequent requests use Authorization: Bearer <jwt>.
6. CLI/TUI read the token from ~/.jackwriter/token (file permission 0600).
```

### 4.3 Core REST Endpoints

| Method | Path | Description |
|---|---|---|
| GET | /api/v1/health | Daemon health check |
| GET | /api/v1/workspace | Workspace metadata |
| GET | /api/v1/docs | List documents |
| GET | /api/v1/docs/:id | Get document content |
| PUT | /api/v1/docs/:id | Update document |
| POST | /api/v1/docs | Create document |
| DELETE | /api/v1/docs/:id | Move to trash |
| GET | /api/v1/docs/:id/history | Version history |
| POST | /api/v1/docs/:id/restore | Restore version |
| GET | /api/v1/plugins | List plugins |
| POST | /api/v1/plugins | Install plugin |
| DELETE | /api/v1/plugins/:id | Uninstall plugin |
| POST | /api/v1/chat | Send chat message |
| GET | /api/v1/config | Get configuration |
| PUT | /api/v1/config | Update configuration |

### 4.4 WebSocket Events

```
Client → Server:
  { "type": "doc.edit",    "doc_id": "...", "changes": <Automerge changes> }
  { "type": "doc.cursor",  "doc_id": "...", "position": { "line": N, "col": N } }
  { "type": "chat.send",   "message": "..." }

Server → Client:
  { "type": "doc.sync",    "doc_id": "...", "changes": <Automerge changes> }
  { "type": "doc.cursors",  "doc_id": "...", "cursors": [...] }
  { "type": "chat.reply",  "message": "...", "step": "clarify|spec|plan|implement|test|review|done" }
  { "type": "plugin.loaded",  "plugin_id": "..." }
  { "type": "plugin.error",   "plugin_id": "...", "error": "..." }
  { "type": "system.status",  "status": "synced|syncing|disconnected|error" }
  { "type": "system.warning", "message": "..." }
```

## 5. Data Map & Storage

### 5.1 Workspace Directory Structure

```
.jackwriter/
├── config.toml           # User-editable workspace config
├── index.db              # SQLite: file index, search, metadata
├── index.db-wal          # SQLite WAL
├── token                 # JWT for API auth (0600 perms)
├── pairing               # One-time pairing code (deleted after use)
├── versions/             # Bare git repo for document versioning
│   └── .git/
├── plugins/              # Installed WASM plugin binaries
│   ├── word-count.wasm
│   └── manifests/
│       └── word-count.toml
├── cache/                # Render cache, search index cache
├── logs/                 # Daemon logs (no doc content; see security doc)
│   └── wordd.log
└── encryption/           # Key material (0600 perms)
    └── workspace.key     # Symmetric key for encryption at rest
```

### 5.2 Data Retention

| Data | Retention | PII? |
|---|---|---|
| Document content | Forever (user-controlled) | Potentially yes |
| Version history | Forever (user-controlled); `jack prune` to trim | Potentially yes |
| SQLite index | Rebuilt on demand; stale entries purged weekly | Filenames only |
| Daemon logs | 7 days, rotated | Never contains doc content |
| Plugin cache | Cleared on `jack clean` or auto-cleanup on idle | No |
| Pairing codes | Deleted after use or after 5 min | No |
| JWTs | 24h expiry; old tokens invalidated on new pairing | No |
| Chat history | Per-session only; not persisted by default | May contain user intent |

### 5.3 PII Handling

- **Document content is PII.** It is stored only on the user's filesystem.
- **Logs never contain document content.** Log entries reference doc IDs, not text.
- **Telemetry is opt-in.** If enabled, only anonymous usage counts (commands invoked, not content).
- **No cloud sync in v1.** All data stays on localhost.

## 6. Failure Modes & Recovery

| Failure | Detection | Recovery | User Experience |
|---|---|---|---|
| wordd crash | Client WS disconnects | Auto-restart via systemd/launchd or manual `jack start` | "Daemon lost — reconnecting..." |
| SQLite corruption | Open fails / checksum error | `jack doctor` rebuilds index from filesystem | "Index damaged — rebuilding..." |
| Git repo corruption | git2 operation fails | `jack doctor` re-inits from current files | "Version history reset — current files safe" |
| Disk full | Write returns ENOSPC | Refuse auto-save; warn user; suggest cleanup | "Disk full — save disabled" |
| Plugin crash (WASM trap) | wasmtime returns trap | Disable plugin; notify user | "Plugin X crashed — disabled" |
| Network unreachable (remote mode) | TCP timeout | Queue changes; retry with exponential backoff | "Offline — changes queued" |
| Malformed config | TOML parse error | Fall back to defaults; show error with line number | "Config error at line N — using defaults" |
| Token expired | 401 from API | Auto-refresh if refresh token valid; else re-pair | Transparent or "Please re-pair" |

## 7. Cost & Performance Budgets

### 7.1 Performance Targets

| Metric | Budget | Measurement |
|---|---|---|
| TUI cold start | < 500 ms | Time from `jack tui` to cursor-ready |
| Web cold start | < 2 s | Time from navigation to editor-interactive |
| Typing latency (TUI) | < 16 ms | Input event to screen update |
| Typing latency (Web) | < 33 ms | Keydown to DOM update (2 frames) |
| Document sync | < 200 ms | Edit in one client to rendered in another |
| Command palette open | < 100 ms | Keystroke to palette visible |
| Plugin hot-load | < 2 s | WASM compile + init |
| wordd memory (idle) | < 50 MB | RSS with no documents open |
| wordd memory (10 docs) | < 150 MB | RSS with 10 average documents |
| WASM binary (web) | < 500 KB gzipped | Initial bundle |

### 7.2 Resource Costs (Solo Dev)

| Resource | Expected Cost |
|---|---|
| Development machine | Existing laptop |
| CI/CD | GitHub Actions free tier |
| Domain (optional) | ~$12/yr |
| Code signing (optional) | ~$0 (self-signed for v1) |
| Dependencies | All open-source |

## 8. Feature Extensibility Architecture

### 8.1 Plugin Manifest (Summary)

Each plugin is defined by a TOML manifest (full schema in `04-plugin-system.md`):

```toml
[plugin]
id = "word-count"
version = "0.1.0"
name = "Word Count"
description = "Live word, character, and reading time counter"
author = "JackWriter"
license = "MIT"

[capabilities]
read_document = true    # Can read current document content
write_document = false  # Cannot modify documents
ui_status_bar = true    # Can render in status bar
ui_panel = false        # No side panel
network = false         # No network access
filesystem = false      # No filesystem access

[dependencies]
jackwriter-plugin-sdk = "0.1"

[migrations]
# No migrations for v0.1.0
```

### 8.2 Capability Security

Plugins run in a WASM sandbox (wasmtime) with explicit capabilities:

- **Default: nothing.** Plugins must request every capability.
- **User approval required** for sensitive capabilities (filesystem, network).
- **Runtime enforcement** via WASI capability-based security (cap-std).
- **Revocation** is immediate — disabling a capability kills the plugin instance.

### 8.3 Plugin Lifecycle

```
Install → Verify manifest → Check capabilities → User approval →
Compile WASM → Register commands/UI → Hot-load → Running

Upgrade → Download new version → Run migrations → Swap WASM → Notify clients

Disable → Unregister commands/UI → Stop WASM instance → Keep data

Uninstall → Disable → Delete WASM + manifest → Optionally delete data
```

## 9. Offline Behavior

JackWriter is **local-first by default**. Offline behavior is the *normal* behavior:

1. **No network required** — wordd runs on localhost; all data is local.
2. **Remote mode (future)** — if the daemon is remote and network drops:
   - Client buffers edits locally using Automerge.
   - On reconnect, CRDT merge resolves conflicts automatically.
   - User sees "Offline — X changes pending" in status bar.
3. **Web client with localhost wordd** — if the browser can't reach localhost:7711:
   - Show "Disconnected" banner.
   - Editor switches to read-only with a "Reconnect" button.
   - No data loss because no edits are accepted while disconnected (v1 simplification).

## 10. Daemon Lifecycle

```
jack start        → Start wordd in background (daemonize)
jack stop         → Graceful shutdown (flush, save, cleanup)
jack restart      → stop + start
jack status       → Show daemon PID, uptime, connected clients, memory
jack tui          → Start wordd if not running, then launch TUI
jack web          → Start wordd if not running, then open browser

On idle (no clients for 5 min):
  → Run auto-optimization: re-index, cache cleanup, perf snapshot
  → Log optimization results (no doc content)

On exit (SIGTERM / jack stop):
  → Flush all pending writes
  → Save all CRDT states to disk
  → Close SQLite connections
  → Stop plugin instances
  → Write clean shutdown marker
```
