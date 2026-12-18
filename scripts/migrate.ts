import "dotenv/config";
import { createPool } from "../src/infra/db.js";
import { migrate } from "../src/infra/migrations.js";

async function main() {
  const pool = createPool();
  try {
    const applied = await migrate(pool);
    console.log(`[migrate] schema up to date; new migrations: ${applied.join(", ") || "none"}`);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("[migrate] failed", err);
  process.exit(1);
});
