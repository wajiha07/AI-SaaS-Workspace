# Authentication — AI Workspace Pro

**Step 5 deliverable.**

---

## Features

| Feature | Status | Notes |
|---------|--------|-------|
| JWT access tokens (15m) | ✅ | Bearer header |
| Refresh rotation + reuse detection | ✅ | httpOnly cookie `awp_refresh` + body |
| Register / Login / Logout / Me | ✅ | |
| Email verification | ✅ | Resend or console (dev) |
| Forgot / reset password | ✅ | Invalidates all sessions |
| TOTP 2FA setup / enable / disable | ✅ | QR + secret |
| 2FA login challenge | ✅ | Short-lived `challengeToken` |
| Google OAuth | ✅ | Requires env credentials |
| GitHub OAuth | ✅ | Requires env credentials |
| Session list / revoke / logout-all | ✅ | |
| Device list / revoke | ✅ | Created on login from User-Agent |

---

## Endpoints

| Method | Path | Auth |
|--------|------|------|
| POST | `/auth/register` | Public |
| POST | `/auth/login` | Public |
| POST | `/auth/2fa/challenge` | Public |
| POST | `/auth/refresh` | Public |
| POST | `/auth/logout` | Bearer |
| POST | `/auth/logout-all` | Bearer |
| GET | `/auth/me` | Bearer |
| POST | `/auth/verify-email/send` | Bearer |
| POST | `/auth/verify-email` | Public |
| POST | `/auth/forgot-password` | Public |
| POST | `/auth/reset-password` | Public |
| POST | `/auth/2fa/setup` | Bearer |
| POST | `/auth/2fa/enable` | Bearer |
| POST | `/auth/2fa/disable` | Bearer |
| GET | `/auth/sessions` | Bearer |
| DELETE | `/auth/sessions/:id` | Bearer |
| GET | `/auth/devices` | Bearer |
| DELETE | `/auth/devices/:id` | Bearer |
| GET | `/auth/providers` | Public (which OAuth providers are configured) |
| GET | `/auth/google` | Public → redirect |
| GET | `/auth/google/callback` | Public |
| GET | `/auth/github` | Public → redirect |
| GET | `/auth/github/callback` | Public |

The OAuth callbacks set the refresh cookie and redirect to `/login?oauth=1`, where the web app
exchanges it for an access token. With 2FA on they redirect to `/login#challenge=<token>` instead.

---

## Env

```bash
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_CALLBACK_URL=http://localhost:4000/api/v1/auth/google/callback
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
GITHUB_CALLBACK_URL=http://localhost:4000/api/v1/auth/github/callback
RESEND_API_KEY=          # optional — without it, emails log to console + return devToken
TOTP_APP_NAME=AI Workspace Pro
```

---

## 2FA login flow

1. `POST /auth/login` with email/password  
2. If 2FA enabled → `{ requires2fa: true, challengeToken }`  
3. `POST /auth/2fa/challenge` with `{ challengeToken, code }`  
4. Receive access + refresh tokens  

---

## Dev email tokens

When `RESEND_API_KEY` is empty, verify/forgot responses include `devToken` for local testing.
