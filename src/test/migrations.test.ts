// @vitest-environment node
/// <reference types="node" />
import { DatabaseSync } from 'node:sqlite';
import { expect, it } from 'vitest';
import { migrate } from '../../db/migrate';
it('opens a fresh database and can migrate twice', () => {
  const sqlite = new DatabaseSync(':memory:'); migrate(sqlite); migrate(sqlite);
  const tables = sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(row => row.name);
  expect(tables).toEqual(expect.arrayContaining(['boards', 'notes', 'protocols', 'protocol_logs', 'users', 'trackers', 'tracker_entries'])); sqlite.close();
});
it('upgrades an old workspace without changing stored writing', () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec("CREATE TABLE boards (id TEXT PRIMARY KEY,title TEXT NOT NULL,color TEXT,is_pinned INTEGER,created_at INTEGER); CREATE TABLE notes (id TEXT PRIMARY KEY,board_id TEXT,title TEXT,content TEXT,type TEXT,is_pinned INTEGER,created_at INTEGER,updated_at INTEGER); INSERT INTO boards VALUES ('b','Old board','#477869',0,0); INSERT INTO notes VALUES ('n','b','Keep me','Original writing','note',0,0,0);");
  migrate(sqlite);
  expect(sqlite.prepare('SELECT content,tags,daily_date FROM notes').get()).toMatchObject({ content: 'Original writing', tags: '[]', daily_date: null });
  expect(sqlite.prepare('SELECT width,height,order_index FROM boards').get()).toMatchObject({ width: 320, height: 300, order_index: 0 }); sqlite.close();
});
