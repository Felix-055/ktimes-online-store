# Frontend Deployment — Vercel

This folder (`payment-portal/frontend/`) is the **React (Vite) + Tailwind
CSS** app. It deploys to **Vercel**. The full guide (including backend,
MongoDB, Paystack, and SMTP setup) is in
[`../DEPLOYMENT.md`](../DEPLOYMENT.md) — this file is the frontend-only
quick reference.

## What Vercel runs

| Setting | Value |
|---|---|
| Root Directory | `payment-portal/frontend` |
| Framework Preset | `Vite` |
| Build Command | `npm run build` → `vite build` (see `package.json`) |
| Output Directory | `dist` |
| Config file | [`vercel.json`](vercel.json) (SPA rewrite + security headers) |

## Steps

1. [vercel.com](https://vercel.com) → sign in with GitHub → **Add New →
   Project** → import this repo.
2. Set **Root Directory** to `payment-portal/frontend` (click **Edit**).
3. Add **Environment Variables** (Project → Settings → Environment
   Variables, or during import):

   | Key | Value |
   |-----|-------|
   | `VITE_API_URL` | Your Render backend URL, e.g. `https://ktimes-payment-portal-api.onrender.com` |
   | `VITE_PAYSTACK_PUBLIC_KEY` | `pk_test_…` (or `pk_live_…`) — public key only, never the secret |
   | `VITE_CURRENCY` | `GHS` |

   ⚠️ Vite bakes `VITE_*` variables into the bundle **at build time** —
   after changing them, always **redeploy**.
4. Click **Deploy**, copy the production URL, then set that URL as
   `FRONTEND_URL` on the Render backend (CORS) and redeploy the backend.
5. **Custom domain (optional):** Project → **Settings → Domains → Add** →
   enter your domain → add the DNS records Vercel shows at your DNS
   provider.

## Local development

```bash
cp .env.example .env.local   # set VITE_API_URL + VITE_PAYSTACK_PUBLIC_KEY
npm install
npm run dev                  # http://localhost:5173
npm run build                # production build → dist/
npm run preview              # preview the production build locally
```

## How payments work in the UI

1. 3-step form: details → service → review & pay.
2. **Pay with Paystack** opens the Paystack Inline popup
   (`@paystack/inline-js`, public key from env).
3. On popup success the app `POST`s form + reference to the backend and
   only shows the green success screen after the backend confirms
   verification. If the backend call fails after a successful payment,
   the error screen offers **Retry submission** with the same reference
   (no second charge).
