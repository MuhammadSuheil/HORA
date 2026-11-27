import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
const key = 'hora.studio.workspace.v1';
const now = '2026-11-01T12:00:00+07:00';
function fixture() {
  const base = { parentId: null, content: '', type: 'note', isDone: false, priority: 'None', deadline: null, isPinned: false, tags: [], dailyDate: null, createdAt: '2026-10-26T10:00:00+07:00', updatedAt: now };
  return { user: { name: 'Sumhel', bio: 'A place to think and make things.', theme: 'light', accent: '#477869' }, boards: [
    { id: 'ideas', title: 'Things to make', color: '#477869', isPinned: false, orderIndex: 0, width: 640, height: 300, createdAt: now, items: [
      { ...base, id: 'garden', boardId: 'ideas', title: 'A small digital garden', content: '## A place for unfinished ideas\n\nGood notes make room for thinking. Build something quiet, personal, and useful.\n\n- [x] Find a direction\n- [ ] Make a first version\n\nRelated: [[Reading list]]', tags: ['ideas', 'design'], isPinned: true },
      { ...base, id: 'task', boardId: 'ideas', type: 'todo', title: 'Sketch the next chapter', priority: 'High' },
    ] },
    { id: 'reading', title: 'On my bookshelf', color: '#c89b62', isPinned: false, orderIndex: 1, width: 320, height: 300, createdAt: now, items: [
      { ...base, id: 'books', boardId: 'reading', title: 'Reading list', content: 'Books to come back to.\n\n1. A Pattern Language\n2. The Creative Act\n3. The Design of Everyday Things', tags: ['reading'] },
      { ...base, id: 'observations', boardId: 'reading', title: 'Notes from a slow morning', content: 'The light through the window. Coffee going cold. A good sentence in [[Reading list]].', tags: ['journal'] },
    ] },
    { id: 'life', title: 'Everyday things', color: '#8198b2', isPinned: false, orderIndex: 2, width: 320, height: 300, createdAt: now, items: [
      { ...base, id: 'walk', boardId: 'life', type: 'todo', title: 'Find a new walking route' },
      { ...base, id: 'weekend', boardId: 'life', title: 'Weekend plans', content: 'A walk, a bookshop, and a little time to do nothing.', tags: ['personal'] },
    ] },
  ], protocols: ['Read a little', 'Go outside', 'Make something', 'Move for 20 minutes'].map((title, i) => ({ id: `habit-${i}`, title, group: i % 2 ? 'Wellbeing' : 'Personal', targetDays: 5, color: ['#477869', '#c89b62', '#8198b2', '#ac8c9d'][i], createdAt: '2026-07-01T00:00:00+07:00', logs: Array.from({ length: 108 }, (_, day) => { const date = new Date('2026-07-16T12:00:00+07:00'); date.setUTCDate(date.getUTCDate() + day); return { date: date.toISOString().slice(0, 10), status: (day + i) % 7 < 5 ? 'done' : 'rest' }; }) })) };
}
async function seed(page: Page) {
  await page.clock.install({ time: new Date(now) });
  await page.addInitScript(({ key, workspace }) => { if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ version: 1, workspace })); }, { key, workspace: fixture() });
  await page.goto('/'); await expect(page.getByRole('heading', { name: /Good / })).toBeVisible();
}
async function stored(page: Page) { return page.evaluate(key => JSON.parse(localStorage.getItem(key) || '{}').workspace, key); }
async function snapshot(page: Page, name: string) {
  await expect(page.locator('.page, .editor-page').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `artifacts/${name}.png`, fullPage: true, animations: 'disabled' });
}

test('create, edit, recover, link, and export a note', async ({ page }) => {
  await seed(page); await page.keyboard.press('Control+n');
  await page.getByLabel('Title', { exact: true }).fill('A new idea'); await page.getByRole('button', { name: 'Create', exact: true }).click();
  await page.getByRole('textbox', { name: 'Note content' }).fill('## First thought\n\nA useful connection to [[Reading list]].');
  await page.getByLabel('Note tags, separated by commas').fill('writing, ideas');
  await page.getByRole('button', { name: 'Save note', exact: true }).click();
  await expect(page.locator('.save-status')).toHaveText('Saved');
  await page.reload(); await expect(page.getByLabel('Note content')).toContainText('First thought');
  const download = page.waitForEvent('download'); await page.getByRole('button', { name: 'Export Markdown' }).click(); expect((await download).suggestedFilename()).toBe('A new idea.md');
  await page.locator('.preview-pane').getByRole('link', { name: 'Reading list' }).click();
  await expect(page.getByLabel('Note title')).toHaveValue('Reading list');
  await expect(page.locator('.backlinks').getByRole('link', { name: 'A new idea' })).toBeVisible();
  await page.getByLabel('Note content').fill('This draft survives an immediate reload.'); await page.reload();
  await expect(page.getByLabel('Note content')).toHaveValue('This draft survives an immediate reload.');
  await page.keyboard.press('Control+s'); await expect(page.locator('.save-status')).toHaveText('Saved');
});

