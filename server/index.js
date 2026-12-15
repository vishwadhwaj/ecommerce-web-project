import {
  createHmac,
  createHash,
  randomBytes,
  randomInt,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import nodemailer from "nodemailer";
import { db, publicUser } from "./database.js";

const scrypt = promisify(scryptCallback);
const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, "..");
const isProduction = process.env.NODE_ENV === "production";

function loadLocalEnv() {
  const envFile = path.join(projectRoot, ".env");
  if (!existsSync(envFile)) return;
  for (const line of readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const splitAt = trimmed.indexOf("=");
    if (splitAt < 1) continue;
    const key = trimmed.slice(0, splitAt).trim();
    let value = trimmed.slice(splitAt + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}
loadLocalEnv();

function getSessionSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (isProduction)
    throw new Error("SESSION_SECRET must be set in production.");
  const secretPath = path.join(projectRoot, "data", "session-secret");
  if (existsSync(secretPath)) return readFileSync(secretPath, "utf8").trim();
  const secret = randomBytes(48).toString("hex");
  writeFileSync(secretPath, secret, { mode: 0o600, flag: "wx" });
  return secret;
}
const sessionSecret = getSessionSecret();

const smtpValues = ["SMTP_HOST", "SMTP_USER", "SMTP_PASS", "SMTP_FROM"].map(
  (name) => process.env[name] || "",
);
const smtpConfigured =
  smtpValues.every(Boolean) &&
  !smtpValues.some((value) =>
    /example\.com|your-address|replace-with|your-smtp/i.test(value),
  );
const mailer = smtpConfigured
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === "true",
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    })
  : null;
const brevoKey = process.env.BREVO_API_KEY || "";
const brevoSender = process.env.BREVO_SENDER || "";
const emailConfigured = Boolean(brevoKey && brevoSender) || Boolean(mailer);

async function sendEmail({ to, subject, text, html }) {
  if (brevoKey && brevoSender) {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": brevoKey,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        sender: { email: brevoSender, name: "Morrow" },
        to: [{ email: to }],
        subject,
        textContent: text,
        htmlContent: html,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok)
      throw new Error(
        `Brevo API ${res.status}: ${(await res.text()).slice(0, 200)}`,
      );
    return;
  }
  if (!mailer) throw new Error("Email delivery is not configured.");
  await mailer.sendMail({
    from: process.env.SMTP_FROM,
    to,
    subject,
    text,
    html,
  });
}
function normalizeAppUrl(value) {
  try {
    const url = new URL(value);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      (isProduction && url.protocol !== "https:")
    )
      return "";
    return url.origin;
  } catch {
    return "";
  }
}
const configuredAppUrl = normalizeAppUrl(process.env.APP_URL || "");
function passwordResetAppUrl(req) {
  if (configuredAppUrl) return configuredAppUrl;
  if (isProduction) return "";
  const origin = normalizeAppUrl(req.headers.origin || "");
  if (
    origin &&
    ["http://localhost", "http://127.0.0.1"].some((host) =>
      origin.startsWith(`${host}:`),
    )
  )
    return origin;
  return "http://localhost:5173";
}

const app = express();
app.set('trust proxy', 1);
app.disable("x-powered-by");
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "DENY");
  next();
});
app.use(express.json({ limit: "32kb" }));

const nowIso = () => new Date().toISOString();
const normalizeEmail = (email) =>
  String(email || "")
    .trim()
    .toLowerCase();
const hashToken = (token) => createHash("sha256").update(token).digest("hex");
const otpDigest = (email, code) =>
  createHmac("sha256", sessionSecret).update(`${email}:${code}`).digest("hex");
const readCookie = (req, name) => {
  const prefix = `${name}=`;
  const item = (req.headers.cookie || "")
    .split(";")
    .map((value) => value.trim())
    .find((value) => value.startsWith(prefix));
  return item ? decodeURIComponent(item.slice(prefix.length)) : null;
};
const setSessionCookie = (res, token, maxAge) => {
  const secure = isProduction ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `morrow_session=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure}`,
  );
};
const clearSessionCookie = (res) => {
  const secure = isProduction ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `morrow_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure}`,
  );
};

async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const derived = await scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `${salt}:${derived.toString("hex")}`;
}

async function verifyPassword(password, stored) {
  const [salt, expectedHex] = String(stored || "").split(":");
  if (!salt || !expectedHex) return false;
  const expected = Buffer.from(expectedHex, "hex");
  const actual = await scrypt(password, salt, expected.length, {
    N: 16384,
    r: 8,
    p: 1,
  });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function createSession(userId, res) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000;
  db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(Date.now());
  db.prepare(
    "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
  ).run(hashToken(token), userId, expiresAt);
  setSessionCookie(res, token, 7 * 24 * 60 * 60);
}

function authRequired(req, res, next) {
  const token = readCookie(req, "morrow_session");
  if (!token)
    return res.status(401).json({ error: "Please sign in to continue." });
  const session = db
    .prepare(
      `
    SELECT u.id, u.name, u.email, u.role
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ?
  `,
    )
    .get(hashToken(token), Date.now());
  if (!session) {
    clearSessionCookie(res);
    return res
      .status(401)
      .json({ error: "Your session has expired. Please sign in again." });
  }
  req.user = session;
  next();
}

function adminRequired(req, res, next) {
  if (req.user?.role !== "admin")
    return res.status(403).json({ error: "Admin access is required." });
  next();
}

