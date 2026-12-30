import React from 'react';
import { TilePicture } from '../BrassBoard';
import { BRASS_ASSETS } from '../assets';
import { INDUSTRY_META, INDUSTRY_TILES, ROMAN, tileTitle } from '../data';
import { estimateCurrentEraScoring, getLowestTileDef, getPlayerIncomeLevel } from '../engine';
import { canalOrRailway, earnsText, incomeAfter, incomeChange, linksText, logText, newsGroups, pointsText } from '../tell';
import type { BrassState, IndustryTileDef, PlayerState } from '../types';
import { INDUSTRY_ORDER } from '../viewHelpers';
import { Price } from './BrassNext';
import { Back, BrassWindow } from './BrassWindow';

/** "£14 and 1 coal". */
export const costText = ({ cost, coalCost, ironCost }: IndustryTileDef): string =>
  [`£${cost}`, coalCost ? `${coalCost} coal` : '', ironCost ? `${ironCost} iron` : ''].filter(Boolean).join(' + ');

const PlayerTabs: React.FC<{ state: BrassState; shown: string; youId: string | null; onPlayer: (id: string) => void }> = ({ state, shown, youId, onPlayer }) => (
  <div className="bb-tabs" role="group" aria-label="Whose tiles">
    {state.players.map((p) => (
      <button key={p.id} type="button" aria-pressed={p.id === shown} style={{ '--p': p.color } as React.CSSProperties} onClick={() => onPlayer(p.id)}>{p.id === youId ? 'You' : p.name}</button>
    ))}
  </div>
);

/** What somebody can still build: the lowest level of each kind first. */
export const BrassStock: React.FC<{ state: BrassState; player: PlayerState; youId: string | null; onPlayer: (id: string) => void; onClose: () => void }> = ({ state, player, youId, onPlayer, onClose }) => {
  const you = player.id === youId;
  const income = getPlayerIncomeLevel(player);
  return (
    <BrassWindow
      title={you ? 'Your tiles' : `${player.name}’s tiles`} wide onClose={onClose} footer={<Back label="Back to the game" onBack={onClose} />}
      text={`${you ? 'You have' : `${player.name} has`} £${player.money}, ${earnsText(income, you)} every round, ${pointsText(player.vp)} and ${linksText(player.linksRemaining, state)} left. Of each kind, only the lowest level can be built. Develop takes it away so you can build the better ones below.`}
    >
      <PlayerTabs state={state} shown={player.id} youId={youId} onPlayer={onPlayer} />
      <div className="bb-stock" style={{ '--courtyard': `url(${BRASS_ASSETS.matCourtyard})` } as React.CSSProperties}>
        {INDUSTRY_ORDER.map((type) => {
          const next = getLowestTileDef(player, type);
          const left = (def: IndustryTileDef) => player.mat[type].find((s) => s.tileDefId === def.id)?.remaining ?? 0;
          return (
            <section key={type}>
              <h3>
                {next && <TilePicture type={type} level={next.level} color={player.color} size={48} />}
                <span>{next ? tileTitle(type, next.level) : INDUSTRY_META[type].label}<small>{next ? `${costText(next)}. ${pointsText(next.vp)}, ${incomeChange(incomeAfter(player, next.incomeSteps))}` : 'All of them are built.'}</small></span>
              </h3>
              <ul>
                {INDUSTRY_TILES[type].filter((def) => left(def) > 0).map((def) => (
                  <li key={def.id} data-next={def === next || undefined}>
                    <b>{ROMAN[def.level]}</b> {left(def)} left<small><Price def={def} />, {pointsText(def.vp)}</small>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </BrassWindow>
  );
};

export const BrassStandings: React.FC<{ state: BrassState; youId: string | null; onPlayer: (id: string) => void; onClose: () => void }> = ({ state, youId, onPlayer, onClose }) => {
  const now = estimateCurrentEraScoring(state);
  const over = state.phase === 'game-over';
  const links = canalOrRailway(state);
  return (
    <BrassWindow
      title="Standings" onClose={onClose} footer={<Back label="Back to the game" onBack={onClose} />}
      text={over ? undefined : `In the order of this round. Whoever spends least money begins the next one.`}
    >
      <ol className="bb-standings">
        {state.turnOrder.map((id) => {
          const p = state.players.find((q) => q.id === id)!;
          const { linkVp, industryVp, total } = now[id];
          const you = id === youId;
          return (
            <li key={id} style={{ '--p': p.color } as React.CSSProperties}>
              <h3>{you ? 'You' : p.name} <strong>{pointsText(p.vp)}</strong></h3>
              {!over && <p>{total === 0 ? 'Nothing would count yet.' : `If it were counted now, ${total} more: ${linkVp} for ${links}s, ${industryVp} for buildings.`}</p>}
              <p>{you ? 'You have' : 'Has'} £{p.money} and {earnsText(getPlayerIncomeLevel(p), you)} every round. {over ? '' : `Spent £${p.spentThisRound} in this round. ${linksText(p.linksRemaining, state)} left.`}</p>
              <button type="button" onClick={() => onPlayer(id)}>{you ? 'Your' : 'Their'} tiles</button>
            </li>
          );
        })}
      </ol>
    </BrassWindow>
  );
};

/** Everything since the start, the newest first. */
export const BrassLog: React.FC<{ state: BrassState; youId: string | null; onClose: () => void }> = ({ state, youId, onClose }) => {
  const groups = newsGroups(state.log);
  const when = (i: number) => groups[i] && `${groups[i][0].era === 'canal' ? 'Canals' : 'Railways'}, round ${groups[i][0].round}`;
  return (
    <BrassWindow title="What happened" onClose={onClose} footer={<Back label="Back to the game" onBack={onClose} />}>
      <ol className="bb-log">
        {groups.map((group, i) => (
          <li key={group[0].id} style={{ '--p': state.players.find((p) => p.id === group[0].actorId)?.color ?? 'transparent' } as React.CSSProperties}>
            {when(i) !== when(i - 1) && <h3>{when(i)}</h3>}
            <p>{group.map((entry) => logText(entry, state, youId)).join(' ')}</p>
          </li>
        ))}
      </ol>
    </BrassWindow>
  );
};
