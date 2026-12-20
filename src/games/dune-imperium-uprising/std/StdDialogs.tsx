import React from 'react';
import { Eye } from 'lucide-react';
import { CombatCutsceneModal } from '../../../hub/CombatCutsceneShell';
import { REVEREND_MOTHER, cardText as sixCardText, intrigueText as sixIntrigueText } from '../six/data';
import { Dialog, OptionList as SixOptionList, type Inspect as SixInspect } from '../six/SixDialogs';
import type { LeaderId, PromptOption } from '../six/types';
import { SEAT_COLORS, STD_ASSETS, cardImg, conflictImg, contractImg, intrigueImg, leaderImg, objectiveImg } from './assets';
import { BOARD_H, BOARD_W, SPACE_BOX } from './boardLayout';
import {
  CARDS, CONFLICTS, CONTRACTS, FACTIONS, FACTION_NAMES, FOUR_BONUS, INTRIGUES, LEADERS, OBJECTIVES, POST_NAMES, SPACES, costText, effsText,
} from './data';
import { agentsAt, nameOf, spaceCost, strengthOf, wonName } from './engine';
import type { Seat, StdCombat, StdOption, StdPrompt, StdSpaceId, StdState } from './types';

export { Dialog };

export type Inspect =
  | { kind: 'card' | 'intrigue' | 'contract' | 'conflict' | 'leader' | 'objective'; id: string }
  | { kind: 'space'; id: StdSpaceId }
  | { kind: 'player'; seat: Seat }
  | { kind: 'rules' };

const fix = (t: string) => t.replace(/the Great Houses/g, 'the Emperor').replace(/the Fringe Worlds/g, 'the Fremen').replace(/Gain your Swordmaster and its bonus token/g, 'Gain your Swordmaster: a third Agent');
export const cardText = (id: string) => fix(sixCardText(id));
export const intrigueText = (id: string) => fix(sixIntrigueText(id));
const ICON_LABEL: Record<string, string> = { E: 'Emperor', G: 'Spacing Guild', B: 'Bene Gesserit', F: 'Fremen', L: 'Landsraad', C: 'City', S: 'Spice Trade' };

/** The shared option list; it only needs the fields it draws. */
export const OptionList: React.FC<{ options: StdOption[]; onPick: (id: string) => void; onInspect: (i: Inspect) => void; keys?: boolean; compact?: boolean }> = ({ options, onPick, onInspect, keys, compact }) => (
  <SixOptionList
    options={options.map(({ space: _space, faction: _faction, ...o }) => o as PromptOption)}
    onPick={onPick} onInspect={(i: SixInspect) => onInspect(i as Inspect)} keys={keys} compact={compact}
  />
);

const optionHasArt = (o: StdOption) => !!(o.card || o.intrigue || o.contract);
export const PromptDialog: React.FC<{ s: StdState; q: StdPrompt; peek: boolean; onPeek: () => void; onPick: (id: string) => void; onInspect: (i: Inspect) => void }> = ({ s, q, peek, onPeek, onPick, onInspect }) => {
  if (peek) {
    return (
      <div className="dsx-peek" role="status">
        <strong>{q.title}</strong>
        <button type="button" className="diu-btn is-primary" onClick={onPeek}><Eye size={14} /> Return to Choice <kbd className="diu-kbd">P</kbd></button>
      </div>
    );
  }
  return (
    <>
      <Dialog title={q.title} kicker={nameOf(s, q.seat)} wide={q.options.filter(optionHasArt).length > 3}>
        {q.text && <p className="dsx-lead">{q.text}</p>}
        <OptionList options={q.options} onPick={onPick} onInspect={onInspect} keys />
      </Dialog>
      <div className="dsx-peek"><button type="button" className="diu-btn" onClick={onPeek}><Eye size={14} /> Peek Board <kbd className="diu-kbd">P</kbd></button></div>
    </>
  );
};

