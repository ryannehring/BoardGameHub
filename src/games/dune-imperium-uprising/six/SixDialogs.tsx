import React, { useEffect, useRef } from 'react';
import { Eye, Info, X } from 'lucide-react';
import { CombatCutsceneModal } from '../../../hub/CombatCutsceneShell';
import { SEAT_COLORS, SIX_ASSETS, cardImg, conflictImg, contractImg, intrigueImg, leaderImg, objectiveImg } from './assets';
import { BOARD_H, BOARD_W, PERSONAL_BOX, PERSONAL_H, PERSONAL_W, SPACE_BOX } from './boardLayout';
import {
  CARDS, CONFLICTS, CONTRACTS, INTRIGUES, LEADERS, OBJECTIVES, POST_NAMES, REVEREND_MOTHER, SPACES, TRACKS, TRACK_NAMES, cardText, costText, effsText, intrigueText, ICON_NAMES,
} from './data';
import { agentsAt, nameOf, spaceCost, strengthOf, teamOf, trackInfluence, wonName } from './engine';
import type { CombatResult, Prompt, PromptOption, Seat, SixState, SpaceId, Team } from './types';

export type Inspect =
  | { kind: 'card' | 'intrigue' | 'contract' | 'conflict' | 'leader'; id: string }
  | { kind: 'space'; id: SpaceId }
  | { kind: 'player'; seat: Seat }
  | { kind: 'rules' };

export const TEAM_NAMES: Record<Team, string> = { muaddib: "Muad'Dib's team", shaddam: "Shaddam's team" };

/** Dialog frame. Focus moves in on opening and back on closing. */
export const Dialog: React.FC<{ title: string; onClose?: () => void; closeLabel?: string; wide?: boolean; children: React.ReactNode; foot?: React.ReactNode; kicker?: string }> = ({ title, onClose, closeLabel, wide, children, foot, kicker }) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    return () => before?.focus?.();
  }, []);
  return (
    <div className="dsx-backdrop" role="dialog" aria-modal="true" aria-label={title}>
      <div className={`dsx-dialog ${wide ? 'is-wide' : ''}`} ref={ref} tabIndex={-1}>
        <header>
          <div>{kicker && <small>{kicker}</small>}<h2>{title}</h2></div>
          {onClose && <button type="button" className="diu-btn is-ghost" onClick={onClose} aria-label={closeLabel ?? `Close ${title}`}><X size={16} /></button>}
        </header>
        <div className="dsx-dialog-body">{children}</div>
        {foot && <footer>{foot}</footer>}
      </div>
    </div>
  );
};

const optionImg = (o: PromptOption): string | null => (o.card ? cardImg(o.card) : o.intrigue ? intrigueImg(o.intrigue) : o.contract ? contractImg(o.contract) : null);
const optionInspect = (o: PromptOption): Inspect | null => (o.card ? { kind: 'card', id: o.card } : o.intrigue ? { kind: 'intrigue', id: o.intrigue } : o.contract ? { kind: 'contract', id: o.contract } : null);

/** Options of a decision, as pictures when they are cards. Number keys match the order shown. */
export const OptionList: React.FC<{ options: PromptOption[]; onPick: (id: string) => void; onInspect: (i: Inspect) => void; keys?: boolean; compact?: boolean }> = ({ options, onPick, onInspect, keys, compact }) => {
  const pics = compact ? [] : options.filter((o) => optionImg(o));
  const rest = options.filter((o) => !pics.includes(o));
  const num = (o: PromptOption) => options.indexOf(o) + 1;
  return (
    <>
      {pics.length > 0 && (
        <div className="dsx-pics">
          {pics.map((o) => (
            <div key={o.id} className={`dsx-pic ${o.contract ? 'is-contract' : ''}`}>
              <button type="button" disabled={!!o.disabled} onClick={() => onPick(o.id)} aria-label={`${o.label}${o.detail ? `. ${o.detail}` : ''}${o.disabled ? `. ${o.disabled}` : ''}`}>
                <img src={optionImg(o)!} alt="" />
                <span>{o.label}</span>
                {(o.disabled || o.detail && !o.intrigue) && <em>{o.disabled ?? o.detail}</em>}
              </button>
              <button type="button" className="dsx-i" aria-label={`Read ${o.label}`} onClick={() => onInspect(optionInspect(o)!)}><Info size={13} /></button>
            </div>
          ))}
        </div>
      )}
      {rest.length > 0 && (
        <div className={`dsx-options ${compact ? 'is-compact' : ''} ${rest.length > 8 && rest.every((o) => o.label.length < 4) ? 'is-numbers' : ''}`}>
          {rest.map((o) => (
            <button key={o.id} type="button" className={o.id === 'end' ? 'is-end' : ''} disabled={!!o.disabled} onClick={() => onPick(o.id)}>
              {keys && num(o) <= 9 && <kbd>{num(o)}</kbd>}
              <span><strong>{o.label}</strong>{(o.disabled || o.detail) && <em>{o.disabled ?? o.detail}</em>}</span>
            </button>
          ))}
        </div>
      )}
    </>
  );
};

