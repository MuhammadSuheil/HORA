interface MigrationDatabase {
  exec(sql: string): unknown;
  prepare(sql: string): { all(): unknown[] };
}
/** Additive migrations preserve the existing local workspace. Call after backing it up. */
export function migrate(sqlite: MigrationDatabase) {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL DEFAULT '', role TEXT DEFAULT '', bio TEXT DEFAULT '', theme TEXT DEFAULT 'light', avatar TEXT, created_at INTEGER);
    CREATE TABLE IF NOT EXISTS protocols (id TEXT PRIMARY KEY, title TEXT NOT NULL, "group" TEXT NOT NULL DEFAULT 'General', streak INTEGER DEFAULT 0, rating TEXT DEFAULT 'E', created_at INTEGER);
    CREATE TABLE IF NOT EXISTS protocol_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, protocol_id TEXT NOT NULL REFERENCES protocols(id) ON DELETE CASCADE, status TEXT NOT NULL, date TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS boards (id TEXT PRIMARY KEY, title TEXT NOT NULL, color TEXT NOT NULL DEFAULT '#477869', is_pinned INTEGER DEFAULT 0, created_at INTEGER);
    CREATE TABLE IF NOT EXISTS notes (id TEXT PRIMARY KEY, board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE, title TEXT NOT NULL, content TEXT DEFAULT '', type TEXT NOT NULL DEFAULT 'note', is_pinned INTEGER DEFAULT 0, created_at INTEGER, updated_at INTEGER);
    CREATE TABLE IF NOT EXISTS trackers (id TEXT PRIMARY KEY, title TEXT NOT NULL, mode TEXT NOT NULL DEFAULT 'daily', color TEXT NOT NULL DEFAULT '#007aff', icon TEXT NOT NULL DEFAULT 'check', options TEXT NOT NULL DEFAULT '[]', slots TEXT NOT NULL DEFAULT '[]', order_index INTEGER DEFAULT 0, created_at INTEGER);
    CREATE TABLE IF NOT EXISTS tracker_entries (id TEXT PRIMARY KEY, tracker_id TEXT NOT NULL REFERENCES trackers(id) ON DELETE CASCADE, date TEXT NOT NULL, slot_id TEXT NOT NULL DEFAULT '', option_id TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', created_at INTEGER, updated_at INTEGER);
  `);
  const additions: Record<string, Record<string, string>> = {
    users: { accent: "TEXT NOT NULL DEFAULT '#477869'" },
    protocols: { target_days: 'INTEGER NOT NULL DEFAULT 7', color: "TEXT NOT NULL DEFAULT '#477869'" },
    boards: { order_index: 'INTEGER DEFAULT 0', width: 'INTEGER DEFAULT 320', height: 'INTEGER DEFAULT 300' },
    notes: { parent_id: 'TEXT REFERENCES notes(id) ON DELETE CASCADE', is_done: 'INTEGER DEFAULT 0', priority: "TEXT DEFAULT 'None'", deadline: 'TEXT', tags: "TEXT NOT NULL DEFAULT '[]'", daily_date: 'TEXT' },
  };
  sqlite.exec('BEGIN IMMEDIATE');
  try {
    for (const [table, columns] of Object.entries(additions)) {
      const present = new Set((sqlite.prepare(`PRAGMA table_info(${table})`).all() as {name: string}[]).map(row => row.name));
      for (const [column, definition] of Object.entries(columns)) if (!present.has(column)) sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
    sqlite.exec('CREATE INDEX IF NOT EXISTS notes_board_idx ON notes(board_id); CREATE INDEX IF NOT EXISTS notes_parent_idx ON notes(parent_id); CREATE INDEX IF NOT EXISTS logs_protocol_date_idx ON protocol_logs(protocol_id,date); CREATE INDEX IF NOT EXISTS notes_daily_idx ON notes(daily_date); CREATE INDEX IF NOT EXISTS tracker_entries_idx ON tracker_entries(tracker_id,date); PRAGMA user_version = 1; COMMIT;');
  } catch (error) { sqlite.exec('ROLLBACK'); throw error; }
}
