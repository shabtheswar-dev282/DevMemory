import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MemoryService } from "../src/domain/memoryService.js";
import type { Provenance } from "../src/domain/provenance.js";
import { createPool } from "../src/infra/db.js";
import { migrate } from "../src/infra/migrations.js";
import { PostgresEventRepository } from "../src/infra/postgresEventRepository.js";

// The migration and the SQL can only be checked against a real PostgreSQL.
// These tests create their own temporary database and drop it at the end,
// so the real project memory is never touched. Without PostgreSQL (Docker
// not running) they are reported as skipped.

const admin = createPool();
const available = await admin.query("SELECT 1").then(
  () => true,
  () => false
);

describe.skipIf(!available)("PostgreSQL storage (temporary database)", () => {
  const database = `devmemory_test_${randomUUID().replaceAll("-", "")}`;
  let pool: Pool;
  let applied: string[];

  beforeAll(async () => {
    await admin.query(`CREATE DATABASE ${database}`);
    pool = createPool(database);
    const current = await pool.query("SELECT current_database() AS name");
    if (current.rows[0].name !== database) throw new Error("not connected to the temporary database");

    // An event written before the migration existed.
    await pool.query(readFileSync("db/schema.sql", "utf-8"));
    await pool.query("INSERT INTO projects (id, name) VALUES ('old', 'old')");
    await pool.query(
      `INSERT INTO memory_events (project_id, event_type, payload)
       VALUES ('old', 'note_added', '{"title":"t","body":"b"}')`
    );
    applied = await migrate(pool);
  });

  afterAll(async () => {
    await pool?.end();
    await admin.query(`DROP DATABASE IF EXISTS ${database}`);
  });

  it("applies each migration once", async () => {
    expect(applied).toContain("001_actor_tagging.sql");
    expect(await migrate(pool)).toEqual([]);
  });

  it("keeps events from before the migration, with null provenance", async () => {
    const events = await new PostgresEventRepository(pool).listByProject("old");
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      payload: { title: "t", body: "b" },
      actor: null,
      clientName: null,
      clientVersion: null,
      sessionId: null,
    });
  });

  it("stores and reads back who wrote an event", async () => {
    const repository = new PostgresEventRepository(pool);
    const source: Provenance = {
      actor: "cursor",
      clientName: "cursor-vscode",
      clientVersion: "1.0.0",
      sessionId: randomUUID(),
    };
    await repository.ensureProject("new");
    const stored = await repository.append({
      projectId: "new",
      eventType: "note_added",
      payload: { title: "Deploy", body: "Fridays are frozen" },
      ...source,
    });

    expect(stored).toMatchObject(source);
    expect(await repository.listByProject("new")).toEqual([stored]);
    expect(await repository.search("new", "fridays")).toEqual([stored]);
  });

  it("stores and reads back what a decision is about", async () => {
    const repository = new PostgresEventRepository(pool);
    const service = new MemoryService(repository, [{ folder: "src/auth", component: "auth" }]);
    const source: Provenance = { actor: "cursor", clientName: "cursor-vscode", clientVersion: "1.0.0", sessionId: randomUUID() };
    const stored = await service.recordDecision(
      "subject",
      { title: "Use JWT", rationale: "Stateless", files: ["src/auth/"] },
      source
    );

    expect(stored.payload).toEqual({ title: "Use JWT", rationale: "Stateless", files: ["src/auth/"], components: ["auth"] });
    expect(await repository.listByProject("subject")).toEqual([stored]);
  });

  it.each(["actor", "client_name", "client_version", "session_id"])(
    "rejects a new event without %s",
    async (missing) => {
      const values: Record<string, string | null> = {
        actor: "cursor",
        client_name: "cursor-vscode",
        client_version: "1.0.0",
        session_id: randomUUID(),
        [missing]: null,
      };
      await expect(
        pool.query(
          `INSERT INTO memory_events
             (project_id, event_type, payload, actor, client_name, client_version, session_id)
           VALUES ('old', 'note_added', '{}', $1, $2, $3, $4)`,
          [values.actor, values.client_name, values.client_version, values.session_id]
        )
      ).rejects.toThrow("memory_events_provenance_required");
    }
  );
});

afterAll(() => admin.end());
