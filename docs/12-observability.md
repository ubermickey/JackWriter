# JackWriter — Observability

## 1. Principles

1. **Privacy first** — never collect or display document content.
2. **Local first** — all metrics and logs stay on the user's machine by default.
3. **Opt-in only** — no telemetry without explicit user consent.
4. **Useful defaults** — out-of-the-box logging and status commands cover most debugging needs.

---

## 2. Logging

### 2.1 Log Format

```
2026-02-21T14:30:00.123Z INFO  [wordd::api] Client connected client_type=tui session_id=abc123
2026-02-21T14:30:01.456Z INFO  [wordd::doc] Document opened doc_id=uuid-1234
2026-02-21T14:30:05.789Z DEBUG [wordd::sync] Changes broadcast doc_id=uuid-1234 clients=2 bytes=142
2026-02-21T14:30:10.012Z WARN  [wordd::plugin] Plugin fuel exhausted plugin_id=word-count
2026-02-21T14:30:15.345Z ERROR [wordd::version] Git commit failed error="disk full"
```

### 2.2 What's Logged

| Category | Level | Example | Contains Content? |
|---|---|---|---|
| API requests | INFO | `GET /api/v1/docs 200 12ms` | No |
| Client connections | INFO | `Client connected client_type=web` | No |
| Document lifecycle | INFO | `Document opened doc_id=...` | No |
| Document sync | DEBUG | `Changes broadcast bytes=142` | No (only byte count) |
| Plugin lifecycle | INFO | `Plugin loaded plugin_id=word-count` | No |
| Plugin errors | WARN/ERROR | `Plugin crashed plugin_id=...` | No |
| Auth events | INFO | `Pairing successful`, `Token expired` | No |
| Config changes | INFO | `Config reloaded` | No (never logs config values) |
| Performance | DEBUG | `Render latency p95=12ms` | No |
| Filesystem errors | ERROR | `Write failed: disk full` | No (only error type) |

### 2.3 What's NEVER Logged

