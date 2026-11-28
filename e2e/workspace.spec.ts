import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
const key = 'hora.studio.workspace.v1';
const now = '2026-11-01T12:00:00+07:00';
function fixture() {
  const base = { parentId: null, content: '', type: 'note', isDone: false, priority: 'None', deadline: null, isPinned: false, tags: [], dailyDate: null, createdAt: '2026-10-26T10:00:00+07:00', updatedAt: now };
  return { user: { name: 'Alex', bio: 'A place to think and make things.', theme: 'light', accent: '#477869' }, boards: [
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
  await page.goto('/#/tasks'); await page.getByRole('button', { name: /^Show completed tasks/ }).click();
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
  for (const route of ['notes', 'library', 'tasks', 'getgood', 'trackers', 'connections', 'settings']) { await page.goto(`/#/${route}`); await expect(page.locator('h1')).toBeVisible(); await snapshot(page, route); }
  await page.getByRole('button', { name: 'After hours' }).click(); await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload(); await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.goto('/'); await snapshot(page, 'dashboard-dark');
  await page.keyboard.press('Control+k'); await page.getByRole('textbox', { name: 'Search workspace', exact: true }).fill('digital garden'); await page.keyboard.press('Enter');
  await expect(page.getByLabel('Note title')).toHaveValue('A small digital garden');
  await snapshot(page, 'editor');
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto('/');
  await snapshot(page, 'dashboard-mobile');
  for (const route of ['', 'notes', 'library', 'tasks', 'getgood', 'trackers', 'connections', 'settings', 'note/garden']) {
    await page.goto(`/#/${route}`); await expect(page.locator('.page, .editor-page').first()).toBeVisible();
    await expect.poll(() => page.locator('.main-content').evaluate(element => element.scrollWidth <= element.clientWidth + 1), { message: `Horizontal overflow on ${route || 'overview'}` }).toBe(true);
  }
  // Small desktop windows, down to the minimum size, must not overflow either.
  for (const size of [{ width: 720, height: 520 }, { width: 1024, height: 640 }]) {
    await page.setViewportSize(size);
    for (const route of ['', 'notes', 'library', 'tasks', 'getgood', 'trackers', 'connections', 'settings', 'note/garden']) {
      await page.goto(`/#/${route}`); await expect(page.locator('.page, .editor-page').first()).toBeVisible();
      await expect.poll(() => page.evaluate(() => [document.documentElement, document.querySelector('.main-content')!].every(element => element.scrollWidth <= element.clientWidth + 1)), { message: `Horizontal overflow on ${route || 'overview'} at ${size.width}×${size.height}` }).toBe(true);
    }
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
  await page.getByRole('dialog').locator('input[type=file]').setInputFiles({ name: 'pixel.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jG1kAAAAASUVORK5CYII=', 'base64') });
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
  await restore(buffer); await expect(page.getByLabel('Your name')).toHaveValue('Alex');
  expect((await stored(page)).boards).toEqual(exported.workspace.boards);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(`${key}.safety`)!).workspace.user.name, key)).toBe('Changed');
});

test('board menus stay clickable above neighbouring cards and close like native menus', async ({ page }) => {
  await seed(page); await page.goto('/#/notes');
  const menu = page.getByRole('menu');
  const topmost = (name: string) => menu.getByRole('menuitem', { name, exact: true }).evaluate(element => {
    const box = element.getBoundingClientRect(); const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return !!hit && element.contains(hit);
  });
  for (const title of ['Things to make', 'On my bookshelf', 'Everyday things']) {
    await page.getByLabel(`Options for ${title}`).click(); await expect(menu).toBeVisible();
    // Every item, including the lowest one that hangs over the next card, must be the element under the pointer.
    for (const item of ['Edit Board…', 'Focus Board', 'Delete Board']) expect(await topmost(item), `${item} on ${title}`).toBe(true);
    await page.keyboard.press('Escape'); await expect(menu).toBeHidden();
    await expect(page.getByLabel(`Options for ${title}`)).toBeFocused();
  }
  await page.getByLabel('Options for Things to make').click(); await expect(menu).toBeVisible();
  await page.getByRole('heading', { name: 'Shelter', level: 1 }).click(); await expect(menu).toBeHidden();
  await page.getByLabel('Options for Things to make').click(); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowUp');
  await menu.getByRole('menuitem', { name: 'Edit Board…' }).click();
  await expect(menu).toBeHidden(); await expect(page.getByLabel('Board name')).toHaveValue('Things to make');
});

