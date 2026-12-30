import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { DialogPeekContext, TableDialog } from '../../../hub/TableDialog';
import { isTypingInInput } from '../../../hub/useTabletopPreferences';
import { cardImg, conflictImg, contractImg, intrigueImg, leaderImg, objectiveImg } from '../std/assets';
import { BATTLE_ICON_NAMES, CARDS, CONFLICTS, CONTRACTS, FACTIONS, FACTION_NAMES, FOUR_BONUS, INTRIGUES, OBJECTIVES } from '../std/data';
import { REVEREND_MOTHER, type TextLine } from '../six/data';
import type { BattleIcon, LeaderId } from '../six/types';
import {
  TEAM_NAMES, agentsLeft, book, colorOf, hasHooks, isCommander, pairFor, playerAt, plural, prizeText, seatOrder, small, spaceFacts, spacePicture, strengthOf, tileName, tracksOf, who, wonName,
  type AnyOption, type AnyPrompt, type AnyState, type Mode, type Seat, type SpaceKey,
} from './facts';

export type Inspect =
  | { kind: 'card' | 'intrigue' | 'contract' | 'conflict' | 'leader' | 'objective'; id: string }
  | { kind: 'space'; id: SpaceKey }
  | { kind: 'player'; seat: Seat }
  | { kind: 'fight' }
  | { kind: 'rules' };

/** The frame of every window at this table. */
export const Win: React.FC<{ title: string; kicker?: string; onClose?: () => void; onPeek?: () => void; wide?: boolean; foot?: React.ReactNode; children: React.ReactNode }> = ({
  title, kicker, onClose, onPeek, wide, foot, children,
}) => (
  <DialogPeekContext.Provider value={onPeek ?? null}>
    <TableDialog label={title} onDismiss={onClose} className={`bgh-dialog dsx-dialog ${wide ? 'is-wide' : ''}`} peekButtonClassName="dsx-btn dsx-peek-in" peekKbdClassName="dsx-kbd">
      <header>
        <div>{kicker && <small>{kicker}</small>}<h2>{title}</h2></div>
        {onClose && <button type="button" className="dsx-close" onClick={onClose} aria-label={`Close: ${title}`}><X size={22} /></button>}
      </header>
      <div className="dsx-dialog-body">{children}</div>
      {foot && <footer>{foot}</footer>}
    </TableDialog>
  </DialogPeekContext.Provider>
);

/** While the board is looked at, the way back to the choice stays in sight. */
export const PeekBar: React.FC<{ title: string; onBack: () => void }> = ({ title, onBack }) => (
  <div className="dsx-peek" role="status">
    <strong>{title}</strong>
    <button type="button" className="dsx-btn is-primary" onClick={onBack}>Return to Choice <kbd className="dsx-kbd">P</kbd></button>
  </div>
);

const Lines: React.FC<{ lines: readonly TextLine[] }> = ({ lines }) => <>{lines.map((l) => <p key={l.when}><b>{l.when}:</b> {l.text}.</p>)}</>;

// ---- Choices ------------------------------------------------------------------------
const pictureOf = (o: AnyOption): string | null => (o.card ? cardImg(o.card) : o.intrigue ? intrigueImg(o.intrigue) : o.contract ? contractImg(o.contract) : null);

/** Numbers go in many columns, and short answers still fit next to each other on a phone. */
const shapeOf = (options: readonly AnyOption[]): string =>
  options.length > 8 && options.every((o) => o.label.length < 4) ? 'is-numbers'
    : options.length > 2 && options.every((o) => Math.max(o.label.length, (o.disabled ?? o.detail ?? '').length) < 19) ? 'is-short' : '';

/** Choices in words. Number keys follow the order on the screen. */
export const Choices: React.FC<{ options: readonly AnyOption[]; onPick: (id: string) => void; compact?: boolean; keys?: boolean }> = ({ options, onPick, compact, keys }) => (
  <div className={`dsx-options ${compact ? 'is-compact' : ''} ${shapeOf(options)}`}>
    {options.map((o, i) => (
      <button key={o.id} type="button" className={o.id === 'end' ? 'is-end' : ''} disabled={Boolean(o.disabled)} onClick={() => onPick(o.id)}>
        {keys && i < 9 && <kbd>{i + 1}</kbd>}
        <span><strong>{o.label}</strong>{(o.disabled || o.detail) && <em>{o.disabled ?? o.detail}</em>}</span>
      </button>
    ))}
  </div>
);

