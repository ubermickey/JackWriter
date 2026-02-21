# JackWriter — Plugin System

## 1. Overview

Every feature beyond core Markdown editing is a plugin. The plugin system is JackWriter's primary extensibility mechanism. Plugins are WebAssembly (WASM) modules that run inside a sandboxed runtime (wasmtime) with capability-based permissions.

### Design Principles

1. **Deny by default** — a plugin has zero access to anything unless explicitly granted.
2. **User consent** — sensitive capabilities require user approval at install time.
3. **Hot-loadable** — plugins can be installed, updated, and removed without restarting wordd.
4. **Uniform interface** — the same plugin runs in TUI and web contexts (UI contributions adapt).
5. **Inspectable** — manifests are human-readable TOML; WASM binaries are reproducible from source.

---

## 2. Plugin Manifest Schema

Every plugin ships with a `manifest.toml` at its root. This is the full schema:

```toml
# ─────────────────────────────────────────────
# Plugin Identity
# ─────────────────────────────────────────────
[plugin]
id = "word-count"                     # Unique identifier (lowercase, hyphens)
version = "0.1.0"                     # SemVer
name = "Word Count"                   # Human-readable name
description = "Live word, character, and reading time counter"
author = "JackWriter Team"            # Author name or org
license = "MIT"                       # SPDX identifier
homepage = ""                         # Optional URL
repository = ""                       # Optional URL
min_jackwriter_version = "0.1.0"      # Minimum compatible JackWriter version

# ─────────────────────────────────────────────
# Capabilities (DENY ALL by default)
# ─────────────────────────────────────────────
[capabilities]
# Document access
read_document = true        # Read the active document's content
write_document = false      # Modify the active document's content
read_all_documents = false  # Read any document in the workspace
write_all_documents = false # Modify any document in the workspace

# UI contributions
ui_status_bar = true        # Render text/widgets in the status bar
ui_panel = false            # Render a side panel
ui_toolbar = false          # Add toolbar buttons (web) / keybindings (TUI)
ui_context_menu = false     # Add entries to the right-click/context menu
ui_modal = false            # Open modal dialogs

# System access
filesystem = false          # Read/write arbitrary files (DANGEROUS)
filesystem_scoped = false   # Read/write within .jackwriter/plugins/<id>/data/
network = false             # Make HTTP/TCP connections (DANGEROUS)
clipboard = false           # Read/write system clipboard
subprocess = false          # Spawn child processes (DANGEROUS; future, default deny)

# ─────────────────────────────────────────────
# Commands contributed to the command palette
# ─────────────────────────────────────────────
[[commands]]
id = "word-count.toggle"
name = "Word Count: Toggle Display"
description = "Show or hide the word count in the status bar"
shortcut = "Ctrl+Shift+W"         # Optional default keybinding
category = "Plugins"               # Command palette category

[[commands]]
id = "word-count.configure"
name = "Word Count: Configure"
description = "Choose what to count: words, characters, reading time"
shortcut = ""
category = "Plugins"

# ─────────────────────────────────────────────
# Tooltips / Screentips
# ─────────────────────────────────────────────
[[tooltips]]
target = "status_bar.word_count"   # UI element ID
text = "Words: {words} | Chars: {chars} | ~{reading_time} min read"
shortcut = "Ctrl+Shift+W"

# ─────────────────────────────────────────────
# Dependencies
# ─────────────────────────────────────────────
[dependencies]
jackwriter-plugin-sdk = "0.1"      # Required SDK version
# Other plugin dependencies (by plugin ID):
# markdown-parser = ">=0.2"        # Example: depend on another plugin

# ─────────────────────────────────────────────
# Migrations
# ─────────────────────────────────────────────
[[migrations]]
from_version = "0.0.0"            # Applies when upgrading from any version < 0.1.0
to_version = "0.1.0"
description = "Initial install — no data migration needed"
script = ""                        # Optional: path to migration WASM module

# Example future migration:
# [[migrations]]
# from_version = "0.1.0"
# to_version = "0.2.0"
# description = "Migrate config format from flat to nested"
# script = "migrations/0.1-to-0.2.wasm"

# ─────────────────────────────────────────────
# Integrity
# ─────────────────────────────────────────────
[integrity]
sha256 = "abc123..."               # SHA-256 hash of the .wasm binary
# Future:
# signature = "base64-ed25519-sig"
# signing_key = "base64-ed25519-pubkey"

# ─────────────────────────────────────────────
# Plugin-specific configuration (user-editable)
# ─────────────────────────────────────────────
[config]
count_code_blocks = false          # Whether to count words in code blocks
count_front_matter = false         # Whether to count words in YAML front matter
show_reading_time = true           # Whether to show estimated reading time
words_per_minute = 200             # Reading speed for time estimate
```

