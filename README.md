# Morrow Storefront

A responsive React storefront with an Express API, buyer and admin accounts, email OTP verification, product management, and a buyer visit report.

## Requirements

- Node.js 22.13 or newer
- An SMTP account for registration verification emails

## Local setup

1. Copy `.env.example` to `.env`.
2. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`. The admin password must be at least 12 characters. Keep `.env` private and do not commit it.
3. For Gmail or Google Workspace, set `SMTP_USER` and `SMTP_FROM` to your Google address and `SMTP_PASS` to a Google App Password. Do not use your normal Google password. Keep SMTP credentials only in `.env`.
4. Install packages and start the app:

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

## Production

Run `npm run build`, set `NODE_ENV=production`, configure the environment variables, and run `npm start` behind HTTPS. Set `APP_URL` to the public HTTPS base URL so password reset emails link back to the storefront. The app stores account, product, OTP, reset-token, session, order, and visit data in `data/morrow.sqlite`; that directory is ignored by Git.

Checkout remains a front-end demo. It does not charge cards or send payment details anywhere.
