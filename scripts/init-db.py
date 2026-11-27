import sqlite3
from pathlib import Path

db_path = Path(__file__).resolve().parent.parent / 'hora.db'
conn = sqlite3.connect(db_path)
cur = conn.cursor()

cur.execute("""
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL DEFAULT 'New User',
  role TEXT DEFAULT '',
  bio TEXT DEFAULT '',
  theme TEXT DEFAULT 'light',
  avatar TEXT,
  created_at INTEGER
)
""")

cur.execute("""
CREATE TABLE IF NOT EXISTS protocols (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  "group" TEXT NOT NULL DEFAULT 'General',
  streak INTEGER DEFAULT 0,
  rating TEXT DEFAULT 'D',
  created_at INTEGER
)
""")

cur.execute("""
CREATE TABLE IF NOT EXISTS protocol_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  protocol_id TEXT NOT NULL REFERENCES protocols(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  date TEXT NOT NULL
)
""")

cur.execute("""
CREATE TABLE IF NOT EXISTS boards (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#7c6af7',
  is_pinned INTEGER DEFAULT 0,
  created_at INTEGER
)
""")

cur.execute("""
CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY,
  board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  content TEXT DEFAULT '',
  type TEXT NOT NULL DEFAULT 'note',
  is_pinned INTEGER DEFAULT 0,
  created_at INTEGER,
  updated_at INTEGER
)
""")

conn.commit()
conn.close()

print("All tables created successfully!")
conn2 = sqlite3.connect(db_path)
for row in conn2.execute("SELECT name FROM sqlite_master WHERE type='table'"):
    print(" -", row[0])
conn2.close()
