import { Pool, type PoolConfig } from "pg";

/**
 * Builds a Postgres connection pool from environment variables.
 * Accepts either a single DATABASE_URL, or discrete PG* variables —
 * whichever is set. See .env.example for both forms.
 * `database` overrides only the database name (used by the tests, which
 * run in a temporary database).
 */
export function createPool(database?: string): Pool {
  let connectionString = process.env.DATABASE_URL;
  if (connectionString && database) {
    const url = new URL(connectionString);
    url.pathname = `/${database}`;
    connectionString = url.toString();
  }

  const config: PoolConfig = connectionString
    ? { connectionString }
    : {
        host: process.env.PGHOST ?? "localhost",
        port: Number(process.env.PGPORT ?? 5432),
        user: process.env.PGUSER ?? "postgres",
        password: process.env.PGPASSWORD ?? "postgres",
        database: database ?? process.env.PGDATABASE ?? "devmemory",
      };

  const pool = new Pool(config);

  pool.on("error", (err) => {
    // A background client emitted an error (e.g. connection dropped).
    // Log and keep the process alive; the pool will hand out a fresh
    // connection on the next query.
    console.error("[db] unexpected error on idle client", err);
  });

  return pool;
}
