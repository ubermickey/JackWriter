use std::ops::Range;
use std::path::{Path, PathBuf};

use automerge::transaction::Transactable;
use automerge::{AutoCommit, AutomergeError, ObjType, ReadDoc};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::error::{JackError, Result};

/// Convert AutomergeError to JackError.
fn am_err(e: AutomergeError) -> JackError {
    JackError::Automerge(e.to_string())
}

/// Summary stats for a document's content.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WordCount {
    pub words: usize,
    pub characters: usize,
    pub reading_time_secs: u64,
}

/// Summary metadata for listing documents without full content.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DocumentSummary {
    pub id: String,
    pub name: String,
    pub path: PathBuf,
    pub modified_at: DateTime<Utc>,
    pub size_bytes: u64,
}

/// A Markdown document backed by an Automerge CRDT.
pub struct Document {
    pub id: String,
    pub name: String,
    pub path: PathBuf,
    pub modified: bool,
    pub created_at: DateTime<Utc>,
    pub modified_at: DateTime<Utc>,
    doc: AutoCommit,
    text_obj: automerge::ObjId,
}

impl Document {
    /// Create a new empty document.
    pub fn new(name: &str) -> Self {
        let mut doc = AutoCommit::new();
        let text_obj = doc
            .put_object(automerge::ROOT, "content", ObjType::Text)
            .expect("automerge put_object");
        let now = Utc::now();
        Self {
            id: Uuid::new_v4().to_string(),
            name: name.to_string(),
            path: PathBuf::new(),
            modified: false,
            created_at: now,
            modified_at: now,
            doc,
            text_obj,
        }
    }

    /// Load a document from a Markdown file on disk.
    pub fn from_file(path: &Path) -> Result<Self> {
        let content = std::fs::read_to_string(path)?;
        let name = path
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| "untitled.md".to_string());

        let mut doc_am = AutoCommit::new();
        let text_obj = doc_am
            .put_object(automerge::ROOT, "content", ObjType::Text)
            .map_err(am_err)?;

        doc_am
            .splice_text(&text_obj, 0, 0, &content)
            .map_err(am_err)?;

        let meta = std::fs::metadata(path)?;
        let modified_at: DateTime<Utc> = meta
            .modified()
            .map(|t| t.into())
            .unwrap_or_else(|_| Utc::now());