- Document content (text, Markdown, any user writing)
- File names (except at DEBUG level, which is off by default)
- Passphrases or encryption keys
- API keys or tokens (even hashed)
- Chat messages (user's feature requests)
- Full file paths (only relative paths at DEBUG level)

### 2.4 Log Configuration

```toml
# In .jackwriter/config.toml
[logging]
level = "info"           # error | warn | info | debug | trace
max_size_mb = 50         # Max total log size before rotation
retention_days = 7       # Days to keep old logs
```

### 2.5 Log Access

```bash
# View recent logs
jack logs

# View logs with filtering
jack logs --level error
jack logs --since "1 hour ago"
jack logs --grep "plugin"

# Clear all logs
jack clean --logs
```

---

## 3. Metrics (Local Dashboard)

### 3.1 Collected Metrics

All metrics are stored in memory and optionally in SQLite. They reset on daemon restart.

| Metric | Type | Description |
|---|---|---|
| `daemon.uptime` | Gauge | Seconds since daemon started |
| `daemon.memory_rss` | Gauge | Resident set size in bytes |
| `daemon.cpu_percent` | Gauge | CPU usage percentage |
| `clients.connected` | Gauge | Number of connected clients |
| `clients.total` | Counter | Total client connections since start |
| `docs.open` | Gauge | Number of currently open documents |
| `docs.total_edits` | Counter | Total document edits since start |
| `docs.sync_latency_ms` | Histogram | Sync propagation latency |
| `api.requests_total` | Counter | Total API requests by endpoint |
| `api.request_duration_ms` | Histogram | Request processing time |
| `api.errors_total` | Counter | Total API errors by status code |
| `plugins.loaded` | Gauge | Number of loaded plugins |
| `plugins.errors_total` | Counter | Total plugin errors |
| `plugins.fuel_exhausted` | Counter | Times a plugin hit fuel limit |
| `editor.keystroke_latency_ms` | Histogram | Keystroke-to-render latency (TUI) |
| `editor.startup_ms` | Gauge | Last startup time |
| `versions.commits_total` | Counter | Total version commits |
| `versions.repo_size_bytes` | Gauge | Version history size |
| `chat.requests_total` | Counter | Total chat messages |
| `chat.plugins_generated` | Counter | Total plugins generated via chat |

### 3.2 Viewing Metrics

```bash
# Quick status
jack status
# Output:
#   wordd daemon
#   Status:    running (PID 12345)
#   Uptime:    2h 34m
#   Memory:    42 MB
#   Clients:   2 (tui, web)
#   Documents: 3 open
#   Plugins:   1 loaded (word-count)
#   Sync:      p50=8ms p95=45ms p99=120ms

# Detailed metrics (JSON)
jack status --json

# Metrics endpoint (for custom dashboards)
curl http://127.0.0.1:7711/api/v1/metrics
# Returns Prometheus-compatible text format
```

### 3.3 Metrics Endpoint

```
GET /api/v1/metrics
Authorization: Bearer <jwt>

# HELP jw_daemon_uptime_seconds Daemon uptime in seconds
# TYPE jw_daemon_uptime_seconds gauge
jw_daemon_uptime_seconds 9240

# HELP jw_daemon_memory_rss_bytes Resident set size
# TYPE jw_daemon_memory_rss_bytes gauge
jw_daemon_memory_rss_bytes 44040192

# HELP jw_clients_connected Current connected clients
# TYPE jw_clients_connected gauge
jw_clients_connected 2

# HELP jw_docs_sync_latency_ms Document sync latency
# TYPE jw_docs_sync_latency_ms histogram
jw_docs_sync_latency_ms_bucket{le="10"} 450
jw_docs_sync_latency_ms_bucket{le="50"} 498
jw_docs_sync_latency_ms_bucket{le="100"} 500
jw_docs_sync_latency_ms_bucket{le="200"} 500
jw_docs_sync_latency_ms_bucket{le="+Inf"} 500
jw_docs_sync_latency_ms_sum 4520
jw_docs_sync_latency_ms_count 500

# HELP jw_api_requests_total Total API requests
# TYPE jw_api_requests_total counter
jw_api_requests_total{method="GET",path="/api/v1/docs",status="200"} 142
jw_api_requests_total{method="PUT",path="/api/v1/docs/:id",status="200"} 89
```

---

## 4. Health Checks

### 4.1 Health Endpoint

```
GET /api/v1/health

{
  "status": "healthy",          // "healthy" or "degraded"
  "version": "0.1.0",
  "uptime_seconds": 9240,
  "connected_clients": 2,
  "checks": {
    "database": "ok",           // SQLite connection works
    "versions": "ok",           // Git repo accessible
    "plugins": "ok",            // All enabled plugins running
    "disk_space": "ok"          // >100MB free
  }
}
```

### 4.2 Degraded Conditions

| Check | Degraded When | Impact |
|---|---|---|
| `database` | SQLite open fails or WAL too large | Search unavailable; metadata stale |
| `versions` | Git operation fails | Version history paused |
| `plugins` | Any enabled plugin crashed | That plugin's features unavailable |
| `disk_space` | < 100MB free | Auto-save paused; warning to user |

---

## 5. Alerts (Local Notifications)

wordd emits alerts to connected clients when issues are detected:

| Alert | Condition | Client Display |
|---|---|---|
| `disk_space_low` | < 100MB free | Status bar: "Disk space low" (yellow) |
| `disk_space_critical` | < 10MB free | Modal: "Critical: disk full. Save disabled." |
| `plugin_crashed` | Plugin WASM trap | Status bar: "Plugin X crashed" |
| `version_history_large` | > 1GB | Status bar: "Version history large. Run `jack prune`" |
| `index_stale` | Index > 1 hour old | Background re-index triggered |
| `connection_lost` | WS connection dropped | Status bar: "Disconnected — reconnecting..." |
| `token_expiring` | Token expires in < 1 hour | Auto-refresh attempted |

---

## 6. Anonymous Telemetry (Opt-In)

### 6.1 What's Collected (When Opted In)

```json
{
  "event": "session_summary",
  "timestamp": "2026-02-21T00:00:00Z",
  "jackwriter_version": "0.1.0",
  "os": "linux",
  "session_duration_minutes": 45,
  "commands_used": {
    "file_save": 12,
    "edit_undo": 5,
    "view_toggle_preview": 3,
    "chat_send": 2
  },
  "plugins_loaded": 1,
  "client_types": ["tui", "web"],
  "documents_opened": 3,
  "avg_sync_latency_ms": 15,
  "errors": 0
}
```

### 6.2 What's NEVER Collected

- Document content
- File names or paths
- Chat messages
- API keys
- IP addresses (telemetry is anonymous)
- Machine identifiers (no hardware fingerprinting)

### 6.3 How to Enable/Disable

```toml
# In .jackwriter/config.toml
[telemetry]
enabled = true   # Set to false (default) to disable
```

```bash
# Or via CLI
jack config set telemetry.enabled true
jack config set telemetry.enabled false
```

---

## 7. Performance Dashboards (Self-Hosted)

For users who want visual dashboards, wordd's Prometheus-compatible metrics endpoint can be scraped by:

1. **Prometheus** + **Grafana** (full observability stack)
2. **VictoriaMetrics** (lightweight alternative)
3. Or just `jack status --json` piped to any visualization tool

### Example Grafana Dashboard Panels

| Panel | Metric | Purpose |
|---|---|---|
| Sync Latency (p50/p95/p99) | `jw_docs_sync_latency_ms` | Ensure sync stays under 200ms |
| Memory Usage | `jw_daemon_memory_rss_bytes` | Catch memory leaks |
| API Request Rate | `jw_api_requests_total` | Understand usage patterns |
| Error Rate | `jw_api_errors_total` | Catch regressions |
| Plugin Health | `jw_plugins_errors_total` | Monitor plugin stability |
| Editor Latency | `jw_editor_keystroke_latency_ms` | Ensure typing stays under 16ms |

---

## 8. Debugging Guide

### Common Issues

| Symptom | Diagnosis | Fix |
|---|---|---|
| "Daemon lost" in client | `jack status` shows not running | `jack start` |
| Slow typing | `jack status --json` → check `keystroke_latency_ms` | Profile with `RUST_LOG=debug jack tui`; check for slow plugins |
| Sync not working | Check `jack status` → `connected_clients` | Verify both clients use same workspace; check token |
| Plugin not loading | `jack logs --grep plugin` | Check manifest; verify WASM hash; check capabilities |
| High memory | `jack status` → memory | Check for large open documents; restart daemon |
| Version history large | `jack status` → `versions.repo_size_bytes` | `jack prune --older-than 30d` |
