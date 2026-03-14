# JackWriter — Implementation Plan

## 1. Milestones Overview (6 Weeks)

| Week | Milestone | Key Deliverables | Go/No-Go Gate |
|---|---|---|---|
| **1** | Vertical Slice | CRDT doc model, wordd REST API, TUI editor (type+save), web editor (type+save), design tokens, word count plugin | Can type Markdown in TUI and see the file in browser |
| **2** | Real-Time Sync | WebSocket sync, auth/pairing, version history, file tree panels | TUI ↔ web sync works; JWT auth enforced |
| **3** | Command System | Command palette (TUI+web), command registry, toolbar, keybinding system, tooltips | All commands discoverable via palette; every button has tooltip |
| **4** | Plugin System | WASM runtime, capability enforcement, plugin SDK, plugin lifecycle CLI | Word count runs in sandbox; can install/uninstall plugins |
| **5** | Feature Builder | Chat panel (TUI+web), LLM integration, code generation pipeline, approval gates | Can describe a feature in chat → plugin generated and installed |
| **6** | Polish & Security | Encryption at rest, perf optimization, security tests, E2E tests, CI pipeline, documentation | All tests green; typing latency < 16ms; no security issues |

---

## 2. Week 1 — Vertical Slice (Day-by-Day)

### Day 1: Project Setup + Document Model

**Morning:**
- Initialize Rust workspace (`Cargo.toml` with workspace members)
- Initialize pnpm workspace (`package.json`, `pnpm-workspace.yaml`)
- Set up `crates/jackwriter-core/` with basic structure
- Set up CI skeleton (GitHub Actions: `cargo check`, `cargo test`)

**Afternoon:**
- Implement `Document` struct in `jackwriter-core`:
  - `Document::new()` — create empty document
  - `Document::from_string(content)` — load from string
  - `Document::insert(pos, text)` — insert text
  - `Document::delete(range)` — delete range
  - `Document::content()` — get full content as string
  - `Document::save_to_file(path)` — write to disk
  - `Document::load_from_file(path)` — read from disk
- Write unit tests for all Document operations (T01-T04 from test plan)
- **Skip CRDT for Day 1** — use a simple `String` buffer. CRDT is added in Day 2.

**Deliverable:** `cargo test -p jackwriter-core` passes with 10+ tests.

---

### Day 2: CRDT Integration + Configuration

**Morning:**
- Add `automerge` dependency to `jackwriter-core`
- Replace `String` buffer with Automerge document
- Implement CRDT-aware operations (insert, delete, merge)
- Add `proptest` for concurrent edit merge tests

**Afternoon:**
- Implement `Config` system in `jackwriter-core` (T-003):
  - Parse `.jackwriter/config.toml`
  - Defaults for all values
  - Validation with error reporting
- Implement `WorkspaceManager` basics (T-004):
  - `jack init` creates `.jackwriter/` directory
  - File listing
  - Workspace detection (find nearest `.jackwriter/`)

**Deliverable:** CRDT merge tests pass; `Config` round-trip works; `WorkspaceManager` creates valid workspaces.

---

### Day 3: wordd HTTP API

**Morning:**
- Set up `crates/jackwriter-daemon/` with axum
- Implement core endpoints:
  - `GET /api/v1/health`
  - `GET /api/v1/docs` — list documents
  - `GET /api/v1/docs/:id` — get document
  - `POST /api/v1/docs` — create document
  - `PUT /api/v1/docs/:id` — update document
- Wire endpoints to `jackwriter-core` Document model

**Afternoon:**
- Implement `jack start` / `jack stop` in `crates/jackwriter-cli/` (T-009, T-010):
  - `jack start` — launch wordd as background process
  - `jack stop` — send SIGTERM
  - `jack status` — check if running
- Integration tests: start daemon → hit endpoints → verify responses
- **Skip auth for Day 3** — add it in Week 2. Use a flag `--no-auth` for development.

**Deliverable:** `jack start` launches wordd; `curl localhost:7711/api/v1/health` returns 200; doc CRUD works.

---

### Day 4: TUI Editor Core

**Morning:**
- Set up `crates/jackwriter-tui/` with ratatui + crossterm
- Implement basic editor:
  - Full-screen layout (editor area + status bar)
  - Text buffer rendering
  - Cursor movement (arrow keys, Home, End)
  - Character insertion and deletion
  - Basic Markdown syntax highlighting (headings, bold, italic, code)

**Afternoon:**
- Wire TUI to wordd API:
  - `jack tui myfile.md` → fetch doc from wordd (or create) → edit → save via API
  - Ctrl+S saves (PUT to wordd)
  - Ctrl+Q quits with unsaved-changes check
- Status bar: filename, cursor position, "Saved"/"Modified" indicator
- **Focus on typing latency** — measure with basic timing; target < 16ms

**Deliverable:** `jack tui /tmp/test.md` opens; user can type, see highlighted Markdown, save, and quit.

---

### Day 5: Web App Foundation

