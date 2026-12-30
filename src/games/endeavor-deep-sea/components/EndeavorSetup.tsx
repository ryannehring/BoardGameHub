import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronDown, Play } from 'lucide-react';
import { generateShortRoomCode } from '../../../hub/lanNetwork';
import { animalsOf, useOwnAnimal } from '../../../hub/partyLobby';
import { savedPlayerName, savePlayerName } from '../../../hub/partyCoach';
import { resolveGameSeed } from '../../../hub/random';
import { SeedInputRow } from '../../../hub/SeedControls';
import { GuideButton } from '../../../hub/tableCoach';
import { roomBots, roomSeats, TableRoom } from '../../../hub/tableRoom';
import type { useLanRoom } from '../../../hub/useLanRoom';
import { NameInput, WaysToPlay, type Way } from '../../../hub/waysToPlay';
import { distinctNames, isMadeUp } from '../../../hub/words';
import { DISC_ART, SCENARIO_ART, SUB_ART } from '../assets';
import { FACTION_META, FACTIONS, SCENARIOS, scenarioById } from '../data';
import { ENDEAVOR_DELUXE_ASSETS } from '../endeavorCutoutAssets';
import { applyAction, createGame } from '../engine';
import { ENDEAVOR_GUIDE } from '../guide';
import { count } from '../tell';
import type { CoopDifficulty, CreateEndeavorOptions, EndeavorState, FactionId, ScenarioDef } from '../types';

type Lan = ReturnType<typeof useLanRoom<EndeavorState>>;
type MissionId = ScenarioDef['id'];

const COMPUTERS = ['Nora', 'Theo', 'Mila'];
const TEAM = 'team';
const TEAMS = FACTIONS.map((id) => ({ id, label: FACTION_META[id].name, emoji: '' }));

const GOAL_COUNTS: readonly { id: CoopDifficulty; text: string }[] = [
  { id: 4, text: 'Right for a first try, especially on Mission 1.' },
  { id: 5, text: 'Needs a plan from the start.' },
  { id: 6, text: 'For people who know the game well.' },
  { id: 7, text: 'Every single goal. Good luck!' },
];
const goalsText = (n: CoopDifficulty) => GOAL_COUNTS.find((g) => g.id === n)!.text;

const missionOf = (id: unknown): ScenarioDef => SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];
const goalsOf = (n: unknown): CoopDifficulty => GOAL_COUNTS.find((g) => String(g.id) === String(n))?.id ?? 4;

/* ==================== The waiting room, and “Who are you?” ==================== */

