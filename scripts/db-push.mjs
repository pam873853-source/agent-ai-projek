// Applies database/schema.sql to DATABASE_URL (idempotent) and bootstraps the admin account.
import "dotenv/config";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import pg from "pg";
import { bootstrapAdmin } from "./bootstrap-admin.mjs";

const dir = path.dirname(fileURLToPath(import.meta.url));
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Copy .env.example to .env and fill it in.");
  process.exit(1);
}
const sql = readFileSync(path.join(dir, "..", "database", "schema.sql"), "utf8");
const client = new pg.Client({ connectionString: url, ssl: /localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false } });
await client.connect();
try {
  await client.query(sql);
  console.log("✔ schema.sql applied");
  await bootstrapAdmin(client);
} finally {
  await client.end();
}
