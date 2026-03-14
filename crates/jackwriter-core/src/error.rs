use std::path::PathBuf;
use thiserror::Error;

#[derive(Error, Debug)]
pub enum JackError {
    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),

    #[error("Document not found: {0}")]
    DocumentNotFound(String),

    #[error("Workspace not found (looked upward from {0})")]
    WorkspaceNotFound(PathBuf),

    #[error("Workspace already exists at {0}")]
    WorkspaceExists(PathBuf),

    #[error("Config parse error: {0}")]
    ConfigParse(String),

    #[error("Invalid position: {pos} in document of length {len}")]
    InvalidPosition { pos: usize, len: usize },

    #[error("Automerge error: {0}")]
    Automerge(String),
}

pub type Result<T> = std::result::Result<T, JackError>;