/** What the button says once a card is marked: a card that is lost must not go with one tap. */
function verbFor(s: AnyState, q: AnyPrompt): string {
  const first = q.title.split(' ')[0]!;
  if (/^(Trash|Discard|Draw|Take)$/.test(first)) return first;
  if (q.kind === 'combat' || q.kind === 'endgame') return 'Play';
  switch (first) {
    case 'Get': return 'Take';
    case 'Swap': return s.mode === 'six' ? 'Trash' : 'Discard';
    case 'Price': return 'Buy';
    case 'Manipulate': return 'Set aside';
    case 'Throne': return 'Move';
    case 'Chronicler\'s': case 'Treacherous': return 'Trash';
    default: return 'Choose';
  }
}
const optionLines = (s: AnyState, q: AnyPrompt, o: AnyOption): TextLine[] => {
  const texts = book(s.mode);
  if (o.card) return texts.cardLines(o.card);
  if (o.intrigue) return texts.intrigueLines(o.intrigue, q.kind === 'combat' ? 'combat' : q.kind === 'endgame' ? 'endgame' : undefined);
  return o.contract ? [{ when: 'What to do', text: texts.contractText(o.contract).replace(/\.$/, '') }] : [];
};

/** A choice that has to be made now. */
export const Question: React.FC<{ s: AnyState; me: Seat; q: AnyPrompt; touch: boolean; onPick: (id: string) => void; onPeek: () => void }> = ({ s, me, q, touch, onPick, onPeek }) => {
  const [marked, setMarked] = useState<string | null>(null);
  const go = useRef<HTMLButtonElement>(null);
  const pics = q.options.filter(pictureOf);
  const words = q.options.filter((o) => !pics.includes(o));
  const card = pics.find((o) => o.id === marked) ?? null;
  const prize = s.combat && s.phase === 'combat' && q.kind === 'choice' && q.task.src?.startsWith(CONFLICTS[s.combat.conflict]!.name);
  /** A choice without a name of its own is called after the card or the space it comes from. */
  const plain = q.title === 'Choose one' && q.text;
  const fight = Boolean(s.conflict) && (q.kind === 'combat' || q.task.t === 'deploy' || q.task.t === 'deployN');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.metaKey || e.ctrlKey || e.altKey || !/^[1-9]$/.test(e.key)) return;
      const o = [...pics, ...words][Number(e.key) - 1];
      if (!o || o.disabled) return;
      e.preventDefault();
      e.stopPropagation();
      if (!pics.includes(o)) return onPick(o.id);
      setMarked(o.id);
      window.setTimeout(() => go.current?.focus());
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  return (
    <Win
      title={plain || q.title} kicker={prize ? `Your prize from ${CONFLICTS[s.combat!.conflict]!.name}` : plain ? q.title : undefined} wide={pics.length > 3} onPeek={onPeek}
      foot={pics.length > 0 && (
        <>
          <div className="dsx-marked" aria-live="polite">
            {card ? <><strong>{card.label}</strong><Lines lines={optionLines(s, q, card)} />{card.disabled && <p className="dsx-warn">{card.disabled}</p>}</> : <p>{touch ? 'Tap' : 'Click'} a card to read it.</p>}
          </div>
          <div className="dsx-foot-buttons">
            <button ref={go} type="button" className="dsx-btn is-primary" disabled={!card || Boolean(card.disabled)} onClick={() => card && onPick(card.id)}>{card ? `${verbFor(s, q)} ${card.contract ? 'this contract' : card.label}` : `${verbFor(s, q)} …`}</button>
            {words.map((o) => <button key={o.id} type="button" className="dsx-btn" disabled={Boolean(o.disabled)} onClick={() => onPick(o.id)}>{o.label}</button>)}
          </div>
        </>
      )}
    >
      {q.text && !plain && <p className="dsx-lead">{q.text}</p>}
      {fight && <FightInfo s={s} me={me} />}
      {pics.length > 0 ? (
        <div className="dsx-pics">
          {pics.map((o) => (
            <button key={o.id} type="button" className={o.contract ? 'is-contract' : ''} aria-pressed={o.id === marked} aria-label={o.label} data-off={Boolean(o.disabled) || undefined} onClick={() => setMarked(o.id)}>
              <img src={pictureOf(o)!} alt="" />
              <span>{o.label}</span>
            </button>
          ))}
        </div>
      ) : <Choices options={words} onPick={onPick} keys={!touch} />}
    </Win>
  );
};

