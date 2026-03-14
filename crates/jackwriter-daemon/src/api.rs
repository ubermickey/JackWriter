use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::routing::get;
use axum::{Json, Router};
use serde::Deserialize;

use crate::state::{AppState, DocSnapshot};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/v1/health", get(health))
        .route("/api/v1/docs", get(list_docs).post(create_doc))
        .route(
            "/api/v1/docs/{id}",
            get(get_doc).put(update_doc).delete(delete_doc),
        )
        .route("/api/v1/docs/{id}/history", get(doc_history))
        .route(
            "/api/v1/docs/{id}/history/{commit_id}",
            get(get_version),
        )
        .route("/api/v1/plugins", get(list_plugins))
        .route("/api/v1/plugins/analyze", axum::routing::post(analyze_content))
        .route("/api/v1/chat", axum::routing::post(chat))
        .route("/api/v1/implement", axum::routing::post(implement))
        .route("/api/v1/critique", axum::routing::post(critique_ui))
}

// ── Health ────────────────────────────────────────────────────────

#[derive(serde::Serialize)]
struct HealthResponse {
    status: &'static str,
    version: &'static str,
    uptime_seconds: u64,
}

async fn health(State(state): State<AppState>) -> Json<HealthResponse> {
    Json(HealthResponse {
        status: "healthy",
        version: env!("CARGO_PKG_VERSION"),
        uptime_seconds: state.uptime_secs().await,
    })
}

// ── List documents ────────────────────────────────────────────────

#[derive(serde::Serialize)]
struct DocSummaryResponse {
    id: String,
    name: String,
    modified_at: String,
    size_bytes: u64,
}

async fn list_docs(State(state): State<AppState>) -> Json<Vec<DocSummaryResponse>> {
    let summaries = state.list_docs().await;
    Json(
        summaries
            .into_iter()
            .map(|s| DocSummaryResponse {
                id: s.id,
                name: s.name,
                modified_at: s.modified_at.to_rfc3339(),
                size_bytes: s.size_bytes,
            })
            .collect(),
    )
}

// ── Get document ──────────────────────────────────────────────────

