import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import { savedPlayerName, savePlayerName } from '../../hub/partyCoach';
import { SeedInputRow } from '../../hub/SeedControls';
import { GuideButton } from '../../hub/tableCoach';
import { NameInput, WaysToPlay, type Way } from '../../hub/waysToPlay';
import { distinctNames } from '../../hub/words';
import { PATCHWORK_ASSETS } from './assets';
import { AUTOMA_LEVELS, automaScores, getAutomaLevel, ROMAN } from './automa';
import { PATCHWORK_GUIDE } from './guide';
import type { AiDifficulty, AutomaDeckKind, AutomaLevel, PatchworkSetupConfig, PatchworkState } from './types';

export const COMPUTER_NAMES = ['Nora', 'Theo'];

export const LEVELS: readonly { id: AiDifficulty; label: string; text: string }[] = [
  { id: 'casual', label: 'Easy', text: 'Right for a first game.' },
  { id: 'master', label: 'Strong', text: 'It plans its cloth and counts every button.' },
];

export interface SetupChoices {
  way: Way;
  name: string;
  /** The Automa, instead of a computer player with a cloth of its own. */
  automa: boolean;
  level: AiDifficulty;
  automaLevel: AutomaLevel;
  deck: AutomaDeckKind;
  /** Both who share this device. */
  people: [string, string];
  first: 'p1' | 'p2';
  seed: string;
}

export const firstChoices = (): SetupChoices => ({
  way: 'friends', name: savedPlayerName(), automa: false, level: 'casual', automaLevel: 1, deck: 'normal', people: ['', ''], first: 'p1', seed: '',
});

/** Who sits at the table in a match without a room. */
export function localMatch({ way, name, automa, level, automaLevel, deck, people, first }: SetupChoices): Omit<PatchworkSetupConfig, 'seed'> {
  const device = way === 'device';
  const [one, two] = distinctNames(device ? people.map((p, i) => p.trim() || `Player ${i + 1}`) : [name.trim() || 'You', automa ? 'Automa' : COMPUTER_NAMES[0]]);
  return {
    players: [{ name: one, ai: false }, { name: two, ai: !device, aiDifficulty: level }],
    startingPlayerId: first,
    automa: !device && automa ? { deck, level: automaLevel } : undefined,
  };
}

/** What a match on this device was started with. After a reload, "Play again" begins with it. */
export function choicesOf({ players: { p1, p2 }, automa }: PatchworkState): Partial<SetupChoices> {
  if (!p1.ai && !p2.ai) return { way: 'device', people: [p1.name, p2.name] };
  return { way: 'computer', level: p2.aiDifficulty, automa: Boolean(automa), ...(automa && { automaLevel: automa.level, deck: automa.deck }) };
}

function Choice<T extends string | number | boolean>({ label, options, value, onPick, text }: {
  label: string; options: readonly { id: T; label: string; text?: string }[]; value: T; onPick: (id: T) => void; text?: string;
}) {
  const more = text ?? options.find((o) => o.id === value)?.text;
  return (
    <section className="pw-choice">
      <h2>{label}</h2>
      <div role="group" aria-label={label}>
        {options.map((o) => <button key={String(o.id)} type="button" aria-pressed={o.id === value} onClick={() => onPick(o.id)}>{o.label}</button>)}
      </div>
      {more && <p>{more}</p>}
    </section>
  );
}

interface PatchworkSetupProps {
  choices: SetupChoices;
  onChoose: (patch: Partial<SetupChoices>) => void;
  error: string | null;
  /** A match on this device that can go on. */
  unfinished: React.ReactNode;
  onOpenRoom: () => Promise<unknown>;
  onJoin: (code: string) => Promise<unknown>;
  onStart: () => void;
  onWatchComputers: () => void;
  onRules: () => void;
  onBackHome: () => void;
}

