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

## Free internet deployment (Oracle Cloud VM)

This app uses SQLite, so the database needs a persistent filesystem. The included Docker Compose setup runs the frontend and API together, saves SQLite in `./data`, and puts Caddy in front for HTTPS. A free Oracle Cloud VM is one way to keep that filesystem without changing the database layer. Oracle Free Tier signup uses payment-card verification; Oracle says the card is not charged unless you upgrade. Free VM capacity varies by region, and idle free instances can be reclaimed, so this is best suited to a demo or hobby deployment.

1. Create an [Oracle Cloud Free Tier account](https://www.oracle.com/cloud/free/) and an Ubuntu Ampere A1 VM in the account’s home region. Give it a public IP and add inbound TCP rules for ports `80` and `443`. Restrict SSH port `22` to your own IP address.
2. Create a free hostname at [DuckDNS](https://www.duckdns.org/) and point it to the VM’s public IP.
3. Install Docker Engine and the Docker Compose plugin on the VM using Docker’s [Ubuntu installation guide](https://docs.docker.com/engine/install/ubuntu/).
4. Push the latest project commits to GitHub, then clone the repository onto the VM:

   ```bash
   git clone https://github.com/vishwadhwaj/ecommerce-web-project.git
   cd ecommerce-web-project
   ```

5. Create the deployment environment file and edit its values:

   ```bash
   cp production.env.sample .env
   nano .env
   ```

   Set `APP_DOMAIN` to your DuckDNS hostname, choose a unique admin password, and enter the Gmail/Workspace SMTP values used for OTP and password reset emails. Generate a session secret with `openssl rand -hex 48`. Keep `.env` private.
6. Open ports `80`, `443`, and `443/udp` in the VM firewall, then build and start the services:

   ```bash
   sudo ufw allow OpenSSH
   sudo ufw allow 80,443/tcp
   sudo ufw allow 443/udp
   sudo ufw enable
   sudo docker compose up -d --build
   ```

7. Wait for Caddy to issue the HTTPS certificate, then visit `https://<your-duckdns-hostname>`. The admin account is created from `ADMIN_EMAIL` and `ADMIN_PASSWORD` at startup. To view startup logs, run `sudo docker compose logs -f storefront`.

The bind mount `./data:/app/data` preserves users, products, reviews, returns, orders, and sessions across container rebuilds. Back up the VM’s `data/` directory regularly. For updates, pull the pushed commits and run `sudo docker compose up -d --build` again.

Oracle’s [Always Free resource guide](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) lists the current compute and storage allowances and explains the idle-instance reclamation policy. Caddy’s [automatic HTTPS](https://caddyserver.com/docs/automatic-https) handles certificate issuance and renewal once the hostname resolves to the VM and ports 80/443 are reachable.

Checkout remains a front-end demo. It does not charge cards or send payment details anywhere.
