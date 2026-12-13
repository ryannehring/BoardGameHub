import React, { useMemo } from 'react';

/**
 * Pure TypeScript, zero-dependency ISO/IEC 18004 QR Code encoder (Byte mode,
 * Error Correction Level M, Versions 1–10 — up to 213 UTF-8 bytes).
 * Used for offline LAN Jackbox TV-to-Phone QR scanning with zero external requests.
 */

// GF(256) with primitive polynomial 0x11d (x^8 + x^4 + x^3 + x^2 + 1)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly: number[] = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return Uint8Array.from(poly);
}

function rsComputeEcc(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

interface QrVersionSpec {
  version: number;
  totalCodewords: number;
  ecPerBlock: number;
  /** [group1Count, group1DataLen, group2Count, group2DataLen] for EC Level M */
  blocks: [number, number, number, number];
  alignCenters: number[];
}

// ISO/IEC 18004 Table 9 (Error Correction Level M) + Table E.1 alignment centers
const QR_SPECS_M: QrVersionSpec[] = [
  { version: 1, totalCodewords: 26, ecPerBlock: 10, blocks: [1, 16, 0, 0], alignCenters: [] },
  { version: 2, totalCodewords: 44, ecPerBlock: 16, blocks: [1, 28, 0, 0], alignCenters: [6, 18] },
  { version: 3, totalCodewords: 70, ecPerBlock: 26, blocks: [1, 44, 0, 0], alignCenters: [6, 22] },
  { version: 4, totalCodewords: 100, ecPerBlock: 18, blocks: [2, 32, 0, 0], alignCenters: [6, 26] },
  { version: 5, totalCodewords: 134, ecPerBlock: 24, blocks: [2, 43, 0, 0], alignCenters: [6, 30] },
  { version: 6, totalCodewords: 172, ecPerBlock: 16, blocks: [4, 27, 0, 0], alignCenters: [6, 34] },
  { version: 7, totalCodewords: 196, ecPerBlock: 18, blocks: [4, 31, 0, 0], alignCenters: [6, 22, 38] },
  { version: 8, totalCodewords: 242, ecPerBlock: 22, blocks: [2, 38, 2, 39], alignCenters: [6, 24, 42] },
  { version: 9, totalCodewords: 292, ecPerBlock: 22, blocks: [3, 36, 2, 37], alignCenters: [6, 26, 46] },
  { version: 10, totalCodewords: 346, ecPerBlock: 26, blocks: [4, 43, 1, 44], alignCenters: [6, 28, 50] },
];

// BCH(15,5) format bits for EC Level M (indicator 00) & mask 0..7, XOR 0x5412
const FORMAT_BITS_M = [
  0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0,
];

// BCH(18,6) version info bits for versions 7..10
const VERSION_BITS: Record<number, number> = {
  7: 0x07c94,
  8: 0x085bc,
  9: 0x09a99,
  10: 0x0a4d3,
};

function selectSpec(byteLen: number): QrVersionSpec {
  for (const spec of QR_SPECS_M) {
    const [g1c, g1d, g2c, g2d] = spec.blocks;
    const dataCap = g1c * g1d + g2c * g2d;
    const headerBits = 4 + (spec.version <= 9 ? 8 : 16);
    const totalBits = headerBits + byteLen * 8;
    if (Math.ceil(totalBits / 8) <= dataCap) return spec;
  }
  return QR_SPECS_M[QR_SPECS_M.length - 1];
}

function encodeDataBytes(text: string): { spec: QrVersionSpec; codewords: Uint8Array } {
  const bytes = new TextEncoder().encode(text);
  const spec = selectSpec(bytes.length);
  const [g1c, g1d, g2c, g2d] = spec.blocks;
  const dataCap = g1c * g1d + g2c * g2d;
  const countBits = spec.version <= 9 ? 8 : 16;
  const maxBytes = Math.floor((dataCap * 8 - 4 - countBits) / 8);
  const payload = bytes.length > maxBytes ? bytes.subarray(0, maxBytes) : bytes;

  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };

  // Byte mode indicator (0100)
  pushBits(0b0100, 4);
  pushBits(payload.length, countBits);
  for (let i = 0; i < payload.length; i++) pushBits(payload[i], 8);

  // Terminator (up to 4 zero bits)
  const capBits = dataCap * 8;
  const termLen = Math.min(4, capBits - bits.length);
  for (let i = 0; i < termLen; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const data = new Uint8Array(dataCap);
  let byteIdx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    data[byteIdx++] = b;
  }
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (byteIdx < dataCap) {
    data[byteIdx++] = padBytes[padIdx++ % 2];
  }

  // Split into RS blocks & interleave
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (let i = 0; i < g1c; i++) {
    const slice = data.subarray(offset, offset + g1d);
    dataBlocks.push(slice);
    ecBlocks.push(rsComputeEcc(slice, spec.ecPerBlock));
    offset += g1d;
  }
  for (let i = 0; i < g2c; i++) {
    const slice = data.subarray(offset, offset + g2d);
    dataBlocks.push(slice);
    ecBlocks.push(rsComputeEcc(slice, spec.ecPerBlock));
    offset += g2d;
  }

  const out = new Uint8Array(spec.totalCodewords);
  let outIdx = 0;
  const maxDataLen = Math.max(g1d, g2d);
  for (let col = 0; col < maxDataLen; col++) {
    for (const blk of dataBlocks) {
      if (col < blk.length) out[outIdx++] = blk[col];
    }
  }
  for (let col = 0; col < spec.ecPerBlock; col++) {
    for (const ec of ecBlocks) {
      out[outIdx++] = ec[col];
    }
  }
  return { spec, codewords: out };
}

