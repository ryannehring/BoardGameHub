// Merlin's Tree board (Tag Team: Arthur's Legacy, Fighters' Guide p.6-7).
// Every space, link and Action icon below was read from the printed Tree board.
// x / y are % positions on the 1039x2126 board art (boards/merlin_tree.webp).

export type TreeBranch = 'heal' | 'block' | 'attack' | 'direct';

export type TreeAction =
  | { kind: 'heal'; amount: number; target: 'self' | 'partner' }
  | { kind: 'block' }
  | { kind: 'deflect' }
  | { kind: 'cancel' }
  | { kind: 'attack'; target: 'opp' | 'oppPartner' }
  | { kind: 'partnerAttack' }
  | { kind: 'direct'; amount: number; target: 'opp' | 'oppPartner' };

export interface TreeNode {
  id: string;
  parent: string | null;
  branch: TreeBranch | null; // null = shared trunk spaces (start, first space up / down)
  end?: boolean; // ringed end-of-Branch space
  actions: TreeAction[];
  x: number;
  y: number;
}

const pct = (x: number, y: number) => ({ x: (x / 1039) * 100, y: (y / 2126) * 100 });

const N = (
  id: string,
  parent: string | null,
  branch: TreeBranch | null,
  actions: TreeAction[],
  px: number,
  py: number,
  end = false
): TreeNode => ({ id, parent, branch, actions, end, ...pct(px, py) });

export const MERLIN_TREE: TreeNode[] = [
  N('root', null, null, [], 519, 1062),
  // Branches above ground (Heal on the left, Block on the right)
  N('up', 'root', null, [], 520, 870),
  N('h1', 'up', 'heal', [{ kind: 'heal', amount: 1, target: 'self' }], 343, 780),
  N('h2', 'h1', 'heal', [{ kind: 'heal', amount: 1, target: 'self' }], 343, 590),
  N('h2e', 'h2', 'heal', [{ kind: 'heal', amount: 2, target: 'self' }], 165, 665, true),
  N('h3', 'h2', 'heal', [{ kind: 'heal', amount: 1, target: 'partner' }], 258, 483),
  N('h3e1', 'h3', 'heal', [{ kind: 'heal', amount: 2, target: 'partner' }], 183, 315, true),
  N(
    'h3e2',
    'h3',
    'heal',
    [
      { kind: 'heal', amount: 1, target: 'self' },
      { kind: 'heal', amount: 1, target: 'partner' },
    ],
    408,
    228,
    true
  ),
  N('b1', 'up', 'block', [], 690, 815),
  N('b1e', 'b1', 'block', [{ kind: 'block' }], 845, 680, true),
  N('b2', 'b1', 'block', [{ kind: 'block' }], 617, 650),
  N('b3', 'b2', 'block', [{ kind: 'block' }], 603, 445),
  N('b4', 'b3', 'block', [{ kind: 'block' }], 663, 300),
  N('b4e', 'b4', 'block', [{ kind: 'cancel' }], 663, 130, true),
  N('b5', 'b3', 'block', [{ kind: 'block' }], 810, 375),
  N('b5e', 'b5', 'block', [{ kind: 'deflect' }], 905, 190, true),
  // Roots below ground (Attack on the left, Direct Damage on the right)
  N('down', 'root', null, [], 518, 1240),
  N('a1', 'down', 'attack', [], 378, 1372),
  N('a1e', 'a1', 'attack', [{ kind: 'attack', target: 'opp' }], 210, 1265, true),
  N('a2', 'a1', 'attack', [{ kind: 'attack', target: 'opp' }], 210, 1440),
  N('a3', 'a2', 'attack', [{ kind: 'attack', target: 'opp' }], 120, 1600),
  N('a4', 'a3', 'attack', [{ kind: 'attack', target: 'opp' }], 140, 1770),
  N('a4e', 'a4', 'attack', [{ kind: 'partnerAttack' }], 180, 1975, true),
  N('a5', 'a2', 'attack', [{ kind: 'attack', target: 'opp' }], 378, 1610),
  N(
    'a5e',
    'a5',
    'attack',
    [
      { kind: 'attack', target: 'opp' },
      { kind: 'attack', target: 'oppPartner' },
    ],
    395,
    1820,
    true
  ),
  N('x0e', 'down', 'direct', [{ kind: 'direct', amount: 1, target: 'opp' }], 828, 1345, true),
  N('x1', 'down', 'direct', [{ kind: 'direct', amount: 1, target: 'opp' }], 610, 1460),
  N('x2', 'x1', 'direct', [{ kind: 'direct', amount: 2, target: 'opp' }], 627, 1665),
  N('x2e', 'x2', 'direct', [{ kind: 'direct', amount: 3, target: 'opp' }], 655, 1910, true),
  N(
    'x3',
    'x2',
    'direct',
    [
      { kind: 'direct', amount: 1, target: 'opp' },
      { kind: 'direct', amount: 1, target: 'oppPartner' },
    ],
    828,
    1760
  ),
  N(
    'x3e',
    'x3',
    'direct',
    [
      { kind: 'direct', amount: 2, target: 'opp' },
      { kind: 'direct', amount: 2, target: 'oppPartner' },
    ],
    895,
    1955,
    true
  ),
];