test('right-click menus on boards, their items, notes, tasks, and habits', async ({ page }) => {
  await seed(page); await page.goto('/#/notes'); const menu = page.getByRole('menu');
  await page.locator('.bento-card h2', { hasText: 'Things to make' }).click({ button: 'right' });
  for (const name of ['New Board…', 'Note', 'Task', 'Edit Board…', 'Pin to Top', 'Delete Board']) await expect(menu.getByRole('menuitem', { name, exact: true })).toBeVisible();
  await expect(menu.getByRole('menuitemradio', { name: 'Wide' })).toHaveAttribute('aria-checked', 'true');
  await page.screenshot({ path: 'artifacts/context-menu.png', animations: 'disabled' });
  await menu.getByRole('menuitem', { name: 'Edit Board…' }).click(); await expect(page.getByLabel('Board name')).toHaveValue('Things to make');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  // An item inside a card gets its own menu rather than the board's.
  await page.locator('.board-note').filter({ has: page.locator('strong', { hasText: /^Reading list$/ }) }).click({ button: 'right' });
  await expect(menu.getByRole('menuitem', { name: 'Delete Board' })).toHaveCount(0);
  await menu.getByRole('menuitem', { name: 'Add to Favorites' }).click();
  await expect.poll(async () => (await stored(page)).boards[1].items.find((item: { id: string }) => item.id === 'books').isPinned).toBe(true);
  await page.locator('.bento-card h2', { hasText: 'Things to make' }).click({ button: 'right' }); await menu.getByRole('menuitem', { name: 'New Board…' }).click();
  await page.getByLabel('Board name').fill('From the menu'); await page.getByRole('button', { name: 'Create board' }).click();
  await expect(page.locator('.bento-card h2', { hasText: 'From the menu' })).toBeVisible();
  await page.locator('.bento-card h2', { hasText: 'Everyday things' }).click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Delete Board' }).click(); await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.locator('.bento-card h2', { hasText: 'Everyday things' })).toHaveCount(0);
  await page.goto('/#/library'); await page.locator('.library-note', { hasText: 'Notes from a slow morning' }).click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Open Note' }).click(); await expect(page.getByLabel('Note title')).toHaveValue('Notes from a slow morning');
  await page.goto('/#/tasks'); await page.locator('.task-row', { hasText: 'Sketch the next chapter' }).click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Mark as Complete' }).click();
  await expect.poll(async () => (await stored(page)).boards[0].items.find((item: { id: string }) => item.id === 'task').isDone).toBe(true);
  await page.goto('/#/getgood'); await page.locator('.habit-name', { hasText: 'Read a little' }).click({ button: 'right' });
  await menu.getByRole('menuitemradio', { name: 'Missed' }).click();
  await expect.poll(async () => (await stored(page)).protocols[0].logs.find((log: { date: string }) => log.date === '2026-11-01')?.status).toBe('missed');
  await page.getByRole('button', { name: /Go outside, Sunday, November 1, 2026:/ }).click({ button: 'right' }); await menu.getByRole('menuitemradio', { name: 'Rest' }).click();
  await expect(page.getByRole('button', { name: /Go outside, Sunday, November 1, 2026: rest/ })).toBeVisible();
});

