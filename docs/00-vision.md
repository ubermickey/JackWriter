# JackWriter — Vision

## One-Liner

A local-first, privacy-respecting Markdown word processor that ships as both a CLI-native desktop experience (TUI) and a nearly identical web app, powered by a headless engine daemon.

## Why JackWriter Exists

Writers, developers, and knowledge workers need a tool that:

1. **Launches instantly** — no Electron splash screen, no cloud dependency, no account wall.
2. **Stays out of the way** — content over chrome, always.
3. **Works everywhere the same** — terminal on a remote server, browser on a tablet, CLI in a script. Same workspace, same commands, same muscle memory.
4. **Respects privacy** — your words stay on your machine unless you explicitly choose otherwise.
5. **Grows with you** — an integrated chat panel lets you describe a feature and the system builds it as a sandboxed plugin, live, without breaking your flow.

## Core Beliefs

| Belief | Consequence |
|---|---|
| Local-first is a feature, not a limitation | Default to localhost; remote is opt-in with E2E encryption |
| Speed is a feature | Typing latency budget: < 16 ms input-to-render; cold start < 500 ms (TUI), < 2 s (web) |
| The terminal is a first-class citizen | TUI is not a fallback — it is the primary desktop interface |
| Plugins are the growth engine | Every non-core feature is a plugin; the editor is deliberately small |
| No surprise changes | Predictive features suggest, never auto-enable; self-optimization is gated by tests + user approval |
| Office-grade usability | Keyboard-first, discoverable commands, undo everywhere, content over chrome — measured against Microsoft Office/Fluent guidelines |

## Who Is This For?

**Primary persona — Solo Dev/Writer ("Sam")**

- Uses terminal daily (tmux, neovim, git).
- Writes long-form content: docs, blog posts, READMEs, notes.
- Wants Markdown with live preview but hates bloated Electron apps.
- Values privacy; uncomfortable with cloud-only editors.
- Would love to say "add a word count panel" and have it appear.

**Secondary persona — Web-First Writer ("Alex")**

- Prefers a browser-based interface.
- Wants to connect to the same local workspace as the terminal.
- Expects a polished, minimal UI with familiar keyboard shortcuts.

## Non-Goals (v1)

- Real-time multi-user collaboration (future consideration).
- WYSIWYG rich-text editing (Markdown source is the truth).
- Mobile-native apps (responsive web covers mobile for now).
- Cloud hosting / SaaS (remote mode is self-hosted only in v1).
- AI-generated content (the chat builds *features*, not prose).

## Success Metrics (Solo Dev Scale)

| Metric | Target |
|---|---|
| Cold start (TUI) | < 500 ms |
| Cold start (web, localhost) | < 2 s |
| Typing latency (keystroke to render) | < 16 ms |
| Time to first plugin (via chat) | < 10 min for a simple panel |
| Test suite green rate | 100% on main at all times |
| Security incidents from plugins | 0 (sandboxing works) |

## Guiding Aesthetics

- **Minimalist** — every pixel/cell earns its place.
- **Consistent** — TUI and web share the same vocabulary, layout grid, command names.
- **Novel** — a terminal word processor that feels modern, not retro.
- **Self-explanatory** — tooltips/screentips on every actionable control.

## Naming

| Term | Meaning |
|---|---|
| **JackWriter** | The product name |
| **wordd** | The headless daemon/engine (workspace owner) |
| **jack** | The CLI command |
| **jack tui** | Launch the terminal UI |
| **jack web** | Launch the web UI (starts wordd + opens browser) |
| **jack chat** | CLI-mode chat for requesting features |
