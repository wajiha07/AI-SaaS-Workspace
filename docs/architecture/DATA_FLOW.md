# Data Flow Architecture — AI Workspace Pro

---

## 1. Request Lifecycle (REST)

```
Client
  → Next.js (SSR/CSR)
  → Nginx / API Gateway
  → Nest Middleware (requestId, correlation)
  → Guards (Auth → Workspace → Permissions → Plan)
  → Validation Pipe (DTO/Zod)
  → Controller
  → Application Service
  → Repository / Adapter
  → PostgreSQL | Redis | S3 | OpenAI | Stripe | Resend
  → Interceptor (serialize)
  → Exception Filter (on error)
  → Response (Problem Details or JSON)
```

Every hop propagates `x-request-id` for tracing.

---

## 2. AI Chat Streaming

```
1. Client POST /chats/:id/messages { content, attachments[] }
2. PlanGuard checks token budget
3. Persist user message
4. Build prompt (system + history window + optional RAG chunks)
5. OpenAI stream starts
6. Server emits SSE: token deltas
7. Client renders incrementally (markdown)
8. On complete / stop:
   - Persist assistant message
   - Debit usage (tokens)
   - Emit notification if mentioned
9. On error: partial save optional; error event to client
```

Stop generation: client aborts fetch; server cancels OpenAI stream via AbortController.

---

## 3. Document Upload → Index → Q&A

```
1. POST /documents/presign → { uploadUrl, storageKey }
2. PUT file → S3, or the API's disk when S3 is not configured
3. POST /documents/confirm → checks the stored file and plan limit → Document row (status=PENDING)
4. POST /documents/:id/index → API extracts text (PDF, DOCX, TXT, Markdown, CSV)
5. Chunk + summarize now, or in the worker when sync=false; status=READY
6. User asks question → chunks that best match its words → LLM answer
```

---

## 4. Task Collaboration (Realtime)

```
User A updates task
  → PATCH /tasks/:id
  → Service persists + writes activity_log
  → Gateway emits task:updated to room project:{id}
  → User B / C clients invalidate TanStack Query or patch cache
  → Mentions → notifications queue → email/push per prefs
```

---

## 5. Billing Webhook Flow

```
Stripe event
  → POST /webhooks/stripe (raw body)
  → Verify signature
  → Idempotency check (event.id)
  → BillingService maps event → local subscription/invoice/usage
  → Invalidate plan:limits cache
  → Notify workspace owners on payment_failed
```

---

## 6. Auth Session Flow

```
Login success
  → Create session + device record
  → Store refresh hash
  → Set refresh cookie
  → Return access token (+ user profile)

Subsequent API calls
  → Authorization: Bearer <access>
  → On 401 → POST /auth/refresh → retry once
  → On refresh fail → force logout
```

---

## 7. Search Flow

```
Query q + workspaceId
  → Parallel search: projects, tasks, documents, chats, members
  → Postgres FTS (ts_rank)
  → Merge + type-tag results
  → Return ranked list (limit 20 per type)
```

Hot queries cached 30s in Redis keyed by `workspaceId + normalized(q)`.

---

## 8. Email Pipeline

```
Domain event (UserRegistered, InviteCreated, InvoicePaid)
  → email queue
  → Worker renders template (React Email or Handlebars)
  → Resend send
  → Store delivery status
```

Transactional only in Phase 1 (no marketing blasts).