/** The printed space, cut from the board scan. */
const SpacePicture: React.FC<{ id: StdSpaceId }> = ({ id }) => {
  const b = SPACE_BOX[id];
  const bw = b[2] - b[0];
  const bh = b[3] - b[1];
  return (
    <div className="dsx-crop" style={{ aspectRatio: `${bw} / ${bh}` }}>
      <img src={STD_ASSETS.board} alt="" style={{ width: `${(BOARD_W / bw) * 100}%`, left: `${(-b[0] / bw) * 100}%`, top: `${(-b[1] / bh) * 100}%`, height: `${(BOARD_H / bh) * 100}%` }} />
    </div>
  );
};

export const LeaderText: React.FC<{ id: LeaderId; flipped?: boolean }> = ({ id, flipped }) => {
  const l = flipped ? { ...LEADERS[id], ...REVEREND_MOTHER } : LEADERS[id];
  return <><p><b>{l.abilityName}.</b> {l.ability}</p><p><b>Signet Ring, {l.signetName}.</b> {l.signetText}</p></>;
};

export const InspectDialog: React.FC<{ s: StdState | null; target: Inspect; onClose: () => void; onInspect: (i: Inspect) => void; actions?: React.ReactNode }> = ({ s, target, onClose, onInspect, actions }) => {
  if (target.kind === 'rules') return <RulesDialog onClose={onClose} />;
  if (target.kind === 'space') {
    const sp = SPACES[target.id];
    const cost = s ? spaceCost(s, sp.id) : sp.cost ?? {};
    const here = s ? agentsAt(s, sp.id) : [];
    return (
      <Dialog title={sp.name} onClose={onClose} foot={actions}>
        <SpacePicture id={sp.id} />
        <p>{sp.text}</p>
        <ul className="dsx-facts">
          <li><b>Agent icon</b> {ICON_LABEL[sp.icon]}</li>
          {sp.faction && <li><b>Influence</b> one with the {FACTION_NAMES[sp.faction]}</li>}
          {costText(cost) && <li><b>Cost</b> {costText(cost)}</li>}
          {sp.need && <li><b>Needs</b> {sp.need[1]} {FACTION_NAMES[sp.need[0]]} Influence</li>}
          {sp.combat && <li><b>Combat space</b> deploy recruits and up to two garrison troops</li>}
          {sp.control && s && <li><b>Control</b> {s.control[sp.control] == null ? 'nobody' : nameOf(s, s.control[sp.control]!)}</li>}
          {sp.maker && s && <li><b>Bonus spice</b> {s.bonusSpice[sp.id] ?? 0}</li>}
          {here.length > 0 && s && <li><b>Agents here</b> {here.map((a) => nameOf(s, a)).join(', ')}</li>}
          {s && <li><b>Observation posts</b> {sp.posts.map((p) => `${POST_NAMES[p]}${s.posts[p]?.length ? ` (${s.posts[p]!.map((x) => nameOf(s, x)).join(', ')})` : ''}`).join('; ')}</li>}
        </ul>
      </Dialog>
    );
  }
  if (target.kind === 'player') {
    const p = s!.players[target.seat]!;
    return (
      <Dialog title={p.name} kicker={LEADERS[p.leader].name} wide onClose={onClose}>
        <div className="dsx-player">
          <img src={leaderImg(p.leader, p.reverendMother)} alt={LEADERS[p.leader].name} />
          <div>
            <LeaderText id={p.leader} flipped={p.reverendMother} />
            <ul className="dsx-facts">
              <li><b>Victory Points</b> {p.vp}</li>
              <li><b>Resources</b> {p.solari} Solari, {p.spice} spice, {p.water} water</li>
              <li><b>Troops</b> {p.supply} in supply, {p.garrison} in garrison, {p.troops} in the Conflict{p.worms ? `, ${p.worms} sandworm${p.worms === 1 ? '' : 's'}` : ''}</li>
              <li><b>Strength</b> {strengthOf(s!, p.seat)}</li>
              <li><b>Influence</b> {FACTIONS.map((f) => `${FACTION_NAMES[f]} ${p.influence[f]}${s!.alliances[f] === p.seat ? ' (Alliance)' : ''}`).join(', ')}</li>
              <li><b>Agents</b> {p.agents} of {p.agentsTotal}{p.swordmaster ? ', with the Swordmaster' : ''}{p.council ? ' · High Council seat' : ''}{p.hooks ? ' · Maker Hooks' : ''}</li>
              <li><b>Cards</b> {p.hand.length} in hand, {p.deck.length} in deck, {p.discard.length} discarded, {p.intrigues.length} Intrigue</li>
              {p.leader === 'jessica' && !p.reverendMother && <li><b>Memories</b> {p.memories}</li>}
            </ul>
          </div>
        </div>
        {p.contracts.length + p.completed.length > 0 && <><h3>Contracts</h3><div className="dsx-row">{p.contracts.map((c) => <button key={c.uid} type="button" onClick={() => onInspect({ kind: 'contract', id: c.id })}><img className="is-contract" src={contractImg(c.id)} alt={CONTRACTS[c.id]!.name} /></button>)}{p.completed.map((c) => <img key={c.uid} className="is-contract is-done" src={contractImg(c.id)} alt={`${CONTRACTS[c.id]!.name}, completed`} />)}</div></>}
        {p.won.length > 0 && <><h3>Conflict and Objective cards</h3><div className="dsx-row">{p.won.map((w, i) => <figure key={`${w.id}${i}`} className={w.faceUp ? '' : 'is-done'}><img src={OBJECTIVES[w.id] ? objectiveImg(w.id) : conflictImg(w.id)} alt={wonName(w)} /><figcaption>{w.faceUp ? 'Face up' : 'Matched'}</figcaption></figure>)}</div></>}
        {p.play.length > 0 && <><h3>In play</h3><div className="dsx-row">{p.play.map((c) => <button key={c.uid} type="button" onClick={() => onInspect({ kind: 'card', id: c.id })}><img src={cardImg(c.id)} alt={CARDS[c.id]!.name} /></button>)}</div></>}
      </Dialog>
    );
  }
  const { kind, id } = target;
  const name = kind === 'card' ? CARDS[id]!.name : kind === 'intrigue' ? INTRIGUES[id]!.name : kind === 'contract' ? CONTRACTS[id]!.name : kind === 'conflict' ? CONFLICTS[id]!.name : kind === 'objective' ? OBJECTIVES[id]!.name : LEADERS[id as LeaderId].name;
  const src = kind === 'card' ? cardImg(id) : kind === 'intrigue' ? intrigueImg(id) : kind === 'contract' ? contractImg(id) : kind === 'conflict' ? conflictImg(id) : kind === 'objective' ? objectiveImg(id) : leaderImg(id as LeaderId);
  const wide = kind === 'leader' || kind === 'contract';
  return (
    <Dialog title={name} onClose={onClose} foot={actions}>
      <div className={`dsx-inspect ${wide ? 'is-stacked' : ''}`}>
        <img src={src} alt={name} />
        <div>
          {kind === 'card' && cardText(id).split(/(?<=\.) (?=[A-Z][a-z]+(?: [a-z]+)*:)/).map((t) => <p key={t}>{t}</p>)}
          {kind === 'intrigue' && <p>{intrigueText(id)}</p>}
          {kind === 'contract' && <p>{effsText(CONTRACTS[id]!.reward)}.{CONTRACTS[id]!.space ? ` Complete it by sending an Agent to ${SPACES[CONTRACTS[id]!.space as StdSpaceId]?.name ?? CONTRACTS[id]!.space}.` : ''}</p>}
          {kind === 'conflict' && <>
            <p><b>First</b> {effsText(CONFLICTS[id]!.first)}.</p><p><b>Second</b> {effsText(CONFLICTS[id]!.second)}.</p><p><b>Third</b> {effsText(CONFLICTS[id]!.third)}.</p>
            {CONFLICTS[id]!.at && <p>No sandworms here while the Shield Wall stands.</p>}
          </>}
          {kind === 'objective' && <p>Battle icon: {OBJECTIVES[id]!.icon === 'mouse' ? 'Desert Mouse' : OBJECTIVES[id]!.icon === 'crysknife' ? 'Crysknife' : 'Ornithopter'}. Win a Conflict with the same icon to flip both cards for 1 Victory Point.</p>}
          {kind === 'leader' && <LeaderText id={id as LeaderId} />}
        </div>
      </div>
    </Dialog>
  );
};

const RulesDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <Dialog title="Tips and scoring" onClose={onClose} wide>
    <div className="dsx-rules">
      <h3>A round</h3>
      <p>Reveal a Conflict card. In turn order, each player either plays a card to send an Agent to a board space with a matching icon, or takes a Reveal turn with the rest of their hand. After everyone has revealed, fight for the Conflict, add bonus spice to empty Maker spaces, recall Agents and pass the First Player marker.</p>
      <h3>Influence</h3>
      <p>Sending an Agent to a Faction space gives one Influence there. At 2 Influence you gain a Victory Point, and lose it if you drop back below 2. At 4 you gain the track bonus: {FACTIONS.map((f) => `${FACTION_NAMES[f]}: ${FOUR_BONUS[f].text.toLowerCase()}`).join('; ')}. The first player to 4 takes the Alliance and its Victory Point; a player who rises higher takes it away.</p>
      <h3>Spies</h3>
      <p>A Spy sits on an observation post. Recall a connected Spy to enter a space someone already occupies, or after sending an Agent there to draw a card. Spy icons on cards let you use any space next to one of your Spies.</p>
      <h3>Combat</h3>
      <p>A troop is worth 2 strength, a sandworm 3 and a sword 1. Combat spaces let you deploy the troops recruited that turn and up to two from your garrison. Sandworms need Maker Hooks, and can't enter a Conflict that names a location while the Shield Wall stands. A sandworm doubles your reward, except control. With three or fewer players the third reward is only for a tie for second.</p>
      <h3>Swordmaster and High Council</h3>
      <p>The Swordmaster is a third Agent for the rest of the game, starting this round. It costs 8 Solari, or 6 once anyone has one. A High Council seat adds 2 persuasion to every Reveal turn.</p>
      <h3>End of the game</h3>
      <p>The game ends after a round in which someone reaches 10 Victory Points, or when the Conflict deck is empty. Endgame Intrigue cards are played, then the most Victory Points wins. Ties go to spice, then Solari, water, garrisoned troops and last the player who most recently took a Reveal turn.</p>
    </div>
  </Dialog>
);

