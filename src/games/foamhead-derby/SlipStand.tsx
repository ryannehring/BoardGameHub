import React from 'react';
import { Info, Newspaper, TrendingDown, TrendingUp } from 'lucide-react';
import { mascotArt } from './assets';
import type { Cheer, CheerCounts } from './cheers';
import { HOUSE_DECK, LONG_SHOTS, MASCOTS, MASCOT_IDS, SLIP_LOSS, cardTitle, openingOdds, rumorSpec, rumorText } from './data';
import { stakes } from './engine';
import { PlayerDot, SlipPic, SlipTicket, money, slipTitle } from './pieces';
import type { DerbyState, MascotId, MoveKind, RaceCard, Rumor, Slip } from './types';

const CHIP_TEXT: Partial<Record<MoveKind, (steps: number) => string>> = {
  run: (n) => `${n}`, shove: (n) => `${n}!`, slip: () => 'trip', spin: () => 'dizzy',
};

/** A mascot's known cards as small chips: its runs, best first, then the trouble. This race's extra card stands out. */
export const FormChips: React.FC<{ id: MascotId; news?: readonly Rumor[]; used?: readonly RaceCard[] }> = ({ id, news = [], used = [] }) => {
  const gone = used.filter((c) => c.who === id && !c.by);
  const cards = [
    ...HOUSE_DECK[id].map(([move, steps]) => ({ move, steps, extra: false })),
    ...news.filter((r) => r.mascot === id).map((r) => ({ move: rumorSpec(r)[0], steps: rumorSpec(r)[1], extra: true })),
  ].sort((a, b) => b.steps - a.steps);
  return (
    <span className="fd-form" aria-label={`${MASCOTS[id].name}'s cards`}>
      {cards.map((c, i) => {
        const at = gone.findIndex((g) => g.move === c.move && g.steps === c.steps);
        if (at >= 0) gone.splice(at, 1);
        return <i key={i} data-kind={c.move} data-extra={c.extra || undefined} data-gone={at >= 0 || undefined}>{CHIP_TEXT[c.move]!(c.steps)}</i>;
      })}
    </span>
  );
};

/** What the chips mean. */
export const ChipLegend: React.FC = () => (
  <p className="fd-legend">
    <span><i>4</i> runs 4 spaces</span>
    <span><i data-kind="shove">2!</i> runs 2, knocks others over</span>
    <span><i data-kind="slip">trip</i> falls over</span>
    <span><i data-kind="spin">dizzy</i> runs the wrong way</span>
  </p>
);

/** One rumor, and the extra card it puts in the deck. */
export const RumorLine: React.FC<{ rumor: Rumor }> = ({ rumor }) => (
  <p className="fd-rumor" data-good={rumor.good || undefined}>
    <Newspaper size={17} aria-hidden="true" />
    <span>{rumorText(rumor)} <b>Extra {cardTitle({ move: rumorSpec(rumor)[0], steps: rumorSpec(rumor)[1] })} card!</b></span>
  </p>
);

/** The chance of winning, from the cards everybody knows about, and whether the news moved it. */
export const Chance: React.FC<{ state: Pick<DerbyState, 'news'>; id: MascotId }> = ({ state, id }) => {
  const percent = openingOdds(state.news)[id];
  const rumor = state.news.find((r) => r.mascot === id);
  if (percent === undefined) return null;
  return (
    <span className="fd-odd" data-news={rumor ? (rumor.good ? 'good' : 'bad') : undefined}>
      <b>{percent}%</b> to win{rumor && (rumor.good ? <TrendingUp aria-label="Good news" /> : <TrendingDown aria-label="Bad news" />)}
    </span>
  );
};

/** A mascot that hops when somebody cheers for it. */
export const Fan: React.FC<{ id: MascotId; cheered?: CheerCounts }> = ({ id, cheered }) => (
  <img key={cheered?.[id] ?? 0} src={mascotArt(id, cheered?.[id] ? 'cheer' : 'stand')} alt="" data-hop={cheered?.[id] ? '' : undefined} />
);

const backersOf = (state: DerbyState, id: MascotId) =>
  state.players.flatMap((p) => p.slips.filter((s) => s.mascot === id).map((s) => ({ p, s })));

export interface SlipStandProps {
  state: DerbyState;
  /** Null on screens that only watch. */
  onTake: ((slip: Slip) => void) | null;
  /** The slip this player is about to take. */
  picked?: string | null;
  onInspect: (id: MascotId) => void;
  /** Slips this player holds are marked. */
  meId?: string | null;
  cheers?: readonly Cheer[];
  cheered?: CheerCounts;
}

/**
 * The slips on a phone or tablet: all four mascots at a glance, in rows that never move. The row takes the slip, the
 * picture makes its mascot hop, and the "i" tells more about it. `wide`: two rows side by side, and room to explain the chips.
 */
