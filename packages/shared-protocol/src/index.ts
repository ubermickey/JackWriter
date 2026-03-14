// Types matching the Rust API structs in jackwriter-daemon/src/api.rs

export interface HealthResponse {
  status: "healthy" | "degraded";
  version: string;
  uptime_seconds: number;
}

export interface DocumentSummary {
  id: string;
  name: string;
  modified_at: string;
  size_bytes: number;
}

export interface Document {
  id: string;
  name: string;
  content: string;
  word_count: number;
  characters: number;
  reading_time_secs: number;
  modified: boolean;
  created_at: string;
  modified_at: string;
}

export interface CreateDocRequest {
  name: string;
  content?: string;
}

export interface UpdateDocRequest {
  content: string;
}
