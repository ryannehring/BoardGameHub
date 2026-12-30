import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import { savedPlayerName, savePlayerName } from '../../../hub/partyCoach';
import { resolveGameSeed } from '../../../hub/random';
import { SeedInputRow } from '../../../hub/SeedControls';
import { GuideButton } from '../../../hub/tableCoach';
import { NameInput, WaysToPlay, type Way } from '../../../hub/waysToPlay';
import { distinctNames, isMadeUp } from '../../../hub/words';
import { TAG_TEAM_GUIDE } from '../guide';
import type { HelpTarget } from '../TagTeamHelpCard';
import { createTagTeamGame } from '../tagTeamEngine';
import type { TagTeamState } from '../types';
import { AI_NAMES, FIRST_TEAMS, freeTeam, type Team } from '../viewHelpers';
import { TeamPicker } from './TeamPicker';

export interface SetupChoices {
  way: Way;
  name: string;
  /** Two people on one device. */
  people: [string, string];
  teams: [Team, Team];
  legacy: boolean;
  seed: string;
}

export const firstChoices = (): SetupChoices => ({
  way: 'friends', name: savedPlayerName(), people: [savedPlayerName(), ''], teams: [FIRST_TEAMS[0], FIRST_TEAMS[1]], legacy: false, seed: '',
});

export const namesHere = ({ way, name, people }: SetupChoices): string[] =>
  distinctNames(way === 'computer' ? [name.trim() || 'You', AI_NAMES[0]] : people.map((p, i) => p.trim() || `Player ${i + 1}`));

export const startHere = (choices: SetupChoices): TagTeamState => {
  const names = namesHere(choices);
  const seat = (i: 0 | 1) => ({ name: names[i], fighterIds: choices.teams[i], isAi: i === 1 && choices.way === 'computer' });
  return createTagTeamGame({ players: [seat(0), seat(1)], seed: resolveGameSeed(choices.seed), arthursLegacy: choices.legacy });
};

/** For another match with the same people. The page may have been loaded again since they typed their names. */
export function choicesOf({ players, arthursLegacy }: TagTeamState): Partial<SetupChoices> {
  const [first, second] = players.map((p) => (isMadeUp(p.name) || p.name === 'You' ? '' : p.name));
  return {
    legacy: Boolean(arthursLegacy),
    teams: players.map((p) => p.fighters.map((f) => f.fighterId)) as [Team, Team],
    ...(players[1].isAi ? { way: 'computer', name: first } : { way: 'device', people: [first, second] }),
  };
}

/** Six more fighters can join. Without them, whoever has one of them gets somebody else. */
export const LegacySwitch: React.FC<{ on: boolean; onChange: (on: boolean) => void }> = ({ on, onChange }) => (
  <label className="tt-legacy">
    <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
    <span><b>With Arthur’s Legacy</b> Six more fighters: Excalibur, Merlin, Morgan, Perceval, the Dragon and the Green Knight. They are trickier.</span>
  </label>
);

interface TagTeamSetupProps {
  choices: SetupChoices;
  onChoose: (patch: Partial<SetupChoices>) => void;
  error: string | null;
  /** A match on this device that can go on. */
  unfinished: React.ReactNode;
  onOpenRoom: () => Promise<unknown>;
  onJoin: (code: string) => Promise<unknown>;
  onStart: () => void;
  onHelp: (target: HelpTarget) => void;
  onBackHome: () => void;
}

/** The first page: with whom, and with which fighters. */
export const TagTeamSetup: React.FC<TagTeamSetupProps> = ({ choices, onChoose, error, unfinished, onOpenRoom, onJoin, onStart, onHelp, onBackHome }) => {
  const { way, name, people, teams, legacy } = choices;
  // Whoever has typed a code looks at it. On a phone the top of the page is out of sight then.
  const [typedCode, setTypedCode] = useState(false);
  const note = useRef<HTMLParagraphElement>(null);
  useEffect(() => { note.current?.scrollIntoView({ block: 'nearest' }); }, [error]);
  const problem = error && <p ref={note} className="tt-problem" role="alert">{error}</p>;
  const names = namesHere(choices);
  const picker = (side: 0 | 1, title: string) => (
    <TeamPicker
      title={title} team={teams[side]} taken={teams[side === 0 ? 1 : 0]} takenBy={way === 'computer' ? (side === 0 ? 'In the other team' : 'In your team') : `In ${names[side === 0 ? 1 : 0]}’s team`} legacy={legacy} onHelp={onHelp}
      onTeam={(team) => onChoose({ teams: side === 0 ? [team, teams[1]] : [teams[0], team] })}
    />
  );
  return (
    <div className="tt-setup">
      <div className="tt-setup-card">
        <header className="tc-theme" data-theme="arena">
          <img src="/assets/hub/cover_tagteam.webp" alt="" />
          <div>
            <h1>Tag Team</h1>
            <p>Two fighters against two. Add one card after each fight, and knock out one of the others.</p>
          </div>
          <GuideButton guide={TAG_TEAM_GUIDE} onRules={() => onHelp({ kind: 'rules' })} />
        </header>

        {!typedCode && problem}
        {unfinished}

        <WaysToPlay
          gameType="tag-team" theme="arena" ways={['friends', 'computer', 'device']} way={way} onWay={(next) => onChoose({ way: next })}
          texts={{ friends: 'Both on your own device' }} name={name} onName={(next) => onChoose({ name: next })}
          onOpen={onOpenRoom} onJoin={(code) => { setTypedCode(true); return onJoin(code); }} computersInRooms
        >
          <div className="wp-card">
            {way === 'computer' ? (
              <>
                <NameInput label="Your name" value={name} onChange={(next) => { onChoose({ name: next }); savePlayerName(next); }} />
                {picker(0, 'Your team')}
                {picker(1, 'The computer’s team')}
              </>
            ) : ([0, 1] as const).map((i) => (
              <React.Fragment key={i}>
                <NameInput label={i === 0 ? 'First player' : 'Second player'} value={people[i]} onChange={(next) => onChoose({ people: i === 0 ? [next, people[1]] : [people[0], next] })} />
                {picker(i, `${names[i]}’s team`)}
              </React.Fragment>
            ))}
            <LegacySwitch on={legacy} onChange={(on) => onChoose({ legacy: on, teams: [freeTeam(teams[0], [], on), freeTeam(teams[1], freeTeam(teams[0], [], on), on)] })} />
            <button type="button" className="wp-go tt-start" onClick={onStart}><Play size={19} aria-hidden="true" /> Start the match</button>
            <details className="tt-seed">
              <summary>The same cards as in another match</summary>
              <SeedInputRow value={choices.seed} onChange={(seed) => onChoose({ seed })} style={{ marginTop: 0 }} />
            </details>
          </div>
        </WaysToPlay>
        {typedCode && problem}

        <button type="button" className="tt-setup-back" onClick={onBackHome}><ArrowLeft size={18} aria-hidden="true" /> All games</button>
      </div>
    </div>
  );
};
