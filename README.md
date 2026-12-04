<<<<<<< HEAD
# KTIMES Collections

The customer-facing storefront is a static HTML, CSS, and JavaScript site in the repository root. The Express API in `backend/` serves the storefront locally and handles catalog, account, and Paystack checkout endpoints.

## Project layout

- `index.html`, `product.html`, `careers.html`, `shipping.html`: storefront pages
- `script.js`, `style.css`, and root asset folders: storefront behavior, styling, images, and video
- `backend/server.js`: Express API and local static-file server
- `backend/products.json`: API product catalog
- `app.py` and `templates/`: separate Flask application
- `KTIMES-ONLINE-STORE/`: separate Next.js admin/order application; it is not the root storefront
- `firebase.json`: existing Firebase Hosting configuration and `/api/**` rewrite to Cloud Run

## Local development

Use Node.js 22 or newer.

```powershell
npm ci
npm start
```

Open `http://localhost:5000`. Alternatively, serve the root folder with VS Code Live Server on port 5500 while running the API on port 5000.

Set local backend configuration in `backend/.env`, based on `backend/.env.example`. Do not commit `.env` or put secret keys in frontend files.
`JWT_SECRET` must be a randomly generated value of at least 32 bytes; the API refuses to start without it.

## Payments

The storefront offers Paystack Mobile Money only. Product prices include the Ghana local transaction processing cost using the previously approved gross-up based on Paystack's published 1.95% local rate; checkout does not add a separate fee. Delivery is paid directly to the courier. The API initializes hosted checkout and verifies the returned transaction against a Firestore pending order before marking it paid. Duplicate webhook deliveries and stale failure notifications cannot downgrade a paid order.

The published rate is documented at [Paystack Ghana pricing](https://paystack.com/gh/pricing). Revisit the catalog prices if Paystack changes its rates or transaction-fee rules.

### Enabling real payments

The Paystack page showing a **TEST** badge is using test credentials; no real customer payment can be collected in that mode. Real checkout requires the merchant's Paystack account to be approved for live payments and its live keys to be configured on the backend:

- Set `PAYSTACK_SECRET_KEY` to the live secret key in Cloud Run Secret Manager (never in frontend JavaScript or Git).
- Set `PAYSTACK_PUBLIC_KEY` to the matching live public key if one is configured.
- Set `NODE_ENV=production`; the API refuses checkout in production when test keys are configured.
- Set `FIREBASE_PROJECT_ID` to the Firebase project and grant the Cloud Run service identity Firestore access. The project currently selected by `.firebaserc` is `ktimes-online-store`; this code does not enable Firestore or change IAM.
- Set `PAYSTACK_CALLBACK_URL` to the HTTPS storefront origin already included in `FRONTEND_ORIGINS`.
- Configure Paystack's webhook URL as `https://<your-storefront-origin>/api/payments/paystack/webhook`. Store the signing secret in `PAYSTACK_WEBHOOK_SECRET` when using Paystack's current signed-webhook format.

After configuration, deploy the backend and confirm `/api/payments/config` reports `mode: "live"` and `ready: true`. Do not share keys in chat. Do not use a real payment merely to check deployment; make a real customer charge only as part of normal checkout with the merchant's authorization.

## Tests

```powershell
npm test
node --check script.js
node --check backend/server.js
```

## Deployment notes

The existing Firebase configuration serves the root storefront and routes `/api/**` to the Cloud Run service `ktimes-api` in `europe-west1`. Vercel does not inherit Firebase Hosting rewrites. A Vercel deployment therefore needs an API rewrite or runtime API base URL pointing to the existing Cloud Run service, plus the correct allowed storefront origins and HTTPS payment callback.

The API still stores customer records, catalog changes, and uploads in local JSON/files; OTPs and rate limits are process-memory only. Payment orders use Firestore, but Firestore must be enabled and Cloud Run's service identity must be granted access before payment checkout is production-ready. Cloud Run's instance filesystem is not durable storage. The repository does not provision infrastructure or change production IAM.

The root storefront references video assets larger than GitHub's 100 MB standard file limit. Git LFS is available locally, but verify that the chosen Vercel deployment workflow can retrieve and serve those assets before relying on LFS. If not, host the videos in an approved object-storage/CDN service.
=======
# ktimes-online-store
best project
>>>>>>> 241ecb67f92f5de988336cff2f12fb624669be50
