# JackWriter — Data Schema

## 1. Workspace Directory Structure

```
.jackwriter/
├── config.toml              # Workspace configuration
├── index.db                 # SQLite database: file index, metadata, search
├── index.db-wal             # SQLite write-ahead log
├── token                    # JWT for API auth (file permission 0600)
├── pairing                  # Ephemeral one-time pairing code (TTL: 5 min)
├── pid                      # Daemon PID file
├── versions/                # Bare git repository for document snapshots
│   └── .git/
├── plugins/                 # Installed plugins
│   ├── word-count/
│   │   ├── manifest.toml    # Plugin manifest
│   │   ├── word-count.wasm  # Compiled plugin binary
│   │   └── data/            # Plugin-scoped data directory
│   └── permissions.toml     # Capability grants for all plugins
├── staging/                 # Temporary: chat-generated plugins before install
│   └── <plugin-id>/
├── cache/                   # Render cache, search cache
│   ├── render/
│   └── search/
├── logs/                    # Daemon logs (7-day retention)
│   └── wordd.log
└── encryption/              # Key material (file permission 0600)
    └── workspace.key        # Encrypted workspace DEK
```

---

## 2. Configuration Schema (`config.toml`)

```toml
# JackWriter Workspace Configuration
# Human-editable. Changes take effect on save (live reload).

[workspace]
name = "My Writing"                  # Display name
auto_save_interval = 30              # Auto-save interval in seconds (0 = disabled)
auto_version = true                  # Auto-create versions on save

[editor]
tab_size = 4                         # Tab width in spaces
insert_spaces = true                 # Use spaces instead of tabs
word_wrap = true                     # Wrap long lines
line_numbers = false                 # Show line numbers
font_size = 14                       # Editor font size (web only)
theme = "auto"                       # "light", "dark", or "auto" (follows OS)

[preview]
enabled = true                       # Show preview pane by default
sync_scroll = true                   # Sync scroll between editor and preview
render_front_matter = false          # Show YAML front matter in preview

[daemon]
http_port = 7711                     # HTTP API port
ws_port = 7712                       # WebSocket port
bind_address = "127.0.0.1"          # NEVER change to 0.0.0.0 unless you know the risks
max_clients = 10                     # Maximum concurrent client connections
idle_timeout = 300                   # Seconds of inactivity before auto-optimization

[chat]
provider = "anthropic"               # LLM provider: "anthropic", "openai", "local"
model = "claude-sonnet-4-20250514"            # Model identifier
api_key_env = "ANTHROPIC_API_KEY"    # Environment variable name (NEVER put actual key here)
max_tokens = 4096                    # Max response tokens
temperature = 0.2                    # Low for code generation

[encryption]
enabled = false                      # Enable encryption at rest
# Passphrase is NEVER stored here — prompted at unlock time

[telemetry]
enabled = false                      # Opt-in anonymous usage telemetry
# When enabled: only command counts, never content

[logging]
level = "info"                       # "error", "warn", "info", "debug", "trace"
max_size_mb = 50                     # Maximum total log size
retention_days = 7                   # Days to keep logs
```

---

## 3. SQLite Schema (`index.db`)

```sql
-- JackWriter Index Database
-- This database stores metadata and search indexes.
-- It NEVER stores document content (privacy by design).
-- It can be safely deleted and rebuilt from the filesystem.

PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

-- ─────────────────────────────────────────────
-- Documents: file metadata index
-- ─────────────────────────────────────────────
CREATE TABLE documents (
    id          TEXT PRIMARY KEY,          -- UUID
    name        TEXT NOT NULL,             -- Filename (without path)
    path        TEXT NOT NULL UNIQUE,      -- Relative path from workspace root
    size_bytes  INTEGER NOT NULL DEFAULT 0,
    word_count  INTEGER NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL,             -- ISO 8601
    modified_at TEXT NOT NULL,             -- ISO 8601
    indexed_at  TEXT NOT NULL,             -- Last index time
    content_hash TEXT NOT NULL,            -- SHA-256 of content (for change detection)
    is_deleted  INTEGER NOT NULL DEFAULT 0 -- Soft delete (trash)
);

CREATE INDEX idx_documents_path ON documents(path);
CREATE INDEX idx_documents_modified ON documents(modified_at DESC);
CREATE INDEX idx_documents_name ON documents(name);

-- ─────────────────────────────────────────────
-- Full-text search index (for document content search)
-- Uses FTS5 with content stored externally (in actual files)
-- ─────────────────────────────────────────────
CREATE VIRTUAL TABLE documents_fts USING fts5(
    name,
    content,
    content='',              -- External content: we manage updates manually
    tokenize='porter unicode61'
);

-- Triggers to keep FTS in sync
CREATE TRIGGER documents_fts_insert AFTER INSERT ON documents BEGIN
    -- FTS content is populated by the indexing pipeline, not this trigger
    -- This trigger is a placeholder for the re-indexing signal
END;

-- ─────────────────────────────────────────────
-- Plugins: installed plugin registry
-- ─────────────────────────────────────────────
CREATE TABLE plugins (
    id          TEXT PRIMARY KEY,          -- Plugin ID from manifest
    name        TEXT NOT NULL,
    version     TEXT NOT NULL,             -- SemVer
    enabled     INTEGER NOT NULL DEFAULT 1,
    installed_at TEXT NOT NULL,            -- ISO 8601
    wasm_hash   TEXT NOT NULL,             -- SHA-256 of .wasm binary
    manifest    TEXT NOT NULL              -- Full manifest as TOML string
);

-- ─────────────────────────────────────────────
-- Plugin permissions: granted capabilities
-- ─────────────────────────────────────────────
CREATE TABLE plugin_permissions (
    plugin_id   TEXT NOT NULL REFERENCES plugins(id) ON DELETE CASCADE,
    capability  TEXT NOT NULL,             -- e.g., "read_document", "network"
    granted     INTEGER NOT NULL DEFAULT 0,
    granted_at  TEXT,                      -- ISO 8601 (when user approved)
    PRIMARY KEY (plugin_id, capability)
);

-- ─────────────────────────────────────────────
-- Sessions: active client sessions
-- ─────────────────────────────────────────────
CREATE TABLE sessions (
    id          TEXT PRIMARY KEY,          -- Session UUID
    client_type TEXT NOT NULL,             -- "cli", "tui", "web"
    connected_at TEXT NOT NULL,            -- ISO 8601
    last_active TEXT NOT NULL,             -- ISO 8601
    token_hash  TEXT NOT NULL              -- SHA-256 of JWT (for revocation)
);

-- ─────────────────────────────────────────────
-- Key-value store: general metadata
-- ─────────────────────────────────────────────
CREATE TABLE metadata (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

-- Bootstrap metadata
INSERT INTO metadata (key, value) VALUES
    ('schema_version', '1'),
    ('created_at', datetime('now')),
    ('jackwriter_version', '0.1.0');
```

