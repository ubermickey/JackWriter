# JackWriter — Security & Privacy

## 1. Threat Model

### 1.1 Assets

| Asset | Sensitivity | Location |
|---|---|---|
| Document content | HIGH — may contain personal, legal, or proprietary text | Filesystem: `.jackwriter/` and user directories |
| Version history | HIGH — contains all prior document states | `.jackwriter/versions/` |
| Workspace config | MEDIUM — may reveal file paths, plugin preferences | `.jackwriter/config.toml` |
| JWT tokens | HIGH — grants API access to wordd | `~/.jackwriter/token` |
| Workspace encryption key | CRITICAL — protects encryption at rest | `.jackwriter/encryption/workspace.key` |
| Plugin WASM binaries | MEDIUM — untrusted code in sandbox | `.jackwriter/plugins/` |
| Daemon logs | LOW — no doc content; may contain filenames | `.jackwriter/logs/` |
| Chat history | MEDIUM — contains user intent and generated code | In-memory only (default) |

### 1.2 Threat Actors

| Actor | Capability | Motivation |
|---|---|---|
| **Local malicious process** | Read/write user-accessible files | Steal documents, inject plugins |
| **Malicious plugin** | Execute within WASM sandbox | Exfiltrate data, escalate privileges |
| **Network attacker (localhost)** | Intercept unencrypted localhost traffic | Steal tokens, inject edits |
| **Network attacker (remote mode)** | MitM remote connection | Steal documents, modify content |
| **Supply chain attacker** | Compromise dependency | Backdoor wordd or plugins |
| **Physical access attacker** | Access unlocked machine | Read files from disk |
| **Prompt injection via chat** | Craft input that manipulates the LLM | Execute unintended actions, bypass approval gates |

### 1.3 Attack Surfaces

```
┌─────────────────────────────────────────────────┐
│               ATTACK SURFACES                    │
│                                                  │
│  1. HTTP/WS API (:7711/:7712)                   │
│     - Token theft / replay                       │
│     - Unauthorized API access                    │
│     - Injection in file paths                    │
│                                                  │
│  2. Plugin System                                │
│     - WASM sandbox escape                        │
│     - Capability escalation                      │
│     - Malicious manifest                         │
│                                                  │
│  3. Chat / LLM Integration                       │
│     - Prompt injection                           │
│     - Code injection in generated plugins        │
│     - Denial of service via large prompts        │
│                                                  │
│  4. Filesystem                                   │
│     - Symlink attacks                            │
│     - Path traversal                             │
│     - Race conditions (TOCTOU)                   │
│                                                  │
│  5. Dependencies                                 │
│     - Supply chain compromise                    │
│     - Known CVEs in transitive deps              │
│                                                  │
│  6. Physical / Local                             │
│     - Unencrypted files on disk                  │
│     - Token files with wrong permissions         │
│     - Clipboard snooping                         │
└─────────────────────────────────────────────────┘
```

## 2. Encryption at Rest

### 2.1 Approach

- **Algorithm:** XChaCha20-Poly1305 (via `ring` or `chacha20poly1305` crate)
- **Key derivation:** Argon2id from user passphrase → 256-bit key
- **Key storage:** `.jackwriter/encryption/workspace.key` (encrypted with passphrase-derived KEK)
- **Scope:** Encrypts document files and version history; index.db stores only hashed filenames when encryption is enabled.

### 2.2 Flow

```
1. User runs `jack init --encrypt` or enables encryption later.
2. Prompt for passphrase (never stored; never logged).
3. Derive KEK using Argon2id (memory=64MB, iterations=3, parallelism=1).
4. Generate random 256-bit workspace key (DEK).
5. Encrypt DEK with KEK → store in workspace.key.
6. On open: prompt passphrase → derive KEK → decrypt DEK → use DEK for docs.
7. Documents are encrypted before writing to disk; decrypted on read.
8. Version history (git objects) is encrypted at the blob level.
```

### 2.3 Threat Coverage

| Threat | Mitigation |
|---|---|
| Physical access to disk | Documents encrypted at rest |
| Stolen backup | Encrypted; useless without passphrase |
| Memory dump | DEK is zeroized on lock/close (zeroize crate) |
| Weak passphrase | Argon2id makes brute-force expensive; warn on short passphrases |

## 3. Encryption in Transit

### 3.1 Localhost Mode (Default)

- **Transport:** Plain HTTP/WS on `127.0.0.1` only.
- **Binding:** wordd binds to `127.0.0.1`, **never** `0.0.0.0`.
- **Rationale:** Localhost traffic doesn't traverse a network interface; TLS adds complexity and latency without security benefit for loopback.
- **Defense in depth:** Bearer token required on every request regardless.

### 3.2 Remote Mode (Future)

- **Transport:** TLS 1.3 (mandatory) + application-layer E2E encryption.
- **E2E approach:** Noise Protocol Framework (XX pattern).
  - Client and server exchange X25519 ephemeral keys.
  - All document content is encrypted end-to-end; the transport server (if proxied) cannot read content.
- **Certificate:** Self-signed with pinning; or Let's Encrypt for custom domains.
- **Key exchange:** QR code / pairing code displayed on the server; scanned/entered on client.

## 4. Localhost Pairing Flow

