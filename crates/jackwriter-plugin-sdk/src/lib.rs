//! JackWriter Plugin SDK
//!
//! Defines the plugin interface and types that both the host runtime
//! and plugin implementations use. Plugins implement the `Plugin` trait
//! and are registered with the host's `PluginRegistry`.

use serde::{Deserialize, Serialize};

/// Metadata describing a plugin.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PluginManifest {
    pub id: String,
    pub name: String,
    pub version: String,
    pub description: String,
    pub capabilities: Vec<PluginCapability>,
}

/// What a plugin can do.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum PluginCapability {
    /// Plugin can analyze document content (word count, readability, etc.)
    ContentAnalysis,
    /// Plugin can transform document content (formatting, linting, etc.)
    ContentTransform,
    /// Plugin provides status bar information
    StatusBarInfo,
}

/// Result of a word-count computation.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WordCountResult {
    pub words: usize,
    pub characters: usize,
    pub reading_time_secs: u64,
}

/// Request sent to a plugin for content analysis.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnalyzeRequest {
    pub content: String,
}

/// Response from a content analysis plugin.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnalyzeResponse {
    pub word_count: WordCountResult,
    #[serde(default)]
    pub extras: std::collections::HashMap<String, serde_json::Value>,
}

/// Request sent to a plugin for content transformation.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransformRequest {
    pub content: String,
    pub action: String,
}

/// Response from a content transformation plugin.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransformResponse {
    pub content: String,
    pub changed: bool,
}

/// The core plugin trait. Plugins implement this to provide functionality.
pub trait Plugin: Send + Sync {
    fn manifest(&self) -> &PluginManifest;
    fn analyze(&self, req: &AnalyzeRequest) -> Option<AnalyzeResponse>;
    fn transform(&self, req: &TransformRequest) -> Option<TransformResponse>;
}

/// Registry that holds loaded plugins and dispatches calls.
pub struct PluginRegistry {
    plugins: Vec<Box<dyn Plugin>>,
}

impl PluginRegistry {
    pub fn new() -> Self {
        Self {
            plugins: Vec::new(),
        }
    }

    pub fn register(&mut self, plugin: Box<dyn Plugin>) {
        self.plugins.push(plugin);
    }

    pub fn list(&self) -> Vec<&PluginManifest> {
        self.plugins.iter().map(|p| p.manifest()).collect()
    }

    /// Run content analysis across all plugins that support it.
    pub fn analyze(&self, content: &str) -> Vec<(String, AnalyzeResponse)> {
        let req = AnalyzeRequest {
            content: content.to_string(),
        };
        self.plugins
            .iter()
            .filter(|p| {
                p.manifest()
                    .capabilities
                    .contains(&PluginCapability::ContentAnalysis)
            })
            .filter_map(|p| p.analyze(&req).map(|r| (p.manifest().id.clone(), r)))
            .collect()
    }

    /// Run a content transformation.
    pub fn transform(&self, content: &str, action: &str) -> Option<TransformResponse> {
        let req = TransformRequest {
            content: content.to_string(),
            action: action.to_string(),
        };
        for plugin in &self.plugins {
            if plugin
                .manifest()
                .capabilities
                .contains(&PluginCapability::ContentTransform)
            {
                if let Some(resp) = plugin.transform(&req) {
                    return Some(resp);
                }
            }
        }
        None
    }
}

impl Default for PluginRegistry {
    fn default() -> Self {
        Self::new()
    }
}

// ── Built-in word count plugin ───────────────────────────────────

/// A built-in word count plugin that demonstrates the plugin system.
pub struct WordCountPlugin {
    manifest: PluginManifest,
}

impl WordCountPlugin {
    pub fn new() -> Self {
        Self {
            manifest: PluginManifest {
                id: "builtin.word-count".to_string(),
                name: "Word Count".to_string(),
                version: "1.0.0".to_string(),
                description: "Counts words, characters, and estimates reading time.".to_string(),
                capabilities: vec![
                    PluginCapability::ContentAnalysis,
                    PluginCapability::StatusBarInfo,
                ],
            },
        }
    }
}

impl Default for WordCountPlugin {
    fn default() -> Self {
        Self::new()
    }
}

impl Plugin for WordCountPlugin {
    fn manifest(&self) -> &PluginManifest {
        &self.manifest
    }

    fn analyze(&self, req: &AnalyzeRequest) -> Option<AnalyzeResponse> {
        let words = req.content.split_whitespace().count();
        let characters = req.content.len();
        let reading_time_secs = (words as u64 * 60) / 250.max(1);

        let mut extras = std::collections::HashMap::new();
        let sentences = req.content.split(['.', '!', '?']).filter(|s| !s.trim().is_empty()).count();
        extras.insert("sentences".to_string(), serde_json::json!(sentences));
        extras.insert("paragraphs".to_string(), serde_json::json!(
            req.content.split("\n\n").filter(|s| !s.trim().is_empty()).count()
        ));

        Some(AnalyzeResponse {
            word_count: WordCountResult {
                words,
                characters,
                reading_time_secs,
            },
            extras,
        })
    }

    fn transform(&self, _req: &TransformRequest) -> Option<TransformResponse> {
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn word_count_plugin_works() {
        let plugin = WordCountPlugin::new();
        let req = AnalyzeRequest {
            content: "The quick brown fox jumps over the lazy dog.".to_string(),
        };
        let resp = plugin.analyze(&req).unwrap();
        assert_eq!(resp.word_count.words, 9);
        assert_eq!(resp.word_count.characters, 44);
        assert_eq!(resp.extras.get("sentences").unwrap(), &serde_json::json!(1));
    }

    #[test]
    fn registry_dispatches() {
        let mut registry = PluginRegistry::new();
        registry.register(Box::new(WordCountPlugin::new()));

        let results = registry.analyze("Hello world");
        assert_eq!(results.len(), 1);
        assert_eq!(results[0].0, "builtin.word-count");
        assert_eq!(results[0].1.word_count.words, 2);
    }
}
