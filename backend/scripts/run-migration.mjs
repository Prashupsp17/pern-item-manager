/**
 * Run a SQL migration file against DATABASE_URL (Neon / local).
 *
 * Usage (from backend/):
 *   node scripts/run-migration.mjs sql/004_lic_schemes.sql
 */
import dotenv from 'dotenv';
import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: join(root, '.env') });

const fileArg = process.argv[2];
if (!fileArg) {
  console.error('Usage: node scripts/run-migration.mjs sql/<file>.sql');
  process.exit(1);
}

const sqlPath = join(root, fileArg);
const sql = readFileSync(sqlPath, 'utf8');

const connectionString = process.env.DATABASE_URL;
const useSsl =
  process.env.DATABASE_SSL === 'true' ||
  Boolean(connectionString?.includes('neon.tech'));
const ssl = useSsl ? { rejectUnauthorized: false } : undefined;

const client = new pg.Client(
  connectionString ? { connectionString, ssl } : undefined,
);

await client.connect();
try {
  await client.query(sql);
  console.log(`OK: ran ${fileArg}`);
} finally {
  await client.end();
}