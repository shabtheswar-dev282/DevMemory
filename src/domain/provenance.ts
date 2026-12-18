/**
 * Who wrote an event (requirement R1): which agent, in which session.
 * The time is added by storage when the event is appended.
 */
export type Actor = "claude-code" | "cursor" | "scripted" | "unknown";

export interface Provenance {
  /** Normalised agent name, used to compare writers. */
  actor: Actor;
  /** Raw `clientInfo.name` and `clientInfo.version` from the MCP handshake. */
  clientName: string;
  clientVersion: string;
  /** One UUID per MCP connection. */
  sessionId: string;
}

/**
 * MCP `clientInfo.name` -> actor. These are the clients' own strings, not
 * guesses: "cursor-vscode" was read from Cursor's MCP logs, "claude-code"
 * from the VS Code extension's code (2.1.352).
 */
const ACTOR_BY_CLIENT_NAME = new Map<string, Actor>([
  ["claude-code", "claude-code"],
  ["cursor-vscode", "cursor"],
  ["devmemory-demo-client", "scripted"],
]);

/** An unmapped client becomes "unknown"; its raw name is still stored. */
export function actorFromClientName(clientName: string): Actor {
  return ACTOR_BY_CLIENT_NAME.get(clientName) ?? "unknown";
}
