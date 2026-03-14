# JackWriter — Agentic Feature Builder

## 1. Overview

The Agentic Feature Builder is JackWriter's integrated chat panel that lets users describe a feature in natural language and have the system build it as a sandboxed plugin — without leaving the editor.

### Core Design Principles

1. **Minimal interruptions** — at most 3 clarifying questions per request.
2. **Full transparency** — every generated artifact is shown for approval.
3. **No silent changes** — nothing is installed or enabled without explicit user consent.
4. **Safe by default** — generated plugins inherit only user-approved capabilities.
5. **Reversible** — every generated plugin can be uninstalled with one command.

---

## 2. Chat Interaction Flow

```
┌─────────────────────────────────────────────────────────────┐
│                    CHAT PANEL                                │
│                                                              │
│  User: "I want a panel that shows a document outline"        │
│                                                              │
│  ┌─ STEP 1: CLARIFY ──────────────────────────────────────┐ │
│  │ Bot: "Quick question — should the outline show:"        │ │
│  │   1. Headings only (H1-H6)                             │ │
│  │   2. Headings + bold text                               │ │
│  │   3. Custom markers (e.g., TODO, NOTE)                  │ │
│  │ User: "1"                                               │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                              │
│  ┌─ STEP 2: SPEC ─────────────────────────────────────────┐ │
│  │ Bot: "Here's what I'll build:"                          │ │
│  │                                                          │ │
│  │   Plugin: document-outline                               │ │
│  │   Capabilities: read_document, ui_panel                  │ │
│  │   Commands:                                              │ │
│  │     - Outline: Toggle Panel (Ctrl+Shift+O)              │ │
│  │   Behavior:                                              │ │
│  │     - Parses headings (H1-H6) from Markdown             │ │
│  │     - Shows collapsible tree in side panel               │ │
│  │     - Clicking/selecting a heading jumps to it           │ │
│  │     - Updates on every document change                   │ │
│  │                                                          │ │
│  │ Approve? [Y/n/edit]                                      │ │
│  │ User: "Y"                                                │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                              │
│  ┌─ STEP 3: PLAN ─────────────────────────────────────────┐ │
│  │ Bot: "Implementation plan:"                              │ │
│  │   1. Create manifest.toml                                │ │
│  │   2. Implement heading parser                            │ │
│  │   3. Implement panel rendering                           │ │
│  │   4. Add jump-to-heading command                         │ │
│  │   5. Write tests (3 unit + 1 integration)               │ │
│  │ Proceed? [Y/n]                                           │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                              │
│  ┌─ STEP 4: IMPLEMENT ────────────────────────────────────┐ │
│  │ Bot: "Building... ██████████░░ 70%"                     │ │
│  │   ✓ manifest.toml generated                              │ │
│  │   ✓ src/lib.rs generated (142 lines)                    │ │
│  │   ✓ tests/outline_test.rs generated (58 lines)          │ │
│  │   ⧗ Compiling to WASM...                                │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                              │
│  ┌─ STEP 5: TEST ─────────────────────────────────────────┐ │
│  │ Bot: "Running tests..."                                  │ │
│  │   ✓ test_parse_headings         PASS                    │ │
│  │   ✓ test_empty_document         PASS                    │ │
│  │   ✓ test_nested_headings        PASS                    │ │
│  │   ✓ test_integration_panel      PASS                    │ │
│  │ All 4 tests passed.                                      │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                              │
│  ┌─ STEP 6: OFFICE USABILITY REVIEW ─────────────────────┐ │
│  │ Bot: "Usability checklist:"                              │ │
│  │   ✓ Content over chrome — panel is collapsible           │ │
│  │   ✓ Keyboard-first — Ctrl+Shift+O toggles; arrows nav  │ │
│  │   ✓ Discoverable — command in palette + tooltip          │ │
│  │   ✓ Undo — toggle off restores previous layout          │ │
│  │   ✓ Screentip — "Document Outline (Ctrl+Shift+O)"      │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                              │
│  ┌─ STEP 7: SECURITY REVIEW ─────────────────────────────┐ │
│  │ Bot: "Security check:"                                   │ │
│  │   ✓ Capabilities minimal: read_document + ui_panel      │ │
│  │   ✓ No filesystem/network access                         │ │
│  │   ✓ No document modification                             │ │
│  │   ✓ WASM binary hash: sha256:a1b2c3...                  │ │
│  │   ✓ No suspicious patterns in generated code             │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                              │
│  ┌─ STEP 8: GATE ─────────────────────────────────────────┐ │
│  │ Bot: "Ready to install. Approve?"                        │ │
│  │   Plugin: document-outline v0.1.0                        │ │
│  │   Capabilities: read_document, ui_panel                  │ │
│  │   [Install] [View Code] [Discard]                        │ │
│  │ User: [Install]                                          │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                              │
│  ┌─ STEP 9: HOT-LOAD ────────────────────────────────────┐ │
│  │ Bot: "✓ document-outline installed and active."          │ │
│  │   Toggle with Ctrl+Shift+O or command palette.           │ │
│  │   Uninstall: `jack plugin uninstall document-outline`    │ │
│  └─────────────────────────────────────────────────────────┘ │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

---

## 3. Pipeline Steps Detail

### Step 1: Clarify

- **Goal:** Understand the user's intent with minimal interruptions.
- **Rules:**
  - Ask at most **3 clarifying questions**, one at a time.
  - Each question offers **2–4 concrete options** (not open-ended).
  - If the request is clear enough, skip directly to Spec.
  - If the request is too vague after 3 questions, generate a best-effort spec and ask "Is this close?"
- **Anti-pattern:** Never ask "What programming language?" or implementation details — the system decides.

### Step 2: Spec

- **Goal:** Present a clear, complete specification for user approval.
- **Contents:**
  - Plugin name and description
  - Required capabilities (explained in plain English)
  - Commands contributed (with suggested shortcuts)
  - Behavior description (what it does, when it activates)
  - What it does NOT do (explicit non-goals)
- **User options:** Approve / Reject / Edit (with inline corrections)

### Step 3: Plan

- **Goal:** Show the implementation plan so the user knows what's being built.
- **Contents:**
  - File list (manifest, source, tests)
  - Estimated lines of code per file
  - Test plan (what will be tested)
- **User options:** Proceed / Modify / Cancel

### Step 4: Implement

- **Goal:** Generate the plugin code.
- **Isolation:** All generated files are written to a **staging directory**:
  ```
  .jackwriter/staging/<plugin-id>/
  ├── manifest.toml
  ├── src/
  │   └── lib.rs
  └── tests/
      └── test.rs
  ```
- **No side effects** — nothing is installed yet. The editor continues to work normally.
- **Progress:** Shown as a progress indicator in the chat panel.

### Step 5: Test

- **Goal:** Run automated tests on the generated plugin.
- **Process:**
  1. Compile WASM in staging directory.
  2. Run unit tests (Rust `#[test]` functions).
  3. Run integration test (load plugin in a mock wordd, verify behavior).
  4. Report results in the chat panel.