export const EndeavorRoom: React.FC<{ lan: Lan; initialCode: string | null; state: EndeavorState | null; onRules: () => void; onWatch: () => void }> = ({ lan, initialCode, state, onRules, onWatch }) => {
  const { lobby, clientId } = lan;
  const members = lobby?.members ?? [];
  useOwnAnimal(lan.phase === 'lobby' ? members : [], clientId, TEAMS, TEAM, lan.updateMember);
  const teams = animalsOf(members, TEAMS, TEAM);
  const mine = teams[members.findIndex((m) => m.clientId === clientId)];
  const ownerOf = (id: string) => members.find((m) => m.clientId !== clientId && m.meta?.[TEAM] === id);
  const mission = missionOf(lobby?.settings?.mission);
  const together = lobby?.settings?.mode === 'coop';
  const goals = goalsOf(lobby?.settings?.goals);
  const playing = state !== null && state.phase !== 'game-over';
  const look = (faction: FactionId) => ({ image: DISC_ART[faction], color: FACTION_META[faction].color });

  const start = () => {
    if (!lobby) return;
    const people = roomSeats(lobby, lan.here, clientId, 4, COMPUTERS);
    const picked = animalsOf(people.flatMap((p) => p.member ?? []), TEAMS, TEAM);
    const free = TEAMS.filter((t) => !picked.includes(t));
    const players = people.map((p, i) => ({ name: p.name, faction: (picked[i] ?? free.shift() ?? TEAMS[i]).id, ai: p.isAi }));
    const owners = Object.fromEntries(people.flatMap((p, i) => (p.clientId ? [[String(i), p.clientId]] : [])));
    void lan.startGame(createGame({ players, scenarioId: mission.id, mode: together ? 'coop' : 'competitive', coopDifficulty: goals, seed: resolveGameSeed('') }), owners);
  };

  const taken = TEAMS.flatMap((t) => {
    const owner = ownerOf(t.id);
    return owner ? [`${t.label}: ${isMadeUp(owner.name) ? 'somebody new' : owner.name}`] : [];
  });
  return (
    <TableRoom
      lan={lan} gameType="endeavor-deep-sea" guide={ENDEAVOR_GUIDE} theme="maritime" cover={ENDEAVOR_DELUXE_ASSETS.hubCover} background={ENDEAVOR_DELUXE_ASSETS.tabletopBg}
      initialCode={initialCode} minPlayers={2} maxPlayers={4} computers
      options={(
        <>
          <div>
            <span>Mission</span>
            <select aria-label="Mission" value={mission.id} onChange={(e) => void lan.updateSettings({ mission: e.target.value })}>
              {SCENARIOS.map((s) => <option key={s.id} value={s.id}>{s.name.replace('Mission ', '')}</option>)}
            </select>
            <small>{mission.subtitle} {rulesText(mission)}</small>
          </div>
          <div>
            <span>How do you play?</span>
            <select aria-label="How do you play?" value={together ? 'coop' : 'competitive'} onChange={(e) => void lan.updateSettings({ mode: e.target.value })}>
              <option value="competitive">Against each other</option>
              <option value="coop">Together, as one team</option>
            </select>
            <small>{together ? togetherText(roomBots(lobby) > 0) : 'The most points win.'}</small>
          </div>
          {together && (
            <div>
              <span>Goals you need</span>
              <select aria-label="Goals you need" value={goals} onChange={(e) => void lan.updateSettings({ goals: e.target.value })}>
                {GOAL_COUNTS.map((g) => <option key={g.id} value={g.id}>{g.id} of 7</option>)}
              </select>
              <small>{goalsText(goals)}</small>
            </div>
          )}
        </>
      )}
      pick={(
        <section className="pl-picks eds-teams">
          <h2>Your team</h2>
          <div role="group" aria-label="Your team">
            {TEAMS.map(({ id, label }) => {
              const owner = ownerOf(id);
              const ownerName = owner ? (isMadeUp(owner.name) ? 'somebody new' : owner.name) : null;
              return (
                <button key={id} type="button" aria-pressed={id === mine?.id} aria-label={ownerName ? `${label} (taken by ${ownerName})` : label} disabled={Boolean(owner)} onClick={() => void lan.updateMember({ meta: { [TEAM]: id }, uniqueMetaKey: TEAM })}>
                  <img src={SUB_ART[id]} alt="" />
                </button>
              );
            })}
          </div>
          <p>{mine && `You are the ${mine.label}. `}All four play the same.</p>
          {taken.length > 0 && <p>Taken: {taken.join(', ')}.</p>}
          <p className="eds-plan"><b>{mission.name}.</b> {together ? `You play together, as one team. You need ${goals} of 7 goals.` : 'You play against each other. The most points win.'}</p>
        </section>
      )}
      lookOf={(m, i) => look((teams[members.findIndex((other) => other.clientId === m.clientId)] ?? TEAMS[i % 4]).id)}
      seats={state?.players.map((p) => ({ id: String(p.id), name: p.name, look: look(p.faction), computer: p.ai && !p.standIn }))}
      onTakeOver={playing ? (id, name) => lan.mutateShared((now) => {
        const seat = Number(id);
        const target = now.players[seat];
        if (!target || !target.ai || now.phase === 'game-over') return now;
        const others = now.players.filter((p) => p.id !== seat).map((p) => p.name);
        const unique = distinctNames([...others, name.trim() || target.name]).at(-1)!;
        return applyAction(now, { type: 'take-over', seat, name: unique });
      }, () => true) : undefined}
      onStart={start} onRules={onRules} onWatch={onWatch}
    />
  );
};

/* ==================== The first page ==================== */

export interface SetupChoices {
  way: Way;
  name: string;
  /** Computer players */
  opponents: number;
  /** Everybody who shares this device */
  people: string[];
  team: FactionId;
  together: boolean;
  goals: CoopDifficulty;
  mission: MissionId;
  seed: string;
}

export const firstChoices = (): SetupChoices => ({
  way: 'friends', name: savedPlayerName(), opponents: 1, people: ['', ''], team: 'rangers', together: false, goals: 4, mission: 'mission-1', seed: '',
});

