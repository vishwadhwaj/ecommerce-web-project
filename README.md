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

The app can run on [noconfig](https://noconfig.app/hosting/node). Its free tier needs no credit card and supports Node.js, Express, SQLite, environment variables, and HTTPS project addresses. Free apps have 256 MB of runtime memory, receive 1 GB while installing/building, and sleep after five idle minutes. Check [noconfig's current plan limits](https://noconfig.app/pricing) before deploying.

### 1. Create a Node.js project

Create a free account at [noconfig](https://noconfig.app/) and import `vishwadhwaj/ecommerce-web-project` from GitHub (or import a ZIP). Use Node.js 22 or newer; the API uses Node's built-in `node:sqlite` module. The project `prestart` script builds the Vite frontend whenever the app starts.

### 2. Set project secrets

Add these values in noconfig's Secrets panel. Enter secret values there; never commit them or put them in `VITE_*` variables.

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
| `APP_URL` | The exact HTTPS URL noconfig assigns to the storefront (add after the first deploy) |
| `APP_DATA_DIR` | `.data` so SQLite is stored in noconfig's persistent data folder |

The SQLite database contains user accounts, products, orders, reviews, and returns. noconfig documents `.data/` for SQLite and says that it survives restarts and sleep. Keep independent backups, and confirm database contents survive a code update before relying on the deployment for important buyer records.

### 3. Start the app

Set the runtime start command to `npm start`. The `prestart` script runs `npm run build` before `server/index.js` starts; the server listens on noconfig's `PORT` environment variable. After the first successful start, set `APP_URL` to the assigned HTTPS address and restart the app. Test buyer registration email delivery before relying on OTP verification or password resets; SMTP port 587 availability depends on the host's network policy.

Free apps sleep after five minutes without visitors and wake on the next visit, so the first request after inactivity may be slower.

Checkout is a front-end demo. It does not charge cards or send payment details anywhere.