test('Shelter resizing reflows neighbors and persists, filtering keeps hidden boards', async ({ page }) => {
  await seed(page); await page.goto('/#/notes');
  const card = page.locator('.bento-card').filter({ has: page.getByRole('heading', { name: 'Things to make' }) });
  const before = await card.boundingBox();
  const handle = page.getByRole('button', { name: 'Resize Things to make; use arrow keys or drag' });
  await handle.focus(); await handle.press('ArrowLeft');
  await expect.poll(async () => (await stored(page)).boards[0].width).toBe(480);
  await expect.poll(async () => (await card.boundingBox())!.width).toBeLessThan(before!.width);
  const pointer = await handle.boundingBox(); await page.mouse.move(pointer!.x + 5, pointer!.y + 5); await page.mouse.down(); await page.mouse.move(pointer!.x + 190, pointer!.y + 120, { steps: 12 }); await page.mouse.up();
  await expect.poll(async () => (await stored(page)).boards[0].height).toBe(400);
  await page.reload(); await expect(card).toHaveCSS('grid-row-start', 'span 4');
  await page.getByLabel('Search boards and content').fill('bookshelf'); await expect(page.locator('.bento-card')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Drag On my bookshelf', exact: true })).toBeDisabled();
  expect((await stored(page)).boards).toHaveLength(3);
  await page.getByLabel('Search boards and content').fill('');
  await page.getByRole('button', { name: 'Drag Everyday things', exact: true }).dragTo(page.locator('.bento-card').filter({ has: page.getByRole('heading', { name: 'On my bookshelf' }) }));
  await expect.poll(async () => (await stored(page)).boards.find((board: { id: string }) => board.id === 'life').orderIndex).toBe(1);
  await page.getByRole('button', { name: 'Complete Sketch the next chapter', exact: true }).click();
  await page.goto('/#/tasks'); await page.getByRole('button', { name: 'completed', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sketch the next chapter Things to make', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Task board', exact: true }).click();
  await page.locator('.kanban-column').nth(1).locator('.task-row').dragTo(page.locator('.kanban-column').nth(0));
  await expect(page.getByRole('button', { name: 'Complete Sketch the next chapter', exact: true })).toBeVisible();
});

test('daily note is unique, habit logging is explicit and survives a reload', async ({ page }) => {
  await seed(page); await page.keyboard.press('Control+Shift+d'); await expect(page.getByLabel('Note title')).toBeVisible();
  const first = page.url(); await page.keyboard.press('Control+Shift+d'); await expect(page).toHaveURL(first);
  expect((await stored(page)).boards.flatMap((board: { items: unknown[] }) => board.items).filter((item: { dailyDate: string }) => item.dailyDate === '2026-11-01')).toHaveLength(1);
  await page.goto('/#/getgood'); await page.getByRole('button', { name: /Read a little, Sunday, November 1, 2026:/ }).click();
  await page.getByRole('button', { name: 'Done I showed up for this.' }).click();
  await expect(page.getByRole('button', { name: /Read a little, Sunday, November 1, 2026: done/ })).toBeVisible();
  await page.reload(); await expect(page.getByRole('button', { name: /Read a little, Sunday, November 1, 2026: done/ })).toBeVisible();
  await page.getByRole('button', { name: /Read a little, Sunday, November 1, 2026: done/ }).click(); await page.getByRole('button', { name: 'Rest A pause. Keeps the streak intact.' }).click();
  await expect(page.getByRole('button', { name: /Read a little, Sunday, November 1, 2026: rest/ })).toBeVisible();
});

test('all pages render, search works, themes persist, and narrow screens fit', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await seed(page); await page.setViewportSize({ width: 1440, height: 1550 }); await snapshot(page, 'dashboard-light'); await page.setViewportSize({ width: 1440, height: 1000 });
  for (const route of ['notes', 'library', 'tasks', 'getgood', 'connections', 'settings']) { await page.goto(`/#/${route}`); await expect(page.locator('h1')).toBeVisible(); await snapshot(page, route); }
  await page.getByRole('button', { name: 'After hours' }).click(); await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload(); await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.goto('/'); await snapshot(page, 'dashboard-dark');
  await page.keyboard.press('Control+k'); await page.getByRole('textbox', { name: 'Search workspace', exact: true }).fill('digital garden'); await page.keyboard.press('Enter');
  await expect(page.getByLabel('Note title')).toHaveValue('A small digital garden');
  await snapshot(page, 'editor');
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto('/');
  await snapshot(page, 'dashboard-mobile');
  for (const route of ['', 'notes', 'library', 'tasks', 'getgood', 'connections', 'settings', 'note/garden']) {
    await page.goto(`/#/${route}`); await expect(page.locator('.page, .editor-page').first()).toBeVisible();
    await expect.poll(() => page.locator('.main-content').evaluate(element => element.scrollWidth <= element.clientWidth + 1), { message: `Horizontal overflow on ${route || 'overview'}` }).toBe(true);
  }
  expect(errors).toEqual([]);
});

