import React, { useEffect } from 'react';
import { Crown, Moon, Skull } from 'lucide-react';
import { readingMs } from '../../../hub/autoCloseCutscenes';
import { CombatCutsceneModal } from '../../../hub/CombatCutsceneShell';
import { useSteps } from '../../../hub/useSteps';
import { FACTION_CARDS } from '../data';
import { inRegion, playerOf, theRegion } from '../rules';
import { capital, choosingOrder, type Words } from '../tell';
import type { BidReport, ClashReport, ClashReportSide, OkcState } from '../types';
import { CardPic, colorOf } from './OkcBits';

interface SceneProps {
  state: OkcState;
  words: Words;
  peeking: boolean;
  onPeek: () => void;
  onOff: () => void;
  onClose: () => void;
  /** The result is out: the table behind may show it too. */
  onTold: () => void;
}

const PLACES = ['1st', '2nd', '3rd', '4th'];

const bidTitle = (report: BidReport, words: Words) =>
  report.sealedBy ? `${words.name(report.sealedBy)} used the Royal Seal` : 'The bids are turned over';
const bidSubtitle = (report: BidReport, words: Words) => choosingOrder(report, words);

/** Everybody's bid is turned over at the same moment, and then it is clear who chooses first. */
export const BidScene: React.FC<SceneProps & { report: BidReport }> = ({ report, state, words, peeking, onPeek, onOff, onClose, onTold }) => {
  const sealed = report.sealedBy;
  const [at] = useSteps('okc.bids', `${state.seed} ${report.id}`, [{ ms: sealed ? 900 : 1500 }, { ms: 1900 }, { ms: 0 }]);
  const told = at === 2;
  useEffect(() => { if (told) onTold(); }, [told, report.id]);
  const seats = state.players.filter((p) => report.bids.some((b) => b.playerId === p.id));
  return (
    <CombatCutsceneModal
      kicker={`Year ${report.round}, spring`} title={bidTitle(report, words)} subtitle={bidSubtitle(report, words)}
      accentColor="#e8c170" className="okc-scene" rolling={!told} peekBoard={peeking} onTogglePeek={onPeek} onDisableCutscenes={onOff} onClose={onClose}
    >
      {sealed && (
        <p className="okc-seal-banner" role="status">
          Royal Seal: all bids except {words.whose(sealed)} count 0.
        </p>
      )}
      <ul className="okc-turning" data-up={at > 0 || Boolean(sealed) || undefined}>
        {seats.map((p) => {
          const rank = report.bids.findIndex((b) => b.playerId === p.id);
          const bid = report.bids[rank];
          const zeroed = Boolean(sealed && at >= 1 && p.id !== sealed);
          return (
            <li key={p.id} style={colorOf(p.faction)} data-first={(told && rank === 0) || undefined} data-sealed-out={zeroed || undefined}>
              <strong>{words.name(p.id)}</strong>
              <span className="okc-flip"><CardPic card={{ defId: bid.cardDefId }} hidden /><CardPic card={{ defId: bid.cardDefId }} /></span>
              <b>{told ? <>{bid.strength} <small>{PLACES[rank]}</small></> : zeroed ? '0' : ' '}</b>
              {told && bid.note && <small>{bid.note}</small>}
            </li>
          );
        })}
      </ul>
    </CombatCutsceneModal>
  );
};

/** Card by card and bonus by bonus: what adds up to the strength of one side. */
const partsOf = (side: ClashReportSide) => [
  ...side.cards.filter((c) => !c.killedBy).map((c) => ({ label: FACTION_CARDS[c.defId].title, amount: c.strength })),
  ...side.bonuses,
];
const COUNT_MS = 850;

type Beat = { kind: 'cards' | 'night' | 'count' | 'drum' | 'end'; ms: number; side?: number; part?: number; line?: number };
function beatsOf(report: ClashReport): Beat[] {
  return [
    { kind: 'cards', ms: 1700 },
    ...report.night.map((line, i): Beat => ({ kind: 'night', line: i, ms: Math.min(4600, readingMs(line)) })),
    ...report.sides.flatMap((side, i) => partsOf(side).map((_, part): Beat => ({ kind: 'count', side: i, part, ms: COUNT_MS }))),
    { kind: 'drum', ms: 1100 },
    { kind: 'end', ms: 0 },
  ];
}
/** Wait as long as CombatCutsceneModal holds the scene after reveal, so computers do not jump ahead. */
export function bidSceneMs(report: BidReport, state: OkcState, words: Words): number {
  const beats = (report.sealedBy ? 900 : 1500) + 1900;
  const text = [
    bidTitle(report, words),
    bidSubtitle(report, words),
    report.sealedBy ? `Royal Seal: all bids except ${words.whose(report.sealedBy)} count 0.` : '',
    ...report.bids.map((b, i) => `${words.name(b.playerId)} ${b.strength} ${PLACES[i]} ${b.note ?? ''}`),
  ].join(' ');
  return beats + Math.max(report.sealedBy ? 3700 : 3100, readingMs(text)) + 300;
}
export function clashSceneMs(report: ClashReport, state: OkcState, words: Words): number {
  const beats = beatsOf(report).reduce((sum, b) => sum + b.ms, 0);
  const text = [
    capital(theRegion(report.region)),
    report.tieRound ? ': the new cards' : '',
    endText(report, state, words),
    ...report.sides.map((s) => [
      words.name(s.playerId),
      report.winnerId === s.playerId ? 'You win! Winner' : '',
      s.cards.length === 0 ? 'No card' : '',
      ...partsOf(s).map((p) => `${p.amount} (${p.label})`),
      s.halvedBy ? `, half of it: ${s.halvedBy}` : '',
      partsOf(s).length === 0 ? 'Nothing is left.' : '',
      String(s.total),
    ].join(' ')),
    report.onlyStrength ? 'Cracked Sundial: no day and no night here. Only the strength counts.' : '',
    ...report.night.map((line) => words.read(line)),
  ].join(' ');
  return beats + Math.max(3500, readingMs(text)) + 300;
}