```
                  ┌─────────┐                    ┌─────────┐
                  │  wordd  │                    │ Client  │
                  └────┬────┘                    └────┬────┘
                       │                              │
  jack start           │   Generate pairing code      │
  ─────────────────►   │   (6 chars, crypto-random)   │
                       │   Display in terminal        │
                       │   Write to ~/.jackwriter/    │
                       │   pairing (0600, TTL=5min)   │
                       │                              │
                       │                              │  User enters code
                       │    POST /api/v1/pair         │  in web or CLI
                       │    { "code": "A1B2C3" }      │
                       │◄─────────────────────────────│
                       │                              │
                       │  Validate code               │
                       │  Delete pairing file          │
                       │  Generate JWT                │
                       │                              │
                       │  200 { "token": "eyJ..." }   │
                       │─────────────────────────────►│
                       │                              │
                       │  Store token                 │
                       │  (file 0600 or browser       │
                       │   sessionStorage)            │
                       │                              │
                       │  All subsequent requests:     │
                       │  Authorization: Bearer <jwt> │
                       │◄─────────────────────────────│
                       │                              │
```

### Token Details

| Property | Value |
|---|---|
| Algorithm | HS256 |
| Secret | Random 256-bit, generated at `jack start`, stored in memory only |
| Expiry | 24 hours |
| Refresh | Auto-refresh on activity (sliding window) |
| Revocation | All tokens invalidated on `jack stop` or new pairing |
| Storage (CLI/TUI) | `~/.jackwriter/token` (0600) |
| Storage (Web) | `sessionStorage` (not `localStorage` — cleared on tab close) |

## 5. Logging Policy

### 5.1 Rules

1. **NEVER log document content** — not in debug, info, warn, or error levels.
2. **NEVER log passphrases or keys** — not even hashed.
3. **Filenames may be logged** at debug level only (not in production default).
4. **Document IDs** (opaque UUIDs) may be logged at info level.
5. **Plugin names and versions** are logged on load/unload.
6. **API endpoints and status codes** are logged (no request bodies).
7. **Chat messages are NOT logged** by default; opt-in via config.

### 5.2 Log Levels (Default Configuration)

| Level | What's Logged | Default |
|---|---|---|
| ERROR | Crashes, data corruption, security events | ON |
| WARN | Disk space, deprecated config, plugin failures | ON |
| INFO | Startup/shutdown, client connect/disconnect, plugin lifecycle | ON |
| DEBUG | Filenames, API routes, timing details | OFF |
| TRACE | Internal state transitions | OFF |

### 5.3 Log Rotation

- Logs stored in `.jackwriter/logs/wordd.log`.
- Rotated daily; retained for 7 days.
- Maximum total size: 50 MB.
- `jack clean --logs` purges all logs immediately.

## 6. Incident Response Plan

### 6.1 Severity Levels

| Level | Definition | Response |
|---|---|---|
| **SEV-1 Critical** | Data loss or unauthorized data access | Immediate fix; notify all users (blog/GitHub) |
| **SEV-2 High** | Sandbox escape, token leak, privilege escalation | Fix within 48h; security advisory |
| **SEV-3 Medium** | Denial of service, information disclosure (metadata only) | Fix in next release; changelog note |
| **SEV-4 Low** | Cosmetic security issue, hardening improvement | Backlog; fix when convenient |

### 6.2 Response Steps

```
1. DETECT  — Automated tests, user reports, dependency alerts (cargo-audit, npm audit).
2. TRIAGE  — Assign severity level. SEV-1/2: drop everything.
3. CONTAIN — Disable affected feature/plugin. Push advisory.
4. FIX     — Develop and test patch on isolated branch.
5. RELEASE — Publish patched version. Tag security release.
6. REVIEW  — Post-incident review. Add regression test. Update threat model.
```

### 6.3 Dependency Auditing

- `cargo audit` runs in CI on every PR and nightly.
- `npm audit` runs in CI for web packages.
- `cargo deny` checks licenses and known-bad crates.
- Dependabot / Renovate enabled for automated PRs on vulnerability disclosures.

## 7. Secrets Scanning

- **Pre-commit hook** using `trufflehog` or `gitleaks` to prevent accidental secret commits.
- **CI check** scans every PR for high-entropy strings, API keys, private keys.
- **Runtime:** wordd never reads environment variables it doesn't expect; unexpected env vars are ignored (not logged).

## 8. Plugin Security Summary

(Full details in `04-plugin-system.md`)

- Plugins run in WASM sandbox with capability-based permissions.
- No ambient access to filesystem, network, or documents.
- Each capability must be declared in manifest AND approved by user.
- Plugin integrity: SHA-256 hash stored in manifest; verified on every load.
- Future: plugin signing with Ed25519 keys.

## 9. Prompt Injection Defenses

(Full details in `05-agentic-feature-builder.md`)

| Defense | Description |
|---|---|
| **Input sanitization** | Chat input is stripped of control characters and system-prompt-like patterns |
| **Structured output** | LLM output is parsed as structured JSON/TOML; free-form code is sandboxed |
| **Approval gates** | Every generated artifact must be user-approved before execution |
| **Capability limits** | Generated plugins inherit ONLY capabilities the user explicitly grants |
| **No-exec on parse** | Generated code is compiled to WASM, never executed as native code |
| **Rate limiting** | Max 10 chat requests per minute; max 5 plugin generations per session |
| **Content isolation** | Document content is NEVER included in LLM prompts without explicit user action |

## 10. Privacy Principles

1. **Local-first:** Data never leaves the machine unless the user explicitly enables remote mode.
2. **No telemetry by default:** Opt-in only. When enabled, collects anonymous command counts (not content).
3. **No accounts:** No sign-up, no email, no tracking.
4. **Transparent data:** All data is in human-readable files in `.jackwriter/`; the user can inspect and delete anything.
5. **Right to delete:** `jack purge` removes all JackWriter data from the machine, including keys, logs, and cache.
6. **Minimal attack surface:** wordd binds to localhost only; no UPnP, no mDNS, no broadcast.