**Morning:**
- Set up `packages/web/` with Vite + React + TypeScript
- Create app shell: layout component, router (single route for now)
- API client: fetch wrapper for wordd REST endpoints
- Connect to `localhost:7711` — fetch doc, display in `<textarea>` (CodeMirror comes in afternoon)

**Afternoon:**
- Integrate CodeMirror 6:
  - Markdown mode with syntax highlighting
  - Wire to wordd API: load doc → edit → save via Ctrl+S
  - Status bar component (matches TUI: filename, cursor pos, save status)
- Set up `packages/shared-tokens/` (T-031):
  - Define base tokens: spacing, typography, colors (light/dark)
  - Build script: JSON → CSS custom properties + Rust constants
  - Apply CSS tokens to web app

**Deliverable:** `jack web` opens browser; user can edit Markdown in CodeMirror; saves persist to same file as TUI.

---

### Day 6: Word Count Plugin + Integration

**Morning:**
- Implement a **simplified** plugin host in wordd:
  - Load a pre-compiled WASM module
  - Expose `jw_get_document_content()` host function
  - Expose `jw_set_status_bar()` host function
  - No full capability system yet — just the two functions needed for word count
- Build the word count plugin (T-026):
  - Create `plugins/word-count/` with manifest and source
  - Implement word counting logic
  - Compile to WASM

**Afternoon:**
- Integrate word count into TUI status bar
- Integrate word count into web status bar
- End-to-end test: open file in TUI → see word count → open same file in web → see same count
- Apply shared design tokens: verify TUI and web status bars look consistent

**Deliverable:** Word count shows in both TUI and web. Shared design tokens produce consistent styling.

---

### Day 7: Week 1 Wrap-Up

**Morning:**
- Bug fixes from Days 1–6
- Write missing tests (aim for all T01–T11 from test plan passing)
- Performance measurement:
  - TUI cold start time
  - Typing latency (basic measurement)
  - Document save latency

**Afternoon:**
- Documentation:
  - Update README with actual dev setup instructions (not placeholders)
  - Document known issues and Week 2 plan
- Git housekeeping: clean up commits, verify CI passes
- **Retrospective:** What worked, what didn't, what to adjust for Week 2

**Deliverable:** CI green; README accurate; performance baselines recorded; Week 1 milestone achieved.

---

## 3. Weeks 2–6 Detail

### Week 2: Real-Time Sync + Auth

| Day | Focus |
|---|---|
| 1 | WebSocket server in wordd (tokio-tungstenite) |
| 2 | WS client in TUI (connect to wordd, receive updates) |
| 3 | WS client in web (connect to wordd, receive updates) |
| 4 | Automerge changes over WS (bidirectional sync) |
| 5 | JWT auth: pairing flow, token generation, middleware (T-007) |
| 6 | Version manager: git2-rs integration, auto-commit on save (T-008) |
| 7 | File tree panels in TUI and web (T-014, T-021); integration tests |

**Gate:** Edit in TUI → see change in web within 200ms. Auth required. Version history works.

### Week 3: Command System + UX

| Day | Focus |
|---|---|
| 1 | Command registry in jackwriter-core (T-002) |
| 2 | Command palette for TUI (T-013) |
| 3 | Command palette for web (T-020) |
| 4 | Keybinding system: configurable, shared between TUI and web |
| 5 | Toolbar for web (T-020); status bar help hints for TUI |
| 6 | Tooltip/screentip system (T-032): TUI help line + web hover tooltips |
| 7 | Markdown preview pane for both TUI and web (T-016, T-019) |

**Gate:** Ctrl+/ (TUI) and Ctrl+Shift+P (web) open command palette. Every button has a tooltip. Preview works.

### Week 4: Plugin System

| Day | Focus |
|---|---|
| 1 | Full WASM runtime with wasmtime + capability checking (T-024) |
| 2 | Plugin SDK: host function bindings, types, macros (T-025) |
| 3 | Plugin manifest parser and validator |
| 4 | Capability approval flow (Safe/Standard/Dangerous tiers) |
| 5 | Plugin lifecycle: install, enable, disable, uninstall (T-027) |
| 6 | Plugin UI contributions: status bar, panels, commands |
| 7 | Security tests: sandbox escape, memory limit, fuel metering (T26–T28) |

**Gate:** Word count runs in full sandbox. Can install a plugin from local path. Capabilities enforced.

### Week 5: Feature Builder

| Day | Focus |
|---|---|
| 1 | LLM integration layer (T-029): Anthropic client, structured prompts |
| 2 | Chat protocol: clarify → spec → plan pipeline |
| 3 | Code generation templates (T-030) |
| 4 | Implement → test → review pipeline steps |
| 5 | Chat panel in TUI (T-015) |
| 6 | Chat panel in web (T-022) |
| 7 | End-to-end: describe feature → plugin installed; prompt injection tests |

**Gate:** Can request "document outline" via chat → plugin generated, tested, installed, and working.

### Week 6: Polish, Security, Ship

