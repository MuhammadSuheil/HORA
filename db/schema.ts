import { sqliteTable, text, integer, type AnySQLiteColumn } from 'drizzle-orm/sqlite-core';

// 1. Identity / User Settings
export const users = sqliteTable('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull().default('New User'),
  role: text('role').default(''),
  bio: text('bio').default(''),
  theme: text('theme').default('light'),
  accent: text('accent').notNull().default('#477869'),
  avatar: text('avatar'),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

// 2. Protocols (Habit Tracking)
export const protocols = sqliteTable('protocols', {
  id: text('id').primaryKey(), // Using UUID or cuid
  title: text('title').notNull(),
  group: text('group').notNull().default('General'),
  streak: integer('streak').default(0),
  rating: text('rating').default('D'), // SSS, SS, S, A, B, C, D, E
  targetDays: integer('target_days').notNull().default(7),
  color: text('color').notNull().default('#477869'),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

// 3. Protocol Logs
export const protocolLogs = sqliteTable('protocol_logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  protocolId: text('protocol_id').notNull().references(() => protocols.id, { onDelete: 'cascade' }),
  status: text('status').notNull(), // 'done', 'missed', 'rest'
  date: text('date').notNull(), // YYYY-MM-DD
});

// 4. Boards (Notes/Shelter Folders)
export const boards = sqliteTable('boards', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  color: text('color').notNull().default('#7c6af7'),
  isPinned: integer('is_pinned', { mode: 'boolean' }).default(false),
  orderIndex: integer('order_index').default(0),
  width: integer('width').default(260),
  height: integer('height').default(0),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

// 5. Notes / Items within Boards
export const notes = sqliteTable('notes', {
  id: text('id').primaryKey(),
  boardId: text('board_id').notNull().references(() => boards.id, { onDelete: 'cascade' }),
  parentId: text('parent_id').references((): AnySQLiteColumn => notes.id, { onDelete: 'cascade' }), // null = top-level, else id of parent folder note
  title: text('title').notNull(),
  content: text('content').default(''),
  tags: text('tags').notNull().default('[]'),
  dailyDate: text('daily_date'),
  type: text('type').notNull().default('note'), // 'note', 'todo', 'folder', 'attachment'
  isDone: integer('is_done', { mode: 'boolean' }).default(false),
  priority: text('priority').default('None'), // 'Urgent', 'High', 'Medium', 'Low', 'None'
  deadline: text('deadline'), // ISO string or null
  isPinned: integer('is_pinned', { mode: 'boolean' }).default(false),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

// 6. Trackers: customizable logs. Options and daily check-ins are small JSON arrays on the tracker.
export const trackers = sqliteTable('trackers', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  mode: text('mode').notNull().default('daily'), // 'daily' | 'list'
  color: text('color').notNull().default('#007aff'),
  icon: text('icon').notNull().default('check'),
  options: text('options').notNull().default('[]'),
  slots: text('slots').notNull().default('[]'),
  orderIndex: integer('order_index').default(0),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});

// 7. Tracker entries: one per day and check-in (daily), or one per item (list).
export const trackerEntries = sqliteTable('tracker_entries', {
  id: text('id').primaryKey(),
  trackerId: text('tracker_id').notNull().references(() => trackers.id, { onDelete: 'cascade' }),
  date: text('date').notNull(), // YYYY-MM-DD
  slotId: text('slot_id').notNull().default(''),
  optionId: text('option_id').notNull(),
  title: text('title').notNull().default(''),
  note: text('note').notNull().default(''),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});