// ---- The fight ----------------------------------------------------------------------
const pictureName = (icon: BattleIcon): string => (icon === 'wild' ? 'the wild picture' : `a ${small(BATTLE_ICON_NAMES[icon])}`);
/** What the picture on a prize card is good for, with what this player has already. */
export function pairText(s: AnyState, me: Seat | null, conflict: string): string {
  const { icon } = CONFLICTS[conflict]!;
  if (icon === 'wild') return 'The winner keeps the card. Its wild picture makes a pair with any other card at the end of the match: 1 point.';
  const mine = me != null && pairFor(s, me, conflict);
  return `The winner keeps the card. It shows ${pictureName(icon)}, and two cards with the same picture give 1 point.${mine ? ' You have one already, so this would be a pair.' : ''}`;
}

export function prizes(s: AnyState, conflict: string): { place: string; text: string }[] {
  const c = CONFLICTS[conflict]!;
  const n = s.players.length;
  return [
    { place: '1st', text: prizeText(s, c.first) }, { place: '2nd', text: prizeText(s, c.second) },
    // With two or three players the third prize is only for a tie.
    ...(n > 2 ? [{ place: '3rd', text: `${prizeText(s, c.third)}${n === 3 ? ' (only after a tie for 2nd)' : ''}` }] : []),
  ];
}

/** This round's prize card in words, and who has how much strength. */
export const FightInfo: React.FC<{ s: AnyState; me: Seat | null; onCard?: () => void; more?: boolean }> = ({ s, me, onCard, more }) => {
  if (!s.conflict) return <p className="dsx-note">The next prize card comes with the next round.</p>;
  const c = CONFLICTS[s.conflict]!;
  const list = seatOrder(s).filter((x) => !isCommander(s, x)).map((seat) => ({ p: playerAt(s, seat), n: strengthOf(s, seat) })).sort((a, b) => b.n - a.n);
  const hasPair = me != null && Boolean(pairFor(s, me, c.id));
  const picture = <img src={conflictImg(c.id)} alt={c.name} />;
  return (
    <div className="dsx-fight">
      {onCard ? <button type="button" className="dsx-fight-card" onClick={onCard} aria-label={`Look at ${c.name}`}>{picture}</button> : <div className="dsx-fight-card">{picture}</div>}
      <div className="dsx-fight-main">
        <ul className="dsx-prizes">{prizes(s, c.id).map((x) => <li key={x.place}><b>{x.place}</b> {x.text}</li>)}</ul>
        {hasPair && <p className="dsx-pair-note"><b>Pair:</b> you already have a {small(BATTLE_ICON_NAMES[c.icon])} card (+1 point if you win).</p>}
        <ol className="dsx-strengths">
          {list.map(({ p, n }) => (
            <li key={p.seat} style={{ ['--seat' as string]: colorOf(s.mode, p.seat) }}>
              <span>{p.seat === me ? 'You' : tileName(s, p.seat)}</span>
              <small>{[p.troops && plural(p.troops, 'troop'), p.worms && plural(p.worms, 'sandworm'), n > 0 && p.swords && plural(p.swords, 'sword')].filter(Boolean).join(', ') || 'nobody there'}</small>
              <b>{n}</b>
            </li>
          ))}
        </ol>
      </div>
      {more && (
        <div className="dsx-fight-more">
          <p>A troop counts 2, a sandworm 3 and a sword 1. Swords only count with a troop or a sandworm in the fight. All of them are used up afterwards.</p>
          {!hasPair && <p>{pairText(s, me, c.id)}</p>}
          {c.at && s.shieldWall && <p>The Shield Wall still stands: no sandworms in this fight.</p>}
        </div>
      )}
    </div>
  );
};

