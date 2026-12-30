import type { HexDef, HexTerrain, MapDef, MapId, SettlementDef } from './types';

interface RawHex {
  r: number;
  c: number;
  t: HexTerrain;
  name?: string;
  s?: string; // settlement group id
  port?: boolean;
  eng?: boolean; // The English Border mission card
  inland?: boolean; // on the rim of the map, but at the border instead of the sea
  b2?: boolean; // yellow mark: covered when two people play
  tb?: 1 | 2;
}

function buildMap(
  id: MapId,
  name: string,
  subtitle: string,
  x0: number,
  y0: number,
  dx: number,
  dy: number,
  oddShift: number,
  rawHexes: RawHex[]
): MapDef {
  const byKey = new Map<string, HexDef>();
  const settlementsMap = new Map<string, string[]>();

  for (const h of rawHexes) {
    const key = `${h.r},${h.c}`;
    const xPct = (x0 + (h.c + (h.r % 2 === 1 ? oddShift : 0)) * dx) * 100;
    const yPct = (y0 + h.r * dy) * 100;
    const hex: HexDef = {
      id: key,
      r: h.r,
      c: h.c,
      xPct,
      yPct,
      terrain: h.t,
      name: h.name,
      settlementId: h.s,
      port: h.port,
      englishBorder: h.eng,
      blocked2P: h.b2,
      tiebreaker: h.tb,
    };
    byKey.set(key, hex);
    if (h.s) {
      const list = settlementsMap.get(h.s) ?? [];
      list.push(key);
      settlementsMap.set(h.s, list);
    }
  }

  const neighbors: Record<string, string[]> = {};
  for (const raw of rawHexes) {
    const { r, c } = raw;
    const hex = byKey.get(`${r},${c}`)!;
    const isOdd = r % 2 === 1;
    // Pointy-top hex neighbors depending on odd-row horizontal shift direction
    const deltas =
      oddShift < 0
        ? isOdd
          ? [
              [0, -1], [0, 1], [-1, -1], [-1, 0], [1, -1], [1, 0],
            ]
          : [
              [0, -1], [0, 1], [-1, 0], [-1, 1], [1, 0], [1, 1],
            ]
        : isOdd
          ? [
              [0, -1], [0, 1], [-1, 0], [-1, 1], [1, 0], [1, 1],
            ]
          : [
              [0, -1], [0, 1], [-1, -1], [-1, 0], [1, -1], [1, 0],
            ];

    const adj: string[] = [];
    for (const [dr, dc] of deltas) {
      const nk = `${r + dr},${c + dc}`;
      if (byKey.has(nk)) adj.push(nk);
    }
    neighbors[hex.id] = adj;
    hex.coastline = adj.length < 6 && !raw.inland;
  }

  const settlements: SettlementDef[] = [];
  for (const [sid, hexIds] of settlementsMap.entries()) {
    const len = hexIds.length;
    const size = len === 1 ? 'small' : len === 2 ? 'medium' : len === 3 ? 'large' : 'sprawling';
    settlements.push({ id: sid, size, hexIds });
  }

  return {
    id,
    name,
    subtitle,
    hexRadiusPct: dx * 100,
    hexes: [...byKey.values()],
    neighbors,
    settlements,
  };
}

