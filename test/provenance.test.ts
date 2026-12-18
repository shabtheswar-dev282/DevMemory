import { describe, expect, it } from "vitest";
import { actorFromClientName } from "../src/domain/provenance.js";

describe("actorFromClientName", () => {
  it.each([
    ["claude-code", "claude-code"],
    ["cursor-vscode", "cursor"],
    ["devmemory-demo-client", "scripted"],
  ])("maps the handshake name %s to the actor %s", (clientName, actor) => {
    expect(actorFromClientName(clientName)).toBe(actor);
  });

  it.each(["some-other-client", "Claude-Code", "", "constructor"])(
    "maps the unmapped name %j to unknown instead of guessing",
    (clientName) => {
      expect(actorFromClientName(clientName)).toBe("unknown");
    }
  );
});
