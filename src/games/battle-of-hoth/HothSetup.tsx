import React, { useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Play } from 'lucide-react';
import { savedPlayerName, savePlayerName } from '../../hub/partyCoach';
import { SeedInputRow } from '../../hub/SeedControls';
import { GuideButton } from '../../hub/tableCoach';
import { NameInput, WaysToPlay, type Way } from '../../hub/waysToPlay';
import { hothGuide } from './guide';
import { HOTH_EMBLEM_IMG, HOTH_LEADER_IMG, HOTH_MEDAL_IMG, HOTH_TABLE_IMG } from './hothAssets';
import {
  campaignCardIdsForSide, cardDef, LEADERS, SCENARIO_BY_ID, SCENARIOS,
  type LeaderId, type ScenarioId, type Side,
} from './hothEngine';
import { HothMiniMap } from './HothMiniMap';
import { count, sideName } from './story';

export const AI_NAMES = ['Nora'];

/** What is played. In a room it lies in the room's settings. */
export interface MissionChoice {
  scenarioId: ScenarioId;
  rebelLeader: LeaderId;
  empireLeader: LeaderId;
  campaignEnabled: boolean;
  rebelCampaignIds: string[];
  empireCampaignIds: string[];
}

export interface SetupChoices {
  way: Way;
  name: string;
  /** Two people who share this device: the Rebellion, the Empire. */
  people: [string, string];
  /** Against the computer. */
  side: Side;
  /** They do not want to show each other their cards. */
  handOver: boolean;
  mission: MissionChoice;
  seed: string;
}

const FIRST_MISSION: MissionChoice = {
  scenarioId: 'scout-mission', rebelLeader: 'leia', empireLeader: 'veers', campaignEnabled: true,
  rebelCampaignIds: campaignCardIdsForSide('rebel'), empireCampaignIds: campaignCardIdsForSide('empire'),
};

export const firstChoices = (): SetupChoices => ({
  way: 'friends', name: savedPlayerName(), people: ['', ''], side: 'rebel', handOver: true, mission: FIRST_MISSION, seed: '',
});

/** The settings of a room are plain data from another device, so every part is checked. */
export function missionIn(settings: Record<string, unknown> | undefined): MissionChoice {
  const s = settings ?? {};
  const leader = (side: Side, id: unknown, usual: LeaderId) => LEADERS.find((l) => l.side === side && l.id === id)?.id ?? usual;
  const cards = (side: Side, ids: unknown) => (Array.isArray(ids) ? campaignCardIdsForSide(side).filter((id) => ids.includes(id)) : campaignCardIdsForSide(side));
  return {
    scenarioId: SCENARIOS.find((m) => m.id === s.scenarioId)?.id ?? FIRST_MISSION.scenarioId,
    rebelLeader: leader('rebel', s.rebelLeader, FIRST_MISSION.rebelLeader),
    empireLeader: leader('empire', s.empireLeader, FIRST_MISSION.empireLeader),
    campaignEnabled: s.campaignEnabled !== false,
    rebelCampaignIds: cards('rebel', s.rebelCampaignIds),
    empireCampaignIds: cards('empire', s.empireCampaignIds),
  };
}

const TAGS: Record<ScenarioId, string> = {
  'scout-mission': 'Best for a first game',
  'speeder-counter': 'Snowspeeders against an AT-AT',
  'enemy-spotted': 'The AT-AT counts double',
  'successful-landings': 'Hold the building',
  'hill-alpha': 'Hold the wreckage',
  'retrieve-data': 'Fetch the data',
  'outpost-attack': 'Help comes from the air',
  medevac: 'Save the officer',
  'securing-positions': 'Three hexes win at once',
  'shield-generators': 'Save the generators',
  'rebel-breakout': 'Break through to the top',
  'under-siege': 'The base is under attack',
  'enter-echo-base': 'Keep them out of the base',
  'protect-transports': 'Load the ion cannon',
  'south-gate': 'Get out in time',
  'echo-evacuation': 'Get out, hold the ridge',
  'last-stand': 'Get out, or hold on',
  'assault-on-hoth': 'Huge map, for a long evening',
};

const goalOf = (goal: number) => (goal >= 99 ? 'mission goal' : count(goal, 'medal'));

/** Map, name and briefing of a mission. */
const MissionInfo: React.FC<{ scenarioId: ScenarioId }> = ({ scenarioId }) => {
  const mission = SCENARIO_BY_ID[scenarioId];
  return (
    <>
      <HothMiniMap mission={mission} />
      <div className="hoth-mission-words">
        <p className="hoth-mission-tag">{TAGS[scenarioId]}</p>
        <p>{mission.briefing}</p>
        <ul aria-label="What wins">
          {(['rebel', 'empire'] as const).map((side) => (
            <li key={side} className={`is-${side}`}><img src={HOTH_EMBLEM_IMG[side]} alt="" /><b>{sideName(side)}</b> {goalOf(side === 'rebel' ? mission.rebelGoal : mission.empireGoal)}</li>
          ))}
        </ul>
      </div>
    </>
  );
};

