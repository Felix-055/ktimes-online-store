# Backend Deployment — Render (`api.yourdomain.com`)

This folder (`air-quality-portal/backend/`) is the **Express API**. The
full guide — MongoDB, Paystack, SMTP, custom-domain DNS, and the final
linkage step — is in [`../DEPLOYMENT.md`](../DEPLOYMENT.md). This file
is the backend-only quick reference.

## What Render runs

| Setting | Value |
|---|---|
| Root Directory | `air-quality-portal/backend` |
| Build Command | `npm install` |
| Start Command | `npm start` → `node server.js` (`Procfile`: `web: node server.js`) |
| Health check | `GET /health` |
| Custom domain | `api.yourdomain.com` (Settings → Custom Domains → CNAME at registrar) |

## Steps

1. [dashboard.render.com](https://dashboard.render.com) → **New → Web
   Service** → connect this GitHub repo.
2. Root Directory `air-quality-portal/backend`, build/start as above →
   **Create Web Service**.
3. **Environment** → add all variables from [`.env.example`](.env.example):
   `PORT`, `NODE_ENV=production`, `DATABASE_URL`, `PAYSTACK_SECRET_KEY`,
   `PAYSTACK_PUBLIC_KEY`, `PAYSTACK_WEBHOOK_SECRET`, `FRONTEND_URL`
   (`https://www.yourdomain.com`), `ADMIN_EMAIL`, `SMTP_HOST`,
   `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`.
4. Verify `https://api.yourdomain.com/health` → `"db":"connected"`.
5. Paystack → **Settings → Webhooks** → endpoint
   `https://api.yourdomain.com/webhook/paystack`, event
   `charge.success`.

> Or import [`render.yaml`](render.yaml) via **New → Blueprint**.

## Local development

```bash
cp .env.example .env && npm install && npm run dev   # http://localhost:5000
npm test                                             # offline unit tests
```

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | Liveness + DB status |
| `POST` | `/api/submit-air-quality` | Verify Paystack payment → save to MongoDB → send emails |
| `POST` | `/webhook/paystack` | Paystack server-to-server events (HMAC-verified, idempotent) |
