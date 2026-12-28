# ER Diagram — AI Workspace Pro

Physical model mirrors `apps/server/prisma/schema.prisma`.

```mermaid
erDiagram
  USER ||--o{ ACCOUNT : has
  USER ||--o{ SESSION : has
  USER ||--o{ DEVICE : has
  USER ||--o{ WORKSPACE_MEMBER : joins
  USER ||--o{ WORKSPACE : owns

  WORKSPACE ||--o{ WORKSPACE_MEMBER : has
  WORKSPACE ||--o{ WORKSPACE_INVITE : has
  WORKSPACE ||--o{ TEAM : has
  WORKSPACE ||--o| SUBSCRIPTION : bills
  WORKSPACE ||--o{ PAYMENT : records
  WORKSPACE ||--o{ INVOICE : records
  WORKSPACE ||--o{ USAGE_RECORD : meters
  WORKSPACE ||--o{ PROJECT : contains
  WORKSPACE ||--o{ DOCUMENT : contains
  WORKSPACE ||--o{ DOCUMENT_FOLDER : organizes
  WORKSPACE ||--o{ CHAT : contains
  WORKSPACE ||--o{ CHAT_FOLDER : organizes
  WORKSPACE ||--o{ NOTIFICATION : scopes
  WORKSPACE ||--o{ AUDIT_LOG : audits
  WORKSPACE ||--o{ ACTIVITY_LOG : tracks

  TEAM ||--o{ TEAM_MEMBER : has
  TEAM ||--o{ PROJECT : owns

  PROJECT ||--o{ TASK : has
  PROJECT ||--o{ SPRINT : has
  PROJECT ||--o{ LABEL : has

  SPRINT ||--o{ TASK : contains
  TASK ||--o{ TASK : subtasks
  TASK ||--o{ TASK_LABEL : tagged
  LABEL ||--o{ TASK_LABEL : applied
  TASK ||--o{ TASK_COMMENT : has
  TASK ||--o{ TASK_ATTACHMENT : has
  TASK ||--o{ TIME_ENTRY : tracked

  DOCUMENT_FOLDER ||--o{ DOCUMENT : holds
  DOCUMENT ||--o{ DOCUMENT_VERSION : versions
  DOCUMENT ||--o{ DOCUMENT_CHUNK : chunks

  CHAT_FOLDER ||--o{ CHAT : holds
  CHAT ||--o{ CHAT_MESSAGE : has
  USER ||--o{ CHAT_MESSAGE : authors
  USER ||--o{ NOTIFICATION : receives
  USER ||--o| NOTIFICATION_PREFERENCE : configures

  USER {
    uuid id PK
    string email UK
    enum platformRole
    bool twoFactorEnabled
  }

  WORKSPACE {
    uuid id PK
    string slug UK
    uuid ownerId FK
    bigint storageUsedBytes
  }

  WORKSPACE_MEMBER {
    uuid id PK
    uuid workspaceId FK
    uuid userId FK
    enum role
  }

  SUBSCRIPTION {
    uuid id PK
    uuid workspaceId UK
    enum plan
    enum status
    string stripeSubscriptionId UK
  }

  PROJECT {
    uuid id PK
    uuid workspaceId FK
    string name
  }

  TASK {
    uuid id PK
    uuid projectId FK
    enum status
    enum priority
    float position
  }

  DOCUMENT {
    uuid id PK
    uuid workspaceId FK
    enum status
    string storageKey
  }

  CHAT {
    uuid id PK
    uuid workspaceId FK
    uuid ownerId FK
    bool isPinned
  }

  CHAT_MESSAGE {
    uuid id PK
    uuid chatId FK
    enum role
    string content
  }

  AUDIT_LOG {
    uuid id PK
    uuid workspaceId FK
    enum action
    string resource
  }
```

## Relationship notes

- **Owner guarantee:** application enforces ≥1 `OWNER` member; DB stores `workspaces.ownerId` plus membership row
- **Cascade:** deleting a workspace cascades to members, projects, docs, chats, billing mirrors
- **Session rotation:** `sessions.tokenFamily` groups rotated refresh tokens for reuse detection
- **Soft delete:** queries must filter `deletedAt IS NULL` at the repository layer
