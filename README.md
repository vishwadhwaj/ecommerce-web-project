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

The app can run as a Node.js web app on [HOKAS's free hosting](https://hokas.net/free-nodejs-hosting). HOKAS currently advertises a free server with a subdomain and GitHub deploy, with 0.3 vCPU, 256 MB RAM, and 512 MB disk. Free server time needs periodic human verification, so availability is not guaranteed around the clock. This is best for a demo or hobby store. Check HOKAS's current plan and terms before creating an account.

### 1. Create a HOKAS Node.js server

Sign up at [HOKAS](https://hokas.net/), select a **Node.js** server and the **Free** plan, and connect `vishwadhwaj/ecommerce-web-project` from GitHub. Use Node.js 22.13 or newer; the API depends on the built-in `node:sqlite` module. The GitHub repository must contain the deployment commits from this project.

### 2. Set the server environment

Add these values in the server's environment settings. Enter secret values directly in the dashboard; never commit them or put them in `VITE_*` variables.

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
| `APP_URL` | The exact HTTPS URL HOKAS assigns to the storefront (add after the first deploy) |
| `APP_DATA_DIR` | Optional persistent, writable data folder if the host's project folder is not persistent; by default the app uses `data/` beside the server code |

Keep the SQLite database in persistent storage and make backups through the host's file manager. The database contains user accounts, products, orders, reviews, and returns. Do not assume a deploy or container reset preserves it until you have confirmed how the HOKAS server stores files.

### 3. Build and start

Use this startup command in the Node.js server settings:

```sh
npm ci && npm run build && npm start
```

The app listens on the `PORT` supplied by the host and serves both the API and built React frontend. If the free server runs out of memory during the Vite build, build `dist/` locally and deploy the built files using HOKAS's file manager, then start the API with `npm start`.

After the first successful start, copy the assigned HTTPS URL into `APP_URL` and restart the server. This is needed for password-reset links. Open the HTTPS site, register a buyer to check email verification, and sign in with the configured admin account to manage products.

Checkout is a front-end demo. It does not charge cards or send payment details anywhere.
