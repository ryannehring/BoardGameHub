import React from 'react';
import { ChevronDown, ChevronUp, Crown, Flame, MapPin, Swords } from 'lucide-react';
import type { SetupChoreographyResult } from '../../../hub/useSetupChoreography';
import {
  COMPANIONS,
  MINIONS,
  NATION_META,
  REGION_BY_ID,
} from '../mapData';
import type {
  ActionDie,
  ActionDieFace,
  CompanionId,
  ElvenRingId,
  NationId,
  Side,
  WotrState,
} from '../types';
import { ActionDieView, DIE_FACE_META } from '../WotrCardArt';
import { WOTR_CUTOUT_ASSETS } from '../wotrCutoutAssets';
import {
  FP_NATIONS,
  SHADOW_NATIONS,
  actionAdvancePolitics,
  actionDrawEventCard,
  actionHideFellowship,
  actionMoveFellowship,
  actionSummonCharacter,
  canPassActionTurn,
  canSummonCharacter,
  changeFellowshipGuide,
  confirmHuntAllocation,
  endFellowshipPhase,
  enterMordor,
  getEligibleGuides,
  getHuntAllocationBounds,
  getMusterTargetsForNation,
  getReachableRegionsForFellowship,
  getShadowEyesInHuntBox,
  getUnusedDice,
  passActionTurn,
  useElvenRing,
  type CharacterMove,
} from '../wotrEngine';
import {
  groupOf,
  moverName,
  validPlan,
  type Mover,
  type SummonId,
} from '../wotrMovers';
import {
  countWord,
  moverIcon,
  planLabel,
  summonName,
  type MapActionMode,
} from '../viewHelpers';

export interface WotrCommandConsoleProps {
  state: WotrState;
  phaseLabel: Record<WotrState['phase'], string>;
  commandCollapsed: boolean;
  setCommandCollapsed: React.Dispatch<React.SetStateAction<boolean>>;
  canControlSide: (side: Side) => boolean;
  canActActiveSide: boolean;
  activeDie: ActionDie | null;
  selectedDieId: string | null;
  selectActionDie: (dieId: string) => void;
  huntAllocDraft: number;
  setHuntAllocDraft: (n: number) => void;
  mapActionMode: MapActionMode;
  setMapActionMode: (mode: MapActionMode) => void;
  moverChoiceOpen: boolean;
  summonChoice: { dieId: string; who: SummonId } | null;
  characterMovers: Array<{ mover: Mover; targets: string[] }>;
  planChoices: Array<{ mover: Mover; targets: string[] }>;
  consoleChoiceRef: React.RefObject<HTMLDivElement | null>;
  setSelectedRegionId: (rid: string | null) => void;
  commitCharacterPlan: (dieId: string, plan: CharacterMove[]) => void;
  ringPickerId: ElvenRingId | null;
  setRingPickerId: (id: ElvenRingId | null) => void;
  setupAnim: SetupChoreographyResult;
  commitMove: (fn: (s: WotrState) => WotrState) => void;
}

