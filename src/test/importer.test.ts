import { describe, expect, it } from 'vitest';
import { planImport, splitFrontmatter, frontmatter, inlineTags, kindOf, type SourceFile } from '../lib/importer';
import { assetIndex, noteAssets, noteCover, wikiLinks, type Item } from '../lib/model';

const ids = () => { let next = 0; return () => `id-${++next}`; };
const png = 'data:image/png;base64,iVBORw0KGgo=';
const vault: SourceFile[] = [
  { path: 'Vault/Home.md', size: 40, text: '# Home\nRead the [Report](Files/report.pdf) and [[Plan]].' },
  { path: 'Vault/Projects/Plan.md', size: 200, text: '---\ntags: [Work, plans]\nstatus: active\n---\n# Plan\n![[diagram.png|400]]\nSee [[Home|start]] and [notes](2026/Q1%20goals.md). #urgent\n```\n[[not a link]] ![](diagram.png) #notatag\n```\n' },
  { path: 'Vault/Projects/2026/Q1 goals.md', size: 20, text: 'Goals for #2026 and #q1' },
  { path: 'Vault/Attachments/diagram.png', size: 1000, dataUrl: png },
  { path: 'Vault/Attachments/unused.png', size: 1000, dataUrl: png },
  { path: 'Vault/Files/report.pdf', size: 50000, absolutePath: 'C:\\Vault\\Files\\report.pdf' },
  { path: 'Vault/.obsidian/workspace.json', size: 10, text: '{}' },
];

describe('importing an Obsidian vault', () => {
  const plan = planImport(vault, { newId: ids() });
  const item = (title: string) => plan.items.find(entry => entry.title === title)!;
  const board = (id: string) => plan.boards.find(entry => entry.id === id)?.title;

  it('turns top-level folders into boards and deeper folders into folders, skipping .obsidian', () => {
    expect(plan.boards.map(entry => entry.title).sort()).toEqual(['Attachments', 'Projects', 'Vault']);
    expect(board(item('Home').boardId)).toBe('Vault');
    const q1 = item('Q1 goals'); expect(board(q1.boardId)).toBe('Projects');
    expect(plan.items.find(entry => entry.id === q1.parentId)).toMatchObject({ type: 'folder', title: '2026' });
    expect(plan.items.some(entry => entry.title === 'workspace.json')).toBe(false);
    expect(plan.counts).toEqual({ notes: 3, images: 2, files: 1, folders: 3 });
  });
  it('lists every folder before what it contains', () => {
    const position = new Map(plan.items.map((entry, index) => [entry.id, index]));
    for (const entry of plan.items) if (entry.parentId) expect(position.get(entry.parentId)!).toBeLessThan(position.get(entry.id)!);
  });
  it('rewrites embeds and relative links, but never inside code', () => {
    const content = item('Plan').content; const diagram = item('diagram.png');
    expect(content).toContain(`![diagram.png](attachment:${diagram.id})`);
    expect(content).toContain('[[Q1 goals|notes]]');
    expect(content).toContain('[[Home|start]]');
    expect(content).toContain('```\n[[not a link]] ![](diagram.png) #notatag\n```');
    expect(item('Home').content).toContain(`[Report](attachment:${item('report.pdf').id})`);
  });
  it('moves referenced images and files next to the note that uses them', () => {
    const diagram = item('diagram.png'); expect(board(diagram.boardId)).toBe('Projects');
    expect(plan.items.find(entry => entry.id === diagram.parentId)?.title).toBe('Attachments');
    expect(item('report.pdf')).toMatchObject({ type: 'file', content: 'C:\\Vault\\Files\\report.pdf' });
    expect(board(item('report.pdf').boardId)).toBe('Vault');
    expect(board(item('unused.png').boardId)).toBe('Attachments');
  });
  it('collects frontmatter and inline tags, ignoring code and numbers', () => {
    expect(item('Plan').tags).toEqual(['work', 'plans', 'urgent']);
    expect(item('Q1 goals').tags).toEqual(['q1']);
  });
});

