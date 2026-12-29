# AI Workspace Pro: প্রজেক্ট কীভাবে কাজ করে

এই ডকুমেন্ট সোর্স কোড পড়ে লেখা (ডিসেম্বর ২০২৬)। README-র সাথে কোডের যেখানে মিল নেই, সেখানে কোডকেই সঠিক ধরা হয়েছে। বাকি কাজগুলো ১১ নম্বর অংশে আছে।

## ১. প্রজেক্টটি কী

এটি টিমের জন্য একটি SaaS অ্যাপ। একজন ইউজার একটি **workspace** খোলেন এবং সেখানে টিমের সবাই মিলে:

- AI-এর সাথে চ্যাট করেন, আর AI-এর উত্তর থেকে সরাসরি task বানান
- Project, Kanban board, sprint ও calendar দিয়ে কাজ ম্যানেজ করেন
- ডকুমেন্টের লেখা index করে সেটি নিয়ে প্রশ্ন করেন
- Channel-এ নিজেদের মধ্যে মেসেজ করেন

অ্যাপটি **multi-tenant**: সবার ডেটা একটিই PostgreSQL ডাটাবেসে থাকে, আর `workspaceId` দিয়ে এক workspace-এর ডেটা অন্যটি থেকে আলাদা রাখা হয়।

## ২. পুরো সিস্টেম এক নজরে

```mermaid
flowchart LR
    B[Browser] --> W["Next.js web<br/>:3002"]
    B -->|REST + SSE| A["NestJS API<br/>:4000"]
    B <-->|Socket.IO| A
    A --> P[(PostgreSQL)]
    A -->|job পাঠায়| R[(Redis)]
    R -->|job নেয়| K[Worker]
    K --> P
    A --> O[OpenAI বা Mock AI]
    K --> O
    A --> S[Stripe]
    A --> E[Resend email]
    A --> F[(S3 বা API-র disk)]
    B -->|ফাইল upload| F
```

| অংশ | প্রযুক্তি | কাজ |
|---|---|---|
| Frontend | Next.js 15, React 19, Tailwind, TanStack Query, Zustand | UI |
| Backend | NestJS 10, Prisma | API, permission, business logic |
| Database | PostgreSQL | সব স্থায়ী ডেটা |
| Queue | Redis, BullMQ | ব্যাকগ্রাউন্ডে ডকুমেন্ট index করা |
| Realtime | Socket.IO | লাইভ task, মেসেজ, typing, presence |

## ৩. ফোল্ডার কাঠামো

এটি pnpm workspaces ও Turborepo দিয়ে বানানো monorepo।

```
apps/web/src
  app/(marketing)     pricing, about (landing পেজ app/page.tsx-এ)
  app/(auth)          login, register, password reset, invite, email verification
  app/(app)           লগইনের পরের সব পেজ (admin সহ)
  lib/api.ts          সব API কলের ফাংশন
  lib/chat-stream.ts  AI-এর streaming উত্তর পড়া
  stores/             Zustand store (session, UI state)
  hooks/use-realtime.ts  Socket.IO সংযোগ

apps/server
  prisma/             schema, migration, seed
  src/main.ts         API চালু হওয়ার জায়গা
  src/workers/main.ts Worker চালু হওয়ার জায়গা
  src/common/         guard, error filter, queue, storage, plan limit, feature flag
  src/gateway/        Socket.IO gateway
  src/modules/        প্রতিটি ফিচারের আলাদা module

packages/shared       type, Zod schema, permission, plan limit
packages/ui           Button, Input ইত্যাদি কমন component
packages/config       TypeScript, ESLint, Tailwind preset
docker/               Dockerfile, Compose, Nginx
```

Backend-এর বেশিরভাগ module একই নিয়মে সাজানো:

- `presentation/`: controller ও DTO (request গ্রহণ ও যাচাই)
- `application/`: service (আসল business logic)
- `infrastructure/`: বাইরের সার্ভিসের সংযোগ, যেমন OpenAI বা email
- `domain/`: মূল interface। `ai-chat` ছাড়া বাকিগুলোতে এটি আপাতত খালি

কোনো ফিচার বুঝতে চাইলে আগে তার controller, তারপর service ফাইল পড়ুন।

## ৪. একটি request কীভাবে যায়

উদাহরণ: ইউজার একটি নতুন task বানালেন।

