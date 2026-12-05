import { FULL_QUAD, applyHomography, homography, isConvex, moveQuad, orderQuad, rotateQuad, type Quad } from './image-utils';

const quad: Quad = [
  { x: 0.2, y: 0.2 },
  { x: 0.7, y: 0.2 },
  { x: 0.7, y: 0.7 },
  { x: 0.2, y: 0.7 },
];

describe('moveQuad', () => {
  it('sposta un solo angolo, anche fuori squadra', () => {
    const r = moveQuad(quad, 'c1', 0.1, -0.1);
    expect(r[1].x).toBeCloseTo(0.8);
    expect(r[1].y).toBeCloseTo(0.1);
    expect(r[0]).toEqual(quad[0]);
    expect(r[2]).toEqual(quad[2]);
  });

  it('tiene gli angoli dentro la foto', () => {
    expect(moveQuad(quad, 'c2', 5, 5)[2]).toEqual({ x: 1, y: 1 });
  });

  it('rifiuta un quadrilatero incrociato o non convesso', () => {
    // L'angolo in alto a sinistra trascinato oltre la diagonale.
    expect(moveQuad(quad, 'c0', 0.45, 0.45)).toBe(quad);
  });

  it('sposta un lato e tutto il ritaglio senza deformarlo ai bordi', () => {
    const side = moveQuad(quad, 'e1', 1, 0); // lato destro
    expect(side[1].x).toBe(1);
    expect(side[2].x).toBe(1);
    const all = moveQuad(quad, 'move', -1, 0);
    expect(all[0].x).toBeCloseTo(0);
    expect(all[1].x).toBeCloseTo(0.5);
  });
});

describe('forme', () => {
  it('convessità', () => {
    expect(isConvex(FULL_QUAD)).toBe(true);
    expect(isConvex([quad[0], quad[2], quad[1], quad[3]])).toBe(false);
  });

  it('riordina partendo dall\'angolo in alto a sinistra', () => {
    expect(orderQuad([quad[2], quad[3], quad[0], quad[1]])).toEqual(quad);
  });

  it('ruota il ritaglio con la foto', () => {
    const r = rotateQuad(quad, true);
    expect(r[0].x).toBeCloseTo(0.3);
    expect(r[0].y).toBeCloseTo(0.2);
    expect(rotateQuad(r, false).map((p) => [+p.x.toFixed(6), +p.y.toFixed(6)])).toEqual(quad.map((p) => [p.x, p.y]));
  });

  it('l\'omografia porta il rettangolo negli angoli del quadrilatero', () => {
    const to = [
      { x: 10, y: 20 },
      { x: 300, y: 5 },
      { x: 320, y: 210 },
      { x: 0, y: 190 },
    ];
    const from = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 60 },
      { x: 0, y: 60 },
    ];
    const m = homography(from, to);
    from.forEach((p, i) => {
      const q = applyHomography(m, p);
      expect(q.x).toBeCloseTo(to[i].x, 6);
      expect(q.y).toBeCloseTo(to[i].y, 6);
    });
  });
});