export const WotrCommandConsole: React.FC<WotrCommandConsoleProps> = ({
  state,
  phaseLabel,
  commandCollapsed,
  setCommandCollapsed,
  canControlSide,
  canActActiveSide,
  activeDie,
  selectedDieId,
  selectActionDie,
  huntAllocDraft,
  setHuntAllocDraft,
  mapActionMode,
  setMapActionMode,
  moverChoiceOpen,
  summonChoice,
  characterMovers,
  planChoices,
  consoleChoiceRef,
  setSelectedRegionId,
  commitCharacterPlan,
  ringPickerId,
  setRingPickerId,
  setupAnim,
  commitMove,
}) => {
  return (
    <aside className={`wotr-command-dock ${commandCollapsed ? 'is-collapsed' : ''}`}>
      <div className="wotr-command-dock-head">
        <span className="wotr-command-dock-title">
          <Swords size={13} />
          <span>Command &amp; Dice</span>
          <span className="wotr-command-badge">
            {getUnusedDice(state, state.activeSide).length} dice
          </span>
        </span>
        <button
          type="button"
          className="wotr-dock-collapse-btn"
          onClick={() => setCommandCollapsed((v) => !v)}
          aria-label={commandCollapsed ? 'Expand Command Dock' : 'Collapse Command Dock'}
          title={commandCollapsed ? 'Expand Command & Dice' : 'Collapse to border'}
        >
          {commandCollapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
        </button>
      </div>

      {!commandCollapsed && (
        <div className="wotr-command-dock-body">
          {/* 1. PHASE / DIE COMMAND CONSOLE */}
          <div className="wotr-panel" style={{ borderColor: 'rgba(250, 204, 21, 0.5)' }}>
            <div className="wotr-panel-title">
              <span>COMMAND CONSOLE</span>
              <span style={{ color: '#93c5fd' }}>{phaseLabel[state.phase]}</span>
            </div>

            {/* Phase 2: Fellowship Phase */}
            {state.phase === 'fellowship_phase' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: 12, color: '#e2e8f0', lineHeight: 1.4 }}>
                  Fellowship at <strong>{REGION_BY_ID[state.fellowship.regionId].name}</strong>{' '}
                  (Progress: <strong>{state.fellowship.progress}</strong>, Guide:{' '}
                  <strong>{COMPANIONS[state.fellowship.guideId].name}</strong>).
                </div>

                {canControlSide('fp') ? (
                  <>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {!state.fellowship.revealed &&
                        state.fellowship.mordorStep === null &&
                        state.fellowship.progress > 0 && (
                          <button
                            type="button"
                            className="btn btn-accent btn-sm"
                            onClick={() => setMapActionMode({ type: 'declare_fellowship' })}
                          >
                            📍 Declare Position on Map
                          </button>
                        )}
                      {!state.fellowship.revealed &&
                        state.fellowship.mordorStep === null &&
                        (() => {
                          const r = getReachableRegionsForFellowship(state, state.fellowship.progress);
                          return r.minas_morgul !== undefined || r.morannon !== undefined;
                        })() && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => commitMove((s) => enterMordor(s))}
                          >
                            🌋 Enter Mordor Track!
                          </button>
                        )}
                    </div>

                    {getEligibleGuides(state).length > 1 && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 11.5 }}>
                        <span style={{ color: '#94a3b8' }}>Guide:</span>
                        {getEligibleGuides(state).map((gid) => (
                          <button
                            key={gid}
                            type="button"
                            className={`btn btn-sm ${
                              state.fellowship.guideId === gid ? 'btn-primary' : 'btn-ghost'
                            }`}
                            onClick={() => commitMove((s) => changeFellowshipGuide(s, gid))}
                          >
                            {COMPANIONS[gid].name}
                          </button>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => commitMove((s) => endFellowshipPhase(s))}
                    >
                      Proceed to Hunt Allocation →
                    </button>
                  </>
                ) : (
                  <div style={{ fontSize: 12, color: '#94a3b8' }}>
                    Waiting for Free Peoples to complete the Fellowship Phase…
                  </div>
                )}
              </div>
            )}

            {/* Phase 3: Hunt Allocation */}
            {state.phase === 'hunt_allocation' && (() => {
              const { min, max } = getHuntAllocationBounds(state);
              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ fontSize: 12, color: '#e2e8f0', lineHeight: 1.4 }}>
                    Shadow allocates <strong>{min}–{max}</strong> Action Dice to the Hunt Box before rolling Action Dice.
                  </div>
                  {canControlSide('shadow') ? (
                    <>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {Array.from({ length: max - min + 1 }, (_, i) => min + i).map((n) => (
                          <button
                            key={n}
                            type="button"
                            className={`btn btn-sm ${huntAllocDraft === n ? 'btn-primary' : 'btn-ghost'}`}
                            onClick={() => setHuntAllocDraft(n)}
                          >
                            {n} {n === 1 ? 'Eye' : 'Eyes'}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => commitMove((s) => confirmHuntAllocation(s, huntAllocDraft))}
                      >
                        🎲 Commit {huntAllocDraft} Hunt Die &amp; Roll Action Dice!
                      </button>
                    </>
                  ) : (
                    <div style={{ fontSize: 12, color: '#94a3b8' }}>
                      Waiting for Shadow to allocate Hunt Dice &amp; roll…
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Phase 5: Action Resolution */}
            {state.phase === 'action_resolution' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {!canActActiveSide ? (
                  <div style={{ fontSize: 12, color: '#94a3b8' }}>
                    Waiting for {state.players[state.activeSide].name} to resolve an Action Die…
                  </div>
                ) : !activeDie ? (
                  <div style={{ fontSize: 12, color: '#94a3b8' }}>
                    Select one of your unused Action Dice below.
                  </div>
                ) : (
                  <>
                    <div style={{ fontSize: 12, color: '#fde68a', fontWeight: 700 }}>
                      Selected Die: [{DIE_FACE_META[activeDie.face].label}]
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {/* FP Move / Hide / Separate Fellowship */}
                      {state.activeSide === 'fp' &&
                        !state.fellowship.revealed &&
                        (activeDie.face === 'character' || activeDie.face === 'will_of_the_west') && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => commitMove((s) => actionMoveFellowship(s, activeDie.id))}
                          >
                            💍 Move Fellowship (+1)
                          </button>
                        )}

                      {state.activeSide === 'fp' &&
                        state.fellowship.revealed &&
                        (state.fellowship.guideId === 'strider' ||
                          activeDie.face === 'character' ||
                          activeDie.face === 'will_of_the_west') && (
                          <button
                            type="button"
                            className="btn btn-success btn-sm"
                            onClick={() => commitMove((s) => actionHideFellowship(s, activeDie.id))}
                          >
                            🌿 Hide Fellowship
                          </button>
                        )}

                      {state.activeSide === 'fp' &&
                        state.fellowship.mordorStep === null &&
                        state.fellowship.companions.length > 0 &&
                        (activeDie.face === 'character' || activeDie.face === 'will_of_the_west') && (
                          <select
                            className="setup-input"
                            style={{ width: 'auto', padding: '4px 8px', fontSize: 11.5 }}
                            value=""
                            onChange={(e) => {
                              const cid = e.target.value as CompanionId;
                              if (cid) {
                                setMapActionMode({
                                  type: 'separate_companion',
                                  dieId: activeDie.id,
                                  companionId: cid,
                                });
                              }
                            }}
                          >
                            <option value="">Separate Companion…</option>
                            {state.fellowship.companions.map((cid) => (
                              <option key={cid} value={cid}>
                                {COMPANIONS[cid].name} (Lvl {COMPANIONS[cid].level})
                              </option>
                            ))}
                          </select>
                        )}

                      {/* Crown Aragorn / Summon Gandalf the White / Summon Minions
                          (the player then picks where the character arrives, below or on the map) */}
                      {state.activeSide === 'fp' &&
                        activeDie.face === 'will_of_the_west' &&
                        (['aragorn', 'gandalf_white'] as const).map((hero) => {
                          const chk = canSummonCharacter(state, hero);
                          if (!chk.ok) return null;
                          const isOpen = summonChoice?.who === hero;
                          return (
                            <button
                              key={hero}
                              type="button"
                              className="btn btn-accent btn-sm"
                              aria-expanded={isOpen}
                              aria-controls={isOpen ? 'wotr-summon-choice' : undefined}
                              onClick={() =>
                                setMapActionMode(
                                  isOpen ? null : { type: 'summon', dieId: activeDie.id, who: hero }
                                )
                              }
                            >
                              <Crown size={13} /> Summon {COMPANIONS[hero].name}!
                            </button>
                          );
                        })}

                      {state.activeSide === 'shadow' &&
                        (activeDie.face === 'muster' || activeDie.face === 'muster_army') &&
                        (['saruman', 'witch_king', 'mouth_of_sauron'] as const).map((mId) => {
                          const chk = canSummonCharacter(state, mId);
                          if (!chk.ok) return null;
                          const isOpen = summonChoice?.who === mId;
                          return (
                            <button
                              key={mId}
                              type="button"
                              className="btn btn-accent btn-sm"
                              aria-expanded={isOpen}
                              aria-controls={isOpen ? 'wotr-summon-choice' : undefined}
                              onClick={() =>
                                setMapActionMode(
                                  isOpen ? null : { type: 'summon', dieId: activeDie.id, who: mId }
                                )
                              }
                            >
                              <Flame size={13} /> Summon {MINIONS[mId].name}!
                            </button>
                          );
                        })}

                      {/* Army March / Attack */}
                      {(activeDie.face === 'army' ||
                        activeDie.face === 'muster_army' ||
                        activeDie.face === 'will_of_the_west' ||
                        activeDie.face === 'character' ||
                        (state.activeSide === 'shadow' &&
                          activeDie.face === 'muster' &&
                          state.minions.mouth_of_sauron.status === 'on_map')) && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() =>
                            setMapActionMode({ type: 'move_army', dieId: activeDie.id, fromRegionId: null })
                          }
                        >
                          <Swords size={13} />{' '}
                          {activeDie.face === 'character' ? 'Leader Attack on Map' : 'March / Attack Army'}
                        </button>
                      )}

                      {/* Move Companions (FP) / Move Nazgûl & Minions (Shadow): one die moves any or all of them,
                          each once. The player plans who goes where, then confirms the whole plan */}
                      {((state.activeSide === 'fp' &&
                        (activeDie.face === 'character' || activeDie.face === 'will_of_the_west') &&
                        characterMovers.length > 0) ||
                        (state.activeSide === 'shadow' && activeDie.face === 'character')) && (() => {
                        const canMove = characterMovers.some((m) => m.targets.length > 0);
                        return (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            disabled={!canMove}
                            aria-expanded={moverChoiceOpen}
                            aria-controls={moverChoiceOpen ? 'wotr-mover-choice' : undefined}
                            onClick={() =>
                              setMapActionMode(
                                moverChoiceOpen
                                  ? null
                                  : { type: 'pick_mover', dieId: activeDie.id, regionId: null, plan: [] }
                              )
                            }
                          >
                            {state.activeSide === 'fp' ? '🧭 Move Companions' : '🦇 Move Nazgûl & Minions'}
                            {canMove
                              ? ''
                              : characterMovers.length === 0
                              ? ' (none on the map)'
                              : ' (no legal move)'}
                          </button>
                        );
                      })()}

                      {/* Advance Politics */}
                      {(activeDie.face === 'muster' ||
                        activeDie.face === 'muster_army' ||
                        activeDie.face === 'will_of_the_west') && (
                        <select
                          className="setup-input"
                          style={{ width: 'auto', padding: '4px 8px', fontSize: 11.5 }}
                          value=""
                          onChange={(e) => {
                            const nat = e.target.value as NationId;
                            if (nat) commitMove((s) => actionAdvancePolitics(s, activeDie.id, nat));
                          }}
                        >
                          <option value="">Advance Politics…</option>
                          {(state.activeSide === 'fp' ? FP_NATIONS : SHADOW_NATIONS)
                            .filter((n) => {
                              const p = state.politics[n];
                              return p.step > 1 || (p.step === 1 && p.active);
                            })
                            .map((n) => (
                              <option key={n} value={n}>
                                {NATION_META[n].name} (Step {state.politics[n].step} →{' '}
                                {state.politics[n].step - 1 === 0 ? 'AT WAR' : state.politics[n].step - 1})
                              </option>
                            ))}
                        </select>
                      )}

                      {/* Muster Units (for Nations At War!) */}
                      {(activeDie.face === 'muster' ||
                        activeDie.face === 'muster_army' ||
                        activeDie.face === 'will_of_the_west') && (
                        <select
                          className="setup-input"
                          style={{ width: 'auto', padding: '4px 8px', fontSize: 11.5 }}
                          value=""
                          onChange={(e) => {
                            const [nat, utype] = e.target.value.split(':') as [
                              NationId,
                              'regular' | 'elite' | 'leader'
                            ];
                            if (nat && utype) {
                              setMapActionMode({
                                type: 'muster',
                                dieId: activeDie.id,
                                nation: nat,
                                unitType: utype,
                                firstRegionId: null,
                              });
                            }
                          }}
                        >
                          <option value="">Muster Troops (At War)…</option>
                          {(state.activeSide === 'fp' ? FP_NATIONS : SHADOW_NATIONS)
                            .filter((n) => state.politics[n].step === 0 && getMusterTargetsForNation(state, n).length > 0)
                            .flatMap((n) => {
                              const r = state.reserves[n];
                              const opts: React.ReactElement[] = [];
                              if (r.regular > 0) {
                                opts.push(
                                  <option key={`${n}:regular`} value={`${n}:regular`}>
                                    {NATION_META[n].name}: Regulars ({r.regular} left)
                                  </option>
                                );
                              }
                              if (r.elite > 0) {
                                opts.push(
                                  <option key={`${n}:elite`} value={`${n}:elite`}>
                                    {NATION_META[n].name}: 1 Elite ({r.elite} left)
                                  </option>
                                );
                              }
                              if (r.leader > 0) {
                                opts.push(
                                  <option key={`${n}:leader`} value={`${n}:leader`}>
                                    {NATION_META[n].name}: {state.activeSide === 'fp' ? 'Leader' : 'Nazgûl'} ({r.leader} left)
                                  </option>
                                );
                              }
                              return opts;
                            })}
                        </select>
                      )}

                      {/* Event Die Draw */}
                      {(activeDie.face === 'event' || activeDie.face === 'will_of_the_west') && (
                        <>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() =>
                              commitMove((s) => actionDrawEventCard(s, activeDie.id, 'strategy'))
                            }
                          >
                            📜 Draw Strategy Card
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() =>
                              commitMove((s) => actionDrawEventCard(s, activeDie.id, 'character'))
                            }
                          >
                            📜 Draw Character Card
                          </button>
                        </>
                      )}

                      {/* Pass Turn */}
                      {canPassActionTurn(state) && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => commitMove((s) => passActionTurn(s))}
                        >
                          ⏭️ Pass (Fewer Dice)
                        </button>
                      )}
                    </div>

                    {/* The Character die's plan: who goes where (each character once), then one confirm moves them all */}
                    {moverChoiceOpen &&
                      (mapActionMode?.type === 'pick_mover' || mapActionMode?.type === 'move_character') && (() => {
                        const mode = mapActionMode;
                        const plan = mode.plan;
                        const name = (p: CharacterMove) => moverName({ id: p.who, from: p.from, count: 1 });
                        const removeMove = (i: number) =>
                          setMapActionMode({
                            type: 'pick_mover',
                            dieId: mode.dieId,
                            regionId: null,
                            // A companion who only reached its place with the removed one drops out too.
                            plan: validPlan(state, state.activeSide, plan.filter((_, j) => j !== i)),
                          });
                        return (
                          <div
                            id="wotr-mover-choice"
                            ref={consoleChoiceRef}
                            className="wotr-console-choice"
                            role="group"
                            aria-labelledby="wotr-mover-choice-title"
                          >
                            {plan.length > 0 && (
                              <div className="wotr-mover-plan" aria-label="Planned moves">
                                <div className="wotr-console-choice-title">
                                  Planned for this die ({countWord(plan.length, 'move')})
                                </div>
                                <ul>
                                  {plan.map((p, i) => {
                                    // Companions leaving together travel as far as the best of them, so the group is shown.
                                    const group = state.activeSide === 'fp' ? groupOf(plan.slice(0, i), p) : [];
                                    return (
                                      <li key={`${p.who}-${p.from}-${p.to}-${i}`}>
                                        <span>
                                          {moverIcon(p.who)} <strong>{name(p)}</strong> {REGION_BY_ID[p.from].name} →{' '}
                                          {REGION_BY_ID[p.to].name}
                                          {group.length > 0 && (
                                            <em> with {group.map(name).join(' and ')}</em>
                                          )}
                                        </span>
                                        <button
                                          type="button"
                                          className="btn btn-ghost btn-sm"
                                          aria-label={`Take back ${name(p)}'s move to ${REGION_BY_ID[p.to].name}`}
                                          onClick={() => removeMove(i)}
                                        >
                                          Remove
                                        </button>
                                      </li>
                                    );
                                  })}
                                </ul>
                                <div className="wotr-mover-plan-actions">
                                  <button
                                    type="button"
                                    className="btn btn-success btn-sm"
                                    onClick={() => commitCharacterPlan(mode.dieId, plan)}
                                  >
                                    ✓ {planLabel(plan)}
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    onClick={() =>
                                      setMapActionMode({ type: 'pick_mover', dieId: mode.dieId, regionId: null, plan: [] })
                                    }
                                  >
                                    Clear plan
                                  </button>
                                </div>
                              </div>
                            )}
                            <div id="wotr-mover-choice-title" className="wotr-console-choice-title">
                              {plan.length > 0
                                ? 'Who else moves?'
                                : state.activeSide === 'fp'
                                ? 'Which companions move? One die moves any or all of them, each once.'
                                : 'Which Nazgûl and minions move? One die moves any or all of them, each once.'}
                            </div>
                            <div className="wotr-console-choice-list">
                              {planChoices.length === 0 && (
                                <span className="wotr-console-choice-note">Everyone who can move has a place in the plan.</span>
                              )}
                              {planChoices.map(({ mover, targets }) => {
                                const isPicked =
                                  mode.type === 'move_character' &&
                                  mode.charId === mover.id &&
                                  mode.fromRegionId === mover.from;
                                const isHinted = mode.type === 'pick_mover' && mode.regionId === mover.from;
                                return (
                                  <button
                                    key={`${mover.id}-${mover.from}`}
                                    type="button"
                                    className={`btn btn-sm ${isPicked ? 'btn-primary' : 'btn-ghost'}${
                                      isHinted ? ' is-hinted' : ''
                                    }`}
                                    aria-pressed={isPicked}
                                    disabled={targets.length === 0}
                                    title={
                                      targets.length === 0
                                        ? 'No legal destination'
                                        : `${countWord(targets.length, 'legal destination')}`
                                    }
                                    onClick={() => {
                                      setSelectedRegionId(mover.from);
                                      setMapActionMode({
                                        type: 'move_character',
                                        dieId: mode.dieId,
                                        fromRegionId: mover.from,
                                        charId: mover.id,
                                        plan,
                                      });
                                    }}
                                  >
                                    {moverIcon(mover.id)} {moverName(mover)}
                                    {mover.count > 1 ? ` (1 of ${mover.count})` : ''} ·{' '}
                                    {REGION_BY_ID[mover.from].name}
                                    {targets.length === 0 ? ' (no legal move)' : ''}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}

                    {/* Where a summoned character arrives: every legal region, even when there is only one */}
                    {summonChoice && (
                      <div
                        id="wotr-summon-choice"
                        ref={consoleChoiceRef}
                        className="wotr-console-choice"
                        role="group"
                        aria-labelledby="wotr-summon-choice-title"
                      >
                        <div id="wotr-summon-choice-title" className="wotr-console-choice-title">
                          Where does {summonName(summonChoice.who)} arrive?
                        </div>
                        <div className="wotr-console-choice-list">
                          {canSummonCharacter(state, summonChoice.who).validRegionIds.map((rid) => (
                            <button
                              key={rid}
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => {
                                const { dieId, who } = summonChoice;
                                commitMove((s) => actionSummonCharacter(s, dieId, who, rid));
                              }}
                            >
                              <MapPin size={12} /> {REGION_BY_ID[rid].name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* 2. ACTION DICE, HUNT BOX & ELVEN RINGS */}
          <div className={`wotr-panel ${setupAnim.waveClass('dice', 'slide')}`}>
            <div className="wotr-panel-title">
              <span>ACTION DICE &amp; HUNT BOX</span>
              <span style={{ color: '#fca5a5', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <img
                  src={WOTR_CUTOUT_ASSETS.units.huntTileEye}
                  alt="Hunt Eyes"
                  className="wotr-hunt-tile-sprite"
                  draggable={false}
                />
                {getShadowEyesInHuntBox(state)} Hunt Eyes
              </span>
            </div>

            <div style={{ marginBottom: 8 }}>
              <div style={{ fontSize: 10.5, color: '#93c5fd', fontWeight: 700, marginBottom: 4 }}>
                Free Peoples Dice ({getUnusedDice(state, 'fp').length} unused)
              </div>
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                {state.dice
                  .filter((d) => d.side === 'fp' && !d.inHuntBox)
                  .map((d) => (
                    <ActionDieView
                      key={d.id}
                      side="fp"
                      face={d.face}
                      used={d.used}
                      selected={selectedDieId === d.id}
                      onClick={
                        !d.used && state.activeSide === 'fp'
                          ? () => selectActionDie(d.id)
                          : undefined
                      }
                    />
                  ))}
              </div>
            </div>

            <div style={{ marginBottom: 8 }}>
              <div style={{ fontSize: 10.5, color: '#fca5a5', fontWeight: 700, marginBottom: 4 }}>
                Shadow Dice ({getUnusedDice(state, 'shadow').length} unused)
              </div>
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                {state.dice
                  .filter((d) => d.side === 'shadow' && !d.inHuntBox)
                  .map((d) => (
                    <ActionDieView
                      key={d.id}
                      side="shadow"
                      face={d.face}
                      used={d.used}
                      selected={selectedDieId === d.id}
                      onClick={
                        !d.used && state.activeSide === 'shadow'
                          ? () => selectActionDie(d.id)
                          : undefined
                      }
                    />
                  ))}
              </div>
            </div>

            {/* Elven Rings Row */}
            <div
              style={{
                borderTop: '1px solid rgba(148,163,184,0.2)',
                paddingTop: 7,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div className="wotr-rings-header">
                <span style={{ fontSize: 10.5, fontWeight: 800, color: '#fde68a' }}>
                  ELVEN RINGS OF POWER
                </span>
                <div className="wotr-rings-row">
                  {state.rings.map((r, ringIdx) => {
                    const usable =
                      state.phase === 'action_resolution' &&
                      !state.ringUsedThisTurn &&
                      r.owner === state.activeSide &&
                      canActActiveSide &&
                      activeDie !== null;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        className={setupAnim.waveClass('dice', 'drop')}
                        disabled={!usable}
                        onClick={() => setRingPickerId(ringPickerId === r.id ? null : r.id)}
                        title={`${r.name} — Owner: ${
                          r.owner === 'fp' ? 'Free Peoples' : r.owner === 'shadow' ? 'Shadow' : 'Used'
                        }`}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          padding: '2px 7px',
                          borderRadius: 99,
                          fontSize: 10.5,
                          fontWeight: 800,
                          opacity: r.owner === 'removed' ? 0.3 : 1,
                          border: `1px solid ${
                            r.owner === 'fp' ? '#60a5fa' : r.owner === 'shadow' ? '#f87171' : '#475569'
                          }`,
                          background: ringPickerId === r.id ? 'rgba(250,204,21,0.25)' : 'rgba(15,23,42,0.8)',
                          color: '#f8fafc',
                          cursor: usable ? 'pointer' : 'default',
                          ...setupAnim.itemStyle('dice', ringIdx, 75),
                        }}
                      >
                        <img
                          src={`/assets/wotr/tokens/ring_${r.id}.webp`}
                          alt={r.name}
                          style={{ width: 15, height: 15, borderRadius: '50%' }}
                        />
                        {r.id.toUpperCase()}
                      </button>
                    );
                  })}
                </div>
              </div>

              {ringPickerId && activeDie && (
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span style={{ fontSize: 10.5, color: '#fde68a' }}>Change die to:</span>
                  {(state.activeSide === 'fp'
                    ? (['character', 'army', 'muster', 'event', 'muster_army'] as ActionDieFace[])
                    : (['character', 'army', 'muster', 'event', 'muster_army', 'eye'] as ActionDieFace[])
                  ).map((f) => (
                    <button
                      key={f}
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: '2px 6px', fontSize: 10.5 }}
                      onClick={() => commitMove((s) => useElvenRing(s, ringPickerId, activeDie.id, f))}
                    >
                      {DIE_FACE_META[f].label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