const requestCounts = new Map();
function limitRequests(key, limit, windowMs) {
  const now = Date.now();
  const previous = requestCounts.get(key);
  if (!previous || previous.resetAt <= now) {
    requestCounts.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  previous.count += 1;
  return previous.count <= limit;
}

function rateLimit(keyPrefix, limit, windowMs) {
  return (req, res, next) => {
    const key = `${keyPrefix}:${req.ip}`;
    if (!limitRequests(key, limit, windowMs))
      return res
        .status(429)
        .json({
          error: "Too many attempts. Please wait a little and try again.",
        });
    next();
  };
}

async function deliverVerificationCode(email, code) {
  if (!emailConfigured) {
    const error = new Error(
      "Email delivery is not configured. Add SMTP settings to the local .env file.",
    );
    error.status = 503;
    throw error;
  }
  await sendEmail({
    from: process.env.SMTP_FROM,
    to: email,
    subject: "Your Morrow verification code",
    text: `Your Morrow verification code is ${code}. It expires in 10 minutes. If you did not request it, you can ignore this email.`,
    html: `<div style="font-family:Arial,sans-serif;color:#252722;max-width:480px;margin:auto;padding:28px"><p style="letter-spacing:3px;color:#606b55;font-size:12px">MORROW</p><h1 style="font-weight:400">Verify your email</h1><p>Enter this code to finish creating your account:</p><p style="font-size:32px;letter-spacing:8px;font-weight:600">${code}</p><p style="color:#777">The code expires in 10 minutes. If you did not request it, ignore this message.</p></div>`,
  });
}

async function issueCode(email) {
  const previous = db
    .prepare("SELECT sent_at FROM email_otps WHERE email = ?")
    .get(email);
  if (previous && Date.now() - previous.sent_at < 60_000) {
    const error = new Error(
      "Please wait one minute before requesting another code.",
    );
    error.status = 429;
    throw error;
  }
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  db.prepare(
    `INSERT INTO email_otps (email, code_hash, expires_at, attempts, sent_at)
    VALUES (?, ?, ?, 0, ?) ON CONFLICT(email) DO UPDATE SET
    code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0, sent_at = excluded.sent_at`,
  ).run(email, otpDigest(email, code), Date.now() + 10 * 60_000, Date.now());
  try {
    await deliverVerificationCode(email, code);
  } catch (error) {
    db.prepare("DELETE FROM email_otps WHERE email = ?").run(email);
    throw error;
  }
}

async function bootstrapAdmin() {
  const email = normalizeEmail(process.env.ADMIN_EMAIL);
  const password = process.env.ADMIN_PASSWORD || "";
  if (!email && !password) {
    console.warn(
      "Admin account is not configured. Set ADMIN_EMAIL and ADMIN_PASSWORD in .env.",
    );
    return;
  }
  if (!email || password.length < 12) {
    throw new Error(
      "Set ADMIN_EMAIL and an ADMIN_PASSWORD of at least 12 characters in .env.",
    );
  }
  if (email === "admin@example.com" || password.includes("replace-with")) {
    throw new Error(
      "Replace the sample admin email and password in .env before starting the app.",
    );
  }
  const existing = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
  const anotherAdmin = db
    .prepare("SELECT id FROM users WHERE role = 'admin' AND email <> ?")
    .get(email);
  if (anotherAdmin)
    throw new Error(
      "Only one admin account is supported. Remove the extra admin before starting.",
    );
  const passwordHash = await hashPassword(password);
  if (existing && existing.role !== "admin") {
    throw new Error(
      "ADMIN_EMAIL already belongs to a buyer. Choose an unused address for the admin account.",
    );
  }
  if (existing) {
    db.prepare(
      "UPDATE users SET name = ?, password_hash = ?, email_verified = 1 WHERE id = ?",
    ).run(process.env.ADMIN_NAME || "Store Admin", passwordHash, existing.id);
  } else {
    db.prepare(
      `INSERT INTO users (name, email, password_hash, role, email_verified, created_at)
      VALUES (?, ?, ?, 'admin', 1, ?)`,
    ).run(
      process.env.ADMIN_NAME || "Store Admin",
      email,
      passwordHash,
      nowIso(),
    );
  }
}

await bootstrapAdmin();

app.post(
  "/api/auth/register",
  rateLimit("register", 8, 15 * 60_000),
  async (req, res) => {
    const name = String(req.body.name || "").trim();
    const email = normalizeEmail(req.body.email);
    const password = String(req.body.password || "");
    if (name.length < 2 || name.length > 100)
      return res
        .status(400)
        .json({ error: "Enter a name between 2 and 100 characters." });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return res.status(400).json({ error: "Enter a valid email address." });
    if (password.length < 10 || password.length > 200)
      return res
        .status(400)
        .json({ error: "Use a password between 10 and 200 characters." });

    const existing = db
      .prepare("SELECT * FROM users WHERE email = ?")
      .get(email);
    if (existing?.email_verified)
      return res
        .status(409)
        .json({
          error: "An account with that email already exists. Try signing in.",
        });
    const passwordHash = await hashPassword(password);
    if (existing) {
      db.prepare(
        "UPDATE users SET name = ?, password_hash = ?, role = 'buyer' WHERE id = ?",
      ).run(name, passwordHash, existing.id);
    } else {
      db.prepare(
        `INSERT INTO users (name, email, password_hash, role, email_verified, created_at)
      VALUES (?, ?, ?, 'buyer', 0, ?)`,
      ).run(name, email, passwordHash, nowIso());
    }
    try {
      await issueCode(email);
      res
        .status(202)
        .json({
          message: "A verification code has been sent to your email.",
          email,
        });
    } catch (error) {
      res
        .status(error.status || 503)
        .json({
          error: error.message || "Could not send a verification email.",
        });
    }
  },
);

app.post(
  "/api/auth/resend-otp",
  rateLimit("resend", 5, 15 * 60_000),
  async (req, res) => {
    const email = normalizeEmail(req.body.email);
    const user = db
      .prepare("SELECT email_verified FROM users WHERE email = ?")
      .get(email);
    if (!user || user.email_verified)
      return res
        .status(400)
        .json({
          error:
            "There is no account waiting for verification at that address.",
        });
    try {
      await issueCode(email);
      res
        .status(202)
        .json({ message: "A fresh verification code has been sent." });
    } catch (error) {
      res
        .status(error.status || 503)
        .json({
          error: error.message || "Could not send a verification email.",
        });
    }
  },
);

app.post(
  "/api/auth/forgot-password",
  rateLimit("forgot-password", 8, 15 * 60_000),
  async (req, res) => {
    const email = normalizeEmail(req.body.email);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return res.status(400).json({ error: "Enter a valid email address." });
    const baseUrl = passwordResetAppUrl(req);
    if (!emailConfigured || !baseUrl)
      return res
        .status(503)
        .json({
          error:
            "Password reset email is unavailable right now. Please contact the store administrator.",
        });

    const user = db
      .prepare(
        "SELECT id, email FROM users WHERE email = ? AND email_verified = 1",
      )
      .get(email);
    if (user) {
      db.prepare(
        "DELETE FROM password_reset_tokens WHERE user_id = ? OR expires_at <= ?",
      ).run(user.id, Date.now());
      const token = randomBytes(32).toString("base64url");
      db.prepare(
        "INSERT INTO password_reset_tokens (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
      ).run(hashToken(token), user.id, Date.now() + 30 * 60_000, nowIso());
      const resetUrl = new URL("/", baseUrl);
      resetUrl.searchParams.set("resetToken", token);
      try {
        await sendEmail({
          from: process.env.SMTP_FROM,
          to: user.email,
          subject: "Reset your Morrow password",
          text: `Use this link to reset your Morrow password: ${resetUrl.href}\n\nThis link expires in 30 minutes and can only be used once. If you did not request a reset, you can ignore this email.`,
          html: `<div style="font-family:Arial,sans-serif;color:#252722;max-width:480px;margin:auto;padding:28px"><p style="letter-spacing:3px;color:#606b55;font-size:12px">MORROW</p><h1 style="font-weight:400">Reset your password</h1><p>Use the button below to choose a new password for your account.</p><p style="margin:28px 0"><a href="${resetUrl.href}" style="background:#606b55;color:white;padding:13px 18px;text-decoration:none">Reset password</a></p><p style="color:#777;font-size:13px">This link expires in 30 minutes and can only be used once. If you did not request a reset, ignore this email.</p></div>`,
        });
      } catch (error) {
        db.prepare("DELETE FROM password_reset_tokens WHERE user_id = ?").run(
          user.id,
        );
        console.error(
          "Password reset email could not be delivered:",
          error.message,
        );
      }
    }

    res.json({
      message:
        "If an account exists for that email, a password reset link will be sent shortly.",
    });
  },
);

app.post(
  "/api/auth/reset-password",
  rateLimit("reset-password", 12, 15 * 60_000),
  async (req, res) => {
    const token = String(req.body.token || "").trim();
    const password = String(req.body.password || "");
    const confirmPassword = String(req.body.confirmPassword || "");
    if (!token || token.length > 200)
      return res
        .status(400)
        .json({ error: "This password reset link is invalid or expired." });
    if (password.length < 10 || password.length > 200)
      return res
        .status(400)
        .json({ error: "Use a password between 10 and 200 characters." });
    if (password !== confirmPassword)
      return res.status(400).json({ error: "Those passwords do not match." });

    const reset = db
      .prepare(
        "SELECT user_id, expires_at FROM password_reset_tokens WHERE token_hash = ?",
      )
      .get(hashToken(token));
    if (!reset || reset.expires_at <= Date.now()) {
      if (reset)
        db.prepare(
          "DELETE FROM password_reset_tokens WHERE token_hash = ?",
        ).run(hashToken(token));
      return res
        .status(400)
        .json({
          error:
            "This password reset link is invalid or expired. Request a new link.",
        });
    }

    const passwordHash = await hashPassword(password);
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(
        passwordHash,
        reset.user_id,
      );
      db.prepare("DELETE FROM password_reset_tokens WHERE user_id = ?").run(
        reset.user_id,
      );
      db.prepare("DELETE FROM sessions WHERE user_id = ?").run(reset.user_id);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    res.json({
      message:
        "Your password has been updated. Sign in with your new password.",
    });
  },
);

app.post(
  "/api/auth/verify-email",
  rateLimit("verify", 12, 15 * 60_000),
  async (req, res) => {
    const email = normalizeEmail(req.body.email);
    const code = String(req.body.code || "").trim();
    const record = db
      .prepare("SELECT * FROM email_otps WHERE email = ?")
      .get(email);
    const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
    if (!record || !user || record.expires_at < Date.now()) {
      db.prepare("DELETE FROM email_otps WHERE email = ?").run(email);
      return res
        .status(400)
        .json({ error: "That code has expired. Request a new one." });
    }
    if (!/^\d{6}$/.test(code))
      return res
        .status(400)
        .json({ error: "Enter the six-digit code from your email." });
    const actual = Buffer.from(otpDigest(email, code), "hex");
    const expected = Buffer.from(record.code_hash, "hex");
    if (
      actual.length !== expected.length ||
      !timingSafeEqual(actual, expected)
    ) {
      if (record.attempts >= 4)
        db.prepare("DELETE FROM email_otps WHERE email = ?").run(email);
      else
        db.prepare(
          "UPDATE email_otps SET attempts = attempts + 1 WHERE email = ?",
        ).run(email);
      return res.status(400).json({ error: "That code is not correct." });
    }
    db.prepare("UPDATE users SET email_verified = 1 WHERE id = ?").run(user.id);
    db.prepare("DELETE FROM email_otps WHERE email = ?").run(email);
    createSession(user.id, res);
    res.json({ user: publicUser({ ...user, email_verified: 1 }) });
  },
);

app.post(
  "/api/auth/login",
  rateLimit("login", 10, 15 * 60_000),
  async (req, res) => {
    const email = normalizeEmail(req.body.email);
    const password = String(req.body.password || "");
    const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      return res.status(401).json({ error: "Email or password is incorrect." });
    }
    if (!user.email_verified)
      return res
        .status(403)
        .json({
          error: "Verify your email before signing in.",
          code: "EMAIL_NOT_VERIFIED",
          email,
        });
    createSession(user.id, res);
    res.json({ user: publicUser(user) });
  },
);