1. পেজ থেকে `projectApi` কল হয়। `apiClient` header-এ access token বসিয়ে request পাঠায়।
2. **JwtAuthGuard** token যাচাই করে ও ডাটাবেস থেকে ইউজার আনে। `@Public()` দেওয়া route-এ এই ধাপ হয় না।
3. **ThrottlerGuard** rate limit দেখে: মিনিটে ১০০ request। Login ও register-এ ১০, forgot-password-এ ৫।
4. **WorkspaceGuard** দেখে ইউজার ঐ workspace-এর সদস্য কি না এবং তার role-এ দরকারি permission আছে কি না।
5. **ValidationPipe** request body যাচাই করে। DTO-তে নেই এমন field থাকলে request বাতিল হয়।
6. Service ডাটাবেসে task সেভ করে, Socket.IO-তে `task:created` পাঠায় এবং activity log লেখে।
7. কোথাও error হলে `AllExceptionsFilter` সেটিকে একটি নির্দিষ্ট JSON ফরম্যাটে ফেরত দেয়।

## ৫. লগইন ও permission

### লগইন

- পাসওয়ার্ড bcrypt দিয়ে hash করে রাখা হয়।
- সফল লগইনে দুটি token তৈরি হয়:
  - **Access token**: JWT, মেয়াদ ১৫ মিনিট। ব্রাউজারের localStorage-এ (`awp-auth`) থাকে।
  - **Refresh token**: মেয়াদ ৭ দিন। httpOnly cookie-তে থাকে, ডাটাবেসে শুধু তার hash।
- Access token-এর মেয়াদ শেষ হলে frontend নিজে থেকেই refresh করে request আবার পাঠায়।
- প্রতিবার refresh করলে পুরোনো refresh token বাতিল হয়। বাতিল token আবার ব্যবহার হলে ঐ লগইনের সব session বন্ধ করা হয়।
- 2FA চালু থাকলে পাসওয়ার্ডের পর ৬ সংখ্যার কোড লাগে।
- একই অ্যাকাউন্টে ১৫ মিনিটে ১০ বার ভুল পাসওয়ার্ড দিলে ঐ অ্যাকাউন্টে লগইন সাময়িকভাবে বন্ধ থাকে (HTTP 429)। 2FA কোডের জন্যও একই সীমা, তবে গণনা আলাদা। পাসওয়ার্ড reset করলে পাসওয়ার্ডের গণনা মুছে যায়।
- Google বা GitHub দিয়েও ঢোকা যায়। `.env`-এ ওদের key থাকলে তবেই বাটন দেখা যায়।
- রেজিস্ট্রেশনের পর frontend নিজে থেকেই একটি workspace বানিয়ে দেয়।
- **Settings > Security** থেকে email verify, 2FA চালু বা বন্ধ, আর অন্য ডিভাইসের session বন্ধ করা যায়।

### Workspace ও invite

- **Settings > Workspace** থেকে OWNER ও MANAGER সদস্যদের role বদলাতে বা সদস্য বাদ দিতে পারেন। বাদ দিলে তাঁর চলমান task-এর assignee খালি হয় এবং লাইভ আপডেট সাথে সাথে বন্ধ হয়।
- Sidebar-এর উপরের বাটন থেকে workspace বদলানো বা নতুন workspace খোলা যায়।
- **Settings > Workspace** থেকে invite করলে email যায়। Email চালু না থাকলে একটি link দেখায়, সেটি নিজে পাঠাতে হয়।
- Invite শুধু ঐ email-এর অ্যাকাউন্ট দিয়েই গ্রহণ করা যায়। একই email-এ নতুন invite দিলে আগের link বাতিল হয়।

### Workspace role

| Role | যা পারেন |
|---|---|
| OWNER | Workspace-এর সবকিছু, billing ও delete সহ |
| MANAGER | সদস্য invite, workspace সেটিংস, project, task, document, chat |
| MEMBER | Project, task, document ও chat তৈরি ও পরিবর্তন; delete নয় |
| GUEST | শুধু দেখা (তবে document-এ প্রশ্ন ও channel-এ মেসেজ করতে পারেন) |

এর বাইরে পুরো প্ল্যাটফর্মের জন্য `USER`, `ADMIN` ও `SUPER_ADMIN` role আছে। Admin panel শুধু শেষ দুটির জন্য। Admin সদস্য না হয়েও যেকোনো workspace-এর API-তে ঢুকতে পারেন।

Permission-এর তালিকা `packages/shared/src/constants/index.ts` ফাইলে।

## ৬. ফিচারগুলো কীভাবে কাজ করে

### AI Chat