test('trackers: daily prayer check-ins and a job application list', async ({ page }) => {
  await seed(page); await page.goto('/#/trackers'); const menu = page.getByRole('menu');
  await page.getByRole('button', { name: /^Prayer/ }).click(); await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Prayer');
  await page.getByRole('button', { name: 'Create Tracker' }).click();
  await page.getByRole('button', { name: 'Fajr: Mosque' }).click();
  await expect(page.getByRole('button', { name: 'Fajr: Mosque' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Dhuhr, Sunday, November 1, 2026: not logged' }).click();
  await menu.getByRole('menuitemradio', { name: 'Home' }).click();
  await expect(page.getByRole('button', { name: 'Dhuhr, Sunday, November 1, 2026: Home' })).toBeVisible();
  await expect(page.locator('.tracker-metrics')).toContainText('2 / 5');
  // Missed is logged but doesn't count; pressing an active choice clears it.
  await page.getByRole('button', { name: 'Asr: Missed' }).click(); await expect(page.getByRole('button', { name: 'Asr, Sunday, November 1, 2026: Missed' })).toBeVisible();
  await expect(page.locator('.tracker-metrics')).toContainText('2 / 5');
  await page.getByRole('button', { name: 'Asr: Missed' }).click(); await expect(page.getByRole('button', { name: 'Asr: Missed' })).toHaveAttribute('aria-pressed', 'false');
  await page.reload(); await expect(page.getByRole('button', { name: 'Fajr: Mosque' })).toHaveAttribute('aria-pressed', 'true');
  expect((await stored(page)).trackers[0].entries).toHaveLength(2);
  // Customize: a fifth option appears everywhere at once.
  await page.getByRole('button', { name: 'Edit', exact: true }).click(); await page.getByRole('button', { name: 'Add option' }).click();
  await page.getByLabel('Option 5', { exact: true }).fill('Qada'); await page.getByRole('button', { name: 'Save Tracker' }).click();
  await expect(page.getByRole('button', { name: 'Isha: Qada' })).toBeVisible();
  await snapshot(page, 'trackers-daily');
  await page.getByRole('button', { name: 'New tracker', exact: true }).first().click();
  await page.getByRole('button', { name: /^Job applications/ }).click(); await page.getByRole('button', { name: 'Create Tracker' }).click();
  await page.getByLabel('New entry name').fill('Acme — Product designer'); await page.getByRole('button', { name: 'Add', exact: true }).click();
  const row = page.locator('.entry-row', { hasText: 'Acme' }); await expect(row).toBeVisible();
  await row.click({ button: 'right' }); await menu.getByRole('menuitemradio', { name: 'Interview' }).click();
  await expect(page.getByRole('button', { name: 'Status of Acme — Product designer: Interview' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Show Interview (1)' })).toBeVisible();
  await snapshot(page, 'trackers-list');
  await page.getByRole('tab', { name: /^Prayer/ }).click(); await expect(page.getByRole('button', { name: 'Fajr: Mosque' })).toBeVisible();
  await page.getByRole('tab', { name: /^Job applications/ }).click({ button: 'right' });
  await menu.getByRole('menuitem', { name: 'Delete Tracker' }).click(); await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByRole('tab')).toHaveCount(1);
  expect((await stored(page)).trackers.map((tracker: { title: string }) => tracker.title)).toEqual(['Prayer']);
});

test('boards make room live while dragging, and deleted boards animate out', async ({ page }) => {
  await seed(page); await page.goto('/#/notes');
  const titles = () => page.locator('.bento-card h2').allTextContents();
  await page.getByRole('button', { name: 'Drag Everyday things', exact: true }).hover(); await page.mouse.down();
  const target = await page.locator('.bento-card').filter({ has: page.getByRole('heading', { name: 'Things to make' }) }).boundingBox();
  await page.mouse.move(target!.x + target!.width / 2, target!.y + target!.height / 2, { steps: 12 });
  await expect.poll(titles, { message: 'cards reorder before the drop' }).toEqual(['Everyday things', 'Things to make', 'On my bookshelf']);
  // Hold still briefly: neighbours must not flip back under a stationary pointer. Then release after a small settle move,
  // as a hand does (Playwright re-evaluates the drop target only on pointer movement).
  await page.waitForTimeout(600); expect(await titles()).toEqual(['Everyday things', 'Things to make', 'On my bookshelf']);
  await page.mouse.move(target!.x + target!.width / 2 + 3, target!.y + target!.height / 2 + 3); await page.mouse.up();
  await expect.poll(async () => (await stored(page)).boards.map((board: { id: string; orderIndex: number }) => `${board.id}:${board.orderIndex}`).sort()).toEqual(['ideas:1', 'life:0', 'reading:2']);
  await page.getByLabel('Options for On my bookshelf').click(); await page.getByRole('menuitem', { name: 'Delete Board', exact: true }).click();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  const leaving = page.locator('.bento-card').filter({ has: page.getByRole('heading', { name: 'On my bookshelf' }) });
  // The card fades out rather than vanishing in a single frame.
  await expect.poll(() => leaving.evaluateAll(cards => cards.map(card => Number(getComputedStyle(card).opacity)).some(opacity => opacity < 1))).toBe(true);
  await expect(leaving).toHaveCount(0); await expect(page.locator('.bento-card')).toHaveCount(2);
});

test('tracker editor: presets, reordering, counts, colors, preview, and safe removal', async ({ page }) => {
  await seed(page); await page.goto('/#/trackers'); const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: /Daily check-in.*Start from scratch/ }).click();
  await page.getByLabel('Name', { exact: true }).fill('Meals');
  await dialog.getByRole('button', { name: 'Three meals' }).click();
  await expect(dialog.getByRole('button', { name: 'Three meals' })).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByRole('button', { name: /^Reorder Dinner/ }).press('ArrowUp');
  await expect.poll(() => dialog.getByLabel(/^Check-in \d$/).evaluateAll(inputs => inputs.map(input => (input as HTMLInputElement).value))).toEqual(['Breakfast', 'Dinner', 'Lunch']);
  await dialog.getByRole('button', { name: 'Yes, partly, no' }).click();
  await dialog.getByRole('switch', { name: 'Partly counts toward progress' }).click();
  await expect(dialog.getByRole('switch', { name: 'Partly counts toward progress' })).toHaveAttribute('aria-checked', 'false');
  await dialog.getByRole('button', { name: 'Color of option 1' }).click(); await dialog.getByRole('group', { name: 'Color for Yes' }).getByRole('button', { name: 'Use #007aff' }).click();
  await expect(dialog.locator('.preview-summary')).toHaveText('Yes counts toward progress and streaks; Partly and No don’t.');
  await expect(dialog.locator('.preview-card')).toContainText('Meals');
  await dialog.getByRole('button', { name: 'Create Tracker' }).click();
  let tracker = (await stored(page)).trackers[0];
  expect(tracker.slots.map((slot: { label: string }) => slot.label)).toEqual(['Breakfast', 'Dinner', 'Lunch']);
  expect(tracker.options.map((option: { label: string; counts: boolean; color: string }) => `${option.label}:${option.counts}:${option.color}`)).toEqual(['Yes:true:#007aff', 'Partly:false:#ffcc00', 'No:false:#ff3b30']);
  // Removing an option that has history warns first, then removes only those entries.
  await page.getByRole('button', { name: 'Breakfast: Yes' }).click(); await page.getByRole('button', { name: 'Lunch: No' }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(dialog.locator('.row-usage').first()).toBeVisible();
  await dialog.getByRole('button', { name: 'Remove option 1' }).click();
  await expect(dialog.locator('.form-warning')).toContainText('1 entry');
  await dialog.getByRole('button', { name: 'Save Tracker' }).click(); await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect.poll(async () => (await stored(page)).trackers[0].entries.length).toBe(1);
  tracker = (await stored(page)).trackers[0]; expect(tracker.options.map((option: { label: string }) => option.label)).toEqual(['Partly', 'No']);
  await page.getByRole('button', { name: 'Edit', exact: true }).click(); await dialog.getByRole('button', { name: 'Delete Tracker' }).click();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect.poll(async () => (await stored(page)).trackers.length).toBe(0);
  await expect(page.getByRole('button', { name: /^Prayer/ })).toBeVisible();
});

test('launch splash shows the wordmark, then pixel-dissolves into the workspace', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('hora.splash.test', 'on'));
  await page.goto('/');
  const canvas = page.locator('#hora-splash canvas'); await expect(canvas).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-splash', 'showing');
  // The canvas is painted (opaque gradient), not a blank overlay.
  expect(await canvas.evaluate(element => (element as HTMLCanvasElement).getContext('2d')!.getImageData(4, 4, 1, 1).data[3])).toBe(255);
  await expect(page.locator('html')).toHaveAttribute('data-splash', 'leaving', { timeout: 6000 });
  await expect(page.locator('#hora-splash')).toHaveCount(0, { timeout: 6000 });
  await expect(page.locator('html')).toHaveAttribute('data-splash', 'done');
  await page.getByRole('button', { name: 'New note', exact: true }).first().click();
  await expect(page.getByLabel('Title', { exact: true })).toBeVisible();
});

/** Simulates dropping files from File Explorer onto an element (the browser workspace has no file paths). */
async function dropFiles(page: Page, selector: string, files: { name: string; type: string; base64?: string; text?: string }[]) {
  await page.locator(selector).first().evaluate((element, files) => {
    const transfer = new DataTransfer();
    for (const file of files) {
      const bytes = file.base64 ? Uint8Array.from(atob(file.base64), character => character.charCodeAt(0)) : new TextEncoder().encode(file.text || '');
      transfer.items.add(new File([bytes], file.name, { type: file.type }));
    }
    for (const type of ['dragenter', 'dragover', 'drop']) element.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: transfer }));
  }, files);
}
const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jG1kAAAAASUVORK5CYII=';

