import { clock, duration } from './work-timer.service';

describe('formato del tempo lavorato', () => {
  it('orologio del timer', () => {
    expect(clock(0)).toBe('0:00:00');
    expect(clock(3725)).toBe('1:02:05');
  });
  it('durata delle lavorazioni', () => {
    expect(duration(null)).toBe('—');
    expect(duration(45)).toBe('45 min');
    expect(duration(60)).toBe('1 h');
    expect(duration(125)).toBe('2 h 05 min');
  });
});