app.get("/api/auth/me", authRequired, (req, res) =>
  res.json({ user: publicUser(req.user) }),
);

app.put(
  "/api/auth/profile",
  authRequired,
  rateLimit("profile-update", 8, 15 * 60_000),
  async (req, res) => {
    if (req.user.role !== "buyer")
      return res
        .status(403)
        .json({ error: "Only buyer accounts can edit this profile." });
    const name = String(req.body.name || "").trim();
    const email = normalizeEmail(req.body.email);
    if (name.length < 2 || name.length > 100)
      return res
        .status(400)
        .json({ error: "Enter a name between 2 and 100 characters." });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return res.status(400).json({ error: "Enter a valid email address." });

    if (email === req.user.email) {
      db.prepare("DELETE FROM pending_email_changes WHERE user_id = ?").run(
        req.user.id,
      );
      db.prepare("UPDATE users SET name = ? WHERE id = ?").run(
        name,
        req.user.id,
      );
      return res.json({
        user: publicUser(
          db
            .prepare("SELECT id, name, email, role FROM users WHERE id = ?")
            .get(req.user.id),
        ),
      });
    }

    const existingUser = db
      .prepare("SELECT id FROM users WHERE email = ?")
      .get(email);
    if (existingUser && existingUser.id !== req.user.id)
      return res
        .status(409)
        .json({ error: "An account already uses that email address." });
    const existingRequest = db
      .prepare("SELECT * FROM pending_email_changes WHERE user_id = ?")
      .get(req.user.id);
    const otherPending = db
      .prepare("SELECT user_id FROM pending_email_changes WHERE email = ?")
      .get(email);
    if (otherPending && otherPending.user_id !== req.user.id)
      return res
        .status(409)
        .json({
          error: "That email address is already awaiting verification.",
        });
    if (existingRequest && Date.now() - existingRequest.sent_at < 60_000) {
      return res
        .status(429)
        .json({
          error:
            "Please wait one minute before requesting another verification code.",
        });
    }
    if (!emailConfigured)
      return res
        .status(503)
        .json({
          error:
            "Email verification is not configured. Contact the store administrator.",
        });

    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const sentAt = Date.now();
    db.prepare(
      `INSERT INTO pending_email_changes (user_id, email, name, code_hash, expires_at, attempts, sent_at)
    VALUES (?, ?, ?, ?, ?, 0, ?)
    ON CONFLICT(user_id) DO UPDATE SET email = excluded.email, name = excluded.name,
      code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0, sent_at = excluded.sent_at`,
    ).run(
      req.user.id,
      email,
      name,
      otpDigest(email, code),
      sentAt + 10 * 60_000,
      sentAt,
    );
    try {
      await sendEmail({
        from: process.env.SMTP_FROM,
        to: email,
        subject: "Verify your new Morrow email",
        text: `Your Morrow email change code is ${code}. It expires in 10 minutes. If you did not request it, you can ignore this email.`,
        html: `<div style="font-family:Arial,sans-serif;color:#252722;max-width:480px;margin:auto;padding:28px"><p style="letter-spacing:3px;color:#606b55;font-size:12px">MORROW</p><h1 style="font-weight:400">Verify your new email</h1><p>Enter this code to update the email on your account:</p><p style="font-size:32px;letter-spacing:8px;font-weight:600">${code}</p><p style="color:#777">The code expires in 10 minutes. If you did not request it, ignore this message.</p></div>`,
      });
    } catch (error) {
      db.prepare("DELETE FROM pending_email_changes WHERE user_id = ?").run(
        req.user.id,
      );
      return res
        .status(error.status || 503)
        .json({
          error:
            "Could not send the verification email. Please try again later.",
        });
    }
    res
      .status(202)
      .json({
        emailChangePending: true,
        email,
        message: `A verification code was sent to ${email}.`,
      });
  },
);