// ---- Windows to read ----------------------------------------------------------------
/** The printed space, cut from the picture of the board. */
const SpacePicture: React.FC<{ mode: Mode; id: SpaceKey }> = ({ mode, id }) => {
  const { src, box: [l, t, r, b], size: [w, h] } = spacePicture(mode, id);
  const [bw, bh] = [r - l, b - t];
  return (
    <div className="dsx-crop" style={{ aspectRatio: `${bw} / ${bh}` }}>
      <img src={src} alt="" style={{ width: `${(w / bw) * 100}%`, height: `${(h / bh) * 100}%`, left: `${(-l / bw) * 100}%`, top: `${(-t / bh) * 100}%` }} />
    </div>
  );
};

export const LeaderText: React.FC<{ mode: Mode; id: LeaderId; flipped?: boolean }> = ({ mode, id, flipped }) => {
  const { LEADERS } = book(mode);
  const l = flipped ? { ...LEADERS[id], ...REVEREND_MOTHER } : LEADERS[id];
  return <><p><b>{l.abilityName}:</b> {l.ability}</p><p><b>With the card Signet Ring:</b> {l.signetText}</p></>;
};

const SpaceWindow: React.FC<{ s: AnyState; me: Seat | null; id: SpaceKey; onClose: () => void; actions?: React.ReactNode }> = ({ s, me, id, onClose, actions }) => {
  const x = spaceFacts(s, id);
  const names = (list: Seat[]) => list.map((seat) => who(s, seat, me)).join(', ');
  const spies = x.posts.flatMap((p) => p.seats);
  return (
    <Win title={x.name} onClose={onClose} foot={actions}>
      <SpacePicture mode={s.mode} id={id} />
      <p className="dsx-gives">{x.text}{x.faction && ` You also gain 1 Influence with the ${x.faction}.`}</p>
      <ul className="dsx-facts">
        <li><b>It costs</b> {x.price || 'nothing'}</li>
        {x.need && <li><b>You need</b> {x.need}</li>}
        <li><b>Symbol</b> {x.symbol}</li>
        {x.fight && <li><b>Crossed swords</b> {me != null && isCommander(s, me) ? 'The Ally you help may send the new troops and up to 2 from the garrison into the fight.' : 'Your new troops and up to 2 from your garrison may go into the fight.'}</li>}
        {x.bonus != null && x.bonus > 0 && <li><b>Lying here</b> {x.bonus} spice from earlier rounds</li>}
        {x.holder !== undefined && <li><b>In whose hands</b> {x.holder == null ? 'Nobody’s yet' : `${who(s, x.holder, me)}. ${x.holder === me ? 'You gain' : 'They gain'} something whenever an Agent comes here.`}</li>}
        {x.here.length > 0 && <li><b>Agents here</b> {names(x.here)}</li>}
        {spies.length > 0 && <li><b>Spies next to it</b> {names(spies)}</li>}
      </ul>
    </Win>
  );
};