export const BetRows: React.FC<SlipStandProps & { wide?: boolean; onCheer?: (id: MascotId) => void }> = ({ state, onTake, picked, onInspect, wide, onCheer, cheered }) => {
  const times = stakes(state);
  const take = (slip: Slip) => onTake && (
    <button type="button" className="fd-take" aria-pressed={slip.id === picked} onClick={() => onTake(slip)}
      aria-label={`Choose ${slipTitle(slip)}, pays ${money(slip.first * times)}${slip.second ? `, or ${money(slip.second * times)} for second place` : ''}`} />
  );
  return (
    <div className="fd-rows" data-live={onTake ? '' : undefined} data-wide={wide || undefined}>
      <p>1st and 2nd pay you. Anything else costs {money(SLIP_LOSS * times)}.</p>
      {wide && <ChipLegend />}
      {MASCOT_IDS.map((id) => {
        const [top] = state.slips[id];
        const { name, color } = MASCOTS[id];
        return (
          <section key={id} className="fd-row" data-picked={(top && top.id === picked) || undefined} style={{ '--slip': color } as React.CSSProperties} aria-label={name}>
            {top && take(top)}
            <button type="button" className="fd-row-pic" disabled={!onCheer} onClick={() => onCheer?.(id)} aria-label={`Cheer for ${name}`}><Fan id={id} cheered={cheered} /></button>
            <div className="fd-row-name">
              <h3>{name}</h3>
              <button type="button" className="fd-info" onClick={() => onInspect(id)} aria-label={`About ${name}`}><Info size={17} /></button>
              <span>{backersOf(state, id).map(({ p, s }) => <PlayerDot key={s.id} player={p} />)}</span>
            </div>
            <Chance state={state} id={id} />
            <FormChips id={id} news={state.news} />
            <div className="fd-row-slip">{top ? <><span><i>1st</i> <b>{money(top.first * times)}</b></span><span><i>2nd</i> <b>{money(top.second * times)}</b></span></> : <em>All taken</em>}</div>
          </section>
        );
      })}
      {state.longShots.length > 0 && <h3>Long shots <small>Bet on what happens, whoever wins</small></h3>}
      {state.longShots.map((slip) => {
        const { name, when, chance } = LONG_SHOTS[slip.longShot!];
        return (
          <section key={slip.id} className="fd-row is-shot" data-picked={slip.id === picked || undefined} aria-label={name}>
            {take(slip)}
            <SlipPic slip={slip} />
            <div className="fd-row-name"><h3>{name}</h3><span className="fd-odd"><b>{chance}%</b></span></div>
            <p>If {when}</p>
            <div className="fd-row-slip"><b>{money(slip.first * times)}</b></div>
          </section>
        );
      })}
    </div>
  );
};

/** Every slip on sale. The best one left on each mascot is on top; the rest wait underneath. */
export const SlipStand: React.FC<SlipStandProps> = ({ state, onTake, picked, onInspect, meId, cheers = [], cheered }) => {
  const times = stakes(state);
  const ticket = (slip: Slip, extra?: React.ReactNode) => (
    onTake ? (
      <button type="button" className="fd-take" aria-pressed={slip.id === picked} onClick={() => onTake(slip)} aria-label={`Choose ${slipTitle(slip)}, pays ${money(slip.first * times)}`}>
        <SlipTicket slip={slip} times={times} plain={Boolean(slip.mascot)}>{extra}</SlipTicket>
        <span className="fd-cue" aria-hidden="true">{slip.id === picked ? 'Chosen' : 'Choose'}</span>
      </button>
    ) : <SlipTicket slip={slip} times={times} plain={Boolean(slip.mascot)} brief>{extra}</SlipTicket>
  );
  return (
    <div className="fd-stand">
      <ChipLegend />
      <div className="fd-booths">
        {MASCOT_IDS.map((id) => {
          const [top, ...rest] = state.slips[id];
          const rumor = state.news.find((r) => r.mascot === id);
          return (
            <section key={id} className="fd-booth" style={{ '--slip': MASCOTS[id].color } as React.CSSProperties} aria-label={MASCOTS[id].name}>
              <header>
                <Fan id={id} cheered={cheered} />
                <div>
                  <h3>{MASCOTS[id].name}</h3>
                  <p>{MASCOTS[id].form}</p>
                  <Chance state={state} id={id} />
                </div>
                <button type="button" className="fd-info" onClick={() => onInspect(id)} aria-label={`About ${MASCOTS[id].name}`}><Info size={18} /></button>
              </header>
              <FormChips id={id} news={state.news} />
              {rumor && <RumorLine rumor={rumor} />}
              <div className="fd-stack">
                {top ? ticket(top, rest.length > 0 && <small>{onTake ? 'The next ones pay' : 'Then'} {rest.map((s) => money(s.first * times)).join(', ')}</small>) : <p className="fd-soldout">All slips taken</p>}
              </div>
              <footer aria-label="Backers">
                {cheers.filter((c) => c.mascot === id).slice(-1).map((c) => <em key={c.id} data-gone={c.gone || undefined} style={{ color: c.color }}>{c.name}: Go {MASCOTS[id].name}!{c.count > 1 && ` ×${c.count}`}</em>)}
                {backersOf(state, id).map(({ p, s }) => (
                  <span key={s.id} data-me={p.id === meId || undefined}><PlayerDot player={p} /> {money(s.first * times)}</span>
                ))}
              </footer>
            </section>
          );
        })}
      </div>
      <section className="fd-shots" aria-label="Long shots">
        <h3>Long shots <small>Bet on what happens, whoever wins</small></h3>
        {state.longShots.map((slip) => <div key={slip.id}>{ticket(slip, <small>{LONG_SHOTS[slip.longShot!].chance}% chance</small>)}</div>)}
        {!state.longShots.length && <p className="fd-soldout">All long shots taken</p>}
      </section>
    </div>
  );
};