---

## 3. Capability Permissions Model

### 3.1 Capability Tiers

| Tier | Capabilities | User Action Required |
|---|---|---|
| **Safe** (auto-granted) | `read_document`, `ui_status_bar`, `ui_toolbar`, `ui_context_menu` | None — granted on install |
| **Standard** (prompt once) | `write_document`, `ui_panel`, `ui_modal`, `clipboard`, `filesystem_scoped`, `read_all_documents` | One-time approval dialog |
| **Dangerous** (prompt + warning) | `write_all_documents`, `filesystem`, `network`, `subprocess` | Approval dialog with security warning |

### 3.2 Approval Flow

```
1. Plugin manifest declares capabilities.
2. On install, wordd categorizes each into Safe / Standard / Dangerous.
3. Safe capabilities → auto-granted silently.
4. Standard capabilities → show prompt:
     "Plugin 'X' requests: write to current document. Allow? [Y/n]"
5. Dangerous capabilities → show warning + prompt:
     "⚠ Plugin 'X' requests: NETWORK ACCESS. This allows the plugin
      to make HTTP requests to any server. This is a dangerous capability.
      Allow? [y/N]"    (default deny)
6. User choices are stored in .jackwriter/plugins/permissions.toml.
7. User can revoke capabilities later via `jack plugin permissions <id>`.
```

### 3.3 Runtime Enforcement

```
┌─────────────────────────────────────────┐
│         Plugin WASM Module              │
│                                         │
│  Calls host function:                   │
│    jw_read_document()                   │
│         │                               │
└─────────┼───────────────────────────────┘
          │
          ▼
┌─────────────────────────────────────────┐
│      wasmtime Host Functions            │
│                                         │
│  Check capability: read_document        │
│  ┌─ Granted? ──► Execute and return     │
│  └─ Denied?  ──► Return PermissionError │
│                                         │
│  All checks happen at the host boundary.│
│  The WASM module cannot bypass them.    │
└─────────────────────────────────────────┘
```

### 3.4 Capability Auditing

- Every capability check is logged at DEBUG level: `plugin=word-count cap=read_document result=granted`.
- Denied capabilities are logged at WARN level.
- `jack plugin audit <id>` shows a summary of all capability usage in the current session.

---

## 4. Sandboxing Architecture

### 4.1 WASM Runtime (wasmtime)

- Each plugin runs in its own wasmtime `Store` with isolated memory.
- **Memory limit:** 64 MB per plugin (configurable).
- **CPU limit:** Fuel-based metering; 10M fuel units per invocation (prevents infinite loops).
- **No shared memory** between plugins.
- **No ambient authority** — all host interactions go through explicit imported functions.

### 4.2 Host Functions (Plugin SDK)

The plugin SDK exposes these host functions:

```rust
// Document access (requires read_document capability)
fn jw_get_document_content() -> Result<String, PluginError>;
fn jw_get_document_id() -> Result<String, PluginError>;
fn jw_get_selection() -> Result<Option<Selection>, PluginError>;

// Document modification (requires write_document capability)
fn jw_insert_text(position: Position, text: &str) -> Result<(), PluginError>;
fn jw_replace_selection(text: &str) -> Result<(), PluginError>;

// UI contributions (requires respective ui_* capability)
fn jw_set_status_bar(segment: &str, content: &str) -> Result<(), PluginError>;
fn jw_open_panel(config: PanelConfig) -> Result<PanelHandle, PluginError>;
fn jw_show_notification(msg: &str, level: NotifyLevel) -> Result<(), PluginError>;
fn jw_register_tooltip(target: &str, text: &str) -> Result<(), PluginError>;

// Configuration
fn jw_get_config() -> Result<toml::Value, PluginError>;
fn jw_set_config(key: &str, value: toml::Value) -> Result<(), PluginError>;

// Scoped filesystem (requires filesystem_scoped capability)
fn jw_read_file(path: &str) -> Result<Vec<u8>, PluginError>;   // Scoped to plugin data dir
fn jw_write_file(path: &str, data: &[u8]) -> Result<(), PluginError>;

// Events
fn jw_subscribe(event: &str) -> Result<SubscriptionHandle, PluginError>;
fn jw_emit(event: &str, data: &str) -> Result<(), PluginError>;
```

### 4.3 Event Model

Plugins subscribe to events rather than polling:

| Event | Description | Required Capability |
|---|---|---|
| `document.change` | Document content changed | `read_document` |
| `document.save` | Document was saved | `read_document` |
| `document.open` | A document was opened | `read_document` |
| `document.close` | A document was closed | `read_document` |
| `selection.change` | User selection changed | `read_document` |
| `cursor.move` | Cursor position changed | `read_document` |
| `command.execute` | A command was executed | None |
| `plugin.config.change` | Plugin's config was updated | None |

---

## 5. Dependency Graph Resolution

### 5.1 Rules

1. A plugin may depend on other plugins (by `id` and version range).
2. wordd builds a DAG of plugin dependencies at startup.
3. **Circular dependencies are rejected** at install time.
4. If plugin A depends on plugin B, B is loaded first.
5. If B is disabled or uninstalled, A is also disabled (with user notification).
6. Version conflicts: the **newest compatible version** wins; if incompatible, install is rejected with a clear error message.

### 5.2 Upgrade & Migration

```
1. User runs `jack plugin upgrade word-count`.
2. wordd downloads/builds new version.
3. Check manifest for [[migrations]] entries.
4. If migration exists (from_version matches current):
   a. Back up plugin data.
   b. Run migration WASM module in sandbox.
   c. Verify migration succeeded (check return code).
   d. Swap old WASM for new WASM.
   e. Notify all clients.
5. If migration fails:
   a. Restore backup.
   b. Keep old version.
   c. Notify user with error details.
```

### 5.3 Dependency Resolution Algorithm

```
Input: Set of installed plugins with their manifests
Output: Ordered load sequence or error

1. Build adjacency list from [dependencies] sections.
2. Topological sort (Kahn's algorithm).
3. If cycle detected → error: "Circular dependency: A → B → C → A".
4. For each plugin in order:
   a. Check version constraints.
   b. If unsatisfied → error: "Plugin A requires B >=0.2, but B 0.1.3 is installed".
5. Return ordered load list.
```

---

## 6. Plugin Signing & Integrity

### 6.1 V1: Hash-Based Integrity

- Plugin manifest includes `[integrity].sha256` — the SHA-256 hash of the `.wasm` binary.
- On every load, wordd computes the hash and compares.
- Mismatch → refuse to load; log WARN; notify user.

### 6.2 V2 (Future): Cryptographic Signing

- Plugin authors generate an Ed25519 keypair.
- Sign the manifest (which includes the WASM hash) with the private key.
- Public key is distributed via the plugin registry or pinned in the manifest.
- wordd verifies the signature before loading.
- Key rotation: manifest supports a `signing_key` field; trust-on-first-use (TOFU) model.

### 6.3 Integrity Verification Timeline

| Event | Check |
|---|---|
| Install | Compute SHA-256; store in permissions.toml |
| Every load | Recompute SHA-256; compare to stored hash |
| Upgrade | Compute new hash; verify migration integrity; update stored hash |
| `jack doctor` | Verify all plugin hashes; report mismatches |

---

## 7. Plugin Distribution (V1: Local Only)

