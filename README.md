# Morrow Storefront

A responsive React storefront with an Express API, buyer and admin accounts, email OTP verification, product management, and a buyer visit report.

## Requirements

- Node.js 22.13 or newer
- An SMTP account for registration verification emails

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
- Admins can create, edit, and delete products, and view verified buyers who have visited the storefront.
- Visit reporting counts authenticated buyer page visits and does not store IP addresses.

## Free internet deployment without a card

This app can run on [Weeny Cloud’s free plan](https://weeny.cloud/free), which does not require a payment card. It supports this React/Vite + Express layout and provides a persistent Linux disk. The app stores SQLite under `WEENY_DATA_DIR` when the host supplies it, so user accounts, products, orders, reviews, and returns survive redeployments.

The free server sleeps after 30 minutes without traffic, so the first visit after idle can be slow. It has 1 GB RAM and a 50 GB monthly outbound allowance, and the free URL includes Weeny branding. Backups are periodic; keep your own database export for important records. This tier is suitable for a demo or hobby storefront rather than a store with an uptime guarantee.

1. Create a free account at [Weeny Cloud](https://weeny.cloud/). Sign in and create a free server with the Weeny CLI:

   ```powershell
   npx --yes weeny-cloud login
   npx --yes weeny-cloud create
   ```

   Complete the browser approval prompted by `login`. The server can be created on the free plan without entering card details.

2. Before the first deploy, add these app environment variables in the Weeny dashboard (or with Weeny's encrypted `weeny env` command): `NODE_ENV=production`, `PORT=3001`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` (at least 12 characters), `SESSION_SECRET`, `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_SECURE=false`, `SMTP_USER`, `SMTP_PASS` (Google App Password), and `SMTP_FROM`. Generate a unique session secret locally with `node -p "require('node:crypto').randomBytes(48).toString('hex')"`. Keep all secret values in Weeny's app environment; do not put them in source code, `.env` uploads, or `VITE_*` variables.

   To use Weeny's encrypted CLI environment, open an SSH session:

   ```powershell
   npx --yes weeny-cloud ssh
   ```

   In the server shell, set non-secret values there, and enter secrets in the dashboard so they are not saved in terminal history:

   ```bash
   weeny env morrow-storefront NODE_ENV=production PORT=3001 SMTP_HOST=smtp.gmail.com SMTP_PORT=587 SMTP_SECURE=false
   exit
   ```

   Add the remaining variables (`ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SESSION_SECRET`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM`) as encrypted values in the app's Environment settings in the Weeny dashboard.

3. From the project folder on your computer, deploy the app:

   ```powershell
   npx --yes weeny-cloud push . morrow-storefront --port 3001 --build "npm ci && npm run build" -- npm start
   ```

   The build runs on the server. If it exceeds the free server’s memory, use Weeny’s documented local-build approach for Vite or deploy after the server is on its smaller free plan.

4. Publish the app over HTTPS:

   ```powershell
   npx --yes weeny-cloud ssh "weeny expose morrow-storefront 3001"
   ```

   Open the HTTPS URL printed by Weeny. Then set `APP_URL` to that exact HTTPS origin in the app's Environment settings so password-reset emails link back to the deployed app.

Checkout remains a front-end demo. It does not charge cards or send payment details anywhere.
