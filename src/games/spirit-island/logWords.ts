import { count, plainLands } from './tableTalk';

// The engine's log is there to check the rules. This tells the same to somebody who has just looked up.

type Say = string | ((...parts: string[]) => string);

const cap = (word: string) => word[0].toUpperCase() + word.slice(1);
/** "Sands (II)" goes into brackets of its own. */
const kind = (label: string) => label.replace(/ \((I+)\)/, ' $1');

const WORDS: readonly (readonly [RegExp, Say])[] = [
  [/^Game started with .+?: (.+)\.$/, who => `The game begins. ${who.replace(/ \(([^)]+)\)/g, ' is $1')}.`],
  [/^Initial Setup Explore: (.+) — (\d+) Explorers? arrived\. .*$/, (label, n) => `The first ${count(+n, 'Explorer')} arrive (${kind(label)}).`],
  [/^=== Turn (\d+): Spirit Phase ===$/, 'Turn $1: grow and play cards.'],
  [/^--- Fast Powers Phase ---$/, 'Fast powers.'],
  [/^--- Invader Phase ---$/, 'The Invaders’ turn.'],
  [/^--- Slow Powers Phase ---$/, 'Slow powers.'],
  [/^--- Time Passes \(End of Turn (\d+)\) ---$/, 'Turn $1 is over.'],

  [/^(.+) chose Growth: (.+)\.$/, '$1 grows: $2.'],
  [/^(.+) completed Growth and gained (\d+) Energy income \(Total: (\d+)\)\.$/, '$1 gets $2 Energy and has $3 now.'],
  [/^(.+) gained \+?(\d+) Energy( from .+)?\.$/, (who, n, from) => `${who} gets ${n} Energy${from ?? ''}.`],
  [/^(.+) gained (?:Minor|Major) Power: (.+)\.$/, '$1 gets a new card: $2.'],
  [/^(.+) reclaimed all Power Cards\.$/, '$1 takes back all used cards.'],
  [/^(.+) reclaimed (.+)\.$/, '$1 takes back $2.'],
  [/^(.+) forgot (.+)\.$/, '$1 gives up $2.'],
  [/^(.+) placed Presence in (.+) from .+\.$/, '$1 adds 1 Presence in $2.'],
  [/^(.+) destroyed 1 Presence in (.+)\.$/, '$1 loses 1 Presence in $2.'],
  [/^(.+) may use up to 2 Slow Powers as Fast this turn\.$/, '$1 may use 2 slow powers as fast ones this turn.'],

  [/^(.+?) (?:resolves|uses|unleashes) (.+?)(?: \((?:Tier|cost) [^)]*\))? on (.+?)(?: \(Threshold met!\))?[.!]$/, '$1 uses $2 on $3.'],
  [/^(.+?):? generated \+?(\d+)(?: extra)? Fear(?: in \S+| from .+)?[.!]$/, '$1: $2 Fear.'],
  [/^(.+?):? added Defend (\d+) in (\S+)\.$/, '$1: Defend $2 in $3.'],
  [/^(?:Pushed|Gathered) 1 (explorer|town|city|dahan|\S+) from (\S+) -> (\S+)\.$/i, (piece, from, to) => `1 ${cap(piece)} moves from ${from} to ${to}.`],
  [/^(.+) auto-distributed (\d+) Damage in (\S+) \((\d+) destroyed\)\.$/, '$1: $2 damage in $3, $4 destroyed.'],
  [/^(.+) dealt (\d+) Damage in (\S+), wiping all (\d+) Invader(?:\(s\)|s)?!$/, (what, n, land, k) => `${what}: ${n} damage in ${land}, ${+k === 1 ? '1 Invader' : `all ${k} Invaders`} destroyed.`],
  [/^(.+) dealt (\d+) (?:dreamed )?Damage to (explorer|town|city) in (\S+)\.$/, (what, n, piece, land) => `${what}: ${n} damage on 1 ${cap(piece)} in ${land}.`],
  [/^(.+) destroyed (?:a|1) (explorer|town|city|Dahan) in (\S+?)[.!]$/i, (what, piece, land) => `${what}: 1 ${cap(piece)} destroyed in ${land}.`],
  [/^Removed 1 Blight from (\S+) \(Blight Pool: \d+\)\.$/, '1 Blight is taken away from $1.'],

  [/^Ravage in (\S+): (\d+) Attack - (\d+) Defend = (\d+) Net Damage\.$/, (land, attack, defend, through) =>
    `The Invaders attack ${land} with ${attack} damage.${defend === '0' ? '' : through === '0' ? ' Defend stops all of it.' : ` Defend stops ${defend} of it.`}`],
  [/^Ravage in (\S+) killed (\d+) Dahan .*$/, (land, n) => `${n} Dahan ${n === '1' ? 'falls' : 'fall'} in ${land}.`],
  [/^Dahan (?:struck simultaneously|counterattacked) in (\S+) for (\d+) Damage \((\d+) Invader\S* destroyed\)!$/, (land, damage, n) =>
    `The Dahan in ${land} hit back with ${damage} damage: ${count(+n, 'Invader')} destroyed.`],
  [/^Ravage: No Ravage card on Turn 1\.$/, 'There is no attack in the first turn.'],
  [/^Ravage \((.+)\): No Invaders ravaged\.$/, label => `No land is attacked (${kind(label)}).`],
  [/^[^(]+ \((.+)\): Built nothing\.$/, label => `Nothing is built (${kind(label)}).`],
  [/^[^(]+ \((.+)\): Built (.+)\.$/, (label, what) => `The Invaders build ${what} (${kind(label)}).`],
  [/^Explore \((.+), Stage \d\): (\d+) Explorers? arrived\.$/, (label, n) => `${count(+n, 'Explorer')} ${n === '1' ? 'arrives' : 'arrive'} (${kind(label)}).`],

  [/^1 Blight added to (\S+) \(Blight Pool: (\d+)\)\.$/, '1 Blight is added in $1, $2 left.'],
  [/^Blight in (\S+) destroyed 1 Presence of (.+)!$/, '$2 loses 1 Presence in $1.'],
  [/^Blight cascades from (\S+)! .*$/, '$1 was blighted already, so the Blight spreads to a neighbor.'],
  [/^THE ISLAND IS BLIGHTED! Revealed "(.+?)": .*$/, 'The island is blighted. The card is $1.'],
  [/^Blighted Island \(Downward Spiral\): .*$/, 'The island is blighted: every spirit loses 1 Presence.'],
  [/^Blighted Island \(Memory Fades to Dust\): .*$/, 'The island is blighted: every spirit gives up a card or loses 1 Presence.'],
  [/^Fear Card earned! .*$/, 'You earn a Fear card.'],
  [/^Terror Level increased to Level (\d)!$/, level => `Terror Level ${'I'.repeat(+level)} begins.`],
  [/^Fear Card "(.+?)" \(Terror \d\): (.+)$/, 'Fear card “$1”: $2'],
  [/^No earned Fear Cards to resolve this turn\.$/, 'No Fear card this turn.'],
  [/^Blight Defeat! .*$/, 'There is no more Blight on the card: the island is lost.'],
  [/^[\w ]+ (?:Defeat|Victory)! (.+)$/, '$1'],
];

export function logWords(message: string): string {
  const text = plainLands(message);
  for (const [pattern, say] of WORDS) {
    const hit = pattern.exec(text);
    if (hit) return typeof say === 'string' ? text.replace(pattern, say) : say(...hit.slice(1));
  }
  return text;
}
