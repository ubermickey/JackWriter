use serde::{Deserialize, Serialize};
use std::path::Path;

use crate::error::{JackError, Result};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Config {
    #[serde(default)]
    pub workspace: WorkspaceConfig,
    #[serde(default)]
    pub editor: EditorConfig,
    #[serde(default)]
    pub daemon: DaemonConfig,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WorkspaceConfig {
    #[serde(default = "default_workspace_name")]
    pub name: String,
    #[serde(default = "default_auto_save_interval")]
    pub auto_save_interval_secs: u64,
    #[serde(default = "default_true")]
    pub auto_version: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EditorConfig {
    #[serde(default = "default_tab_size")]
    pub tab_size: u8,
    #[serde(default = "default_true")]
    pub insert_spaces: bool,
    #[serde(default = "default_true")]
    pub word_wrap: bool,
    #[serde(default = "default_true")]
    pub line_numbers: bool,
    #[serde(default = "default_theme")]
    pub theme: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DaemonConfig {
    #[serde(default = "default_http_port")]
    pub http_port: u16,
    #[serde(default = "default_ws_port")]
    pub ws_port: u16,
    #[serde(default = "default_bind_address")]
    pub bind_address: String,
    #[serde(default = "default_max_clients")]
    pub max_clients: usize,
}

// Defaults
fn default_workspace_name() -> String { "My Workspace".to_string() }
fn default_auto_save_interval() -> u64 { 30 }
fn default_true() -> bool { true }
fn default_tab_size() -> u8 { 4 }
fn default_theme() -> String { "dark".to_string() }
fn default_http_port() -> u16 { 7711 }
fn default_ws_port() -> u16 { 7712 }
fn default_bind_address() -> String { "127.0.0.1".to_string() }
fn default_max_clients() -> usize { 8 }

impl Default for Config {
    fn default() -> Self {
        Self {
            workspace: WorkspaceConfig::default(),
            editor: EditorConfig::default(),
            daemon: DaemonConfig::default(),
        }
    }
}

impl Default for WorkspaceConfig {
    fn default() -> Self {
        Self {
            name: default_workspace_name(),
            auto_save_interval_secs: default_auto_save_interval(),
            auto_version: true,
        }
    }
}

impl Default for EditorConfig {
    fn default() -> Self {
        Self {
            tab_size: default_tab_size(),
            insert_spaces: true,
            word_wrap: true,
            line_numbers: true,
            theme: default_theme(),
        }
    }
}

impl Default for DaemonConfig {
    fn default() -> Self {
        Self {
            http_port: default_http_port(),
            ws_port: default_ws_port(),
            bind_address: default_bind_address(),
            max_clients: default_max_clients(),
        }
    }
}

impl Config {
    /// Load config from a TOML file, falling back to defaults on any error.
    pub fn load(path: &Path) -> Result<Self> {
        match std::fs::read_to_string(path) {
            Ok(contents) => toml::from_str(&contents)
                .map_err(|e| JackError::ConfigParse(e.to_string())),
            Err(_) => Ok(Self::default()),
        }
    }

    /// Serialize to TOML and write to path.
    pub fn save(&self, path: &Path) -> Result<()> {
        let s = toml::to_string_pretty(self)
            .map_err(|e| JackError::ConfigParse(e.to_string()))?;
        std::fs::write(path, s)?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_config_round_trips() {
        let cfg = Config::default();
        let s = toml::to_string_pretty(&cfg).unwrap();
        let parsed: Config = toml::from_str(&s).unwrap();
        assert_eq!(parsed.daemon.http_port, 7711);
        assert_eq!(parsed.editor.tab_size, 4);
    }

    #[test]
    fn partial_toml_fills_defaults() {
        let s = r#"
[daemon]
http_port = 9999
"#;
        let cfg: Config = toml::from_str(s).unwrap();
        assert_eq!(cfg.daemon.http_port, 9999);
        assert_eq!(cfg.daemon.ws_port, 7712); // default
        assert_eq!(cfg.editor.tab_size, 4);   // default
    }
}
