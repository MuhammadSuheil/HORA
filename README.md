<div align="center">

<img src="build/icon.png" width="88" alt="HORA app icon"/>

# hora.

**A calm, local-first desktop workspace for notes, tasks, habits — and anything else you want to keep track of.**

[![Version](https://img.shields.io/badge/version-0.6.1-007aff?style=flat-square)](#download)
[![Platform](https://img.shields.io/badge/Windows-10%20%7C%2011-0078d4?style=flat-square&logo=windows&logoColor=white)](#download)
[![Electron](https://img.shields.io/badge/Electron-41-47848f?style=flat-square&logo=electron&logoColor=white)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-19-61dafb?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![SQLite](https://img.shields.io/badge/SQLite-local-003b57?style=flat-square&logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![Tests](https://img.shields.io/badge/tests-41%20unit%20%C2%B7%2016%20e2e-34c759?style=flat-square)](#quality)

[Download](#download) · [Tour](#a-quick-tour) · [Trackers](#trackers-track-anything) · [From Obsidian](#coming-from-obsidian) · [How it works](#how-it-works) · [Develop](#develop)

<br/>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/splash-dark.webp"/>
  <img src="docs/screenshots/splash.webp" width="720" alt="The HORA splash: the hora wordmark over a softly moving gradient, which pixelates and dissolves in a diagonal sweep into the workspace"/>
</picture>

<sub>Hora App home screen</sub>

</div>

---

## Why hora

Most productivity apps want an account, a subscription, and a connection. **hora** lives entirely on your computer. Your notes, tasks, habits, and trackers sit in one SQLite file that you own, back up, and restore yourself — no server, no sign-in, no telemetry.

It's designed to feel like a native Apple app on Windows: Inter type, system colors, frosted glass over your desktop, springy motion, and right-click menus everywhere.

<table>
<tr>
<td width="33%" valign="top">

**🗂 Organise**<br/>
Shelter boards you can drag, resize, pin, and colour. Notes, tasks, folders, and images inside. Markdown with backlinks.

</td>
<td width="33%" valign="top">

**✅ Act**<br/>
Tasks with priorities and due dates, smart lists, and a board view. Habits with weekly targets, streaks, and ranks.

</td>
<td width="33%" valign="top">

**📊 Track anything**<br/>
Build your own tracker — five daily prayers, job applications, workouts, moods — with your own options and statuses.

</td>
</tr>
</table>

## A quick tour

<details open>
<summary><b>Overview</b> — your day at a glance, in light and dark</summary>
<br/>

| Light | Dark |
| --- | --- |
| <img src="docs/screenshots/overview.png" alt="Overview in light mode: greeting, today's page banner, weekly habit ring, metrics, activity chart"/> | <img src="docs/screenshots/overview-dark.png" alt="Overview in dark mode"/> |

Activity over two weeks, a month, or three; a weekly habit ring; workspace breakdown; a habit heatmap; reminders; and recently edited notes.

</details>

<details>
<summary><b>Shelter</b> — boards that make room as you drag</summary>
<br/>

<img src="docs/screenshots/shelter.png" alt="Shelter: a grid of resizable collection cards"/>

Drag a card and its neighbours glide out of the way. Pull a corner to resize. Pin, focus, recolour, and fill boards with notes, tasks, folders, and local images.

</details>

<details>
<summary><b>Right-click menus</b> — on almost everything</summary>
<br/>

<img src="docs/screenshots/context-menu.png" alt="A glass context menu on a Shelter card with New Board, Add to board, Edit, Pin, Focus, Card Size, and Delete"/>

Cards, the items inside them, notes, tasks, habits and their days, trackers and their entries, the sidebar, and Overview all have context menus. They stay on screen, work from the keyboard (<kbd>Shift</kbd>+<kbd>F10</kbd>, arrows, <kbd>Enter</kbd>, <kbd>Esc</kbd>), and the <kbd>…</kbd> buttons open the same menu.

</details>

<details>
<summary><b>Get Good</b> — habits with honest numbers</summary>
<br/>

<img src="docs/screenshots/habits.png" alt="Get Good: a weekly habit table with done, missed, and rest days"/>

Weekly targets, explicit Done / Missed / Rest logging, streaks (rest days keep them alive), ranks from E to SSS, a heatmap, and a weekday chart.

</details>

<details>
<summary><b>Tasks</b> — smart lists and a board</summary>
<br/>

<img src="docs/screenshots/tasks.png" alt="Tasks: smart list tiles and a task table"/>

Open, Overdue, Completed, and All, with priorities and due dates. Switch to the board and drag tasks between To do and Done.

</details>

## Trackers: track anything

Habits answer *"did I do it?"*. Trackers answer *"how did it go?"* — with options **you** define.

| Type | Example | You log |
| --- | --- | --- |
| **Daily check-ins** | Prayer: Fajr, Dhuhr, Asr, Maghrib, Isha | Each prayer as *Mosque*, *Home*, *Late*, or *Missed* |
| **List of entries** | Job applications | Each application as *Applied* → *Interview* → *Offer* / *Rejected* |

Mark which options **count** (Mosque and Home count; Missed doesn't) and hora turns them into progress, streaks, a 30-day breakdown, and a success rate.

| Daily check-ins | A list with statuses |
| --- | --- |
| <img src="docs/screenshots/trackers-daily.png" alt="A prayer tracker: today's five prayers with Mosque, Home, Late, Missed chips, metrics, and a 30-day breakdown"/> | <img src="docs/screenshots/trackers-list.png" alt="A job application tracker: status tiles, entries with status pills, and weekly bars"/> |

<details>
<summary><b>The tracker editor</b> — templates, presets, and a live preview</summary>
<br/>

| Start from a template | Shape it your way |
| --- | --- |
| <img src="docs/screenshots/tracker-templates.png" alt="Template gallery: Prayer, Job applications, Workout, Mood, Reading list, and start from scratch"/> | <img src="docs/screenshots/tracker-editor.png" alt="Tracker editor with name, colour, icon, type, check-ins, and a live preview"/> |

- Templates: **Prayer, Job applications, Workout, Mood, Reading list**, or start from scratch.
- One-click presets: *Five prayers*, *Three meals*, *Done or skipped*, *Job pipeline*…
- Drag rows (or use the arrow keys) to reorder; pick each option's colour; switch **Counts** on or off.
- Removing an option that has history warns you, saves a safety backup, and deletes only those entries.

</details>

## Coming from Obsidian

Bring your vault with you. **Drag the vault folder onto Shelter**, or use **Shelter → Import** or **Settings → Your data → Choose Folder**.

| In your vault | In hora |
| --- | --- |
| Top-level folders | Boards (an existing board with the same name is reused) |
| Deeper folders | Folders inside those boards |
| `[[Note]]`, `[[Note\|alias]]`, `[[Note#Heading]]` | Links and backlinks, exactly as written |
| `![[image.png]]`, `![](assets/image.png)` | Images stored in hora and shown inline, moved next to the note that uses them |
| `[text](Other note.md)` | `[[Other note\|text]]` |
| Frontmatter (`tags`, `status`, …) and `#inline/tags` | Tags, plus a properties table at the top of the note |
| `.obsidian`, `.trash`, and other hidden folders | Skipped |

### Drop anything in

Drag files from File Explorer straight onto a board, or into a note while you write (pasting images works too):

| You drop | hora |
| --- | --- |
| **PNG, JPEG, GIF, WebP** (up to 10 MB) | Stores the image: shown on the board, or embedded in the note |
| **Markdown or text** | Creates a note from it |
| **PDF, Word, Excel, slides, video, anything else** | Keeps a **link** to the file where it is — nothing is copied, so the workspace stays light. Double-click opens it in its own app; right-click for **Show in File Explorer** or **Copy Path**. A moved or deleted file is marked missing. |

> [!TIP]
> Programs and scripts (`.exe`, `.bat`, `.ps1`, …) are never launched from a link — only shown in File Explorer — so an imported link can't run code on a double-click.

## Runs quietly in the background

Closing the window keeps hora in the system tray. After a minute hidden, it hands over to a tiny tray-only process — **about 23 MB and 0% CPU** in Task Manager — and wakes back into the full app in well under a second.

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Open: launch (splash)
    Open --> Hidden: close window
    Hidden --> Open: tray icon / shortcut
    Hidden --> TrayOnly: hidden for 60 s
    TrayOnly --> Open: tray icon or action<br/>(restarts the full app)
    Open: Full app · ~350 MB
    Hidden: Window hidden · 0% CPU
    TrayOnly: Tray-only · ~23 MB · 0% CPU
```

Tray actions — **New Note**, **Today's Page**, **Search** — survive the restart. *Open at login* starts straight in tray-only mode.

## How it works

```mermaid
flowchart LR
    subgraph Renderer["Renderer · React 19 (sandboxed)"]
        UI["Pages & components"] --> Store["Zustand store"]
    end
    Store -- "window.electronAPI" --> Preload["Preload<br/>contextBridge"]
    Preload -- "IPC (validated)" --> Main["Main process<br/>Electron 41"]
    Main --> DB[("SQLite<br/>better-sqlite3 · WAL")]
    Main --> Assets["hora-asset://<br/>cached images"]
    Main --> Tray["Tray & background mode"]
    DB -. "safety copies" .-> Backups["*.bak before deletes,<br/>imports, migrations"]
```

<details>
<summary><b>Engineering notes</b></summary>
<br/>

- **Security:** context isolation, sandboxed renderer, a strict Content Security Policy, and every IPC payload validated in the main process. Only raster images are served from the database (never SVG).
- **Data safety:** additive migrations, a backup before every migration, delete, and import (the newest 20 delete backups are kept), and JSON export/import that validates before replacing anything.
- **Performance:** a full reload of 1,000+ items takes ~25 ms; saving a note ~1 ms; images stream over a cacheable `hora-asset://` protocol instead of being inlined; no long tasks while typing.
- **Window:** sized to your screen on first launch (at most 1280×820) and always kept fully on-screen — restoring from maximised never overflows.
- **Splash:** drawn on a canvas by a tiny script so it's part of the very first paint, in white or near-black to match your appearance setting. The letters rise in one by one and the dot springs in (transforms only, no per-frame blur), starting once the app's code has loaded so it stays smooth; the exit pixelates the frame and dissolves it in a diagonal sweep. Honors *Reduce Motion*.
- **Design:** Apple system colours, Inter, frosted glass over Windows 11 acrylic, spring physics, and a *Reduce Transparency* setting.

</details>

## Download

Get the latest **`HORA-Setup-<version>.exe`** from [**Releases**](../../releases/latest) (Windows 10/11, x64). The installer lets you choose a folder, adds Start-menu and desktop shortcuts, and keeps your data when you uninstall.

> [!NOTE]
> The installer isn't code-signed yet, so Windows SmartScreen may say "Windows protected your PC". Choose **More info → Run anyway**.

Your workspace lives at `%APPDATA%\HORA\hora.db`. **Settings → Your data** shows the path and exports a portable JSON backup (images included).

## Keyboard shortcuts

| Action | Windows | macOS |
| --- | --- | --- |
| Search everything | <kbd>Ctrl</kbd> <kbd>K</kbd> | <kbd>⌘</kbd> <kbd>K</kbd> |
| New note | <kbd>Ctrl</kbd> <kbd>N</kbd> | <kbd>⌘</kbd> <kbd>N</kbd> |
| Today's page | <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>D</kbd> | <kbd>⌘</kbd> <kbd>Shift</kbd> <kbd>D</kbd> |
| Save note | <kbd>Ctrl</kbd> <kbd>S</kbd> | <kbd>⌘</kbd> <kbd>S</kbd> |
| Toggle sidebar | <kbd>Ctrl</kbd> <kbd>\\</kbd> | <kbd>⌘</kbd> <kbd>\\</kbd> |
| Back / forward | <kbd>Ctrl</kbd> <kbd>[</kbd> / <kbd>]</kbd> | <kbd>⌘</kbd> <kbd>[</kbd> / <kbd>]</kbd> |
| Settings | <kbd>Ctrl</kbd> <kbd>,</kbd> | <kbd>⌘</kbd> <kbd>,</kbd> |
| Context menu | Right-click, <kbd>Shift</kbd> <kbd>F10</kbd> | Right-click |

## Develop

Requires **Node.js 22.12+** (Node 24 recommended).

```powershell
npm install
npm run dev          # desktop app with hot reload
npm run dev:web      # browser-only workspace (separate local-storage data)
npm run build        # renderer + Electron bundles
npm run dist         # Windows installer → release/HORA-Setup-<version>.exe
```

<details>
<summary><b>Project structure</b></summary>
<br/>

```text
hora/
├─ electron/      main process: window, tray & background mode, validated IPC, image protocol, preload
├─ db/            SQLite schema (Drizzle) and additive migrations
├─ src/
│  ├─ pages/      Overview, Shelter, All Notes, Editor, Tasks, Get Good, Trackers, Connections, Settings
│  ├─ components/ shell, sidebar, dialogs, context menu, tracker editor, charts
│  ├─ lib/        model, validation, tracker rules & stats, store, dates, motion, browser adapter
│  └─ styles/     design tokens (glass layers), layouts, responsive rules
├─ public/        splash script and app icon
├─ build/         installer icons
├─ e2e/           Playwright browser workflows
└─ scripts/       desktop, performance, and packaged-app checks
```

</details>

<details>
<summary><b>Troubleshooting</b></summary>
<br/>

- **Native SQLite error after a Node or Electron update:** run `npm run rebuild:native`.
- **`npm run dist` fails with "Cannot create symbolic link" while extracting winCodeSign:** enable Windows Developer Mode, or extract that archive once into `%LOCALAPPDATA%\electron-builder\Cache\winCodeSign\winCodeSign-2.6.0`.
- **Vitest reports "failed to find the current suite":** run it from a terminal whose path starts with an uppercase `D:\` (a lowercase `d:` makes Vitest load itself twice).

</details>

## Quality

| Check | Command | Covers |
| --- | --- | --- |
| Lint & types | `npm run lint` | ESLint + strict TypeScript |
| Unit | `npm test` | Dates, streaks, layout, backups, store, tracker rules & statistics, Obsidian import planning, note covers (41 tests) |
| Browser | `npm run test:e2e` | 16 workflows: notes, Shelter drag & resize, menus, habits, trackers, tracker editor, file drops, vault import, backup round trip, splash, heatmap, no overflow from 390 px to desktop |
| Desktop | `npm run test:desktop` | Electron + SQLite on an isolated database: migrations, CRUD, image protocol, trackers, linked files, window fitting, heatmap hover, tray actions |
| Performance | `npm run test:perf` | Startup, IPC, typing, and Task Manager memory/CPU through close → tray-only → wake |
| Package | `npm run test:package` | The installed `HORA.exe`: native SQLite, persistence, version |

Every desktop check runs on a temporary database and profile — none of them touches your own workspace.

---

<div align="center">
<sub>Made by <a href="https://github.com/MuhammadSuheil">@MuhammadSuheil</a> · Everything stays on your computer.</sub>
</div>
