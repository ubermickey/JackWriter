const BASE = "/api/v1";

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

async function jsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json();
}

export const api = {
  health: () => jsonFetch<{ status: string; uptime_seconds: number }>(`${BASE}/health`),

  listDocs: () => jsonFetch<DocumentSummary[]>(`${BASE}/docs`),

  getDoc: (id: string) => jsonFetch<Document>(`${BASE}/docs/${id}`),

  createDoc: (name: string, content = "") =>
    jsonFetch<Document>(`${BASE}/docs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, content }),
    }),

  updateDoc: (id: string, content: string) =>
    jsonFetch<Document>(`${BASE}/docs/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content }),
    }),
};