---

## 4. Version History Schema (Git-based)

Version history uses a bare git repository in `.jackwriter/versions/`:

### Commit Format

```
Author: JackWriter <jackwriter@localhost>
Date:   2026-02-21T14:30:00Z

Auto-save: myfile.md

JW-Doc-ID: <uuid>
JW-Doc-Path: <relative-path>
JW-Doc-Size: <bytes>
JW-Word-Count: <count>
JW-Trigger: auto-save|manual-save|restore
```

### Tree Structure

The git tree mirrors the workspace file structure:

```
versions/.git/
  └── (bare git objects)

Conceptual tree at each commit:
├── documents/
│   ├── myfile.md          # Document content (or encrypted blob)
│   └── subfolder/
│       └── notes.md
└── metadata/
    └── snapshot.json      # Metadata at time of snapshot
```

### Encryption Note

When workspace encryption is enabled:
- Git blobs contain **encrypted** document content.
- The encryption key (DEK) is needed to read any version.
- `snapshot.json` in metadata is also encrypted.
- Commit messages contain only UUIDs, not filenames (to prevent metadata leakage).

---

## 5. Plugin Permissions File (`permissions.toml`)

```toml
# Auto-managed by wordd. Can be manually edited.

[word-count]
read_document = true
ui_status_bar = true
# All other capabilities default to false

# Example of a plugin with more permissions:
# [document-outline]
# read_document = true
# ui_panel = true
# filesystem_scoped = true
```

---

## 6. Token File Format (`~/.jackwriter/token`)

Plain text file containing a single JWT:

```
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJqYWNrd3JpdGVyIiwiaWF0IjoxNzA4NTIzMjAwLCJleHAiOjE3MDg2MDk2MDAsIndvcmtzcGFjZSI6Ii9ob21lL3VzZXIvZG9jcyJ9.signature
```

JWT claims:

```json
{
  "sub": "jackwriter",
  "iat": 1708523200,
  "exp": 1708609600,
  "workspace": "/home/user/docs",
  "client_type": "tui"
}
```

File permissions: `0600` (owner read/write only).

---

## 7. Data Lifecycle

```
CREATE:  jack init → .jackwriter/ created → index.db initialized → config.toml written
USE:     jack tui/web → documents read/written → index updated → versions committed
CLEAN:   jack clean → cache/ deleted → old logs deleted → index optimized
DOCTOR:  jack doctor → index rebuilt → git repo verified → config validated
PURGE:   jack purge → entire .jackwriter/ deleted → global token deleted → clean exit
```

---

## 8. Backup & Recovery

| Data | Backup Method | Recovery |
|---|---|---|
| Documents | User's normal backup tools (Time Machine, rsync, etc.) | Copy files back |
| Version history | `.jackwriter/versions/` is a git repo — git push to remote for backup | git clone |
| Configuration | `.jackwriter/config.toml` is a single file | Copy back or `jack init` for defaults |
| Index | Rebuilt automatically from filesystem | `jack doctor` |
| Plugins | `.jackwriter/plugins/` directory | Re-install from source |
| Encryption key | `.jackwriter/encryption/workspace.key` — **CRITICAL**: if lost, encrypted data is irrecoverable | User must back up separately |
