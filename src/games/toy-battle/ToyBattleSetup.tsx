import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import { savedPlayerName, savePlayerName } from '../../hub/partyCoach';
import { SeedInputRow } from '../../hub/SeedControls';
import { GuideButton } from '../../hub/tableCoach';
import { NameInput, WaysToPlay, type Way } from '../../hub/waysToPlay';
import { getTroopImageUrl, MEDAL_IMAGE_URL, TABLE_BG_URL, TERRAIN_BOARD_URLS } from './assets';
import { BOARD_TAGS, ruleCounts, TERRAIN_LIST, TERRAINS } from './data';
import { toyBattleGuide } from './guide';
import type { TerrainId } from './types';

/** Not one of the toys. */
export const AI_NAMES = ['Nora'];

export interface BoardChoice {
  terrainId: TerrainId;
  specialBasesEnabled: boolean;
}

export interface SetupChoices extends BoardChoice {
  way: Way;
  name: string;
  /** Two people who share this device. */
  people: [string, string];
  /** They do not want to show each other their troops. */
  handOver: boolean;
  seed: string;
}

export const firstChoices = (): SetupChoices => ({
  way: 'friends', name: savedPlayerName(), people: ['', ''], handOver: true, terrainId: 'castle', specialBasesEnabled: true, seed: '',
});

interface BoardPickerProps {
  choice: BoardChoice;
  onChoose: (patch: Partial<BoardChoice>) => void;
  /** Shows the nine at once in few words, for a TV. */
  all?: boolean;
  openAtFirst?: boolean;
  readOnly?: boolean;
}

/** Nine boards, and whether their special bases count. */
export const BoardPicker: React.FC<BoardPickerProps> = ({ choice, onChoose, all, openAtFirst = false, readOnly }) => {
  const [open, setOpen] = useState(openAtFirst);
  const board = TERRAINS[choice.terrainId];
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (open) section.current?.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
  }, [open]);
  return (
    <section ref={section} className="tb-boards">
      <header>
        {!all && <img src={TERRAIN_BOARD_URLS[board.id]} alt="" />}
        <p><b>{board.name}</b> {board.medalGoal} medals win. {ruleCounts(board, choice.specialBasesEnabled) ? board.specialRule : 'The special bases are only pictures.'}</p>
        {!all && <button type="button" className="tb-btn" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Done' : 'Another board'}</button>}
      </header>
      {(open || all) && (
        <div role="group" aria-label="Which board?">
          {TERRAIN_LIST.map((t) => (
            <button key={t.id} type="button" aria-pressed={t.id === board.id} disabled={readOnly} onClick={() => onChoose({ terrainId: t.id })}>
              <img src={TERRAIN_BOARD_URLS[t.id]} alt="" />
              <b>{t.name}</b>
              {!all && <span>{BOARD_TAGS[t.id]}</span>}
            </button>
          ))}
        </div>
      )}
      <label className="tb-check">
        <input type="checkbox" checked={choice.specialBasesEnabled} disabled={readOnly} onChange={(e) => onChoose({ specialBasesEnabled: e.target.checked })} />
        <span>Special bases {!all && <small>Every board has some of its own. Without them the first game is a little simpler.</small>}</span>
      </label>
    </section>
  );
};

interface ToyBattleSetupProps {
  choices: SetupChoices;
  onChoose: (patch: Partial<SetupChoices>) => void;
  /** The match before is over, and the next one is on another board. */
  otherBoard: boolean;
  error: string | null;
  onClearError: () => void;
  /** A match on this device that can go on. */
  unfinished: React.ReactNode;
  onOpenRoom: () => Promise<unknown>;
  onTv: () => void;
  onJoin: (code: string) => Promise<unknown>;
  onStart: () => void;
  onRules: () => void;
  onBackHome: () => void;
}

/** The first page: with whom, and on what. */
export const ToyBattleSetup: React.FC<ToyBattleSetupProps> = ({ choices, onChoose, otherBoard, error, onClearError, unfinished, onOpenRoom, onTv, onJoin, onStart, onRules, onBackHome }) => {
  const { way, name, people } = choices;
  // Whoever has typed a code looks at it. On a phone the top of the page is out of sight then.
  const [typedCode, setTypedCode] = useState(false);
  const note = useRef<HTMLParagraphElement>(null);
  useEffect(() => { note.current?.scrollIntoView({ block: 'nearest' }); }, [error]);
  const problem = error && <p ref={note} className="tb-error" role="alert">{error}</p>;
  return (
    <div className="tb-shell tb-setup" style={{ backgroundImage: `url(${TABLE_BG_URL})` }}>
      <div className="tb-setup-page">
        <header className="tc-theme" data-theme="arcade">
          <div className="tb-setup-toys" aria-hidden="true">
            <img src={getTroopImageUrl(0, 'roxy')} alt="" />
            <img src={getTroopImageUrl(0, 'kwak')} alt="" />
            <img src={MEDAL_IMAGE_URL} alt="" />
            <img src={getTroopImageUrl(1, 'hook')} alt="" />
            <img src={getTroopImageUrl(1, 'xb42')} alt="" />
          </div>
          <div>
            <h1 className="font-display">Toy Battle</h1>
            <GuideButton guide={toyBattleGuide(choices.terrainId, choices.specialBasesEnabled)} onRules={onRules} />
          </div>
          <p>Two players, two armies of toys. Walk into the other headquarters, or win more medals.</p>
        </header>

        {!typedCode && problem}
        {unfinished}

        <WaysToPlay
          gameType="toy-battle" theme="arcade" ways={['friends', 'tv', 'computer', 'device']} way={way}
          onWay={(next) => { if (next !== way) { setTypedCode(false); onClearError(); } onChoose({ way: next }); }}
          name={name} onName={(next) => onChoose({ name: next })}
          onOpen={() => { setTypedCode(false); return onOpenRoom(); }}
          onTv={() => { setTypedCode(false); onTv(); }}
          onJoin={(code) => { setTypedCode(true); return onJoin(code); }} computersInRooms
        >
          <div className="wp-card">
            {way === 'computer' ? (
              <NameInput label="Your name" value={name} onChange={(next) => { onChoose({ name: next }); savePlayerName(next); }} />
            ) : (
              <>
                <div className="tb-setup-names">
                  <NameInput label="Blue" value={people[0]} onChange={(next) => onChoose({ people: [next, people[1]] })} />
                  <NameInput label="Red" value={people[1]} onChange={(next) => onChoose({ people: [people[0], next] })} />
                </div>
                <label className="tb-check">
                  <input type="checkbox" checked={choices.handOver} onChange={(e) => onChoose({ handOver: e.target.checked })} />
                  <span>Keep the troops secret <small>After every turn the screen is covered until the other player has the device.</small></span>
                </label>
              </>
            )}
            <BoardPicker choice={choices} onChoose={onChoose} openAtFirst={otherBoard} />
            <button type="button" className="wp-go" onClick={onStart}><Play size={19} aria-hidden="true" /> Start battle</button>
            <SeedInputRow value={choices.seed} onChange={(seed) => onChoose({ seed })} style={{ marginTop: 0 }} />
          </div>
        </WaysToPlay>
        {typedCode && problem}

        <button type="button" className="tb-btn" onClick={onBackHome}><ArrowLeft size={17} aria-hidden="true" /> All games</button>
      </div>
    </div>
  );
};
