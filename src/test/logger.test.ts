import { describe, it, expect } from 'vitest';
import { logger } from '../utils/logger';

describe('Logger', () => {
  it('should store logs in memory', () => {
    logger.info('TestFeature', 'This is a test message', { userId: 1 });
    const logs = logger.getLogs();

    expect(logs.length).toBeGreaterThan(0);
    const lastLog = logs[logs.length - 1];
    expect(lastLog.level).toBe('info');
    expect(lastLog.feature).toBe('TestFeature');
    expect(lastLog.message).toBe('This is a test message');
    expect(lastLog.data).toEqual({ userId: 1 });
  });
});
