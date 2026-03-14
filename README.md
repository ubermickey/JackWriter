# JackWriter

A local-first Markdown word processor that ships as both a CLI-native desktop experience (TUI) and a nearly identical web app — powered by a headless engine daemon (`wordd`).

## Quick Start

### Prerequisites

- **Rust** (1.75+): [rustup.rs](https://rustup.rs)
- **Node.js** (20+) and **pnpm** (8+): `npm install -g pnpm`
- **wasm-pack**: `cargo install wasm-pack`

### Clone and Build

```bash
git clone https://github.com/ubermickey/JackWriter.git
cd JackWriter

# Install JS dependencies
pnpm install

# Build everything (core, daemon, CLI, TUI, web, plugins)
cargo build --workspace
pnpm build

# Build the word-count plugin (WASM)
cd plugins/word-count && wasm-pack build --target bundler && cd ../..
```

### Run

```bash
# Initialize a workspace in the current directory
jack init

# Start the daemon
jack start

# Launch the TUI editor
jack tui myfile.md

# Launch the web editor (opens browser)
jack web

# Check daemon status
jack status

# Stop the daemon
jack stop
```

---

## Commands Menu

### Core Commands

| Command | Description |
|---|---|
| `jack init` | Initialize a JackWriter workspace in the current directory |
| `jack start` | Start the wordd daemon in the background |
| `jack stop` | Stop the wordd daemon gracefully |
| `jack restart` | Restart the wordd daemon |
| `jack status` | Show daemon status (PID, uptime, clients, memory) |

### Editing

| Command | Description |
|---|---|
| `jack tui [file]` | Open the terminal UI editor |
| `jack web` | Start daemon + open the web editor in browser |
| `jack open [file]` | Open a file in the default editor (TUI) |

### File Management

| Command | Description |
|---|---|
| `jack history <file>` | Show version history for a document |
| `jack restore <file> --version <hash>` | Restore a document to a prior version |
| `jack doctor` | Diagnose and repair workspace issues |
| `jack clean` | Clean caches, logs, and temporary files |
| `jack purge` | Remove ALL JackWriter data from this machine |

### Plugins

| Command | Description |
|---|---|
| `jack plugin list` | List installed plugins |
| `jack plugin install <path-or-url>` | Install a plugin |
| `jack plugin uninstall <id>` | Uninstall a plugin |
| `jack plugin enable <id>` | Enable a disabled plugin |
| `jack plugin disable <id>` | Disable a plugin |
| `jack plugin permissions <id>` | View/modify plugin capabilities |
| `jack plugin upgrade <id>` | Upgrade a plugin to latest version |

### Chat (Feature Builder)

| Command | Description |
|---|---|
| `jack chat` | Open CLI chat mode for feature requests |
| `jack undo-last-plugin` | Uninstall the most recently chat-generated plugin |

---

## Keyboard Shortcuts

### Editor (TUI + Web)

| Shortcut | Action |
|---|---|
| Ctrl+S | Save |
| Ctrl+Z | Undo |
| Ctrl+Y | Redo |
| Ctrl+F | Find |
| Ctrl+H | Find & Replace |
| Ctrl+G | Go to Line |
| Ctrl+B | Toggle Bold |
| Ctrl+I | Toggle Italic |
| Ctrl+K | Insert Link |
| Ctrl+Shift+K | Insert Code Block |

### Panels & Navigation

| Shortcut | Action |
|---|---|
| Ctrl+/ (TUI) / Ctrl+Shift+P (Web) | Command Palette |
| Ctrl+E | Toggle File Tree |
| Ctrl+P | Toggle Preview |
| Ctrl+J | Toggle Chat Panel |
| Ctrl+Q (TUI) | Quit |
| Ctrl+Shift+W | Toggle Word Count |

---

## Architecture

```
CLI / TUI / Web  ──►  wordd daemon  ──►  Filesystem + SQLite + Git
                      (localhost)
```

- **wordd** is the headless daemon that owns workspace state, document sync, plugin hosting, and versioning.
- **CLI** (`jack`) is the non-interactive command interface.
- **TUI** (`jack tui`) is the full-screen terminal editor built with ratatui.
- **Web** (`jack web`) is the browser editor built with React + CodeMirror 6.
- All clients talk to wordd via HTTP REST (port 7711) and WebSocket (port 7712).

See [docs/02-architecture.md](docs/02-architecture.md) for the full architecture.

---

## How to Run Tests and What "Green" Means

### Run All Tests

```bash
# Rust: unit + integration tests
cargo test --workspace

# Rust: benchmarks
cargo bench --workspace

# Rust: security audit
cargo audit
cargo deny check

# Web: unit + component tests
pnpm test

# Web: lint + typecheck
pnpm lint
pnpm typecheck

# Web: E2E tests (requires running wordd)
jack start --test-mode
pnpm test:e2e

# Web: security audit
npm audit

# Full CI check (runs everything)
pnpm run ci
```

### What "Green" Means

All of the following must pass:

1. `cargo fmt --check` — no formatting issues
2. `cargo clippy -- -D warnings` — no warnings
3. `cargo test --workspace` — all Rust tests pass
4. `cargo audit` — no known vulnerabilities
5. `pnpm lint` — no lint errors
6. `pnpm typecheck` — no TypeScript errors
7. `pnpm test` — all web tests pass
8. `npm audit` — no known JS vulnerabilities
9. Performance benchmarks — no regressions > 10%

See [docs/06-testing-and-evals.md](docs/06-testing-and-evals.md) for the full test strategy.

---

## How to Request a Feature via Chat

### In the TUI

1. Press `Ctrl+J` to open the chat panel.
2. Type your feature request: `"I want a document outline panel that shows all headings"`
3. The system asks 0–3 clarifying questions.
4. Review the generated spec → approve.
5. Review the implementation plan → approve.
6. The plugin is built, tested, and security-reviewed automatically.
7. Approve the final installation.
8. The plugin is hot-loaded and ready to use.

### In the Web

Same flow, same shortcut (`Ctrl+J`), same approval steps.

### Via CLI

```bash
jack chat
> I want a document outline panel
```

Same pipeline, text-based interaction.

### What Happens Behind the Scenes

```
Your request → Clarify → Spec → Plan → Implement → Test →
  Office Usability Review → Security Review → Your Approval → Hot-load
```

Every step is transparent and requires your approval. Nothing is installed without your explicit consent. See [docs/05-agentic-feature-builder.md](docs/05-agentic-feature-builder.md) for full details.

---

## Project Structure

```
JackWriter/
├── crates/
│   ├── jackwriter-core/        # Document model, CRDT, commands
│   ├── jackwriter-daemon/      # wordd daemon
│   ├── jackwriter-cli/         # CLI (jack)
│   ├── jackwriter-tui/         # Terminal UI
│   └── jackwriter-plugin-sdk/  # Plugin authoring SDK
├── packages/
│   ├── web/                    # React + Vite web app
│   ├── shared-protocol/        # TypeScript API types
│   └── shared-tokens/          # Design tokens
├── plugins/
│   └── word-count/             # Default plugin
├── docs/                       # Architecture & design docs
└── tests/                      # Integration, E2E, perf tests
```

---

## Documentation

| Document | Description |
|---|---|
| [00-vision.md](docs/00-vision.md) | Product vision and core beliefs |
| [01-prd-lite.md](docs/01-prd-lite.md) | MVP scope, user stories, acceptance criteria |
| [02-architecture.md](docs/02-architecture.md) | System architecture and API design |
| [03-security-and-privacy.md](docs/03-security-and-privacy.md) | Threat model, encryption, auth |
| [04-plugin-system.md](docs/04-plugin-system.md) | Plugin manifest, capabilities, sandboxing |
| [05-agentic-feature-builder.md](docs/05-agentic-feature-builder.md) | Chat-driven plugin generation pipeline |
| [06-testing-and-evals.md](docs/06-testing-and-evals.md) | Test strategy and 38 concrete test cases |
| [07-backlog.md](docs/07-backlog.md) | 41 tickets across 12 epics |
| [08-implementation-plan.md](docs/08-implementation-plan.md) | 6-week plan with day-by-day Week 1 |
| [09-ux-language.md](docs/09-ux-language.md) | Design tokens, tooltips, Office-inspired rules |
| [10-protocol.md](docs/10-protocol.md) | API protocol specification |
| [11-data-schema.md](docs/11-data-schema.md) | Workspace data schema |
| [12-observability.md](docs/12-observability.md) | Privacy-safe metrics and monitoring |

---

## License

TBD — to be decided before public release.

