# Annual Air Quality Recording & Reporting Portal

Field agents and reporters submit PM2.5 / PM10 readings, pay a submission
fee or premium report fee via **Paystack Inline**, and the backend
**verifies the payment server-side**, saves the data to **MongoDB**, and
emails a confirmation to the reporter plus an alert to the admin.

## Architecture

```
Frontend (Vercel)                    Backend (Render)
Next.js App Router + Tailwind   ──▶  Express API
Paystack Inline (public key)         POST /api/submit-air-quality
                                     → verify via Paystack API
                                     → save to MongoDB (DATABASE_URL)
                                     → nodemailer emails
Paystack webhook ─────────────────▶  POST /webhook/paystack (HMAC-signed)
```

| Layer | Choice |
|---|---|
| Frontend | Next.js 15 (App Router) + Tailwind CSS 4, `@paystack/inline-js` |
| Backend | Node.js + Express 4, Mongoose, nodemailer, Zod |
| Database | MongoDB (Atlas) via Mongoose — `DATABASE_URL` |
| Payments | Paystack (verify API + signed webhook) |
| Deploy | Frontend → **Vercel** (`www.yourdomain.com`), Backend → **Render** (`api.yourdomain.com`) |

## File structure

```
air-quality-portal/
├── README.md, DEPLOYMENT.md        ← full guide incl. DNS + final linkage step
├── frontend/                       ← deploy to Vercel (Root Directory)
│   ├── package.json (build: next build), next.config.mjs, postcss.config.mjs
│   ├── .env.example (NEXT_PUBLIC_API_URL, NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY)
│   ├── DEPLOYMENT.md
│   ├── app/ (layout.jsx, page.jsx, globals.css)
│   ├── components/ (AirQualityForm, Field, ReportTypeSelector, StatusMessage)
│   ├── hooks/usePaystack.js, lib/ (config.js, api.js)
│   └── public/favicon.svg
└── backend/                        ← deploy to Render (Root Directory)
    ├── package.json (start: node server.js), server.js, Procfile, render.yaml
    ├── .env.example (PORT, DATABASE_URL, PAYSTACK_SECRET_KEY,
    │                 PAYSTACK_WEBHOOK_SECRET, SMTP_*, FRONTEND_URL)
    ├── DEPLOYMENT.md, test/portal.test.js
    └── src/ config/ models/ routes/ services/ middleware/ utils/
```

## Quick start (local)

```bash
# Backend (terminal 1)
cd air-quality-portal/backend && cp .env.example .env && npm install && npm run dev   # :5000

# Frontend (terminal 2)
cd air-quality-portal/frontend && cp .env.example .env.local && npm install && npm run dev  # :3000

# Backend tests (offline)
cd air-quality-portal/backend && npm test
```

## Payment flow

1. Reporter completes the form (name, email, location/city, date,
   PM2.5, PM10, notes) and picks Standard Submission (GH₵50) or
   Premium Annual Report (GH₵150).
2. Paystack Inline popup opens with the public key + unique reference.
3. On success, the frontend POSTs form + `reference` to
   `POST /api/submit-air-quality` using
   `${process.env.NEXT_PUBLIC_API_URL}/api/submit-air-quality` — so the
   same code switches from `localhost` to `https://api.yourdomain.com`
   after the final linkage step in `DEPLOYMENT.md`.
4. Backend verifies via Paystack, checks amount/currency/email, saves
   to MongoDB, and sends user + admin emails. The signed webhook
   reconciles idempotently as a safety net.

See [`DEPLOYMENT.md`](./DEPLOYMENT.md) for production deployment.
