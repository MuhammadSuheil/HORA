/** Resolves once the launch splash has finished its exit (immediately when there is none). */
export const splashGone = (): Promise<void> => window.horaSplash?.gone ?? Promise.resolve();
/** Starts the splash exit after the app has painted beneath it, so the dissolve reveals a finished screen. */
export function dismissSplash() { requestAnimationFrame(() => requestAnimationFrame(() => window.horaSplash?.ready())); }
