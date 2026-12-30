import React, { useEffect, useState } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import { TableDialog } from '../../hub/TableDialog';
import { ActionButton, FactionEmblem, SignsKey, type CardAction } from './Cards';
import { BASES, baseImageUrl, cardImageUrl, CARDS } from './data';
import { rewardPhrase } from './engine';
import { ALL_FACTIONS, factionPlural, factionShort, settingsFactions } from './factions';
import { SWDB_CUTOUT_ASSETS } from './swdbCutoutAssets';
import type { CardAffiliation, CardDef, MatchSettings } from './types';
import type { Readable } from './usePlay';

export type RulesPage = 'turn' | 'attack' | 'force' | 'words' | 'bases' | 'cards';
export type Help =
  | { page: RulesPage }
  | { what: Readable; /** A question offers this card right now. */ actions?: readonly CardAction[]; back?: RulesPage };

const PAGES: readonly { id: RulesPage; label: string }[] = [
  { id: 'turn', label: 'Your turn' },
  { id: 'attack', label: 'Attacking' },
  { id: 'force', label: 'The Force' },
  { id: 'words', label: 'Words' },
  { id: 'bases', label: 'Bases' },
  { id: 'cards', label: 'Cards' },
];

/** Words that are printed on cards, and what they mean. */
const WORDS: readonly { word: string; fits: RegExp; text: string }[] = [
  { word: 'Capital ship', fits: /capital ship/i, text: 'A big ship. It stays on the table from turn to turn, and the other side must destroy it before it can attack your base.' },
  { word: 'Unit', fits: /\bunits?\b/i, text: 'Every card that is not a big ship. It goes to your discard pile at the end of the turn.' },
  { word: 'Galaxy row', fits: /galaxy row/i, text: 'The six cards in the middle of the table. When one leaves, a new one comes from the galaxy deck.' },
  { word: 'Neutral', fits: /neutral (?!space)/i, text: 'A gray card. Both sides can buy it.' },
  { word: 'Exile', fits: /exile/i, text: 'The card leaves the game for good. Throw out weak cards, and the good ones come into your hand more often.' },
  { word: 'Neutral space', fits: /neutral space|toward neutral/i, text: 'The middle of the Force track. There the Force is with nobody.' },
  { word: 'If the Force is with you', fits: /the Force is with you/i, text: 'The marker of the Force stands on your side of the track.' },
  { word: 'Defeat a target', fits: /defeat/i, text: 'Attack an enemy card in the galaxy row, and beat it.' },
  { word: 'Commit', fits: /commit/i, text: 'Let a card take part in an attack.' },
  { word: 'Victory pile', fits: /victory pile/i, text: 'The bases that somebody has destroyed.' },
  { word: 'Starter', fits: /starter/i, text: 'A card that everybody has from the beginning.' },
  { word: 'Repair', fits: /repair/i, text: 'Take that much damage off your base.' },
  { word: 'Unique', fits: /unique/i, text: 'Marked with a small star before its name. There is only one of it.' },
  { word: 'When revealed', fits: /when revealed/i, text: 'It happens once, when its owner chooses this base.' },
  { word: 'Trooper, Fighter, Droid …', fits: /trooper|fighter|vehicle|droid|bounty hunter|jedi|\bsith\b/i, text: 'The kind of a card, printed under its name. It matters only when another card asks for it.' },
];

const Words: React.FC<{ words: readonly { word: string; text: string }[] }> = ({ words }) => (
  <dl className="sw-words">{words.map((w) => <div key={w.word}><dt>{w.word}</dt><dd>{w.text}</dd></div>)}</dl>
);

/** Whose card it is, and what the others can do with it. */
function kindOf(def: CardDef, settings: MatchSettings): string[] {
  const ship = def.type === 'capital-ship';
  const gray = def.affiliation === 'neutral';
  const lines = [
    gray ? 'A gray card: both sides can buy it.' : `A card of the ${factionPlural(def.affiliation as Exclude<CardAffiliation, 'neutral'>)}. Only they can buy it.`,
    ship ? 'A big ship: it stays on the table, and guards the base. In the galaxy row it cannot be attacked.' : def.cost === 0 ? '' : 'It goes to the discard pile after the turn, and comes back later.',
  ];
  if (!ship && def.reward && (!gray || settings.allowAttackNeutral)) {
    lines.push(`In the galaxy row ${gray ? 'you' : 'the other side'} can attack it: it takes ${def.targetValue ?? def.cost} attack and ${rewardPhrase(def.reward)}.`);
  }
  return lines.filter(Boolean);
}

