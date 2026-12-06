import { animateBraille } from './braille-motion';

describe('braille flower motion', () => {
  it('changes the dot structure while preserving the rectangular braille grid', () => {
    const source = Array.from({ length: 12 }, () => '⠀⠀⣿⣿⣿⠀⠀').join('\n');
    const first = animateBraille(source, 0);
    const later = animateBraille(source, 2);

    expect(first).not.toEqual(later);
    expect(later.split('\n').length).toBe(12);
    expect(later.split('\n').every((row) => row.length === 7)).toBeTrue();
    expect(later.replace(/\n/g, '')).toMatch(/^[\u2800-\u28ff]+$/);
    expect(later.split('\n')[11]).toEqual(source.split('\n')[11]);
  });

  it('keeps the appropriate edge anchored and preserves dots within padded rows', () => {
    const source = Array.from({ length: 12 }, () => '⠀⠀⠀⠀⣶⣿⣶⠀⠀⠀⠀').join('\n');
    const rows = source.split('\n');
    const bottom = animateBraille(source, 1.3).split('\n');
    const top = animateBraille(source, 1.3, 'top').split('\n');
    const countDots = (row: string) => Array.from(row).reduce(
      (count, cell) => count + (cell.charCodeAt(0) - 0x2800).toString(2).replace(/0/g, '').length, 0,
    );

    expect(bottom[11]).toBe(rows[11]);
    expect(top[0]).toBe(rows[0]);
    expect(bottom[0]).not.toBe(rows[0]);
    expect(top[11]).not.toBe(rows[11]);
    expect(bottom.map(countDots)).toEqual(rows.map(countDots));
    expect(top.map(countDots)).toEqual(rows.map(countDots));
  });

  it('does not drop dots at the edges of the artwork', () => {
    const source = ['⣿⠀⠀⣿', '⣿⠀⠀⣿', '⣿⠀⠀⣿'].join('\n');
    for (const phase of [0, 1, 2, 3, 4, 5]) {
      expect(animateBraille(source, phase)).toBe(source);
    }
  });
});
