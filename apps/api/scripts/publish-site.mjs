import { cp, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(scriptDir, "../public");
const outDir = path.join(scriptDir, "../../web/out");

// The food-search playground is an API page, not part of the marketing export.
const keep = new Set(["dev"]);

let exported;
try {
  exported = await readdir(outDir);
} catch {
  console.error("Missing apps/web/out. Run npm run site:build first.");
  process.exit(1);
}

if (exported.length === 0) {
  console.error("apps/web/out is empty. The marketing export did not produce files.");
  process.exit(1);
}

const existing = await readdir(publicDir);
await Promise.all(
  existing
    .filter((name) => !keep.has(name))
    .map((name) => rm(path.join(publicDir, name), { recursive: true, force: true })),
);

await cp(outDir, publicDir, { recursive: true });
console.log(`Published marketing site into ${path.relative(process.cwd(), publicDir)}`);