```mermaid
sequenceDiagram
    participant U as Browser
    participant A as API
    participant D as Database
    participant O as OpenAI
    U->>A: POST .../messages/stream
    A->>D: মাসিক token quota দেখা
    A->>D: ইউজারের মেসেজ সেভ
    A->>A: prompt তৈরি
    A->>O: streaming request
    loop প্রতিটি টুকরো
        O-->>A: লেখার অংশ
        A-->>U: SSE "delta"
    end
    A->>D: উত্তর ও token খরচ সেভ
    A-->>U: SSE "done"
```

- Prompt-এ থাকে: chat-এর system prompt, **workspace AI memory** (Settings > AI-তে লেখা নির্দেশনা), আগের মেসেজ এবং নতুন প্রশ্ন। আগের মেসেজ থেকে সর্বশেষ ৪০টি নেওয়া হয়।
- *Stop* চাপলে server OpenAI-এর request বন্ধ করে এবং ততক্ষণে আসা লেখা সেভ করে।
- Model বাছাইয়ের ক্রম: chat-এর নিজস্ব model, তারপর workspace-এর default, তারপর `.env`-এর `OPENAI_MODEL`।
- `OPENAI_API_KEY` না থাকলে **Mock AI** একটি সাজানো উত্তর দেয়। Credit শেষ হলে বা rate limit হলেও chat mock-এ চলে যায় এবং একটি notice দেখায়।
- Chat ব্যক্তিগত: প্রত্যেকে শুধু নিজের chat খুলতে পারেন।

### AI-এর অন্যান্য ব্যবহার

- **Tasks:** উত্তরের পাশে *Tasks* চাপলে বা `/tasks` লিখলে AI লেখা থেকে ১ থেকে ৮টি task বের করে। Task যায় workspace-এর সবচেয়ে পুরোনো project-এ; কোনো project না থাকলে "AI Inbox" নামে একটি তৈরি হয়।
- **AI Studio:** summary, email, blog বা code তৈরি।
- **Ask:** AI-কে দেয় document-এর মিলে যাওয়া অংশ (সর্বোচ্চ ৬টি), চলমান task (due date, assignee ও overdue কি না সহ, সর্বোচ্চ ৪০টি), project, আর প্রশ্নকারীর নিজের chat-এর নাম। তারপর উৎসসহ উত্তর দেখায়। বাংলা ও ইংরেজি দুই ভাষাতেই প্রশ্ন করা যায়।

### Documents

1. ইউজার ফাইল **upload** করেন (সর্বোচ্চ ২৫ MB)। Browser API থেকে একটি সাময়িক ঠিকানা নেয়, সেখানে সরাসরি ফাইল পাঠায়, তারপর API-কে জানায়। S3 key না থাকলে ফাইল API-র disk-এ থাকে।
2. PDF, Word (.docx), txt, Markdown ও CSV থেকে API নিজেই লেখা বের করে। চাইলে ডকুমেন্টের পেজে লেখা paste-ও করা যায়।
3. লেখাটি ১২০০ অক্ষরের টুকরোয় (chunk) ভাগ হয়, পাশাপাশি দুই টুকরোর কিছু লেখা মিলে থাকে। প্রথম ২,০০,০০০ অক্ষর পর্যন্ত নেওয়া হয়।
4. AI একটি summary বানায় এবং বেশি ব্যবহৃত শব্দ থেকে keyword বের করা হয়।
5. প্রশ্ন করলে পুরো ডকুমেন্ট থেকে **প্রশ্নের শব্দের সাথে সবচেয়ে বেশি মেলা chunk** AI-কে দেওয়া হয় (মোট ১৪,০০০ অক্ষর পর্যন্ত)। ছোট ডকুমেন্ট পুরোটাই যায়। কোনো শব্দ না মিললে শুরু, মাঝ ও শেষ থেকে কিছু কিছু অংশ যায়। এখানে embedding বা vector search নেই, তাই এক ভাষার ডকুমেন্টে অন্য ভাষায় প্রশ্ন করলে সঠিক অংশ বাদ পড়তে পারে।

Web অ্যাপ সরাসরি (sync) index করে। API-তে `sync: false` দিলে কাজটি queue-তে যায় এবং Worker সেটি করে।

### Projects

- Kanban-এর task-এ assignee, priority, due date, label, comment ও sprint থাকে।
- Task-এ ক্লিক করলে title, description ও due date বদলানো যায়। Backlog ও Canceled কলাম শুধু সেখানে task থাকলে দেখা যায়।
- Project-এর নামের পাশের বাটন থেকে নাম ও description বদলানো, archive করা বা delete করা যায়। Archive বা delete করা project-এর task calendar ও dashboard-এ আসে না। Archive করা project ফেরানো যায়, আর plan-এর project সীমায় গোনা হয়।
- Task ও project delete করতে পারেন শুধু OWNER ও MANAGER।
- একটি project-এ একসাথে একটি sprint active করা যায়।
- Timer চালু ও বন্ধ করে সময়ের হিসাব রাখা যায়।
- Delete করলে সাধারণত ডেটা মোছে না, শুধু `deletedAt` বসে (soft delete)।