function maskCondition(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function penaltyScore(grid: Uint8Array[], size: number): number {
  let score = 0;
  // Rule 1: runs of >= 5
  for (let r = 0; r < size; r++) {
    let run = 1;
    for (let c = 1; c < size; c++) {
      if (grid[r][c] === grid[r][c - 1]) {
        run++;
        if (run === 5) score += 3;
        else if (run > 5) score += 1;
      } else {
        run = 1;
      }
    }
  }
  for (let c = 0; c < size; c++) {
    let run = 1;
    for (let r = 1; r < size; r++) {
      if (grid[r][c] === grid[r - 1][c]) {
        run++;
        if (run === 5) score += 3;
        else if (run > 5) score += 1;
      } else {
        run = 1;
      }
    }
  }
  // Rule 2: 2x2 blocks
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = grid[r][c];
      if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) {
        score += 3;
      }
    }
  }
  // Rule 4: dark/light balance
  let dark = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) dark += grid[r][c];
  }
  const pct = (dark * 100) / (size * size);
  score += Math.floor(Math.abs(pct - 50) / 5) * 10;
  return score;
}

export interface QrMatrix {
  version: number;
  size: number;
  modules: boolean[][];
}

export function encodeQrMatrix(text: string): QrMatrix {
  const { spec, codewords } = encodeDataBytes(text);
  const size = 17 + spec.version * 4;

  const isFunc = Array.from({ length: size }, () => new Uint8Array(size));
  const base = Array.from({ length: size }, () => new Uint8Array(size));

  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    isFunc[r][c] = 1;
    base[r][c] = dark ? 1 : 0;
  };

  // Finder patterns + separators
  const drawFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || c < 0 || r >= size || c >= size) continue;
        const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
        const dark = dist !== 2 && dist !== 4;
        setFunc(r, c, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  const centers = spec.alignCenters;
  for (const cr of centers) {
    for (const cc of centers) {
      if ((cr === 6 && cc === 6) || (cr === 6 && cc === size - 7) || (cr === size - 7 && cc === 6)) {
        continue;
      }
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(cr + dr, cc + dc, dist !== 1);
        }
      }
    }
  }

  // Dark module
  setFunc(size - 8, 8, true);

  // Reserve format info strips
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFunc(8, i, false);
      setFunc(i, 8, false);
    }
  }
  for (let i = 0; i < 8; i++) {
    setFunc(8, size - 1 - i, false);
    if (i < 7) setFunc(size - 1 - i, 8, false);
  }

  // Version info (version >= 7)
  const vBits = VERSION_BITS[spec.version];
  if (vBits !== undefined) {
    for (let i = 0; i < 18; i++) {
      const bit = ((vBits >>> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      setFunc(a, b, bit);
      setFunc(b, a, bit);
    }
  }

  // Place data bits zig-zag bottom-right to top-left
  const totalBits = codewords.length * 8;
  let bitIdx = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = right - dx;
        if (isFunc[r][c]) continue;
        let dark = false;
        if (bitIdx < totalBits) {
          const byte = codewords[bitIdx >>> 3];
          dark = ((byte >>> (7 - (bitIdx & 7))) & 1) === 1;
        }
        base[r][c] = dark ? 1 : 0;
        bitIdx++;
      }
    }
    upward = !upward;
  }

  // Evaluate all 8 masks and pick lowest penalty
  let bestMask = 0;
  let bestScore = Infinity;
  let bestGrid = base;

  const writeFormat = (grid: Uint8Array[], mask: number) => {
    const bits = FORMAT_BITS_M[mask];
    for (let i = 0; i <= 5; i++) grid[8][i] = (bits >>> (14 - i)) & 1;
    grid[8][7] = (bits >>> 8) & 1;
    grid[8][8] = (bits >>> 7) & 1;
    grid[7][8] = (bits >>> 6) & 1;
    for (let i = 9; i < 15; i++) grid[14 - i][8] = (bits >>> (14 - i)) & 1;

    for (let i = 0; i < 8; i++) grid[8][size - 1 - i] = (bits >>> i) & 1;
    for (let i = 0; i < 7; i++) grid[size - 7 + i][8] = (bits >>> (14 - i)) & 1;
  };

  for (let mask = 0; mask < 8; mask++) {
    const grid = base.map((row) => row.slice());
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!isFunc[r][c] && maskCondition(mask, r, c)) {
          grid[r][c] ^= 1;
        }
      }
    }
    writeFormat(grid, mask);
    const sc = penaltyScore(grid, size);
    if (sc < bestScore) {
      bestScore = sc;
      bestMask = mask;
      bestGrid = grid;
    }
  }
  void bestMask;

  return {
    version: spec.version,
    size,
    modules: bestGrid.map((row) => Array.from(row, (v) => v === 1)),
  };
}

export interface QrCodeProps {
  value: string;
  size?: number;
  fgColor?: string;
  bgColor?: string;
  label?: string;
  className?: string;
}

export const QrCode: React.FC<QrCodeProps> = ({
  value,
  size = 220,
  fgColor = '#110d14',
  bgColor = '#fbf6ec',
  label = 'Scan QR code to join on phone',
  className,
}) => {
  const { size: count, pathData } = useMemo(() => {
    const matrix = encodeQrMatrix(value);
    const quiet = 4;
    const parts: string[] = [];
    for (let r = 0; r < matrix.size; r++) {
      for (let c = 0; c < matrix.size; c++) {
        if (matrix.modules[r][c]) {
          parts.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
        }
      }
    }
    return { size: matrix.size + quiet * 2, pathData: parts.join('') };
  }, [value]);

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${count} ${count}`}
      role="img"
      aria-label={label}
      className={className}
      shapeRendering="crispEdges"
      style={{ display: 'block', borderRadius: 10 }}
    >
      <rect width={count} height={count} fill={bgColor} />
      <path d={pathData} fill={fgColor} />
    </svg>
  );
};