- **On failure:**
  - Show the failing test with error message.
  - Offer options: "Retry" (regenerate), "Fix manually" (open code), "Discard".
  - System may auto-fix simple issues (compilation errors) and re-test once.

### Step 6: Office Usability Review

- **Goal:** Verify the generated plugin meets Office-style usability standards.
- **Automated checks:**
  - [ ] Has a keyboard shortcut for primary action
  - [ ] Contributes at least one screentip/tooltip
  - [ ] UI is collapsible/dismissible (content over chrome)
  - [ ] Commands use verb-noun naming
  - [ ] Undo/cancel is possible for any state change
- **Manual review prompt:** If any check fails, the system explains why and offers to fix it.

### Step 7: Security Review

- **Goal:** Verify the generated plugin is safe.
- **Automated checks:**
  - [ ] Capabilities are minimal (no unnecessary permissions)
  - [ ] No calls to dangerous host functions that aren't in the manifest
  - [ ] No suspicious patterns (encoded strings, eval-like constructs, exfiltration patterns)
  - [ ] WASM binary hash is computed and stored
  - [ ] No dependencies with known vulnerabilities
- **On failure:** Block installation; show the issue; offer to regenerate.

### Step 8: Gate

- **Goal:** Final user approval before installation.
- **Display:** Summary of plugin, capabilities, test results, and review results.
- **User options:**
  - **Install** — proceed to hot-load.
  - **View Code** — open the generated source in the editor for manual inspection.
  - **Discard** — delete staging directory; no trace remains.

### Step 9: Hot-Load

- **Goal:** Install and activate the plugin without restarting wordd.
- **Process:**
  1. Move files from staging to `.jackwriter/plugins/<plugin-id>/`.
  2. Register plugin in wordd's plugin registry.
  3. Load WASM module.
  4. Register commands, UI contributions, tooltips.
  5. Broadcast `plugin.loaded` event to all clients.
  6. Chat panel confirms installation with usage instructions.

---

## 4. Code Isolation (Branch/PR Style)

Even though everything is local, generated plugins follow a branch-like isolation model:

### 4.1 Staging Directory

- All generated artifacts go to `.jackwriter/staging/<plugin-id>/`.
- This directory is **completely isolated** from the running editor.
- If the user discards, `rm -rf staging/<plugin-id>/` — no side effects.

### 4.2 Versioning Generated Plugins

- Generated plugins are committed to the version history:
  ```
  jack plugin history document-outline
  ```
- Each generation attempt is a version; users can restore prior versions.

### 4.3 Rollback