/** The mission that the host has chosen, for everybody else. */
export const MissionCard: React.FC<{ choice: MissionChoice }> = ({ choice }) => (
  <section className="hoth-mission is-card">
    <h2>{SCENARIO_BY_ID[choice.scenarioId].name}</h2>
    <MissionInfo scenarioId={choice.scenarioId} />
  </section>
);

/** "Leia", "Vader" */
const lastName = (id: LeaderId) => LEADERS.find((l) => l.id === id)!.name.split(' ').at(-1)!;
const toggled = (ids: readonly string[], id: string) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]);

interface MissionPickerProps {
  choice: MissionChoice;
  onChoose: (patch: Partial<MissionChoice>) => void;
  readOnly?: boolean;
}

/** Eighteen missions, one at a time or as a list, and who leads the two sides. */
export const MissionPicker: React.FC<MissionPickerProps> = ({ choice, onChoose, readOnly }) => {
  const [listed, setListed] = useState(false);
  const at = SCENARIOS.findIndex((m) => m.id === choice.scenarioId);
  const mission = SCENARIOS[at]!;
  const go = (step: number) => onChoose({ scenarioId: SCENARIOS[(at + step + SCENARIOS.length) % SCENARIOS.length]!.id });
  return (
    <section className="hoth-mission">
      <header>
        {!readOnly && <button type="button" onClick={() => go(-1)} aria-label="Mission before"><ChevronLeft size={24} /></button>}
        <h2><small>Mission {at + 1} of {SCENARIOS.length}</small>{mission.name}</h2>
        {!readOnly && <button type="button" onClick={() => go(1)} aria-label="Next mission"><ChevronRight size={24} /></button>}
      </header>
      <MissionInfo scenarioId={mission.id} />
      {!readOnly && (
        <>
          <button type="button" className="hoth-mission-more" aria-expanded={listed} onClick={() => setListed(!listed)}>{listed ? 'Close the list' : 'All missions'}</button>
          {listed && (
            <ol className="hoth-mission-list">
              {SCENARIOS.map((m, i) => (
                <li key={m.id}>
                  <button type="button" aria-pressed={m.id === mission.id} onClick={() => { onChoose({ scenarioId: m.id }); setListed(false); }}>
                    <i>{i + 1}</i><b>{m.name}</b><span>{TAGS[m.id]}</span>
                  </button>
                </li>
              ))}
            </ol>
          )}
          <details className="hoth-more">
            <summary><b>Leaders and support cards</b><span>{lastName(choice.rebelLeader)} against {lastName(choice.empireLeader)}{choice.campaignEnabled ? ', with support cards' : ''}</span></summary>
            {(['rebel', 'empire'] as const).map((side) => (
              <fieldset key={side} className={`hoth-leaders is-${side}`}>
                <legend>Who leads the {sideName(side)}? Each leader brings 3 cards of their own.</legend>
                <div>
                  {LEADERS.filter((l) => l.side === side).map((l) => {
                    const key = side === 'rebel' ? 'rebelLeader' : 'empireLeader';
                    return (
                      <button key={l.id} type="button" aria-pressed={choice[key] === l.id} onClick={() => onChoose({ [key]: l.id })}>
                        <img src={HOTH_LEADER_IMG[l.id]} alt="" /><b>{l.name}</b><span>{l.blurb}</span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ))}
            <label className="hoth-check">
              <input type="checkbox" checked={choice.campaignEnabled} onChange={(e) => onChoose({ campaignEnabled: e.target.checked })} />
              <span>Support cards <small>They lie beside your hand from the start, and each one works once.</small></span>
            </label>
            {choice.campaignEnabled && (['rebel', 'empire'] as const).map((side) => {
              const key = side === 'rebel' ? 'rebelCampaignIds' : 'empireCampaignIds';
              return (
                <fieldset key={side} className="hoth-support-choice">
                  <legend>Support cards of the {sideName(side)}</legend>
                  {campaignCardIdsForSide(side).map((id) => {
                    const card = cardDef(`${side}:${id}:0`);
                    return (
                      <label key={id} className="hoth-check">
                        <input type="checkbox" checked={choice[key].includes(id)} onChange={() => onChoose({ [key]: toggled(choice[key], id) })} />
                        <span>{card.name} <small>{card.text}</small></span>
                      </label>
                    );
                  })}
                </fieldset>
              );
            })}
          </details>
        </>
      )}
    </section>
  );
};

/** Rebellion or Empire. `taken` says who has the other one. */
export const SidePicker: React.FC<{
  side: Side | null;
  onPick: (side: Side) => void;
  first: Side;
  taken?: Partial<Record<Side, string>>;
}> = ({ side, onPick, first, taken }) => (
  <section className="hoth-sides">
    <h2>Which side is yours?</h2>
    <div role="group" aria-label="Which side is yours?">
      {(['rebel', 'empire'] as const).map((id) => (
        <button key={id} type="button" className={`is-${id}`} aria-pressed={side === id} onClick={() => onPick(id)}>
          <img src={HOTH_EMBLEM_IMG[id]} alt="" />
          <b>{sideName(id)}</b>
          <span>{side === id ? 'You' : taken?.[id] ?? ' '}</span>
          <small>{first === id ? 'Goes first' : 'Goes second'}</small>
        </button>
      ))}
    </div>
  </section>
);

interface HothSetupProps {
  choices: SetupChoices;
  onChoose: (patch: Partial<SetupChoices>) => void;
  error: string | null;
  /** A battle on this device that can go on. */
  unfinished: React.ReactNode;
  onOpenRoom: () => Promise<unknown>;
  onTv: () => void;
  onJoin: (code: string) => Promise<unknown>;
  onStart: () => void;
  onRules: () => void;
  onBackHome: () => void;
}

/** The first page: with whom, and on what. */
export const HothSetup: React.FC<HothSetupProps> = ({ choices, onChoose, error, unfinished, onOpenRoom, onTv, onJoin, onStart, onRules, onBackHome }) => {
  const { way, name, people, mission } = choices;
  const { first } = SCENARIO_BY_ID[mission.scenarioId];
  return (
    <div className="hoth-page" style={{ backgroundImage: `linear-gradient(#071321cc, #071321e6), url(${HOTH_TABLE_IMG})` }}>
      <div className="hoth-setup tc-theme" data-theme="ice">
        <header>
          <div className="hoth-setup-mark" aria-hidden="true">
            <img src={HOTH_EMBLEM_IMG.rebel} alt="" />
            <img src={HOTH_MEDAL_IMG} alt="" />
            <img src={HOTH_EMBLEM_IMG.empire} alt="" />
          </div>
          <div>
            <h1>Battle of Hoth</h1>
            <GuideButton guide={hothGuide(mission.scenarioId)} onRules={onRules} />
          </div>
          <p>Two players, two armies in the snow. Play a card, send your units forward, and roll the dice.</p>
        </header>

        {error && <p className="hoth-error" role="alert">{error}</p>}
        {unfinished}

        <WaysToPlay
          gameType="battle-of-hoth" theme="ice" ways={['friends', 'tv', 'computer', 'device']} way={way} onWay={(next) => onChoose({ way: next })}
          name={name} onName={(next) => onChoose({ name: next })} onOpen={onOpenRoom} onTv={onTv} onJoin={onJoin} computersInRooms
        >
          <div className="wp-card">
            {way === 'computer' ? (
              <>
                <NameInput label="Your name" value={name} onChange={(next) => { onChoose({ name: next }); savePlayerName(next); }} />
                <SidePicker side={choices.side} onPick={(side) => onChoose({ side })} first={first} taken={{ rebel: 'The computer', empire: 'The computer' }} />
              </>
            ) : (
              <>
                <div className="hoth-setup-names">
                  <NameInput label="Rebellion" value={people[0]} onChange={(next) => onChoose({ people: [next, people[1]] })} />
                  <NameInput label="Empire" value={people[1]} onChange={(next) => onChoose({ people: [people[0], next] })} />
                </div>
                <label className="hoth-check">
                  <input type="checkbox" checked={choices.handOver} onChange={(e) => onChoose({ handOver: e.target.checked })} />
                  <span>Keep the cards secret <small>After every turn the screen is covered until the other player has the device.</small></span>
                </label>
              </>
            )}
            <MissionPicker choice={mission} onChoose={(patch) => onChoose({ mission: { ...mission, ...patch } })} />
            <button type="button" className="wp-go" onClick={onStart}><Play size={19} aria-hidden="true" /> Start the battle</button>
            <details className="hoth-more hoth-seed">
              <summary><b>Replay a battle</b><span>{choices.seed ? `Battle #${choices.seed}` : 'Optional battle number'}</span></summary>
              <SeedInputRow value={choices.seed} onChange={(seed) => onChoose({ seed })} style={{ marginTop: 4 }} />
            </details>
          </div>
        </WaysToPlay>

        <button type="button" className="hoth-btn" onClick={onBackHome}><ArrowLeft size={17} aria-hidden="true" /> All games</button>
      </div>
    </div>
  );
};