app.post(
  "/api/auth/profile/resend-code",
  authRequired,
  rateLimit("profile-resend", 5, 15 * 60_000),
  async (req, res) => {
    if (req.user.role !== "buyer")
      return res
        .status(403)
        .json({ error: "Only buyer accounts can edit this profile." });
    const pending = db
      .prepare("SELECT * FROM pending_email_changes WHERE user_id = ?")
      .get(req.user.id);
    if (!pending)
      return res
        .status(400)
        .json({ error: "There is no email change waiting for verification." });
    if (Date.now() - pending.sent_at < 60_000)
      return res
        .status(429)
        .json({
          error:
            "Please wait one minute before requesting another verification code.",
        });
    if (!emailConfigured)
      return res
        .status(503)
        .json({
          error:
            "Email verification is not configured. Contact the store administrator.",
        });

    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const sentAt = Date.now();
    db.prepare(
      `UPDATE pending_email_changes SET code_hash = ?, expires_at = ?, attempts = 0, sent_at = ? WHERE user_id = ?`,
    ).run(
      otpDigest(pending.email, code),
      sentAt + 10 * 60_000,
      sentAt,
      req.user.id,
    );
    try {
      await sendEmail({
        from: process.env.SMTP_FROM,
        to: pending.email,
        subject: "Your Morrow email change code",
        text: `Your Morrow email change code is ${code}. It expires in 10 minutes.`,
        html: `<div style="font-family:Arial,sans-serif;color:#252722;max-width:480px;margin:auto;padding:28px"><p style="letter-spacing:3px;color:#606b55;font-size:12px">MORROW</p><h1 style="font-weight:400">Verify your new email</h1><p>Enter this code to update the email on your account:</p><p style="font-size:32px;letter-spacing:8px;font-weight:600">${code}</p><p style="color:#777">The code expires in 10 minutes.</p></div>`,
      });
    } catch (error) {
      db.prepare("DELETE FROM pending_email_changes WHERE user_id = ?").run(
        req.user.id,
      );
      return res
        .status(error.status || 503)
        .json({
          error:
            "Could not send the verification email. Please try again later.",
        });
    }
    res.json({
      message: `A new verification code was sent to ${pending.email}.`,
    });
  },
);

