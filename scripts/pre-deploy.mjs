#!/usr/bin/env node
/**
 * Runs on Railway before a new version starts. A failure keeps the old version up.
 * Runs on every deploy, so it only lists migrations that are safe to repeat.
 */
import { readFile } from "node:fs/promises";
import postgres from "postgres";

const MIGRATIONS = ["0002_removed-links.sql", "0003_search-metrics.sql"];

const sql = postgres(process.env.DATABASE_URL, { max: 1 });
try {
  for (const name of MIGRATIONS) {
    await sql.unsafe(await readFile(new URL(`../drizzle/${name}`, import.meta.url), "utf8"));
    console.log(`Applied ${name}`);
  }
} finally {
  await sql.end();
}
