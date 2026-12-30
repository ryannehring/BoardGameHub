import React, { useEffect, useRef } from 'react';
import { readingMs } from '../../hub/autoCloseCutscenes';
import { CombatCutsceneModal } from '../../hub/CombatCutsceneShell';
import { RollingDie, type DieValue } from '../../hub/RollingDie';
import { useSteps } from '../../hub/useSteps';
import { getTwistCardUrl, MA_ASSETS } from './assets';
import { getGoldPointsForRace, getRacerDef, getSilverPointsForRace, getTrackDef, getTwistDef, plural } from './data';
import { getActiveUnfinishedRacers, getBorrowedPower, getPlayer, getRacer, getRacerDisplayName, isSittingOutFinale, ownName } from './engine';
import { RacerArt } from './RacerArt';
import { OwnerTag } from './RacersPanel';
import { toYou } from './tell';
import type { ActiveRacer, CutsceneEvent, CutsceneKind, MagicalAthleteState } from './types';

/** The secret picks are turned over one by one, with time to read what each racer can do. */
const FIRST_PICK_MS = 1000;
const PICK_MS = 2000;
const LAST_LOOK_MS = 5000;
/** Pop-ups with something to read stay up at least as long as before. */
const READ_MS: Partial<Record<CutsceneKind, number>> = { twist: 5000, twist_result: 5000, elimination: 3500 };
/** The dice of a duel roll as slowly as those of a move. */
const DUEL_ROLL_MS = 1400;

interface RaceCutsceneProps {
  scene: CutsceneEvent;
  state: MagicalAthleteState;
  meId: string | null;
  /** This match and this scene: a reloaded page goes on where it was. */
  sceneKey: string;
  /** Dice roll on this device. */
  dice: boolean;
  peekBoard: boolean;
  onTogglePeek: () => void;
  onDisableCutscenes: () => void;
  onClose: () => void;
}

