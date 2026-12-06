const DOTS = [
  [0, 0, 1], [0, 1, 2], [0, 2, 4], [0, 3, 64],
  [1, 0, 8], [1, 1, 16], [1, 2, 32], [1, 3, 128],
] as const;
const DOT_BITS = [[1, 2, 4, 64], [8, 16, 32, 128]] as const;

export function animateBraille(source: string, phase: number, anchor: 'top' | 'bottom' = 'bottom'): string {
  const rows = source.split('\n');
  const width = Math.max(...rows.map((row) => row.length));
  const height = rows.length;
  const cells = rows.map((row) => Array.from(row.padEnd(width, '\u2800'), (cell) => cell.charCodeAt(0) - 0x2800));

  const dotAt = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= width * 2 || y >= height * 4) return false;
    const bit = DOT_BITS[x % 2][y % 4];
    return (cells[Math.floor(y / 4)][Math.floor(x / 2)] & bit) !== 0;
  };

  return rows.map((_, row) => {
    let result = '';
    const distance = anchor === 'bottom' ? (height - 1 - row) : row;
    const flexibility = Math.pow(distance / Math.max(1, height - 1), 1.3);
    const desiredDrift = Math.round(flexibility * 4 * Math.sin(phase - distance * 0.06));
    let first = width * 2;
    let last = -1;
    for (let x = 0; x < width * 2; x++) {
      for (let dy = 0; dy < 4; dy++) {
        if (dotAt(x, row * 4 + dy)) {
          first = Math.min(first, x);
          last = Math.max(last, x);
        }
      }
    }
    const drift = last < 0 ? 0 : Math.max(-first, Math.min(width * 2 - 1 - last, desiredDrift));
    for (let column = 0; column < width; column++) {
      let bits = 0;
      for (const [dx, dy, bit] of DOTS) {
        const x = column * 2 + dx;
        const y = row * 4 + dy;
        if (dotAt(x - drift, y)) bits |= bit;
      }
      result += String.fromCharCode(0x2800 + bits);
    }
    return result;
  }).join('\n');
}
