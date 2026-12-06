# Backend Deployment — Render

This folder (`payment-portal/backend/`) is the **Node.js + Express API**.
It deploys to **Render** as a Web Service. The full guide (including
MongoDB Atlas, Paystack, and SMTP setup) is in
[`../DEPLOYMENT.md`](../DEPLOYMENT.md) — this file is the backend-only
quick reference.

## What Render runs

| Setting | Value |
|---|---|
| Root Directory | `payment-portal/backend` |
| Build Command | `npm install` |
| Start Command | `npm start` → `node server.js` (see `Procfile`: `web: node server.js`) |
| Health check | `GET /health` |
| Node version | ≥ 18 (see `engines` in `package.json`) |

## Steps

1. [dashboard.render.com](https://dashboard.render.com) → **New → Web
   Service** → connect this GitHub repo.
2. Set **Root Directory** to `payment-portal/backend`, build/start
   commands as above, then **Create Web Service**.
3. **Environment** tab → add all variables from [`.env.example`](.env.example):
   `PORT`, `NODE_ENV=production`, `MONGODB_URI`, `PAYSTACK_SECRET_KEY`,
   `PAYSTACK_PUBLIC_KEY`, `FRONTEND_URL` (your Vercel URL),
   `ADMIN_EMAIL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`,
   `SMTP_PASS`, `SMTP_FROM`.
4. Wait for **Live**, then verify `https://<your-service>.onrender.com/health`
   returns `"db":"connected"`.
5. In Paystack Dashboard → **Settings → Webhooks**, set the endpoint to
   `https://<your-service>.onrender.com/webhook/paystack` with the
   `charge.success` event.

> Or import [`render.yaml`](render.yaml) via **New → Blueprint** — it
> contains the same configuration. Variables marked `sync: false` must
> still be entered in the dashboard.

## Local development

```bash
cp .env.example .env   # fill in real values
npm install
npm run dev            # http://localhost:5000
npm test               # offline unit tests (webhook HMAC + validation)
```

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | Liveness + DB status (Render health check) |
| `POST` | `/api/submit-form` | Verify Paystack payment → save to MongoDB → send emails |
| `POST` | `/webhook/paystack` | Paystack server-to-server events (HMAC-verified, idempotent) |
