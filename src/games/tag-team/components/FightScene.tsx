import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { Pause, Play, SkipForward, StepForward } from 'lucide-react';
import {
  AnimatedActionCard,
  AnimatedBattleTarget,
  BATTLE_ACTION_THEME,
  BattleProjectileLane,
  renderActionIcon,
  type CardAnimState,
  type TargetVfxState,
} from '../../../hub/animations';
import { ALL_FIGHT_CARDS, FIGHTERS } from '../fighters';
import { FightCardView } from '../FightCardView';
import { faceName } from '../signs';
import type { HelpTarget } from '../TagTeamHelpCard';
import { endReason, endTitle, fighterOf } from '../tell';
import { capital } from '../tagTeamEngine';
import type { ClashStep, TagTeamState } from '../types';
import type { Telling } from '../useTelling';
import { SIDES, type Side } from '../viewHelpers';
import { HealthLine, inRing, PowerLine } from './FighterPanel';

/** How the card of one side moves in this step, and the word on it. */
function cardMove(step: ClashStep | null, side: Side): { move: CardAnimState; badge?: string } {
  if (!step) return { move: 'idle' };
  const acts = step.actorSide === side || step.actorSide === 'both';
  const lunge = side === 0 ? 'lunge-right' : 'lunge-left';
  switch (step.kind) {
    case 'reveal': return { move: 'reveal' };
    case 'attack': return acts ? { move: lunge, badge: step.badge } : { move: 'idle' };
    case 'block':
      // A card blocks its own side's attacker, a token protects the one it lies on.
      return step.targetSide === step.actorSide
        ? (acts ? { move: 'blocking', badge: step.badge } : { move: lunge })
        : (acts ? { move: lunge } : { move: 'blocking', badge: step.badge });
    case 'cancel': return acts ? { move: 'acting' } : { move: 'cancelled', badge: step.badge };
    case 'heal':
    case 'power': return acts ? { move: 'buff' } : { move: 'idle' };
    case 'ko': return { move: 'idle' };
    default: return acts ? { move: 'acting', badge: step.kind === 'special' ? step.badge : undefined } : { move: 'idle' };
  }
}

const HITS: Partial<Record<ClashStep['kind'], TargetVfxState>> = { attack: 'hit', block: 'blocked', direct: 'direct', heal: 'heal', power: 'power', special: 'special', ko: 'ko' };

/** The health and the Power of all four, right above the fight. */
export const FightVitals: React.FC<{ telling: Telling; me: Side | null; onHelp: (target: HelpTarget) => void; fallen: readonly string[] }> = ({ telling, me, onHelp, fallen }) => {
  const { view, clash, step, hp, power, hpBefore, powerBefore } = telling;
  return (
    <div className="tt-vitals">
      {SIDES.map((side) => {
        const player = view.players[side];
        const active = clash && (side === 0 ? clash.p1FighterId : clash.p2FighterId);
        return (
          <section key={side} data-side={side}>
            <h3>{side === me ? 'Your team' : `${player.name}’s team`}</h3>
            {player.fighters.map((f, fi) => {
              const hit = step && step.kind !== 'reveal' && step.targetFighterId === f.fighterId ? HITS[step.kind] : undefined;
              return (
                <AnimatedBattleTarget
                  key={f.fighterId} effect={hit ?? 'idle'} effectKey={step?.id}
                  className={`tt-vital${f.fighterId === active ? ' is-active' : ''}${fallen.includes(f.fighterId) ? ' is-out' : ''}`}
                  style={{ '--tt-fighter-color': FIGHTERS[f.fighterId].color } as React.CSSProperties}
                >
                  <button type="button" onClick={() => onHelp({ kind: 'fighter', id: f.fighterId, now: f, back: f.isBear || f.isBroken })} aria-label={`About ${faceName(f)}`}>
                    <img src={FIGHTERS[f.fighterId].portraitUrl} alt="" />
                    <b>{faceName(f)}</b>
                  </button>
                  <HealthLine {...inRing(f, hp[side][fi])} change={hpBefore ? hp[side][fi] - hpBefore[side][fi] : 0} changeKey={step?.id} out={fallen.includes(f.fighterId)} />
                  <PowerLine power={power[side][fi]} change={powerBefore ? power[side][fi] - powerBefore[side][fi] : 0} changeKey={step?.id} short />
                </AnimatedBattleTarget>
              );
            })}
          </section>
        );
      })}
    </div>
  );
};

