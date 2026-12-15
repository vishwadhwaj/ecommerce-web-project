# Morrow Storefront

A responsive React storefront with an Express API, buyer and admin accounts, email OTP verification, product management, orders, reviews, returns, favourites, and buyer visit reporting.

## Requirements

- Node.js 22.13 or newer (`node:sqlite` is used by the API)
- An SMTP account for registration verification and password-reset emails

## Local setup

1. Create a local `.env` file. Add `ADMIN_EMAIL` and `ADMIN_PASSWORD` (at least 12 characters). Keep `.env` private and do not commit it.
2. For Gmail or Google Workspace, set `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_SECURE=false`, `SMTP_USER` and `SMTP_FROM` to your Google address, and `SMTP_PASS` to a Google App Password. Do not use your normal Google password. Keep SMTP credentials only in `.env`.
3. Install packages and start the app:

   ```powershell
   npm.cmd install
   npm.cmd run dev
   ```

The dev command starts both the API and Vite. Vite opens the storefront in your browser automatically. The API is proxied through the same origin at `/api`.

## Accounts and roles

- New registrations always create buyer accounts. Buyers must verify their email with a six-digit code before signing in.
- The single admin account is created from `ADMIN_EMAIL` and `ADMIN_PASSWORD` on server startup. Admin role is never selectable during public signup.
- Admins can manage products, view registered buyers who visited the storefront, and review return requests.
- Buyers can manage their profile, favourites, orders, reviews, and return requests.

## Deploy free without a payment card

The app can run as a Node.js web app on [Bonto](https://bonto.dev/hosting/nodejs). Its free tier requires no credit card and supports Node.js 22, 24, and 26, HTTPS subdomains, environment variables, and persistent storage. The free tier currently has 75 runtime hours per month, 512 MB RAM per app, and 256 MB storage; apps sleep when idle and pause if the monthly runtime limit is reached. Check [Bonto pricing](https://bonto.dev/pricing) before deploying because free-tier limits can change.

### 1. Create a Bonto Node.js app

Create a free account at [Bonto](https://bonto.dev/), create a Node.js app, and connect or push the `vishwadhwaj/ecommerce-web-project` repository. Set Node.js 22 or newer; the API uses Node's built-in `node:sqlite` module. The `prestart` script builds the Vite frontend whenever Bonto starts the app.

### 2. Set the app environment

Add these values in Bonto's environment settings. Enter secret values directly in the dashboard; never commit them or put them in `VITE_*` variables.

| Variable | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `ADMIN_EMAIL` | The email address for the single admin account |
| `ADMIN_PASSWORD` | A unique password with at least 12 characters |
| `SESSION_SECRET` | A unique random value; generate locally with `node -p "require('node:crypto').randomBytes(48).toString('hex')"` |
| `SMTP_HOST` | `smtp.gmail.com` |
| `SMTP_PORT` | `587` |
| `SMTP_SECURE` | `false` |
| `SMTP_USER` | Your Google Workspace/Gmail address |
| `SMTP_PASS` | A Google App Password |
| `SMTP_FROM` | The sender address, normally the same as `SMTP_USER` |
| `APP_URL` | The exact HTTPS URL Bonto assigns to the storefront (add after the first deploy) |
| `APP_DATA_DIR` | Optional persistent, writable data folder if you want to choose the database location; by default the app uses `data/` beside the server code |

The SQLite database contains user accounts, products, orders, reviews, and returns. Bonto advertises persistent storage across restarts and deploys; keep independent database backups for important data.

### 3. Start the app

Set Bonto's start script to `start`. The `prestart` script runs `npm run build` before `server/index.js` starts, and the server listens on Bonto's `PORT` environment variable.

After the first successful start, copy the assigned HTTPS URL into `APP_URL` and restart the server. This is needed for password-reset links. Open the HTTPS site, register a buyer to check email verification, and sign in with the configured admin account to manage products. SMTP port 587 connectivity should be verified with a test email before relying on signup verification or password reset.

Checkout is a front-end demo. It does not charge cards or send payment details anywhere.
