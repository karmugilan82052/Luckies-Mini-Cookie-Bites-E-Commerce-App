# Luckies Mini Cookie Bites — E-Commerce Platform

**Tagline:** Tiny Bites, Big Happiness!  
**Stack:** SvelteKit · Svelte 5 · Tailwind CSS · TypeScript · Firebase (Auth, Firestore, Storage) · Razorpay · WhatsApp Ordering

---

## 1. Environment Configuration

Copy `.env.example` to `.env` and fill in your Firebase and Razorpay credentials:

```bash
cp .env.example .env
```

Required variables:
- `PUBLIC_SITE_URL` — Production URL (e.g. `https://luckiesminicookies.in`)
- `PUBLIC_FIREBASE_*` — Web app config from Firebase Console → Project Settings
- `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` — Service Account JSON from Firebase Console → Project Settings → Service Accounts
- `ADMIN_EMAILS` — Comma-separated email(s) automatically granted `admin: true` custom claim on sign-in
- `PUBLIC_RAZORPAY_KEY_ID`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` — Razorpay API keys (`rzp_test_...` during testing)
- `RAZORPAY_WEBHOOK_SECRET` — Secret configured in Razorpay Dashboard → Webhooks

> Never expose `FIREBASE_PRIVATE_KEY`, `RAZORPAY_KEY_SECRET`, or `RAZORPAY_WEBHOOK_SECRET` with a `PUBLIC_` prefix.

---

## 2. Firebase Setup Steps

1. Create a Firebase project in the [Firebase Console](https://console.firebase.google.com/).
2. Enable **Authentication** → Sign-in method → **Email/Password**.
3. Create **Cloud Firestore** database (Production mode).
4. Enable **Firebase Storage** for product & banner photographs.
5. Deploy Firestore & Storage security rules and indexes:
   ```bash
   npx firebase-tools login
   npx firebase-tools use <your-project-id>
   npx firebase-tools deploy --only firestore:rules,firestore:indexes,storage
   ```
6. Register an account with an email listed in `ADMIN_EMAILS`, sign in at `/admin`, and click **Initialize Catalogue in Firestore** on the Overview dashboard to populate the initial flavours, pack sizes, dips, gift boxes, and store settings.
7. Upload your real product photographs directly in `/admin/products` and store/delivery policies in `/admin/marketing`.

---

## 3. Razorpay Setup (Test & Live Modes)

1. Generate **Test Mode** keys in Razorpay Dashboard → Account & Settings → API Keys.
2. Add a Webhook pointing to `https://<your-domain>/api/payments/razorpay/webhook` subscribing to:
   - `payment.captured`
   - `order.paid`
   - `payment.failed`
   - `refund.created`
   - `refund.processed`
3. Store the webhook secret in `RAZORPAY_WEBHOOK_SECRET`.

---

## 4. Local Development & Testing

```bash
npm install
npm run dev
```

Type-check and run unit/security tests:
```bash
npm run check
npm test
npm run build
```

---

## 5. Permanent Hosting Setup (Render / Railway / Node Docker)

Because this application uses secure server-side endpoints (`firebase-admin`, Razorpay order creation, HMAC signature verification, and webhooks), deploy using a Node-capable SvelteKit runtime (`@sveltejs/adapter-node` and `server-start.mjs` are already configured):

### Option A — Render (Free Permanent URL, e.g. `https://luckies-mini-cookie-bites.onrender.com`)
1. Push this repository to GitHub (`.gitignore` excludes `.env` and Firebase service-account JSONs).
2. In [Render](https://dashboard.render.com/), click **New → Blueprint** (or **Web Service**) and connect your GitHub repo (`render.yaml` is already included):
   - **Build Command:** `npm ci && npm run build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
3. Add all environment variables from `.env.example` in the Render **Environment** tab (and set `PUBLIC_SITE_URL` to your `https://<your-app>.onrender.com` URL).
4. In Firebase Console → **Authentication → Settings → Authorized domains**, add `<your-app>.onrender.com`.

### Option B — Railway (`https://<your-app>.up.railway.app`)
1. Push this repository to GitHub (or deploy directly with `railway up`).
2. `railway.json` automatically configures `npm ci && npm run build`, `npm start`, and `/api/health`.
3. Paste the variables from `.env.example` into Railway **Variables** (setting `PUBLIC_SITE_URL` to your Railway domain) and add the domain to Firebase Auth **Authorized domains**.

### Option C — Any Node 22+ VPS or Container Host (`Dockerfile`)
- Build & run with Docker:
  ```bash
  docker build -t luckies-store .
  docker run -p 3000:3000 --env-file .env luckies-store
  ```
- Or run directly on Node 22+:
  ```bash
  npm ci && npm run build
  PORT=3000 npm start
  ```
