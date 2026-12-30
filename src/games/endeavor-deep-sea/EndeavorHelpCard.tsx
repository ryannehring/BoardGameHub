import React, { useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { TableDialog } from '../../hub/TableDialog';
import { journalArt, SCENARIO_ART, specialistArt, zoneArt } from './assets';
import { Symbol, type SymbolName } from './components/Symbol';
import { ATTR_META, ATTRIBUTES, FIELD_META, journalById, scenarioById, scenarioFor, specialistById, zoneById, zoneFor } from './data';
import { crewText, goalText, journalText, linksText, pickedOption, rewardsText, spoken, zoneLines } from './tell';
import type { AttributeId, EndeavorState, FactionId, FieldSymbol, ScenarioDef } from './types';

const PAGES = [
  { id: 'round', label: 'A round' }, { id: 'actions', label: 'Actions' }, { id: 'symbols', label: 'Symbols' }, { id: 'tracks', label: 'Tracks' },
  { id: 'crew', label: 'Your crew' }, { id: 'impact', label: 'Impact' }, { id: 'end', label: 'The end' }, { id: 'team', label: 'As a team' },
] as const;
type Page = (typeof PAGES)[number]['id'];

export type HelpTarget =
  | { kind: 'rules'; page?: Page }
  | { kind: 'mission'; id?: ScenarioDef['id'] }
  | { kind: 'zone'; zoneId: string }
  | { kind: 'journal'; id: string }
  | { kind: 'specialist'; defId: string; senior: boolean; faction?: FactionId };

/** A picture that fills the width, and grows with a tap so that the small print can be read */
const BigPicture: React.FC<{ src: string; name: string }> = ({ src, name }) => {
  const [large, setLarge] = useState(false);
  return (
    <div className={`eds-big${large ? ' is-large' : ''}`}>
      <button type="button" aria-label={large ? `${name}: make it smaller` : `${name}: make it larger`} onClick={() => setLarge(!large)}><img src={src} alt={name} /></button>
    </div>
  );
};

const SymbolList: React.FC<{ of: readonly [SymbolName, string, string][] }> = ({ of }) => (
  <ul className="eds-symbols">{of.map(([name, title, text]) => <li key={name}><Symbol name={name} /><span><b>{title}</b> {text}</span></li>)}</ul>
);

const ACTIONS: readonly [SymbolName, string, string][] = [
  ['travel', 'Travel', 'moves one of your submarines. How far, and how deep, depends on your Ingenuity. You get what the zone gives to everybody who arrives.'],
  ['sonar', 'Sonar', 'costs one more disc. It goes on the next free sonar space where your submarine is. Most spaces find a new zone: you see two, choose one, and place it. You get what it gives to its discoverer.'],
  ['dive', 'Dive', 'costs nothing. You take the top Dive token of the zone: trade it for research, use what it shows, or keep it for later. You can keep one.'],
  ['conserve', 'Conserve', 'costs one more disc, and the research that the space shows. You get what is on the space.'],
  ['journal', 'Journal', 'costs one more disc, and the research on the card. You publish one of the four open journals, on a space with a symbol that the journal has too.'],
];

const FIELD_SYMBOLS = (Object.keys(FIELD_META) as FieldSymbol[]).map((field): [SymbolName, string, string] => [field, FIELD_META[field].name, '']);

const THINGS: readonly [SymbolName, string, string][] = [
  ['research', 'Research', 'pays for Conserve and Journal. You can have 12 at most.'],
  ['disc', 'A disc', 'is yours to use right away.'],
  ['impact', 'An Impact marker', 'goes on the Impact board of the mission.'],
  ['promote', 'A promotion', 'turns one card of your crew over. It can do more then.'],
  ['anyTrack', 'Any track', 'goes one step up. You choose which.'],
  ['lowestTrack', 'Your lowest track', 'goes one step up.'],
  ['points', 'Points', 'count at the end.'],
  ['you', 'One person', 'on a journal: what you get when you publish it.'],
  ['others', 'More people', 'on a journal: what everybody else gets.'],
];

const TRACK_USE: Record<AttributeId, string> = {
  reputation: 'You can hire specialists up to this level.',
  inspiration: 'You get this many new discs every round.',
  coordination: 'You take back this many discs from your crew every round.',
  ingenuity: 'You sail this many zones far, and down to this depth. A second submarine comes at step 2, a third at step 7.',
};

const RulesPage: React.FC<{ page: Page; mission: ScenarioDef }> = ({ page, mission }) => {
  switch (page) {
    case 'round':
      return (
        <>
          <p>A match has six rounds, or seven if you play alone. Every round has two parts.</p>
          <h3>1. Everybody gets ready, one after the other</h3>
          <ol>
            <li><b>Hire</b> one specialist. Your Reputation says how good they can be.</li>
            <li>You get <b>new discs</b>, as many as your Inspiration level.</li>
            <li>You <b>take back discs</b> from your crew, as many as your Coordination level. Whoever has no disc is free, and can work again.</li>
          </ol>
          <h3>2. You take turns</h3>
          <p>On your turn, put a disc on somebody who is free, and do what the card shows. Then the next player goes.</p>
          <p>A Dive token that you have kept can be used at any time in your turn. Using it can also be your whole turn.</p>
          <p>If you cannot or do not want to go on, pass. Then you are out until the next round. The others can still go on. When everybody has passed, the next round begins, and the next player starts it.</p>
        </>
      );
    case 'actions':
      return (
        <>
          <p>A card shows one or more circles. You do all of them, in any order. A slash between two symbols means: one of them.</p>
          <SymbolList of={ACTIONS} />
          <h3>Lines between two spaces</h3>
          <p>As soon as both ends of a line are taken, the owners of both get what the line shows. Somebody with both ends gets it once.</p>
        </>
      );
    case 'symbols':
      return (
        <>
          <h3>The tracks</h3>
          <SymbolList of={ATTRIBUTES.map((attr) => [attr, ATTR_META[attr].name, `goes one step up. ${TRACK_USE[attr]}`])} />
          <h3>Actions</h3>
          <SymbolList of={ACTIONS.map(([name, title]) => [name, title, ''])} />
          <h3>What you get</h3>
          <SymbolList of={THINGS} />
          <h3>Fields of research</h3>
          <p>A journal goes on a space with one of its symbols.</p>
          <SymbolList of={FIELD_SYMBOLS} />
        </>
      );
    case 'tracks':
      return (
        <>
          <p>Every track has 12 steps and 5 levels. The level says what you can do, and it brings points at the end.</p>
          <table className="eds-levels">
            <thead><tr><th scope="col">Level</th><th scope="col">Steps</th><th scope="col">Points</th></tr></thead>
            <tbody>{[['1', '0 to 1', 0], ['2', '2 to 3', 2], ['3', '4 to 6', 4], ['4', '7 to 9', 7], ['5', '10 to 12', 10]].map(([level, steps, points]) => <tr key={level}><td>{level}</td><td>{steps}</td><td>{points}</td></tr>)}</tbody>
          </table>
          <SymbolList of={ATTRIBUTES.map((attr) => [attr, ATTR_META[attr].name, TRACK_USE[attr]])} />
          <p>At step 10 you get an Impact marker. After step 12 you go back to 10, and get another one.</p>
        </>
      );
    case 'crew':
      return (
        <>
          <p>You begin with your Team Leader, who can do any one action. Every round you hire one more.</p>
          <ul>
            <li><b>At once:</b> what stands at the top of a card, you get as soon as you hire somebody.</li>
            <li><b>Can:</b> the circles are what this person does when you put a disc on the card.</li>
            <li><b>Promotion:</b> the card turns over. You get what is on the new side, and it can do other things. A disc on the card goes away, and the person is free again.</li>
            <li><b>Level 5:</b> of these there is only one each. After a promotion they do nothing more, but bring points at the end.</li>
          </ul>
        </>
      );
    case 'impact':
      return (
        <>
          <p>An Impact marker goes on the board of the mission: on a space at the edge, or next to a space that is taken, no matter by whom. You get what the space shows, at once. Points on it count at the end.</p>
          <p>Every space has room for one marker. The endless space has room for all.</p>
          {(mission.printed?.rules.length ?? 0) > 0 && (<><h3>In {mission.name}</h3><ul>{mission.printed!.rules.map((rule) => <li key={rule}>{rule}</li>)}</ul></>)}
        </>
      );
    case 'end':
      return (
        <>
          <p>After the last round the points are counted:</p>
          <ul>
            <li>your four tracks, up to 10 points each,</li>
            <li>your markers on the Impact board,</li>
            <li>the points on your journals,</li>
            <li>promoted specialists of level 5,</li>
            <li>1 point for every 3 discs and research that are left,</li>
            <li>the three goals of the mission. Whoever is best at one gets more. If several are equally best, each of them gets it, and nobody is second.</li>
          </ul>
          <p>If there is a tie, more markers on the Impact board win.</p>
        </>
      );
    case 'team':
      return (
        <>
          <p>You can also play together, or alone. Then nobody wins points: you need 4, 5, 6 or 7 of 7 goals.</p>
          <ul>
            <li>One goal is about your points from the Impact board, journals and top specialists.</li>
            <li>Three goals belong to the mission.</li>
            <li>Three more come with cards, one at the start of each of the first three rounds.</li>
          </ul>
          <p>After that, every round begins with a setback. Read it, and plan around it.</p>
        </>
      );
  }
};

const MissionPage: React.FC<{ mission: ScenarioDef; state: EndeavorState | null }> = ({ mission, state }) => (
  <>
    <p>{mission.subtitle}</p>
    <BigPicture src={SCENARIO_ART[mission.id]} name="The mission sheet" />
    {(mission.printed?.rules.length ?? 0) > 0 && (<><h3>Its own rules</h3><ul>{mission.printed!.rules.map((rule) => <li key={rule}>{rule}</li>)}</ul></>)}
    <h3>Its goals</h3>
    <ul>
      {mission.goals.map((goal) => (
        <li key={goal.id}>
          <b>{goal.title}.</b> {goalText(goal, state?.mode ?? 'competitive', state?.players.length ?? 2, state && pickedOption(state, goal))}
          {goal.options && !(state && pickedOption(state, goal)) && <ul>{goal.options.map((o) => <li key={o.id}><b>{o.label}:</b> {o.description}.</li>)}</ul>}
        </li>
      ))}
    </ul>
  </>
);

const ZonePage: React.FC<{ zoneId: string; state: EndeavorState | null }> = ({ zoneId, state }) => {
  const def = state ? zoneFor(state, zoneId) : zoneById(zoneId);
  const placed = state?.zones.find((z) => z.zoneId === zoneId);
  const empty = { zoneId, discs: {}, diveTokens: Array<string>(def.diveCount ?? 0).fill(''), diveTokenSites: def.diveSites?.flatMap((site) => Array<string>(site.count).fill(site.id)), completedLinks: [] };
  const table = state ?? ({ scenarioId: 'mission-1', dataVersion: 2, players: [] } as unknown as EndeavorState);
  const found = rewardsText(def.discoveryBonus);
  const arrival = rewardsText(def.arrivalBonus);
  const links = linksText(table, placed ?? empty);
  return (
    <>
      <BigPicture src={zoneArt(zoneId)} name={def.name} />
      <p>Depth {def.depth}.{found && ` Whoever discovers it gets ${spoken(found)}.`}{arrival && ` Whoever sails here gets ${spoken(arrival)}.`}</p>
      <ul className="eds-symbols">{zoneLines(table, placed ?? empty).map((line) => <li key={line.id}><Symbol name={line.symbol} /><span><b>{line.title}</b> {line.text}</span></li>)}</ul>
      {links && <p>{links}</p>}
      {def.specialRule && <p>{def.specialRule}</p>}
    </>
  );
};

const JournalPage: React.FC<{ id: string }> = ({ id }) => {
  const def = journalById(id);
  const { you, others, slots } = journalText(def);
  return (
    <div className="eds-lookat">
      <img src={journalArt(id)} alt="" />
      <div>
        <p>Costs {def.cost === 0 ? 'no research' : `${def.cost} research`}, and one disc.</p>
        <p>Fits on a space for:</p>
        <ul className="eds-symbols">{def.fields.map((field) => <li key={field}><Symbol name={field} /><b>{FIELD_META[field].name}</b></li>)}</ul>
        {you && <p><Symbol name="you" /> You get {you}.</p>}
        {others && <p><Symbol name="others" /> Everybody else gets {others}.</p>}
        {slots && <p>{slots}. This is one more thing you can do on a turn.</p>}
      </div>
    </div>
  );
};

const SpecialistPage: React.FC<Extract<HelpTarget, { kind: 'specialist' }>> = ({ defId, senior, faction }) => {
  const def = specialistById(defId);
  // The Team Leader has one side only
  const sides = def.tier === 0 ? [true] : [senior, !senior];
  return (
    <>
      {sides.map((side, i) => {
        const { once, can } = crewText(def, side);
        return (
          <div key={String(side)} className="eds-lookat">
            <img src={specialistArt(defId, side, faction)} alt="" />
            <div>
              {i > 0 && <small>{side ? 'After a promotion' : 'Before the promotion'}</small>}
              <h3>{side ? def.seniorName : def.juniorName}</h3>
              {once && <p><b>At once:</b> {once}.</p>}
              <p>{can ? <><b>{side && def.seniorScoreText ? 'Brings' : 'Can'}:</b> {can}.</> : side ? 'Has nothing more to do.' : 'Can do nothing before a promotion.'}</p>
            </div>
          </div>
        );
      })}
      {def.tier > 0 && <p>Level {def.tier}: whoever hires needs Reputation level {def.tier}.</p>}
    </>
  );
};

const titleOf = (target: HelpTarget, state: EndeavorState | null, mission: ScenarioDef): string => {
  switch (target.kind) {
    case 'rules':
      return 'All the rules';
    case 'mission':
      return mission.name;
    case 'zone':
      return (state ? zoneFor(state, target.zoneId) : zoneById(target.zoneId)).name;
    case 'journal':
      return journalById(target.id).title;
    case 'specialist':
      return target.senior ? specialistById(target.defId).seniorName : specialistById(target.defId).juniorName;
  }
};

/** The rules, and a close look at one card or board. It works before a match as well. */
export const EndeavorHelp: React.FC<{ target: HelpTarget; state: EndeavorState | null; onClose: () => void; onTarget: (target: HelpTarget) => void }> = ({ target, state, onClose, onTarget }) => {
  const mission = target.kind === 'mission' && target.id ? scenarioById(target.id) : state ? scenarioFor(state) : scenarioById('mission-1');
  const page = (target.kind === 'rules' && target.page) || 'round';
  const title = titleOf(target, state, mission);
  // Another page begins at its top.
  const text = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { text.current?.closest('dialog')?.scrollTo(0, 0); }, [title, page]);
  return (
    <div className="tc-theme" data-theme="maritime">
      <TableDialog label={title} onDismiss={onClose} maxWidth={target.kind === 'mission' || target.kind === 'rules' ? 860 : 640} className="bgh-dialog tc-dialog eds-help">
        <header>
          <h2>{title}</h2>
          <button type="button" className="tc-close" onClick={onClose} aria-label={`Close: ${title}`}><X size={22} /></button>
        </header>
        {target.kind === 'rules' && (
          <nav aria-label="Pages">
            {PAGES.map(({ id, label }) => <button key={id} type="button" aria-pressed={id === page} onClick={() => onTarget({ kind: 'rules', page: id })}>{label}</button>)}
            {state && <button type="button" onClick={() => onTarget({ kind: 'mission' })}>This mission</button>}
          </nav>
        )}
        <div ref={text} className="eds-help-page">
          {target.kind === 'rules' ? <RulesPage page={page} mission={mission} />
            : target.kind === 'mission' ? <MissionPage mission={mission} state={target.id ? null : state} />
            : target.kind === 'zone' ? <ZonePage zoneId={target.zoneId} state={state} />
            : target.kind === 'journal' ? <JournalPage id={target.id} />
            : <SpecialistPage {...target} />}
        </div>
        <footer>
          {target.kind !== 'rules' && <button type="button" onClick={() => onTarget({ kind: 'rules', page: 'symbols' })}>What do the symbols mean?</button>}
          <button type="button" className="is-go" onClick={onClose}>Back</button>
        </footer>
      </TableDialog>
    </div>
  );
};