const nameless = (i: number) => `Player ${i + 1}`;

/** A match without a room */
export function localMatch({ way, name, opponents, people, team, together, goals, mission, seed }: SetupChoices): CreateEndeavorOptions {
  const names = way === 'device' ? people.map((p, i) => p.trim() || nameless(i)) : [name.trim() || 'You', ...(way === 'computer' ? COMPUTERS.slice(0, opponents) : [])];
  const teams = [team, ...FACTIONS.filter((f) => f !== team)];
  return {
    players: distinctNames(names).map((n, i) => ({ name: n, faction: teams[i], ai: way === 'computer' && i > 0 })),
    scenarioId: mission, mode: way === 'alone' ? 'solo' : together ? 'coop' : 'competitive', coopDifficulty: goals, seed: resolveGameSeed(seed),
  };
}

/** For another game with the same people. The page may have been reloaded since they typed their names. */
export function choicesOf({ players, scenarioId, mode, coopDifficulty }: EndeavorState): Partial<SetupChoices> {
  const computers = players.filter((p) => p.ai && !p.standIn).length;
  return {
    mission: scenarioId, team: players[0].faction, together: mode === 'coop', goals: coopDifficulty,
    ...(computers > 0 ? { way: 'computer', opponents: computers } : players.length === 1 ? { way: 'alone' }
      : { way: 'device', people: players.map((p, i) => (p.name === nameless(i) ? '' : p.name)) }),
  };
}

const rulesText = (mission: ScenarioDef): string => {
  const n = mission.printed?.rules.length ?? 0;
  return n === 0 ? 'No rules of its own.' : `${count(n, 'extra rule')}.`;
};
const togetherText = (withComputers: boolean): string =>
  `You reach goals as one team, or you all lose.${withComputers ? ' The computer helps, but you have to lead.' : ''}`;

function Pick<T extends string | number>({ label, options, value, onPick, text, children }: {
  label: string; options: readonly { id: T; label: string }[]; value: T; onPick: (id: T) => void; text?: string; children?: React.ReactNode;
}) {
  return (
    <section className="eds-pick">
      <h2>{label}</h2>
      <div role="group" aria-label={label}>{options.map((o) => <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onPick(o.id)}>{o.label}</button>)}</div>
      {text && <p>{text}</p>}
      {children}
    </section>
  );
}

const upTo = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => ({ id: from + i, label: String(from + i) }));