// ==================== SCOTLAND MAP (143 Spaces, Sub-pixel Aligned to scotland.webp) ====================
const SCOTLAND_RAW: RawHex[] = [
  // Row 0
  { r: 0, c: 0, t: 'settlement', s: 'sc-m-stornoway', b2: true },
  { r: 0, c: 1, t: 'settlement', s: 'sc-m-stornoway', port: true, b2: true },
  { r: 0, c: 3, t: 'energy', b2: true },
  { r: 0, c: 4, t: 'settlement', s: 'sc-s-0-4', b2: true },
  { r: 0, c: 5, t: 'castle', name: 'Thurso Castle', b2: true },
  { r: 0, c: 6, t: 'blank', b2: true },
  // Row 1
  { r: 1, c: 0, t: 'energy', b2: true },
  { r: 1, c: 1, t: 'castle', name: 'Stornoway Castle', b2: true },
  { r: 1, c: 3, t: 'castle', name: 'Ardvreck Castle', b2: true },
  { r: 1, c: 4, t: 'energy', b2: true },
  { r: 1, c: 5, t: 'energy', b2: true },
  { r: 1, c: 6, t: 'blank', b2: true },
  { r: 1, c: 7, t: 'settlement', s: 'sc-s-1-7', port: true },
  // Row 2
  { r: 2, c: 0, t: 'energy', b2: true },
  { r: 2, c: 2, t: 'settlement', s: 'sc-m-ardvreck', b2: true },
  { r: 2, c: 3, t: 'settlement', s: 'sc-m-ardvreck', b2: true },
  { r: 2, c: 4, t: 'energy' },
  { r: 2, c: 5, t: 'settlement', s: 'sc-s-2-5' },
  // Row 3
  { r: 3, c: 2, t: 'energy' },
  { r: 3, c: 3, t: 'energy' },
  { r: 3, c: 4, t: 'energy' },
  { r: 3, c: 5, t: 'castle', name: 'Dornoch Castle' },
  // Row 4
  { r: 4, c: 0, t: 'settlement', s: 'sc-m-skye', port: true },
  { r: 4, c: 1, t: 'energy' },
  { r: 4, c: 2, t: 'castle', name: 'Eilean Donan Castle' },
  { r: 4, c: 3, t: 'food' },
  { r: 4, c: 4, t: 'blank' },
  { r: 4, c: 6, t: 'settlement', s: 'sc-m-elgin' },
  { r: 4, c: 7, t: 'cathedral', name: 'Elgin Cathedral' },
  { r: 4, c: 8, t: 'food' },
  { r: 4, c: 9, t: 'food' },
  // Row 5
  { r: 5, c: 0, t: 'settlement', s: 'sc-m-skye' },
  { r: 5, c: 1, t: 'blank' },
  { r: 5, c: 2, t: 'energy' },
  { r: 5, c: 3, t: 'food' },
  { r: 5, c: 4, t: 'cathedral', name: 'Inverness Cathedral' },
  { r: 5, c: 5, t: 'settlement', s: 'sc-l-inverness' },
  { r: 5, c: 6, t: 'castle', name: 'Inverness Castle' },
  { r: 5, c: 7, t: 'settlement', s: 'sc-m-elgin' },
  { r: 5, c: 8, t: 'food' },
  { r: 5, c: 9, t: 'settlement', s: 'sc-m-aberdeen' },
  { r: 5, c: 10, t: 'cathedral', name: 'Aberdeen Cathedral' },
  // Row 6
  { r: 6, c: 0, t: 'castle', name: 'Armadale Castle' },
  { r: 6, c: 1, t: 'energy' },
  { r: 6, c: 2, t: 'blank' },
  { r: 6, c: 3, t: 'food' },
  { r: 6, c: 4, t: 'settlement', s: 'sc-l-inverness' },
  { r: 6, c: 5, t: 'settlement', s: 'sc-l-inverness' },
  { r: 6, c: 6, t: 'blank' },
  { r: 6, c: 7, t: 'food' },
  { r: 6, c: 8, t: 'castle', name: 'Aberdeen Castle' },
  { r: 6, c: 9, t: 'settlement', s: 'sc-m-aberdeen' },
  // Row 7
  { r: 7, c: 1, t: 'settlement', s: 'sc-s-7-1', port: true },
  { r: 7, c: 2, t: 'energy' },
  { r: 7, c: 3, t: 'castle', name: 'Invergarry Castle' },
  { r: 7, c: 4, t: 'food' },
  { r: 7, c: 5, t: 'blank' },
  { r: 7, c: 6, t: 'energy' },
  { r: 7, c: 7, t: 'settlement', s: 'sc-s-7-7' },
  { r: 7, c: 8, t: 'food' },
  { r: 7, c: 9, t: 'settlement', s: 'sc-m-aberdeen', port: true },
  // Row 8
  { r: 8, c: 1, t: 'energy' },
  { r: 8, c: 2, t: 'energy' },
  { r: 8, c: 3, t: 'energy' },
  { r: 8, c: 4, t: 'food' },
  { r: 8, c: 5, t: 'castle', name: 'Blair Castle' },
  { r: 8, c: 6, t: 'energy' },
  { r: 8, c: 7, t: 'blank', b2: true },
  { r: 8, c: 8, t: 'food', b2: true },
  // Row 9
  { r: 9, c: 1, t: 'castle', name: 'Duart Castle' },
  { r: 9, c: 2, t: 'settlement', s: 'sc-m-oban' },
  { r: 9, c: 3, t: 'cathedral', name: 'Oban Cathedral' },
  { r: 9, c: 4, t: 'food' },
  { r: 9, c: 5, t: 'blank' },
  { r: 9, c: 6, t: 'settlement', s: 'sc-s-9-6' },
  { r: 9, c: 7, t: 'energy', b2: true },
  { r: 9, c: 8, t: 'castle', name: 'Glamis Castle', b2: true },
  // Row 10
  { r: 10, c: 0, t: 'food' },
  { r: 10, c: 1, t: 'food' },
  { r: 10, c: 2, t: 'settlement', s: 'sc-m-oban' },
  { r: 10, c: 3, t: 'food' },
  { r: 10, c: 4, t: 'energy' },
  { r: 10, c: 5, t: 'cathedral', name: 'Perth Cathedral' },
  { r: 10, c: 6, t: 'energy' },
  { r: 10, c: 7, t: 'settlement', s: 'sc-m-glamis', b2: true },
  { r: 10, c: 8, t: 'settlement', s: 'sc-m-glamis', b2: true },
  // Row 11
  { r: 11, c: 2, t: 'food' },
  { r: 11, c: 3, t: 'castle', name: 'Inveraray Castle' },
  { r: 11, c: 4, t: 'energy' },
  { r: 11, c: 5, t: 'energy' },
  { r: 11, c: 6, t: 'castle', name: 'Stirling Castle', tb: 2 },
  { r: 11, c: 7, t: 'energy' },
  // Row 12
  { r: 12, c: 0, t: 'food', b2: true },
  { r: 12, c: 1, t: 'food', b2: true },
  { r: 12, c: 2, t: 'food' },
  { r: 12, c: 3, t: 'energy' },
  { r: 12, c: 4, t: 'settlement', s: 'sc-l-glasgow' },
  { r: 12, c: 5, t: 'energy' },
  { r: 12, c: 6, t: 'energy' },
  { r: 12, c: 7, t: 'settlement', s: 'sc-l-edinburgh', port: true },
  { r: 12, c: 8, t: 'settlement', s: 'sc-l-edinburgh' },
  { r: 12, c: 9, t: 'food' },
  // Row 13
  { r: 13, c: 0, t: 'food', b2: true },
  { r: 13, c: 1, t: 'castle', name: 'Kilberry Castle', b2: true },
  { r: 13, c: 2, t: 'settlement', s: 'sc-m-kilberry', b2: true },
  { r: 13, c: 3, t: 'blank' },
  { r: 13, c: 4, t: 'cathedral', name: 'Glasgow Cathedral' },
  { r: 13, c: 5, t: 'settlement', s: 'sc-l-glasgow' },
  { r: 13, c: 6, t: 'energy' },
  { r: 13, c: 7, t: 'cathedral', name: 'Edinburgh Cathedral' },
  { r: 13, c: 8, t: 'settlement', s: 'sc-l-edinburgh' },
  { r: 13, c: 9, t: 'castle', name: 'Edinburgh Castle', tb: 1 },
  { r: 13, c: 10, t: 'food', eng: true },
  // Row 14
  { r: 14, c: 1, t: 'settlement', s: 'sc-m-kilberry', port: true, b2: true },
  { r: 14, c: 3, t: 'blank' },
  { r: 14, c: 4, t: 'settlement', s: 'sc-l-glasgow' },
  { r: 14, c: 5, t: 'energy' },
  { r: 14, c: 6, t: 'castle', name: 'Neidpath Castle' },
  { r: 14, c: 7, t: 'blank' },
  { r: 14, c: 8, t: 'food' },
  { r: 14, c: 9, t: 'food', eng: true, inland: true },
  // Row 15
  { r: 15, c: 4, t: 'castle', name: 'Culzean Castle' },
  { r: 15, c: 5, t: 'blank' },
  { r: 15, c: 6, t: 'energy' },
  { r: 15, c: 7, t: 'energy' },
  { r: 15, c: 8, t: 'food' },
  { r: 15, c: 9, t: 'food', eng: true, inland: true },
  // Row 16
  { r: 16, c: 3, t: 'food' },
  { r: 16, c: 4, t: 'food' },
  { r: 16, c: 5, t: 'blank' },
  { r: 16, c: 6, t: 'cathedral', name: 'Dumfries Cathedral' },
  { r: 16, c: 7, t: 'blank' },
  { r: 16, c: 8, t: 'castle', name: 'Hermitage Castle', inland: true },
  // Row 17
  { r: 17, c: 3, t: 'food', b2: true },
  { r: 17, c: 4, t: 'settlement', s: 'sc-m-kirkcudbright', b2: true },
  { r: 17, c: 5, t: 'food' },
  { r: 17, c: 6, t: 'castle', name: 'Caerlaverock Castle' },
  { r: 17, c: 7, t: 'settlement', s: 'sc-m-dumfries', eng: true },
  { r: 17, c: 8, t: 'settlement', s: 'sc-m-dumfries', eng: true, inland: true },
  // Row 18
  { r: 18, c: 2, t: 'food', b2: true },
  { r: 18, c: 3, t: 'castle', name: 'Kirkcudbright Castle', b2: true },
  { r: 18, c: 4, t: 'settlement', s: 'sc-m-kirkcudbright', port: true, b2: true },
  { r: 18, c: 5, t: 'blank' },
];