### Messages ও realtime

Browser `/realtime` namespace-এ token দিয়ে যুক্ত হয়ে workspace-এর "room"-এ ঢোকে। Task, comment বা মেসেজ তৈরি হলে server ঐ room-এ event পাঠায় (private channel-এর মেসেজ শুধু তার সদস্যদের কাছে যায়), আর frontend ডেটা নতুন করে আনে।

### Notification

- Invite, invite গ্রহণ, নিজের নামে task আসা, task-এ comment, @mention, কাছে আসা due date এবং billing-এর ঘটনায় notification তৈরি হয়।
- **@mention:** Comment বা মেসেজে `@` লিখলে সদস্যদের তালিকা আসে। যাঁর নাম লেখা হয় তিনি notification পান, আর সেখানে ক্লিক করলে ঐ task বা channel খোলে। Private channel-এ শুধু ঐ channel-এর সদস্যরা notification পান। একই নামের দুজন থাকলে দুজনেই পান।
- **Reminder:** API প্রতি ৫ মিনিটে দেখে কোন চলমান task-এর due date ২৪ ঘণ্টার মধ্যে। তখন assignee-কে (না থাকলে task-এর creator-কে) একবার জানায়। Due date বা assignee বদলালে নতুন করে জানায়। এক ঘণ্টার মধ্যে বদলানো task-এর জন্য একটু অপেক্ষা করে।
- `RESEND_API_KEY` থাকলে mention, reminder ও assign হওয়ার খবর email-এও যায়।
- চাপলে সংশ্লিষ্ট পেজ খোলে। Settings-এ চালু থাকলে email-ও যায়।

### Billing

- Stripe Checkout-এ পেমেন্ট হয়। এরপর Stripe webhook পাঠালে server signature যাচাই করে plan বদলায়।
- একই webhook দুবার এলে দ্বিতীয়টি বাদ যায়।
- Webhook থেকে invoice ও payment-ও সেভ হয়; Settings > Billing-এ দেখা যায়।
- Stripe key না থাকলে billing বন্ধ থাকে, বাকি অ্যাপ চলে।

| Plan | মাসিক AI token | সদস্য | Project | Storage |
|---|---|---|---|---|
| FREE | ৫০ হাজার | ৩ | ৫ | ৫০০ MB |
| PRO | ২০ লাখ | ২৫ | ১০০ | ৫০ হাজার MB |
| ENTERPRISE | সীমাহীন | সীমাহীন | সীমাহীন | সীমাহীন |

সব সীমাই কার্যকর। FREE-তে একজন একটির বেশি নিজের workspace খুলতে পারেন না। AI token-এর হিসাব প্রতি মাসের শুরুতে (UTC) শূন্য থেকে শুরু হয়। সীমা পেরোলে নতুন কিছু যোগ করা যায় না, আগের ডেটা থেকে যায়।

### Admin

`/admin` থেকে user, workspace, plan, subscription, payment, feature flag, announcement ও audit log দেখা বা বদলানো যায়।

Feature flag এখন একটিই কাজে লাগে: `ai.streaming`। বন্ধ করলে AI-এর উত্তর টুকরো টুকরো না এসে একবারে আসে।

## ৭. ডাটাবেসের মূল টেবিল

| বিষয় | Model |
|---|---|
| ইউজার ও লগইন | User, Account, Session, Device |
| Workspace | Workspace, WorkspaceMember, WorkspaceInvite, Team |
| AI chat | Chat, ChatMessage, ChatFolder, PromptTemplate |
| কাজ | Project, Sprint, Task, TaskComment, Label, TimeEntry |
| Document | Document, DocumentVersion, DocumentChunk |
| মেসেজ | Channel, ChannelMember, Message |
| Billing | Subscription, Invoice, Payment, UsageRecord, StripeWebhookEvent |
| অন্যান্য | Notification, AuditLog, ActivityLog, FeatureFlag, Announcement |

সম্পূর্ণ schema: `apps/server/prisma/schema.prisma`।

## ৮. লোকালি চালানো

লাগবে: Node 22+, pnpm 9.15, PostgreSQL ও Redis।

