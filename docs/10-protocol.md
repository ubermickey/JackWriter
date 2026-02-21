# JackWriter — Protocol Specification

## 1. Overview

All clients (CLI, TUI, Web) communicate with `wordd` via two transports:

- **HTTP REST** on port `7711` — request/response operations
- **WebSocket** on port `7712` — real-time bidirectional streams

Both require authentication via Bearer JWT (except `/api/v1/health` and `/api/v1/pair`).

---

## 2. OpenAPI Outline (REST)

```yaml
openapi: 3.1.0
info:
  title: JackWriter wordd API
  version: 0.1.0
  description: Local-first Markdown word processor daemon API

servers:
  - url: http://127.0.0.1:7711/api/v1
    description: Local daemon

security:
  - bearerAuth: []

components:
  securitySchemes:
    bearerAuth:
      type: http
      scheme: bearer
      bearerFormat: JWT

  schemas:
    Document:
      type: object
      properties:
        id:
          type: string
          format: uuid
        name:
          type: string
        path:
          type: string
        content:
          type: string
        word_count:
          type: integer
        created_at:
          type: string
          format: date-time
        modified_at:
          type: string
          format: date-time
        size_bytes:
          type: integer

    DocumentSummary:
      type: object
      properties:
        id:
          type: string
          format: uuid
        name:
          type: string
        path:
          type: string
        modified_at:
          type: string
          format: date-time
        size_bytes:
          type: integer

    Version:
      type: object
      properties:
        hash:
          type: string
        timestamp:
          type: string
          format: date-time
        size_bytes:
          type: integer
        message:
          type: string

    Plugin:
      type: object
      properties:
        id:
          type: string
        name:
          type: string
        version:
          type: string
        enabled:
          type: boolean
        capabilities:
          type: object

    PairRequest:
      type: object
      required: [code]
      properties:
        code:
          type: string
          minLength: 6
          maxLength: 6

    PairResponse:
      type: object
      properties:
        token:
          type: string

    ChatMessage:
      type: object
      required: [message]
      properties:
        message:
          type: string
          maxLength: 2000

    ChatResponse:
      type: object
      properties:
        message:
          type: string
        step:
          type: string
          enum: [clarify, spec, plan, implement, test, review, gate, done, error]
        options:
          type: array
          items:
            type: string
        plugin_id:
          type: string

    WorkspaceInfo:
      type: object
      properties:
        path:
          type: string
        document_count:
          type: integer
        plugin_count:
          type: integer
        encrypted:
          type: boolean
        version:
          type: string

    HealthResponse:
      type: object
      properties:
        status:
          type: string
          enum: [healthy, degraded]
        version:
          type: string
        uptime_seconds:
          type: integer
        connected_clients:
          type: integer

    Error:
      type: object
      properties:
        error:
          type: string
        code:
          type: string
        details:
          type: string

paths:
  /health:
    get:
      summary: Health check
      security: []
      responses:
        '200':
          description: Daemon is healthy
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/HealthResponse'

  /pair:
    post:
      summary: Pair a client with the daemon
      security: []
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/PairRequest'
      responses:
        '200':
          description: Pairing successful
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/PairResponse'
        '401':
          description: Invalid or expired pairing code

  /workspace:
    get:
      summary: Get workspace information
      responses:
        '200':
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/WorkspaceInfo'

  /docs:
    get:
      summary: List all documents
      responses:
        '200':
          content:
            application/json:
              schema:
                type: array
                items:
                  $ref: '#/components/schemas/DocumentSummary'
    post:
      summary: Create a new document
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [name]
              properties:
                name:
                  type: string
                content:
                  type: string
                  default: ""
      responses:
        '201':
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Document'

  /docs/{id}:
    get:
      summary: Get a document
      parameters:
        - name: id
          in: path
          required: true
          schema:
            type: string
      responses:
        '200':
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Document'
        '404':
          description: Document not found

    put:
      summary: Update a document
      parameters:
        - name: id
          in: path
          required: true
          schema:
            type: string
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              properties:
                content:
                  type: string
      responses:
        '200':
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Document'

    delete:
      summary: Delete a document (move to trash)
      parameters:
        - name: id
          in: path
          required: true
          schema:
            type: string
      responses:
        '204':
          description: Document deleted

  /docs/{id}/history:
    get:
      summary: Get version history
      parameters:
        - name: id
          in: path
          required: true
          schema:
            type: string
      responses:
        '200':
          content:
            application/json:
              schema:
                type: array
                items:
                  $ref: '#/components/schemas/Version'

  /docs/{id}/restore:
    post:
      summary: Restore a document to a prior version
      parameters:
        - name: id
          in: path
          required: true
          schema:
            type: string
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [hash]
              properties:
                hash:
                  type: string
      responses:
        '200':
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Document'

  /plugins:
    get:
      summary: List installed plugins
      responses:
        '200':
          content:
            application/json:
              schema:
                type: array
                items:
                  $ref: '#/components/schemas/Plugin'
    post:
      summary: Install a plugin
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [source]
              properties:
                source:
                  type: string
                  description: Local path or git URL
      responses:
        '201':
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Plugin'

  /plugins/{id}:
    delete:
      summary: Uninstall a plugin
      parameters:
        - name: id
          in: path
          required: true
          schema:
            type: string
      responses:
        '204':
          description: Plugin uninstalled

  /chat:
    post:
      summary: Send a chat message to the feature builder
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/ChatMessage'
      responses:
        '200':
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/ChatResponse'

  /config:
    get:
      summary: Get current configuration
      responses:
        '200':
          content:
            application/json:
              schema:
                type: object
    put:
      summary: Update configuration
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
      responses:
        '200':
          content:
            application/json:
              schema:
                type: object
```

