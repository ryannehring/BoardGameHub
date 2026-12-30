import { useState } from 'react';
import { ArrowLeft, Pencil, Play } from 'lucide-react';
import { savedPlayerName, savePlayerName } from '../../../hub/partyCoach';
import { Segment } from '../../../hub/partyLobby';
import { GuideButton } from '../../../hub/tableCoach';
import { NameInput, WaysToPlay, type Way } from '../../../hub/waysToPlay';
import { distinctNames, listNames } from '../../../hub/words';
import { loadGameFromStorage } from '../engine/gameEngine';
import { SPIRITS } from '../engine/spirits';
import type { GameState, SetupPlayerConfig } from '../engine/types';
import { SPIRIT_ISLAND_GUIDE } from '../guide';
import { FIRST_GAME, SPIRIT_INTRO } from '../spiritIntro';
import { SPIRIT_ISLAND_DELUXE_ASSETS } from '../spiritIslandCutoutAssets';
import { MatchOptions, readMatchOptions, type SpiritMatchOptions } from './MatchOptions';
import { BoardPick, BOARDS, ChooseSpirit, SpiritPick } from './SpiritPick';
import { SpiritPortrait } from './SpiritPortrait';
import { WorkshopButton } from './WorkshopButton';

export interface SetupChoices {
  way: Way;
  name: string;
  /** Everybody who can sit at this device. The first one is also who plays alone. */
  people: SetupPlayerConfig[];
  count: number;
  options: SpiritMatchOptions;
  blighted: boolean;
  seed: string;
}

export const firstChoices = (): SetupChoices => ({
  way: 'friends', name: savedPlayerName(), count: 2, options: readMatchOptions(), blighted: true, seed: '',
  people: FIRST_GAME.map((spiritId, i) => ({ name: '', spiritId, boardId: BOARDS[i] })),
});

/** The same people, spirits and options as in this match, for the next one on this device. */
export function choicesFrom(game: GameState, now: SetupChoices): SetupChoices {
  const { players, boards } = game;
  const alone = players.length === 1;
  const spirits = FIRST_GAME.filter(id => !players.some(player => player.spiritId === id));
  const spare = BOARDS.filter(id => !boards.includes(id));
  const people = BOARDS.map((_, i): SetupPlayerConfig => {
    const player = players[i];
    if (!player) return { name: '', spiritId: spirits.shift()!, boardId: spare.shift()! };
    return { name: player.name === `Player ${i + 1}` ? '' : player.name, spiritId: player.spiritId, boardId: boards[i] };
  });
  return {
    ...now, people, options: readMatchOptions({ ...game }), blighted: Boolean(game.blightCardId),
    ...(alone ? { way: 'alone', name: people[0].name } : { way: 'device', count: players.length }),
  };
}

/** Who sits at the table in a game without a room. */
export function localPlayers({ way, name, people, count }: SetupChoices): SetupPlayerConfig[] {
  const here = way === 'alone' ? [{ ...people[0], name }] : people.slice(0, count);
  const names = distinctNames(here.map((player, i) => player.name.trim() || `Player ${i + 1}`));
  return here.map((player, i) => ({ ...player, name: names[i] }));
}

interface SetupScreenProps {
  choices: SetupChoices;
  onChoose: (patch: Partial<SetupChoices>) => void;
  error: string | null;
  /** The match this device was in the middle of. */
  unfinished: React.ReactNode;
  onOpenRoom: () => Promise<unknown>;
  onJoin: (code: string) => Promise<unknown>;
  onTv: () => Promise<unknown>;
  onStart: () => void;
  onResume: (saved: GameState) => void;
  onRules: () => void;
  onBackHome: () => void;
}