test('files dropped on a board become notes and images; files dropped into a note are embedded', async ({ page }) => {
  await seed(page); await page.goto('/#/notes');
  const card = page.locator('.bento-card').filter({ has: page.getByRole('heading', { name: 'Everyday things' }) });
  await dropFiles(page, '.bento-card:has(h2:text-is("Everyday things"))', [{ name: 'Groceries.md', type: 'text/markdown', text: '---\ntags: [home]\n---\n- [ ] Milk\n- [ ] Bread #weekly' }, { name: 'receipt.png', type: 'image/png', base64: PIXEL }]);
  await expect(card.getByRole('button', { name: /^Groceries/ })).toBeVisible();
  await expect(card.getByRole('img', { name: 'receipt.png' })).toBeVisible();
  const items = (await stored(page)).boards.find((board: { id: string }) => board.id === 'life').items;
  expect(items.find((item: { title: string }) => item.title === 'Groceries')).toMatchObject({ type: 'note', tags: ['home', 'weekly'] });
  // A PDF can't be linked from the browser workspace (no file paths): it's skipped with an explanation.
  await dropFiles(page, '.bento-card:has(h2:text-is("Everyday things"))', [{ name: 'manual.pdf', type: 'application/pdf', text: '%PDF' }]);
  await expect(page.getByRole('alert')).toContainText('needs the desktop app');
  // Writing: drop an image into the note and it is stored, embedded, and shown.
  await card.getByRole('button', { name: /^Groceries/ }).click();
  await page.getByLabel('Note content').click(); await page.keyboard.press('Control+End');
  await dropFiles(page, 'textarea[aria-label="Note content"]', [{ name: 'shelf.png', type: 'image/png', base64: PIXEL }]);
  await expect(page.getByLabel('Note content')).toHaveValue(/!\[shelf\.png\]\(attachment:[0-9a-f-]+\)/);
  await expect.poll(() => page.locator('.preview-pane img.markdown-image').evaluate(image => (image as HTMLImageElement).naturalWidth)).toBe(1);
  await expect(page.locator('.note-properties-table')).toContainText('home');
  // The image lives in the board's Attachments folder.
  await page.keyboard.press('Control+s'); await page.goto('/#/notes');
  await expect(card.getByRole('button', { name: 'Attachments', exact: true })).toBeVisible();
  await expect(card.getByRole('img', { name: 'shelf.png' })).toBeVisible();
  // All Notes: the embedded image is part of its note (shown as the note's cover), not a card of its own.
  await page.goto('/#/library');
  const groceries = page.locator('.library-note').filter({ hasText: 'Groceries' });
  await expect(groceries.locator('img.library-thumbnail')).toBeVisible();
  await expect(page.locator('.library-note').filter({ has: page.getByRole('heading', { name: 'shelf.png' }) })).toHaveCount(0);
  await expect(page.locator('.library-note').filter({ has: page.getByRole('heading', { name: 'receipt.png' }) })).toHaveCount(1);
});

