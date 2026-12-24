import React, { useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { CoachTip, buzz, useFreshScreen, type FirstTimeTips } from '../../hub/partyCoach';
import { DERBY_ART, mascotArt } from './assets';
import { Betting, Fixing } from './BeforeRace';
import type { CheerCounts } from './cheers';
import { liveText } from './commentary';
import { FINISH, MASCOTS, MASCOT_IDS } from './data';
import { isFinal, settleSlip, stakes } from './engine';
import { FlipPad } from './FlipPad';
import { SlipTicket, money, signedMoney } from './pieces';
import type { Board, LineupBeat, RaceView } from './playback';
import { MyPayout } from './PayoutShow';
import { bringsHome, type PayoutView } from './payout';
import { isDecided } from './race';
import { DizzyStars, ORDINALS, rankOf, statusOf } from './RaceTrack';
import { Suspects } from './Suspects';
import { shotProgress, valueNow } from './tally';
import type { DerbyAction, DerbyPlayer, DerbyState, MascotId, Runners, Slip } from './types';

/** Where everyone is, for a phone whose owner is looking up at the TV. */
const WatchRow: React.FC<{ runners: Runners; mine: ReadonlySet<MascotId>; onInspect: (id: MascotId) => void }> = ({ runners, mine, onInspect }) => (
  <div className="fd-watch" aria-label="The race so far">
    {MASCOT_IDS.map((id) => {
      const r = runners[id];
      const rank = rankOf(runners, id);
      return (
        <button key={id} type="button" data-mine={mine.has(id) || undefined} onClick={() => onInspect(id)}
          style={{ '--slip': MASCOTS[id].color, '--at': `${(r.space / FINISH) * 100}%` } as React.CSSProperties}
          aria-label={`${MASCOTS[id].name}. ${statusOf(runners, id)}.`}>
          <span className="fd-watch-bar">
            <i />
            <span>
              <img src={mascotArt(id, r.place !== null ? 'cheer' : r.down ? 'fall' : 'stand')} alt="" data-back={r.backward || undefined} />
              {r.backward && !r.down && <DizzyStars />}
            </span>
          </span>
          <b>{rank ? ORDINALS[rank] : '–'}</b>
        </button>
      );
    })}
  </div>
);

/** One bet, and how it is doing, or what came of it. */
function betNote(slip: Slip, { runners, facts, flips }: Board, times: number): { text: string; good?: boolean } {
  if (slip.longShot) {
    const { state, text } = shotProgress(slip.longShot, runners, facts, flips);
    if (state === 'won') return { text: `${text} ${signedMoney(slip.first * times)}`, good: true };
    return { text: state === 'lost' ? `Missed. ${text}` : text };
  }
  const id = slip.mascot!;
  const r = runners[id];
  const rank = rankOf(runners, id);
  const pay = settleSlip(slip, rank === 1 ? id : null, rank === 2 ? id : null, [], times).amount;
  if (r.place !== null) return { text: `Finished ${ORDINALS[r.place]}: ${signedMoney(pay)}`, good: pay > 0 };
  if (isDecided(runners)) return { text: `${rank ? `Only ${ORDINALS[rank]}` : 'Never got going'}: ${signedMoney(pay)}` };
  if (rank === null) return { text: r.down ? 'On the ground at the start' : 'Still in the start box' };
  const level = MASCOT_IDS.filter((m) => m !== id && runners[m].place === null && runners[m].space === r.space);
  const trouble = r.down ? 'Down! ' : r.backward ? 'Dizzy! ' : '';
  if (level.length) return { text: `${trouble}${ORDINALS[rank]}, level with ${level.map((m) => MASCOTS[m].name).join(' and ')}`, good: rank <= 2 };
  return { text: `${trouble}${ORDINALS[rank]} now: ${signedMoney(pay)}`, good: pay > 0 };
}

/** My bets, and what they would bring if the race stopped right here, or did bring once it is over. */
const MyBets: React.FC<{ slips: readonly Slip[]; board: Board; times: number }> = ({ slips, board, times }) => {
  const total = valueNow(slips, board.runners, board.facts, board.flips, times);
  return (
    <section className="fd-myslips" aria-label="Your bets">
      <header>
        <h3>Your bets</h3>
        {total === 'close' ? <p>Too close to call</p> : total !== null && <p>{isDecided(board.runners) ? 'That makes' : 'If it ended now:'} <b data-good={total > 0 || undefined}>{signedMoney(total)}</b></p>}
      </header>
      {slips.map((slip) => {
        const note = betNote(slip, board, times);
        return <SlipTicket key={slip.id} slip={slip} times={times}><em data-good={note.good || undefined}>{note.text}</em></SlipTicket>;
      })}
      {!slips.length && <p className="fd-soldout">No bets yet.</p>}
    </section>
  );
};

/** Four big buttons that make a noise on the big screen. */
const CheerRow: React.FC<{ mine: ReadonlySet<MascotId>; disabled: boolean; onCheer: (id: MascotId) => void }> = ({ mine, disabled, onCheer }) => {
  const [burst, setBurst] = useState<{ mascot: MascotId; count: number } | null>(null);
  const calm = useRef(0);
  return (
    <section className="fd-cheerrow" aria-label="Cheer">
      {MASCOT_IDS.map((id) => (
        <button
          key={id}
          type="button"
          disabled={disabled}
          data-mine={mine.has(id) || undefined}
          style={{ '--slip': MASCOTS[id].color } as React.CSSProperties}
          aria-label={`Cheer for ${MASCOTS[id].name}`}
          onClick={() => {
            buzz(9);
            onCheer(id);
            setBurst((b) => ({ mascot: id, count: b?.mascot === id ? b.count + 1 : 1 }));
            window.clearTimeout(calm.current);
            calm.current = window.setTimeout(() => setBurst(null), 1400);
          }}
        >
          <img src={mascotArt(id, 'cheer')} alt="" />
          <span>Go {MASCOTS[id].name}!</span>
          {burst?.mascot === id && <i key={burst.count} aria-hidden="true">{burst.count > 1 ? `×${burst.count}` : '♪'}</i>}
        </button>
      ))}
    </section>
  );
};

/** A mascot is over the line on the TV: what that means for this player, right where they were tapping. */
const Arrival: React.FC<{ id: MascotId; place: number; pay: number }> = ({ id, place, pay }) => (
  <div className="fd-arrival" data-good={pay > 0 || undefined} style={{ '--slip': MASCOTS[id].color } as React.CSSProperties} aria-hidden="true">
    <img src={mascotArt(id, 'cheer')} alt="" />
    <strong>{MASCOTS[id].name} {place === 1 ? 'wins!' : 'comes second!'}</strong>
    <span>{pay ? <><b>+{money(pay)}</b> for you!</> : place === 1 ? 'Not your mascot. Boo!' : 'Nothing for you this time.'}</span>
  </div>
);

/** While the TV reads out the final standings, every phone is a drum. */
const DrumPad: React.FC<{ disabled: boolean; onDrum: () => void }> = ({ disabled, onDrum }) => {
  const [hits, setHits] = useState(0);
  const hit = () => { buzz(12); onDrum(); setHits((n) => n + 1); };
  return (
    <button
      type="button" className="fd-drum" disabled={disabled} data-hit={hits ? hits % 2 : undefined}
      onPointerDown={(e) => { if (e.button === 0) hit(); }}
      onClick={(e) => { if (e.detail === 0) hit(); }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span><b>Drumroll!</b><small>{hits ? 'Listen to the TV…' : 'Tap, tap, tap'}</small></span>
    </button>
  );
};

export interface PlayerPanelProps {
  state: DerbyState;
  view: RaceView;
  me: DerbyPlayer;
  payout: PayoutView | null;
  /** The race as this screen last left it, between two flips. */
  board: Board;
  /** The mascots are still walking on. */
  lineup: LineupBeat | null;
  /** The last bet has just been made, and stays on the screen for a moment. */
  closing: boolean;
  phone: boolean;
  /** The race itself is on another screen. */
  tv: boolean;
  offline: boolean;
  tips: FirstTimeTips;
  /** The slip this player has ready for their turn. */
  choice: Slip | null;
  onChoose: (slip: Slip | null) => void;
  cheered: CheerCounts;
  onAction: (action: DerbyAction) => void;
  onHold: (holding: boolean) => void;
  onCheer: (id: MascotId) => void;
  onDrum: () => void;
  onInspect: (id: MascotId) => void;
}

/** Everything one player does, on a phone or beside the board. */
export const PlayerPanel: React.FC<PlayerPanelProps> = ({
  state, view, me, payout, board, lineup, closing, phone, tv, offline, tips, choice, onChoose, cheered, onAction, onHold, onCheer, onDrum, onInspect,
}) => {
  const times = stakes(state);
  const mine = new Set(me.slips.flatMap((s) => (s.mascot ? [s.mascot] : [])));
  const bets = <MyBets slips={me.slips} board={board} times={times} />;
  const suspects = (
    <Suspects state={state} view={view} me={me} disabled={offline || (state.phase === 'accusing' && me.ready)}
      onPoint={(cardId, suspectId) => onAction({ type: 'ACCUSE', playerId: me.id, hunches: { [cardId]: suspectId } })} />
  );

  const racing = view.busy || state.phase === 'racing';
  const myFlip = state.phase === 'racing' && !view.busy && lineup === null && state.flipper === me.id;
  const flipping = view.busy && view.flip?.by === me.id;
  const peeking = myFlip && state.peeking;
  // Beside a TV, the card also turns over in the hand that threw it, at the same moment as up there.
  const turned = flipping && tv && view.stage !== 'rise' && view.stage !== 'hold';
  const beat = view.step?.beat ?? (view.stage === 'settle' ? view.flip?.beats[view.flip.beats.length - 1] : null);
  // Third place pays nothing, so the scoreboard on the TV is enough for that.
  const finish = tv && view.busy && beat?.kind === 'finish' ? { id: beat.who[0], place: beat.after[beat.who[0]]!.place! } : null;
  const home = finish && finish.place <= 2 ? finish : null;
  // Thumbs are busy here. What is new comes in softly, and a tap that was meant for something else does nothing.
  const fresh = useFreshScreen(`${racing ? 'racing' : closing ? 'betting' : state.phase}-${state.race}-${me.sneaked === null}`);
  const zoneBeat = useRef('');
  if (!flipping) zoneBeat.current = `${myFlip}-${peeking}-${home?.id}`;
  const freshZone = useFreshScreen(zoneBeat.current);

  if (racing) {
    return (
      <div className="fd-panel" data-phase="racing" {...fresh}>
        {/* The same size for flipping and for cheering, so nothing below it ever moves. */}
        <div className="fd-zone" {...freshZone}>
          {home ? <Arrival {...home} pay={bringsHome(me, home.id, home.place, times)} /> : myFlip || flipping ? (
            <>
              <FlipPad
                onFlip={() => onAction({ type: 'FLIP', playerId: me.id })}
                onHold={onHold}
                disabled={offline}
                face={peeking ? state.deck[0] : null}
                does={peeking ? liveText(state.deck[0], state.runners, state.facts.overtime) : undefined}
                shown={turned ? view.flip!.card : null}
                spent={flipping ? (tv ? 'Look at the TV!' : 'There it goes!') : offline ? 'No connection…' : null}
              />
              {peeking ? (
                <button type="button" className="fd-btn fd-peekbtn" disabled={state.deck.length < 2 || offline} onClick={() => onAction({ type: 'BURY', playerId: me.id })}>
                  {state.deck.length < 2 ? 'It is the last card, so flip it' : <span>Bury it <small>and flip the next one</small></span>}
                </button>
              ) : (
                <button type="button" className="fd-btn is-quiet fd-peekbtn" disabled={me.peeksLeft < 1 || flipping || offline} onClick={() => onAction({ type: 'PEEK', playerId: me.id })}>
                  <img src={DERBY_ART.binoculars} alt="" /> {me.peeksLeft < 1 ? 'You have used your peek this race' : 'Peek at it first (once per race)'}
                </button>
              )}
            </>
          ) : <CheerRow mine={mine} disabled={offline} onCheer={onCheer} />}
        </div>
        {suspects}
        {tv && <WatchRow runners={view.runners} mine={mine} onInspect={onInspect} />}
        {bets}
      </div>
    );
  }

  const step = { state, me, tips, times, offline, fresh, onAction };
  if (state.phase === 'betting' || closing) {
    return <Betting key={state.race} {...step} phone={phone} tv={tv} choice={choice} onChoose={onChoose} cheered={cheered} onCheer={onCheer} onInspect={onInspect} />;
  }
  if (state.phase === 'fixing') return <Fixing key={`${state.race}-${me.sneaked === null}`} {...step} apart={!phone && !tv} />;
  if (state.phase === 'accusing') {
    const open = state.turnedUp.filter((id) => !me.sneaked?.some((c) => c.id === id) && !state.hunches[id]?.[me.id]).length;
    return (
      <div className="fd-panel" data-phase="accusing" {...fresh}>
        <CoachTip tips={tips} id="point" title="Play detective">
          Who had a reason? Somebody who bet on Fern would love to help Fern, or trip up the others.
        </CoachTip>
        {suspects}
        {bets}
        <div className="fd-confirm">
          <button type="button" className="fd-btn is-go is-big" disabled={me.ready || offline} onClick={() => { onAction({ type: 'ACCUSE', playerId: me.id, hunches: {}, done: true }); if (tips.isNew('point')) tips.gotIt('point'); }}>
            {me.ready ? <><Check size={20} /> Waiting for the others</> : open ? 'Done. I don’t know the rest' : 'Done, show me the money'}
          </button>
        </div>
      </div>
    );
  }
  if (state.phase === 'payout' && payout) {
    return (
      <div className="fd-panel" data-phase="payout" {...fresh}>
        <MyPayout state={state} meId={me.id} payout={payout} times={times} />
        {payout.paid.has(me.id) && (
          <div className="fd-confirm">
            <button type="button" className="fd-btn is-go is-big" disabled={me.ready || offline} onClick={() => onAction({ type: 'READY', playerId: me.id })}>
              {me.ready ? <><Check size={20} /> Waiting for the others</> : isFinal(state) ? 'Crown the champion!' : `I’m ready for race ${state.race + 1}`}
            </button>
          </div>
        )}
      </div>
    );
  }
  if (state.phase === 'game_over' && tv) return <div className="fd-panel"><DrumPad disabled={offline} onDrum={onDrum} /></div>;
  return null;
};