const plainObjName = (name: string) => name.replace(/\s*\([^)]*P\)$/, '');
const PlayerWindow: React.FC<{ s: AnyState; me: Seat | null; seat: Seat; onClose: () => void; onInspect: (i: Inspect) => void }> = ({ s, me, seat, onClose, onInspect }) => {
  const p = playerAt(s, seat);
  const leader = book(s.mode).LEADERS[p.leader];
  const commander = isCommander(s, seat);
  const picture = (i: Inspect, src: string, name: string, className = '') => <button type="button" onClick={() => onInspect(i)} aria-label={`Look at ${plainObjName(name)}`}><img className={className} src={src} alt="" /></button>;
  return (
    <Win title={seat === me ? `${p.name} (you)` : p.name} kicker={'team' in p ? `${leader.name}, ${TEAM_NAMES[p.team]}` : leader.name} wide onClose={onClose}>
      <div className="dsx-player">
        {picture({ kind: 'leader', id: p.leader }, leaderImg(p.leader, p.reverendMother), leader.name)}
        <div>
          <ul className="dsx-facts">
            <li><b>Points</b> {p.vp}</li>
            <li><b>Has</b> {p.solari} Solari, {p.spice} spice, {p.water} water</li>
            <li><b>Agents</b> {p.revealed ? 'has revealed, done for this round' : `${agentsLeft(s, seat)} left this round`}</li>
            {commander ? <li><b>Commander</b> has no troops. Every turn helps one of the two Allies.</li>
              : <li><b>Troops</b> {p.garrison} in the garrison, {p.troops} in the fight{p.worms ? `, ${plural(p.worms, 'sandworm')}` : ''}, {p.supply} not recruited yet</li>}
            {!commander && <li><b>Strength in the fight</b> {strengthOf(s, seat)}</li>}
            <li><b>Influence</b> {tracksOf(s, seat).map((t) => `${t.name} ${t.level}${t.alliance ? ' (Alliance)' : ''}`).join(', ')}{commander ? '. On the four big tracks a Commander counts the better one of both Allies.' : ''}</li>
            {(p.council || hasHooks(s, seat)) && <li><b>Also has</b> {[p.council && 'a High Council seat (2 persuasion more in every reveal)', hasHooks(s, seat) && 'Maker Hooks (can summon sandworms)'].filter(Boolean).join(', ')}</li>}
            <li><b>Cards</b> {p.hand.length} in hand, {p.deck.length} to draw, {p.discard.length} discarded{p.intrigues.length ? `, ${plural(p.intrigues.length, 'Intrigue card')}` : ''}</li>
            <li><b>Spies left</b> {p.spies}</li>
            {p.leader === 'jessica' && !p.reverendMother && <li><b>Memories</b> {p.memories}</li>}
          </ul>
        </div>
      </div>
      <LeaderText mode={s.mode} id={p.leader} flipped={p.reverendMother} />
      {p.won.length > 0 && (
        <>
          <h3>Picture cards<small>Two with the same picture give 1 point</small></h3>
          <div className="dsx-row">
            {p.won.map((w, i) => (
              <figure key={`${w.id}${i}`} className={w.faceUp ? '' : 'is-done'}>
                {picture(OBJECTIVES[w.id] ? { kind: 'objective', id: w.id } : { kind: 'conflict', id: w.id }, OBJECTIVES[w.id] ? objectiveImg(w.id) : conflictImg(w.id), wonName(w))}
                <figcaption>{w.faceUp ? BATTLE_ICON_NAMES[w.icon] : 'Has made a pair'}</figcaption>
              </figure>
            ))}
          </div>
        </>
      )}
      {p.contracts.length + p.completed.length > 0 && (
        <>
          <h3>Contracts</h3>
          <div className="dsx-row">
            {p.contracts.map((c) => <React.Fragment key={c.uid}>{picture({ kind: 'contract', id: c.id }, contractImg(c.id), CONTRACTS[c.id]!.name, 'is-contract')}</React.Fragment>)}
            {p.completed.map((c) => <figure key={c.uid} className="is-done"><img className="is-contract" src={contractImg(c.id)} alt={CONTRACTS[c.id]!.name} /><figcaption>Done</figcaption></figure>)}
          </div>
        </>
      )}
      {p.play.length > 0 && (
        <>
          <h3>Played this round</h3>
          <div className="dsx-row">{p.play.map((c) => <React.Fragment key={c.uid}>{picture({ kind: 'card', id: c.id }, cardImg(c.id), CARDS[c.id]!.name)}</React.Fragment>)}</div>
        </>
      )}
    </Win>
  );
};

