# Architecture Diagrams — AI Workspace Pro

Mermaid sources. Render in any Markdown viewer that supports Mermaid (GitHub, Notion, VS Code).

---

## C4 Context

```mermaid
C4Context
    title AI Workspace Pro — System Context

    Person(user, "End User", "Individual or team member")
    Person(admin, "Platform Admin", "Operates the SaaS")

    System(aws, "AI Workspace Pro", "Collaborative AI productivity SaaS")

    System_Ext(openai, "OpenAI", "LLM streaming & embeddings")
    System_Ext(stripe, "Stripe", "Subscriptions & invoices")
    System_Ext(s3, "AWS S3", "Object storage")
    System_Ext(resend, "Resend", "Transactional email")
    System_Ext(oauth, "Google / GitHub", "OAuth identity")

    Rel(user, aws, "Uses web app")
    Rel(admin, aws, "Manages tenants & flags")
    Rel(aws, openai, "Completions / embeddings")
    Rel(aws, stripe, "Billing webhooks & API")
    Rel(aws, s3, "Upload / download objects")
    Rel(aws, resend, "Send emails")
    Rel(user, oauth, "Sign in with")
    Rel(oauth, aws, "OAuth callback")
```

---

## C4 Container

```mermaid
C4Container
    title AI Workspace Pro — Containers

    Person(user, "User")

    Container_Boundary(system, "AI Workspace Pro") {
        Container(web, "Web App", "Next.js 15", "UI, SSR, marketing, app shell")
        Container(api, "API", "NestJS", "REST, auth, business logic")
        Container(worker, "Workers", "BullMQ", "AI, email, indexing jobs")
        Container(realtime, "Realtime GW", "Socket.IO", "Presence, live updates")
        ContainerDb(pg, "PostgreSQL", "Prisma", "Primary data store")
        ContainerDb(redis, "Redis", "Cache / Queue / PubSub", "Sessions, BullMQ, Socket adapter")
    }

    System_Ext(openai, "OpenAI")
    System_Ext(stripe, "Stripe")
    System_Ext(s3, "S3")

    Rel(user, web, "HTTPS")
    Rel(web, api, "REST / SSE")
    Rel(web, realtime, "WebSocket")
    Rel(api, pg, "SQL")
    Rel(api, redis, "Cache / enqueue")
    Rel(worker, redis, "Dequeue")
    Rel(worker, pg, "SQL")
    Rel(realtime, redis, "Pub/Sub")
    Rel(api, openai, "API")
    Rel(worker, openai, "API")
    Rel(api, stripe, "API")
    Rel(api, s3, "Presign")
    Rel(worker, s3, "Fetch objects")
```

---

## Sequence — AI Chat Stream

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant W as Web (Next.js)
    participant A as API (NestJS)
    participant G as PlanGuard
    participant O as OpenAI
    participant DB as PostgreSQL
    participant R as Redis

    U->>W: Send message
    W->>A: POST /chats/:id/messages
    A->>G: Check quota
    G->>R: GET plan:limits
    G-->>A: OK
    A->>DB: Save user message
    A->>O: Create chat completion (stream)
    loop Token deltas
        O-->>A: delta
        A-->>W: SSE token
        W-->>U: Render markdown
    end
    A->>DB: Save assistant message
    A->>R: Debit usage
    A-->>W: SSE done
```

---

## Sequence — Auth Refresh Rotation

```mermaid
sequenceDiagram
    participant C as Client
    participant A as API
    participant DB as Token Store

    C->>A: POST /auth/refresh (cookie)
    A->>DB: Lookup refresh hash
    alt Valid & not reused
        A->>DB: Rotate (invalidate old, insert new)
        A-->>C: New access + Set-Cookie refresh
    else Reuse detected
        A->>DB: Revoke token family
        A-->>C: 401 force re-login
    end
```

---

## ER Overview (Logical)

```mermaid
erDiagram
    USER ||--o{ WORKSPACE_MEMBER : joins
    WORKSPACE ||--o{ WORKSPACE_MEMBER : has
    WORKSPACE ||--o{ PROJECT : contains
    WORKSPACE ||--o{ DOCUMENT : contains
    WORKSPACE ||--o{ CHAT : contains
    WORKSPACE ||--o| SUBSCRIPTION : bills
    PROJECT ||--o{ TASK : has
    TASK ||--o{ COMMENT : has
    CHAT ||--o{ CHAT_MESSAGE : has
    USER ||--o{ SESSION : owns
    USER ||--o{ NOTIFICATION : receives
    DOCUMENT ||--o{ DOCUMENT_VERSION : versions
```

> Full physical schema: [ER_DIAGRAM.md](./ER_DIAGRAM.md) · [DATABASE_SCHEMA.md](../DATABASE_SCHEMA.md)

---

## Deployment (Compose → Prod)

```mermaid
flowchart LR
    subgraph Local
      WEB[web]
      API[api]
      WRK[worker]
      PG[(postgres)]
      RD[(redis)]
      NGX[nginx]
    end

    subgraph Prod
      VERCEL[Vercel Web]
      RAIL[Railway API+Worker]
      RDS[(Managed PG)]
      UPST[(Upstash Redis)]
      S3[(S3)]
    end

    NGX --> WEB
    NGX --> API
    API --> PG
    API --> RD
    WRK --> PG
    WRK --> RD

    VERCEL --> RAIL
    RAIL --> RDS
    RAIL --> UPST
    RAIL --> S3
```