async fn get_doc(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Result<Json<DocSnapshot>, StatusCode> {
    // Try UUID first, then fall back to filename-based lookup
    if let Some(snap) = state.get_doc_by_uuid(&id).await {
        return Ok(Json(snap));
    }
    state
        .get_doc(&id)
        .await
        .map(Json)
        .ok_or(StatusCode::NOT_FOUND)
}

// ── Create document ───────────────────────────────────────────────

#[derive(Deserialize)]
struct CreateDocRequest {
    name: String,
    #[serde(default)]
    content: String,
}

async fn create_doc(
    State(state): State<AppState>,
    Json(req): Json<CreateDocRequest>,
) -> (StatusCode, Json<DocSnapshot>) {
    let snap = state.create_doc(&req.name, &req.content).await;
    (StatusCode::CREATED, Json(snap))
}

// ── Update document ───────────────────────────────────────────────

#[derive(Deserialize)]
struct UpdateDocRequest {
    content: String,
}

async fn update_doc(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(req): Json<UpdateDocRequest>,
) -> Result<Json<DocSnapshot>, StatusCode> {
    // Try UUID first
    if let Some(snap) = state.update_doc(&id, &req.content).await {
        return Ok(Json(snap));
    }
    // Load from filesystem, then update
    if state.get_doc(&id).await.is_some() {
        // Now it's in the cache — find its UUID and update
        if let Some(snap) = state.update_doc_by_name(&id, &req.content).await {
            return Ok(Json(snap));
        }
    }
    Err(StatusCode::NOT_FOUND)
}

// ── Delete document ───────────────────────────────────────────────

async fn delete_doc(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> StatusCode {
    if state.delete_doc(&id).await {
        StatusCode::NO_CONTENT
    } else {
        StatusCode::NOT_FOUND
    }
}

// ── Version history ──────────────────────────────────────────────

#[derive(serde::Serialize)]
struct VersionEntryResponse {
    commit_id: String,
    message: String,
    timestamp: String,
}

async fn doc_history(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Json<Vec<VersionEntryResponse>> {
    let filename = if id.ends_with(".md") {
        id
    } else {
        format!("{}.md", id)
    };
    let entries = state.version_log(&filename, 50);
    Json(
        entries
            .into_iter()
            .map(|e| VersionEntryResponse {
                commit_id: e.commit_id,
                message: e.message,
                timestamp: e.timestamp.to_rfc3339(),
            })
            .collect(),
    )
}

async fn get_version(
    State(state): State<AppState>,
    Path((id, commit_id)): Path<(String, String)>,
) -> Result<Json<serde_json::Value>, StatusCode> {
    let filename = if id.ends_with(".md") {
        id
    } else {
        format!("{}.md", id)
    };
    state
        .get_version_content(&commit_id, &filename)
        .map(|content| {
            Json(serde_json::json!({
                "commit_id": commit_id,
                "filename": filename,
                "content": content,
            }))
        })
        .ok_or(StatusCode::NOT_FOUND)
}

// ── Plugins ──────────────────────────────────────────────────────

async fn list_plugins(State(state): State<AppState>) -> Json<Vec<serde_json::Value>> {
    let registry = state.plugins().lock().unwrap();
    let manifests: Vec<_> = registry
        .list()
        .into_iter()
        .map(|m| serde_json::to_value(m).unwrap_or_default())
        .collect();
    Json(manifests)
}

#[derive(Deserialize)]
struct AnalyzeContentRequest {
    content: String,
}

async fn analyze_content(
    State(state): State<AppState>,
    Json(req): Json<AnalyzeContentRequest>,
) -> Json<serde_json::Value> {
    let registry = state.plugins().lock().unwrap();
    let results = registry.analyze(&req.content);
    let output: Vec<_> = results
        .into_iter()
        .map(|(id, resp)| {
            serde_json::json!({
                "plugin_id": id,
                "word_count": resp.word_count,
                "extras": resp.extras,
            })
        })
        .collect();
    Json(serde_json::json!({ "results": output }))
}

// ── Chat ─────────────────────────────────────────────────────────

#[derive(Deserialize)]
struct ChatRequest {
    message: String,
    #[serde(default)]
    mode: String,
}

async fn chat(
    Json(req): Json<ChatRequest>,
) -> Json<serde_json::Value> {
    let response = call_claude_cli(&req.message, &req.mode).await;
    Json(serde_json::json!({ "response": response }))
}

/// Spawn the `claude` CLI as a subprocess with the user's message.
/// Falls back to a simple echo if the CLI isn't available.
async fn call_claude_cli(message: &str, mode: &str) -> String {
    let system_prompt = if mode == "feature" {
        "You are a friendly assistant built into JackWriter, a simple Markdown writing app. \
        The user wants to add a new capability to their editor — but they are not a developer. \
        Listen to what they describe in plain English. Ask one clarifying question at a time if \
        needed. Describe exactly what the feature will do in simple, everyday language. \
        Do not use technical terms, code, or jargon. Focus on what the user will see and feel, \
        not how it works under the hood."
    } else {
        "You are the JackWriter writing assistant embedded in a Markdown word processor. \
        Help the user write and edit Markdown documents. When generating content, wrap it in \
        ```markdown code fences so the user can insert it directly into the editor. \
        Keep responses concise and focused on the user's request."
    };

    match call_claude_raw(message, system_prompt).await {
        Ok(output) => output,
        Err(e) => {
            tracing::warn!("{}", e);
            e
        }
    }
}

// ── Autonomous Feature Implementation ────────────────────────────

/// Minimal context passed to Claude — just the feature contract and one example.
/// Unix principle: small, focused inputs. AI principle: contract-first design.
const IMPLEMENT_CONTEXT_FILES: &[&str] = &[
    "packages/web/src/features/types.ts",     // Feature interface + AI-MODULE-CONTRACT
    "packages/web/src/features/registry.ts",  // AI-SLOT — where to register
    "packages/web/src/features/asciiImage.ts", // reference implementation
];

#[derive(Deserialize)]
struct ImplementRequest {
    description: String,
}

async fn implement(Json(req): Json<ImplementRequest>) -> Json<serde_json::Value> {
    let project_root = std::env::current_dir()
        .unwrap_or_default()
        .to_string_lossy()
        .to_string();

    match implement_feature(&req.description, &project_root).await {
        Ok((summary, files_changed)) => Json(serde_json::json!({
            "ok": true,
            "summary": summary,
            "filesChanged": files_changed,
        })),
        Err(msg) => Json(serde_json::json!({
            "ok": false,
            "error": msg,
        })),
    }
}

async fn implement_feature(description: &str, project_root: &str) -> Result<(String, usize), String> {
    // Build minimal context — only the contract, registry, and one example
    let mut context = String::new();
    for &rel_path in IMPLEMENT_CONTEXT_FILES {
        let full = format!("{}/{}", project_root, rel_path);
        if let Ok(src) = std::fs::read_to_string(&full) {
            context.push_str(&format!("=== {} ===\n{}\n\n", rel_path, src));
        }
    }

    // Focused system prompt: contract-first, tells Claude exactly what to create and where
    let system_prompt = format!(
        "You are an autonomous code agent for JackWriter (React/TypeScript Markdown editor).\n\
        Add ONE new Feature following the AI-MODULE-CONTRACT in types.ts.\n\n\
        FEATURE FILES (your only context):\n\
        {context}\n\
        REQUIRED OUTPUT FORMAT — XML tags that survive any surrounding prose:\n\
        <SUMMARY>one sentence describing the feature added</SUMMARY>\n\
        <FILE path=\"packages/web/src/features/<name>.ts\">\n\
        (complete new feature file — implements Feature from types.ts)\n\
        </FILE>\n\
        <FILE path=\"packages/web/src/features/registry.ts\">\n\
        (updated registry.ts with the new import and registration)\n\
        </FILE>\n\
        If the feature needs a modal UI, also include:\n\
        <FILE path=\"packages/web/src/ui/<Name>Modal.tsx\">\n\
        (complete modal component implementing ModalProps)\n\
        </FILE>\n\
        Rules:\n\
        - Exactly one new feature file in packages/web/src/features/\n\
        - Always update registry.ts to import and append the new feature\n\
        - detect() must be synchronous, pure, and fast (<1ms)\n\
        - FILE content is the complete file, not a diff\n\
        - CSS vars: --jw-color-bg-primary, --jw-color-bg-secondary, --jw-color-fg-primary, --jw-color-accent-primary\n\
        - Stack: React 18, TypeScript, Vite — no new npm dependencies"
    );

    let raw = call_claude_raw(description, &system_prompt).await?;
    tracing::debug!("Claude raw response length: {} chars", raw.len());

    let (summary, files) = extract_tagged_files(&raw);

    if files.is_empty() {
        return Err(format!(
            "No <FILE> tags found in Claude response. Preview: {}",
            &raw[..raw.len().min(400)]
        ));
    }

    let mut applied = 0;
    for (path, content) in &files {
        // Security: only allow writes inside packages/web/src/
        if path.starts_with("packages/web/src/") && !path.contains("..") && !content.is_empty() {
            let full = format!("{}/{}", project_root, path);
            if let Some(parent) = std::path::Path::new(&full).parent() {
                let _ = std::fs::create_dir_all(parent);
            }
            std::fs::write(&full, content)
                .map_err(|e| format!("Failed to write {path}: {e}"))?;
            tracing::info!("Implemented: wrote {}", path);
            applied += 1;
        } else {
            tracing::warn!("Skipped unsafe path: {}", path);
        }
    }

    Ok((summary, applied))
}

/// Extract `<SUMMARY>…</SUMMARY>` and `<FILE path="…">…</FILE>` blocks from text.
fn extract_tagged_files(text: &str) -> (String, Vec<(String, String)>) {
    // Extract summary
    let summary = if let (Some(s), Some(e)) = (text.find("<SUMMARY>"), text.find("</SUMMARY>")) {
        text[s + 9..e].trim().to_string()
    } else {
        "Feature implemented".to_string()
    };

    // Extract all FILE blocks
    let mut files = Vec::new();
    let mut search = text;
    while let Some(tag_start) = search.find("<FILE path=\"") {
        let rest = &search[tag_start + 12..]; // skip `<FILE path="`
        if let Some(path_end) = rest.find('"') {
            let path = rest[..path_end].to_string();
            let after_open = &rest[path_end..];
            // Skip past the closing `>`
            if let Some(gt) = after_open.find('>') {
                let content_start = &after_open[gt + 1..];
                if let Some(close) = content_start.find("</FILE>") {
                    let content = content_start[..close].trim().to_string();
                    files.push((path, content));
                    search = &content_start[close + 7..];
                    continue;
                }
            }
        }
        break;
    }

    (summary, files)
}

// ── Visual Critique ──────────────────────────────────────────────────────────

const CRITIC_SYSTEM: &str = "\
You are a panel of four ruthless design critics scoring a Markdown editor screenshot (dark theme, \
Japanese minimalist aesthetic). Be severe — 8+ must be genuinely earned.\n\
\n\
MURAKAMI (emotional + atmospheric resonance)\n\
  mono_no_aware – bittersweet, impermanent, quietly alive or just dark?\n\
  ma            – empty space breathing and intentional, or dead and wasted?\n\
  typography    – does the type carry emotional weight, rhythm, presence?\n\
  atmosphere    – does the composition evoke a mood that lingers?\n\
  yugen         – profound, beautiful mystery in the negative space?\n\
\n\
MIYAZAKI (spirit, craft, and living detail)\n\
  warmth    – humanity in small decisions (radius, weight, softness)?\n\
  craft     – spacing, alignment, and proportions considered with care?\n\
  life      – does the UI feel like it breathes, or cold and mechanical?\n\
  character – do elements have personality without being decorative?\n\
  movement  – transitions earned, natural, not snappy or dead?\n\
\n\
JOBS (reduction, taste, and inevitability)\n\
  simplicity    – is everything unnecessary gone without the UI feeling bare?\n\
  necessity     – is there a single element still removable?\n\
  inevitability – does it feel like it could only look exactly this way?\n\
  taste         – palette, weight, proportion feel intentional and refined?\n\
  focus         – does the UI disappear so the writing can exist?\n\
\n\
BAUHAUS (form = function, zero ornament)\n\
  purpose    – every visual element serves a function; nothing is decoration\n\
  hierarchy  – visual weight = information importance with mathematical precision\n\
  proportion – spacing follows a consistent scale (4/8/16px grid)\n\
  contrast   – foreground/background contrast serves readability, not style\n\
  grid       – elements align to a clearly felt invisible grid\n\
\n\
Return ONLY valid JSON, no prose, no code fences:\n\
{\n\
  \"murakami\": {\"mono_no_aware\":0,\"ma\":0,\"typography\":0,\"atmosphere\":0,\"yugen\":0,\
\"verdict\":\"sentence\",\"fix\":\"specific actionable change\"},\n\
  \"miyazaki\": {\"warmth\":0,\"craft\":0,\"life\":0,\"character\":0,\"movement\":0,\
\"verdict\":\"sentence\",\"fix\":\"specific actionable change\"},\n\
  \"jobs\":     {\"simplicity\":0,\"necessity\":0,\"inevitability\":0,\"taste\":0,\"focus\":0,\
\"verdict\":\"sentence\",\"fix\":\"specific actionable change\"},\n\
  \"bauhaus\":  {\"purpose\":0,\"hierarchy\":0,\"proportion\":0,\"contrast\":0,\"grid\":0,\
\"verdict\":\"sentence\",\"fix\":\"specific actionable change\"},\n\
  \"weakest\":{\"critic\":\"name\",\"criterion\":\"name\",\"score\":0,\
\"fix\":\"highest-leverage fix phrased as a feature request for an autonomous code agent\"},\n\
  \"pass\":false\n\
}";

#[derive(Deserialize)]
struct CritiqueRequest {
    image_base64: String,
}

async fn critique_ui(Json(req): Json<CritiqueRequest>) -> Json<serde_json::Value> {
    match run_visual_critique(&req.image_base64).await {
        Ok(result) => Json(serde_json::json!({ "ok": true, "result": result })),
        Err(e) => Json(serde_json::json!({ "ok": false, "error": e })),
    }
}

async fn run_visual_critique(image_base64: &str) -> Result<serde_json::Value, String> {
    // Build a stream-json message containing the image + prompt
    let input_msg = serde_json::json!({
        "type": "user",
        "message": {
            "role": "user",
            "content": [
                {
                    "type": "image",
                    "source": {
                        "type": "base64",
                        "media_type": "image/png",
                        "data": image_base64
                    }
                },
                { "type": "text", "text": "Score this UI. Return ONLY the JSON specified. No prose." }
            ]
        }
    });
    let input_line = serde_json::to_string(&input_msg)
        .map_err(|e| format!("JSON encode: {e}"))? + "\n";

    let mut child = tokio::process::Command::new("claude")
        .arg("--print")
        .arg("--verbose")
        .arg("--input-format").arg("stream-json")
        .arg("--output-format").arg("stream-json")
        .arg("--system-prompt").arg(CRITIC_SYSTEM)
        .arg("--model").arg("claude-opus-4-6")
        .arg("--dangerously-skip-permissions")
        .env_remove("CLAUDECODE")
        .env_remove("CLAUDE_CODE_ENTRYPOINT")
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .spawn()
        .map_err(|e| format!("spawn: {e}"))?;

    if let Some(mut stdin) = child.stdin.take() {
        use tokio::io::AsyncWriteExt;
        stdin.write_all(input_line.as_bytes()).await
            .map_err(|e| format!("stdin write: {e}"))?;
    }

    let output = child.wait_with_output().await
        .map_err(|e| format!("wait: {e}"))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!("claude: {}", stderr.trim()));
    }

    // stream-json output: one JSON object per line; collect text_delta chunks
    let stdout = String::from_utf8_lossy(&output.stdout);
    let mut text = String::new();
    for line in stdout.lines() {
        if let Ok(ev) = serde_json::from_str::<serde_json::Value>(line) {
            // content_block_delta with text_delta
            if ev.get("type").and_then(|t| t.as_str()) == Some("content_block_delta") {
                if let Some(delta) = ev.get("delta") {
                    if delta.get("type").and_then(|t| t.as_str()) == Some("text_delta") {
                        if let Some(t) = delta.get("text").and_then(|t| t.as_str()) {
                            text.push_str(t);
                        }
                    }
                }
            }
            // result message type (final assistant message)
            if ev.get("type").and_then(|t| t.as_str()) == Some("result") {
                if let Some(r) = ev.get("result").and_then(|t| t.as_str()) {
                    if !r.is_empty() { text = r.to_string(); }
                }
            }
        }
    }

    let clean = text
        .trim()
        .trim_start_matches("```json")
        .trim_start_matches("```")
        .trim_end_matches("```")
        .trim();

    serde_json::from_str(clean)
        .map_err(|e| format!("parse: {e} | preview: {}", &text[..text.len().min(300)]))
}

/// Calls the Claude CLI and returns raw stdout, or an Err with the error message.
async fn call_claude_raw(message: &str, system_prompt: &str) -> Result<String, String> {
    let child = tokio::process::Command::new("claude")
        .arg("-p")
        .arg(message)
        .arg("--system-prompt")
        .arg(system_prompt)
        .arg("--dangerously-skip-permissions")
        .env_remove("CLAUDECODE")
        .env_remove("CLAUDE_CODE_ENTRYPOINT")
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .spawn()
        .map_err(|e| format!("Failed to spawn claude CLI: {e}"))?;

    let output = child
        .wait_with_output()
        .await
        .map_err(|e| format!("Failed to wait for claude CLI: {e}"))?;

    if output.status.success() {
        Ok(String::from_utf8_lossy(&output.stdout).trim().to_string())
    } else {
        let stderr = String::from_utf8_lossy(&output.stderr);
        Err(format!("Claude CLI error: {}", stderr.trim()))
    }
}


