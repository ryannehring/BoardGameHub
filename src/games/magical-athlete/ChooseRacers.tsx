import React from 'react';
import { listNames } from '../../hub/words';
import { getGoldPointsForRace, getRacerDef, getSilverPointsForRace, getTrackDef, plural } from './data';
import { getPlayer, getRequiredSelectCount } from './engine';
import { RacerArt } from './RacerArt';
import { RacerCard } from './RacerCard';
import { RacerChoice, type ShowCards } from './RacersPanel';
import { maySend, racersToRun } from './tell';
import type { MagicalAthleteAction, MagicalAthleteState, RacerId } from './types';

export const namesOf = (ids: readonly RacerId[]): string => listNames(ids.map((id) => getRacerDef(id).name));

/** Shows whose turn it is in the snake draft across laptop, phone and TV. */
export const DraftOrder: React.FC<{ state: MagicalAthleteState; meId: string | null }> = ({ state, meId }) => {
  if (state.phase !== 'draft' || state.draftOrder.length === 0) return null;
  return (
    <div className="ma-draft-order" aria-label={`Round ${state.draftWave} draft order`}>
      <span className="ma-draft-order-label">Order:</span>
      <ol>
        {state.draftOrder.map((pid, idx) => {
          const p = getPlayer(state, pid);
          if (!p) return null;
          const done = idx < state.draftCursor;
          const current = idx === state.draftCursor;
          return (
            <li
              key={`do-${idx}-${pid}`}
              className={`ma-draft-slot${current ? ' is-current' : ''}${done ? ' is-done' : ''}`}
              style={{ '--owner': p.color } as React.CSSProperties}
              aria-current={current ? 'step' : undefined}
            >
              <span className="ma-draft-slot-num" aria-hidden="true">{done ? '✓' : idx + 1}</span>
              <i style={{ background: p.color }} aria-hidden="true" />
              {pid === meId ? 'You' : p.name}
            </li>
          );
        })}
      </ol>
    </div>
  );
};

interface ChooseRacersProps {
  ids: readonly RacerId[];
  marked: readonly RacerId[];
  /** Null while there is nothing to choose: then a tap shows the card. */
  onMark: ((id: RacerId) => void) | null;
  /** The button that makes it final. */
  go: { label: string; onClick: () => void } | null;
  /** Rows with the text beside the figure, where a card would be too small or take too much room. */
  rows: boolean;
  onCards: ShowCards;
}

/** Racers to choose from. The first tap only marks one, so that a slip of the finger costs nothing. */
export const ChooseRacers: React.FC<ChooseRacersProps> = ({ ids, marked, onMark, go, rows, onCards }) => (
  <>
    <ul className={rows ? 'ma-choices' : 'ma-cards'} style={{ '--cols': ids.length > 6 ? Math.ceil(ids.length / 2) : ids.length } as React.CSSProperties}>
      {ids.map((id, i) => {
        const onPick = onMark && (() => onMark(id));
        return rows
          ? <RacerChoice key={id} id={id} on={marked.includes(id)} onPick={onPick} onCards={onCards} />
          : <RacerCard key={id} id={id} on={marked.includes(id)} hotkey={onPick && i < 9 ? i + 1 : undefined} glide onPick={onPick} onCards={onCards} />;
      })}
    </ul>
    {go && (
      <div className="ma-take">
        {!rows && marked.map((id) => (
          <div key={id}>
            <RacerArt racerId={id} size="4.2em" width="2.7em" />
            <p><strong>{getRacerDef(id).name}</strong> {getRacerDef(id).fullText}</p>
          </div>
        ))}
        <button type="button" className="ma-go" onClick={go.onClick}>{go.label}</button>
      </div>
    )}
  </>
);

interface TeamChoiceProps extends Pick<ChooseRacersProps, 'rows' | 'onCards'> {
  state: MagicalAthleteState;
  meId: string | null;
  /** The racer that is marked in the draft. */
  picked: RacerId | null;
  onPicked: (id: RacerId) => void;
  onAction: (action: MagicalAthleteAction) => void;
}

/** In turn for the team, and later in secret for the next race. */
export const TeamChoice: React.FC<TeamChoiceProps> = ({ state, meId, picked, onPicked, onAction, ...view }) => {
  const me = getPlayer(state, meId);
  const awake = me && !me.isAi ? me : undefined;
  const track = getTrackDef(state.trackId);
  if (state.phase === 'draft') {
    const mine = awake && state.draftOrder[state.draftCursor] === awake.id;
    const taken = picked && state.draftPool.includes(picked) ? picked : null;
    return (
      <section className="ma-panel ma-choose">
        <h2>{state.draftWave === 1 ? 'Racers to choose from' : 'New racers to choose from'}</h2>
        <p>Everybody builds a team of {state.doubleRacerMode ? 'eight: two racers for each race' : 'four: one racer for each race'}. Each racer runs only once.</p>
        <DraftOrder state={state} meId={meId} />
        <ChooseRacers
          {...view} ids={state.draftPool} marked={mine && taken ? [taken] : []} onMark={mine ? onPicked : null}
          go={mine && taken ? { label: `Take ${getRacerDef(taken).name}`, onClick: () => onAction({ type: 'DRAFT_PICK', playerId: awake.id, racerId: taken }) } : null}
        />
      </section>
    );
  }
  if (!me) return null;
  const marked = racersToRun(state, me);
  const open = awake && !awake.selectionLocked;
  return (
    <section className="ma-panel ma-choose">
      <h2>Your team: who runs on {track.name}?</h2>
      <p>
        {track.subtitle} {plural(getGoldPointsForRace(state.raceNumber), 'point')} for the 1st, {getSilverPointsForRace(state.raceNumber)} for the 2nd.
        {state.raceNumber === 1 && ' Each racer runs only once, and later races bring more points.'}
      </p>
      <ChooseRacers
        {...view} ids={me.handRacerIds} marked={marked}
        // The last racers of a team run anyway.
        onMark={open && me.handRacerIds.length > getRequiredSelectCount(state) ? (racerId) => onAction({ type: 'TOGGLE_SELECT_RACER', playerId: me.id, racerId }) : null}
        go={open && maySend(state, me) ? { label: `Race with ${namesOf(marked)}`, onClick: () => onAction({ type: 'LOCK_RACE_SELECTION', playerId: me.id, racerIds: marked }) } : null}
      />
    </section>
  );
};
