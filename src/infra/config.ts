import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { cleanPath, type ComponentRule } from "../graph/components.js";

// Found from this file, not from the folder the agent was started in, so
// every agent uses the same rules.
const CONFIG_PATH = fileURLToPath(new URL("../../devmemory.config.json", import.meta.url));

const configSchema = z.strictObject({
  components: z.record(z.string(), z.string().trim().toLowerCase().min(1)),
});

/** "src/auth/**" -> "src/auth" */
function folderOf(pattern: string): string {
  const folder = /^([^*]*[^*/])\/\*\*$/.exec(pattern)?.[1];
  if (!folder) throw new Error(`"${pattern}" must be a folder followed by "/**", e.g. "src/auth/**"`);
  return cleanPath(folder);
}

/**
 * Reads the folder rules from devmemory.config.json. No file means no rules;
 * a broken file stops the server with a message that says what is wrong,
 * because wrong rules would be stored in events that can never be edited.
 */
export function loadComponentRules(path: string = CONFIG_PATH): ComponentRule[] {
  let text: string;
  try {
    text = readFileSync(path, "utf-8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }

  try {
    const { components } = configSchema.parse(JSON.parse(text));
    return Object.entries(components).map(([pattern, component]) => ({
      folder: folderOf(pattern),
      component,
    }));
  } catch (err) {
    const reason = err instanceof z.ZodError ? z.prettifyError(err) : (err as Error).message;
    throw new Error(`Invalid config file ${path}: ${reason}`);
  }
}