        Ok(Self {
            id: Uuid::new_v4().to_string(),
            name,
            path: path.to_path_buf(),
            modified: false,
            created_at: modified_at,
            modified_at,
            doc: doc_am,
            text_obj,
        })
    }

    /// Insert text at a byte position.
    pub fn insert(&mut self, pos: usize, text: &str) -> Result<()> {
        let len = self.content().len();
        if pos > len {
            return Err(JackError::InvalidPosition { pos, len });
        }
        self.doc
            .splice_text(&self.text_obj, pos, 0, text)
            .map_err(am_err)?;
        self.modified = true;
        self.modified_at = Utc::now();
        Ok(())
    }

    /// Delete a range of bytes.
    pub fn delete(&mut self, range: Range<usize>) -> Result<()> {
        let len = self.content().len();
        if range.end > len {
            return Err(JackError::InvalidPosition {
                pos: range.end,
                len,
            });
        }
        let del_len = range.end - range.start;
        self.doc
            .splice_text(&self.text_obj, range.start, del_len as isize, "")
            .map_err(am_err)?;
        self.modified = true;
        self.modified_at = Utc::now();
        Ok(())
    }

    /// Replace the entire document content.
    pub fn set_content(&mut self, text: &str) -> Result<()> {
        let old_len = self.content().len();
        self.doc
            .splice_text(&self.text_obj, 0, old_len as isize, text)
            .map_err(am_err)?;
        self.modified = true;
        self.modified_at = Utc::now();
        Ok(())
    }

    /// Get the full text content.
    pub fn content(&self) -> String {
        self.doc.text(&self.text_obj).unwrap_or_default()
    }

    /// Save the document to its file path.
    pub fn save(&mut self) -> Result<()> {
        if self.path.as_os_str().is_empty() {
            return Err(JackError::Io(std::io::Error::new(
                std::io::ErrorKind::NotFound,
                "document has no file path",
            )));
        }
        std::fs::write(&self.path, self.content())?;
        self.modified = false;
        self.modified_at = Utc::now();
        Ok(())
    }

    /// Compute word count statistics.
    pub fn word_count(&self) -> WordCount {
        let text = self.content();
        let characters = text.len();
        let words = text.split_whitespace().count();
        let reading_time_secs = (words as u64 * 60) / 250.max(1);
        WordCount {
            words,
            characters,
            reading_time_secs,
        }
    }

    /// Export serialized Automerge state for sync.
    pub fn save_automerge(&mut self) -> Vec<u8> {
        self.doc.save()
    }

    /// Load a document from serialized Automerge state.
    pub fn load_automerge(bytes: &[u8]) -> Result<Self> {
        let doc = AutoCommit::load(bytes)
            .map_err(|e| JackError::Automerge(e.to_string()))?;

        let text_obj = doc
            .get(automerge::ROOT, "content")
            .map_err(am_err)?
            .map(|(_, obj_id)| obj_id)
            .ok_or_else(|| JackError::Automerge("missing 'content' key".into()))?;

        let now = Utc::now();
        Ok(Self {
            id: Uuid::new_v4().to_string(),
            name: "synced".to_string(),
            path: PathBuf::new(),
            modified: false,
            created_at: now,
            modified_at: now,
            doc,
            text_obj,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn new_document_is_empty() {
        let doc = Document::new("test.md");
        assert_eq!(doc.content(), "");
        assert_eq!(doc.name, "test.md");
        assert!(!doc.modified);
    }

    #[test]
    fn insert_and_read() {
        let mut doc = Document::new("test.md");
        doc.insert(0, "Hello, world!").unwrap();
        assert_eq!(doc.content(), "Hello, world!");
        assert!(doc.modified);
    }

    #[test]
    fn insert_at_middle() {
        let mut doc = Document::new("test.md");
        doc.insert(0, "Hello world").unwrap();
        doc.insert(5, ", beautiful").unwrap();
        assert_eq!(doc.content(), "Hello, beautiful world");
    }

    #[test]
    fn delete_range() {
        let mut doc = Document::new("test.md");
        doc.insert(0, "Hello, world!").unwrap();
        doc.delete(5..13).unwrap();
        assert_eq!(doc.content(), "Hello");
    }

    #[test]
    fn invalid_position_errors() {
        let mut doc = Document::new("test.md");
        doc.insert(0, "Hi").unwrap();
        assert!(doc.insert(100, "x").is_err());
        assert!(doc.delete(0..100).is_err());
    }

    #[test]
    fn word_count() {
        let mut doc = Document::new("test.md");
        doc.insert(0, "The quick brown fox jumps over the lazy dog")
            .unwrap();
        let wc = doc.word_count();
        assert_eq!(wc.words, 9);
        assert_eq!(wc.characters, 43);
    }

    #[test]
    fn save_load_round_trip() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("test.md");

        let mut doc = Document::new("test.md");
        doc.path = path.clone();
        doc.insert(0, "# Hello\n\nSome content.").unwrap();
        doc.save().unwrap();
        assert!(!doc.modified);

        let loaded = Document::from_file(&path).unwrap();
        assert_eq!(loaded.content(), "# Hello\n\nSome content.");
    }

    #[test]
    fn automerge_round_trip() {
        let mut doc = Document::new("test.md");
        doc.insert(0, "CRDT test").unwrap();
        let bytes = doc.save_automerge();

        let loaded = Document::load_automerge(&bytes).unwrap();
        assert_eq!(loaded.content(), "CRDT test");
    }

    #[test]
    fn set_content_replaces_all() {
        let mut doc = Document::new("test.md");
        doc.insert(0, "old content").unwrap();
        doc.set_content("new content").unwrap();
        assert_eq!(doc.content(), "new content");
    }
}
