import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { products as starterProducts } from '../src/data/products.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(process.env.APP_DATA_DIR || process.env.WEENY_DATA_DIR || path.resolve(here, '../data'));
mkdirSync(dataDir, { recursive: true });

export const db = new DatabaseSync(path.join(dataDir, 'morrow.sqlite'));
db.exec('PRAGMA foreign_keys = ON;');
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'buyer' CHECK (role IN ('admin', 'buyer')),
    email_verified INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS one_admin_only ON users(role) WHERE role = 'admin';
  CREATE TABLE IF NOT EXISTS email_otps (
    email TEXT PRIMARY KEY COLLATE NOCASE,
    code_hash TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    sent_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS pending_email_changes (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    sent_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS password_reset_tokens (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS password_reset_user ON password_reset_tokens(user_id);
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    price REAL NOT NULL CHECK (price >= 0),
    color TEXT NOT NULL,
    image TEXT NOT NULL,
    tag TEXT
  );
  CREATE TABLE IF NOT EXISTS buyer_visits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    visited_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    customer_name TEXT NOT NULL,
    customer_email TEXT NOT NULL,
    shipping_address TEXT NOT NULL,
    city TEXT NOT NULL,
    postal_code TEXT NOT NULL,
    total_cents INTEGER NOT NULL CHECK (total_cents >= 0),
    payment_status TEXT NOT NULL DEFAULT 'demo_success' CHECK (payment_status = 'demo_success'),
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS orders_user_created ON orders(user_id, created_at DESC);
  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL,
    product_name TEXT NOT NULL,
    unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0),
    quantity INTEGER NOT NULL CHECK (quantity > 0)
  );
  CREATE INDEX IF NOT EXISTS order_items_order ON order_items(order_id);
  CREATE TABLE IF NOT EXISTS order_reviews (
    order_id INTEGER PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT NOT NULL CHECK (length(comment) BETWEEN 1 AND 1000),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS order_item_reviews (
    order_item_id INTEGER PRIMARY KEY REFERENCES order_items(id) ON DELETE CASCADE,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT NOT NULL CHECK (length(comment) BETWEEN 1 AND 1000),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS order_returns (
    order_id INTEGER PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'confirmed')),
    requested_at TEXT NOT NULL,
    confirmed_at TEXT
  );
  CREATE TABLE IF NOT EXISTS order_item_returns (
    order_item_id INTEGER PRIMARY KEY REFERENCES order_items(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'confirmed', 'cancelled')),
    requested_at TEXT NOT NULL,
    confirmed_at TEXT,
    cancelled_at TEXT
  );
`);

const itemReturnSchema = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'order_item_returns'").get();
if (itemReturnSchema && !itemReturnSchema.sql.includes("'cancelled'")) {
  db.exec(`
    BEGIN IMMEDIATE;
    CREATE TABLE order_item_returns_rebuilt (
      order_item_id INTEGER PRIMARY KEY REFERENCES order_items(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'confirmed', 'cancelled')),
      requested_at TEXT NOT NULL,
      confirmed_at TEXT,
      cancelled_at TEXT
    );
    INSERT INTO order_item_returns_rebuilt (order_item_id, status, requested_at, confirmed_at)
      SELECT order_item_id, status, requested_at, confirmed_at FROM order_item_returns;
    DROP TABLE order_item_returns;
    ALTER TABLE order_item_returns_rebuilt RENAME TO order_item_returns;
    COMMIT;
  `);
}

db.exec(`
  INSERT OR IGNORE INTO order_item_reviews (order_item_id, rating, comment, created_at, updated_at)
  SELECT i.id, r.rating, r.comment, r.created_at, r.updated_at
  FROM order_reviews r
  JOIN order_items i ON i.order_id = r.order_id
`);
db.exec(`
  INSERT OR IGNORE INTO order_item_returns (order_item_id, status, requested_at, confirmed_at)
  SELECT i.id, r.status, r.requested_at, r.confirmed_at
  FROM order_returns r
  JOIN order_items i ON i.order_id = r.order_id
`);

const productCount = db.prepare('SELECT COUNT(*) AS count FROM products').get().count;
if (productCount === 0) {
  const addProduct = db.prepare(`
    INSERT INTO products (name, category, price, color, image, tag)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  for (const product of starterProducts) {
    addProduct.run(product.name, product.category, product.price, product.color, product.image, product.tag ?? null);
  }
}

db.prepare(`UPDATE products SET image = ? WHERE name = ? AND image = ?`)
  .run('photo-1793078479671-0ac8c7a6ff70', 'Ribbed Glass Carafe', 'photo-1513558161293-cdaf765edfd7');

export function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}
