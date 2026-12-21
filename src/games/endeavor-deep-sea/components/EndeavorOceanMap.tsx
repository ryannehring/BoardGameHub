import React from 'react';
import { Compass, Info } from 'lucide-react';
import type { SetupChoreographyResult } from '../../../hub/useSetupChoreography';
import { COLUMN_LETTERS, DEPTH_NAMES, FIELD_META, rewardText, zoneFor } from '../data';
import { legalColsForDepth, legalColsForZone } from '../engine';
import type { HelpTarget } from '../EndeavorHelpCard';
import { OceanZoneTile, type ZoneDirectActions, type ZoomSpec } from '../EndeavorVisuals';
import type {
  ActionChoice,
  EndeavorState,
  GameAction,
  PlacedZone,
  ScenarioDef,
  ZoneDef,
} from '../types';

export interface EndeavorOceanMapProps {
  game: EndeavorState;
  scenario: ScenarioDef;
  isPhone: boolean;
  setupAnim: SetupChoreographyResult;
  selectedZoneId: string | null;
  setSelectedZoneId: (id: string) => void;
  selectedPlaced: PlacedZone | null;
  selectedDef: ZoneDef | null;
  canActLocally: boolean;
  topPending: EndeavorState['pending'][number] | null;
  activeTravelStep: { stepIndex: number; choice: ActionChoice } | null;
  reachableZoneIds: Set<string>;
  selectedVesselId: string | null;
  selectedDiscoverZone: string | null;
  zoneDirectActionsMap: Record<string, ZoneDirectActions>;
  dispatch: (action: GameAction) => void;
  setZoomSpec: (z: ZoomSpec) => void;
  setHelpTarget: (t: HelpTarget) => void;
}