test('an empty workspace works without demonstration data', async ({ page }) => {
  await page.goto('/'); await expect(page.getByRole('heading', { name: /Good / })).toBeVisible();
  await page.keyboard.press('Control+n'); await page.getByLabel('Title', { exact: true }).fill('My first note'); await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(page.getByLabel('Note title')).toHaveValue('My first note'); expect((await stored(page)).boards[0].title).toBe('Inbox');
});

test('create a board, habit, task, folder, and local image', async ({ page }) => {
  await page.goto('/#/notes'); await page.getByRole('button', { name: 'New board', exact: true }).click();
  await page.getByLabel('Board name').fill('My collection'); await page.getByRole('button', { name: 'Create board', exact: true }).click();
  const card = page.locator('.bento-card').filter({ has: page.getByRole('heading', { name: 'My collection' }) }); await expect(card).toBeVisible();
  await card.locator('.board-add summary').click(); await card.getByRole('button', { name: 'Folder', exact: true }).click();
  await page.getByLabel('Title', { exact: true }).fill('Reference'); await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(card.getByRole('button', { name: 'Reference', exact: true })).toBeVisible();
  await card.locator('.board-add summary').click(); await card.getByRole('button', { name: 'Image', exact: true }).click();
  await page.locator('input[type=file]').setInputFiles({ name: 'pixel.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jG1kAAAAASUVORK5CYII=', 'base64') });
  await page.getByRole('button', { name: 'Create', exact: true }).click(); await expect(page.getByRole('img', { name: 'pixel.png' })).toBeVisible();
  await page.goto('/#/getgood'); await page.getByRole('button', { name: 'New habit', exact: true }).click(); await page.getByLabel('Habit', { exact: true }).fill('Write for 10 minutes'); await page.getByRole('button', { name: 'Save habit', exact: true }).click();
  await expect(page.getByRole('button', { name: /Write for 10 minutes Personal/ })).toBeVisible();
  await page.goto('/#/tasks'); await page.getByRole('button', { name: 'Add task', exact: true }).first().click(); await page.getByLabel('Title', { exact: true }).fill('Make a start'); await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Complete Make a start', exact: true })).toBeVisible(); await page.reload();
  const workspace = await stored(page); expect(workspace.boards[0].items.map((item: { type: string }) => item.type).sort()).toEqual(['attachment', 'folder', 'todo']); expect(workspace.protocols[0].title).toBe('Write for 10 minutes');
});

test('backup round trip restores data and rejects invalid files without replacing it', async ({ page }) => {
  await seed(page); await page.goto('/#/settings');
  const downloading = page.waitForEvent('download'); await page.getByRole('button', { name: 'Export', exact: true }).click(); const download = await downloading;
  const buffer = await readFile((await download.path())!); const exported = JSON.parse(buffer.toString()); expect(exported.workspace.boards).toHaveLength(3);
  await page.getByLabel('Your name').fill('Changed'); await page.getByRole('button', { name: 'Save profile' }).click(); await expect(page.getByLabel('Your name')).toHaveValue('Changed');
  const restore = async (contents: Buffer) => {
    await page.getByRole('button', { name: 'Import', exact: true }).click(); const choosing = page.waitForEvent('filechooser'); await page.getByRole('button', { name: 'Continue', exact: true }).click(); await (await choosing).setFiles({ name: 'backup.json', mimeType: 'application/json', buffer: contents });
  };
  await restore(Buffer.from('{"version":99}')); await expect(page.getByRole('alert')).toContainText('not supported'); await expect(page.getByLabel('Your name')).toHaveValue('Changed');
  await restore(buffer); await expect(page.getByLabel('Your name')).toHaveValue('Sumhel');
  expect((await stored(page)).boards).toEqual(exported.workspace.boards);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(`${key}.safety`)!).workspace.user.name, key)).toBe('Changed');
});
