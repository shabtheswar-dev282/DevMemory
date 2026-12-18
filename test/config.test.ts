import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadComponentRules } from "../src/infra/config.js";

describe("loadComponentRules", () => {
  let folder: string;

  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), "devmemory-config-"));
  });
  afterAll(() => rmSync(folder, { recursive: true }));

  const load = (content: string) => {
    const path = join(folder, "config.json");
    writeFileSync(path, content);
    return loadComponentRules(path);
  };

  it("reads the project's own config file", () => {
    expect(loadComponentRules()).toContainEqual({ folder: "src/auth", component: "auth" });
  });

  it("stores component names in lower case", () => {
    expect(load('{ "components": { "./src/auth/**": " Auth " } }')).toEqual([{ folder: "src/auth", component: "auth" }]);
  });

  it("means no rules when there is no file", () => {
    expect(loadComponentRules(join(folder, "missing.json"))).toEqual([]);
  });

  it.each([
    ["broken JSON", "{ components", "JSON"],
    ["a misspelt key", '{ "component": {} }', "component"],
    ["a rule without /**", '{ "components": { "src/auth": "auth" } }', 'must be a folder followed by "/**"'],
    ["a wildcard inside the folder", '{ "components": { "src/*/auth/**": "auth" } }', 'must be a folder followed by "/**"'],
    ["an absolute folder", '{ "components": { "C:/app/src/**": "app" } }', "is an absolute path"],
    ["an empty component name", '{ "components": { "src/auth/**": " " } }', "components"],
  ])("rejects %s and names the file", (_case, content, reason) => {
    expect(() => load(content)).toThrow("config.json");
    expect(() => load(content)).toThrow(reason);
  });
});