---

## 3. WebSocket Protocol

### 3.1 Connection

```
ws://127.0.0.1:7712?token=<jwt>
```

Token is passed as a query parameter on the upgrade request. Invalid or expired tokens receive a `4001` close code.

### 3.2 Message Format

All messages are JSON:

```typescript
interface WsMessage {
  type: string;           // Event type (dot-separated namespace)
  id?: string;            // Optional message ID for request/response correlation
  doc_id?: string;        // Document ID (when applicable)
  data?: unknown;         // Event-specific payload
  error?: string;         // Error message (on error responses)
}
```

### 3.3 Client → Server Messages

```typescript
// Open a document for editing (subscribe to changes)
{ type: "doc.open", doc_id: "uuid" }

// Close a document (unsubscribe)
{ type: "doc.close", doc_id: "uuid" }

// Send document edits (Automerge changes, base64-encoded)
{ type: "doc.edit", doc_id: "uuid", data: { changes: "base64..." } }

// Send cursor position (for future multi-cursor support)
{ type: "doc.cursor", doc_id: "uuid", data: { line: 10, col: 5 } }

// Send a chat message
{ type: "chat.send", data: { message: "I want a table plugin" } }

// Respond to a chat clarifying question
{ type: "chat.reply", data: { choice: 1 } }

// Approve a chat pipeline step
{ type: "chat.approve", data: { step: "spec", approved: true } }
```

### 3.4 Server → Client Messages

```typescript
// Document content sync (Automerge changes)
{ type: "doc.sync", doc_id: "uuid", data: { changes: "base64..." } }

// Full document state (on initial open)
{ type: "doc.state", doc_id: "uuid", data: { content: "...", version: "hash" } }

// Other clients' cursor positions
{ type: "doc.cursors", doc_id: "uuid", data: { cursors: [{ client_id, line, col }] } }

// Document saved notification
{ type: "doc.saved", doc_id: "uuid", data: { version: "hash", timestamp: "..." } }

// Chat responses (each step of the pipeline)
{ type: "chat.message", data: { message: "...", step: "clarify", options: ["A","B","C"] } }

// Plugin lifecycle events
{ type: "plugin.loaded", data: { plugin_id: "word-count", name: "Word Count" } }
{ type: "plugin.error", data: { plugin_id: "word-count", error: "..." } }
{ type: "plugin.unloaded", data: { plugin_id: "word-count" } }

// Plugin UI updates (status bar, panels)
{ type: "plugin.ui", data: { plugin_id: "word-count", slot: "status_bar", content: "W:42" } }

// System status
{ type: "system.status", data: { status: "synced" } }
{ type: "system.warning", data: { message: "Disk space low" } }
{ type: "system.error", data: { message: "Version history corrupted", code: "VER_CORRUPT" } }
```

### 3.5 Error Codes

| Code | Meaning |
|---|---|
| `4001` | Authentication failed (invalid/expired token) |
| `4002` | Document not found |
| `4003` | Permission denied |
| `4004` | Rate limited |
| `4005` | Server error |

---

## 4. Event Stream (Server-Sent Events Alternative)

For clients that prefer SSE over WebSocket (e.g., simple monitoring):

```
GET /api/v1/events
Accept: text/event-stream
Authorization: Bearer <jwt>

event: system.status
data: {"status":"synced"}

event: doc.saved
data: {"doc_id":"uuid","version":"hash"}

event: plugin.loaded
data: {"plugin_id":"word-count"}
```

---

## 5. Rate Limits

| Endpoint | Limit |
|---|---|
| POST /api/v1/pair | 5 requests / minute |
| POST /api/v1/chat | 10 requests / minute |
| All other endpoints | 100 requests / minute |
| WebSocket messages | 1000 messages / minute |

Rate limit headers: `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`.

---

## 6. Versioning

- API version is in the URL path: `/api/v1/`.
- Breaking changes increment the version: `/api/v2/`.
- Non-breaking additions (new fields, new endpoints) do not change the version.
- WebSocket protocol version is negotiated on connect via a `version` field in the first message.
