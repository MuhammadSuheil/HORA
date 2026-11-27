import { drizzle } from 'drizzle-orm/better-sqlite3';
import Database from 'better-sqlite3';
import * as schema from './schema';
import { migrate } from './migrate';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';

export async function openDatabase(dbPath: string) {
  mkdirSync(path.dirname(dbPath), { recursive: true });
  const existed = existsSync(dbPath);
  const sqlite = new Database(dbPath);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');
  // WAL makes NORMAL durable across application crashes while keeping writes fast.
  sqlite.pragma('synchronous = NORMAL');
  sqlite.pragma('busy_timeout = 5000');
  if (existed && Number(sqlite.pragma('user_version', { simple: true })) < 1) {
    await sqlite.backup(`${dbPath}.before-studio-${Date.now()}.bak`);
  }
  migrate(sqlite);
  return { db: drizzle(sqlite, { schema }), sqlite };
}