```bash
cp .env.example .env
cp .env apps/server/.env
pnpm install
pnpm docker:up        # Docker দিয়ে Postgres ও Redis
pnpm db:migrate && pnpm db:seed
pnpm dev
```

`.env`-এর `APP_URL` অবশ্যই web-এর ঠিকানার সমান হতে হবে, নাহলে CORS error হবে।

| সার্ভিস | ঠিকানা |
|---|---|
| Web | http://localhost:3002 |
| API | http://localhost:4000/api/v1 |
| Swagger (API ডকুমেন্টেশন) | http://localhost:4000/docs |
| Health check | http://localhost:4000/api/v1/health/ready |

Seed করা অ্যাকাউন্ট (শুধু লোকাল ব্যবহারের জন্য), পাসওয়ার্ড `Password123!`:

- `demo@aiworkspace.pro`: demo workspace-এর owner
- `admin@aiworkspace.pro`: super admin

`pnpm dev` Worker চালায় না। Queue-এর কাজ পরীক্ষা করতে আলাদাভাবে চালান:

```bash
pnpm --filter @ai-workspace/server build
pnpm --filter @ai-workspace/server start:worker
```

## ৯. গুরুত্বপূর্ণ environment variable

| Variable | না থাকলে কী হয় |
|---|---|
| `DATABASE_URL` | API চালু হয় না |
| `REDIS_URL` | `redis://localhost:6379` ধরা হয় |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Production-এ API চালু হয় না (দুটি আলাদা ও কমপক্ষে ৩২ অক্ষর হতে হবে) |
| `OPENAI_API_KEY` | Mock AI উত্তর দেয় |
| `STRIPE_*` | Billing কাজ করে না |
| `RESEND_API_KEY` | Email যায় না; invite-এর link হাতে পাঠাতে হয় |
| `GOOGLE_*`, `GITHUB_*` | ঐ OAuth লগইন বন্ধ থাকে |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_S3_BUCKET` | ফাইল API-র disk-এ (`UPLOAD_DIR`) থাকে |

`CLOUDINARY_*`, `SENTRY_*`, `MEILISEARCH_*` ও `THROTTLE_*` বর্তমানে কোনো কাজে লাগে না।

## ১০. Production

`pnpm docker:up:app` দিলে Postgres, Redis, API, Worker, Web ও Nginx একসাথে চালু হয়। API চালু হওয়ার সময় migration নিজে থেকেই চলে। এর আগে `.env`-এ `POSTGRES_PASSWORD` দিতে হয়, আর demo data বসাতে চাইলে `SEED_PASSWORD` (কমপক্ষে ১২ অক্ষর)। Postgres ও Redis-এর port শুধু ঐ মেশিন থেকেই খোলা। JWT secret-এ `change-me` থেকে গেলে production-এ API ও worker চালু হয় না, আর production login পেজে demo email/password আগে থেকে বসানো থাকে না। Nginx `/api/` ও `/socket.io/` API-তে এবং বাকি সব Web-এ পাঠায়। বিস্তারিত: [guides/DEPLOYMENT.md](./guides/DEPLOYMENT.md)।

## ১১. যা এখনো নেই

- **Push notification:** সেটিংসে অপশন আছে, কিন্তু কিছু পাঠানো হয় না।
- **Announcement:** admin লিখতে পারেন, কিন্তু সাধারণ ইউজার কোথাও দেখেন না।
- **Meilisearch:** search সরাসরি PostgreSQL-এ হয়।
- **Embedding:** ডকুমেন্টের প্রশ্নে শুধু প্রথম ৮টি chunk ব্যবহার হয়, তাই বড় ফাইলের শেষের অংশ থেকে উত্তর আসে না।
- **স্ক্যান করা PDF, পুরোনো .doc ও ছবি:** ফাইল রাখা যায়, কিন্তু লেখা পড়া যায় না।

### Test

মোট ৪৬টি unit test, ২৪টি API e2e test ও ৬টি browser test আছে। GitHub-এ push বা pull request করলে CI সব চালায়। লোকালি চালানোর নিয়ম: [guides/TESTING.md](./guides/TESTING.md)।

## ১২. নতুন ডেভেলপার কোথা থেকে শুরু করবেন

1. `apps/server/prisma/schema.prisma`: ডেটার গঠন
2. `apps/server/src/app.module.ts`: সব module-এর তালিকা
3. `apps/server/src/common/guards/workspace.guard.ts`: permission
4. `apps/server/src/modules/ai-chat/application/chat-streaming.service.ts`: AI-এর মূল logic
5. `apps/web/src/lib/api.ts`: frontend থেকে API কল