| Day | Focus |
|---|---|
| 1 | Encryption at rest (T-033): Argon2id + XChaCha20 |
| 2 | Performance optimization: typing latency, startup time |
| 3 | TUI E2E test harness (T-036) + tests |
| 4 | Web E2E tests (Playwright) (T-038) |
| 5 | Security test suite: auth, sandbox, injection (full T26–T30) |
| 6 | CI pipeline: all checks, benchmarks, auditing (T-034, T-035) |
| 7 | Documentation pass: README, all docs files accurate; release prep |

**Gate:** All tests green. Performance budgets met. No known security issues. README has working setup instructions.

---

## 4. De-Risk List

| Risk | Impact | Mitigation | Experiment |
|---|---|---|---|
| **Automerge + CodeMirror integration** | High — sync correctness | Prototype on Day 1 of Week 2 | Build a minimal "two CodeMirror editors syncing via Automerge" demo before integrating |
| **TUI typing latency** | High — core UX quality | Profile early (Day 4 W1); optimize rendering path | Benchmark ratatui rendering with 10K-line document; identify bottleneck |
| **WASM plugin host complexity** | Medium — delays Week 4 | Start with simplified host in W1; full version in W4 | Load a "hello world" WASM plugin on Day 6 W1 to validate the approach |
| **LLM code generation quality** | Medium — feature builder reliability | Use structured output + templates | Generate 5 different plugins manually; evaluate code quality; tune prompts |
| **Cross-platform terminal behavior** | Medium — affects TUI on different OS | Test on Linux + macOS early; defer Windows | Run TUI E2E on both Linux and macOS in CI from Week 1 |
| **CodeMirror 6 bundle size** | Low — affects web load time | Tree-shake; measure; use lazy loading | Check bundle size after initial integration; set a budget |
| **Git2-rs for versioning** | Low — library is mature | Fall back to subprocess git if needed | Test basic operations (init, commit, log) on Day 1 |

### Experiments (Run Before or During Week 1)

1. **Automerge round-trip:** Create an Automerge doc in Rust, serialize, deserialize in TypeScript, edit on both sides, merge. Verify no data loss. (2 hours)

2. **Ratatui typing latency:** Build a minimal ratatui editor with a 10K-line buffer. Measure keystroke-to-render latency. Identify if custom optimizations are needed. (2 hours)

3. **Wasmtime hello-world:** Compile a trivial Rust function to WASM, load it in wasmtime, call a host function. Verify the mechanism works. (1 hour)

4. **CodeMirror Markdown:** Set up CodeMirror 6 with Markdown mode, measure initial load time and bundle size. (1 hour)

5. **Git2-rs basics:** Init a repo, commit a file, list history, restore a version — all via git2-rs API. (1 hour)

---

## 5. Dependency Graph (Critical Path)

```
Week 1:
  T-001 (Doc Model) ──► T-005 (HTTP API) ──► T-011 (TUI) ──► T-018 (Web Editor)
  T-003 (Config) ─────► T-004 (Workspace) ──┘
  T-031 (Tokens) ──────────────────────────────────────────► Day 5-6 integration

Week 2:
  T-005 ──► T-006 (WS Sync) ──► T-007 (Auth)
  T-004 ──► T-008 (Versioning)
  T-011 ──► T-014 (TUI File Tree)
  T-017 ──► T-021 (Web File Tree)

Week 3:
  T-001 ──► T-002 (Commands) ──► T-013 (TUI Palette) + T-020 (Web Palette)
  T-031 ──► T-032 (Tooltips)

Week 4:
  T-005 ──► T-024 (WASM Runtime) ──► T-025 (SDK) ──► T-026 (Word Count full)
  T-024 ──► T-027 (Plugin CLI)

Week 5:
  T-024 + T-025 ──► T-028 (Chat Pipeline) ──► T-029 (LLM) + T-030 (Templates)
  T-011 ──► T-015 (TUI Chat)
  T-017 ──► T-022 (Web Chat)

Week 6:
  T-001 ──► T-033 (Encryption)
  All ──► T-036, T-037, T-038 (Test infra)
  All ──► T-034, T-035 (Security CI)
```

---

## 6. Solo Dev Workflow

### Daily Routine

1. **Start:** Check CI status from previous day. Fix any broken tests first.
2. **Plan:** Review today's focus from the day plan above. Adjust if needed.
3. **Build:** Implement in small commits (every 30–60 min). Run tests after each commit.
4. **Test:** Write tests alongside code, not after. Aim for tests before the feature is "done."
5. **End:** Push to feature branch. Note any blockers for tomorrow. Update backlog if priorities shifted.

### Branch Strategy

```
main              ← always green; only merged from feature branches
├── feat/core     ← Week 1: core + daemon
├── feat/tui      ← Week 1: TUI editor
├── feat/web      ← Week 1: web app
├── feat/sync     ← Week 2: WebSocket sync
├── feat/auth     ← Week 2: auth + pairing
├── feat/commands ← Week 3: command system
├── feat/plugins  ← Week 4: plugin system
├── feat/chat     ← Week 5: feature builder
└── feat/security ← Week 6: encryption + hardening
```

Feature branches are short-lived (1–3 days). Merge to main frequently. CI runs on every push.