export const InspectWindow: React.FC<{ s: AnyState; me: Seat | null; target: Inspect; onClose: () => void; onInspect: (i: Inspect) => void; actions?: React.ReactNode }> = ({ s, me, target, onClose, onInspect, actions }) => {
  if (target.kind === 'rules') return <RulesWindow mode={s.mode} onClose={onClose} />;
  if (target.kind === 'fight') return <Win title={s.conflict ? CONFLICTS[s.conflict]!.name : 'The fight'} kicker="The fight of this round" onClose={onClose}><FightInfo s={s} me={me} more /></Win>;
  if (target.kind === 'space') return <SpaceWindow s={s} me={me} id={target.id} onClose={onClose} actions={actions} />;
  if (target.kind === 'player') return <PlayerWindow s={s} me={me} seat={target.seat} onClose={onClose} onInspect={onInspect} />;
  const { kind, id } = target;
  const texts = book(s.mode);
  const [name, src] = kind === 'card' ? [CARDS[id]!.name, cardImg(id)] : kind === 'intrigue' ? [INTRIGUES[id]!.name, intrigueImg(id)] : kind === 'contract' ? [CONTRACTS[id]!.name, contractImg(id)]
    : kind === 'conflict' ? [CONFLICTS[id]!.name, conflictImg(id)] : kind === 'objective' ? [plainObjName(OBJECTIVES[id]!.name), objectiveImg(id)] : [texts.LEADERS[id as LeaderId].name, leaderImg(id as LeaderId)];
  const kicker = { card: CARDS[id]?.cost ? `Costs ${CARDS[id].cost} persuasion` : 'Card', intrigue: 'Intrigue card', contract: 'Contract', conflict: 'Prize card', objective: 'Picture card', leader: 'Leader' }[kind];
  return (
    <Win title={name} kicker={kicker} onClose={onClose} foot={actions}>
      <div className={`dsx-inspect ${kind === 'leader' || kind === 'contract' ? 'is-stacked' : ''}`}>
        <img src={src} alt="" />
        <div>
          {kind === 'card' && <Lines lines={texts.cardLines(id)} />}
          {kind === 'intrigue' && <><Lines lines={texts.intrigueLines(id)} /><p className="dsx-note">Nobody else sees it. It is used once.</p></>}
          {kind === 'contract' && <p>{texts.contractText(id)}</p>}
          {kind === 'conflict' && <>{prizes(s, id).map((x) => <p key={x.place}><b>{x.place}:</b> {x.text}.</p>)}<p>{pairText(s, me, id)}</p>{CONFLICTS[id]!.at && <p>No sandworms in this fight while the Shield Wall stands.</p>}</>}
          {kind === 'objective' && <p>It shows {pictureName(OBJECTIVES[id]!.icon)}. Win a prize card with the same picture, and the pair gives 1 point.</p>}
          {kind === 'leader' && <LeaderText mode={s.mode} id={id as LeaderId} />}
        </div>
      </div>
    </Win>
  );
};

// ---- Rules --------------------------------------------------------------------------
const Rule: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => <><h3>{title}</h3>{children}</>;