interface FightSceneProps {
  telling: Telling;
  /** The match as it is now, for the last step of the last turn. */
  state: TagTeamState;
  me: Side | null;
  onHelp: (target: HelpTarget) => void;
}

/** The buttons while a turn is told. */
export const StoryButtons: React.FC<{ telling: Telling }> = ({ telling: { player } }) => (
  <>
    <button type="button" onClick={player.togglePause}>{player.isPaused ? <><Play size={17} aria-hidden="true" /> Go on</> : <><Pause size={17} aria-hidden="true" /> Pause</>}</button>
    <button type="button" onClick={player.stepNext}><StepForward size={17} aria-hidden="true" /> Next step</button>
    <button type="button" className="tt-small" onClick={player.skipToEnd} aria-label="Go to the end of this turn"><SkipForward size={18} aria-hidden="true" /></button>
  </>
);

/** One turn, step by step: both cards, what they do, and the story in words. */
export const FightScene: React.FC<FightSceneProps> = ({ telling, state, me, onHelp }) => {
  const { clash, player, step, view } = telling;
  const story = useRef<HTMLOListElement>(null);
  const told = player.revealedSteps;
  useLayoutEffect(() => {
    const list = story.current;
    if (!list) return;
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    list.scrollTo({ top: list.scrollHeight, behavior: smooth && told.length > 1 ? 'smooth' : 'instant' });
  }, [clash?.no, told.length]);
  // The line below it grows and shrinks, and the last sentence stays in sight.
  useEffect(() => {
    const list = story.current;
    if (!list) return;
    const watch = new ResizeObserver(() => list.scrollTo({ top: list.scrollHeight, behavior: 'instant' }));
    watch.observe(list);
    return () => watch.disconnect();
  }, [clash === null]);
  if (!clash) return null;

  const corner = (side: Side) => {
    const [cardId, flipped, fighterId] = side === 0 ? [clash.p1CardId, clash.p1CardFlipped, clash.p1FighterId] : [clash.p2CardId, clash.p2CardFlipped, clash.p2FighterId];
    const { move, badge } = cardMove(step, side);
    const theme = step && BATTLE_ACTION_THEME[step.kind];
    return (
      <div className="tt-corner" data-side={side}>
        <h4>{capital(fighterOf(view, side, fighterId, me))}</h4>
        <AnimatedActionCard animState={move} animKey={step?.id ?? 'still'} accentColor={theme?.accent} glowColor={theme?.glow} activeBadge={badge}>
          <FightCardView card={ALL_FIGHT_CARDS[cardId]} flipped={flipped} onZoom={() => onHelp({ kind: 'card', id: cardId, flipped })} />
        </AnimatedActionCard>
      </div>
    );
  };

  return (
    <div className="tt-scene">
      <div className="tt-arena">
        {corner(0)}
        <div className="tt-lane"><BattleProjectileLane activeStep={step} stepKey={step?.id ?? 'still'} /></div>
        {corner(1)}
      </div>
      <div className="tt-story">
        <ol ref={story} aria-live="polite">
          {told.map((s, i) => (
            <li key={s.id} data-now={i === told.length - 1 || undefined} style={{ '--tt-step': BATTLE_ACTION_THEME[s.kind].accent } as React.CSSProperties}>
              {renderActionIcon(s.kind, 17)}
              <span>{s.kind === 'ko' && state.winnerIndex !== null ? `${endTitle(state, me)} ${endReason(state, me)}` : s.label}</span>
            </li>
          ))}
        </ol>
        <span className="tt-dots" aria-label={`Step ${told.length} of ${player.totalSteps}`}>
          {Array.from({ length: player.totalSteps }, (_, i) => <i key={i} data-on={i < told.length || undefined} />)}
        </span>
      </div>
    </div>
  );
};