export const RaceCutscene: React.FC<RaceCutsceneProps> = ({ scene, state, meId, sceneKey, dice, ...controls }) => {
  const me = getPlayer(state, meId)?.name;
  const lineup = scene.lineup ?? [];
  const [shown] = useSteps('ma.lineup', scene.lineup ? sceneKey : null, [{ ms: FIRST_PICK_MS }, ...lineup.map(() => ({ ms: PICK_MS }))]);
  // Six racers do not fit on a small phone: the one that is turned over comes into sight.
  const lineupRef = useRef<HTMLUListElement>(null);
  useEffect(() => { lineupRef.current?.children[shown - 1]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [shown]);
  const mine = Boolean(meId && scene.playerIds?.includes(meId));
  const say = (text = '') => toYou(text, me);
  /** "1st • Rose" */
  const owner = (label = '') => (me && (label === me || label.endsWith(`• ${me}`)) ? `${label.slice(0, -me.length)}You` : label);
  const names = (racers: typeof state.activeRacers) => racers.map((r) => getRacerDisplayName(state, r)).join(', ');
  // The board behind still shows whoever goes out right now.
  const goesOut = (r: ActiveRacer) => (scene.kind === 'elimination' && r.racerId === scene.rightRacerId) || Boolean(scene.outcomes?.some((o) => o.out && o.instanceId === r.instanceId));

  const side = (at: 0 | 1, rolling: boolean) => {
    const left = at === 0;
    // Whoever is out was eaten by the one on the left.
    const monster = left && scene.useWeremouthToken;
    const racerId = left ? scene.leftRacerId : scene.rightRacerId;
    if (!racerId && !monster) return null;
    const stat = left ? scene.leftStat : scene.rightStat;
    // Duelist is on the left, and wins a tie.
    const won = !rolling && scene.dice && (left ? scene.dice[0] >= scene.dice[1] : scene.dice[1] > scene.dice[0]);
    const labelName = left ? scene.leftName : scene.rightName;
    const match = !monster && labelName ? state.activeRacers.find((r) => getRacerDisplayName(state, r) === labelName) : undefined;
    return (
      <div className={`ma-cs-card${won ? ' is-won' : ''}`}>
        <RacerArt racerId={racerId ?? 'mouth'} isWeremouth={monster} borrowed={match ? getBorrowedPower(state, match) : null} size={86} />
        {/* The monster's name is one long word: it may break in the middle. */}
        <strong>{(left ? scene.leftName : scene.rightName)?.replace('E.M.', 'E.\u200bM.')}</strong>
        <span>{owner(left ? scene.leftLabel : scene.rightLabel)}</span>
        {scene.dice && <RollingDie value={scene.dice[at] as DieValue} rollKey={dice ? sceneKey : undefined} durationMs={DUEL_ROLL_MS} size={62} />}
        {stat && <b>{say(stat)}</b>}
        {won && <b>Wins!</b>}
      </div>
    );
  };

  const title = scene.kind === 'elimination' && mine ? ownName(`Your ${scene.title}`) : say(scene.title);
  const subtitle = scene.lineup ? undefined : say(scene.subtitle);
  const minReadMs = READ_MS[scene.kind];
  const twistDef = scene.twistId ? getTwistDef(scene.twistId) : null;
  const statusLine = (scene.kind === 'elimination' || scene.outcomes?.some((o) => o.out)) && state.phase === 'racing'
    ? `Out: ${names(state.activeRacers.filter((r) => goesOut(r) || (r.eliminated && !isSittingOutFinale(state, r))))}. Still racing: ${names(getActiveUnfinishedRacers(state).filter((r) => !goesOut(r)))}.`
    : '';
  const readText = [
    title,
    subtitle ?? '',
    subtitle ? '' : twistDef?.fullText ?? '',
    ...(scene.notes?.map((n) => say(n)) ?? []),
    ...(scene.outcomes?.map((o) => {
      const r = getRacer(state, o.instanceId);
      return r ? `${getRacerDisplayName(state, r)} ${o.text}` : o.text;
    }) ?? []),
    statusLine,
  ].join(' ');
  const autoCloseMs = scene.lineup ? LAST_LOOK_MS : minReadMs !== undefined ? Math.max(minReadMs, readingMs(readText)) : undefined;

  return (
    <CombatCutsceneModal
      {...controls}
      key={scene.id}
      autoCloseMs={autoCloseMs}
      rolling={shown < lineup.length}
      kicker={scene.badgeText ?? 'Magical Athlete'}
      title={title}
      subtitle={subtitle}
      accentColor={scene.accentColor}
    >
      {(rolling: boolean) => (
        <>
          {scene.lineup ? (
            <>
              <p className="ma-cs-line is-extra">
                {getTrackDef(state.trackId).name}: {plural(getGoldPointsForRace(state.raceNumber), 'point')} for the 1st, {getSilverPointsForRace(state.raceNumber)} for the 2nd.
              </p>
              <ul className="ma-lineup" ref={lineupRef}>
                {lineup.map(({ instanceId, racerId, ownerId }, i) => {
                  const { name, shortText } = getRacerDef(racerId);
                  const open = i < shown;
                  return (
                    <li key={instanceId} className={open ? 'is-open' : undefined} style={{ '--owner': getPlayer(state, ownerId)?.color } as React.CSSProperties}>
                      {open ? <RacerArt racerId={racerId} size={66} width={44} /> : <img src={MA_ASSETS.cards.backRacer} alt="Face down" />}
                      <span>
                        <span className="ma-rr-head">{open && <strong>{name}</strong>}<OwnerTag state={state} ownerId={ownerId} meId={meId} /></span>
                        {/* The text has its place from the start, so that nothing moves when the card is turned over. */}
                        <span className="ma-lineup-text" aria-hidden={!open}>{shortText}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : scene.twistId ? (
            <img className="ma-cs-twist" src={getTwistCardUrl(scene.twistId)} alt={twistDef?.name ?? ''} draggable={false} />
          ) : scene.outcomes ? (
            <>
              {scene.notes?.map((note) => <p key={note} className="ma-cs-line">{say(note)}</p>)}
              <ul className="ma-outcomes">
                {scene.outcomes.map(({ instanceId, text, out }) => {
                  const racer = getRacer(state, instanceId);
                  return racer && (
                    <li key={instanceId} className={out ? 'is-out' : undefined} style={{ borderColor: getPlayer(state, racer.ownerId)?.color }}>
                      <RacerArt racerId={racer.racerId} isWeremouth={racer.isWeremouth} borrowed={getBorrowedPower(state, racer)} size={44} />
                      <div><strong>{getRacerDisplayName(state, racer)}</strong> <OwnerTag state={state} ownerId={racer.ownerId} meId={meId} /><b>{text}</b></div>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <div className="ma-cutscene-vs">{side(0, rolling)}{side(1, rolling)}</div>
          )}
          {(scene.kind === 'elimination' || scene.outcomes?.some((o) => o.out)) && state.phase === 'racing' && (
            <p className="ma-cs-line">
              Out: {names(state.activeRacers.filter((r) => goesOut(r) || (r.eliminated && !isSittingOutFinale(state, r))))}<br />
              <strong>Still racing: {names(getActiveUnfinishedRacers(state).filter((r) => !goesOut(r)))}</strong>
            </p>
          )}
        </>
      )}
    </CombatCutsceneModal>
  );
};
