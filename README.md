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

## Payments

The storefront offers Paystack Mobile Money only. The API initializes hosted checkout and verifies the returned transaction server-side. Configure `PAYSTACK_SECRET_KEY` only on the backend; use Google Cloud Secret Manager for production Cloud Run. Never use a test key for live payments.

## Tests

```powershell
npm test
node --check script.js
node --check backend/server.js
```

## Deployment notes

The existing Firebase configuration serves the root storefront and routes `/api/**` to the Cloud Run service `ktimes-api` in `europe-west1`. Vercel does not inherit Firebase Hosting rewrites. A Vercel deployment therefore needs an API rewrite or runtime API base URL pointing to the existing Cloud Run service, plus the correct allowed storefront origins and HTTPS payment callback.

The root storefront references video assets larger than GitHub's 100 MB standard file limit. Git LFS is available locally, but verify that the chosen Vercel deployment workflow can retrieve and serve those assets before relying on LFS. If not, host the videos in an approved object-storage/CDN service.
