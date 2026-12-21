# StudyLink Deployment Guide

This guide covers deploying StudyLink to **Vercel (Frontend)**, **Render (Backend)**, and **Supabase (PostgreSQL)**.

---

## 1. Supabase PostgreSQL Setup

### 1.1 Create Supabase Project
1. Go to [supabase.com](https://supabase.com) and create a new project
2. Choose a region close to your users (e.g., Singapore for Asia-Pacific)
3. Save the **Database Password** - you'll need it for connection strings

### 1.2 Get Connection Strings
From Supabase Dashboard → Settings → Database:

**For Application (Session Pooler - recommended for production):**
```
postgresql://postgres:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:5432/postgres?schema=public
```

**For Migrations (Direct Connection - required for `prisma migrate deploy`):**
```
postgresql://postgres:[PASSWORD]@db.[PROJECT_REF].supabase.co:5432/postgres?schema=public
```

> **Important**: Use the **Session Pooler** connection for `DATABASE_URL` (application runtime). Use the **Direct Connection** for running migrations locally or in CI/CD.

### 1.3 Enable Required Extensions
In Supabase SQL Editor, run:
```sql
-- Required for Prisma expression indexes and check constraints
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
```

### 1.4 Supabase Storage (for Profile Photos)
1. Go to Storage → Create bucket named `profile-photos`
2. Set bucket to **Public** (or configure RLS policies for authenticated access)
3. Get Service Role Key from Settings → API (for server-side uploads)

---

## 2. Render Backend Deployment

### 2.1 Create Render Web Service
1. Go to [dashboard.render.com](https://dashboard.render.com)
2. New → Web Service → Connect your GitHub repo
3. Configure:
   - **Root Directory**: `studylink-auth/server`
   - **Build Command**: `npm ci && npm run build`
   - **Start Command**: `npm start`
   - **Node Version**: 20 (or latest LTS)

### 2.2 Required Environment Variables (Render Dashboard → Environment)

| Variable | Value | Notes |
|----------|-------|-------|
| `DATABASE_URL` | `postgresql://postgres:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:5432/postgres?schema=public` | **Session Pooler** URL from Supabase |
| `NODE_ENV` | `production` | |
| `PORT` | `3001` | Render assigns PORT automatically, but keep this |
| `JWT_SECRET` | **64+ char random string** | Generate: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `JWT_EXPIRES_IN` | `15m` | |
| `REFRESH_TOKEN_SECRET` | **64+ char random string (DIFFERENT from JWT_SECRET)** | Generate separately |
| `REFRESH_TOKEN_EXPIRES_IN` | `7d` | |
| `FRONTEND_URL` | `https://studylink-orpin.vercel.app` | **Exact Vercel deployment URL — also used to build reset-password links in emails** |
| `EMAIL_PROVIDER` | `brevo` | `auto` (default) picks Brevo when `BREVO_API_KEY` is set; SMTP is NEVER auto-used in production because Render blocks ports 25/465/587 |
| `BREVO_API_KEY` | `xkeysib-...` | Brevo Dashboard → SMTP & API → API Keys. **Required for password reset emails on Render** |
| `EMAIL_FROM_NAME` | `StudyLink Support` | Display name on outgoing emails |
| `EMAIL_FROM_EMAIL` | `studylink.support.csu@gmail.com` | Must be a **verified sender** in Brevo (Dashboard → Senders) |
| `RESET_TOKEN_TTL_MINUTES` | `30` | Reset link lifetime (optional, default 30) |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` | — | **Local development only** (Gmail App Password). Do not rely on these for Render — outbound SMTP is blocked |
| `UPLOAD_STORAGE` | `supabase` | **Required for persistent uploads on Render** |
| `SUPABASE_URL` | `https://[PROJECT_REF].supabase.co` | From Supabase Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | `your-service-role-key` | From Supabase Settings → API (keep secret!) |
| `SUPABASE_BUCKET` | `profile-photos` | |

### 2.3 Health Check Endpoint
- **Path**: `/api/health`
- Render will automatically use this for health checks

### 2.4 Run Migrations
After first deploy, run migrations from your local machine (or CI/CD):
```bash
# Use DIRECT connection string for migrations
export DATABASE_URL="postgresql://postgres:[PASSWORD]@db.[PROJECT_REF].supabase.co:5432/postgres?schema=public"
cd studylink-auth/server
npx prisma migrate deploy
```

---

## 3. Vercel Frontend Deployment

### 3.1 Create Vercel Project
1. Go to [vercel.com](https://vercel.com) → New Project
2. Import your GitHub repo
3. Configure:
   - **Framework Preset**: Vite
   - **Root Directory**: `studylink-auth`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
   - **Install Command**: `npm ci`

### 3.2 Required Environment Variables (Vercel Dashboard → Settings → Environment Variables)

| Variable | Value | Notes |
|----------|-------|-------|
| `VITE_API_URL` | `https://your-backend.onrender.com/api` | **Full backend URL + /api** |

> **Note**: The frontend uses `VITE_API_URL` in production. In development, it defaults to `/api` which is proxied by Vite to `localhost:3001`.

### 3.3 SPA Routing
Vercel handles SPA routing automatically for Vite projects. If you encounter 404s on refresh, create `vercel.json` in `studylink-auth/`:
```json
{
  "rewrites": [
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

---

## 4. Post-Deployment Verification

### 4.1 Test Backend
```bash
# Health check
curl https://your-backend.onrender.com/api/health

# Should return: {"status":"ok","timestamp":"..."}
```

### 4.2 Test CORS & Cookies
```bash
# Test login (should set HttpOnly cookies)
curl -X POST https://your-backend.onrender.com/api/auth/login \
  -H "Content-Type: application/json" \
  -c cookies.txt \
  -d '{"email":"test@carsu.edu.ph","password":"password123"}'

# Check cookies were set with Secure; SameSite=None
cat cookies.txt
```

### 4.3 Test Frontend
1. Visit `https://your-app.vercel.app`
2. Try logging in
3. Verify cookies are sent with requests (check Network tab → Cookies)
4. Test navigation between pages

---

## 5. Critical Security Checklist

- [ ] **Rotate all secrets** if `.env` was ever exposed (JWT secrets, DB password, Supabase keys)
- [ ] **Use different secrets** for `JWT_SECRET` and `REFRESH_TOKEN_SECRET`
- [ ] **Secrets are 64+ characters** (generated via `crypto.randomBytes(48).toString('hex')`)
- [ ] **SMTP credentials** configured for password reset emails
- [ ] **FRONTEND_URL** exactly matches Vercel deployment (no trailing slash)
- [ ] **VITE_API_URL** exactly matches Render backend + `/api`
- [ ] **UPLOAD_STORAGE=supabase** set on Render for persistent uploads
- [ ] **SUPABASE_SERVICE_ROLE_KEY** only on Render (never on Vercel or frontend)
- [ ] **No `.env` files committed** to git (verify with `git ls-files | grep -E '\.env$'`)

---

## 6. Troubleshooting

### Cookies Not Working in Production
- Verify `FRONTEND_URL` in Render matches **exactly** (including `https://`)
- Verify `sameSite: 'none'` and `secure: true` are set in production (handled by `getCookieOptions()`)
- Check browser DevTools → Application → Cookies for `accessToken` and `refreshToken`

### CORS Errors
- Verify `FRONTEND_URL` in Render environment variables
- Check Render logs for "Not allowed by CORS" errors
- Ensure no wildcard (`*`) origin with `credentials: true`

### Database Connection Fails
- Use **Session Pooler** URL for `DATABASE_URL` (port 5432)
- Verify Supabase project is not paused
- Check Render logs for Prisma connection errors

### Migrations Fail
- Use **Direct Connection** string for `prisma migrate deploy`
- Ensure no conflicting migration history
- Run `npx prisma migrate status` to check migration state

### File Uploads Lost on Redeploy
- Set `UPLOAD_STORAGE=supabase` on Render
- Configure `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_BUCKET`
- Verify bucket exists and is public (or has correct RLS policies)

---

## 7. Environment Variable Reference

### Render (Backend)
```bash
DATABASE_URL="postgresql://postgres:[PASSWORD]@aws-0-[REGION].pooler.supabase.com:5432/postgres?schema=public"
NODE_ENV="production"
PORT="3001"
JWT_SECRET="[64+ CHAR RANDOM STRING]"
JWT_EXPIRES_IN="15m"
REFRESH_TOKEN_SECRET="[DIFFERENT 64+ CHAR RANDOM STRING]"
REFRESH_TOKEN_EXPIRES_IN="7d"
FRONTEND_URL="https://studylink-orpin.vercel.app"
EMAIL_PROVIDER="brevo"
BREVO_API_KEY="[BREVO API KEY]"
EMAIL_FROM_NAME="StudyLink Support"
EMAIL_FROM_EMAIL="studylink.support.csu@gmail.com"
RESET_TOKEN_TTL_MINUTES=30
# NOTE: SMTP_* vars are for LOCAL development only (Gmail App Password).
# Render blocks outbound SMTP ports 25/465/587 — password reset emails on
# Render MUST go through Brevo (HTTPS API, port 443).
UPLOAD_STORAGE="supabase"
SUPABASE_URL="https://[PROJECT_REF].supabase.co"
SUPABASE_SERVICE_ROLE_KEY="[SERVICE ROLE KEY]"
SUPABASE_BUCKET="profile-photos"
```

### Vercel (Frontend)
```bash
VITE_API_URL="https://your-backend.onrender.com/api"
```

---

## 8. CI/CD Recommendations

### GitHub Actions Example (`.github/workflows/deploy.yml`)
```yaml
name: Deploy
on
  push:
    branches: [main]

jobs:
  backend:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
          cache-dependency-path: studylink-auth/server/package-lock.json
      - run: cd studylink-auth/server && npm ci
      - run: cd studylink-auth/server && npx prisma generate
      - run: cd studylink-auth/server && npx prisma migrate deploy
        env:
          DATABASE_URL: ${{ secrets.DATABASE_URL_DIRECT }}
      # Deploy to Render via API or use Render's auto-deploy

  frontend:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
          cache-dependency-path: studylink-auth/package-lock.json
      - run: cd studylink-auth && npm ci && npm run build
      # Deploy to Vercel via Vercel CLI or GitHub integration
```

---

## 9. Manual Actions Required

After reading this guide, you **must** complete:

1. [ ] **Rotate all secrets** in `server/.env` (they were exposed in working directory)
2. [ ] Create Supabase project and get connection strings
3. [ ] Create Render Web Service with environment variables
4. [ ] Run `prisma migrate deploy` using Direct Connection string
5. [ ] Create Vercel project with `VITE_API_URL`
6. [ ] Configure Supabase Storage bucket `profile-photos`
7. [ ] Set `UPLOAD_STORAGE=supabase` on Render with Supabase credentials
8. [ ] Test login, cookies, and file uploads end-to-end
9. [ ] Verify no `.env` files in git history: `git log --all --full-history -- studylink-auth/server/.env`

---

## 10. Architecture Summary

```
┌─────────────┐     HTTPS      ┌─────────────┐     Pooling      ┌─────────────┐
│   Vercel    │ ◄─────────────► │   Render    │ ◄───────────────► │  Supabase   │
│  (Frontend) │   Cookies +    │  (Backend)  │   Session Pooler  │ (PostgreSQL) │
│             │   API Calls    │             │                   │             │
└─────────────┘                └─────────────┘                   └─────────────┘
       │                              │                               │
       │                              ▼                               │
       │                     ┌─────────────┐                          │
       └────────────────────►│  Supabase   │                          │
                             │  (Storage)  │                          │
                             └─────────────┘                          │
```

**Key Points:**
- Frontend (Vercel) and Backend (Render) are **cross-site** → requires `SameSite=None; Secure` cookies
- Backend uses **Session Pooler** for DB connections (handles Render's ephemeral IPs)
- File uploads go to **Supabase Storage** (persistent, not ephemeral filesystem)
- Migrations use **Direct Connection** (bypasses pooler)