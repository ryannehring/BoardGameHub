import React from 'react';
import { CombatCutsceneModal } from '../../hub/CombatCutsceneShell';
import { getTwistCardUrl } from './assets';
import { getActiveUnfinishedRacers, getPlayer, getRacer, getRacerDisplayName, isSittingOutFinale } from './engine';
import { RacerArt } from './RacerArt';
import type { CutsceneEvent, CutsceneKind, MagicalAthleteState } from './types';

/** Pop-ups with something to read stay up longer than the usual two seconds. */
const READ_MS: Partial<Record<CutsceneKind, number>> = { twist: 5000, twist_result: 5000, elimination: 3500 };

const RacerLine: React.FC<{ state: MagicalAthleteState; id: string; text: string; out: boolean }> = ({ state, id, text, out }) => {
  const racer = getRacer(state, id);
  if (!racer) return null;
  const owner = getPlayer(state, racer.ownerId);
  return (
    <li className={out ? 'is-out' : undefined} style={{ borderColor: owner?.color }}>
      <RacerArt racerId={racer.racerId} isWeremouth={racer.isWeremouth} size={44} />
      <div>
        <strong>{getRacerDisplayName(state, racer)}</strong> <span>({owner?.name})</span>
        <b>{text}</b>
      </div>
    </li>
  );
};

interface RaceCutsceneProps {
  scene: CutsceneEvent;
  state: MagicalAthleteState;
  peekBoard: boolean;
  onTogglePeek: () => void;
  onDisableCutscenes: () => void;
  onClose: () => void;
}

export const RaceCutscene: React.FC<RaceCutsceneProps> = ({ scene, state, ...controls }) => {
  const names = (racers: typeof state.activeRacers) => racers.map((r) => getRacerDisplayName(state, r)).join(', ');
  const out = state.activeRacers.filter((r) => r.eliminated && !isSittingOutFinale(state, r));
  const racing = getActiveUnfinishedRacers(state);
  return (
    <CombatCutsceneModal
      {...controls}
      key={scene.id}
      stay={scene.kind === 'victory'}
      autoCloseMs={READ_MS[scene.kind]}
      kicker={scene.badgeText ?? 'RACE EVENT'}
      title={scene.title}
      subtitle={scene.subtitle}
      accentColor={scene.accentColor}
      continueLabel={scene.kind === 'victory' ? 'View Final Board' : 'Continue'}
    >
        {scene.kind === 'twist' && scene.twistId ? (
          <div style={{ textAlign: 'center', padding: '12px 0' }}>
            <img
              src={getTwistCardUrl(scene.twistId)}
              alt={scene.title}
              style={{
                width: 'min(440px, 100%)',
                aspectRatio: '560 / 308',
                objectFit: 'contain',
                borderRadius: 12,
                boxShadow: '0 10px 26px rgba(0, 0, 0, 0.5)',
              }}
              draggable={false}
            />
          </div>
        ) : scene.outcomes ? (
          <>
            {scene.notes && (
              <ul className="ma-twist-notes">
                {scene.notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            )}
            <ul className="ma-outcomes">
              {scene.outcomes.map((o) => (
                <RacerLine key={o.instanceId} state={state} id={o.instanceId} text={o.text} out={o.out} />
              ))}
            </ul>
          </>
        ) : (
          <div className="ma-cutscene-vs">
            {scene.leftRacerId && (
              <div className="ma-cs-card">
                <RacerArt racerId={scene.leftRacerId} size={86} />
                <strong>{scene.leftName}</strong>
                <span>{scene.leftLabel}</span>
                <div className="ma-cs-stat">{scene.leftStat}</div>
              </div>
            )}
            {scene.rightRacerId && (
              <div className="ma-cs-card">
                <RacerArt
                  racerId={scene.rightRacerId}
                  isWeremouth={scene.useWeremouthToken}
                  size={86}
                />
                <strong>{scene.rightName}</strong>
                <span>{scene.rightLabel}</span>
                <div className="ma-cs-stat">{scene.rightStat}</div>
              </div>
            )}
          </div>
        )}
      {(scene.kind === 'elimination' || scene.outcomes?.some((o) => o.out)) && state.phase === 'racing' && (
        <p className="ma-still-racing">
          <span>Out: {names(out)}</span>
          <strong>Still racing: {names(racing)}</strong>
        </p>
      )}
    </CombatCutsceneModal>
  );
};