export const PromptDialog: React.FC<{ s: SixState; q: Prompt; peek: boolean; onPeek: () => void; onPick: (id: string) => void; onInspect: (i: Inspect) => void }> = ({ s, q, peek, onPeek, onPick, onInspect }) => {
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
      <Dialog title={q.title} kicker={nameOf(s, q.seat)} wide={q.options.filter((o) => optionImg(o)).length > 3}>
        {q.text && <p className="dsx-lead">{q.text}</p>}
        <OptionList options={q.options} onPick={onPick} onInspect={onInspect} keys />
      </Dialog>
      <div className="dsx-peek"><button type="button" className="diu-btn" onClick={onPeek}><Eye size={14} /> Peek Board <kbd className="diu-kbd">P</kbd></button></div>
    </>
  );
};

/** The printed space, cut from the board scan. */
const SpacePicture: React.FC<{ id: SpaceId }> = ({ id }) => {
  const personal = PERSONAL_BOX[id];
  const b = personal ?? SPACE_BOX[id]!;
  const [w, h] = personal ? [PERSONAL_W, PERSONAL_H] : [BOARD_W, BOARD_H];
  const src = personal ? (SPACES[id].owner === 'muaddib' ? SIX_ASSETS.fremenBoard : SIX_ASSETS.emperorBoard) : SIX_ASSETS.board;
  const bw = b[2] - b[0];
  const bh = b[3] - b[1];
  return (
    <div className="dsx-crop" style={{ aspectRatio: `${bw} / ${bh}` }}>
      <img src={src} alt="" style={{ width: `${(w / bw) * 100}%`, left: `${(-b[0] / bw) * 100}%`, top: `${(-b[1] / bh) * 100}%`, height: `${(h / bh) * 100}%` }} />
    </div>
  );
};