/** The first page: with whom, and on what? */
export function SetupScreen({ choices, onChoose, error, unfinished, onOpenRoom, onJoin, onTv, onStart, onResume, onRules, onBackHome }: SetupScreenProps) {
  const { way, name, people, count, options, blighted, seed } = choices;
  const [picking, setPicking] = useState<number | null>(null);
  const [saved] = useState(loadGameFromStorage);
  const shown = way === 'alone' ? 1 : count;
  const change = (index: number, patch: Partial<SetupPlayerConfig>) => onChoose({
    people: people.map((player, i) => {
      if (i === index) return { ...player, ...patch };
      // Whoever has it now gets the other one for it.
      if (patch.spiritId === player.spiritId) return { ...player, spiritId: people[index].spiritId };
      return patch.boardId === player.boardId ? { ...player, boardId: people[index].boardId } : player;
    }),
  });
  const picker = picking === null ? null : people[picking];

  return <div className="setup-screen si-preparation" style={{ '--si-tabletop-bg': `url(${SPIRIT_ISLAND_DELUXE_ASSETS.tabletopBg})` } as React.CSSProperties}>
    <div className="setup-container si-first">
      <header className="si-setup-hero tc-theme" data-theme="forest">
        <div className="si-hero-art" aria-hidden="true"><SpiritPortrait id="eyes" /><SpiritPortrait id="river" /><SpiritPortrait id="lightning" /></div>
        <div className="si-hero-title">
          <h1>Spirit Island</h1>
          <p>You are the spirits of an island. Together, drive the Invaders away.</p>
        </div>
        <GuideButton guide={SPIRIT_ISLAND_GUIDE} onRules={onRules} />
      </header>

      {error && <p className="si-first-error" role="alert">{error}</p>}
      {unfinished ?? (saved && !saved.winner && <div className="tc-kept tc-theme" data-theme="forest">
        <p><b>Your last game on this device is saved.</b> Turn {saved.turn}, {listNames(saved.players.map(player => SPIRITS[player.spiritId].name))}.</p>
        <button type="button" onClick={() => onResume(saved)}>Go on with it</button>
      </div>)}

      <WaysToPlay
        gameType="spirit-island" theme="forest" ways={['friends', 'tv', 'device', 'alone']} way={way} onWay={next => onChoose({ way: next })}
        texts={{ tv: 'The island on a big screen', device: 'Up to four of you around it', alone: 'You against the Invaders' }}
        name={name} onName={next => onChoose({ name: next })} onOpen={onOpenRoom} onJoin={onJoin} onTv={onTv}
      >
        <div className="wp-card">
          {way === 'device' && <div className="si-first-count"><b>How many of you?</b>
            <Segment value={count} options={[2, 3, 4].map(n => ({ id: n, label: String(n) }))} label="How many of you?" onChange={next => onChoose({ count: next })} /></div>}
          {people.slice(0, shown).map((player, i) => <div key={i} className="si-first-player">
            <NameInput label={way === 'alone' ? 'Your name' : `Player ${i + 1}`} value={way === 'alone' ? name : player.name}
              onChange={next => { if (way === 'alone') { onChoose({ name: next }); savePlayerName(next); } else change(i, { name: next }); }} />
            <button type="button" onClick={() => setPicking(i)} aria-label={`${SPIRITS[player.spiritId].name}. Choose another spirit`}>
              <SpiritPortrait id={player.spiritId} />
              <span><b>{SPIRITS[player.spiritId].name}</b><small>{SPIRIT_INTRO[player.spiritId]}</small></span>
              <Pencil size={18} aria-hidden="true" />
            </button>
          </div>)}
          <button type="button" className="wp-go" onClick={onStart}><Play size={19} aria-hidden="true" /> Start the game</button>
          <MatchOptions value={options} blighted={blighted} seed={seed} onChange={patch => onChoose({ options: { ...options, ...patch } })}
            onBlighted={next => onChoose({ blighted: next })} onSeed={next => onChoose({ seed: next })} />
        </div>
      </WaysToPlay>

      <footer className="si-first-foot">
        <button type="button" className="btn btn-ghost" onClick={onBackHome}><ArrowLeft size={16} /> All games</button>
        <WorkshopButton />
      </footer>
    </div>
    {picking !== null && picker && <ChooseSpirit spirit={picker.spiritId} onDone={() => setPicking(null)}>
      <SpiritPick value={picker.spiritId} onPick={spiritId => change(picking, { spiritId })}
        taken={Object.fromEntries(people.slice(0, shown).flatMap((player, i) => (i === picking ? [] : [[player.spiritId, player.name.trim() || `Player ${i + 1}`]])))} />
      <BoardPick value={picker.boardId} taken={{}} onPick={boardId => change(picking, { boardId })} />
    </ChooseSpirit>}
  </div>;
}