function endText(report: ClashReport, state: OkcState, words: Words): string {
  const totals = report.sides.map((s) => s.total);
  if (report.outcome === 'nobody') return `Nobody has any strength ${inRegion(report.region)}, so nobody wins there.`;
  if (report.outcome === 'tie') {
    const best = report.lowestWins ? Math.min(...totals.filter((n) => n > 0)) : Math.max(...totals);
    const open = state.phase === 'summer_clash_tiebreak' && state.clashReport?.id === report.id;
    return `A tie at ${best}! ${open ? 'The tied players may add one more hand card, and then only the new cards count.' : 'Nobody has a card to add, so nobody wins here.'}`;
  }
  const winner = words.name(report.winnerId!);
  const mine = report.sides.find((s) => s.playerId === report.winnerId)!.total;
  const others = totals.filter((_, i) => report.sides[i].playerId !== report.winnerId);
  const score = others.length === 0 ? '. Nobody else is there' : others.length === 1 ? `, ${mine} to ${others[0]}` : ` with ${mine}`;
  return `${winner} ${winner === 'You' ? 'win' : 'wins'} ${theRegion(report.region)}${score}.${report.lowestWins ? ' The lowest strength wins here!' : ''} ${winner === 'You' ? 'Now you take one of its two places.' : ''}`.trim();
}

/** One battle, told from the turned cards to the winner. */
export const ClashScene: React.FC<SceneProps & { report: ClashReport }> = ({ report, state, words, peeking, onPeek, onOff, onClose, onTold }) => {
  const beats = beatsOf(report);
  const [at] = useSteps('okc.clash', `${state.seed} ${report.id}`, beats);
  const beat = beats[at];
  const told = beat.kind === 'end';
  useEffect(() => { if (told) onTold(); }, [told, report.id]);
  const nights = beats.filter((b) => b.kind === 'night').length;
  /** The night is over: everybody can see who is dead. */
  const dawn = at >= nights;
  const lines = report.night.slice(0, Math.max(0, Math.min(at, nights)));
  return (
    <CombatCutsceneModal
      kicker={`Battle ${report.battle} of 3`} title={`${capital(theRegion(report.region))}${report.tieRound ? ': the new cards' : ''}`} subtitle={endText(report, state, words)}
      accentColor="#e8c170" className="okc-scene" rolling={!told} peekBoard={peeking} onTogglePeek={onPeek} onDisableCutscenes={onOff} onClose={onClose}
    >
      <ul className="okc-fight">
        {report.sides.map((side, i) => {
          const parts = partsOf(side);
          const seen = parts.filter((_, part) => beats.findIndex((b) => b.kind === 'count' && b.side === i && b.part === part) <= at);
          const sum = seen.reduce((n, p) => n + p.amount, 0);
          const done = seen.length === parts.length && at > nights;
          return (
            <li key={side.playerId} style={colorOf(playerOf(state, side.playerId).faction)} data-won={(told && report.winnerId === side.playerId) || undefined} data-out={(told && report.winnerId !== side.playerId) || undefined}>
              <header>
                <strong>{words.name(side.playerId)}</strong>
                {told && report.winnerId === side.playerId && <span><Crown size={16} aria-hidden="true" /> {words.name(side.playerId) === 'You' ? 'You win!' : 'Winner'}</span>}
              </header>
              <div className="okc-fight-cards">
                {side.cards.map((c) => (
                  <span key={c.uid} data-dead={(c.killedBy && dawn && nights > 0) || undefined}>
                    <CardPic card={c} />
                    {c.killedBy && dawn && <i><Skull size={18} aria-label="Killed" /></i>}
                  </span>
                ))}
                {side.cards.length === 0 && <em>No card</em>}
              </div>
              <p>
                {seen.map((p, j) => <span key={j}>{j > 0 && ' + '}<b>{p.amount}</b> ({p.label})</span>)}
                {done && side.halvedBy && <span>, half of it: {side.halvedBy}</span>}
                {done && parts.length === 0 && <span>Nothing is left.</span>}
              </p>
              <b key={done ? side.total : sum} className="okc-total">{at > nights ? (done ? side.total : sum) : ''}</b>
            </li>
          );
        })}
      </ul>
      {(lines.length > 0 || report.onlyStrength) && (
        <ul className="okc-night" role="status">
          {report.onlyStrength && <li>Cracked Sundial: no day and no night here. Only the strength counts.</li>}
          {lines.map((line) => <li key={line}><Moon size={14} aria-hidden="true" /> {words.read(line)}</li>)}
        </ul>
      )}
    </CombatCutsceneModal>
  );
};