app.post(
  "/api/auth/profile/verify-email",
  authRequired,
  rateLimit("profile-verify", 12, 15 * 60_000),
  (req, res) => {
    if (req.user.role !== "buyer")
      return res
        .status(403)
        .json({ error: "Only buyer accounts can edit this profile." });
    const code = String(req.body.code || "").trim();
    const pending = db
      .prepare("SELECT * FROM pending_email_changes WHERE user_id = ?")
      .get(req.user.id);
    if (!pending || pending.expires_at < Date.now()) {
      db.prepare("DELETE FROM pending_email_changes WHERE user_id = ?").run(
        req.user.id,
      );
      return res
        .status(400)
        .json({
          error: "That verification code has expired. Request a new one.",
        });
    }
    if (!/^\d{6}$/.test(code))
      return res
        .status(400)
        .json({ error: "Enter the six-digit code from your email." });
    const actual = Buffer.from(otpDigest(pending.email, code), "hex");
    const expected = Buffer.from(pending.code_hash, "hex");
    if (
      actual.length !== expected.length ||
      !timingSafeEqual(actual, expected)
    ) {
      if (pending.attempts >= 4)
        db.prepare("DELETE FROM pending_email_changes WHERE user_id = ?").run(
          req.user.id,
        );
      else
        db.prepare(
          "UPDATE pending_email_changes SET attempts = attempts + 1 WHERE user_id = ?",
        ).run(req.user.id);
      return res.status(400).json({ error: "That code is not correct." });
    }

    const existingUser = db
      .prepare("SELECT id FROM users WHERE email = ?")
      .get(pending.email);
    if (existingUser && existingUser.id !== req.user.id)
      return res
        .status(409)
        .json({ error: "An account already uses that email address." });
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare(
        "UPDATE users SET name = ?, email = ?, email_verified = 1 WHERE id = ?",
      ).run(pending.name, pending.email, req.user.id);
      db.prepare("DELETE FROM pending_email_changes WHERE user_id = ?").run(
        req.user.id,
      );
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    res.json({
      user: publicUser(
        db
          .prepare("SELECT id, name, email, role FROM users WHERE id = ?")
          .get(req.user.id),
      ),
    });
  },
);

