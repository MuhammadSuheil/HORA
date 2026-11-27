# HORA desktop application

See [the project README](../README.MD) for features, data storage, backups, and setup.

```powershell
npm install
npm run dev
```

`npm run build` creates the renderer, Electron main process, and preload bundles. `npm run electron` opens that build. `npm run dev:web` runs the separate browser workspace.

Checks: `npm run lint`, `npm test`, `npm run test:e2e`, and (after building) `npm run test:desktop`. Browser tests use installed Chrome. Desktop tests create isolated databases under `artifacts/`; they do not open `hora.db`.
