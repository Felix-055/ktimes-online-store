# Deployment Guide — KTIMES Form & Payment Portal

Deploy the **backend to Render** and the **frontend to Vercel**, both from
this GitHub repository. Follow the steps in order — the backend goes first
because the frontend needs the backend URL.

> **Monorepo layout:** the two apps live in `payment-portal/frontend/` and
> `payment-portal/backend/` in this repo. When you create each service,
> set its **Root Directory** as shown below. If you later split them into
> two separate GitHub repos, the root directory becomes `/` and everything
> else in this guide stays the same.

---

## 0. Prerequisites (one-time setup)

### 0.1 GitHub
1. Push this repo to GitHub (see §5 if you haven't yet).
2. Note your repo URL, e.g. `https://github.com/<you>/ktimes-online-store`.

### 0.2 Paystack account
1. Go to [dashboard.paystack.com](https://dashboard.paystack.com) and create
   / log in to your account.
2. Click **Settings → API Keys** (left sidebar).
3. Copy the **Test Public Key** (`pk_test_…`) and **Test Secret Key**
   (`sk_test_…`). For production, switch to the **Live** tab and copy the
   `pk_live_…` / `sk_live_…` keys. ⚠️ The secret key is backend-only.

### 0.3 MongoDB Atlas (free tier)
1. Go to [mongodb.com/atlas](https://www.mongodb.com/atlas) → **Build a
   Database** → create a free **M0** cluster (name it anything, e.g.
   `ktimes-portal`).
2. **Database Access → Add New User** → create a username/password
   (store them safely) → role **Read and write to any database**.
3. **Network Access → Add IP Address → Allow Access from Anywhere**
   (`0.0.0.0/0`) — required for Render, which has no fixed IP.
4. **Clusters → Connect → Drivers → Node.js** → copy the connection
   string and replace `<username>` / `<password>`:
   `mongodb+srv://<username>:<password>@<cluster>.mongodb.net/ktimes-portal?retryWrites=true&w=majority`

### 0.4 SMTP / email (Gmail example)
1. Use a Gmail account you control. Turn on **2-Step Verification**:
   Google Account → **Security → 2-Step Verification → On**.
2. **Security → App passwords → Create** → name it `KTIMES Portal` →
   copy the 16-character password. Use **this** as `SMTP_PASS` (not your
   normal Gmail password).
3. `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_SECURE=false`,
   `SMTP_USER=<your Gmail address>`.

---

## 1. Deploy the backend to Render

1. Go to [dashboard.render.com](https://dashboard.render.com) → sign in /
   create an account.
2. Click **New → Web Service**.
3. Click **Build and deploy from a Git repository** → connect your GitHub
   account → select this repo → click **Allow**.
4. Fill in:
   - **Name:** `ktimes-payment-portal-api` (any name; this becomes part of
     your URL)
   - **Region:** choose the one closest to your users (e.g. Frankfurt /
     Ireland / Ohio).
   - **Branch:** `main` (or your working branch).
   - **Root Directory:** `payment-portal/backend` ← important!
   - **Runtime:** `Node`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
5. Click **Advanced → Add Environment Variables** and add every variable
   from `backend/.env.example`:

   | Key | Value |
   |-----|-------|
   | `NODE_ENV` | `production` |
   | `PORT` | `10000` (Render sets this automatically; set it anyway) |
   | `MONGODB_URI` | your Atlas string from §0.3 |
   | `PAYSTACK_SECRET_KEY` | `sk_test_…` (or `sk_live_…`) |
   | `PAYSTACK_PUBLIC_KEY` | `pk_test_…` (or `pk_live_…`) |
   | `FRONTEND_URL` | `http://localhost:5173` for now — you will replace it with the Vercel URL in §2 step 6 |
   | `ADMIN_EMAIL` | the inbox that gets submission notifications |
   | `SMTP_HOST` | `smtp.gmail.com` |
   | `SMTP_PORT` | `587` |
   | `SMTP_SECURE` | `false` |
   | `SMTP_USER` | your Gmail address |
   | `SMTP_PASS` | your 16-char App Password |
   | `SMTP_FROM` | e.g. `KTIMES Portal <you@gmail.com>` |

6. Click **Create Web Service**. Render installs dependencies and starts
   the API (the `Procfile` / `npm start` script runs `node server.js`).
7. When it shows **Live**, copy your API URL, e.g.
   `https://ktimes-payment-portal-api.onrender.com`.
8. Verify: open `https://<your-api-url>/health` in your browser — you
   should see `{"success":true,"status":"ok","db":"connected",…}`.
   > Free-tier Render services sleep after inactivity; the first request
   > after a sleep can take ~30–60s to wake. That is normal.

   *Alternative:* import `backend/render.yaml` via
   **New → Blueprint** — it pre-fills the same settings.

---

## 2. Deploy the frontend to Vercel

1. Go to [vercel.com](https://vercel.com) → sign in with GitHub.
2. Click **Add New → Project** → select this repo → **Import**.
3. Fill in:
   - **Project Name:** `ktimes-payment-portal` (any name)
   - **Framework Preset:** `Vite`
   - **Root Directory:** click **Edit** → select `payment-portal/frontend`
   - **Build Command:** `npm run build` (auto-filled from `package.json`)
   - **Output Directory:** `dist` (auto-filled)
4. Expand **Environment Variables** and add:

   | Key | Value |
   |-----|-------|
   | `VITE_API_URL` | your Render URL from §1 step 7, e.g. `https://ktimes-payment-portal-api.onrender.com` |
   | `VITE_PAYSTACK_PUBLIC_KEY` | `pk_test_…` (must match the backend key pair) |
   | `VITE_CURRENCY` | `GHS` |

5. Click **Deploy**. When it finishes, copy your frontend URL, e.g.
   `https://ktimes-payment-portal.vercel.app`.
6. **Go back to Render** → your API service → **Environment** → edit
   `FRONTEND_URL` to the Vercel URL from step 5 → **Save Changes**.
   Render redeploys automatically. (CORS only allows this origin.)
7. Open the Vercel URL in your browser — the form should load.

---

## 3. Register the Paystack webhook

1. Paystack Dashboard → **Settings → Webhooks** → **Add Endpoint**.
2. **Endpoint URL:** `https://<your-render-url>/webhook/paystack`
   (exactly — no trailing slash).
3. **Events:** tick **charge.success** (leave others unticked unless you
   need them).
4. Click **Create**. Paystack sends a test event — check Render's
   **Logs** for `Ignoring event` / signature messages. A `401 Invalid
   webhook signature` in the logs means the secret key on Render doesn't
   match the Paystack account you're testing with.

---

## 4. Test end-to-end (test mode)

1. Open your Vercel URL, fill in the form, choose a service, click
   **Pay … with Paystack**.
2. In the Paystack popup use a test card, e.g. `4084 0840 8408 4081`,
   any future expiry, any CVV — or test Mobile Money per Paystack's
   test-mode docs.
3. Expected: popup closes → "Verifying payment…" → green
   **Payment confirmed** screen with a reference.
4. Check: user inbox got a confirmation email; `ADMIN_EMAIL` inbox got
   the admin notification; MongoDB Atlas → **Browse Collections** →
   `ktimes-portal.submissions` has one document with `status: "paid"`.
5. Check Render **Logs** for `✅ [email] Confirmation sent`.

**Going live:** in Paystack, switch to Live keys; update
`PAYSTACK_SECRET_KEY` / `PAYSTACK_PUBLIC_KEY` on Render and
`VITE_PAYSTACK_PUBLIC_KEY` on Vercel; redeploy both. Never test live
mode with a real card unless you intend a real charge.

---

## 5. Custom domains (optional)

**Frontend (Vercel):** Project → **Settings → Domains → Add** → enter
e.g. `pay.ktimescollections.com` → Vercel shows DNS records → add them
at your DNS provider (Cloudflare/GoDaddy/etc.) → wait for verification
(usually minutes).

**Backend (Render):** Service → **Settings → Custom Domains → Add Custom
Domain** → enter e.g. `api.pay.ktimescollections.com` → add the CNAME
record Render shows at your DNS provider. Then update `VITE_API_URL` on
Vercel to the new API domain and redeploy the frontend.

---

## 6. Troubleshooting

| Symptom | Likely cause & fix |
|---|---|
| `GET /health` → `db: "disconnected"` | `MONGODB_URI` wrong, or Atlas Network Access doesn't allow `0.0.0.0/0`. Fix in Atlas, then redeploy on Render. |
| Frontend shows "Payments are not configured" | `VITE_PAYSTACK_PUBLIC_KEY` missing on Vercel. Add it and redeploy (Vite bakes env vars at build time). |
| CORS error in browser console | `FRONTEND_URL` on Render doesn't exactly match the Vercel URL (no trailing slash). Update and redeploy the API. |
| "Payment amount does not match…" | Frontend/backend price maps out of sync — compare `frontend/src/config.js` with `backend/src/config/prices.js`. |
| Paystack popup says invalid key | Public key on Vercel doesn't belong to the same account/mode as the secret key on Render. Use matching test or live pairs. |
| No emails, but payment confirmed | SMTP values wrong — for Gmail, `SMTP_PASS` must be an **App Password**. Check Render logs for `[email]` errors. |
| Webhook 401 in logs | `PAYSTACK_SECRET_KEY` on Render doesn't match the Paystack account that owns the webhook endpoint. |
| API slow on first load | Render free tier sleeps. Upgrade the instance or accept the ~30s wake-up. |

---

## 7. Security checklist

- [ ] `.env` / `.env.local` files are **not** committed (`.gitignore` covers them).
- [ ] Secret key exists only on Render (backend), never in frontend code.
- [ ] `FRONTEND_URL` contains only your real frontend domain(s).
- [ ] Rotate keys immediately if any key is ever shared or committed.
- [ ] Atlas user has least-privilege role; DB is not publicly exposed
      beyond the `0.0.0.0/0` network rule Render requires.
