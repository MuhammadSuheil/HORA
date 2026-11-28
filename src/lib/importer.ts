/*
 * Plans an import of Markdown files — a single note, a few dropped files, or a whole Obsidian vault — without
 * touching the workspace. The plan lists boards and items (with ids chosen up front, so links can point at them
 * before they exist); applying it is a separate step.
 *
 * Mapping:
 * - Vault import: the vault's top-level folders become boards; deeper folders become folders inside them; notes in
 *   the vault root go to a board named after the vault.
 * - Import into a board: everything lands in that board, folders included.
 * - Images (PNG, JPEG, GIF, WebP up to 10 MB) are stored. Other files are linked by path when it's known (desktop),
 *   and skipped otherwise. An image or file that a note references moves next to that note, into "Attachments".
 * - Obsidian syntax is rewritten: ![[image.png]] and ![](path) embeds, [text](other.md) links, and frontmatter and
 *   #inline tags. [[Wiki links]] already work as they are.
 */
import { ATTACHMENT_SCHEME, BOARD_COLORS, fileExtension, type ItemType } from './model';

export const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp']);
export const MARKDOWN_EXTENSIONS = new Set(['md', 'markdown', 'mdown', 'mkd', 'txt']);
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const ATTACHMENTS_FOLDER = 'Attachments';

export type SourceKind = 'markdown' | 'image' | 'file';
/** One file to import. `path` is relative and '/'-separated (e.g. "Vault/Projects/Plan.md"). */
export interface SourceFile { path: string; size: number; text?: string; dataUrl?: string; absolutePath?: string }
export interface PlannedBoard { id: string; title: string; color: string }
export interface PlannedItem { id: string; boardId: string; parentId: string | null; type: ItemType; title: string; content: string; tags: string[] }
export interface ImportPlan {
  boards: PlannedBoard[];
  /** Ordered so that every folder comes before what it contains. */
  items: PlannedItem[];
  counts: { notes: number; images: number; files: number; folders: number };
  skipped: string[];
}
export interface ImportOptions {
  newId(): string;
  /** Put everything into this existing board instead of creating boards from folders. */
  targetBoardId?: string;
  /** Existing folders by board, so "Attachments" and repeated imports reuse them: boardId → (folder path → id). */
  existingFolders?: Map<string, Map<string, string>>;
  /** Existing boards by lowercase title: a folder with the same name imports into that board. */
  existingBoards?: Map<string, string>;
  /** Title for a board holding notes that sit at the vault root (or loose files). */
  rootTitle?: string;
}

/** What a file becomes: a note, a stored image, or a linked file (null when it can't be imported here). */
export function kindOf(file: Pick<SourceFile, 'path' | 'size' | 'absolutePath'>): SourceKind | null {
  const extension = fileExtension(baseName(file.path));
  if (MARKDOWN_EXTENSIONS.has(extension)) return 'markdown';
  if (IMAGE_EXTENSIONS.has(extension) && file.size <= MAX_IMAGE_BYTES) return 'image';
  return file.absolutePath ? 'file' : null;
}
const baseName = (path: string) => path.slice(path.lastIndexOf('/') + 1);
const stem = (name: string) => { const dot = name.lastIndexOf('.'); return dot > 0 ? name.slice(0, dot) : name; };
const directory = (path: string) => path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
const normalize = (path: string) => path.replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/{2,}/g, '/');
const hidden = (path: string) => path.split('/').some(segment => segment.startsWith('.') || segment === '__MACOSX');
const clip = (value: string, max: number) => value.length > max ? value.slice(0, max) : value;
/** Resolves "./a/../b.png" style paths against a directory. */
function join(base: string, relative: string): string {
  const parts = base ? base.split('/') : [];
  for (const part of relative.split('/')) { if (part === '..') parts.pop(); else if (part && part !== '.') parts.push(part); }
  return parts.join('/');
}
const decode = (value: string) => { try { return decodeURI(value); } catch { return value; } };

