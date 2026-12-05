import { moveCrop } from './image-utils';

describe('moveCrop', () => {
  const start = { x: 0.2, y: 0.2, w: 0.5, h: 0.5 };

  it('sposta senza uscire dall\'immagine', () => {
    expect(moveCrop(start, 'move', 0.1, -0.1)).toEqual({ x: 0.30000000000000004, y: 0.1, w: 0.5, h: 0.5 });
    expect(moveCrop(start, 'move', 1, 1)).toEqual({ x: 0.5, y: 0.5, w: 0.5, h: 0.5 });
  });

  it('ridimensiona dagli angoli tenendo fermo il lato opposto', () => {
    const r = moveCrop(start, 'nw', -0.1, -0.1);
    expect(r.x).toBeCloseTo(0.1);
    expect(r.x + r.w).toBeCloseTo(0.7);
    expect(r.y + r.h).toBeCloseTo(0.7);
    expect(moveCrop(start, 'se', 1, 1)).toEqual({ x: 0.2, y: 0.2, w: 0.8, h: 0.8 });
  });

  it('non scende sotto la dimensione minima', () => {
    const r = moveCrop(start, 'e', -1, 0);
    expect(r.w).toBe(0.05);
  });
});
