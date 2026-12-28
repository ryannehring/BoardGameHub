import React from 'react';
import { Check, Dices, Lock, Sparkles, Zap } from 'lucide-react';
import { getGoldTokenAsset, getSilverTokenAsset } from './assets';
import { getRacerDef, plural } from './data';
import {
  getActiveUnfinishedRacers,
  getPlayer,
  getBorrowedPower,
  getRacer,
  getRacerCards,
  getRacerDisplayName,
  getRequiredSelectCount,
  getTrackProgress,
  isStunned,
} from './engine';
import { RacerCard } from './RacerCard';
import type {
  MagicalAthleteAction,
  MagicalAthleteState,
  RacerId,
} from './types';

interface ActionPromptPanelProps {
  state: MagicalAthleteState;
  viewerId: string | null;
  onAction: (action: MagicalAthleteAction) => void;
  onInspectRacer: (racerId: RacerId) => void;
  compact?: boolean;
}

/**
 * Shared explicit player agency panel used by both Desktop Tabletop mode and
 * handheld PhoneControllerView. Never auto-resolves choices or leaks hidden info.
 */
export const ActionPromptPanel: React.FC<ActionPromptPanelProps> = ({
  state,
  viewerId,
  onAction,
  onInspectRacer,
  compact = false,
}) => {
  const viewer = getPlayer(state, viewerId);

  // 1. DRAFT PHASE
  if (state.phase === 'draft') {
    const activeDrafterId = state.draftOrder[state.draftCursor];
    const activeDrafter = getPlayer(state, activeDrafterId);
    const isMyTurn = Boolean(viewer && viewer.id === activeDrafterId);

    return (
      <div className="ma-panel ma-action-panel">
        <div className="ma-action-head">
          <div>
            <span className="ma-pill is-gold">SNAKE DRAFT • WAVE {state.draftWave}/2</span>
            <h3 style={{ margin: '4px 0 0' }}>
              {isMyTurn
                ? `Your Turn! Draft 1 Racer`
                : activeDrafter?.isAi
                ? `${activeDrafter.name} (AI) is drafting…`
                : `Waiting for ${activeDrafter?.name ?? 'Player'} to draft`}
            </h3>
          </div>
          {viewer && (
            <span className="ma-pill">
              Your team: {viewer.handRacerIds.length}/{state.doubleRacerMode ? 8 : 4}
            </span>
          )}
        </div>

        <div className="ma-draft-order-strip" aria-label={`Wave ${state.draftWave} draft order`}>
          <span className="ma-draft-order-label">Order:</span>
          {state.draftOrder.map((pid, idx) => {
            const p = getPlayer(state, pid);
            if (!p) return null;
            const done = idx < state.draftCursor;
            const current = idx === state.draftCursor;
            return (
              <span
                key={`do-${idx}-${pid}`}
                className={`ma-draft-slot${current ? ' is-current' : ''}${done ? ' is-done' : ''}`}
                style={{ borderColor: current ? '#fde047' : p.color }}
                aria-current={current ? 'step' : undefined}
              >
                <span className="ma-draft-slot-num">{done ? '✓' : idx + 1}</span>
                {p.emblem} {p.name}
              </span>
            );
          })}
        </div>

        <div className={`ma-card-grid${compact ? ' is-compact' : ''}`}>
          {state.draftPool.map((rid, idx) => (
            <RacerCard
              key={`${rid}-${idx}`}
              racerId={rid}
              compact={compact}
              disabled={!isMyTurn}
              hotkey={isMyTurn && idx < 9 ? String(idx + 1) : undefined}
              ctaLabel={isMyTurn ? 'Draft' : undefined}
              onSelect={
                isMyTurn && viewer
                  ? () => onAction({ type: 'DRAFT_PICK', playerId: viewer.id, racerId: rid })
                  : undefined
              }
              onInspect={onInspectRacer}
            />
          ))}
        </div>

        {viewer && viewer.handRacerIds.length > 0 && (
          <div style={{ marginTop: 10 }}>
            <div className="ma-subhead">Your Drafted Team ({viewer.handRacerIds.length})</div>
            <div className="ma-mini-team-row">
              {viewer.handRacerIds.map((rid) => (
                <button
                  key={`owned-${rid}`}
                  type="button"
                  className="ma-mini-chip-btn"
                  onClick={() => onInspectRacer(rid)}
                >
                  {getRacerDef(rid).name}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // 2. SECRET RACE SELECTION PHASE
  if (state.phase === 'race_select') {
    const req = getRequiredSelectCount(state);
    if (!viewer) {
      return (
        <div className="ma-panel ma-action-panel">
          <div className="ma-pill is-gold">SECRET LINEUP • RACE {state.raceNumber}</div>
          <p style={{ margin: '6px 0 0', color: '#e2e8f0' }}>
            Players are secretly picking {plural(req, 'racer')} on their phones…
          </p>
        </div>
      );
    }
    const chosen = viewer.selectedRacerIds;
    const canLock = !viewer.selectionLocked && chosen.length === Math.min(req, viewer.handRacerIds.length);

    return (
      <div className="ma-panel ma-action-panel">
        <div className="ma-action-head">
          <div>
            <span className="ma-pill is-gold">
              RACE {state.raceNumber} • SECRET PICK ({req})
            </span>
            <h3 style={{ margin: '4px 0 0' }}>
              {viewer.selectionLocked
                ? 'Locked In! Waiting for other racers…'
                : `Secretly pick ${plural(req, 'racer')} for this race`}
            </h3>
          </div>
          <button
            type="button"
            className="ma-btn is-gold"
            disabled={!canLock}
            onClick={() =>
              onAction({
                type: 'LOCK_RACE_SELECTION',
                playerId: viewer.id,
                racerIds: chosen,
              })
            }
          >
            <Lock size={14} /> {viewer.selectionLocked ? 'Locked In' : 'Lock Secret Pick'}
          </button>
        </div>

        <div className={`ma-card-grid${compact ? ' is-compact' : ''}`}>
          {viewer.handRacerIds.map((rid, idx) => {
            const isSel = chosen.includes(rid);
            return (
              <RacerCard
                key={`hand-${rid}`}
                racerId={rid}
                selected={isSel}
                disabled={viewer.selectionLocked}
                compact={compact}
                hotkey={!viewer.selectionLocked && idx < 9 ? String(idx + 1) : undefined}
                badge={isSel ? 'SELECTED' : undefined}
                ctaLabel={
                  viewer.selectionLocked ? 'Locked' : isSel ? 'Unpick' : 'Pick'
                }
                onSelect={() =>
                  onAction({
                    type: 'TOGGLE_SELECT_RACER',
                    playerId: viewer.id,
                    racerId: rid,
                  })
                }
                onInspect={onInspectRacer}
              />
            );
          })}
        </div>
      </div>
    );
  }

  // 3. RACE SUMMARY / PODIUM
  if (state.phase === 'race_summary' && state.lastRaceSummary) {
    const sum = state.lastRaceSummary;
    const canStartNext = !viewerId || Boolean(viewer && !viewer.isAi);
    if (sum.seasonFinale === 'next') {
      // The main race is over, but the Season Finale twist decides the trophies one-on-one.
      const ownerName = (id: string | null) => getPlayer(state, id)?.name ?? '';
      return (
        <div className="ma-panel ma-action-panel">
          <span className="ma-pill is-gold">RACE {sum.raceNumber} • SEASON FINALE NEXT</span>
          <h3 style={{ margin: '6px 0 4px' }}>{sum.note}</h3>
          <div className="ma-summary-row">
            {sum.firstPlaceRacerId && (
              <div className="ma-summary-chip is-gold">
                <span>
                  🏁 1st: <strong>{getRacerDef(sum.firstPlaceRacerId).name}</strong> ({ownerName(sum.firstPlaceOwnerId)}) •
                  goes first
                </span>
              </div>
            )}
            {sum.secondPlaceRacerId && (
              <div className="ma-summary-chip is-silver">
                <span>
                  🏁 2nd: <strong>{getRacerDef(sum.secondPlaceRacerId).name}</strong> ({ownerName(sum.secondPlaceOwnerId)})
                </span>
              </div>
            )}
          </div>
          <p style={{ margin: '8px 0 0', fontSize: 12, color: '#cbd5e1' }}>
            No trophies yet: the finale decides Gold and Silver. Every other racer sits it out, and their players keep
            the chips they earned.
          </p>
          {canStartNext && (
            <button
              type="button"
              className="ma-btn is-gold"
              style={{ marginTop: 10 }}
              onClick={() => onAction({ type: 'START_NEXT_RACE' })}
            >
              <Sparkles size={15} /> Start the Season Finale
            </button>
          )}
        </div>
      );
    }
    return (
      <div className="ma-panel ma-action-panel">
        <span className="ma-pill is-gold">
          RACE {sum.raceNumber} {sum.seasonFinale === 'done' ? 'SEASON FINALE ' : ''}COMPLETE
        </span>
        <h3 style={{ margin: '6px 0 4px' }}>{sum.note}</h3>
        <div className="ma-summary-row">
          {sum.firstPlaceRacerId && (
            <div className="ma-summary-chip is-gold">
              <img src={getGoldTokenAsset(sum.firstPoints)} alt="Gold" className="ma-tok-mini" />
              <span>
                1st: <strong>{getRacerDef(sum.firstPlaceRacerId).name}</strong> (+{sum.firstPoints} pts)
              </span>
            </div>
          )}
          {sum.secondPlaceRacerId && (
            <div className="ma-summary-chip is-silver">
              <img src={getSilverTokenAsset(sum.secondPoints)} alt="Silver" className="ma-tok-mini" />
              <span>
                2nd: <strong>{getRacerDef(sum.secondPlaceRacerId).name}</strong> (+{sum.secondPoints} pts)
              </span>
            </div>
          )}
        </div>
        {canStartNext && (
          <button
            type="button"
            className="ma-btn is-gold"
            style={{ marginTop: 10 }}
            onClick={() => onAction({ type: 'START_NEXT_RACE' })}
          >
            <Sparkles size={15} /> Start Race {state.raceNumber + 1} Selection
          </button>
        )}
      </div>
    );
  }

  if (state.phase === 'game_over') {
    const names = state.winnerIds.map((id) => getPlayer(state, id)?.name ?? id).join(' & ');
    return (
      <div className="ma-panel ma-action-panel">
        <span className="ma-pill is-gold">TOURNAMENT OVER</span>
        <h3 style={{ margin: '6px 0 0', fontSize: 20 }}>🏆 {names} win{state.winnerIds.length === 1 && names !== 'You' ? 's' : ''}!</h3>
      </div>
    );
  }

  // 4. ACTIVE PROMPT QUEUE (pre_race / racing)
  const top = state.promptQueue[0];
  if (!top) return null;
  const actor = getPlayer(state, top.actorPlayerId);
  const isMine = Boolean(viewer && viewer.id === top.actorPlayerId);

  if (!isMine) {
    return (
      <div className="ma-panel ma-action-panel is-waiting">
        <span className={`ma-pill${actor?.isAi ? ' is-ai' : ''}`}>
          {actor?.isAi ? 'AI TURN' : 'WAITING FOR PLAYER'}
        </span>
        <h3 style={{ margin: '6px 0 2px' }}>
          {actor?.isAi
            ? `${actor.name} is taking a turn…`
            : `${actor?.name ?? 'Another player'} is deciding…`}
        </h3>
        {top.kind === 'cheatah_guess' && (
          <div style={{ fontSize: 12.5, color: '#cbd5e1' }}>
            Cheatah secretly set their die! Waiting for {actor?.name ?? 'neighbor'} to guess 1–6.
          </div>
        )}
      </div>
    );
  }

  const pid = top.actorPlayerId;

  switch (top.kind) {
    case 'egg_pick':
      return (
        <div className="ma-panel ma-action-panel">
          <span className="ma-pill is-gold">EGG — SCRAMBLE!</span>
          <h3 style={{ margin: '4px 0 8px' }}>Hatch Egg into 1 of 3 racers:</h3>
          <div className={`ma-card-grid${compact ? ' is-compact' : ''}`}>
            {top.options.map((rid, idx) => (
              <RacerCard
                key={`egg-${rid}`}
                racerId={rid}
                compact={compact}
                hotkey={String(idx + 1)}
                ctaLabel="Hatch"
                onSelect={() => onAction({ type: 'EGG_PICK', playerId: pid, racerId: rid })}
                onInspect={onInspectRacer}
              />
            ))}
          </div>
        </div>
      );

    case 'twin_pick':
      return (
        <div className="ma-panel ma-action-panel">
          <span className="ma-pill is-gold">TWIN — DOUBLE DIP!</span>
          <h3 style={{ margin: '4px 0 8px' }}>Copy a previous race winner:</h3>
          <div className={`ma-card-grid${compact ? ' is-compact' : ''}`}>
            {top.options.map((rid, idx) => (
              <RacerCard
                key={`twin-${rid}`}
                racerId={rid}
                compact={compact}
                hotkey={String(idx + 1)}
                ctaLabel="Copy Power"
                onSelect={() => onAction({ type: 'TWIN_PICK', playerId: pid, racerId: rid })}
                onInspect={onInspectRacer}
              />
            ))}
          </div>
          <button
            type="button"
            className="ma-btn is-sm"
            style={{ marginTop: 8 }}
            onClick={() => onAction({ type: 'TWIN_PICK', playerId: pid, racerId: null })}
          >
            Skip Copying
          </button>
        </div>
      );

    case 'soulmate_pick':
    case 'understudy_pick':
    case 'copy_cat_pick':
    case 'mastermind_pick':
    case 'magical_athlete_target': {
      const ids =
        top.kind === 'copy_cat_pick' ? top.tiedLeaderIds : top.targetInstanceIds;
      const heading =
        top.kind === 'soulmate_pick'
          ? 'Soulmate: Link your Twin Flame to an opposing racer'
          : top.kind === 'understudy_pick'
          ? 'Understudy: Copy an opposing racer’s power'
          : top.kind === 'copy_cat_pick'
          ? 'Copy Cat: Pick which tied leader to copy'
          : top.kind === 'mastermind_pick'
          ? 'Mastermind: Predict which racer finishes 1st!'
          : 'Magical Athlete (Roll 3): Warp to a racer & trip them!';
      return (
        <div className="ma-panel ma-action-panel">
          <span className="ma-pill is-gold">CHOOSE TARGET</span>
          <h3 style={{ margin: '4px 0 8px' }}>{heading}</h3>
          <div className="ma-target-grid">
            {ids.map((tid) => {
              const tr = getRacer(state, tid);
              if (!tr) return null;
              const def = getRacerDef(tr.racerId);
              return (
                <button
                  key={tid}
                  type="button"
                  className="ma-target-btn"
                  onClick={() => {
                    if (top.kind === 'soulmate_pick') onAction({ type: 'SOULMATE_PICK', playerId: pid, targetInstanceId: tid });
                    else if (top.kind === 'understudy_pick') onAction({ type: 'UNDERSTUDY_PICK', playerId: pid, targetInstanceId: tid });
                    else if (top.kind === 'copy_cat_pick') onAction({ type: 'COPY_CAT_PICK', playerId: pid, targetInstanceId: tid });
                    else if (top.kind === 'mastermind_pick') onAction({ type: 'MASTERMIND_PICK', playerId: pid, targetInstanceId: tid });
                    else onAction({ type: 'MAGICAL_ATHLETE_PICK_TARGET', playerId: pid, targetInstanceId: tid });
                  }}
                >
                  <strong>{getRacerDisplayName(state, tr)}</strong>
                  <span>{getPlayer(state, tr.ownerId)?.name} • Sp {tr.space}</span>
                  <span style={{ fontSize: 10.5, color: '#7dd3fc' }}>{def.powerName}</span>
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    case 'cheatah_secret':
      return (
        <div className="ma-panel ma-action-panel">
          <span className="ma-pill is-gold">CHEATAH — SECRET DIE</span>
          <h3 style={{ margin: '4px 0 6px' }}>Secretly set your die (1–6)!</h3>
          <p style={{ margin: '0 0 10px', fontSize: 12.5, color: '#cbd5e1' }}>
            {getPlayer(state, top.guesserPlayerId)?.name} will guess. If they match, you move 0!
          </p>
          <div className="ma-die-pick-row">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <button
                key={n}
                type="button"
                className="ma-die-pick-btn"
                onClick={() => onAction({ type: 'CHEATAH_SECRET_PICK', playerId: pid, value: n })}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      );

    case 'cheatah_guess':
      return (
        <div className="ma-panel ma-action-panel">
          <span className="ma-pill is-gold">CATCH CHEATAH!</span>
          <h3 style={{ margin: '4px 0 6px' }}>Guess what number Cheatah picked!</h3>
          <p style={{ margin: '0 0 10px', fontSize: 12.5, color: '#cbd5e1' }}>
            Guess right and Cheatah stays put (0 spaces)!
          </p>
          <div className="ma-die-pick-row">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <button
                key={n}
                type="button"
                className="ma-die-pick-btn is-guess"
                onClick={() => onAction({ type: 'CHEATAH_GUESS', playerId: pid, value: n })}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      );

    case 'racer_order': {
      const ordinal = ['first', 'second', 'third', 'fourth'][top.chosenInstanceIds.length] ?? 'next';
      return (
        <div className="ma-panel ma-action-panel">
          <span className="ma-pill is-gold">RACER ORDER</span>
          <h3 style={{ margin: '4px 0 6px' }}>Which of your racers moves {ordinal}?</h3>
          <p style={{ margin: '0 0 10px', fontSize: 12.5, color: '#cbd5e1' }}>
            On your turn you move all of your racers, one after the other, in this order.
          </p>
          <div className="ma-target-grid">
            {top.optionInstanceIds.map((id) => {
              const r = getRacer(state, id);
              return r ? (
                <button
                  key={id}
                  type="button"
                  className="ma-target-btn"
                  onClick={() => onAction({ type: 'RACER_ORDER_PICK', playerId: pid, racerInstanceId: id })}
                >
                  <strong>{getRacerDisplayName(state, r)}</strong>
                  <span>{getRacerDef(getRacerCards(state, r)[0]).shortText}</span>
                </button>
              ) : null;
            })}
          </div>
        </div>
      );
    }

    case 'pre_roll': {
      const r = getRacer(state, top.racerInstanceId);
      const rName = r ? getRacerDisplayName(state, r) : 'Your Racer';
      const borrowed = r ? getBorrowedPower(state, r) : null;
      return (
        <div className="ma-panel ma-action-panel">
          <div className="ma-action-head">
            <div>
              <span className="ma-pill is-gold">YOUR TURN • {rName.toUpperCase()}</span>
              <h3 style={{ margin: '4px 0 0' }}>
                {top.rollBlocked === 'diva'
                  ? 'Tied! Choose who Diva swaps spaces with.'
                  : top.rollBlocked === 'cheatah'
                  ? `Space ${r?.space ?? 0} — Set your secret die.`
                  : top.standUp
                  ? `Space ${r?.space ?? 0} — Tripped! Use a power, then stand up.`
                  : r
                  ? `Space ${r.space} — Use a power or roll!`
                  : 'Roll your main move!'}
              </h3>
              {borrowed && (
                <div style={{ fontSize: 12.5, color: '#fde047', marginTop: 2 }}>
                  Has {getRacerDef(borrowed).name}&apos;s power: {getRacerDef(borrowed).shortText}
                </div>
              )}
            </div>
            {!top.rollBlocked && <button
              type="button"
              className="ma-btn is-roll"
              onClick={() => onAction({ type: 'ROLL_MAIN_MOVE', playerId: pid })}
            >
              <Dices size={18} /> {top.standUp ? 'Stand Up (No Move)' : 'Roll Main Move!'}
            </button>}
          </div>

          <div className="ma-power-btn-wrap">
            {top.canLegs && (
              <button type="button" className="ma-btn is-power" onClick={() => onAction({ type: 'USE_LEGS', playerId: pid })}>
                <Zap size={14} /> Legs: Jog Flat 5
              </button>
            )}
            {top.canMole && (
              <button type="button" className="ma-btn is-power" onClick={() => onAction({ type: 'USE_MOLE', playerId: pid })}>
                <Zap size={14} /> Mole: Tunnel 6
              </button>
            )}
            {top.canCheatah && (
              <button type="button" className="ma-btn is-power" onClick={() => onAction({ type: 'START_CHEATAH', playerId: pid })}>
                <Zap size={14} /> Cheatah: Secret Die
              </button>
            )}
            {top.canCheerleader && (
              <button type="button" className="ma-btn is-power" onClick={() => onAction({ type: 'USE_CHEERLEADER', playerId: pid })}>
                <Zap size={14} /> Cheerleader: Last +2 / Me +1
              </button>
            )}
            {top.canKraken && (
              <button type="button" className="ma-btn is-danger" onClick={() => onAction({ type: 'USE_KRAKEN', playerId: pid })}>
                <Zap size={14} /> Kraken: Warp &amp; Trip ALL! (1/race)
              </button>
            )}
            {top.canTail && (
              <button type="button" className="ma-btn is-power" onClick={() => onAction({ type: 'USE_TAIL', playerId: pid })}>
                <Zap size={14} /> Tail: Warp Behind Next Racer
              </button>
            )}
            {top.canGenius && (
              <div className="ma-inline-group">
                <span style={{ fontSize: 12, fontWeight: 700, color: '#fde047' }}>Genius Predict:</span>
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className="ma-btn is-sm"
                    onClick={() => onAction({ type: 'SET_GENIUS_PREDICTION', playerId: pid, value: n })}
                  >
                    {n}
                  </button>
                ))}
              </div>
            )}
            {top.canThirdWheel &&
              top.thirdWheelSpaces.map((sp) => (
                <button
                  key={`tw-${sp}`}
                  type="button"
                  className="ma-btn is-power"
                  onClick={() => onAction({ type: 'USE_THIRD_WHEEL', playerId: pid, space: sp })}
                >
                  Third Wheel → Space {sp}
                </button>
              ))}
            {top.canKingtripper &&
              top.kingtripperTargets.map((tid) => {
                const tr = getRacer(state, tid);
                return tr ? (
                  <button
                    key={`kt-${tid}`}
                    type="button"
                    className="ma-btn is-danger"
                    onClick={() => onAction({ type: 'USE_KINGTRIPPER', playerId: pid, targetInstanceId: tid })}
                  >
                    Trip {getRacerDisplayName(state, tr)}
                  </button>
                ) : null;
              })}
            {top.canHypnotist &&
              top.hypnotistTargets.map((tid) => {
                const tr = getRacer(state, tid);
                return tr ? (
                  <button
                    key={`hy-${tid}`}
                    type="button"
                    className="ma-btn is-power"
                    onClick={() => onAction({ type: 'USE_HYPNOTIST', playerId: pid, targetInstanceId: tid })}
                  >
                    Pull {getRacerDisplayName(state, tr)} Here
                  </button>
                ) : null;
              })}
            {top.canFlipFlop &&
              top.flipFlopTargets.map((tid) => {
                const tr = getRacer(state, tid);
                return tr ? (
                  <button
                    key={`ff-${tid}`}
                    type="button"
                    className="ma-btn is-power"
                    onClick={() => onAction({ type: 'USE_FLIP_FLOP', playerId: pid, targetInstanceId: tid })}
                  >
                    Swap w/ {getRacerDisplayName(state, tr)} (Sp {tr.space})
                  </button>
                ) : null;
              })}
            {top.canDivaTie &&
              top.divaTargets.map((tid) => {
                const tr = getRacer(state, tid);
                return tr ? (
                  <button
                    key={`dv-${tid}`}
                    type="button"
                    className="ma-btn is-power"
                    onClick={() => onAction({ type: 'DIVA_PICK_TARGET', playerId: pid, targetInstanceId: tid })}
                  >
                    Diva Swap w/ {getRacerDisplayName(state, tr)}
                  </button>
                ) : null;
              })}
          </div>
        </div>
      );
    }

    case 'post_roll': {
      const r = getRacer(state, top.racerInstanceId);
      return (
        <div className="ma-panel ma-action-panel">
          <div className="ma-action-head">
            <div>
              <span className="ma-pill is-gold">
                {top.mrDiceChoices ? 'MR. DICE GUY' : `ROLLED ${top.roll}`}
              </span>
              <h3 style={{ margin: '4px 0 0' }}>
                {top.mrDiceChoices
                  ? `Rolled [${top.rawDice?.join(', ')}] — Pick a duplicate!`
                  : top.canShowOff
                  ? `Show-Off total: ${top.showOffRunningTotal} (last ${top.showOffLastRoll})`
                  : `${r ? getRacerDisplayName(state, r) : 'Racer'} rolled ${top.roll}`}
              </h3>
            </div>
            {!top.mrDiceChoices && (
              <button
                type="button"
                className="ma-btn is-gold"
                onClick={() => onAction({ type: 'CONFIRM_MAIN_MOVE', playerId: pid })}
              >
                <Check size={16} /> Move!
              </button>
            )}
          </div>

          <div className="ma-power-btn-wrap">
            {top.mrDiceChoices?.map((val) => (
              <button
                key={`md-${val}`}
                type="button"
                className="ma-btn is-gold"
                onClick={() => onAction({ type: 'PICK_MR_DICE_VALUE', playerId: pid, value: val })}
              >
                Use {val}
              </button>
            ))}
            {top.canAlchemist && (
              <button type="button" className="ma-btn is-power" onClick={() => onAction({ type: 'USE_ALCHEMIST', playerId: pid })}>
                <Sparkles size={14} /> Transmute → 4
              </button>
            )}
            {top.canRocketDouble && (
              <button type="button" className="ma-btn is-danger" onClick={() => onAction({ type: 'USE_ROCKET_DOUBLE', playerId: pid })}>
                <Zap size={14} /> Kablooey ×2 (then Trip)
              </button>
            )}
            {top.canShowOff && (
              <button type="button" className="ma-btn is-power" onClick={() => onAction({ type: 'SHOW_OFF_ROLL_AGAIN', playerId: pid })}>
                <Dices size={14} /> Roll Higher! (bust ≤ {top.showOffLastRoll})
              </button>
            )}
            {top.rerollsLeft > 0 && (
              <button type="button" className="ma-btn is-power" onClick={() => onAction({ type: 'REROLL_MAIN_MOVE', playerId: pid, source: 'magician' })}>
                <Dices size={14} /> Magician Reroll ({top.rerollsLeft} left)
              </button>
            )}
            {top.dicemongerAvailable && (
              <button type="button" className="ma-btn is-sm" onClick={() => onAction({ type: 'REROLL_MAIN_MOVE', playerId: pid, source: 'dicemonger' })}>
                <Dices size={14} /> Dicemonger Reroll
              </button>
            )}
          </div>
        </div>
      );
    }

    case 'critic_interrupt': {
      const target = getRacer(state, top.targetRacerInstanceId);
      return (
        <div className="ma-panel ma-action-panel">
          <span className="ma-pill is-gold">CRITIC — BON MOTS!</span>
          <h3 style={{ margin: '4px 0 8px' }}>
            {target ? getRacerDisplayName(state, target) : 'Leader'} rolled a <strong>{top.roll}</strong>. Force a reroll?
          </h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="ma-btn is-danger" onClick={() => onAction({ type: 'CRITIC_DECIDE', playerId: pid, forceReroll: true })}>
              Force Reroll!
            </button>
            <button type="button" className="ma-btn" onClick={() => onAction({ type: 'CRITIC_DECIDE', playerId: pid, forceReroll: false })}>
              Let It Stand
            </button>
          </div>
        </div>
      );
    }

    case 'reaction_choice': {
      if (top.reactionKind === 'switcharoo') {
        const options = top.targetOptions ?? (top.targetInstanceId ? [top.targetInstanceId] : []);
        const mine = getRacer(state, top.sourceInstanceId);
        const mineName = mine ? getRacerDisplayName(state, mine) : 'your racer';
        return (
          <div className="ma-panel ma-action-panel">
            <span className="ma-pill is-gold">REACTION: SWITCHAROO</span>
            <h3 style={{ margin: '4px 0 4px' }}>
              {options.length > 1 ? `Swap control of ${mineName} with which racer?` : top.label}
            </h3>
            <div style={{ fontSize: 12.5, color: '#cbd5e1', marginBottom: 8 }}>
              That player takes {mineName} and you take their racer for the rest of the race. Turn order stays the same.
            </div>
            <div className="ma-target-grid">
              {options.map((tid) => {
                const tr = getRacer(state, tid);
                if (!tr) return null;
                const def = getRacerDef(getRacerCards(state, tr)[0]);
                return (
                  <button
                    key={tid}
                    type="button"
                    className="ma-target-btn"
                    onClick={() => onAction({ type: 'REACTION_DECIDE', playerId: pid, accept: true, targetInstanceId: tid })}
                  >
                    <strong>Take {getRacerDisplayName(state, tr)}</strong>
                    <span>{getPlayer(state, tr.ownerId)?.name} • Sp {tr.space}</span>
                    <span style={{ fontSize: 10.5, color: '#7dd3fc' }}>{def.powerName}</span>
                  </button>
                );
              })}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
              <button type="button" className="ma-btn" onClick={() => onAction({ type: 'REACTION_DECIDE', playerId: pid, accept: false })}>
                Keep {mineName}
              </button>
            </div>
          </div>
        );
      }
      const duelTargets = top.reactionKind === 'duelist' ? top.targetOptions ?? [] : [];
      return (
        <div className="ma-panel ma-action-panel">
          <span className="ma-pill is-gold">REACTION: {top.reactionKind.toUpperCase()}</span>
          <h3 style={{ margin: '4px 0 8px' }}>
            {duelTargets.length > 1 ? 'Shout DUEL! Who do you challenge? (Roll-off for +2, you win ties)' : top.label}
          </h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {duelTargets.length > 1 ? (
              duelTargets.map((tid) => {
                const tr = getRacer(state, tid);
                return tr ? (
                  <button
                    key={tid}
                    type="button"
                    className="ma-btn is-gold"
                    onClick={() => onAction({ type: 'REACTION_DECIDE', playerId: pid, accept: true, targetInstanceId: tid })}
                  >
                    Duel {getRacerDisplayName(state, tr)}
                  </button>
                ) : null;
              })
            ) : (
              <button type="button" className="ma-btn is-gold" onClick={() => onAction({ type: 'REACTION_DECIDE', playerId: pid, accept: true })}>
                Yes! Activate
              </button>
            )}
            <button type="button" className="ma-btn" onClick={() => onAction({ type: 'REACTION_DECIDE', playerId: pid, accept: false })}>
              Pass
            </button>
          </div>
        </div>
      );
    }

    case 'the_hose_spray': {
      const r = getRacer(state, top.racerInstanceId);
      const rName = r ? getRacerDisplayName(state, r) : 'The Hose';
      const stunned = Boolean(r && isStunned(state, r));
      const fixedRoll = stunned ? 1 : typeof r?.fixedDieRoll === 'number' ? r.fixedDieRoll : null;
      const maxRange = fixedRoll ?? 6;
      const myProg = r ? getTrackProgress(state, r.space) : 0;
      const targetsAhead = r
        ? getActiveUnfinishedRacers(state)
            .filter((o) => {
              if (o.instanceId === r.instanceId) return false;
              const d = getTrackProgress(state, o.space) - myProg;
              return d > 0 && d <= maxRange;
            })
            .sort((a, b) => getTrackProgress(state, a.space) - getTrackProgress(state, b.space))
        : [];
      const rangeLabel = fixedRoll !== null ? `1–${fixedRoll}` : '1–6';
      return (
        <div className="ma-panel ma-action-panel">
          <div className="ma-action-head">
            <div>
              <span className="ma-pill is-gold">END OF TURN • {rName.toUpperCase()}</span>
              <h3 style={{ margin: '4px 0 0' }}>
                {stunned
                  ? 'Power Wash — Stunned (rolls 1)!'
                  : fixedRoll !== null
                  ? `Power Wash — Locked die (rolls ${fixedRoll})!`
                  : 'Power Wash — Roll 1d6 to trip racers ahead!'}
              </h3>
              <div style={{ fontSize: 12.5, color: '#cbd5e1', marginTop: 3 }}>
                {targetsAhead.length > 0
                  ? `In range (${rangeLabel} ahead): ${targetsAhead
                      .map((o) => `${getRacerDisplayName(state, o)} (+${getTrackProgress(state, o.space) - myProg})`)
                      .join(', ')}`
                  : `No racers within ${plural(maxRange, 'space')} ahead — roll to finish Power Wash.`}
              </div>
            </div>
            <button
              type="button"
              className="ma-btn is-roll"
              onClick={() => onAction({ type: 'ROLL_THE_HOSE', playerId: pid })}
            >
              <Dices size={18} /> Roll Power Wash!
            </button>
          </div>
        </div>
      );
    }

    case 'swap_meet_pick': {
      const offered = getRacerDef(top.offeredRacerId);
      const mine = getRacer(state, top.racerInstanceId);
      return (
        <div className="ma-panel ma-action-panel">
          <span className="ma-pill is-gold">TWIST: SWAP MEET!</span>
          <h3 style={{ margin: '4px 0 8px' }}>
            Swap {mine ? getRacerDisplayName(state, mine) : 'your racer'} for <strong>{offered.name}</strong> ({offered.powerName})?
          </h3>
          <div style={{ maxWidth: 220, marginBottom: 10 }}>
            <RacerCard racerId={top.offeredRacerId} compact onInspect={onInspectRacer} />
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="ma-btn is-gold" onClick={() => onAction({ type: 'SWAP_MEET_DECIDE', playerId: pid, accept: true })}>
              Swap for {offered.name}!
            </button>
            <button type="button" className="ma-btn" onClick={() => onAction({ type: 'SWAP_MEET_DECIDE', playerId: pid, accept: false })}>
              Keep {mine ? getRacerDisplayName(state, mine) : 'Current Racer'}
            </button>
          </div>
        </div>
      );
    }
  }
};