/** YAML frontmatter at the very top: `---` … `---`. Returns its body (or null) and its tags. */
export function frontmatter(text: string): { body: string | null; tags: string[] } {
  const match = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text); if (!match) return { body: null, tags: [] };
  const body = match[1]; const tags: string[] = []; const lines = body.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const field = /^(tags?|keywords)\s*:\s*(.*)$/i.exec(lines[i]); if (!field) continue;
    const value = field[2].trim();
    if (value) tags.push(...value.replace(/^\[|\]$/g, '').split(','));
    else for (let j = i + 1; j < lines.length && /^\s*-\s+/.test(lines[j]); j++) tags.push(lines[j].replace(/^\s*-\s+/, ''));
  }
  return { body, tags: tags.map(tag => tag.trim().replace(/^["']|["']$/g, '').replace(/^#/, '')).filter(Boolean) };
}
/**
 * Splits YAML frontmatter from a note for display: simple `key: value` pairs (lists joined with commas) and the
 * Markdown that follows. Anything it can't read stays visible in the body.
 */
export function splitFrontmatter(text: string): { properties: [string, string][]; body: string } {
  const match = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text); if (!match) return { properties: [], body: text };
  const properties: [string, string][] = []; const lines = match[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const field = /^([A-Za-z0-9_][\w -]*?)\s*:\s*(.*)$/.exec(lines[i]); if (!field) continue;
    let value = field[2].trim();
    if (!value) { const items: string[] = []; while (i + 1 < lines.length && /^\s*-\s+/.test(lines[i + 1])) items.push(lines[++i].replace(/^\s*-\s+/, '')); value = items.join(', '); }
    properties.push([field[1], value.replace(/^\[|\]$/g, '').replace(/^["']|["']$/g, '')]);
  }
  return { properties, body: text.slice(match[0].length) };
}
/** #tags in the text, outside code. Headings ("# Title") and numbers ("#1") are not tags. */
export function inlineTags(text: string): string[] {
  return [...outsideCode(text).matchAll(/(?:^|[\s(])#([\p{L}\p{N}_/-]*\p{L}[\p{L}\p{N}_/-]*)/gu)].map(match => match[1]);
}
/** The text with fenced and inline code blanked out, for scanning. */
const outsideCode = (text: string) => text.replace(/```[\s\S]*?```|~~~[\s\S]*?~~~/g, ' ').replace(/`[^`\n]*`/g, ' ');
/** Applies `rewrite` to everything outside fenced code blocks and inline code. */
export function rewriteOutsideCode(text: string, rewrite: (chunk: string) => string): string {
  return text.split(/(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]*`)/g).map((chunk, index) => index % 2 ? chunk : rewrite(chunk)).join('');
}

export function planImport(files: SourceFile[], options: ImportOptions): ImportPlan {
  const plan: ImportPlan = { boards: [], items: [], counts: { notes: 0, images: 0, files: 0, folders: 0 }, skipped: [] };
  // 1. Normalise paths, drop hidden folders (.obsidian, .trash, .git), and decide what each file becomes.
  const entries: (SourceFile & { kind: SourceKind; id: string })[] = [];
  for (const raw of files) {
    const path = normalize(raw.path); if (!path || hidden(path)) continue;
    const kind = kindOf({ ...raw, path });
    if (!kind || (kind === 'markdown' && raw.text === undefined) || (kind === 'image' && !raw.dataUrl)) { plan.skipped.push(path); continue; }
    entries.push({ ...raw, path, kind, id: options.newId() });
  }
  if (!entries.length) return plan;
  // 2. A vault dropped or picked as one folder shares a first segment: that's the vault's name, not a board.
  const first = entries[0].path.split('/')[0];
  const shared = !options.targetBoardId && entries.every(entry => entry.path.includes('/') && entry.path.split('/')[0] === first);
  const vaultName = shared ? first : '';
  const relative = (path: string) => shared ? path.slice(first.length + 1) : path;
  for (const entry of entries) entry.path = relative(entry.path);

  // 3. Indexes for resolving links: by full path, and by file name (Obsidian resolves [[name]] anywhere in the vault).
  const byPath = new Map<string, typeof entries[number]>(); const byName = new Map<string, typeof entries[number]>();
  for (const entry of [...entries].sort((a, b) => a.path.split('/').length - b.path.split('/').length || a.path.localeCompare(b.path))) {
    const lower = entry.path.toLowerCase(); byPath.set(lower, entry);
    const name = baseName(lower); if (!byName.has(name)) byName.set(name, entry);
    if (entry.kind === 'markdown' && !byName.has(stem(name))) byName.set(stem(name), entry);
  }
  const resolve = (target: string, from: string) => {
    const clean = decode(target.split('#')[0].split('?')[0]).trim().toLowerCase(); if (!clean) return undefined;
    return byPath.get(join(directory(from).toLowerCase(), clean)) || byPath.get(clean.replace(/^\/+/, '')) || byPath.get(`${clean}.md`) || byName.get(baseName(clean)) || byName.get(`${baseName(clean)}.md`);
  };

  // 4. Boards and folders.
  const boardIds = new Map<string, string>();
  const boardFor = (segment: string) => {
    if (options.targetBoardId) return options.targetBoardId;
    const title = segment || options.rootTitle || vaultName || 'Imported notes';
    let id = boardIds.get(title) || options.existingBoards?.get(title.toLowerCase());
    if (id) boardIds.set(title, id);
    else { id = options.newId(); boardIds.set(title, id); plan.boards.push({ id, title: clip(title, 500), color: BOARD_COLORS[plan.boards.length % BOARD_COLORS.length] }); }
    return id;
  };
  const folderIds = new Map<string, string>(); const folders: PlannedItem[] = [];
  const folderFor = (boardId: string, segments: string[]): string | null => {
    let parent: string | null = null; let key = '';
    for (const segment of segments) {
      key = key ? `${key}/${segment}` : segment;
      const existing = options.existingFolders?.get(boardId)?.get(key.toLowerCase()); const mapKey = `${boardId}|${key.toLowerCase()}`;
      let id = existing || folderIds.get(mapKey);
      if (!id) { id = options.newId(); folderIds.set(mapKey, id); folders.push({ id, boardId, parentId: parent, type: 'folder', title: clip(segment, 500), content: '', tags: [] }); plan.counts.folders++; }
      parent = id;
    }
    return parent;
  };
  /** Where a file lives: its board, and the folder for the rest of its path. */
  const placeOf = (path: string) => {
    const segments = path.split('/').slice(0, -1);
    if (options.targetBoardId) return { boardId: options.targetBoardId, folders: segments };
    return { boardId: boardFor(segments[0] || ''), folders: segments.slice(1) };
  };

  // 5. Notes: rewrite references, collect tags, and note which images and files each note uses.
  const usedBy = new Map<string, string>(); // asset id → board of the first note that references it
  const notes: PlannedItem[] = [];
  for (const entry of entries.filter(item => item.kind === 'markdown')) {
    const place = placeOf(entry.path);
    const asset = (target: string) => { const found = resolve(target, entry.path); if (found && found.kind !== 'markdown' && !usedBy.has(found.id)) usedBy.set(found.id, place.boardId); return found; };
    const content = rewriteOutsideCode(entry.text!, chunk => chunk
      // ![[image.png|300]], ![[file.pdf]], ![[Other note]]
      .replace(/!\[\[([^\]\n]+)\]\]/g, (whole, inner: string) => {
        const [target, alias] = inner.split('|'); const found = asset(target);
        if (!found) return whole;
        if (found.kind === 'markdown') return `[[${stem(baseName(found.path))}]]`;
        const label = alias && !/^\d+(x\d+)?$/.test(alias.trim()) ? alias.trim() : baseName(found.path);
        return found.kind === 'image' ? `![${label}](${ATTACHMENT_SCHEME}${found.id})` : `[${label}](${ATTACHMENT_SCHEME}${found.id})`;
      })
      // ![alt](relative/path.png)
      .replace(/!\[([^\]\n]*)\]\(<?([^)\s>]+)>?(?:\s+"[^"]*")?\)/g, (whole, alt: string, url: string) => {
        if (/^[a-z][\w+.-]*:/i.test(url)) return whole;
        const found = asset(url); if (!found || found.kind === 'markdown') return whole;
        return found.kind === 'image' ? `![${alt || baseName(found.path)}](${ATTACHMENT_SCHEME}${found.id})` : `[${alt || baseName(found.path)}](${ATTACHMENT_SCHEME}${found.id})`;
      })
      // [text](Other note.md) and [text](report.pdf)
      .replace(/(^|[^!])\[([^\]\n]+)\]\(<?([^)\s>]+)>?\)/g, (whole, lead: string, label: string, url: string) => {
        if (/^[a-z][\w+.-]*:/i.test(url) || url.startsWith('#')) return whole;
        const found = asset(url); if (!found) return whole;
        if (found.kind === 'markdown') { const title = stem(baseName(found.path)); return `${lead}[[${title}${label === title ? '' : `|${label}`}]]`; }
        return `${lead}[${label}](${ATTACHMENT_SCHEME}${found.id})`;
      }));
    const tags = [...new Set([...frontmatter(content).tags, ...inlineTags(content)].map(tag => clip(tag.toLowerCase(), 100)))].slice(0, 20);
    notes.push({ id: entry.id, boardId: place.boardId, parentId: folderFor(place.boardId, place.folders), type: 'note', title: clip(stem(baseName(entry.path)), 500) || 'Untitled', content, tags });
    plan.counts.notes++;
  }

  // 6. Images and linked files: next to the note that uses them, otherwise where they are.
  const assets: PlannedItem[] = [];
  for (const entry of entries.filter(item => item.kind !== 'markdown')) {
    const noteBoard = usedBy.get(entry.id);
    const place = noteBoard ? { boardId: noteBoard, folders: [ATTACHMENTS_FOLDER] } : placeOf(entry.path);
    assets.push({ id: entry.id, boardId: place.boardId, parentId: folderFor(place.boardId, place.folders), type: entry.kind === 'image' ? 'attachment' : 'file', title: clip(baseName(entry.path), 500), content: entry.kind === 'image' ? entry.dataUrl! : entry.absolutePath!, tags: [] });
    if (entry.kind === 'image') plan.counts.images++; else plan.counts.files++;
  }
  plan.items = [...folders, ...notes, ...assets];
  return plan;
}
