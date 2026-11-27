// Performance and background-mode check for the desktop app.
// Runs the built app against a throwaway database and profile (never the real workspace), seeds a large workspace,
// then measures startup, IPC latency, typing responsiveness, and memory, and walks the whole background cycle:
// close → hidden in the tray → restart as the tray-only process → wake back into the full app.
// Memory is reported as Task Manager does: the private working set of every HORA process.
// Usage (Windows): npm run build && npm run test:perf
import { _electron as electron } from '@playwright/test';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, readFile, rm, unlink } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';

const NOTES = 1000, BOARDS = 10, IMAGES = 12, IMAGE_KB = 200, RELEASE_MS = 3000;
const budgets = { startupMs: 4000, getWorkspaceMs: 250, saveNoteMs: 40, payloadMb: 2, typingLongTasks: 3, hiddenCpuPercent: 1.5, trayOnlyMb: 60, trayOnlyCpuPercent: .5, wakeMs: 6000 };
const directory = await mkdtemp(path.join(os.tmpdir(), 'hora-perf-'));
const marker = path.basename(directory); // Every HORA process for this run has the profile path on its command line.
const profile = path.join(directory, 'profile');
await mkdir(profile, { recursive: true });
// The one-time "still running" notification would pop up on the desktop during the run; mark it as already shown.
await writeFile(path.join(profile, 'preferences.json'), JSON.stringify({ closeToTray: true, openAtLogin: false, trayHintShown: true }));
const readyFile = path.join(directory, 'ready.json');
const env = { ...process.env, HORA_DB_PATH: path.join(directory, 'hora.db'), HORA_RELEASE_AFTER_MS: String(RELEASE_MS), HORA_READY_FILE: readyFile };
delete env.ELECTRON_RUN_AS_NODE; delete env.VITE_DEV_SERVER_URL; delete env.HORA_SMOKE_TEST;

const results = []; const failures = [];
const record = (name, value, unit, budget) => { results.push({ name, value: typeof value === 'number' ? Math.round(value * 10) / 10 : value, unit, budget: budget ?? '' }); if (budget !== undefined && value > budget) failures.push(`${name}: ${value.toFixed(1)}${unit} > ${budget}${unit}`); };
const check = (name, ok) => { results.push({ name, value: ok ? 'pass' : 'FAIL', unit: '', budget: '' }); if (!ok) failures.push(name); };
const step = name => process.stderr.write(`[perf] ${name}
`);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/** HORA processes for this run, with Task Manager's memory (private working set) and total CPU time. */
function processes() {
  const script = `Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'electron.exe' -and $_.CommandLine -and $_.CommandLine.Contains('${marker}') } | ForEach-Object {
    $perf = Get-CimInstance Win32_PerfFormattedData_PerfProc_Process -Filter "IDProcess = $($_.ProcessId)" -ErrorAction SilentlyContinue
    $cpu = (Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue).TotalProcessorTime.TotalMilliseconds
    $type = if ($_.CommandLine -match '--type=([\\w-]+)') { $Matches[1] } else { 'main' }
    '{0}|{1}|{2}|{3}' -f $_.ProcessId, $type, $(if ($perf) { $perf.WorkingSetPrivate } else { 0 }), $cpu }`;
  return execFileSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8' }).trim().split(/\r?\n/).filter(Boolean)
    .map(line => { const [pid, type, bytes, cpu] = line.split('|'); return { pid: Number(pid), type, mb: Number(bytes) / 1048576, cpuMs: Number(cpu) || 0 }; });
}
const totalMb = list => list.reduce((sum, entry) => sum + entry.mb, 0);
const describe = list => Object.entries(list.reduce((groups, entry) => ({ ...groups, [entry.type]: (groups[entry.type] || 0) + entry.mb }), {})).map(([type, mb]) => `${type} ${Math.round(mb)}`).join(', ');
/** CPU used by this run's processes over a window, as a percentage of the whole machine (as Task Manager shows). */
async function cpuPercent(ms) {
  // Compared per process: a process that starts or exits between samples must not skew the total.
  const before = new Map(processes().map(entry => [entry.pid, entry.cpuMs])); const start = performance.now(); await sleep(ms);
  const used = processes().reduce((sum, entry) => sum + (before.has(entry.pid) ? Math.max(0, entry.cpuMs - before.get(entry.pid)) : 0), 0);
  return used / ((performance.now() - start) * os.cpus().length) * 100;
}
async function waitFor(condition, timeout, label) {
  const start = performance.now();
  while (performance.now() - start < timeout) { if (await condition()) return performance.now() - start; await sleep(150); }
  throw new Error(`Timed out: ${label}`);
}

