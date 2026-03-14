use std::path::Path;

use chrono::{DateTime, Utc};
use git2::{Repository, Signature, Time};
use serde::{Deserialize, Serialize};

use crate::error::{JackError, Result};

/// A single entry in the version history.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VersionEntry {
    pub commit_id: String,
    pub message: String,
    pub timestamp: DateTime<Utc>,
}

/// Manages version history for a workspace using a git repository
/// stored inside the `.jackwriter/` directory.
pub struct VersionStore {
    repo: Repository,
}

impl VersionStore {
    /// Open or initialize the version-control repo at `.jackwriter/history`.
    pub fn open_or_init(jackwriter_dir: &Path) -> Result<Self> {
        let history_dir = jackwriter_dir.join("history");

        let repo = if history_dir.exists() {
            Repository::open(&history_dir)
                .map_err(|e| JackError::Io(std::io::Error::new(std::io::ErrorKind::Other, e)))?
        } else {
            Repository::init(&history_dir)
                .map_err(|e| JackError::Io(std::io::Error::new(std::io::ErrorKind::Other, e)))?
        };

        Ok(Self { repo })
    }

    /// Commit the current content of a document as a new version.
    pub fn commit(&self, filename: &str, content: &str, message: &str) -> Result<String> {
        // Write the file content into the work tree
        let file_path = self.repo.workdir().unwrap().join(filename);
        std::fs::write(&file_path, content)?;

        // Stage the file
        let mut index = self
            .repo
            .index()
            .map_err(|e| JackError::Io(std::io::Error::new(std::io::ErrorKind::Other, e)))?;
        index
            .add_path(Path::new(filename))
            .map_err(|e| JackError::Io(std::io::Error::new(std::io::ErrorKind::Other, e)))?;
        index
            .write()
            .map_err(|e| JackError::Io(std::io::Error::new(std::io::ErrorKind::Other, e)))?;

        let tree_oid = index
            .write_tree()
            .map_err(|e| JackError::Io(std::io::Error::new(std::io::ErrorKind::Other, e)))?;
        let tree = self
            .repo
            .find_tree(tree_oid)
            .map_err(|e| JackError::Io(std::io::Error::new(std::io::ErrorKind::Other, e)))?;

        let sig = Signature::now("JackWriter", "jackwriter@local")
            .map_err(|e| JackError::Io(std::io::Error::new(std::io::ErrorKind::Other, e)))?;

        // Get parent commit if any
        let parent = self.repo.head().ok().and_then(|h| h.peel_to_commit().ok());
        let parents: Vec<&git2::Commit> = parent.iter().collect();

        let oid = self
            .repo
            .commit(Some("HEAD"), &sig, &sig, message, &tree, &parents)
            .map_err(|e| JackError::Io(std::io::Error::new(std::io::ErrorKind::Other, e)))?;

        Ok(oid.to_string())
    }

    /// Get the version history for a specific file.
    pub fn log(&self, filename: &str, limit: usize) -> Result<Vec<VersionEntry>> {
        let mut entries = Vec::new();

        let mut revwalk = match self.repo.revwalk() {
            Ok(rw) => rw,
            // No commits yet
            Err(_) => return Ok(entries),
        };

        if revwalk.push_head().is_err() {
            return Ok(entries);
        }

        revwalk
            .set_sorting(git2::Sort::TIME)
            .map_err(|e| JackError::Io(std::io::Error::new(std::io::ErrorKind::Other, e)))?;

        for oid in revwalk.take(limit * 2) {
            let oid = match oid {
                Ok(o) => o,
                Err(_) => continue,
            };
            let commit = match self.repo.find_commit(oid) {
                Ok(c) => c,
                Err(_) => continue,
            };

            // Check if this commit touches our file
            let dominated = if let Some(parent) = commit.parent(0).ok() {
                let parent_tree = parent.tree().ok();
                let commit_tree = commit.tree().ok();
                match (parent_tree, commit_tree) {
                    (Some(pt), Some(ct)) => {
                        let pe = pt.get_name(filename);
                        let ce = ct.get_name(filename);
                        match (pe, ce) {
                            (Some(p), Some(c)) => p.id() == c.id(),
                            (None, None) => true,
                            _ => false,
                        }
                    }
                    _ => false,
                }
            } else {
                // Initial commit — always relevant
                false
            };

            if dominated {
                continue;
            }

            let time = commit.time();
            let timestamp = git_time_to_utc(&time);

            entries.push(VersionEntry {
                commit_id: oid.to_string(),
                message: commit.message().unwrap_or("").to_string(),
                timestamp,
            });

            if entries.len() >= limit {
                break;
            }
        }

        Ok(entries)
    }

    /// Get the content of a file at a specific commit.
    pub fn get_version(&self, commit_id: &str, filename: &str) -> Result<String> {
        let oid = git2::Oid::from_str(commit_id)
            .map_err(|e| JackError::Io(std::io::Error::new(std::io::ErrorKind::Other, e)))?;
        let commit = self
            .repo
            .find_commit(oid)
            .map_err(|e| JackError::Io(std::io::Error::new(std::io::ErrorKind::Other, e)))?;
        let tree = commit
            .tree()
            .map_err(|e| JackError::Io(std::io::Error::new(std::io::ErrorKind::Other, e)))?;
        let entry = tree
            .get_name(filename)
            .ok_or_else(|| JackError::DocumentNotFound(filename.to_string()))?;
        let blob = self
            .repo
            .find_blob(entry.id())
            .map_err(|e| JackError::Io(std::io::Error::new(std::io::ErrorKind::Other, e)))?;
        let content = std::str::from_utf8(blob.content())
            .map_err(|e| JackError::Io(std::io::Error::new(std::io::ErrorKind::Other, e)))?;
        Ok(content.to_string())
    }
}

fn git_time_to_utc(time: &Time) -> DateTime<Utc> {
    DateTime::from_timestamp(time.seconds(), 0).unwrap_or_else(|| Utc::now())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn commit_and_log() {
        let dir = tempfile::tempdir().unwrap();
        let jw_dir = dir.path().join(".jackwriter");
        std::fs::create_dir_all(&jw_dir).unwrap();

        let store = VersionStore::open_or_init(&jw_dir).unwrap();

        // First commit
        let id1 = store.commit("test.md", "# Hello\n", "initial version").unwrap();
        assert!(!id1.is_empty());

        // Second commit
        let id2 = store
            .commit("test.md", "# Hello\n\nMore content.", "added content")
            .unwrap();
        assert_ne!(id1, id2);

        // Log
        let entries = store.log("test.md", 10).unwrap();
        assert_eq!(entries.len(), 2);
        assert_eq!(entries[0].message, "added content");
        assert_eq!(entries[1].message, "initial version");
    }

    #[test]
    fn get_version_at_commit() {
        let dir = tempfile::tempdir().unwrap();
        let jw_dir = dir.path().join(".jackwriter");
        std::fs::create_dir_all(&jw_dir).unwrap();

        let store = VersionStore::open_or_init(&jw_dir).unwrap();

        let id1 = store.commit("doc.md", "version 1", "v1").unwrap();
        let _id2 = store.commit("doc.md", "version 2", "v2").unwrap();

        let v1_content = store.get_version(&id1, "doc.md").unwrap();
        assert_eq!(v1_content, "version 1");
    }
}