app.post("/api/auth/logout", (req, res) => {
  const token = readCookie(req, "morrow_session");
  if (token)
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(
      hashToken(token),
    );
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.post("/api/visits", authRequired, (req, res) => {
  if (req.user.role === "buyer") {
    const lastVisit = db
      .prepare(
        "SELECT visited_at FROM buyer_visits WHERE user_id = ? ORDER BY id DESC LIMIT 1",
      )
      .get(req.user.id);
    if (
      !lastVisit ||
      Date.now() - Date.parse(lastVisit.visited_at) >= 30 * 60_000
    ) {
      db.prepare(
        "INSERT INTO buyer_visits (user_id, visited_at) VALUES (?, ?)",
      ).run(req.user.id, nowIso());
    }
  }
  res.status(201).json({ ok: true });
});

app.get("/api/orders", authRequired, (req, res) => {
  if (req.user.role !== "buyer")
    return res
      .status(403)
      .json({ error: "Only buyer accounts can view buyer order history." });
  const rows = db
    .prepare(
      `
    SELECT o.id, o.customer_name, o.customer_email, o.shipping_address, o.city, o.postal_code,
      o.total_cents, o.payment_status, o.created_at,
      i.id AS order_item_id, i.product_name, i.unit_price_cents, i.quantity,
      ir.rating AS item_review_rating, ir.comment AS item_review_comment,
      ir.created_at AS item_review_created_at, ir.updated_at AS item_review_updated_at,
      ret.status AS item_return_status, ret.requested_at AS item_return_requested_at,
      ret.confirmed_at AS item_return_confirmed_at, ret.cancelled_at AS item_return_cancelled_at
    FROM orders o
    LEFT JOIN order_items i ON i.order_id = o.id
    LEFT JOIN order_item_reviews ir ON ir.order_item_id = i.id
    LEFT JOIN order_item_returns ret ON ret.order_item_id = i.id
    WHERE o.user_id = ?
    ORDER BY o.created_at DESC, o.id DESC, i.id ASC
  `,
    )
    .all(req.user.id);
  const orders = new Map();
  for (const row of rows) {
    let order = orders.get(row.id);
    if (!order) {
      order = {
        id: row.id,
        customer_name: row.customer_name,
        customer_email: row.customer_email,
        shipping_address: row.shipping_address,
        city: row.city,
        postal_code: row.postal_code,
        total: row.total_cents / 100,
        payment_status: row.payment_status,
        created_at: row.created_at,
        items: [],
      };
      orders.set(row.id, order);
    }
    if (row.order_item_id)
      order.items.push({
        id: row.order_item_id,
        name: row.product_name,
        unit_price: row.unit_price_cents / 100,
        quantity: row.quantity,
        review:
          row.item_review_rating == null
            ? null
            : {
                rating: row.item_review_rating,
                comment: row.item_review_comment,
                created_at: row.item_review_created_at,
                updated_at: row.item_review_updated_at,
              },
        return_request:
          row.item_return_status == null
            ? null
            : {
                status: row.item_return_status,
                requested_at: row.item_return_requested_at,
                confirmed_at: row.item_return_confirmed_at,
                cancelled_at: row.item_return_cancelled_at,
              },
      });
  }
  res.json({ orders: [...orders.values()] });
});

app.post(
  "/api/orders/:id/items/:itemId/return-request",
  authRequired,
  rateLimit("order-item-return-request", 20, 15 * 60_000),
  (req, res) => {
    if (req.user.role !== "buyer")
      return res
        .status(403)
        .json({ error: "Only buyer accounts can request product returns." });
    const orderId = Number(req.params.id);
    const orderItemId = Number(req.params.itemId);
    if (!Number.isSafeInteger(orderId) || orderId < 1)
      return res.status(400).json({ error: "This order is invalid." });
    if (!Number.isSafeInteger(orderItemId) || orderItemId < 1)
      return res
        .status(400)
        .json({ error: "This product in the order is invalid." });

    const orderItem = db
      .prepare(
        `SELECT i.id FROM orders o
    JOIN order_items i ON i.order_id = o.id
    WHERE o.id = ? AND i.id = ? AND o.user_id = ? AND o.payment_status = 'demo_success'`,
      )
      .get(orderId, orderItemId, req.user.id);
    if (!orderItem)
      return res
        .status(404)
        .json({ error: "Purchased product in completed order not found." });

    const existing = db
      .prepare("SELECT status FROM order_item_returns WHERE order_item_id = ?")
      .get(orderItemId);
    if (existing) {
      if (existing.status === "confirmed")
        return res
          .status(409)
          .json({
            error: "A return for this product has already been confirmed.",
          });
      if (existing.status === "requested")
        return res
          .status(409)
          .json({
            error:
              "A return request for this product is already awaiting admin review.",
          });
      const requestedAt = nowIso();
      const reopened = db
        .prepare(
          `UPDATE order_item_returns SET status = 'requested', requested_at = ?,
      confirmed_at = NULL, cancelled_at = NULL WHERE order_item_id = ? AND status = 'cancelled'`,
        )
        .run(requestedAt, orderItemId);
      if (reopened.changes)
        return res
          .status(201)
          .json({
            return_request: {
              status: "requested",
              requested_at: requestedAt,
              confirmed_at: null,
              cancelled_at: null,
            },
          });
      return res
        .status(409)
        .json({
          error:
            "This product return request changed. Refresh your order history and try again.",
        });
    }

    const requestedAt = nowIso();
    const inserted = db
      .prepare(
        "INSERT OR IGNORE INTO order_item_returns (order_item_id, status, requested_at) VALUES (?, 'requested', ?)",
      )
      .run(orderItemId, requestedAt);
    if (!inserted.changes)
      return res
        .status(409)
        .json({
          error: "A return request for this product is already on file.",
        });
    res
      .status(201)
      .json({
        return_request: {
          status: "requested",
          requested_at: requestedAt,
          confirmed_at: null,
          cancelled_at: null,
        },
      });
  },
);

app.put(
  "/api/orders/:id/items/:itemId/review",
  authRequired,
  rateLimit("order-item-review", 50, 15 * 60_000),
  (req, res) => {
    if (req.user.role !== "buyer")
      return res
        .status(403)
        .json({ error: "Only buyer accounts can review purchased products." });
    const orderId = Number(req.params.id);
    const orderItemId = Number(req.params.itemId);
    const rating = Number(req.body.rating);
    const comment = String(req.body.comment || "").trim();
    if (!Number.isSafeInteger(orderId) || orderId < 1)
      return res.status(400).json({ error: "This order is invalid." });
    if (!Number.isSafeInteger(orderItemId) || orderItemId < 1)
      return res
        .status(400)
        .json({ error: "This product in the order is invalid." });
    if (!Number.isInteger(rating) || rating < 1 || rating > 5)
      return res
        .status(400)
        .json({ error: "Choose a rating from 1 to 5 stars." });
    if (!comment || comment.length > 1000)
      return res
        .status(400)
        .json({ error: "Enter a comment up to 1,000 characters." });

    const orderItem = db
      .prepare(
        `SELECT i.id FROM orders o
    JOIN order_items i ON i.order_id = o.id
    WHERE o.id = ? AND i.id = ? AND o.user_id = ? AND o.payment_status = 'demo_success'`,
      )
      .get(orderId, orderItemId, req.user.id);
    if (!orderItem)
      return res
        .status(404)
        .json({ error: "Purchased product in completed order not found." });
    const now = nowIso();
    db.prepare(
      `INSERT INTO order_item_reviews (order_item_id, rating, comment, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(order_item_id) DO UPDATE SET rating = excluded.rating, comment = excluded.comment, updated_at = excluded.updated_at`,
    ).run(orderItemId, rating, comment, now, now);
    const review = db
      .prepare(
        "SELECT rating, comment, created_at, updated_at FROM order_item_reviews WHERE order_item_id = ?",
      )
      .get(orderItemId);
    res.json({ review });
  },
);

app.post("/api/orders", authRequired, (req, res) => {
  if (req.user.role !== "buyer")
    return res
      .status(403)
      .json({ error: "Only buyer accounts can place orders." });

  const customer = req.body.customer || {};
  const customerName = String(customer.name || "").trim();
  const customerEmail = normalizeEmail(customer.email);
  const shippingAddress = String(customer.address || "").trim();
  const city = String(customer.city || "").trim();
  const postalCode = String(customer.postalCode || "").trim();
  if (!customerName || customerName.length > 100)
    return res.status(400).json({ error: "Enter a valid recipient name." });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail))
    return res.status(400).json({ error: "Enter a valid recipient email." });
  if (!shippingAddress || shippingAddress.length > 240)
    return res.status(400).json({ error: "Enter a valid shipping address." });
  if (!city || city.length > 100)
    return res.status(400).json({ error: "Enter a valid city." });
  if (!postalCode || postalCode.length > 20)
    return res.status(400).json({ error: "Enter a valid postal code." });
  if (
    !Array.isArray(req.body.items) ||
    req.body.items.length === 0 ||
    req.body.items.length > 50
  ) {
    return res
      .status(400)
      .json({ error: "Your order must contain between 1 and 50 products." });
  }

  const quantities = new Map();
  for (const item of req.body.items) {
    const productId = Number(item.productId);
    const quantity = Number(item.quantity);
    if (
      !Number.isSafeInteger(productId) ||
      productId < 1 ||
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      quantity > 99
    ) {
      return res
        .status(400)
        .json({ error: "One or more order items are invalid." });
    }
    const updatedQuantity = (quantities.get(productId) || 0) + quantity;
    if (updatedQuantity > 99)
      return res
        .status(400)
        .json({ error: "A product quantity cannot exceed 99." });
    quantities.set(productId, updatedQuantity);
  }

  const productIds = [...quantities.keys()];
  const products = db
    .prepare(
      `SELECT id, name, price FROM products WHERE id IN (${productIds.map(() => "?").join(",")})`,
    )
    .all(...productIds);
  if (products.length !== productIds.length)
    return res
      .status(400)
      .json({
        error:
          "A product in your bag is no longer available. Refresh the storefront and try again.",
      });

  const orderItems = products.map((product) => ({
    productId: product.id,
    productName: product.name,
    unitPriceCents: Math.round(product.price * 100),
    quantity: quantities.get(product.id),
  }));
  const totalCents = orderItems.reduce(
    (total, item) => total + item.unitPriceCents * item.quantity,
    0,
  );
  let orderId;
  db.exec("BEGIN IMMEDIATE");
  try {
    const inserted = db
      .prepare(
        `INSERT INTO orders
      (user_id, customer_name, customer_email, shipping_address, city, postal_code, total_cents, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        req.user.id,
        customerName,
        customerEmail,
        shippingAddress,
        city,
        postalCode,
        totalCents,
        nowIso(),
      );
    orderId = Number(inserted.lastInsertRowid);
    const addOrderItem = db.prepare(`INSERT INTO order_items
      (order_id, product_id, product_name, unit_price_cents, quantity)
      VALUES (?, ?, ?, ?, ?)`);
    for (const item of orderItems) {
      addOrderItem.run(
        orderId,
        item.productId,
        item.productName,
        item.unitPriceCents,
        item.quantity,
      );
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }

  res.status(201).json({
    order: {
      id: orderId,
      total: totalCents / 100,
      paymentStatus: "demo_success",
      items: orderItems.map((item) => ({
        productId: item.productId,
        name: item.productName,
        unitPrice: item.unitPriceCents / 100,
        quantity: item.quantity,
      })),
    },
  });
});

app.get("/api/products", (req, res) => {
  const products = db
    .prepare(
      "SELECT id, name, category, price, color, image, tag FROM products ORDER BY id ASC",
    )
    .all();
  const summaries = db
    .prepare(
      `
    SELECT i.product_id, COUNT(*) AS review_count, AVG(r.rating) AS rating_average
    FROM order_item_reviews r
    JOIN order_items i ON i.id = r.order_item_id
    JOIN orders o ON o.id = i.order_id
    JOIN users u ON u.id = o.user_id
    WHERE u.role = 'buyer'
    GROUP BY i.product_id
  `,
    )
    .all();
  const summariesByProduct = new Map(
    summaries.map((summary) => [summary.product_id, summary]),
  );
  res.json(
    products.map((product) => {
      const summary = summariesByProduct.get(product.id);
      return {
        ...product,
        review_count: summary?.review_count || 0,
        rating_average: summary
          ? Math.round(summary.rating_average * 10) / 10
          : null,
      };
    }),
  );
});

app.get("/api/products/:id/reviews", (req, res) => {
  const productId = Number(req.params.id);
  if (!Number.isSafeInteger(productId) || productId < 1)
    return res.status(400).json({ error: "This product is invalid." });
  const product = db
    .prepare("SELECT id FROM products WHERE id = ?")
    .get(productId);
  if (!product) return res.status(404).json({ error: "Product not found." });
  const reviews = db
    .prepare(
      `
    SELECT r.rating, r.comment, r.updated_at
    FROM order_item_reviews r
    JOIN order_items i ON i.id = r.order_item_id
    JOIN orders o ON o.id = i.order_id
    JOIN users u ON u.id = o.user_id
    WHERE i.product_id = ? AND u.role = 'buyer'
    ORDER BY r.updated_at DESC
  `,
    )
    .all(productId);
  const ratingAverage = reviews.length
    ? Math.round(
        (reviews.reduce((sum, review) => sum + review.rating, 0) /
          reviews.length) *
          10,
      ) / 10
    : null;
  res.json({
    review_count: reviews.length,
    rating_average: ratingAverage,
    reviews,
  });
});

function validateProduct(body) {
  const name = String(body.name || "").trim();
  const category = String(body.category || "").trim();
  const color = String(body.color || "").trim();
  const image = String(body.image || "").trim();
  const price = Number(body.price);
  const tag =
    String(body.tag || "")
      .trim()
      .slice(0, 40) || null;
  if (!name || name.length > 120)
    return {
      error: "Product name is required and must be under 120 characters.",
    };
  if (!["Home", "Textiles", "Accessories"].includes(category))
    return { error: "Choose a valid product category." };
  if (!Number.isFinite(price) || price < 0 || price > 100_000)
    return { error: "Enter a valid product price." };
  if (!color || color.length > 80) return { error: "Enter a product color." };
  if (!/^https:\/\//i.test(image) && !/^photo-[\w-]+$/.test(image))
    return { error: "Use an HTTPS image URL or an Unsplash photo ID." };
  return { product: { name, category, price, color, image, tag } };
}

app.post("/api/admin/products", authRequired, adminRequired, (req, res) => {
  const result = validateProduct(req.body);
  if (result.error) return res.status(400).json({ error: result.error });
  const { name, category, price, color, image, tag } = result.product;
  const inserted = db
    .prepare(
      "INSERT INTO products (name, category, price, color, image, tag) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .run(name, category, price, color, image, tag);
  res
    .status(201)
    .json(
      db
        .prepare(
          "SELECT id, name, category, price, color, image, tag FROM products WHERE id = ?",
        )
        .get(inserted.lastInsertRowid),
    );
});

app.put("/api/admin/products/:id", authRequired, adminRequired, (req, res) => {
  const id = Number(req.params.id);
  const result = validateProduct(req.body);
  if (!Number.isSafeInteger(id) || result.error)
    return res
      .status(400)
      .json({ error: result.error || "Invalid product id." });
  const { name, category, price, color, image, tag } = result.product;
  const update = db
    .prepare(
      "UPDATE products SET name = ?, category = ?, price = ?, color = ?, image = ?, tag = ? WHERE id = ?",
    )
    .run(name, category, price, color, image, tag, id);
  if (!update.changes)
    return res.status(404).json({ error: "Product not found." });
  res.json(
    db
      .prepare(
        "SELECT id, name, category, price, color, image, tag FROM products WHERE id = ?",
      )
      .get(id),
  );
});

app.delete(
  "/api/admin/products/:id",
  authRequired,
  adminRequired,
  (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id))
      return res.status(400).json({ error: "Invalid product id." });
    const deleted = db.prepare("DELETE FROM products WHERE id = ?").run(id);
    if (!deleted.changes)
      return res.status(404).json({ error: "Product not found." });
    res.status(204).end();
  },
);

app.get("/api/admin/buyers", authRequired, adminRequired, (req, res) => {
  const buyers = db
    .prepare(
      `
    SELECT u.id, u.name, u.email, COUNT(v.id) AS visit_count, MAX(v.visited_at) AS last_visited_at
    FROM users u JOIN buyer_visits v ON v.user_id = u.id
    WHERE u.role = 'buyer'
    GROUP BY u.id
    ORDER BY last_visited_at DESC
  `,
    )
    .all();
  res.json(buyers);
});

app.get("/api/admin/orders", authRequired, adminRequired, (req, res) => {
  const orderRows = db
    .prepare(
      `
    SELECT o.id, u.name AS buyer_name, u.email AS buyer_email,
      o.customer_name, o.customer_email, o.shipping_address, o.city, o.postal_code,
      o.total_cents, o.payment_status, o.created_at
    FROM orders o JOIN users u ON u.id = o.user_id
    WHERE u.role = 'buyer'
    ORDER BY o.created_at DESC, o.id DESC
  `,
    )
    .all();
  const itemRows = db
    .prepare(
      `
    SELECT i.id, i.order_id, i.product_name, i.unit_price_cents, i.quantity,
      r.status AS return_status, r.requested_at AS return_requested_at,
      r.confirmed_at AS return_confirmed_at, r.cancelled_at AS return_cancelled_at
    FROM order_items i LEFT JOIN order_item_returns r ON r.order_item_id = i.id
    ORDER BY i.id ASC
  `,
    )
    .all();
  const itemsByOrder = new Map();
  for (const item of itemRows) {
    const items = itemsByOrder.get(item.order_id) || [];
    items.push({
      id: item.id,
      name: item.product_name,
      unit_price: item.unit_price_cents / 100,
      quantity: item.quantity,
      return_request:
        item.return_status == null
          ? null
          : {
              status: item.return_status,
              requested_at: item.return_requested_at,
              confirmed_at: item.return_confirmed_at,
              cancelled_at: item.return_cancelled_at,
            },
    });
    itemsByOrder.set(item.order_id, items);
  }
  res.json(
    orderRows.map((order) => ({
      id: order.id,
      buyer_name: order.buyer_name,
      buyer_email: order.buyer_email,
      customer_name: order.customer_name,
      customer_email: order.customer_email,
      shipping_address: order.shipping_address,
      city: order.city,
      postal_code: order.postal_code,
      total: order.total_cents / 100,
      payment_status: order.payment_status,
      created_at: order.created_at,
      items: itemsByOrder.get(order.id) || [],
    })),
  );
});

app.get("/api/admin/returns", authRequired, adminRequired, (req, res) => {
  const rows = db
    .prepare(
      `
    SELECT r.order_item_id AS id, o.id AS order_id, r.status, r.requested_at, r.confirmed_at, r.cancelled_at,
      u.name AS buyer_name, u.email AS buyer_email,
      i.product_name, i.quantity, o.created_at
    FROM order_item_returns r
    JOIN order_items i ON i.id = r.order_item_id
    JOIN orders o ON o.id = i.order_id
    JOIN users u ON u.id = o.user_id
    WHERE u.role = 'buyer'
    ORDER BY CASE r.status WHEN 'requested' THEN 0 ELSE 1 END, r.requested_at DESC
  `,
    )
    .all();
  res.json(
    rows.map((row) => ({
      id: row.id,
      order_id: row.order_id,
      status: row.status,
      requested_at: row.requested_at,
      confirmed_at: row.confirmed_at,
      cancelled_at: row.cancelled_at,
      buyer_name: row.buyer_name,
      buyer_email: row.buyer_email,
      product_name: row.product_name,
      quantity: row.quantity,
      created_at: row.created_at,
    })),
  );
});

app.post(
  "/api/admin/returns/:id/approve",
  authRequired,
  adminRequired,
  rateLimit("approve-order-return", 30, 15 * 60_000),
  (req, res) => {
    const orderItemId = Number(req.params.id);
    if (!Number.isSafeInteger(orderItemId) || orderItemId < 1)
      return res.status(400).json({ error: "This product return is invalid." });
    const updated = db
      .prepare(
        `UPDATE order_item_returns SET status = 'confirmed', confirmed_at = ?
    WHERE order_item_id = ? AND status = 'requested'`,
      )
      .run(nowIso(), orderItemId);
    if (!updated.changes) {
      const existing = db
        .prepare(
          "SELECT status FROM order_item_returns WHERE order_item_id = ?",
        )
        .get(orderItemId);
      if (!existing)
        return res.status(404).json({ error: "Return request not found." });
      return res
        .status(409)
        .json({ error: "This return request has already been reviewed." });
    }
    const returnRequest = db
      .prepare(
        "SELECT status, requested_at, confirmed_at, cancelled_at FROM order_item_returns WHERE order_item_id = ?",
      )
      .get(orderItemId);
    res.json({ return_request: returnRequest });
  },
);

app.post(
  "/api/admin/returns/:id/cancel",
  authRequired,
  adminRequired,
  rateLimit("cancel-order-return", 30, 15 * 60_000),
  (req, res) => {
    const orderItemId = Number(req.params.id);
    if (!Number.isSafeInteger(orderItemId) || orderItemId < 1)
      return res.status(400).json({ error: "This product return is invalid." });
    const updated = db
      .prepare(
        `UPDATE order_item_returns SET status = 'cancelled', cancelled_at = ?
    WHERE order_item_id = ? AND status = 'requested'`,
      )
      .run(nowIso(), orderItemId);
    if (!updated.changes) {
      const existing = db
        .prepare(
          "SELECT status FROM order_item_returns WHERE order_item_id = ?",
        )
        .get(orderItemId);
      if (!existing)
        return res.status(404).json({ error: "Return request not found." });
      return res
        .status(409)
        .json({ error: "Only pending return requests can be cancelled." });
    }
    const returnRequest = db
      .prepare(
        "SELECT status, requested_at, confirmed_at, cancelled_at FROM order_item_returns WHERE order_item_id = ?",
      )
      .get(orderItemId);
    res.json({ return_request: returnRequest });
  },
);

const apiErrorHandler = (error, req, res, next) => {
  console.error(error);
  if (res.headersSent) return next(error);
  res
    .status(error.status || 500)
    .json({
      error: error.status
        ? error.message
        : "Something went wrong. Please try again.",
    });
};
app.use("/api", apiErrorHandler);

if (isProduction) {
  const distPath = path.join(projectRoot, "dist");
  app.use(express.static(distPath));
  app.get(/.*/, (req, res) => res.sendFile(path.join(distPath, "index.html")));
}

const port = Number(process.env.PORT || process.env.API_PORT || 3001);
app.listen(port, () => {
  console.log(`Morrow API listening on http://localhost:${port}`);
  if (!emailConfigured)
    console.warn(
      "SMTP is not configured. Email registration will remain disabled until SMTP values are added to .env.",
    );
});