const PLACES = ['No reward', 'First reward', 'Second reward', 'Third reward'];
export const CombatCutscene: React.FC<{ s: StdState; r: StdCombat; peek: boolean; onPeek: () => void; onOff: () => void; onClose: () => void }> = ({ s, r, peek, onPeek, onOff, onClose }) => {
  const c = CONFLICTS[r.conflict]!;
  const side = (i: number) => {
    const x = r.ranks[i]!;
    const p = s.players[x.seat]!;
    return {
      roleLabel: PLACES[x.place]!, name: p.name, sublabel: LEADERS[p.leader].name, accentColor: SEAT_COLORS[x.seat], imageUrl: leaderImg(p.leader, p.reverendMother), imageAlt: LEADERS[p.leader].name, imageFit: 'cover' as const, badgeText: `${x.strength} strength`,
      stats: [{ label: 'Troops', value: String(x.troops) }, { label: 'Sandworms', value: String(x.worms) }, { label: 'Swords', value: String(x.swords) }],
      ...(x.place === 1 ? { stamp: { text: 'WINNER', tone: 'victory' as const } } : {}),
    };
  };
  const winner = r.ranks.find((x) => x.place === 1);
  return (
    <CombatCutsceneModal
      kicker={`Round ${r.round}`} title={c.name} subtitle={winner ? `${nameOf(s, winner.seat)} wins the Conflict` : r.ranks.length ? 'A tie for first: nobody wins the Conflict' : 'Nobody fought'}
      peekBoard={peek} onTogglePeek={onPeek} onDisableCutscenes={onOff} onClose={onClose}
      {...(r.ranks.length > 1 ? { leftSide: side(0), rightSide: side(1) } : {})}
    >
      <div className="dsx-ranks">
        <img src={conflictImg(c.id)} alt={c.name} />
        <ul>{r.ranks.map((x) => <li key={x.seat} style={{ ['--seat' as string]: SEAT_COLORS[x.seat] }}><b>{nameOf(s, x.seat)}</b> {x.strength} strength: {x.place ? `${effsText(x.place === 1 ? c.first : x.place === 2 ? c.second : c.third)}${x.worms ? ' (twice, for the sandworm)' : ''}` : 'no reward'}</li>)}</ul>
      </div>
    </CombatCutsceneModal>
  );
};
