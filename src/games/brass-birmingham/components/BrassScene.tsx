import React, { useState } from 'react';
import { CombatCutsceneModal } from '../../../hub/CombatCutsceneShell';
import { listNames } from '../../../hub/words';
import { BRASS_ASSETS } from '../assets';
import { INDUSTRY_META, tileTitle } from '../data';
import { cityName, pointsText, sceneText } from '../tell';
import type { BrassCutsceneEvent, BrassState } from '../types';

/** Long enough to read what was sold, and what it has brought. */
const SALE_MS = 6000;

interface BrassSceneProps {
  state: BrassState;
  event: BrassCutsceneEvent;
  youId: string | null;
  onClose: () => void;
  onOff: () => void;
  onPeek: (peeking: boolean) => void;
}

/** A pop-up about something big: a good sale, or the points after the canals. */
export const BrassScene: React.FC<BrassSceneProps> = ({ state, event, youId, onClose, onOff, onPeek }) => {
  const [peeking, setPeeking] = useState(false);
  const { kicker, title, text } = sceneText(state, event, youId);
  const nameOf = (id: string) => (id === youId ? 'You' : state.players.find((p) => p.id === id)?.name ?? '');
  const count = event.kind === 'era-scoring';
  const { industryType: type, incomeGained = 0, vpGained = 0, moneyGained = 0 } = event;
  const owners = state.players.filter((p) => event.cleared?.some((c) => c.playerId === p.id)).sort((a, b) => Number(b.id === youId) - Number(a.id === youId));

  return (
    <CombatCutsceneModal
      kicker={kicker} title={title} subtitle={text} accentColor={event.actorColor ?? '#fbbf24'} stay={count} autoCloseMs={count ? undefined : SALE_MS} className="bb-scene"
      peekBoard={peeking} onClose={onClose} onDisableCutscenes={onOff} continueLabel={count ? 'On to the railways' : 'Continue'}
      onTogglePeek={() => {
        setPeeking(!peeking);
        onPeek(!peeking);
      }}
      leftSide={type && {
        roleLabel: nameOf(event.actorId ?? '') || event.actorName || '', name: tileTitle(type, event.industryLevel ?? 1), sublabel: event.locationName, accentColor: event.actorColor,
        imageUrl: BRASS_ASSETS.industries[type],
        stats: [
          ...(moneyGained > 0 ? [{ label: 'At once', value: `+£${moneyGained}`, tone: 'gold' as const }] : []),
          ...(incomeGained > 0 ? [{ label: 'Income', value: `+£${incomeGained} a round`, tone: 'good' as const }] : []),
          ...(vpGained > 0 ? [{ label: 'At the next count', value: pointsText(vpGained), tone: 'gold' as const }] : []),
        ],
      }}
    >
      {count && (
        <>
          <table className="bb-count">
            <thead><tr><th>Points for</th><th>Canals</th><th>Buildings</th><th>In all</th></tr></thead>
            <tbody>
              {event.scoringEntries?.map((row) => (
                <tr key={row.playerId} data-you={row.playerId === youId || undefined} style={{ '--p': row.color } as React.CSSProperties}>
                  <th>{nameOf(row.playerId)}</th><td>+{row.linkVp}</td><td>+{row.industryVp}</td><td>{row.vpAfter}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {owners.length > 0 && (
            <div className="bb-gone">
              <h3>These buildings leave the map</h3>
              <ul>
                {owners.map((p) => (
                  <li key={p.id} style={{ '--p': p.color } as React.CSSProperties}>
                    <b>{nameOf(p.id)}:</b> {listNames(event.cleared!.filter((c) => c.playerId === p.id).map((c) => `${INDUSTRY_META[c.type].label.toLowerCase()} in ${cityName(c.locationId)}`))}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </CombatCutsceneModal>
  );
};
