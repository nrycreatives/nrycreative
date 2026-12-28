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

const sql = await fs.readFile(new URL("../migrations/001_portfolio.sql", import.meta.url), "utf8");
const client = new pg.Client({ connectionString });

await client.connect();
try {
  await client.query(sql);
  console.log("Neon migration 001_portfolio completed.");
} finally {
  await client.end();
}