// ==================== IRELAND MAP (Sub-pixel Aligned to ireland.webp) ====================
const IRELAND_RAW: RawHex[] = [
  // Row 0
  { r: 0, c: 4, t: 'blank' },
  { r: 0, c: 5, t: 'castle', name: 'Doe Castle' },
  { r: 0, c: 6, t: 'settlement', s: 'ir-m-doe' },
  { r: 0, c: 7, t: 'blank' },
  { r: 0, c: 8, t: 'castle', name: 'Dunluce Castle' },
  { r: 0, c: 9, t: 'blank' },
  // Row 1
  { r: 1, c: 3, t: 'energy', port: true },
  { r: 1, c: 4, t: 'energy' },
  { r: 1, c: 5, t: 'settlement', s: 'ir-m-doe' },
  { r: 1, c: 6, t: 'tower', name: 'Round Tower (North)' },
  { r: 1, c: 7, t: 'blank' },
  { r: 1, c: 8, t: 'settlement', s: 'ir-s-1-8' },
  { r: 1, c: 9, t: 'blank', port: true },
  // Row 2
  { r: 2, c: 3, t: 'energy' },
  { r: 2, c: 4, t: 'energy' },
  { r: 2, c: 5, t: 'energy', b2: true },
  { r: 2, c: 6, t: 'energy', b2: true },
  { r: 2, c: 7, t: 'blank', b2: true },
  { r: 2, c: 8, t: 'blank' },
  { r: 2, c: 9, t: 'tower', name: 'Round Tower (Antrim)' },
  { r: 2, c: 10, t: 'settlement', s: 'ir-l-belfast' },
  // Row 3
  { r: 3, c: 2, t: 'blank' },
  { r: 3, c: 3, t: 'castle', name: 'Donegal Castle' },
  { r: 3, c: 4, t: 'blank' },
  { r: 3, c: 5, t: 'blank', b2: true },
  { r: 3, c: 6, t: 'settlement', s: 'ir-s-3-6', b2: true },
  { r: 3, c: 7, t: 'food' },
  { r: 3, c: 8, t: 'castle', name: 'Belfast Castle' },
  { r: 3, c: 9, t: 'settlement', s: 'ir-l-belfast' },
  // Row 4
  { r: 4, c: 4, t: 'blank' },
  { r: 4, c: 5, t: 'blank' },
  { r: 4, c: 6, t: 'food' },
  { r: 4, c: 7, t: 'food' },
  { r: 4, c: 8, t: 'food' },
  { r: 4, c: 9, t: 'blank' },
  { r: 4, c: 10, t: 'settlement', s: 'ir-l-belfast' },
  // Row 5
  { r: 5, c: 0, t: 'blank', port: true },
  { r: 5, c: 1, t: 'blank' },
  { r: 5, c: 2, t: 'tower', name: 'Round Tower (Sligo)' },
  { r: 5, c: 3, t: 'settlement', s: 'ir-s-5-3' },
  { r: 5, c: 4, t: 'blank' },
  { r: 5, c: 5, t: 'tower', name: 'Round Tower (Midlands N)' },
  { r: 5, c: 6, t: 'food', b2: true },
  { r: 5, c: 7, t: 'blank', b2: true },
  { r: 5, c: 8, t: 'blank' },
  { r: 5, c: 9, t: 'tower', name: 'Round Tower (Down)' },
  // Row 6
  { r: 6, c: 0, t: 'blank' },
  { r: 6, c: 1, t: 'blank' },
  { r: 6, c: 2, t: 'blank' },
  { r: 6, c: 3, t: 'energy' },
  { r: 6, c: 4, t: 'energy' },
  { r: 6, c: 5, t: 'energy' },
  { r: 6, c: 6, t: 'energy' },
  { r: 6, c: 7, t: 'blank', b2: true },
  { r: 6, c: 8, t: 'settlement', s: 'ir-m-tara' },
  { r: 6, c: 9, t: 'settlement', s: 'ir-m-tara' },
  // Row 7
  { r: 7, c: 0, t: 'tower', name: 'Round Tower (Mayo)' },
  { r: 7, c: 1, t: 'settlement', s: 'ir-s-7-1' },
  { r: 7, c: 2, t: 'food' },
  { r: 7, c: 3, t: 'food' },
  { r: 7, c: 4, t: 'food', b2: true },
  { r: 7, c: 5, t: 'blank', b2: true },
  { r: 7, c: 6, t: 'blank' },
  { r: 7, c: 7, t: 'tower', name: 'Hill of Tara', tb: 2 },
  { r: 7, c: 8, t: 'blank', port: true },
  // Row 8
  { r: 8, c: 0, t: 'blank', b2: true },
  { r: 8, c: 1, t: 'food' },
  { r: 8, c: 2, t: 'food' },
  { r: 8, c: 3, t: 'tower', name: 'Round Tower (Galway)' },
  { r: 8, c: 4, t: 'settlement', s: 'ir-s-8-4', b2: true },
  { r: 8, c: 5, t: 'blank', b2: true },
  { r: 8, c: 6, t: 'settlement', s: 'ir-s-8-6', b2: true },
  { r: 8, c: 7, t: 'blank' },
  { r: 8, c: 8, t: 'settlement', s: 'ir-sp-dublin' },
  { r: 8, c: 9, t: 'settlement', s: 'ir-sp-dublin' },
  // Row 9
  { r: 9, c: 0, t: 'blank', port: true, b2: true },
  { r: 9, c: 1, t: 'settlement', s: 'ir-m-dunguaire' },
  { r: 9, c: 2, t: 'castle', name: 'Dunguaire Castle' },
  { r: 9, c: 3, t: 'blank' },
  { r: 9, c: 4, t: 'energy' },
  { r: 9, c: 5, t: 'energy' },
  { r: 9, c: 6, t: 'blank' },
  { r: 9, c: 7, t: 'blank' },
  { r: 9, c: 8, t: 'castle', name: 'Dublin Castle' },
  { r: 9, c: 9, t: 'settlement', s: 'ir-sp-dublin' },
  // Row 10
  { r: 10, c: 2, t: 'settlement', s: 'ir-m-dunguaire' },
  { r: 10, c: 3, t: 'blank' },
  { r: 10, c: 4, t: 'energy' },
  { r: 10, c: 5, t: 'settlement', s: 'ir-m-birr' },
  { r: 10, c: 6, t: 'blank' },
  { r: 10, c: 7, t: 'settlement', s: 'ir-s-10-7' },
  { r: 10, c: 8, t: 'blank' },
  { r: 10, c: 9, t: 'settlement', s: 'ir-sp-dublin' },
  // Row 11
  { r: 11, c: 1, t: 'blank' },
  { r: 11, c: 2, t: 'tower', name: 'Round Tower (Clare)' },
  { r: 11, c: 3, t: 'blank' },
  { r: 11, c: 4, t: 'castle', name: 'Birr Castle' },
  { r: 11, c: 5, t: 'settlement', s: 'ir-m-birr' },
  { r: 11, c: 6, t: 'blank' },
  { r: 11, c: 7, t: 'tower', name: 'Round Tower (Glendalough)' },
  { r: 11, c: 8, t: 'blank' },
  // Row 12
  { r: 12, c: 1, t: 'blank' },
  { r: 12, c: 2, t: 'settlement', s: 'ir-m-bunratty1' },
  { r: 12, c: 3, t: 'blank' },
  { r: 12, c: 4, t: 'blank' },
  { r: 12, c: 5, t: 'blank' },
  { r: 12, c: 6, t: 'blank' },
  { r: 12, c: 7, t: 'castle', name: 'Kilkenny Castle' },
  { r: 12, c: 8, t: 'blank' },
  { r: 12, c: 9, t: 'settlement', s: 'ir-s-12-9', b2: true },
  // Row 13
  { r: 13, c: 0, t: 'tower', name: 'Round Tower (Shannon)' },
  { r: 13, c: 1, t: 'settlement', s: 'ir-m-bunratty1' },
  { r: 13, c: 2, t: 'castle', name: 'Bunratty Castle' },
  { r: 13, c: 3, t: 'settlement', s: 'ir-m-bunratty2', b2: true },
  { r: 13, c: 4, t: 'tower', name: 'Round Tower (Cashel)' },
  { r: 13, c: 5, t: 'settlement', s: 'ir-m-cahir1' },
  { r: 13, c: 6, t: 'settlement', s: 'ir-m-cahir1' },
  { r: 13, c: 7, t: 'blank' },
  { r: 13, c: 8, t: 'blank', port: true, b2: true },
  // Row 14
  { r: 14, c: 0, t: 'settlement', s: 'ir-s-14-0' },
  { r: 14, c: 1, t: 'food' },
  { r: 14, c: 2, t: 'food' },
  { r: 14, c: 3, t: 'settlement', s: 'ir-m-bunratty2', b2: true },
  { r: 14, c: 4, t: 'blank' },
  { r: 14, c: 5, t: 'castle', name: 'Cahir Castle' },
  { r: 14, c: 6, t: 'blank' },
  { r: 14, c: 7, t: 'tower', name: 'Round Tower (Waterford)' },
  { r: 14, c: 8, t: 'settlement', s: 'ir-s-14-8' },
  // Row 15
  { r: 15, c: 0, t: 'castle', name: 'Ross Castle' },
  { r: 15, c: 1, t: 'food' },
  { r: 15, c: 2, t: 'blank' },
  { r: 15, c: 3, t: 'blank' },
  { r: 15, c: 4, t: 'blank' },
  { r: 15, c: 5, t: 'settlement', s: 'ir-m-cahir2', b2: true },
  { r: 15, c: 6, t: 'settlement', s: 'ir-m-cahir2', b2: true },
  { r: 15, c: 7, t: 'blank', port: true, b2: true },
  // Row 16
  { r: 16, c: 0, t: 'blank' },
  { r: 16, c: 1, t: 'blank' },
  { r: 16, c: 2, t: 'blank' },
  { r: 16, c: 3, t: 'castle', name: 'Blarney Castle', tb: 1 },
  { r: 16, c: 4, t: 'settlement', s: 'ir-l-blarney' },
  { r: 16, c: 5, t: 'blank', port: true },
  // Row 17
  { r: 17, c: 0, t: 'blank' },
  { r: 17, c: 1, t: 'tower', name: 'Round Tower (Kerry)' },
  { r: 17, c: 2, t: 'settlement', s: 'ir-l-blarney' },
  { r: 17, c: 3, t: 'settlement', s: 'ir-l-blarney' },
  // Row 18
  { r: 18, c: 0, t: 'blank', port: true },
  { r: 18, c: 1, t: 'blank' },
  { r: 18, c: 2, t: 'blank', b2: true },
  { r: 18, c: 3, t: 'blank', port: true, b2: true },
];

export const SCOTLAND_MAP: MapDef = buildMap(
  'scotland',
  'Scotland',
  'Best for a first game. Castles, and secret missions from the cathedrals.',
  0.1435,
  0.0855,
  0.0784,
  0.04545,
  -0.5,
  SCOTLAND_RAW
);

export const IRELAND_MAP: MapDef = buildMap(
  'ireland',
  'Ireland',
  'For a second game. Round towers with bonuses, and missions that lie open for all.',
  0.105,
  0.085,
  0.0784,
  0.04545,
  0.5,
  IRELAND_RAW
);

export const MAPS: Record<MapId, MapDef> = {
  scotland: SCOTLAND_MAP,
  ireland: IRELAND_MAP,
};

export function mapById(id: MapId): MapDef {
  return MAPS[id];
}