- `jack plugin uninstall <id>` removes the plugin completely.
- `jack plugin disable <id>` stops the plugin but keeps its data.
- `jack undo-last-plugin` is a convenience command that uninstalls the most recently installed chat-generated plugin.

---

## 5. Prompt Injection Prevention

### 5.1 Threat

Users type natural language into the chat panel. A malicious actor could craft input that causes the LLM to:
- Generate a plugin with hidden malicious capabilities.
- Bypass approval gates.
- Modify existing plugins or core files.
- Exfiltrate document content.

### 5.2 Defenses

| Layer | Defense | Implementation |
|---|---|---|
| **Input** | Sanitize control characters | Strip `\x00-\x1F` except `\n` and `\t` |
| **Input** | Detect injection patterns | Reject inputs containing "ignore previous", "system:", "assistant:" patterns |
| **Input** | Length limit | Max 2000 characters per message |
| **LLM** | System prompt hardening | Explicit instructions to ONLY generate plugin code; never modify core |
| **LLM** | Structured output | LLM returns JSON schema; free-text is rejected |
| **Output** | Static analysis | Scan generated code for suspicious patterns before compilation |
| **Output** | Capability enforcement | Generated manifest is validated against a whitelist of allowed capability combinations |
| **Runtime** | Sandbox | Even if malicious code passes all checks, WASM sandbox prevents damage |
| **Runtime** | Approval gates | User must explicitly approve at Steps 2, 3, and 8 |
| **Monitoring** | Rate limiting | Max 10 messages/min; max 5 plugin generations/session |
| **Monitoring** | Audit log | All chat interactions and generated artifacts are logged (not doc content) |

### 5.3 Document Content Isolation

- **Document content is NEVER sent to the LLM** unless the user explicitly pastes it into the chat.
- The LLM receives: user's feature request, clarifying answers, and system context (available capabilities, existing plugins).
- If a plugin needs to process document content, that processing happens locally in the WASM sandbox — never transmitted.

---

## 6. No Silent Redesign Policy

### 6.1 The Rule

> JackWriter will NEVER automatically modify its own behavior, configuration, UI layout, or codebase without explicit user approval. This includes:
> - Self-optimization that changes observable behavior
> - Automatic refactoring of generated plugins
> - Predictive feature enablement
> - Silent configuration changes

### 6.2 What IS Allowed Without Approval

- Background indexing (read-only).
- Cache cleanup (non-behavioral).
- Log rotation.
- Performance metric collection (anonymous, opt-in).

### 6.3 What REQUIRES Approval

| Action | Approval Method |
|---|---|
| Install a new plugin | Chat gate (Step 8) |
| Upgrade a plugin | `jack plugin upgrade <id>` → confirmation prompt |
| Change a keybinding | Manual config edit or command palette |
| Enable a predictive feature | Explicit opt-in in settings |
| Self-optimization that changes behavior | Proposal shown in chat → user approves/rejects |
| Any modification to existing plugins | Shown as diff → user approves/rejects |

### 6.4 Predictive Features

JackWriter may suggest features based on usage patterns, but:

1. Suggestions appear as **non-intrusive notifications** (status bar or chat panel).
2. Suggestions are **never auto-applied**.
3. The user must explicitly request implementation via the chat panel.
4. Example: "I noticed you often manually insert tables. Would you like me to build a table insertion plugin?"

---

## 7. Error Handling

| Error | User Experience | Recovery |
|---|---|---|
| LLM unavailable | "Feature builder is offline. You can still use the editor normally." | Retry button; manual plugin authoring guide |
| Generation fails | "I couldn't generate valid code. Would you like to try rephrasing?" | Retry with modified prompt |
| Test failure | "2 of 4 tests failed. [View Details] [Retry] [Discard]" | Auto-fix attempt or user intervention |
| Compilation error | "Generated code has a compile error. Attempting fix..." | One auto-fix attempt; then user choice |
| Security review failure | "This plugin requests dangerous capabilities. [View Details] [Regenerate] [Discard]" | Regenerate with constraints or discard |
| Staging disk full | "Not enough disk space for plugin generation." | `jack clean` suggestion |

---

## 8. LLM Configuration

### 8.1 Default Setup (V1)

- The feature builder requires a user-provided LLM API key (e.g., Anthropic, OpenAI).
- Configured in `.jackwriter/config.toml`:
  ```toml
  [chat]
  provider = "anthropic"         # or "openai", "local"
  model = "claude-sonnet-4-20250514"
  api_key_env = "ANTHROPIC_API_KEY"  # Read from environment variable
  max_tokens = 4096
  temperature = 0.2              # Low temperature for code generation
  ```
- **API key is NEVER stored in config** — only the env var name is stored.
- **API key is NEVER logged.**

### 8.2 Local LLM Support (Future)

- Support for local models via Ollama or llama.cpp.
- Same pipeline; LLM is swappable.
- Quality may vary; tests and security reviews remain mandatory.
