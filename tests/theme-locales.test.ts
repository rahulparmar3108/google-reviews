import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function resolveKey(obj: Record<string, unknown>, dottedKey: string): unknown {
  return dottedKey.split(".").reduce<unknown>((acc, part) => {
    if (acc && typeof acc === "object" && part in acc) {
      return (acc as Record<string, unknown>)[part];
    }
    return undefined;
  }, obj);
}

describe("theme app extension locales", () => {
  const extDir = path.resolve(process.cwd(), "extensions/google-reviews");
  const blocksDir = path.join(extDir, "blocks");
  const blockFiles = fs
    .readdirSync(blocksDir)
    .filter((f) => f.endsWith(".liquid"));

  const storefrontLocale = JSON.parse(
    fs.readFileSync(path.join(extDir, "locales/en.default.json"), "utf8"),
  ) as Record<string, unknown>;

  const schemaLocale = JSON.parse(
    fs.readFileSync(path.join(extDir, "locales/en.default.schema.json"), "utf8"),
  ) as Record<string, unknown>;

  it("defines every schema t: key in en.default.schema.json", () => {
    for (const file of blockFiles) {
      const content = fs.readFileSync(path.join(blocksDir, file), "utf8");
      const matches = content.matchAll(/"t:([^"]+)"/g);
      for (const match of matches) {
        const key = match[1];
        expect(
          resolveKey(schemaLocale, key),
          `Missing schema key "${key}" in ${file}`,
        ).toEqual(expect.any(String));
      }
    }
  });

  it("defines every Liquid | t key in en.default.json", () => {
    for (const file of blockFiles) {
      const content = fs.readFileSync(path.join(blocksDir, file), "utf8");
      const matches = content.matchAll(/\{\{\s*'([^']+)'\s*\|\s*t\s*\}\}/g);
      for (const match of matches) {
        const key = match[1];
        expect(
          resolveKey(storefrontLocale, key),
          `Missing storefront key "${key}" in ${file}`,
        ).toEqual(expect.any(String));
      }
    }
  });
});
