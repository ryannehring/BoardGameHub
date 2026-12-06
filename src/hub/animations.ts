/**
 * Shared Board Game Hub Animations Barrel.
 * Any game in `src/games/*` can import reusable dice rolls, card shake/lunge
 * wrappers, attack/block/heal/power VFX overlays, projectile lanes, and
 * step-by-step combat sequencers from here.
 */
export { RollingCustomDie, RollingDie } from './RollingDie';
export type {
  CustomDieOutcome,
  DieValue,
  RollingCustomDieProps,
  RollingDieProps,
} from './RollingDie';

export {
  AnimatedActionCard,
  AnimatedBattleTarget,
  BATTLE_ACTION_THEME,
  BattleProjectileLane,
  BattleStepBanner,
  BattleVfxOverlay,
  defaultStepDurationMs,
  renderActionIcon,
  useBattleStepPlayer,
} from './BattleEffects';
export type {
  AnimatedActionCardProps,
  AnimatedBattleTargetProps,
  BattleActionKind,
  BattlePlaybackSpeed,
  BattleProjectileLaneProps,
  BattleStep,
  BattleStepBannerProps,
  BattleStepPlayerControls,
  BattleVfxOverlayProps,
  CardAnimState,
  TargetVfxState,
  UseBattleStepPlayerOptions,
} from './BattleEffects';