test('an Obsidian vault imports as boards with links, embeds, tags, and properties', async ({ page }, testInfo) => {
  const { mkdir, writeFile } = await import('node:fs/promises'); const path = await import('node:path');
  const root = testInfo.outputPath('My Vault');
  await mkdir(path.join(root, 'Projects', 'Ideas'), { recursive: true }); await mkdir(path.join(root, '.obsidian'), { recursive: true }); await mkdir(path.join(root, 'Assets'), { recursive: true });
  await writeFile(path.join(root, 'Start here.md'), '# Welcome\nGo to [[Roadmap|the roadmap]].');
  await writeFile(path.join(root, 'Projects', 'Roadmap.md'), '---\nstatus: active\ntags: [planning]\n---\n## Next\n![[sketch.png]]\nIdeas live in [this note](Ideas/Someday.md). #focus');
  await writeFile(path.join(root, 'Projects', 'Ideas', 'Someday.md'), 'Maybe one day. Back to [[Start here]].');
  await writeFile(path.join(root, 'Assets', 'sketch.png'), Buffer.from(PIXEL, 'base64'));
  await writeFile(path.join(root, '.obsidian', 'app.json'), '{}');
  await seed(page); await page.goto('/#/settings');
  await page.getByLabel('Import a folder of Markdown files').setInputFiles(root);
  await expect(page.getByRole('status').filter({ hasText: 'Imported 3 notes and 1 image' })).toBeVisible();
  const workspace = await stored(page);
  const titles = workspace.boards.map((board: { title: string }) => board.title);
  expect(titles).toEqual(expect.arrayContaining(['My Vault', 'Projects'])); expect(titles).not.toContain('Assets');
  const roadmap = workspace.boards.flatMap((board: { items: { title: string }[] }) => board.items).find((item: { title: string }) => item.title === 'Roadmap');
  expect(roadmap.tags).toEqual(['planning', 'focus']); expect(roadmap.content).toContain('[[Someday|this note]]');
  await page.goto(`/#/note/${roadmap.id}`);
  await expect(page.locator('.preview-pane .note-properties-table')).toContainText('active');
  await expect(page.locator('.preview-pane img.markdown-image')).toBeVisible();
  await page.locator('.preview-pane').getByRole('link', { name: 'this note' }).click();
  await expect(page.getByLabel('Note title')).toHaveValue('Someday');
  await expect(page.locator('.backlinks').getByRole('link', { name: 'Roadmap' })).toBeVisible();
});

test('the Showing Up heatmap keeps its size and position on hover', async ({ page }) => {
  await seed(page);
  const heatmap = page.locator('.dashboard-bottom .heatmap'); await expect(heatmap).toBeVisible();
  // Measured against its panel, since hovering scrolls the page to the cell.
  const box = () => heatmap.evaluate(element => { const grid = element.getBoundingClientRect(); const panel = element.closest('.panel')!.getBoundingClientRect(); return { x: grid.x - panel.x, y: grid.y - panel.y, width: grid.width, height: grid.height }; });
  await heatmap.scrollIntoViewIfNeeded(); const before = await box(); const cells = page.locator('.dashboard-bottom .heat-cell');
  for (const index of [await cells.count() - 1, 6, 0]) {
    await cells.nth(index).hover(); await page.waitForTimeout(250);
    expect(await box()).toEqual(before);
    expect(await page.locator('.dashboard-bottom .heatmap-scroll').evaluate(element => element.offsetHeight === element.clientHeight && element.offsetWidth === element.clientWidth)).toBe(true); // no scrollbar taking room
  }
});
