# AI Integration — Step 7

Streaming chat, provider ports, usage metering, and AI tools.

---

## Architecture

```
UI ──► POST …/messages/stream (SSE)
         │
         ▼
ChatStreamingService
  ├── AiUsageService (plan quota before + debit after)
  ├── PromptBuilderService (system + history window)
  ├── OpenAiAdapter | MockAiAdapter (IAiProvider)
  └── Prisma ChatMessage persist on finish
```

Provider selection:

| Condition | Adapter |
|-----------|---------|
| `OPENAI_API_KEY` set | `OpenAiAdapter` (live OpenAI Chat Completions) |
| otherwise | `MockAiAdapter` (offline streaming for local UI) |

---

## Endpoints

| Method | Path | Notes |
|--------|------|-------|
| POST | `/workspaces/:id/chats/:chatId/messages` | Non-streaming JSON reply |
| POST | `/workspaces/:id/chats/:chatId/messages/stream` | **SSE** token stream |
| POST | `/workspaces/:id/ai/generate` | Tools: `summary` \| `email` \| `blog` \| `code` |

### SSE event shapes

```json
{ "type": "user_message", "id": "…", "content": "…" }
{ "type": "delta", "content": "token…" }
{ "type": "done", "assistantMessageId": "…", "content": "…", "model": "gpt-4o", "usage": { "promptTokens": 12, "completionTokens": 40, "totalTokens": 52 } }
{ "type": "error", "message": "…" }
```

Frames are `data: <json>\n\n`. Client abort cancels the OpenAI/mock stream via `AbortController`.

---

## Quota

Uses `PLAN_LIMITS[plan].aiTokensPerMonth` vs `Workspace.aiTokensUsedMonth`.

- Over quota → `403` **before** SSE headers (JSON Problem Details)
- On success → increments `aiTokensUsedMonth` + writes `UsageRecord` (`AI_TOKENS`)

---

## Env

```bash
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o
OPENAI_EMBEDDING_MODEL=text-embedding-3-small
```

Without a key, chat still streams mock replies so frontend work continues.

---

## Files

| Path | Role |
|------|------|
| `domain/ai-provider.port.ts` | `IAiProvider` contract |
| `infrastructure/openai.adapter.ts` | Fetch-based OpenAI stream/complete |
| `infrastructure/mock-ai.adapter.ts` | Local mock stream |
| `application/chat-streaming.service.ts` | Orchestration |
| `application/prompt-builder.service.ts` | System + history + tool prompts |
| `application/ai-usage.service.ts` | Quota + metering |
| `apps/web/src/lib/chat-stream.ts` | Browser SSE client |
| `apps/web/src/app/(app)/chat/[chatId]/page.tsx` | Streaming UI + stop |

---

## Manual test

1. Login as `demo@aiworkspace.pro` / `Password123!`
2. Open Chat → New chat → send a message
3. Expect incremental tokens; header shows model + token count
4. Click stop mid-stream to cancel
5. Optional: set `OPENAI_API_KEY` and restart API for live model
