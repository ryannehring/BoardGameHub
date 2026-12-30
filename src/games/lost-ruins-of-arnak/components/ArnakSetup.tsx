import React from 'react';
import { ArrowLeft, BookOpen, Play } from 'lucide-react';
import type { LobbyMember } from '../../../hub/lanSync';
import { savedPlayerName, savePlayerName } from '../../../hub/partyCoach';
import { SeedInputRow } from '../../../hub/SeedControls';
import { GuideButton } from '../../../hub/tableCoach';
import { NameInput, WaysToPlay, type Way } from '../../../hub/waysToPlay';
import { ARNAK_DELUXE_ASSETS } from '../arnakCutoutAssets';
import { PLAYER_COLOR_HEX, RULEBOOK_URL } from '../assets';
import { BOARD_SIDES } from '../data/board';
import { ARNAK_GUIDE } from '../guide';
import type { ArnakState, BoardSide, PlayerColor } from '../types';
import { TempleArt } from './ArnakBoard';

export const AI_NAMES = ['Dr. Vance', 'Montague', 'Renata'];

/** The four camps, in the shape of the hub's own picks. */
export const CAMPS: { id: PlayerColor; label: string; emoji: string }[] = [
  { id: 'red', label: 'Red', emoji: '' },
  { id: 'blue', label: 'Blue', emoji: '' },
  { id: 'yellow', label: 'Yellow', emoji: '' },
  { id: 'green', label: 'Green', emoji: '' },
];

/** Everything that is chosen on the first page. */
export interface SetupChoices {
  way: Way;
  name: string;
  color: PlayerColor;
  opponents: number;
  /** How hard the rival of the solo rules is. */
  redTiles: number;
  /** How many share this device. */
  count: number;
  people: { name: string; color: PlayerColor }[];
  side: BoardSide;
  seed: string;
}

export const firstChoices = (): SetupChoices => ({
  way: 'friends',
  name: savedPlayerName(),
  color: 'red',
  opponents: 1,
  redTiles: 2,
  count: 2,
  people: CAMPS.map((c) => ({ name: '', color: c.id })),
  side: 'bird',
  seed: '',
});

/** What was chosen for a match on this device: the page may have been loaded anew since then. */
export function choicesOf({ players, rival, boardSide = 'bird' }: ArnakState): Partial<SetupChoices> {
  const people = players.filter((p) => !p.isAi).map(({ name, color }) => ({ name, color }));
  if (people.length > 1) {
    const free = CAMPS.filter((c) => !people.some((p) => p.color === c.id));
    return { way: 'device', side: boardSide, count: people.length, people: [...people, ...free.map((c) => ({ name: '', color: c.id }))] };
  }
  const me = { side: boardSide, color: people[0].color };
  return rival ? { ...me, way: 'alone', redTiles: rival.difficulty } : { ...me, way: 'computer', opponents: players.length - 1 };
}

/** Bird Temple or Snake Temple, with a picture of each temple. */
export const BoardSidePicker: React.FC<{ value: BoardSide; onPick?: (side: BoardSide) => void }> = ({ value, onPick }) => (
  <div className="arnak-choice">
    <h3>Side of the board</h3>
    <div className="arnak-side-picker" role="group" aria-label="Side of the board">
      {(['bird', 'snake'] as const).map((s) => (
        <button key={s} type="button" aria-pressed={value === s} disabled={!onPick} onClick={() => onPick?.(s)}>
          <TempleArt side={s} />
          <span>
            <strong>{BOARD_SIDES[s].name}</strong>
            <small>{s === 'bird' ? 'Best for a first game' : 'Harder: Fear on the way up, and assistants to rescue'}</small>
          </span>
        </button>
      ))}
    </div>
  </div>
);

/** In the waiting room: a color of your own, that nobody else can take. */
export const CampPicker: React.FC<{ members: readonly LobbyMember[]; clientId: string; onPick: (color: PlayerColor) => void }> = ({
  members, clientId, onPick,
}) => {
  const mine = members.find((m) => m.clientId === clientId)?.meta?.color;
  const owners = members.filter((m) => m.clientId !== clientId && m.meta?.color);
  return (
    <section className="pl-picks">
      <h2>Your color</h2>
      <div role="group" aria-label="Your color">
        {CAMPS.map((c) => (
          <button
            key={c.id}
            type="button"
            className="arnak-camp-pick"
            style={{ background: PLAYER_COLOR_HEX[c.id] }}
            aria-pressed={mine === c.id}
            aria-label={c.label}
            disabled={owners.some((m) => m.meta!.color === c.id)}
            onClick={() => onPick(c.id)}
          >
            <img src={ARNAK_DELUXE_ASSETS.archaeologists[c.id]} alt="" />
          </button>
        ))}
      </div>
      {owners.length > 0 && (
        <p>Taken: {owners.map((m) => `${CAMPS.find((c) => c.id === m.meta!.color)?.label} by ${m.name}`).join(', ')}</p>
      )}
    </section>
  );
};

