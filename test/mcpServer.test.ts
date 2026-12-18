import { beforeEach, describe, expect, it, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { MemoryService } from "../src/domain/memoryService.js";
import { InMemoryEventRepository } from "../src/infra/inMemoryEventRepository.js";
import { buildMcpServer, logClientOnConnect } from "../src/mcp/server.js";

// Real MCP handshakes over the SDK's in-memory transport: the client
// announces its clientInfo, and the server must use exactly that.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

async function connectClient(server: McpServer, name: string, version: string): Promise<Client> {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name, version });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  return client;
}

describe("logClientOnConnect", () => {
  it("logs the name and version the client sends in the MCP handshake", async () => {
    const server = buildMcpServer(new MemoryService(new InMemoryEventRepository()));
    const messages: string[] = [];
    logClientOnConnect(server, (message) => messages.push(message));

    const client = await connectClient(server, "test-client", "9.9.9");

    await vi.waitFor(() => expect(messages).toHaveLength(1));
    expect(messages[0]).toBe('[devmemory] client connected: {"name":"test-client","version":"9.9.9"}');

    await client.close();
  });
});

describe("provenance on writes (R1)", () => {
  let repository: InMemoryEventRepository;

  // Each connection gets its own server over the shared memory, the way
  // each agent starts its own server process over the shared database.
  const connect = (name: string, version: string) =>
    connectClient(buildMcpServer(new MemoryService(repository)), name, version);

  beforeEach(() => {
    repository = new InMemoryEventRepository();
  });

  it("tags every write tool's event with actor, client name, client version and session", async () => {
    const client = await connect("cursor-vscode", "1.0.0");
    const writes: Array<[tool: string, args: Record<string, string>]> = [
      ["record_decision", { title: "Use JWT", rationale: "Stateless" }],
      ["report_bug", { bug_id: "BUG-1", title: "Crash", description: "NPE" }],
      ["resolve_bug", { bug_id: "BUG-1", resolution: "Null check" }],
      ["add_todo", { todo_id: "T-1", title: "Write tests" }],
      ["complete_todo", { todo_id: "T-1" }],
      ["add_note", { title: "Deploy", body: "Fridays are frozen" }],
    ];
    for (const [name, args] of writes) {
      const result = await client.callTool({ name, arguments: { project_id: "p", ...args } });
      expect(result.isError, name).toBeFalsy();
    }

    const events = await repository.listByProject("p");
    expect(events).toHaveLength(writes.length);
    for (const event of events) {
      expect(event).toMatchObject({ actor: "cursor", clientName: "cursor-vscode", clientVersion: "1.0.0" });
      expect(event.sessionId).toMatch(UUID);
    }
    expect(new Set(events.map((e) => e.sessionId)).size).toBe(1);
  });

  it("gives each connection its own session id, even for the same agent", async () => {
    const note = { name: "add_note", arguments: { project_id: "p", title: "a", body: "b" } };
    for (const name of ["claude-code", "claude-code", "cursor-vscode"]) {
      await (await connect(name, "1.0.0")).callTool(note);
    }

    const events = await repository.listByProject("p");
    expect(events.map((e) => e.actor)).toEqual(["claude-code", "claude-code", "cursor"]);
    expect(new Set(events.map((e) => e.sessionId)).size).toBe(3);
  });

  it("takes the actor from the handshake, not from what the agent claims", async () => {
    const client = await connect("cursor-vscode", "1.0.0");
    await client.callTool({
      name: "add_note",
      arguments: { project_id: "p", title: "a", body: "b", actor: "claude-code" },
    });

    const [event] = await repository.listByProject("p");
    expect(event.actor).toBe("cursor");
  });

  it("stores an unmapped client as unknown but keeps its raw name", async () => {
    const client = await connect("new-agent", "3.2.1");
    await client.callTool({ name: "add_note", arguments: { project_id: "p", title: "a", body: "b" } });

    const [event] = await repository.listByProject("p");
    expect(event).toMatchObject({ actor: "unknown", clientName: "new-agent", clientVersion: "3.2.1" });
  });
});