export const TREE_NODES: Record<string, TreeNode> = Object.fromEntries(
  MERLIN_TREE.map((n) => [n.id, n])
);

export const TREE_BRANCH_LABEL: Record<TreeBranch, string> = {
  heal: 'healing branch',
  block: 'blocking branch',
  attack: 'attacking branch',
  direct: 'damage branch',
};

function childrenOf(id: string): TreeNode[] {
  return MERLIN_TREE.filter((n) => n.parent === id);
}

function branchesBelow(id: string): Set<TreeBranch> {
  const out = new Set<TreeBranch>();
  const walk = (nid: string) => {
    const n = TREE_NODES[nid];
    if (n.branch) out.add(n.branch);
    for (const c of childrenOf(nid)) walk(c.id);
  };
  walk(id);
  return out;
}

/** Branches already holding another Special marker (max 1 marker per Branch). */
export function takenBranches(markers: string[], activeIdx: number | null): Set<TreeBranch> {
  const out = new Set<TreeBranch>();
  markers.forEach((m, i) => {
    if (i === activeIdx) return;
    const b = TREE_NODES[m]?.branch;
    if (b) out.add(b);
  });
  return out;
}

/** Spaces the moving marker may advance onto (never backwards, never into a full Branch). */
export function legalTreeMoves(markers: string[], activeIdx: number | null): string[] {
  if (activeIdx === null || activeIdx === undefined) return [];
  const cur = TREE_NODES[markers[activeIdx]];
  if (!cur || cur.end) return [];
  const taken = takenBranches(markers, activeIdx);
  return childrenOf(cur.id)
    .filter((c) => {
      if (c.branch) return !taken.has(c.branch);
      // Shared trunk space: only worth entering if a free Branch lies beyond it.
      return [...branchesBelow(c.id)].some((b) => !taken.has(b));
    })
    .map((c) => c.id);
}

export function describeTreeActions(actions: TreeAction[]): string {
  if (actions.length === 0) return 'nothing yet';
  return actions
    .map((a) => {
      switch (a.kind) {
        case 'heal':
          return a.target === 'self' ? `he heals ${a.amount}` : `his partner heals ${a.amount}`;
        case 'block':
          return 'block';
        case 'deflect':
          return 'send the attack back';
        case 'cancel':
          return 'cancel the other card';
        case 'attack':
          return a.target === 'opp' ? 'attack' : 'attack the other fighter’s partner';
        case 'partnerAttack':
          return 'his partner attacks';
        case 'direct':
          return a.target === 'opp'
            ? `the other fighter loses ${a.amount} health`
            : `that fighter’s partner loses ${a.amount} health`;
      }
      return '';
    })
    .join(', ');
}