const ColorRow: React.FC<{ value: PlayerColor; onPick: (color: PlayerColor) => void }> = ({ value, onPick }) => (
  <div className="arnak-colors" role="group" aria-label="Color">
    {CAMPS.map((c) => (
      <button key={c.id} type="button" style={{ background: PLAYER_COLOR_HEX[c.id] }} aria-label={c.label} aria-pressed={value === c.id} onClick={() => onPick(c.id)}>
        <img src={ARNAK_DELUXE_ASSETS.archaeologists[c.id]} alt="" />
      </button>
    ))}
  </div>
);

const Numbers: React.FC<{ label: string; from: number; to: number; value: number; onPick: (n: number) => void; children?: React.ReactNode }> = ({
  label, from, to, value, onPick, children,
}) => (
  <div className="arnak-choice">
    <h3>{label}</h3>
    <div role="group" aria-label={label}>
      {Array.from({ length: to - from + 1 }, (_, i) => from + i).map((n) => (
        <button key={n} type="button" aria-pressed={value === n} onClick={() => onPick(n)}>{n}</button>
      ))}
    </div>
    {children}
  </div>
);

export const ArnakSetup: React.FC<{
  choices: SetupChoices;
  onChoose: (patch: Partial<SetupChoices>) => void;
  error: string | null;
  /** A match on this device that can go on. */
  unfinished: React.ReactNode;
  onOpenRoom: () => Promise<unknown>;
  onJoin: (code: string) => Promise<unknown>;
  onTv: () => void;
  onStart: () => void;
  onRules: () => void;
  onBackHome: () => void;
}> = ({ choices: s, onChoose, error, unfinished, onOpenRoom, onJoin, onTv, onStart, onRules, onBackHome }) => {
  const setPerson = (idx: number, patch: Partial<SetupChoices['people'][number]>) =>
    onChoose({
      // Whoever takes a color gets it, and the other one takes theirs.
      people: s.people.map((p, i) => (i === idx ? { ...p, ...patch } : patch.color === p.color ? { ...p, color: s.people[idx].color } : p)),
    });
  return (
    <div className="arnak-shell arnak-first" style={{ backgroundImage: `linear-gradient(rgba(12, 10, 6, 0.62), rgba(12, 10, 6, 0.84)), url(${ARNAK_DELUXE_ASSETS.tabletopBg})` }}>
      <main className="arnak-folio">
        <header className="tc-theme" data-theme="temple">
          <img src={ARNAK_DELUXE_ASSETS.hubCover} alt="" />
          <div>
            <h1>Lost Ruins of Arnak</h1>
            <p>Lead an expedition on a lost island: discover sites, overcome guardians and climb to the Lost Temple.</p>
          </div>
          <GuideButton guide={ARNAK_GUIDE} onRules={onRules} />
        </header>

        {error && <p className="arnak-first-error" role="alert">{error}</p>}
        {unfinished}

        <WaysToPlay
          gameType="lost-ruins-of-arnak" theme="temple" ways={['friends', 'tv', 'computer', 'device', 'alone']} way={s.way} onWay={(way) => onChoose({ way })}
          texts={{ alone: 'Against the rival from the box' }} name={s.name} onName={(name) => onChoose({ name })}
          onOpen={onOpenRoom} onJoin={onJoin} onTv={onTv} computersInRooms
        >
          <div className="wp-card">
            {s.way === 'device' ? (
              <>
                <Numbers label="How many of you?" from={2} to={4} value={s.count} onPick={(count) => onChoose({ count })} />
                <div className="arnak-people">
                  {s.people.slice(0, s.count).map((p, i) => (
                    <div key={i}>
                      <NameInput label={`Player ${i + 1}`} value={p.name} onChange={(name) => setPerson(i, { name })} />
                      <ColorRow value={p.color} onPick={(color) => setPerson(i, { color })} />
                    </div>
                  ))}
                </div>
                <p>Everybody has cards that the others must not see, so this device asks you to pass it on after every turn.</p>
              </>
            ) : (
              <>
                <div className="arnak-people">
                  <div>
                    <NameInput label="Your name" value={s.name} onChange={(name) => { onChoose({ name }); savePlayerName(name); }} />
                    <ColorRow value={s.color} onPick={(color) => onChoose({ color })} />
                  </div>
                </div>
                {s.way === 'computer' ? (
                  <Numbers label="How many computer players?" from={1} to={3} value={s.opponents} onPick={(opponents) => onChoose({ opponents })} />
                ) : (
                  <Numbers label="How hard is the rival?" from={0} to={5} value={s.redTiles} onPick={(redTiles) => onChoose({ redTiles })}>
                    <p>In every round the rival turns over ten tiles, and this many of them are red. Those are the hard ones.</p>
                  </Numbers>
                )}
              </>
            )}
            <BoardSidePicker value={s.side} onPick={(side) => onChoose({ side })} />
            <button type="button" className="wp-go" onClick={onStart}>
              <Play size={19} aria-hidden="true" /> Start the game
            </button>
            <SeedInputRow value={s.seed} onChange={(seed) => onChoose({ seed })} style={{ marginTop: 0 }} />
          </div>
        </WaysToPlay>

        <footer>
          <button type="button" className="arnak-btn ghost" onClick={onBackHome}>
            <ArrowLeft size={17} /> All games
          </button>
          <a href={RULEBOOK_URL} target="_blank" rel="noreferrer" className="arnak-btn ghost">
            <BookOpen size={17} /> The printed rules (PDF)
          </a>
        </footer>
      </main>
    </div>
  );
};