/** The mission that is chosen, and behind it all ten */
const Missions: React.FC<{ value: MissionId; onPick: (id: MissionId) => void; onLook: (id: MissionId) => void }> = ({ value, onPick, onLook }) => {
  const box = useRef<HTMLDetailsElement>(null);
  const chosen = scenarioById(value);
  return (
    <section className="eds-missions tc-theme" data-theme="maritime">
      <button type="button" className="eds-mission-pic" aria-label={`Look closely: ${chosen.name}`} onClick={() => onLook(value)}><img src={SCENARIO_ART[value]} alt="" /></button>
      <div>
        <h2>{chosen.name}</h2>
        <p>{chosen.subtitle} {rulesText(chosen)}</p>
      </div>
      <details ref={box}>
        <summary>Choose another mission <ChevronDown size={18} aria-hidden="true" /></summary>
        <ul>
          {SCENARIOS.map((s) => (
            <li key={s.id}>
              <button type="button" aria-pressed={s.id === value} onClick={() => { onPick(s.id); if (box.current) box.current.open = false; }}>
                <b>{s.name}</b><small>{s.subtitle} {rulesText(s)}</small>
              </button>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
};

interface EndeavorSetupProps {
  choices: SetupChoices;
  onChoose: (patch: Partial<SetupChoices>) => void;
  lan: Lan;
  /** A match on this device that can go on */
  unfinished: React.ReactNode;
  onStart: () => void;
  onRules: () => void;
  onMission: (id: MissionId) => void;
  onBackHome: () => void;
}

/** The first page: with whom, and which mission. */
export const EndeavorSetup: React.FC<EndeavorSetupProps> = ({ choices, onChoose, lan, unfinished, onStart, onRules, onMission, onBackHome }) => {
  const { way, name, people, together, goals, team, mission } = choices;
  // Whoever has typed a code looks at it. On a phone the top of the page is out of sight then.
  const [typedCode, setTypedCode] = useState(false);
  const note = useRef<HTMLParagraphElement>(null);
  useEffect(() => { note.current?.scrollIntoView({ block: 'nearest' }); }, [lan.error]);
  const problem = lan.error && <p ref={note} className="eds-error" role="alert">{lan.error}</p>;
  const teamPick = (
    <section className="eds-pick">
      <h2>Your team</h2>
      <div role="group" aria-label="Your team">
        {TEAMS.map(({ id, label }) => <button key={id} type="button" className="is-team" aria-pressed={id === team} aria-label={label} onClick={() => onChoose({ team: id })}><img src={SUB_ART[id]} alt="" /></button>)}
      </div>
      <p>{FACTION_META[team].name}. All four play the same.</p>
    </section>
  );
  return (
    <div className="eds-first" style={{ backgroundImage: `linear-gradient(180deg, rgba(4,20,30,.72), rgba(4,16,24,.94)), url(${ENDEAVOR_DELUXE_ASSETS.tabletopBg})` }}>
      <div>
        <header className="tc-theme" data-theme="maritime">
          <button type="button" className="eds-btn" onClick={onBackHome}><ArrowLeft size={19} aria-hidden="true" /> All games</button>
          <GuideButton guide={ENDEAVOR_GUIDE} onRules={onRules} />
        </header>
        <div className="eds-hero">
          <img src={ENDEAVOR_DELUXE_ASSETS.hubCover} alt="" />
          <div>
            <h1>Endeavor: Deep Sea</h1>
            <p>Hire a crew, sail your submarines, and find out what lives down there. 1 to 4 players, about 30 minutes each.</p>
          </div>
        </div>
        {!typedCode && problem}
        {unfinished}
        <WaysToPlay
          gameType="endeavor-deep-sea" theme="maritime" ways={['friends', 'computer', 'device', 'alone']} way={way} onWay={(next) => onChoose({ way: next })}
          texts={{ alone: 'Reach 4 to 7 goals by yourself' }} name={name} onName={(next) => onChoose({ name: next })} computersInRooms
          onOpen={() => lan.createLobby(generateShortRoomCode(), name, { mission })} onJoin={(code) => { setTypedCode(true); return lan.joinRoom(code, name); }}
        >
          <div className="wp-card">
            {way === 'computer' && (
              <>
                <NameInput label="Your name" value={name} onChange={(next) => { onChoose({ name: next }); savePlayerName(next); }} />
                <Pick label="How many computer players?" options={upTo(1, 3)} value={choices.opponents} onPick={(opponents) => onChoose({ opponents })} />
              </>
            )}
            {way === 'device' && (
              <>
                <Pick label="How many of you?" options={upTo(2, 4)} value={people.length} onPick={(n) => onChoose({ people: Array.from({ length: n }, (_, i) => people[i] ?? '') })} />
                <div className="eds-names">
                  {people.map((p, i) => (
                    <div key={i}><img src={DISC_ART[[team, ...FACTIONS.filter((f) => f !== team)][i]]} alt="" /><NameInput label={nameless(i)} value={p} onChange={(next) => onChoose({ people: people.map((q, j) => (j === i ? next : q)) })} /></div>
                  ))}
                </div>
              </>
            )}
            {way !== 'device' && teamPick}
            {way !== 'alone' && (
              <Pick
                label="How do you play?" options={[{ id: 'no', label: 'Against each other' }, { id: 'yes', label: 'Together' }]} value={together ? 'yes' : 'no'} onPick={(id) => onChoose({ together: id === 'yes' })}
                text={together ? togetherText(way === 'computer') : 'The most points win.'}
              />
            )}
            {(way === 'alone' || together) && (
              <Pick label="How many of the 7 goals do you need?" options={GOAL_COUNTS.map((g) => ({ id: g.id, label: String(g.id) }))} value={goals} onPick={(n) => onChoose({ goals: n })} text={goalsText(goals)} />
            )}
            <button type="button" className="wp-go" onClick={onStart}><Play size={19} aria-hidden="true" /> Start the game</button>
            <SeedInputRow value={choices.seed} onChange={(seed) => onChoose({ seed })} style={{ marginTop: 0 }} />
          </div>
        </WaysToPlay>
        {typedCode && problem}
        <Missions value={mission} onPick={(id) => onChoose({ mission: id })} onLook={onMission} />
      </div>
    </div>
  );
};
