export type LogLevel = 'info' | 'warn' | 'error' | 'debug';
interface LogEntry { timestamp: string; level: LogLevel; feature: string; message: string; data?: unknown }
class Logger {
  private logs: LogEntry[] = [];
  private log(level: LogLevel, feature: string, message: string, data?: unknown) {
    const entry = { timestamp: new Date().toISOString(), level, feature, message, data };
    this.logs.push(entry); if (this.logs.length > 200) this.logs.shift();
    if (import.meta.env?.DEV) console[level](`[${feature}] ${message}`, data ?? '');
  }
  info(feature: string, message: string, data?: unknown) { this.log('info', feature, message, data); }
  warn(feature: string, message: string, data?: unknown) { this.log('warn', feature, message, data); }
  error(feature: string, message: string, data?: unknown) { this.log('error', feature, message, data); }
  debug(feature: string, message: string, data?: unknown) { this.log('debug', feature, message, data); }
  getLogs() { return [...this.logs]; }
}
export const logger = new Logger();

