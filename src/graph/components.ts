import { posix } from "node:path";

/** Everything inside `folder` belongs to `component`. Loaded by src/infra/config.ts. */
export interface ComponentRule {
  folder: string;
  component: string;
}

/** What a decision is about, worked out once and stored in the event. */
export interface DecisionSubject {
  files?: string[];
  components?: string[];
}

/**
 * Puts a path in one form, so the same file is written the same way by every
 * agent. Throws for a path that does not stay inside the project: it would
 * match no folder rule, and a full path would store the user's folder names.
 */
export function cleanPath(path: string): string {
  const cleaned = path.trim().replaceAll("\\", "/");
  if (/^(\/|[a-z]:|file:)/i.test(cleaned)) {
    throw new Error(`"${path}" is an absolute path. Give paths relative to the project root, e.g. "src/auth/login.ts".`);
  }
  // Whole segments only: "src/pages/[...slug].ts" is a normal file name.
  if (cleaned.split("/").includes("..")) {
    throw new Error(`"${path}" contains "..". Give paths relative to the project root, e.g. "src/auth/login.ts".`);
  }
  return posix.normalize(cleaned); // removes "./" and double slashes
}

/** The component of one clean path. The most specific (longest) folder wins. */
function componentOf(file: string, rules: ComponentRule[]): string | undefined {
  return rules
    .filter(({ folder }) => file === folder || file.startsWith(`${folder}/`))
    .sort((a, b) => b.folder.length - a.folder.length)[0]?.component;
}

/**
 * Works out the subject of a decision. An explicit component wins over the
 * folder rules, but only if it is a configured name: a free-text name such as
 * "authentication" would never match "auth", and the conflict would be missed.
 */
export function decisionSubject(
  input: { files?: string[]; component?: string },
  rules: ComponentRule[]
): DecisionSubject {
  const files = [...new Set((input.files ?? []).map(cleanPath))];
  const explicit = input.component?.trim().toLowerCase();

  let components: string[];
  if (explicit) {
    const known = [...new Set(rules.map((rule) => rule.component))].sort();
    if (!known.includes(explicit)) {
      const names = known.length ? `Valid names: ${known.join(", ")}.` : "No components are configured.";
      throw new Error(`Unknown component "${input.component}". ${names} Or leave component empty and give files.`);
    }
    components = [explicit];
  } else {
    components = [...new Set(files.flatMap((file) => componentOf(file, rules) ?? []))].sort();
  }

  return {
    ...(files.length > 0 && { files }),
    ...(components.length > 0 && { components }),
  };
}