/** The first page: with whom. */
export const PatchworkSetup: React.FC<PatchworkSetupProps> = ({ choices, onChoose, error, unfinished, onOpenRoom, onJoin, onStart, onWatchComputers, onRules, onBackHome }) => {
  const { way, name, people, automa, first } = choices;
  const names = way === 'device' ? people.map((p, i) => p.trim() || `Player ${i + 1}`) : ['You', COMPUTER_NAMES[0]];
  // Whoever has typed a code looks at it. On a phone the top of the page is out of sight then.
  const [typedCode, setTypedCode] = useState(false);
  const note = useRef<HTMLParagraphElement>(null);
  useEffect(() => { note.current?.scrollIntoView({ block: 'nearest' }); }, [error]);
  const problem = error && <p ref={note} className="pw-err" role="alert">{error}</p>;
  const whoFirst = <Choice label="Who goes first?" options={[{ id: 'p1', label: names[0] }, { id: 'p2', label: names[1] }]} value={first} onPick={(next) => onChoose({ first: next as 'p1' | 'p2' })} />;
  return (
    <div className="pw-setup" style={{ backgroundImage: `linear-gradient(180deg, rgba(20, 11, 6, .5), rgba(16, 9, 5, .85)), url(${PATCHWORK_ASSETS.tabletopBg})` }}>
      <div className="pw-setup-card">
        <header className="pw-hero tc-theme" data-theme="burgundy">
          <img src={PATCHWORK_ASSETS.hubCover} alt="" />
          <div>
            <h1>Patchwork</h1>
            <p>Two people sew a quilt each. Who finds a place for every patch?</p>
          </div>
          <GuideButton guide={PATCHWORK_GUIDE} onRules={onRules} />
        </header>

        {!typedCode && problem}
        {unfinished}

        <WaysToPlay
          gameType="patchwork" theme="burgundy" ways={['friends', 'computer', 'device']} way={way} onWay={(next) => onChoose({ way: next })}
          name={name} onName={(next) => onChoose({ name: next })} onOpen={onOpenRoom} onJoin={(code) => { setTypedCode(true); return onJoin(code); }} computersInRooms
        >
          <div className="wp-card">
            {way === 'device' ? (
              <>
                {people.map((p, i) => (
                  <NameInput key={i} label={`Player ${i + 1}`} value={p} onChange={(next) => onChoose({ people: (i ? [people[0], next] : [next, people[1]]) })} />
                ))}
                {whoFirst}
              </>
            ) : (
              <>
                <NameInput label="Your name" value={name} onChange={(next) => { onChoose({ name: next }); savePlayerName(next); }} />
                <Choice
                  label="Against whom?" value={automa} onPick={(next) => onChoose({ automa: next })}
                  options={[
                    { id: false, label: COMPUTER_NAMES[0], text: 'A computer player who sews a quilt like you.' },
                    { id: true, label: 'Automa', text: 'An opponent for one player, with rules of its own: it has no quilt, and a card tells it which patch to take.' },
                  ]}
                />
                {automa ? (
                  <>
                    <Choice
                      label="How hard?" value={choices.automaLevel} onPick={(automaLevel) => onChoose({ automaLevel })}
                      options={AUTOMA_LEVELS.map(({ level }) => ({ id: level, label: ROMAN[level] }))}
                      text={`${getAutomaLevel(choices.automaLevel).name}: it scores ${automaScores(getAutomaLevel(choices.automaLevel))}.`}
                    />
                    <Choice
                      label="Its cards" value={choices.deck} onPick={(deck) => onChoose({ deck })}
                      options={[{ id: 'normal', label: 'Normal' }, { id: 'tactical', label: 'Open', text: 'You see how much its next card lets it spend.' }]}
                    />
                  </>
                ) : (
                  <>
                    <Choice label={`How good is ${COMPUTER_NAMES[0]}?`} options={LEVELS} value={choices.level} onPick={(level) => onChoose({ level })} />
                    {whoFirst}
                  </>
                )}
              </>
            )}
            <button type="button" className="wp-go" onClick={onStart}><Play size={19} aria-hidden="true" /> Start the game</button>
            <SeedInputRow value={choices.seed} onChange={(seed) => onChoose({ seed })} style={{ marginTop: 0 }} />
            {way === 'computer' && <button type="button" className="pw-quiet" onClick={onWatchComputers}>Watch two computers play</button>}
          </div>
        </WaysToPlay>
        {typedCode && problem}

        <button type="button" className="pw-btn pw-back" onClick={onBackHome}><ArrowLeft size={17} /> All games</button>
      </div>
    </div>
  );
};
