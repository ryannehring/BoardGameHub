import { describe, expect, it } from 'vitest';
import { encodeQrMatrix } from './QrCode';

describe('offline QR code encoder', () => {
  it('encodes LAN Jackbox join URLs into valid ISO/IEC 18004 matrices with finder, timing, and dark modules', () => {
    const url = 'http://192.168.1.42:5173/?game=blood-on-the-clocktower&room=CROW&view=phone';
    const m = encodeQrMatrix(url);

    expect(m.version).toBeGreaterThanOrEqual(4);
    expect(m.version).toBeLessThanOrEqual(10);
    expect(m.size).toBe(17 + m.version * 4);
    expect(m.modules).toHaveLength(m.size);

    // Top-left 7x7 finder outer border & 3x3 center must be dark
    for (let i = 0; i < 7; i++) {
      expect(m.modules[0][i]).toBe(true);
      expect(m.modules[6][i]).toBe(true);
      expect(m.modules[i][0]).toBe(true);
      expect(m.modules[i][6]).toBe(true);
    }
    expect(m.modules[3][3]).toBe(true);
    expect(m.modules[1][1]).toBe(false);

    // Dark module at (4*version + 9, 8)
    expect(m.modules[m.size - 8][8]).toBe(true);

    // Timing pattern alternates starting dark at index 8
    for (let i = 8; i < m.size - 8; i++) {
      expect(m.modules[6][i]).toBe(i % 2 === 0);
      expect(m.modules[i][6]).toBe(i % 2 === 0);
    }

    // Deterministic output
    expect(encodeQrMatrix(url)).toEqual(m);
  });
});
