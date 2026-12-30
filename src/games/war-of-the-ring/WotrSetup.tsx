import React from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import { savedPlayerName, savePlayerName } from '../../hub/partyCoach';
import { SeedInputRow } from '../../hub/SeedControls';
import { GuideButton } from '../../hub/tableCoach';
import { NameInput, WaysToPlay, type Way } from '../../hub/waysToPlay';
import { wotrGuide } from './guide';
import { SIDE_NAME } from './story';
import type { Side } from './types';
import { PICTURE } from './WotrPieces';

export interface SetupChoices {
  way: Way;
  name: string;
  /** Two people who share this device: the Free Peoples, the Shadow. */
  people: [string, string];
  /** Against the computer. */
  side: Side;
  /** They do not want to show each other their cards. */
  handOver: boolean;
  seed: string;
}

export const firstChoices = (): SetupChoices => ({ way: 'friends', name: savedPlayerName(), people: ['', ''], side: 'fp', handOver: true, seed: '' });

const ABOUT: Record<Side, { does: string; dice: string }> = {
  fp: { does: 'Bring the Ring to Mount Doom in secret, and hold your cities.', dice: '4 dice, goes first' },
  shadow: { does: 'Hunt the Ring, and take cities with big armies.', dice: '7 dice, goes second' },
};

/** Free Peoples or Shadow. `taken` says who has the other one. */
export const SidePicker: React.FC<{ side: Side; onPick: (side: Side) => void; taken?: Partial<Record<Side, string>> }> = ({ side, onPick, taken }) => (
  <section className="wr-sides">
    <h2>Which side is yours?</h2>
    <div role="group" aria-label="Which side is yours?">
      {(['fp', 'shadow'] as const).map((id) => (
        <button key={id} type="button" className={`is-${id}`} aria-pressed={side === id} onClick={() => onPick(id)}>
          <img src={PICTURE.crest[id]} alt="" />
          <b>{SIDE_NAME[id]}</b>
          <em>{side === id ? 'You' : taken?.[id] ?? 'Still free'}</em>
          <span>{ABOUT[id].does}</span>
          <small>{ABOUT[id].dice}</small>
        </button>
      ))}
    </div>
  </section>
);

interface WotrSetupProps {
  choices: SetupChoices;
  onChoose: (patch: Partial<SetupChoices>) => void;
  error: string | null;
  /** A match on this device that can go on. */
  unfinished: React.ReactNode;
  onOpenRoom: () => Promise<unknown>;
  onJoin: (code: string) => Promise<unknown>;
  onStart: () => void;
  onRules: () => void;
  onBackHome: () => void;
}

/** The first page: with whom, and on what. */
export const WotrSetup: React.FC<WotrSetupProps> = ({ choices, onChoose, error, unfinished, onOpenRoom, onJoin, onStart, onRules, onBackHome }) => {
  const { way, name, people } = choices;
  return (
    <div className="wr-page" style={{ backgroundImage: `linear-gradient(#0b1214b8, #0b1214ee), url(${PICTURE.cover})` }}>
      <div className="wr-setup tc-theme" data-theme="temple">
        <header>
          <div>
            <h1>War of the Ring</h1>
            <GuideButton guide={wotrGuide} onRules={onRules} />
          </div>
          <p>Two players and a whole evening. The Free Peoples carry the Ring to Mount Doom, and the Shadow hunts it with dice, cards and armies.</p>
        </header>

        {error && <p className="wr-error" role="alert">{error}</p>}
        {unfinished}

        <WaysToPlay
          gameType="war-of-the-ring" theme="temple" ways={['friends', 'computer', 'device']} way={way} onWay={(next) => onChoose({ way: next })}
          name={name} onName={(next) => onChoose({ name: next })} onOpen={onOpenRoom} onJoin={onJoin} computersInRooms
        >
          <div className="wp-card">
            {way === 'computer' ? (
              <>
                <NameInput label="Your name" value={name} onChange={(next) => { onChoose({ name: next }); savePlayerName(next); }} />
                <SidePicker side={choices.side} onPick={(side) => onChoose({ side })} taken={{ fp: 'The computer', shadow: 'The computer' }} />
              </>
            ) : (
              <>
                <div className="wr-names">
                  <NameInput label="Free Peoples" value={people[0]} onChange={(next) => onChoose({ people: [next, people[1]] })} />
                  <NameInput label="Shadow" value={people[1]} onChange={(next) => onChoose({ people: [people[0], next] })} />
                </div>
                <label className="wr-check">
                  <input type="checkbox" checked={choices.handOver} onChange={(e) => onChoose({ handOver: e.target.checked })} />
                  <span>Keep the cards secret <small>The screen is covered until the other player has the device.</small></span>
                </label>
              </>
            )}
            <button type="button" className="wp-go" onClick={onStart}><Play size={19} aria-hidden="true" /> Start the war</button>
            <details className="wr-more">
              <summary>More</summary>
              <SeedInputRow value={choices.seed} onChange={(seed) => onChoose({ seed })} style={{ marginTop: 0 }} />
            </details>
          </div>
        </WaysToPlay>

        <button type="button" className="wr-btn" onClick={onBackHome}><ArrowLeft size={17} aria-hidden="true" /> All games</button>
      </div>
    </div>
  );
};
