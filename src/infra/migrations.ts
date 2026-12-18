import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import type { Pool } from "pg";

const DB_DIR = fileURLToPath(new URL("../../db", import.meta.url));

/**
 * Brings the database up to date: the base schema first, then every file in
 * db/migrations in name order. schema_migrations remembers what has been
 * applied, so each migration runs exactly once. Returns the new ones.
 */
export async function migrate(pool: Pool): Promise<string[]> {
  await pool.query(readFileSync(join(DB_DIR, "schema.sql"), "utf-8"));
  await pool.query(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
       name        TEXT PRIMARY KEY,
       applied_at  TIMESTAMPTZ NOT NULL DEFAULT now()
     )`
  );

  const done = await pool.query<{ name: string }>("SELECT name FROM schema_migrations");
  const applied = new Set(done.rows.map((r) => r.name));
  const pending = readdirSync(join(DB_DIR, "migrations"))
    .filter((name) => name.endsWith(".sql") && !applied.has(name))
    .sort();

  for (const name of pending) {
    const sql = readFileSync(join(DB_DIR, "migrations", name), "utf-8");
    const client = await pool.connect();
    try {
      // One transaction per migration: it applies completely or not at all.
      await client.query("BEGIN");
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [name]);
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  return pending;
}
