import { timeAgo } from './notification-bell';

describe('timeAgo', () => {
  const now = new Date('2026-12-05T12:00:00Z').getTime();
  const ago = (s: number) => timeAgo(new Date(now - s * 1000).toISOString(), now);

  it('descrive il tempo trascorso', () => {
    expect(ago(10)).toBe('adesso');
    expect(ago(5 * 60)).toBe('5 min fa');
    expect(ago(3 * 3600)).toBe('3 h fa');
    expect(ago(30 * 3600)).toBe('ieri');
    expect(ago(5 * 86_400)).toMatch(/30 nov/);
  });
});
