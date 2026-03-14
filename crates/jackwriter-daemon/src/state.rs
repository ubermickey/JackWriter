use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::Instant;

use jackwriter_core::{Document, VersionStore, Workspace};
use jackwriter_plugin_sdk::{PluginRegistry, WordCountPlugin};
use tokio::sync::RwLock;

use crate::auth::AuthState;
use crate::ws::BroadcastHub;

/// Shared application state for axum handlers.
#[derive(Clone)]
pub struct AppState {
    inner: Arc<RwLock<Inner>>,
    hub: BroadcastHub,
    auth: AuthState,
    versions: Arc<Mutex<Option<VersionStore>>>,
    plugins: Arc<Mutex<PluginRegistry>>,
}

struct Inner {
    workspace: Workspace,
    documents: HashMap<String, Document>,
    started_at: Instant,
}

impl AppState {
    pub fn new(workspace: Workspace, auth_enabled: bool) -> Self {
        let jw_dir = workspace.root.join(".jackwriter");
        let version_store = VersionStore::open_or_init(&jw_dir).ok();
        Self {
            inner: Arc::new(RwLock::new(Inner {
                workspace,
                documents: HashMap::new(),
                started_at: Instant::now(),
            })),
            versions: Arc::new(Mutex::new(version_store)),
            plugins: {
                let mut registry = PluginRegistry::new();
                registry.register(Box::new(WordCountPlugin::new()));
                Arc::new(Mutex::new(registry))
            },
            hub: BroadcastHub::new(),
            auth: AuthState::new(auth_enabled),
        }
    }

    pub fn hub(&self) -> &BroadcastHub {
        &self.hub
    }

    pub fn auth(&self) -> &AuthState {
        &self.auth
    }

    pub fn plugins(&self) -> &Arc<Mutex<PluginRegistry>> {
        &self.plugins
    }

    pub async fn uptime_secs(&self) -> u64 {
        self.inner.read().await.started_at.elapsed().as_secs()
    }

    pub async fn list_docs(&self) -> Vec<jackwriter_core::DocumentSummary> {
        let inner = self.inner.read().await;
        inner.workspace.list_documents().unwrap_or_default()
    }

    /// Get or load a document by ID (filename stem or UUID).
    pub async fn get_doc(&self, id: &str) -> Option<DocSnapshot> {
        // Check cache first
        {
            let inner = self.inner.read().await;
            if let Some(doc) = inner.documents.get(id) {
                return Some(DocSnapshot::from_doc(doc));
            }
        }
        // Try loading from filesystem
        let mut inner = self.inner.write().await;
        let filename = if id.ends_with(".md") {
            id.to_string()
        } else {
            format!("{}.md", id)
        };
        match inner.workspace.open_document(&filename) {
            Ok(doc) => {
                let snap = DocSnapshot::from_doc(&doc);
                let actual_id = doc.id.clone();
                inner.documents.insert(actual_id, doc);
                Some(snap)
            }
            Err(_) => None,
        }
    }

    /// Get a document by its UUID.
    pub async fn get_doc_by_uuid(&self, uuid: &str) -> Option<DocSnapshot> {
        let inner = self.inner.read().await;
        inner.documents.get(uuid).map(DocSnapshot::from_doc)
    }

    pub async fn create_doc(&self, name: &str, content: &str) -> DocSnapshot {
        let mut inner = self.inner.write().await;
        let mut doc = Document::new(name);
        doc.path = inner.workspace.root.join(name);
        if !content.is_empty() {
            let _ = doc.set_content(content);
        }
        let _ = doc.save();
        let snap = DocSnapshot::from_doc(&doc);
        inner.documents.insert(doc.id.clone(), doc);
        snap
    }

    pub async fn update_doc(&self, id: &str, content: &str) -> Option<DocSnapshot> {
        let doc_name;
        {
            let mut inner = self.inner.write().await;
            if let Some(doc) = inner.documents.get_mut(id) {
                let _ = doc.set_content(content);
                let _ = doc.save();
                doc_name = doc.name.clone();
            } else {
                return None;
            }
        }
        // Auto-commit to version history (outside inner lock)
        if let Ok(guard) = self.versions.lock() {
            if let Some(vs) = guard.as_ref() {
                let _ = vs.commit(&doc_name, content, "auto-save");
            }
        }
        let inner = self.inner.read().await;
        inner.documents.get(id).map(DocSnapshot::from_doc)
    }

    /// Update a document found by name (after it was loaded into cache via get_doc).
    pub async fn update_doc_by_name(&self, name: &str, content: &str) -> Option<DocSnapshot> {
        let filename = if name.ends_with(".md") {
            name.to_string()
        } else {
            format!("{}.md", name)
        };
        let mut inner = self.inner.write().await;
        // Find the document whose name matches
        let doc_id = inner
            .documents
            .iter()
            .find(|(_, d)| d.name == filename || d.name == name)
            .map(|(id, _)| id.clone());
        if let Some(id) = doc_id {
            if let Some(doc) = inner.documents.get_mut(&id) {
                let _ = doc.set_content(content);
                let _ = doc.save();
                return Some(DocSnapshot::from_doc(doc));
            }
        }
        None
    }

    pub async fn delete_doc(&self, id: &str) -> bool {
        let mut inner = self.inner.write().await;
        inner.documents.remove(id).is_some()
    }

    /// Commit current document content to version history.
    /// (Available for CLI/external callers to create explicit named versions.)
    #[allow(dead_code)]
    pub fn commit_version(&self, doc_name: &str, content: &str, message: &str) -> Option<String> {
        self.versions
            .lock()
            .ok()
            .and_then(|g| g.as_ref().and_then(|vs| vs.commit(doc_name, content, message).ok()))
    }

    /// Get version history for a document.
    pub fn version_log(
        &self,
        doc_name: &str,
        limit: usize,
    ) -> Vec<jackwriter_core::history::VersionEntry> {
        self.versions
            .lock()
            .ok()
            .and_then(|g| g.as_ref().and_then(|vs| vs.log(doc_name, limit).ok()))
            .unwrap_or_default()
    }

    /// Get content at a specific version.
    pub fn get_version_content(&self, commit_id: &str, doc_name: &str) -> Option<String> {
        self.versions
            .lock()
            .ok()
            .and_then(|g| g.as_ref().and_then(|vs| vs.get_version(commit_id, doc_name).ok()))
    }
}

/// Serializable snapshot of a document (avoids holding the lock during serialization).
#[derive(serde::Serialize)]
pub struct DocSnapshot {
    pub id: String,
    pub name: String,
    pub content: String,
    pub word_count: usize,
    pub characters: usize,
    pub reading_time_secs: u64,
    pub modified: bool,
    pub created_at: String,
    pub modified_at: String,
}

impl DocSnapshot {
    fn from_doc(doc: &Document) -> Self {
        let wc = doc.word_count();
        Self {
            id: doc.id.clone(),
            name: doc.name.clone(),
            content: doc.content(),
            word_count: wc.words,
            characters: wc.characters,
            reading_time_secs: wc.reading_time_secs,
            modified: doc.modified,
            created_at: doc.created_at.to_rfc3339(),
            modified_at: doc.modified_at.to_rfc3339(),
        }
    }
}
