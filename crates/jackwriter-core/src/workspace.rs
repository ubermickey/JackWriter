use std::path::{Path, PathBuf};

use crate::config::Config;
use crate::document::{Document, DocumentSummary};
use crate::error::{JackError, Result};

const WORKSPACE_DIR: &str = ".jackwriter";

pub struct Workspace {
    pub root: PathBuf,
    pub config: Config,
}

impl Workspace {
    /// Initialize a new workspace at the given path, creating `.jackwriter/`.
    pub fn init(path: &Path) -> Result<Self> {
        let jw_dir = path.join(WORKSPACE_DIR);
        if jw_dir.exists() {
            return Err(JackError::WorkspaceExists(jw_dir));
        }

        std::fs::create_dir_all(&jw_dir)?;
        std::fs::create_dir_all(jw_dir.join("docs"))?;

        let config = Config::default();
        config.save(&jw_dir.join("config.toml"))?;

        Ok(Self {
            root: path.to_path_buf(),
            config,
        })
    }

    /// Find the nearest workspace by walking up from `from`.
    pub fn discover(from: &Path) -> Result<Self> {
        let mut current = from.to_path_buf();
        loop {
            let candidate = current.join(WORKSPACE_DIR);
            if candidate.is_dir() {
                let config =
                    Config::load(&candidate.join("config.toml"))?;
                return Ok(Self {
                    root: current,
                    config,
                });
            }
            if !current.pop() {
                return Err(JackError::WorkspaceNotFound(from.to_path_buf()));
            }
        }
    }

    /// The `.jackwriter/` directory path.
    pub fn meta_dir(&self) -> PathBuf {
        self.root.join(WORKSPACE_DIR)
    }

    /// Path to the PID file.
    pub fn pid_file(&self) -> PathBuf {
        self.meta_dir().join("pid")
    }

    /// List all Markdown documents in the workspace root.
    pub fn list_documents(&self) -> Result<Vec<DocumentSummary>> {
        let mut docs = Vec::new();
        for entry in std::fs::read_dir(&self.root)? {
            let entry = entry?;
            let path = entry.path();
            if path.is_file() {
                if let Some(ext) = path.extension() {
                    if ext == "md" || ext == "markdown" {
                        let meta = std::fs::metadata(&path)?;
                        let modified_at = meta
                            .modified()
                            .map(|t| t.into())
                            .unwrap_or_else(|_| chrono::Utc::now());
                        docs.push(DocumentSummary {
                            id: path
                                .file_stem()
                                .map(|s| s.to_string_lossy().to_string())
                                .unwrap_or_default(),
                            name: path
                                .file_name()
                                .map(|s| s.to_string_lossy().to_string())
                                .unwrap_or_default(),
                            path: path.clone(),
                            modified_at,
                            size_bytes: meta.len(),
                        });
                    }
                }
            }
        }
        docs.sort_by(|a, b| b.modified_at.cmp(&a.modified_at));
        Ok(docs)
    }

    /// Open a document by filename (relative to workspace root).
    pub fn open_document(&self, filename: &str) -> Result<Document> {
        let path = self.root.join(filename);
        if path.exists() {
            Document::from_file(&path)
        } else {
            let mut doc = Document::new(filename);
            doc.path = path;
            Ok(doc)
        }
    }

    /// Create a new document in the workspace root.
    pub fn create_document(&self, name: &str) -> Result<Document> {
        let path = self.root.join(name);
        let mut doc = Document::new(name);
        doc.path = path;
        doc.save()?;
        Ok(doc)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn init_creates_workspace_dir() {
        let dir = tempfile::tempdir().unwrap();
        let ws = Workspace::init(dir.path()).unwrap();
        assert!(ws.meta_dir().exists());
        assert!(ws.meta_dir().join("config.toml").exists());
        assert!(ws.meta_dir().join("docs").exists());
    }

    #[test]
    fn init_fails_if_already_exists() {
        let dir = tempfile::tempdir().unwrap();
        Workspace::init(dir.path()).unwrap();
        assert!(Workspace::init(dir.path()).is_err());
    }

    #[test]
    fn discover_finds_workspace() {
        let dir = tempfile::tempdir().unwrap();
        Workspace::init(dir.path()).unwrap();
        let subdir = dir.path().join("subdir");
        std::fs::create_dir(&subdir).unwrap();

        let ws = Workspace::discover(&subdir).unwrap();
        assert_eq!(ws.root, dir.path());
    }

    #[test]
    fn discover_fails_when_none() {
        let dir = tempfile::tempdir().unwrap();
        assert!(Workspace::discover(dir.path()).is_err());
    }

    #[test]
    fn list_and_create_documents() {
        let dir = tempfile::tempdir().unwrap();
        let ws = Workspace::init(dir.path()).unwrap();

        assert!(ws.list_documents().unwrap().is_empty());

        ws.create_document("hello.md").unwrap();
        let docs = ws.list_documents().unwrap();
        assert_eq!(docs.len(), 1);
        assert_eq!(docs[0].name, "hello.md");
    }

    #[test]
    fn open_existing_and_new_document() {
        let dir = tempfile::tempdir().unwrap();
        let ws = Workspace::init(dir.path()).unwrap();

        // Create a file manually
        std::fs::write(dir.path().join("existing.md"), "# Existing").unwrap();

        let doc = ws.open_document("existing.md").unwrap();
        assert_eq!(doc.content(), "# Existing");

        // Open non-existing creates new
        let doc = ws.open_document("new.md").unwrap();
        assert_eq!(doc.content(), "");
    }
}