const Reading: React.FC<{ what: Readable; settings: MatchSettings }> = ({ what, settings }) => {
  const [big, setBig] = useState(false);
  const { def } = what;
  const card = what.kind === 'card' ? what.def : null;
  const damage = what.kind === 'card' ? what.instance?.damage ?? 0 : 0;
  const image = what.kind === 'base' ? baseImageUrl(def.id) : cardImageUrl(def.id);
  const text = def.abilityText;
  const kinds = card?.traits.filter((t) => t !== 'Capital Ship') ?? [];
  const signs: [string, string | number | undefined][] = card
    ? [['Price', card.cost || undefined], ['Attack', card.attack + (what.kind === 'card' ? what.instance?.bonusAttack ?? 0 : 0) || undefined], ['Resources', card.resources || undefined], ['Force', card.force || undefined], ['Hit points', card.hp && (damage > 0 ? `${card.hp - damage} of ${card.hp}` : card.hp)]]
    : [['Hit points', what.kind === 'base' ? what.def.hp : undefined]];
  return (
    <div className="sw-read" data-wide={!card || card.type === 'capital-ship' || undefined} data-big={big || undefined}>
      <button type="button" className="sw-read-art" onClick={() => setBig(!big)} aria-label={big ? 'Make the picture smaller' : 'Make the picture bigger'}><img src={image} alt={def.name} /></button>
      <div>
        <dl className="sw-read-signs">{signs.filter(([, n]) => n !== undefined).map(([word, n]) => <div key={word}><dt>{word}</dt><dd>{n}</dd></div>)}</dl>
        <p className="sw-read-text">{text}</p>
        {card
          ? kindOf(card, settings).map((line) => <p key={line}>{line}</p>)
          : <p>A base of the {factionPlural(what.kind === 'base' ? what.def.faction : 'empire')}. Damage stays on it until it is repaired. When its last hit point is gone, its owner chooses the next base.</p>}
        {kinds.length > 0 && <p>Kind: {kinds.join(', ')}.</p>}
        <Words words={WORDS.filter((w) => w.fits.test(text) && !(card?.type === 'capital-ship' && w.word === 'Capital ship'))} />
      </div>
    </div>
  );
};

/** Pictures with their names. A card that is there more than once is one picture with a number. */
export const Catalog: React.FC<{ of: readonly Readable[]; onRead: (what: Readable) => void }> = ({ of, onRead }) => {
  const kinds = new Map<string, { what: Readable; count: number }>();
  for (const what of of) kinds.set(what.def.id, { what, count: 1 + (kinds.get(what.def.id)?.count ?? 0) });
  return (
    <ul className="sw-catalog" data-wide={of.every((what) => what.kind === 'base') || undefined}>
      {[...kinds.values()].map(({ what, count }) => (
        <li key={what.def.id} data-wide={(what.kind === 'card' && what.def.type === 'capital-ship') || undefined}>
          <button type="button" onClick={() => onRead(what)}>
            <img src={what.kind === 'base' ? baseImageUrl(what.def.id) : cardImageUrl(what.def.id)} alt="" loading="lazy" />
            <b>{count > 1 && `${count} × `}{what.def.name}</b>
            {what.kind === 'base' && <span>{what.def.hp} hit points</span>}
          </button>
        </li>
      ))}
    </ul>
  );
};

