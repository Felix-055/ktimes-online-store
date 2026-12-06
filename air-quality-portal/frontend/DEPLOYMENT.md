# Frontend Deployment — Vercel (`www.yourdomain.com`)

This folder (`air-quality-portal/frontend/`) is the **Next.js (App
Router) + Tailwind CSS** app. The full guide — backend, DNS records,
and the final linkage step — is in
[`../DEPLOYMENT.md`](../DEPLOYMENT.md). This file is the frontend-only
quick reference.

## What Vercel runs

| Setting | Value |
|---|---|
| Root Directory | `air-quality-portal/frontend` |
| Framework Preset | `Next.js` |
| Build Command | `npm run build` → `next build` (see `package.json`) |
| Custom domain | `www.yourdomain.com` (Settings → Domains → CNAME at registrar) |

## Steps

1. [vercel.com](https://vercel.com) → **Add New → Project** → import
   this repo.
2. Root Directory `air-quality-portal/frontend` (click **Edit**).
3. **Environment Variables:**

   | Key | Value |
   |-----|-------|
   | `NEXT_PUBLIC_API_URL` | `https://api.yourdomain.com` (after §4 linkage; use the Render URL before that) |
   | `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` | `pk_test_…` / `pk_live_…` (public key only) |
   | `NEXT_PUBLIC_CURRENCY` | `GHS` |

   ⚠️ `NEXT_PUBLIC_*` vars are baked in **at build time** — after
   changing them, **Redeploy** (Deployments → ⋯ → Redeploy).
4. **Deploy**, add the custom domain (Settings → Domains →
   `www.yourdomain.com`), then set `FRONTEND_URL=https://www.yourdomain.com`
   on Render.

## Local development

```bash
cp .env.example .env.local   # NEXT_PUBLIC_API_URL=http://localhost:5000
npm install
npm run dev                  # http://localhost:3000
npm run build                # production build
```

## How the API URL switches environments

`lib/api.js` calls
`` `${process.env.NEXT_PUBLIC_API_URL}/api/submit-air-quality` `` —
locally that is `http://localhost:5000/...`; after the final linkage
step (Vercel → Settings → Environment Variables →
`NEXT_PUBLIC_API_URL=https://api.yourdomain.com` → Redeploy) it
becomes `https://api.yourdomain.com/...` with no code change.
