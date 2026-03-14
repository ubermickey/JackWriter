use reqwest::blocking::Client;
use serde_json::Value;

pub struct DaemonClient {
    client: Client,
    base_url: String,
}

impl DaemonClient {
    pub fn new(base_url: &str) -> Self {
        Self {
            client: Client::builder()
                .timeout(std::time::Duration::from_secs(5))
                .build()
                .unwrap(),
            base_url: base_url.to_string(),
        }
    }

    /// Fetch or create a document by filename. Returns (doc_id, content).
    pub fn get_or_create(&self, filename: &str) -> Result<(String, String), String> {
        // List existing docs
        let resp = self
            .client
            .get(format!("{}/api/v1/docs", self.base_url))
            .send()
            .map_err(|e| e.to_string())?;

        let docs: Vec<Value> = resp.json().map_err(|e| e.to_string())?;

        // Find by name
        if let Some(doc) = docs.iter().find(|d| d["name"].as_str() == Some(filename)) {
            let id = doc["id"].as_str().unwrap_or("").to_string();
            let full: Value = self
                .client
                .get(format!("{}/api/v1/docs/{}", self.base_url, id))
                .send()
                .map_err(|e| e.to_string())?
                .json()
                .map_err(|e| e.to_string())?;
            let content = full["content"].as_str().unwrap_or("").to_string();
            return Ok((id, content));
        }

        // Create new doc, loading content from disk if it exists
        let content = if std::path::Path::new(filename).exists() {
            std::fs::read_to_string(filename).unwrap_or_default()
        } else {
            String::new()
        };

        let created: Value = self
            .client
            .post(format!("{}/api/v1/docs", self.base_url))
            .json(&serde_json::json!({ "name": filename, "content": content }))
            .send()
            .map_err(|e| e.to_string())?
            .json()
            .map_err(|e| e.to_string())?;

        let id = created["id"].as_str().unwrap_or("").to_string();
        Ok((id, content))
    }

    /// Update document content by ID.
    pub fn update(&self, doc_id: &str, content: &str) -> Result<(), String> {
        self.client
            .put(format!("{}/api/v1/docs/{}", self.base_url, doc_id))
            .json(&serde_json::json!({ "content": content }))
            .send()
            .map_err(|e| e.to_string())?;
        Ok(())
    }
}