let app;
try {
  // ---------- Full app ----------
  let start = performance.now();
  app = await electron.launch({ args: ['.', `--user-data-dir=${profile}`], env, timeout: 30000 });
  const page = await app.firstWindow();
  await page.getByRole('heading', { name: /Good / }).waitFor({ timeout: 20000 });
  record('Cold start to first content', performance.now() - start, ' ms', budgets.startupMs);

  // A large workspace: many notes plus image attachments.
  const ids = await page.evaluate(async ({ NOTES, BOARDS, IMAGES, IMAGE_KB }) => {
    const api = window.electronAPI; const boards = [];
    for (let b = 0; b < BOARDS; b++) boards.push(await api.saveBoard({ title: `Board ${b + 1}` }));
    const words = 'quiet notes make room for thinking and building something useful every day'.split(' ');
    let first = '';
    for (let n = 0; n < NOTES; n++) {
      const content = Array.from({ length: 120 }, (_, i) => words[(n + i) % words.length]).join(' ');
      const id = await api.saveNote({ boardId: boards[n % BOARDS], title: `Note ${n + 1}`, content, tags: [`tag${n % 12}`] });
      if (!first) first = id;
    }
    const pixel = 'A'.repeat(Math.floor(IMAGE_KB * 1024 / 4) * 4);
    for (let i = 0; i < IMAGES; i++) await api.saveNote({ boardId: boards[i % BOARDS], type: 'attachment', title: `Image ${i + 1}`, content: `data:image/png;base64,${pixel}` });
    return { first };
  }, { NOTES, BOARDS, IMAGES, IMAGE_KB });
  record('Seeded workspace', NOTES + IMAGES, ' items');

  // Timed inside the page: returning the workspace to this script would measure test-harness serialization instead.
  const inPage = (count, call, args) => page.evaluate(async ({ count, call, args }) => { const times = []; for (let i = 0; i < count; i++) { const start = performance.now(); await window.electronAPI[call](typeof args === 'string' ? args : { ...args, content: `Edit ${i}` }); times.push(performance.now() - start); } return times.reduce((a, b) => a + b, 0) / count; }, { count, call, args });
  record('workspace:get (full reload, avg of 10)', await inPage(10, 'getWorkspace', ''), ' ms', budgets.getWorkspaceMs);
  record('note:save (avg of 25)', await inPage(25, 'saveNote', { id: ids.first }), ' ms', budgets.saveNoteMs);
  record('Workspace payload (images served separately)', await page.evaluate(async () => JSON.stringify(await window.electronAPI.getWorkspace()).length / 1e6), ' MB', budgets.payloadMb);

  // Typing in the editor: autosave must not stall the page by re-reading the whole workspace.
  await page.reload(); await page.getByRole('heading', { name: /Good / }).waitFor();
  await page.evaluate(id => { location.hash = `#/note/${id}`; }, ids.first);
  const editor = page.getByLabel('Note content'); await editor.waitFor(); await editor.click(); await page.keyboard.press('End');
  await page.evaluate(() => { window.__longTasks = []; new PerformanceObserver(list => { for (const entry of list.getEntries()) window.__longTasks.push(entry.duration); }).observe({ type: 'longtask', buffered: false }); });
  for (let burst = 0; burst < 4; burst++) { await page.keyboard.type(' typing steadily while autosave runs', { delay: 15 }); await page.waitForTimeout(950); }
  await page.locator('.save-status.saved').waitFor({ timeout: 5000 });
  record('Long tasks (>50 ms) while typing with autosave', (await page.evaluate(() => window.__longTasks)).length, '', budgets.typingLongTasks);
  const visible = processes();
  record('Window open: memory (Task Manager)', totalMb(visible), ' MB'); record('  by process (MB)', describe(visible), '');

  step('close');
  // ---------- Close → hidden in the tray ----------
  const exited = new Promise(resolve => app.process().once('exit', resolve));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
  await sleep(300);
  const hidden = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map(window => window.isVisible()));
  check('Closing hides to the tray (app keeps running)', hidden.length === 1 && hidden[0] === false);
  record('Hidden window: CPU', await cpuPercent(1500), ' %', budgets.hiddenCpuPercent);

  step('release');
  // ---------- Restart as the tray-only process ----------
  await Promise.race([exited, sleep(RELEASE_MS + 15000)]);
  app = null; // That process has exited; the tray-only one replaces it.
  await waitFor(() => { const list = processes(); return list.length > 0 && list.every(entry => entry.type === 'main' || entry.type === 'crashpad-handler'); }, 15000, 'tray-only process');
  await sleep(2500); // Let startup settle before measuring.
  const tray = processes();
  check('After the delay the full app is replaced by a tray-only process', tray.some(entry => entry.type === 'main') && !tray.some(entry => ['gpu-process', 'renderer'].includes(entry.type)));
  record('Tray-only: memory (Task Manager)', totalMb(tray), ' MB', budgets.trayOnlyMb); record('  by process (MB)', describe(tray), '');
  record('Tray-only: CPU', await cpuPercent(3000), ' %', budgets.trayOnlyCpuPercent);

  step('wake');
  // ---------- Wake: a second launch (like clicking the tray icon) restarts the full app ----------
  // The woken app records (via HORA_READY_FILE) when its window first loads the workspace from the database.
  await unlink(readyFile).catch(() => undefined);
  start = performance.now();
  const electronPath = createRequire(import.meta.url)('electron');
  spawn(electronPath, ['.', `--user-data-dir=${profile}`], { env, stdio: 'ignore', detached: true }).unref();
  await waitFor(async () => !!(await readFile(readyFile, 'utf8').catch(() => '')), 20000, 'woken window loading the workspace');
  const ready = JSON.parse(await readFile(readyFile, 'utf8'));
  record('Wake from tray to workspace loaded', ready.at - Date.now() + (performance.now() - start), ' ms', budgets.wakeMs);
  const woken = processes();
  check('Woken app is the full app again (window, renderer)', woken.some(entry => entry.type === 'renderer'));
  check('Woken app shows the saved workspace', ready.boards === BOARDS);
} finally {
  step('finally');
  if (app) await app.close().catch(() => undefined);
  // Stop whatever this run left running (the woken app or a tray-only process), then remove its files.
  for (const entry of processes().filter(item => item.type === 'main')) { try { execFileSync('taskkill', ['/PID', String(entry.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* Already gone. */ } }
  await sleep(800);
  await rm(directory, { recursive: true, force: true }).catch(() => undefined);
}
console.table(results);
if (failures.length) { console.error(`Performance check failed:\n- ${failures.join('\n- ')}`); process.exit(1); }
console.log('Performance check passed.');