const Rules: React.FC<{ page: RulesPage; settings: MatchSettings; onRead: (what: Readable) => void }> = ({ page, settings, onRead }) => {
  const sides = settingsFactions(settings);
  const [side, setSide] = useState<CardAffiliation>(sides.empire);
  if (page === 'turn') {
    return (
      <div className="sw-rules">
        <h3>What you want</h3>
        <p>Destroy {settings.basesToWin} bases of the other side before they destroy {settings.basesToWin} of yours. Everybody begins with a small base. When it is destroyed, you choose the next one at the start of your turn.</p>
        <h3>What you do on your turn</h3>
        <p>In any order, and as often as you can:</p>
        <ul>
          <li><b>Play cards</b> from your hand. They give you what their signs say.</li>
          <li><b>Buy cards</b> with your resources: cards of your own side and gray ones from the galaxy row, or an Outer Rim Pilot beside it. What you buy goes to your discard pile.</li>
          <li><b>Attack</b> with the cards that have attack, each one once.</li>
          <li><b>Use</b> what your cards and your base can do. A button on them says so.</li>
        </ul>
        <SignsKey />
        <h3>How it ends</h3>
        <p>Tap “End turn”. Resources and attack that you did not use are gone. All your cards go to your discard pile, also the ones left in your hand. Only big ships stay. Then you draw 5 new cards. When your deck is empty, the discard pile is shuffled and becomes your deck again.</p>
      </div>
    );
  }
  if (page === 'attack') {
    return (
      <div className="sw-rules">
        <p>All your cards that are ready attack together, and only as many as it takes. If you want to choose, tap the cards first, then the button on what they attack.</p>
        <h3>The enemy base</h3>
        <p>Damage stays on it from turn to turn. What is more than its last hit point does not hit the next base.</p>
        <h3>Big ships</h3>
        <p>As long as the other side has one, you cannot attack the base. Attack one ship at a time. Damage stays on it, and what is too much is lost.</p>
        <h3>An enemy card in the galaxy row</h3>
        <p>It takes as much attack as its price, all at once. The card is gone, so the other side cannot buy it, and you get the reward that is printed upside down on it. Big ships in the row cannot be attacked.</p>
      </div>
    );
  }
  if (page === 'force') {
    return (
      <div className="sw-rules">
        <img className="sw-rules-marker" src={SWDB_CUTOUT_ASSETS.tokens.forceMarker} alt="The marker of the Force" />
        <p>The marker stands on a track at the top of the table: three steps for each side, and one in the middle. Cards with the sign of the Force pull it toward your side.</p>
        <h3>The Force is with you</h3>
        <p>That is so while the marker stands on your side. Then your cards that say “If the Force is with you” do more. In the middle it is with nobody.</p>
        <h3>All the way</h3>
        <p>When your turn begins and the marker is on your last step, you get 1 extra resource.</p>
      </div>
    );
  }
  if (page === 'words') return <Words words={WORDS} />;
  const shown = [sides.empire, sides.rebel, ...ALL_FACTIONS.filter((f) => f !== sides.empire && f !== sides.rebel)];
  return (
    <>
      <div className="sw-chips" role="group" aria-label="Which side?">
        {[...shown, ...(page === 'cards' ? ['neutral' as const] : [])].map((f) => (
          <button key={f} type="button" aria-pressed={side === f} onClick={() => setSide(f)}><FactionEmblem affiliation={f} size={17} /> {f === 'neutral' ? 'Gray' : factionShort(f)}</button>
        ))}
      </div>
      <Catalog
        of={page === 'bases'
          ? BASES.filter((b) => b.faction === side).map((def) => ({ kind: 'base', def }))
          : CARDS.filter((c) => c.affiliation === side).map((def) => ({ kind: 'card', def }))}
        onRead={onRead}
      />
    </>
  );
};

interface SwdbHelpProps {
  help: Help | null;
  settings: MatchSettings;
  /** What can be done with it now. */
  actionsFor?: (what: Readable) => readonly CardAction[];
  onChange: (next: Help | null) => void;
}

/** One card or base to read, with the buttons it has on the table, or all the rules. */
export const SwdbHelp: React.FC<SwdbHelpProps> = ({ help, settings, actionsFor, onChange }) => {
  const top = React.useRef<HTMLDivElement>(null);
  useEffect(() => { top.current?.scrollTo(0, 0); }, [help]);
  if (!help) return null;
  const close = () => onChange(null);
  const reading = 'what' in help ? help : null;
  const page = 'page' in help ? help.page : null;
  const title = reading ? reading.what.def.name : 'All the rules';
  const actions = reading ? reading.actions ?? actionsFor?.(reading.what) ?? [] : [];
  return (
    <TableDialog className="bgh-dialog-frame" maxWidth={reading ? 780 : 860} label={title} onDismiss={close}>
      <div className="sw-sheet">
        <header>
          {reading?.back && <button type="button" className="sw-sheet-back" onClick={() => onChange({ page: reading.back! })}><ArrowLeft size={18} aria-hidden="true" /> Back</button>}
          <h2>{title}</h2>
          <button type="button" className="sw-close" onClick={close} aria-label={`Close: ${title}`}><X size={22} /></button>
        </header>
        {page && (
          <nav className="sw-chips" aria-label="Rules">
            {PAGES.map((p) => <button key={p.id} type="button" aria-pressed={p.id === page} onClick={() => onChange({ page: p.id })}>{p.label}</button>)}
          </nav>
        )}
        <div className="sw-sheet-body" ref={top}>
          {reading ? <Reading key={reading.what.def.id} what={reading.what} settings={settings} /> : <Rules page={page!} settings={settings} onRead={(what) => onChange({ what, back: page! })} />}
        </div>
        {actions.length > 0 && (
          <footer>
            {actions.map((a) => (
              <div key={a.id}>
                <ActionButton action={{ ...a, run: () => { close(); a.run(); } }} long className="sw-big-btn" />
                {a.off && <p>{a.off}</p>}
              </div>
            ))}
          </footer>
        )}
      </div>
    </TableDialog>
  );
};
