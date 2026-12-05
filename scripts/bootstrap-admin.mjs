// Creates the first ADMIN account from ADMIN_USERNAME / ADMIN_INITIAL_PASSWORD (env only).
// The password is hashed with Argon2id; the plain value is never stored.
import "dotenv/config";
import pg from "pg";
import { hash } from "@node-rs/argon2";
import { pathToFileURL } from "node:url";

export async function bootstrapAdmin(client) {
  const username = process.env.ADMIN_USERNAME?.trim();
  const password = process.env.ADMIN_INITIAL_PASSWORD;
  if (!username || !password) {
    console.log("• ADMIN_USERNAME / ADMIN_INITIAL_PASSWORD not set — admin bootstrap skipped");
    return;
  }
  const existing = await client.query("SELECT id FROM users WHERE lower(username) = lower($1)", [username]);
  if (existing.rowCount) {
    console.log(`• admin "${username}" already exists — not modified`);
    return;
  }
  const passwordHash = await hash(password, { algorithm: 2, memoryCost: 19456, timeCost: 2, parallelism: 1 });
  await client.query(
    `INSERT INTO users (username, name, password_hash, role, must_change_password) VALUES ($1, $1, $2, 'ADMIN', $3)`,
    [username, passwordHash, process.env.ADMIN_REQUIRE_PASSWORD_CHANGE === "true"],
  );
  console.log(`✔ admin "${username}" created`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = process.env.DATABASE_URL;
  if (!url) { console.error("DATABASE_URL is not set"); process.exit(1); }
  const client = new pg.Client({ connectionString: url, ssl: /localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false } });
  await client.connect();
  try { await bootstrapAdmin(client); } finally { await client.end(); }
}