export const InspectDialog: React.FC<{ s: SixState | null; target: Inspect; onClose: () => void; onInspect: (i: Inspect) => void; actions?: React.ReactNode }> = ({ s, target, onClose, onInspect, actions }) => {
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
          <li><b>Agent icon</b> {ICON_NAMES[sp.icon]}</li>
          {sp.track && <li><b>Influence</b> one with the {TRACK_NAMES[sp.track]}</li>}
          {costText(cost) && <li><b>Cost</b> {costText(cost)}</li>}
          {sp.need && <li><b>Needs</b> {sp.need[1]} {ICON_NAMES[sp.need[0]]} Influence</li>}
          {sp.combat && <li><b>Combat space</b> deploy recruits and up to two garrison troops</li>}
          {sp.control && s && <li><b>Control</b> {s.control[sp.control] == null ? 'nobody' : nameOf(s, s.control[sp.control]!)}</li>}
          {sp.maker && s && <li><b>Bonus spice</b> {s.bonusSpice[sp.id] ?? 0}</li>}
          {here.length > 0 && s && <li><b>Agents here</b> {here.map((a) => nameOf(s, a.seat)).join(', ')}</li>}
          {sp.posts.length > 0 && s && <li><b>Observation posts</b> {sp.posts.map((p) => `${POST_NAMES[p]}${s.posts[p]?.length ? ` (${s.posts[p]!.map((x) => nameOf(s, x)).join(', ')})` : ''}`).join('; ')}</li>}
        </ul>
      </Dialog>
    );
  }
  if (target.kind === 'player') {
    const p = s!.players[target.seat]!;
    return (
      <Dialog title={p.name} kicker={TEAM_NAMES[p.team]} wide onClose={onClose}>
        <div className="dsx-player">
          <img src={leaderImg(p.leader, p.reverendMother)} alt={LEADERS[p.leader].name} />
          <div>
            <LeaderText id={p.leader} flipped={p.reverendMother} />
            <ul className="dsx-facts">
              <li><b>Victory Points</b> {p.vp}</li>
              <li><b>Resources</b> {p.solari} Solari, {p.spice} spice, {p.water} water</li>
              {!p.commander && <li><b>Troops</b> {p.supply} in supply, {p.garrison} in garrison, {p.troops} in the Conflict</li>}
              {!p.commander && <li><b>Strength</b> {strengthOf(s!, p.seat)}</li>}
              <li><b>Influence</b> {TRACKS.filter((t) => t !== 'emperor' && t !== 'fremen' || p.commander && (t === 'emperor') === (p.seat === 3)).map((t) => `${TRACK_NAMES[t]} ${trackInfluence(s!, p.seat, t)}`).join(', ')}{p.commander ? ' (the higher of both Allies on the shared tracks)' : ''}</li>
              <li><b>Cards</b> {p.hand.length} in hand, {p.deck.length} in deck, {p.discard.length} discarded, {p.intrigues.length} Intrigue</li>
              {p.leader === 'jessica' && !p.reverendMother && <li><b>Memories</b> {p.memories}</li>}
            </ul>
          </div>
        </div>
        {p.contracts.length + p.completed.length > 0 && <><h3>Contracts</h3><div className="dsx-row">{p.contracts.map((c) => <button key={c.uid} type="button" onClick={() => onInspect({ kind: 'contract', id: c.id })}><img className="is-contract" src={contractImg(c.id)} alt={CONTRACTS[c.id]!.name} /></button>)}{p.completed.map((c) => <img key={c.uid} className="is-contract is-done" src={contractImg(c.id)} alt={`${CONTRACTS[c.id]!.name}, completed`} />)}</div></>}
        {p.won.length > 0 && <><h3>Conflict and Objective cards</h3><div className="dsx-row">{p.won.map((w) => <figure key={w.id} className={w.faceUp ? '' : 'is-done'}><img src={OBJECTIVES[w.id] ? objectiveImg(w.id) : conflictImg(w.id)} alt={wonName(w)} /><figcaption>{w.faceUp ? 'Face up' : 'Matched'}</figcaption></figure>)}</div></>}
        {p.play.length > 0 && <><h3>In play</h3><div className="dsx-row">{p.play.map((c) => <button key={c.uid} type="button" onClick={() => onInspect({ kind: 'card', id: c.id })}><img src={cardImg(c.id)} alt={CARDS[c.id]!.name} /></button>)}</div></>}
      </Dialog>
    );
  }
  const { kind, id } = target;
  const name = kind === 'card' ? CARDS[id]!.name : kind === 'intrigue' ? INTRIGUES[id]!.name : kind === 'contract' ? CONTRACTS[id]!.name : kind === 'conflict' ? CONFLICTS[id]!.name : LEADERS[id as keyof typeof LEADERS].name;
  const src = kind === 'card' ? cardImg(id) : kind === 'intrigue' ? intrigueImg(id) : kind === 'contract' ? contractImg(id) : kind === 'conflict' ? conflictImg(id) : leaderImg(id as keyof typeof LEADERS);
  const wide = kind === 'leader' || kind === 'contract';
  return (
    <Dialog title={name} onClose={onClose} foot={actions}>
      <div className={`dsx-inspect ${wide ? 'is-stacked' : ''}`}>
        <img src={src} alt={name} />
        <div>
          {kind === 'card' && cardText(id).split(/(?<=\.) (?=[A-Z][a-z]+(?: [a-z]+)*:)/).map((t) => <p key={t}>{t}</p>)}
          {kind === 'intrigue' && <p>{intrigueText(id)}</p>}
          {kind === 'contract' && <p>{effsText(CONTRACTS[id]!.reward)}.{CONTRACTS[id]!.space ? ` Complete it by sending an Agent to ${SPACES[CONTRACTS[id]!.space!].name}.` : ''}</p>}
          {kind === 'conflict' && <>
            <p><b>First</b> {effsText(CONFLICTS[id]!.first)}.</p><p><b>Second</b> {effsText(CONFLICTS[id]!.second)}.</p><p><b>Third</b> {effsText(CONFLICTS[id]!.third)}.</p>
            {CONFLICTS[id]!.at && <p>No sandworms here while the Shield Wall stands.</p>}
          </>}
          {kind === 'leader' && <LeaderText id={id as keyof typeof LEADERS} />}
        </div>
      </div>
    </Dialog>
  );
};
export const LeaderText: React.FC<{ id: keyof typeof LEADERS; flipped?: boolean }> = ({ id, flipped }) => {
  const l = flipped ? { ...LEADERS[id], ...REVEREND_MOTHER } : LEADERS[id];
  return <><p><b>{l.abilityName}.</b> {l.ability}</p><p><b>Signet Ring, {l.signetName}.</b> {l.signetText}</p></>;
};

const RulesDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <Dialog title="Six-player team rules" onClose={onClose} wide>
    <div className="dsx-rules">
      <h3>Teams</h3>
      <p>Muad'Dib and Shaddam are Commanders. Each has two Allies, and play alternates between the teams. The team with the most combined Victory Points wins. Ties go to the team with more spice, then Solari, water and garrisoned troops.</p>
      <h3>Activating an Ally</h3>
      <p>A Commander has no troops, swords or cubes on the shared Influence tracks. On an Agent turn the arrow on the token picks the activated Ally: ← is the next Ally clockwise, → the other one. The Swordmaster token may activate either. On a Reveal turn the Commander chooses.</p>
      <p>The activated Ally recruits the troops, moves the Influence, gains its bonuses and adds the swords. The Ally also decides how many troops to deploy.</p>
      <h3>Influence</h3>
      <p>The Emperor icon means the Great Houses and the Fremen icon means the Fringe Worlds. Shaddam may use his own Emperor track instead, and Muad'Dib his own Fremen track. To meet a requirement, a Commander uses the higher Influence of their two Allies.</p>
      <p>Commander tracks: the whole team gains the reward at 1 and 3. The Commander scores at 2 and takes the Alliance at 4.</p>
      <h3>Board spaces only here</h3>
      <p><b>Reinforce</b> recruits three troops, divided between your team's Allies, who may deploy them at once. <b>Trade</b> lets you and one teammate each give any amount of one type: Intrigue cards, spice, water or Solari.</p>
      <h3>Throne Row and Maker Hooks</h3>
      <p>Only Shaddam's team can acquire cards from the Throne Row. Shaddam's team can't gain Maker Hooks. When one of Muad'Dib's Allies gains them, so does the other.</p>
      <h3>Swordmaster</h3>
      <p>You can send a Swordmaster only once per game. Its bonus token stays and adds 2 swords every Reveal turn.</p>
      <h3>Combat</h3>
      <p>A troop is worth 2 strength, a sandworm 3 and a sword 1. A Commander may play Combat cards for either Ally who has a unit there. A sandworm doubles your reward. If two teammates tie, one may concede the greater reward to the other.</p>
      <h3>End of the game</h3>
      <p>There are five Conflict II cards and four Conflict III cards, so at most nine rounds. The game ends after a round in which any player has 10 or more Victory Points.</p>
    </div>
  </Dialog>
);

const PLACES = ['No reward', 'First reward', 'Second reward', 'Third reward'];
export const CombatCutscene: React.FC<{ s: SixState; r: CombatResult; peek: boolean; onPeek: () => void; onOff: () => void; onClose: () => void }> = ({ s, r, peek, onPeek, onOff, onClose }) => {
  const c = CONFLICTS[r.conflict]!;
  const side = (i: number) => {
    const x = r.ranks[i]!;
    const p = s.players[x.seat]!;
    return {
      roleLabel: PLACES[x.place]!, name: p.name, sublabel: TEAM_NAMES[teamOf(x.seat)], accentColor: SEAT_COLORS[x.seat], imageUrl: leaderImg(p.leader, p.reverendMother), imageAlt: LEADERS[p.leader].name, imageFit: 'cover' as const, badgeText: `${x.strength} strength`,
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
