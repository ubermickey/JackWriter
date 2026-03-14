# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.
- [ ] 
## Development Commands

```bash
# Start the daemon (required for the web app to function)
cargo run -p jackwriter-daemon -- --no-auth

# Web frontend dev server (proxies /api/* to localhost:7711)
pnpm --filter web dev

# Build Rust workspace
cargo build --workspace

# Build all JS packages
pnpm build

# TypeScript typecheck
cd packages/web && npx tsc --noEmit

# Rust checks
cargo fmt --check
cargo clippy -- -D warnings
cargo test --workspace
```

## Architecture

```
CLI (jack) / TUI (ratatui) / Web (React)
         └──► wordd daemon (Axum, port 7711) ──► Filesystem + .jackwriter/
                     └──► WebSocket (port 7712) for real-time sync
```

**wordd** is the single source of truth. All clients are thin — they call the daemon's REST API and subscribe to WebSocket events. The daemon owns the workspace (`Workspace` struct in `jackwriter-core`), document cache (`HashMap<String, Document>` in `AppState`), version history (`VersionStore` backed by a git-like store in `.jackwriter/`), and plugin registry.

### Rust crates

| Crate | Role |
|---|---|
| `jackwriter-core` | `Workspace`, `Document`, `VersionStore` — no I/O beyond filesystem |
| `jackwriter-daemon` | Axum HTTP server; `state.rs` holds `AppState` (Arc<RwLock<Inner>>); `ws.rs` is the broadcast hub |
| `jackwriter-cli` | `jack` binary — thin CLI wrapper that speaks to wordd |
| `jackwriter-tui` | ratatui full-screen editor |
| `jackwriter-plugin-sdk` | `PluginRegistry`, `WordCountPlugin`; plugins run in-process |

### Web frontend (`packages/web/src/`)

- **`App.tsx`** — root component; holds all top-level state (active doc, content, chat open/closed, selected text, active feature); wires Editor → daemon save loop + WebSocket sync
- **`editor/Editor.tsx`** — CodeMirror 6 wrapper; exposes `onSelectionChange` for the feature pill system; toolbar for list formatting
- **`features/`** — AI-centric feature registry:
  - `types.ts` — `Feature` interface (the contract): `detect(text): bool`, `label`, `action` (modal / replace / insert)
  - `registry.ts` — `FEATURES: Feature[]` array; **this is the only file to touch to add a selection-triggered feature**
  - Each feature file exports one `Feature` constant
- **`ui/ChatPanel.tsx`** — two-tab chat: *Writing Help* calls `/api/v1/chat`; *✦ Add a Feature* calls `/api/v1/implement`
- **`api/client.ts`** — typed REST wrapper; `api/ws.ts` — WebSocket sync hook

### Autonomous feature pipeline (`/api/v1/implement`)

When the user requests a feature via chat, `implement_feature()` in `api.rs`:
1. Reads only `features/types.ts`, `features/registry.ts`, and `features/asciiImage.ts` as context
2. Calls the `claude -p` CLI subprocess with `--dangerously-skip-permissions`, stdin closed, `CLAUDECODE` env removed
3. Parses `<FILE path="...">...</FILE>` XML blocks from the response (survives any prose surrounding them)
4. Writes only paths under `packages/web/src/` — Vite HMR reloads the browser automatically

**Critical**: the `claude` subprocess must have `CLAUDECODE` and `CLAUDE_CODE_ENTRYPOINT` env vars removed, stdin set to `Stdio::null()`, and `--dangerously-skip-permissions` passed — otherwise it hangs or errors.

## Key Conventions

- **CSS variables** — all colors/spacing go through `--jw-color-*`, `--jw-font-*`, `--jw-spacing-*` defined in `index.html`. Never hardcode `#1E1E1E`-style values in components.
- **Feature pills** — adding a new selection-triggered feature means creating `packages/web/src/features/<name>.ts` and registering it in `registry.ts`. Do **not** add ad-hoc detection logic to `App.tsx`.
- **Daemon doc IDs** — docs are addressable by UUID or by filename. `get_doc` tries UUID first, then falls back to filename lookup.
- **No auth in dev** — run the daemon with `--no-auth` during local development to skip pairing codes.
- **Learning mode hook** — a post-edit linter may rewrite files to add TODO stubs. If that happens to a function that needs implementing, use `/api/v1/implement` via the chat UI rather than editing directly.