export const RulesWindow: React.FC<{ mode: Mode; onClose: () => void }> = ({ mode, onClose }) => {
  const teams = mode === 'six';
  return (
    <Win title="All the rules" kicker={teams ? 'Six players, two teams' : '2 to 4 players'} onClose={onClose} wide>
      <div className="dsx-rules">
        <Rule title="The goal">
          {teams
            ? <p>The match ends after a round in which any player has 10 points, or after nine rounds. Each team adds up the points of its three players, and the higher sum wins. After a tie the team with more spice wins, then more Solari, water and troops in the garrison.</p>
            : <p>The match ends after a round in which somebody has 10 points, or after ten rounds. The most points win. After a tie the one with more spice wins, then more Solari, water and troops in the garrison, and at last whoever revealed latest.</p>}
        </Rule>
        {teams && (
          <Rule title="Commanders and Allies">
            <p>Muad’Dib and Shaddam are Commanders. Each has two Allies, and the turns go back and forth between the teams. A Commander has no troops and stands on none of the four big tracks. Each of their turns is for one Ally: that Ally gets the troops, the Influence with its bonus, and the swords, and decides how many troops go into the fight.</p>
            <p>The arrow on a Commander’s Agent says which Ally it helps. The Swordmaster can help either one. For a reveal the Commander chooses.</p>
          </Rule>
        )}
        <Rule title="A round">
          <p>A new prize card is turned up, and everybody draws five cards. Then the players take turns. In your turn you either send one Agent, or you reveal the rest of your hand, and then you are done for this round. When everybody has revealed, the fight is decided, spice grows on the desert spaces nobody visited, the Agents come home, and the next player starts.</p>
        </Rule>
        <Rule title="Sending an Agent">
          <p>Play a card and go to a space with a symbol that is on the left edge of the card. Only one Agent fits on a space. Pay what the space costs, then take what the card and the space give, in any order. After your last Agent there is only the reveal left.</p>
        </Rule>
        <Rule title="Persuasion and cards">
          <p>When you reveal, the lower part of your cards counts. The blue numbers are persuasion: buy cards from the market with it. What is left over is lost. New cards go to your discard pile. When your deck is empty the discard pile is shuffled, and you draw them. A High Council seat gives 2 persuasion more in every reveal.</p>
          <p>Discarding a card puts it on your discard pile. Trashing removes it from the match: good for weak cards, because you draw the better ones more often.</p>
        </Rule>
        <Rule title="The fight">
          <p>Spaces with crossed swords let you send the troops you recruit there and up to two from your garrison. A troop counts 2, a sandworm 3, a sword 1. Swords only count when you have a troop or a sandworm in the fight. Everything you sent is used up afterwards. After a tie nobody gets the better prize: a tie for first place gives everybody in it the second prize, a tie for second place the third.</p>
          <p>Sandworms need Maker Hooks. They double what you win, but not the control of a place. While the Shield Wall stands, they stay out of the fights for Arrakeen, Spice Refinery and Imperial Basin.{!teams && ' With three players the third prize is only for such a tie.'}</p>
          {teams && <p>A Commander can play Combat cards for an Ally who has troops in the fight. If two of the same team tie, one may leave the better prize to the other.</p>}
        </Rule>
        <Rule title="Pictures">
          <p>Everybody {teams && 'except the Commanders '}starts with a picture card: a mouse or a knife{!teams && ', or a flyer with three players'}. The winner of a fight keeps the prize card. Two cards with the same picture are a pair and give 1 point, once.</p>
        </Rule>
        <Rule title="Influence">
          {teams
            ? <>
              <p>A visit to a Faction moves you one step up its track. On the second step you gain 1 point, and you lose it again if you fall back. The fourth step gives a bonus, and whoever gets there first takes the Alliance: 1 more point, until somebody climbs higher.</p>
              <p>The Emperor symbol stands for the Great Houses, and the Fremen symbol for the Fringe Worlds. Shaddam may use his own Emperor track instead, Muad’Dib his own Fremen track: the whole team gains the reward on the first and third step, the Commander gains a point on the second and the Alliance on the fourth. Where a space asks for Influence, a Commander counts the better one of both Allies.</p>
            </>
            : <p>A visit to a Faction moves you one step up its track. On the second step you gain 1 point, and you lose it again if you fall back. The fourth step gives a bonus ({FACTIONS.map((f) => `${FACTION_NAMES[f]}: ${small(FOUR_BONUS[f].text)}`).join('; ')}). Whoever gets there first takes the Alliance: 1 more point, until somebody climbs higher.</p>}
        </Rule>
        <Rule title="Spies">
          <p>A Spy stands on a round post between spaces. Take one back that stands next to a space to go in although somebody is there, or to draw a card after your Agent has gone there. Cards with the Spy symbol go to any space next to one of your Spies.</p>
        </Rule>
        <Rule title="Swordmaster">
          {teams
            ? <p>It costs 8 Solari, or 6 as soon as anybody has one. You send it only once in the whole match, but it adds 2 swords to each of your reveals.</p>
            : <p>It is a third Agent for the rest of the match, from this round on. It costs 8 Solari, or 6 as soon as anybody has one.</p>}
        </Rule>
        <Rule title="Intrigue cards">
          <p>They are secret and are used once. Play a Plot card in your own turn, a Combat card in the fight when you have troops there, and an Endgame card after the last round.</p>
        </Rule>
        <Rule title="Contracts">
          <p>A contract is a small task: do what it says in a later turn, and you get its reward. {teams ? 'If none are left, you gain 2 Solari instead.' : 'In a match without contracts their symbol gives 2 Solari.'}</p>
        </Rule>
        {teams && (
          <Rule title="Only on this board">
            <p><b>Reinforce:</b> three troops, shared out between the Allies of your team, who may send them into the fight at once. <b>Trade:</b> you and one of your team may give each other any amount of one thing.</p>
            <p>Only Shaddam’s team can buy from the Throne Row. Maker Hooks are only for Muad’Dib’s team: when one Ally takes them, the other one has them too.</p>
          </Rule>
        )}
      </div>
    </Win>
  );
};
