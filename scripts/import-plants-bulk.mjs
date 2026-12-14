#!/usr/bin/env node
/**
 * Merge a local plant fixture into the catalog.
 *
 * Reads data/plants-bulk.json and appends any plants whose scientific name
 * (latin) is not already in data/plants.v1.json. The catalog is rewritten
 * and `npm run plants:import` must be run afterwards to regenerate
 * src/lib/plants.generated.ts.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const catalogPath = join(root, "data", "plants.v1.json");
const fixturePath = join(root, "data", "plants-bulk.json");

function main() {
  const catalog = JSON.parse(readFileSync(catalogPath, "utf8"));
  const plants = catalog.plants;
  const seen = new Set(plants.map((p) => String(p.latin).toLowerCase()));
  let added = 0;
  let skipped = 0;

  const fixture = JSON.parse(readFileSync(fixturePath, "utf8"));
  for (const row of fixture.plants) {
    if (seen.has(String(row.latin).toLowerCase())) {
      skipped++;
      continue;
    }
    seen.add(String(row.latin).toLowerCase());
    plants.push(row);
    added++;
  }

  const out = { version: catalog.version ?? 1, plants };
  writeFileSync(catalogPath, JSON.stringify(out, null, 2) + "\n");
  console.log(
    `[plants:bulk] ${plants.length} plants total (${added} added, ${skipped} skipped)`,
  );
}

main();