export const EndeavorOceanMap: React.FC<EndeavorOceanMapProps> = ({
  game,
  scenario,
  isPhone,
  setupAnim,
  selectedZoneId,
  setSelectedZoneId,
  selectedPlaced,
  selectedDef,
  canActLocally,
  topPending,
  activeTravelStep,
  reachableZoneIds,
  selectedVesselId,
  selectedDiscoverZone,
  zoneDirectActionsMap,
  dispatch,
  setZoomSpec,
  setHelpTarget,
}) => {
  return (
    <section className={`eds-ocean-panel ${setupAnim.waveClass('board', 'slide')}`}>
      <div className="eds-ocean-head">
        <div className="eds-ocean-title">
          <Compass size={15} />
          <strong>Modular Ocean Map</strong>
          <small>
            {game.zones.length} Zones · {isPhone ? 'Tap a zone to see it below' : 'Click glowing tiles or action chips directly on the board'}
          </small>
        </div>
        <div className="eds-depth-decks">
          {([1, 2, 3, 4, 5] as const).filter((d) => !scenario.printed?.removeDepths?.includes(d)).map((d) => (
            <span key={d} className="eds-deck-chip" title={DEPTH_NAMES[d]}>
              D{d}: <b>{game.zoneDecks[d].length}</b>
            </span>
          ))}
        </div>
      </div>

      <div
        className={`eds-ocean-grid ${scenario.columns > 5 ? 'is-wide' : ''}`}
        style={scenario.columns === 5 ? undefined : ({ '--eds-cols': scenario.columns } as React.CSSProperties)}
      >
        {/* Column Headers A-E */}
        <div className="eds-grid-corner" />
        {Array.from({ length: scenario.columns }, (_, col) => (
          <div key={col} className="eds-col-head">
            Col {COLUMN_LETTERS[col]}
          </div>
        ))}

        {/* Depth Rows 1..5 */}
        {([1, 2, 3, 4, 5] as const)
          .filter((d) => {
            const maxPlaced = Math.max(...game.zones.map((z) => z.depth), 2);
            return d <= Math.min(5, maxPlaced + 1) && !scenario.printed?.removeDepths?.includes(d);
          })
          .map((depth) => (
            <React.Fragment key={depth}>
              <div className={`eds-depth-label d-${depth}`} title={DEPTH_NAMES[depth]}>
                <b>D{depth}</b>
                <small>{DEPTH_NAMES[depth].split(' ')[0]}</small>
              </div>
              {Array.from({ length: scenario.columns }, (_, col) => {
                const placedIdx = game.zones.findIndex((z) => z.depth === depth && z.col === col);
                const placed = placedIdx >= 0 ? game.zones[placedIdx] : undefined;
                if (placed) {
                  const isTravelTarget = Boolean(
                    activeTravelStep && reachableZoneIds.has(placed.zoneId)
                  );
                  const isLaunchTarget = Boolean(
                    canActLocally && topPending?.kind === 'pick-launch' && placed.depth === 1
                  );
                  const directActions = zoneDirectActionsMap[placed.zoneId];

                  return (
                    <OceanZoneTile
                      key={`${col}-${depth}`}
                      state={game}
                      placed={placed}
                      selected={selectedZoneId === placed.zoneId}
                      highlightTravel={isTravelTarget}
                      highlightLaunch={isLaunchTarget}
                      zoneActions={directActions}
                      className={setupAnim.waveClass('zones', 'drop')}
                      style={setupAnim.itemStyle('zones', placedIdx, 75)}
                      onSelect={() => {
                        if (isPhone) {
                          setSelectedZoneId(placed.zoneId);
                          return;
                        }
                        if (isLaunchTarget) {
                          dispatch({ type: 'choose-launch', zoneId: placed.zoneId });
                          return;
                        }
                        if (isTravelTarget && selectedVesselId && activeTravelStep) {
                          dispatch({
                            type: 'do-travel',
                            vesselId: selectedVesselId,
                            targetZoneId: placed.zoneId,
                            stepIndex: activeTravelStep.stepIndex,
                          });
                          setSelectedZoneId(placed.zoneId);
                          return;
                        }
                        setSelectedZoneId(placed.zoneId);
                      }}
                      onDirectDive={(stepIndex, siteId) => {
                        setSelectedZoneId(placed.zoneId);
                        dispatch({
                          type: 'do-dive',
                          zoneId: placed.zoneId,
                          stepIndex,
                          ...(siteId ? { siteId } : {}),
                        });
                      }}
                      onDirectSonar={(trackId, stepIndex) => {
                        setSelectedZoneId(placed.zoneId);
                        dispatch({ type: 'do-sonar', zoneId: placed.zoneId, trackId, stepIndex });
                      }}
                      onDirectConserve={(siteId, stepIndex) => {
                        setSelectedZoneId(placed.zoneId);
                        dispatch({ type: 'do-conserve', zoneId: placed.zoneId, siteId, stepIndex });
                      }}
                      onDirectJournal={(siteId, journalId, stepIndex) => {
                        setSelectedZoneId(placed.zoneId);
                        dispatch({
                          type: 'do-journal',
                          zoneId: placed.zoneId,
                          siteId,
                          journalId,
                          stepIndex,
                        });
                      }}
                      onZoom={setZoomSpec}
                      onInspect={() => setHelpTarget({ kind: 'zone', placed })}
                    />
                  );
                }

                const fitsHere = (zid: string) =>
                  topPending?.kind === 'discover-place' &&
                  zoneFor(game, zid).depth === depth &&
                  legalColsForZone(game, zid, topPending.ignoreAbove).includes(col);
                const discoverCandidateId =
                  canActLocally && topPending?.kind === 'discover-place'
                    ? (selectedDiscoverZone && fitsHere(selectedDiscoverZone)
                        ? selectedDiscoverZone
                        : topPending.drawnIds.find(fitsHere) ?? null)
                    : null;
                const canPlaceSelectedDiscover = Boolean(discoverCandidateId);
                const canDiscoverHere = legalColsForDepth(game, depth).includes(col);

                return (
                  <button
                    key={`${col}-${depth}`}
                    type="button"
                    className={`eds-zone-empty ${canPlaceSelectedDiscover ? 'is-placeable' : ''} ${canDiscoverHere ? 'is-open' : ''}`}
                    disabled={!canPlaceSelectedDiscover}
                    onClick={() => {
                      if (discoverCandidateId) {
                        dispatch({
                          type: 'discover-place',
                          zoneId: discoverCandidateId,
                          col,
                        });
                      }
                    }}
                  >
                    {discoverCandidateId ? (
                      <span>
                        {isPhone ? '+ ' : `+ ${zoneFor(game, discoverCandidateId).name} (`}
                        {COLUMN_LETTERS[col]}{depth}{isPhone ? '' : ')'}
                      </span>
                    ) : (
                      <small>{COLUMN_LETTERS[col]}{depth}</small>
                    )}
                  </button>
                );
              })}
            </React.Fragment>
          ))}
      </div>

      {/* Phone: the selected map tile, enlarged to full width */}
      {isPhone && selectedPlaced ? (
        <OceanZoneTile
          state={game}
          placed={selectedPlaced}
          selected={false}
          className="eds-zone-focus"
          onSelect={() => setHelpTarget({ kind: 'zone', placed: selectedPlaced })}
          onZoom={setZoomSpec}
          onInspect={() => setHelpTarget({ kind: 'zone', placed: selectedPlaced })}
        />
      ) : null}

      {/* Compact Selected Zone Footer Bar */}
      {selectedPlaced && selectedDef ? (
        <div className="eds-zone-footer-bar">
          <div className="eds-zone-footer-info">
            <strong>
              {selectedDef.name} <span>(D{selectedDef.depth} · Col {COLUMN_LETTERS[selectedPlaced.col]})</span>
            </strong>
            <span>
              <b>Arrival:</b> {selectedDef.arrivalBonus.map(rewardText).join(', ') || 'None'}
            </span>
            {selectedDef.diveCount ? (
              <span>
                <b>🤿 Dive:</b> {selectedPlaced.diveTokens.length}/{selectedDef.diveCount}
              </span>
            ) : null}
            {selectedDef.journalSites.length > 0 ? (
              <span>
                <b>📓</b>{' '}
                {selectedDef.journalSites
                  .map((j) => `${FIELD_META[j.field].glyph}${selectedPlaced.discs[j.id] !== undefined ? '✓' : ''}`)
                  .join(' ')}
              </span>
            ) : null}
            {selectedDef.conserveSites.length > 0 ? (
              <span>
                <b>🐢</b>{' '}
                {selectedDef.conserveSites
                  .map(
                    (c) =>
                      `${c.cost}🧬→${c.rewards.map(rewardText).join('+') || 'Discover'}${selectedPlaced.discs[c.id] !== undefined ? '✓' : ''}`
                  )
                  .join(' · ')}
              </span>
            ) : null}
            {selectedDef.specialRule ? (
              <span className="eds-insp-special">★ {selectedDef.specialRule}</span>
            ) : null}
          </div>
          <button
            type="button"
            className="eds-btn eds-btn-xs"
            onClick={() => setHelpTarget({ kind: 'zone', placed: selectedPlaced })}
          >
            <Info size={12} /> Zone Details
          </button>
        </div>
      ) : null}
    </section>
  );
};