describe('importing into a board', () => {
  it('keeps everything in the target board and reuses its folders', () => {
    const plan = planImport([{ path: 'Inbox note.md', size: 5, text: 'Hi' }, { path: 'Attachments/photo.jpg', size: 10, dataUrl: png }], { newId: ids(), targetBoardId: 'board', existingFolders: new Map([['board', new Map([['attachments', 'folder-1']])]]) });
    expect(plan.boards).toEqual([]);
    expect(plan.items.map(entry => [entry.title, entry.boardId, entry.parentId])).toEqual([['Inbox note', 'board', null], ['photo.jpg', 'board', 'folder-1']]);
  });
  it('reuses an existing board with the same name', () => {
    const plan = planImport([{ path: 'Vault/Reading/Book.md', size: 5, text: 'x' }], { newId: ids(), existingBoards: new Map([['reading', 'board-7']]) });
    expect(plan.boards).toEqual([]); expect(plan.items[0].boardId).toBe('board-7');
  });
  it('links other files only when their location is known, and links oversized images', () => {
    expect(kindOf({ path: 'a.pdf', size: 1 })).toBeNull();
    expect(kindOf({ path: 'a.pdf', size: 1, absolutePath: 'D:\\a.pdf' })).toBe('file');
    expect(kindOf({ path: 'huge.png', size: 20 * 1024 * 1024, absolutePath: 'D:\\huge.png' })).toBe('file');
    const plan = planImport([{ path: 'a.pdf', size: 1 }, { path: 'b.md', size: 1, text: 'b' }], { newId: ids(), targetBoardId: 'board' });
    expect(plan.skipped).toEqual(['a.pdf']); expect(plan.counts.notes).toBe(1);
  });
});

describe('Obsidian syntax', () => {
  it('reads frontmatter properties and tags', () => {
    expect(splitFrontmatter('---\ntitle: "Plan"\naliases:\n  - P\n  - Q\n---\nBody')).toEqual({ properties: [['title', 'Plan'], ['aliases', 'P, Q']], body: 'Body' });
    expect(frontmatter('---\ntags:\n  - one\n  - "#two"\n---\n').tags).toEqual(['one', 'two']);
    expect(splitFrontmatter('No frontmatter').body).toBe('No frontmatter');
    expect(inlineTags('# Heading\nA #tag and #nested/tag, not #42 or `#code`.')).toEqual(['tag', 'nested/tag']);
  });
  it('wiki links resolve aliases and headings to the note title', () => {
    expect(wikiLinks('[[Plan|the plan]] [[Home#Intro]] ![[Diagram]]')).toEqual(['Plan', 'Home', 'Diagram']);
  });
});

describe('images inside notes', () => {
  const base: Item = { id: '', boardId: 'b', parentId: null, title: '', content: '', type: 'note', isDone: false, priority: 'None', deadline: null, isPinned: false, tags: [], dailyDate: null, createdAt: null, updatedAt: null };
  const photo = { ...base, id: 'photo', type: 'attachment' as const, title: 'fish.png', content: 'hora-asset://attachment/photo?v=1' };
  const loose = { ...base, id: 'loose', type: 'attachment' as const, title: 'loose.png', content: 'data:image/png;base64,AA' };
  const pdf = { ...base, id: 'pdf', type: 'file' as const, title: 'brief.pdf', content: 'D:\\brief.pdf' };
  const daily = { ...base, id: 'daily', title: '2026-11-28', content: '## Today\n- [ ] \n\n![image.png](attachment:photo)\n[brief](attachment:pdf)' };
  const obsidian = { ...base, id: 'obsidian', title: 'Trip', content: 'Text first. ![[loose.png|300]]' };
  const plain = { ...base, id: 'plain', title: 'Plain', content: 'No pictures here.' };
  const items = [photo, loose, pdf, daily, plain];
  it('treats images a note embeds or links as part of that note', () => {
    expect([...noteAssets(items)].sort()).toEqual(['pdf', 'photo']);
    expect([...noteAssets([...items, obsidian])].sort()).toEqual(['loose', 'pdf', 'photo']);
  });
  it('uses a note’s first image as its cover', () => {
    const index = assetIndex([...items, obsidian]);
    expect(noteCover(daily, index)).toBe(photo.content);
    expect(noteCover(obsidian, index)).toBe(loose.content);
    expect(noteCover(plain, index)).toBeNull();
    expect(noteCover({ ...plain, content: '[brief](attachment:pdf)' }, index)).toBeNull();
  });
});
