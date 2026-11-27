import { describe, it, expect, beforeEach } from 'vitest';
import { initAppearance, readReduceTransparency, setReduceTransparency } from '../lib/appearance';

describe('appearance flags', () => {
  beforeEach(() => { localStorage.clear(); delete document.documentElement.dataset.transparency; });

  it('describes the browser workspace when there is no desktop bridge', () => {
    initAppearance();
    expect(document.documentElement.dataset.platform).toBe('web');
    expect(document.documentElement.dataset.material).toBe('false');
    expect(document.documentElement.dataset.transparency).toBe('full');
  });
  it('remembers Reduce Transparency and applies it immediately', () => {
    setReduceTransparency(true);
    expect(document.documentElement.dataset.transparency).toBe('reduced');
    expect(readReduceTransparency()).toBe(true);
    initAppearance();
    expect(document.documentElement.dataset.transparency).toBe('reduced');
    setReduceTransparency(false);
    expect(readReduceTransparency()).toBe(false);
  });
});