V1 does not include a plugin marketplace. Plugins are installed from:

1. **Local path:** `jack plugin install ./my-plugin/` (copies WASM + manifest).
2. **Git repository:** `jack plugin install https://github.com/user/jw-plugin.git` (clone, build, install).
3. **Built-in:** Word count plugin ships with JackWriter.
4. **Chat-generated:** The agentic feature builder generates plugins locally (see `05-agentic-feature-builder.md`).

Future: A curated plugin registry with signing, reviews, and automated security scanning.

---

## 8. Plugin Data Storage

Each plugin gets a scoped data directory:

```
.jackwriter/plugins/<plugin-id>/
├── manifest.toml        # Plugin manifest (read-only to plugin)
├── <plugin-id>.wasm     # Plugin binary
└── data/                # Plugin's scoped filesystem (requires filesystem_scoped)
    └── ...              # Plugin-managed files
```

- Plugins with `filesystem_scoped` can read/write within `data/` only.
- Plugins without `filesystem_scoped` cannot access any files.
- The `data/` directory is backed up during upgrades and deleted on uninstall (with user confirmation).

---

## 9. UI Contributions

Plugins contribute UI elements through a unified model that works across TUI and web:

| UI Slot | TUI Rendering | Web Rendering |
|---|---|---|
| `ui_status_bar` | Text in the bottom status line | Text in the footer bar |
| `ui_panel` | Vertical split pane (left or right) | Sidebar panel |
| `ui_toolbar` | Keybinding added to status bar hint | Button in toolbar |
| `ui_context_menu` | Entry in popup menu (TUI popup) | Entry in right-click menu |
| `ui_modal` | Centered overlay box | Modal dialog |

### Tooltip / Screentip Integration

- Every UI contribution MUST include a tooltip via the `[[tooltips]]` manifest section.
- TUI: tooltips show on focus/hover (if terminal supports mouse) or in a help line.
- Web: tooltips show on mouse hover with a 300 ms delay.
- Format: `"Label (Shortcut)"` — e.g., `"Word Count: Toggle (Ctrl+Shift+W)"`.

---

## 10. Reference Implementation: Word Count Plugin

```rust
// plugins/word-count/src/lib.rs
use jackwriter_plugin_sdk::prelude::*;

#[plugin]
struct WordCount {
    config: WordCountConfig,
}

#[derive(Deserialize)]
struct WordCountConfig {
    count_code_blocks: bool,
    count_front_matter: bool,
    show_reading_time: bool,
    words_per_minute: u32,
}

impl Plugin for WordCount {
    fn on_init(&mut self, ctx: &PluginContext) -> Result<()> {
        self.config = ctx.get_config()?;
        ctx.subscribe("document.change")?;
        ctx.subscribe("selection.change")?;
        self.update_count(ctx)?;
        Ok(())
    }

    fn on_event(&mut self, ctx: &PluginContext, event: &Event) -> Result<()> {
        match event.kind.as_str() {
            "document.change" | "selection.change" => self.update_count(ctx)?,
            "plugin.config.change" => {
                self.config = ctx.get_config()?;
                self.update_count(ctx)?;
            }
            _ => {}
        }
        Ok(())
    }
}

impl WordCount {
    fn update_count(&self, ctx: &PluginContext) -> Result<()> {
        let content = ctx.get_document_content()?;
        let selection = ctx.get_selection()?;

        let text = match selection {
            Some(sel) => &content[sel.start..sel.end],
            None => &content,
        };

        let words = count_words(text, &self.config);
        let chars = text.chars().count();
        let reading_time = words / self.config.words_per_minute.max(1) as usize;

        let display = if self.config.show_reading_time {
            format!("W:{words}  C:{chars}  ~{reading_time}m")
        } else {
            format!("W:{words}  C:{chars}")
        };

        ctx.set_status_bar("word_count", &display)?;
        Ok(())
    }
}

fn count_words(text: &str, config: &WordCountConfig) -> usize {
    // Simplified; real implementation would parse Markdown AST
    // to optionally exclude code blocks and front matter.
    text.split_whitespace().count()
}
```
