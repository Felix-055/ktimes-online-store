# Deployment Guide — Annual Air Quality Recording & Reporting Portal

Deploy the **backend to Render** (`api.yourdomain.com`) and the
**frontend to Vercel** (`www.yourdomain.com`), both from this GitHub
repository. Follow the steps in order — backend first, because the
frontend needs the backend URL.

> **Monorepo layout:** the apps live in `air-quality-portal/frontend/`
> (Next.js) and `air-quality-portal/backend/` (Express) in this repo.
> When you create each service, set its **Root Directory** as shown
> below. If you later split them into two GitHub repos, the root
> directory becomes `/` and everything else stays the same.

---

## 0. Prerequisites (one-time setup)

### 0.1 GitHub
Push this repo to GitHub and note its URL, e.g.
`https://github.com/<you>/ktimes-online-store`.

### 0.2 Paystack account
1. [dashboard.paystack.com](https://dashboard.paystack.com) → sign in.
2. **Settings → API Keys** → copy the **Test Public Key** (`pk_test_…`)
   and **Test Secret Key** (`sk_test_…`). For production use the
   **Live** tab (`pk_live_…` / `sk_live_…`). ⚠️ The secret key is
   backend-only.
3. **Settings → Webhooks** → note the webhook signing secret if your
   account shows one; otherwise leave `PAYSTACK_WEBHOOK_SECRET` blank
   on Render and the server falls back to the secret key.

### 0.3 MongoDB Atlas (free tier)
1. [mongodb.com/atlas](https://www.mongodb.com/atlas) → **Build a
   Database** → free **M0** cluster (e.g. `air-quality-portal`).
2. **Database Access → Add New User** → username/password → role
   **Read and write to any database**.
3. **Network Access → Add IP Address → Allow Access from Anywhere**
   (`0.0.0.0/0`) — required for Render.
4. **Clusters → Connect → Drivers → Node.js** → copy the string and
   replace `<username>` / `<password>`:
   `mongodb+srv://<username>:<password>@<cluster>.mongodb.net/air-quality-portal?retryWrites=true&w=majority`
   → this becomes `DATABASE_URL`.

### 0.4 SMTP / email (Gmail example)
1. Google Account → **Security → 2-Step Verification → On**.
2. **Security → App passwords → Create** → `Air Quality Portal` →
   copy the 16-character password → use as `SMTP_PASS`.
3. `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_SECURE=false`,
   `SMTP_USER=<your Gmail address>`.

### 0.5 Your domain
You need a domain you control (e.g. `yourdomain.com`) at any registrar
(Cloudflare, GoDaddy, Namecheap…). Replace every `yourdomain.com`
below with your real domain.

---

## 1. Deploy the backend to Render

1. [dashboard.render.com](https://dashboard.render.com) → sign in.
2. **New → Web Service** → **Build and deploy from a Git repository**
   → connect GitHub → select this repo → **Allow**.
3. Fill in:
   - **Name:** `air-quality-portal-api`
   - **Region:** closest to your users (e.g. Frankfurt / Ireland / Ohio)
   - **Branch:** `main` (or your working branch)
   - **Root Directory:** `air-quality-portal/backend` ← important!
   - **Runtime:** `Node`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start` (runs `node server.js` via the `Procfile`)
4. **Advanced → Add Environment Variables** — add every variable from
   `backend/.env.example`:

   | Key | Value |
   |-----|-------|
   | `NODE_ENV` | `production` |
   | `PORT` | `10000` |
   | `DATABASE_URL` | your Atlas string from §0.3 |
   | `PAYSTACK_SECRET_KEY` | `sk_test_…` (or `sk_live_…`) |
   | `PAYSTACK_PUBLIC_KEY` | `pk_test_…` (or `pk_live_…`) |
   | `PAYSTACK_WEBHOOK_SECRET` | webhook secret from §0.2, or leave blank |
   | `FRONTEND_URL` | `http://localhost:3000` for now → replace with `https://www.yourdomain.com` in §4 |
   | `ADMIN_EMAIL` | inbox for admin alert emails |
   | `SMTP_HOST` | `smtp.gmail.com` |
   | `SMTP_PORT` | `587` |
   | `SMTP_SECURE` | `false` |
   | `SMTP_USER` | your Gmail address |
   | `SMTP_PASS` | your 16-char App Password |
   | `SMTP_FROM` | e.g. `Air Quality Portal <you@gmail.com>` |

5. **Create Web Service** → wait for **Live** → copy the URL, e.g.
   `https://air-quality-portal-api.onrender.com`.
6. Verify: open `https://<your-render-url>/health` → expect
   `{"success":true,"status":"ok","db":"connected",…}`.
   (Free-tier Render sleeps after inactivity; first request may take
   ~30–60s to wake.)

   *Alternative:* import `backend/render.yaml` via **New → Blueprint**.

---

## 2. Deploy the frontend to Vercel

1. [vercel.com](https://vercel.com) → sign in with GitHub.
2. **Add New → Project** → select this repo → **Import**.
3. Fill in:
   - **Project Name:** `air-quality-portal`
   - **Framework Preset:** `Next.js` (auto-detected)
   - **Root Directory:** click **Edit** → select `air-quality-portal/frontend`
   - **Build Command:** `npm run build` (auto-filled from `package.json`)
   - **Output Directory:** leave default for Next.js
4. Expand **Environment Variables** and add:

   | Key | Value |
   |-----|-------|
   | `NEXT_PUBLIC_API_URL` | your Render URL from §1 step 5, e.g. `https://air-quality-portal-api.onrender.com` |
   | `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` | `pk_test_…` (must match the backend key pair) |
   | `NEXT_PUBLIC_CURRENCY` | `GHS` |

5. **Deploy** → copy the production URL, e.g.
   `https://air-quality-portal.vercel.app`.
6. Go back to **Render → Environment** → set `FRONTEND_URL` to that
   Vercel URL → **Save Changes** (Render redeploys; CORS only allows
   this origin).
7. Open the Vercel URL — the Air Quality form should load.

---

## 3. Custom domains + DNS records

### 3.1 Frontend — `www.yourdomain.com` on Vercel
1. Vercel → your project → **Settings → Domains → Add** → enter
   `www.yourdomain.com` → **Add**.
2. Vercel shows the DNS records you must add at your registrar.
   Typical records (use the exact values Vercel shows you):

   | Type | Host/Name | Value | Notes |
   |------|-----------|-------|-------|
   | `CNAME` | `www` | `cname.vercel-dns.com` | Points `www` to Vercel |
   | `A` | `@` (apex) | `76.76.21.21` | Only if you also want the bare `yourdomain.com` → redirect to `www` (Vercel shows this as a redirect) |

3. At your registrar (e.g. Cloudflare → **DNS → Records → Add record**,
   or GoDaddy/Namecheap equivalent), add the record(s) above exactly.
   Wait for Vercel to show **Valid** (usually minutes, up to 24h worst case).

### 3.2 Backend — `api.yourdomain.com` on Render
1. Render → your API service → **Settings → Custom Domains → Add
   Custom Domain** → enter `api.yourdomain.com` → **Add**.
2. Render shows a CNAME target, e.g.
   `air-quality-portal-api.onrender.com`. At your registrar add:

   | Type | Host/Name | Value | Notes |
   |------|-----------|-------|-------|
   | `CNAME` | `api` | `air-quality-portal-api.onrender.com` | Use the exact target Render displays |

3. Wait for Render to show the domain as **verified / active**.

> **Registrar quick reference:** Cloudflare: DNS → Add record → Type
> `CNAME`, Name `www` / `api`, Target as above, Proxy **DNS only**
> (grey cloud) for Vercel/Render targets. GoDaddy/Namecheap: DNS
> Settings → Add New Record → CNAME → Host `www` / `api` → Value as
> above. Never add both a CNAME and an A record for the same host.

---

## 4. ⭐ The Final Linkage Step (do this last!)

Now that both custom domains are live, point the frontend at the
production API and lock CORS to the production frontend:

1. **Vercel → your project → Settings → Environment Variables.**
2. Find `NEXT_PUBLIC_API_URL` → click **Edit** → change the value to:
   ```
   https://api.yourdomain.com
   ```
   (replace `yourdomain.com` with your real domain; no trailing slash)
3. Click **Save**. ⚠️ `NEXT_PUBLIC_*` variables are baked in at
   **build time** — saving alone does nothing until you redeploy.
4. **Deployments → ⋯ (three dots) on the latest deployment → Redeploy**
   → confirm. Wait for the new deployment to be **Ready**.
5. **Render → your API service → Environment** → edit `FRONTEND_URL` to:
   ```
   https://www.yourdomain.com
   ```
   → **Save Changes** (Render redeploys automatically). CORS now
   strictly allows only your custom frontend domain.
6. **Paystack Dashboard → Settings → Webhooks** → edit/create the
   endpoint URL to:
   ```
   https://api.yourdomain.com/webhook/paystack
   ```
   with the `charge.success` event ticked.
7. Open `https://www.yourdomain.com` → submit a test reading → the
   browser now calls `https://api.yourdomain.com/api/submit-air-quality`
   (check DevTools → Network to confirm), and the payment verifies
   against the production API.

**Going live with real money:** switch Paystack to Live keys —
update `PAYSTACK_SECRET_KEY` / `PAYSTACK_PUBLIC_KEY` on Render and
`NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` on Vercel, then redeploy both.

---

## 5. Test end-to-end (test mode)

1. Open your frontend URL → fill Reporter Name, Email, Location/City,
   Date, PM2.5, PM10, Notes → choose a report type → **Pay … with
   Paystack**.
2. Paystack popup → test card `4084 0840 8408 4081`, any future
   expiry/CVV.
3. Expected: **Submission confirmed** screen with a reference.
4. Check: user inbox confirmation email; `ADMIN_EMAIL` alert email;
   MongoDB Atlas → `air-quality-portal.airqualitysubmissions` has one
   `status: "paid"` document; Render logs show
   `✅ [email] Confirmation sent`.

---

## 6. Troubleshooting

| Symptom | Fix |
|---|---|
| `/health` → `db: "disconnected"` | `DATABASE_URL` wrong or Atlas Network Access ≠ `0.0.0.0/0`. |
| "Payments are not configured" | `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` missing on Vercel → add + redeploy. |
| CORS error in console | `FRONTEND_URL` on Render ≠ exact frontend URL (no trailing slash). |
| Frontend still calls localhost after §4 | You edited the variable but didn't **Redeploy** — `NEXT_PUBLIC_*` needs a rebuild. |
| "Amount does not match…" | Price maps out of sync: `frontend/lib/config.js` vs `backend/src/config/prices.js`. |
| Webhook 401 in logs | `PAYSTACK_WEBHOOK_SECRET` / secret key mismatch with the Paystack account owning the webhook. |
| No emails | Gmail `SMTP_PASS` must be an **App Password**; check Render logs for `[email]` errors. |
| Domain shows "Invalid Configuration" | DNS record typo or still propagating — re-check §3 tables; wait, then click **Refresh**. |

## 7. Security checklist

- [ ] `.env` / `.env.local` never committed (`.gitignore` covers them).
- [ ] Secret key exists only on Render (backend).
- [ ] `FRONTEND_URL` contains only `https://www.yourdomain.com`.
- [ ] Rotate any key that was ever shared or committed.
