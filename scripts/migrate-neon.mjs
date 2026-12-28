import fs from "node:fs/promises";
import pg from "pg";

let connectionString = process.env.DATABASE_URL_UNPOOLED;
if (!connectionString) {
  try {
    const envFile = await fs.readFile(".env.local", "utf8");
    const match = envFile.match(/^DATABASE_URL_UNPOOLED=(.*)$/m);
    if (match) connectionString = match[1].replace(/^"|"$/g, "");
  } catch {}
}
if (!connectionString) throw new Error("DATABASE_URL_UNPOOLED is required.");

const migrationDirectory = new URL("../migrations/", import.meta.url);
const migrations = (await fs.readdir(migrationDirectory))
  .filter((name) => name.endsWith(".sql"))
  .sort();
const client = new pg.Client({ connectionString });

await client.connect();
try {
  for (const migration of migrations) {
    const sql = await fs.readFile(new URL(migration, migrationDirectory), "utf8");
    await client.query(sql);
    console.log(`Neon migration ${migration} completed.`);
  }
} finally {
  await client.end();
}
