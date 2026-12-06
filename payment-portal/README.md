# KTIMES — Form Submission & Payment Portal

A complete full-stack web application: users fill in a form, pay via
**Paystack Inline**, and the backend **verifies the payment server-side**,
saves the submission to **MongoDB**, and emails a confirmation to the user
plus a notification to the admin.

## Architecture

```
┌─────────────────────────┐        ┌──────────────────────────────┐
│  Frontend (Vercel)      │        │  Backend (Render)            │
│  React + Vite + Tailwind│ ─────▶ │  Node.js + Express           │
│  Paystack Inline JS     │  POST  │  POST /api/submit-form       │
│  (public key only)      │        │    → verify via Paystack API │
└─────────────────────────┘        │    → save to MongoDB         │
          ▲                        │    → send emails (nodemailer)│
          │                        └──────────────┬───────────────┘
          │                                       │
          │              Paystack webhook         │  POST /webhook/paystack
          └───────────────────────────────────────┘  (HMAC-signed, idempotent)
```

| Layer    | Choice                                              |
|----------|-----------------------------------------------------|
| Frontend | React 19 + Vite + Tailwind CSS 3, `@paystack/inline-js` |
| Backend  | Node.js + Express 4, Mongoose, nodemailer, Zod      |
| Database | MongoDB (Atlas) via Mongoose                        |
| Payments | Paystack (verify API + signed webhook)              |
| Deploy   | Frontend → **Vercel**, Backend → **Render**         |

## File structure

```
payment-portal/
├── README.md                  ← this file
├── DEPLOYMENT.md              ← full click-by-click deploy guide (both apps)
├── frontend/                  ← deploy THIS folder to Vercel
│   ├── package.json           (build: vite build)
│   ├── vite.config.js
│   ├── tailwind.config.js / postcss.config.js
│   ├── vercel.json
│   ├── .env.example           (VITE_API_URL, VITE_PAYSTACK_PUBLIC_KEY)
│   ├── DEPLOYMENT.md
│   └── src/
│       ├── main.jsx, App.jsx, index.css, config.js
│       ├── lib/api.js                 (POST /api/submit-form)
│       ├── hooks/usePaystack.js       (Paystack Inline wrapper)
│       └── components/                (Field, StepIndicator, ServiceSelector, StatusMessage)
└── backend/                   ← deploy THIS folder to Render
    ├── package.json           (start: node server.js)
    ├── server.js              (entry point — CORS, routes, boot)
    ├── Procfile               (web: node server.js)
    ├── render.yaml            (Render Blueprint)
    ├── .env.example           (PORT, MONGODB_URI, PAYSTACK_SECRET_KEY, SMTP_*, FRONTEND_URL, …)
    ├── DEPLOYMENT.md
    ├── test/portal.test.js    (node --test)
    └── src/
        ├── config/            (env, db, prices — single source of truth)
        ├── models/Submission.js
        ├── routes/            (health, submitForm, webhook)
        ├── services/          (paystack, email, submissionService)
        ├── middleware/        (errorHandler)
        └── utils/validate.js  (Zod schema)
```

## Quick start (local)

**Backend** (terminal 1):

```bash
cd payment-portal/backend
cp .env.example .env        # fill in MongoDB, Paystack, SMTP values
npm install
npm run dev                 # http://localhost:5000  →  GET /health
```

**Frontend** (terminal 2):

```bash
cd payment-portal/frontend
cp .env.example .env.local  # set VITE_API_URL + VITE_PAYSTACK_PUBLIC_KEY
npm install
npm run dev                 # http://localhost:5173
```

**Tests** (backend, offline — no keys needed):

```bash
cd payment-portal/backend && npm test
```

## How a payment flows

1. User completes the 3-step form (details → service → review).
2. Frontend opens the **Paystack Inline** popup with the public key and a
   unique reference. Amounts are in **pesewas** (GH₵150.00 = `15000`).
3. On popup success, the frontend `POST`s the form + `reference` to
   `POST /api/submit-form`.
4. Backend calls Paystack's **verify API** with the secret key and checks
   status, amount (against `src/config/prices.js`), currency, and email.
5. Backend saves the submission to MongoDB (`reference` is unique, so
   retries/webhooks never duplicate) and sends **user + admin emails**.
6. Paystack also calls `POST /webhook/paystack` (HMAC-SHA512 signed) as a
   server-to-server safety net; it reconciles idempotently.

## Security notes

- Secret keys live **only** in backend env vars — never in frontend code.
- CORS allows **only** `FRONTEND_URL` origins.
- Webhook signatures are verified against the **raw** request body.
- The backend — not the browser — decides what a valid payment is.

See [`DEPLOYMENT.md`](./DEPLOYMENT.md) for production deployment.
