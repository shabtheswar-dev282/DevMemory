import { describe, expect, it } from "vitest";
import { cleanPath, decisionSubject, type ComponentRule } from "../src/graph/components.js";

const rules: ComponentRule[] = [
  { folder: "src", component: "core" },
  { folder: "src/auth", component: "auth" },
  { folder: "api", component: "api" },
];

const componentsOf = (...files: string[]) => decisionSubject({ files }, rules).components;

describe("folder rules: files to components", () => {
  it.each(["src/auth/login.ts", "src/auth/jwt/sign.ts", "src/auth/", "src/auth", "./src/auth/login.ts", "src\\auth\\login.ts"])(
    "maps %s to auth",
    (file) => expect(componentsOf(file)).toEqual(["auth"])
  );

  it("does not confuse a folder with another that starts with the same letters", () => {
    expect(componentsOf("src/authx/login.ts")).toEqual(["core"]);
    expect(componentsOf("apix/routes.ts")).toBeUndefined();
  });

  it("uses the most specific folder, whatever the order of the rules", () => {
    const files = ["src/auth/login.ts"];
    expect(decisionSubject({ files }, rules).components).toEqual(["auth"]);
    expect(decisionSubject({ files }, [...rules].reverse()).components).toEqual(["auth"]);
  });

  it("keeps every component the files touch, once each", () => {
    expect(componentsOf("src/auth/a.ts", "api/routes.ts", "src/auth/b.ts")).toEqual(["api", "auth"]);
  });

  it("keeps the files but gives no component when no rule matches", () => {
    expect(decisionSubject({ files: ["docs/intro.md"] }, rules)).toEqual({ files: ["docs/intro.md"] });
  });

  it("stores the same file once, however it was written", () => {
    const files = ["src/auth/a.ts", "./src/auth/a.ts", "src\\auth\\a.ts"];
    expect(decisionSubject({ files }, rules).files).toEqual(["src/auth/a.ts"]);
  });
});

describe("explicit component", () => {
  it("wins over the folder rules", () => {
    expect(decisionSubject({ files: ["src/auth/a.ts"], component: "api" }, rules)).toEqual({
      files: ["src/auth/a.ts"],
      components: ["api"],
    });
  });

  it("matches a configured name in any case and is stored in lower case", () => {
    expect(decisionSubject({ component: " Auth " }, rules)).toEqual({ components: ["auth"] });
  });

  it("is rejected with the valid names when it is not configured, even if the files match", () => {
    expect(() => decisionSubject({ files: ["src/auth/a.ts"], component: "authentication" }, rules)).toThrow(
      'Unknown component "authentication". Valid names: api, auth, core.'
    );
  });

  it("is rejected when no components are configured", () => {
    expect(() => decisionSubject({ component: "auth" }, [])).toThrow("No components are configured");
  });

  it("counts as not given when it is empty", () => {
    expect(decisionSubject({ files: ["src/auth/a.ts"], component: "" }, rules).components).toEqual(["auth"]);
    expect(decisionSubject({}, rules)).toEqual({});
  });
});

describe("cleanPath", () => {
  it.each(["C:\\Users\\me\\app\\src\\a.ts", "c:/app/src/a.ts", "/home/me/app/src/a.ts", "\\\\server\\app\\a.ts", "file:///c:/app/a.ts"])(
    "rejects the absolute path %s",
    (path) => expect(() => cleanPath(path)).toThrow("is an absolute path. Give paths relative to the project root")
  );

  it.each(["../other/a.ts", "src/../../a.ts", "src/auth/..", "src\\..\\a.ts"])('rejects %s because of ".."', (path) =>
    expect(() => cleanPath(path)).toThrow('contains ".."')
  );

  it("accepts dots that are part of a file name", () => {
    expect(cleanPath("src/pages/[...slug].ts")).toBe("src/pages/[...slug].ts");
  });
});
