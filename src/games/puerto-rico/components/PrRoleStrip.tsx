import React from 'react';
import { Crown, ZoomIn } from 'lucide-react';
import { AnimatedActionCard } from '../../../hub/animations';
import type { SetupChoreographyResult } from '../../../hub/useSetupChoreography';
import { PR_ASSETS, ROLES, SETUP_BY_PLAYERS } from '../data';
import { selectRole } from '../puertoRicoEngine';
import { PuertoRicoState } from '../types';
import { PRHelpTarget } from '../PuertoRicoHelpCard';

interface PrRoleStripProps {
  state: PuertoRicoState;
  canControlCurrent: boolean;
  currentActorIndex: number;
  isPhone: boolean;
  setupAnim: SetupChoreographyResult;
  onMutate: (fn: (s: PuertoRicoState) => PuertoRicoState) => void;
  onSelectHelpTarget: (target: PRHelpTarget | null) => void;
}

export const PrRoleStrip: React.FC<PrRoleStripProps> = ({
  state,
  canControlCurrent,
  currentActorIndex,
  isPhone,
  setupAnim,
  onMutate,
  onSelectHelpTarget,
}) => (
  <section className="pr-panel pr-role-strip-panel" aria-label="Role Cards">
    <div className="pr-section-head">
      <span className="pr-section-title">
        <Crown size={12} /> Role Cards — Round {state.round} (
        {state.rolesChosenThisRound + (state.activeRole ? 1 : 0)}/
        {SETUP_BY_PLAYERS[state.players.length].rolesPerRound} Drafted)
      </span>
      <span className="pr-section-meta">
        {state.phase === 'select_role' && canControlCurrent
          ? 'Glowing gold roles are available to draft — unpicked roles accumulate Doubloons!'
          : 'Click the zoom icon on any role card to inspect its rules'}
      </span>
    </div>

    <div className="pr-role-strip">
      {state.rolesInGame.map((rid, roleIdx) => {
        const def = ROLES[rid];
        const isAvailable = state.availableRoles.includes(rid);
        const isActiveRole = state.activeRole === rid;
        const coins = state.roleDoubloons[rid] ?? 0;
        const canPick = state.phase === 'select_role' && canControlCurrent && isAvailable;

        return (
          <div
            key={rid}
            className={setupAnim.waveClass('roles', 'deal')}
            style={setupAnim.itemStyle('roles', roleIdx, 70)}
          >
            <AnimatedActionCard
              animState={isActiveRole ? 'acting' : 'idle'}
              animKey={state.lastActionEvent?.id}
              accentColor={def.accentColor}
              glowColor={`${def.accentColor}99`}
              activeBadge={isActiveRole ? 'ACTIVE' : null}
            >
              <div
                className={`pr-role-card${canPick ? ' is-pickable' : ''}${
                  isActiveRole ? ' is-active' : !isAvailable ? ' is-used' : ''
                }`}
                title={`${def.name}: ${def.actionSummary} | Privilege: ${def.privilegeSummary}`}
              >
                <button
                  type="button"
                  className="pr-card-hit-btn"
                  disabled={!canPick && !isPhone}
                  onClick={() => {
                    if (isPhone) {
                      onSelectHelpTarget({ kind: 'role', def });
                      return;
                    }
                    if (!canPick) return;
                    onMutate((s) => selectRole(s, currentActorIndex, rid));
                  }}
                >
                  <div className="pr-role-art">
                    <img src={def.imageUrl} alt={def.name} />
                    {coins > 0 && (
                      <span
                        className="pr-role-coin-stack"
                        title={`+${coins} Doubloon bonus when drafted`}
                      >
                        <img src={PR_ASSETS.coin1} alt="Doubloon" />+{coins}
                      </span>
                    )}
                    {!isAvailable && !isActiveRole && (
                      <span className="pr-role-used-stamp">Drafted</span>
                    )}
                  </div>
                  <div className="pr-role-foot">
                    <div className="pr-role-name">{def.name}</div>
                    <div className="pr-role-priv">{def.privilegeSummary}</div>
                  </div>
                </button>
                <button
                  type="button"
                  className="pr-inspect-dot"
                  style={{ top: 66, bottom: 'auto', right: 5 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectHelpTarget({ kind: 'role', def });
                  }}
                  aria-label={`Inspect ${def.name}`}
                  title={`Inspect ${def.name}`}
                >
                  <ZoomIn size={11} />
                </button>
              </div>
            </AnimatedActionCard>
          </div>
        );
      })}
    </div>
  </section>
);
