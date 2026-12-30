import React from 'react';
import { Check, MapPin } from 'lucide-react';
import { CLAN_META, IRELAND_MISSION_BACK, missionArt, SCOTLAND_MISSION_BACK, tileArt, towerBonusArt } from './assets';
import { computeFinalScores, isMove } from './engine';
import { irelandMissionById, irelandProgress, missionSpots } from './missions';
import { REBIRTH_DELUXE_ASSETS } from './rebirthCutoutAssets';
import { missionStatus, pointsText, tellEntry } from './story';
import type { RebirthState } from './types';

const clanColor = (game: RebirthState, seat: number) => ({ '--cc': CLAN_META[game.players[seat]!.clan].color }) as React.CSSProperties;

/* ==================== MISSIONS ==================== */

const Mission: React.FC<{ image: string; title: string; text: string; met?: boolean; picked?: boolean; spots: readonly string[]; onShow?: (hexIds: readonly string[]) => void; action?: React.ReactNode; children: React.ReactNode }> = ({
  image, title, text, met, picked, spots, onShow, action, children,
}) => (
  <li className="rb-mission" data-met={met || undefined} data-picked={picked || undefined}>
    <img src={image} alt="" />
    <div>
      <strong>{title}</strong>
      <p>{text}</p>
      {children}
    </div>
    {action ?? (onShow && spots.length > 0 && (
      <button type="button" className="rb-btn" aria-label={`Show on the map: ${title}`} onClick={() => onShow(spots)}><MapPin size={17} aria-hidden="true" /> Map</button>
    ))}
  </li>
);

export const MissionsPanel: React.FC<{
  game: RebirthState;
  /** Whose secret missions are shown, or null. */
  seat: number | null;
  you: number | null;
  /** The player chooses one public mission that pays double. */
  doubling?: { picked: string | null; onPick: (id: string) => void } | null;
  onShow: (hexIds: readonly string[]) => void;
}> = ({ game, seat, you, doubling, onShow }) => {
  const scotland = game.mapId === 'scotland';
  const secret = seat === null ? [] : game.players[seat]!.privateMissions;
  const nameOf = (s: number) => (s === you ? 'You' : game.players[s]!.name);
  return (
    <div className="rb-missions">
      {seat === null && scotland && (
        <section>
          <h3>Secret missions</h3>
          <p>Whoever places a tile next to a cathedral draws one and tells nobody. They count at the end.</p>
        </section>
      )}
      {seat !== null && !doubling && (
        <section>
          <h3>{secret.length ? 'Your secret missions' : 'Secret missions'}</h3>
          {secret.length === 0 && <p>{scotland ? 'Place a tile next to a cathedral, and you draw your first one. Nobody else sees it.' : 'You draw one at the round tower with a mission card on its sign.'}</p>}
          {secret.length > 0 && (
            <ul>
              {secret.map((id, i) => {
                const m = missionStatus(game, seat, id, you);
                return (
                  <Mission key={`${id}-${i}`} image={missionArt(id)} title={m.title} text={m.description} met={m.met} spots={missionSpots(game.mapId, id)} onShow={onShow}>
                    <small>{m.met ? <><Check size={15} strokeWidth={3} aria-hidden="true" /> Done as it stands: {pointsText(m.points)} at the end</> : `Not yet. ${pointsText(m.points)} at the end`}{m.progress && <span>{m.progress}</span>}</small>
                  </Mission>
                );
              })}
            </ul>
          )}
        </section>
      )}
      {!scotland && (
        <section>
          <h3>{doubling ? 'Which mission pays you double?' : 'Public missions'}</h3>
          {!doubling && <p>Everybody can complete them. Whoever is first gets more.</p>}
          <ul>
            {game.publicMissions.map(({ missionId, firstWinner, laterWinners, doubledBy }) => {
              const { title, description, firstPoints, laterPoints } = irelandMissionById(missionId);
              const done = [...(firstWinner === null ? [] : [firstWinner]), ...laterWinners];
              const mine = seat !== null && done.includes(seat);
              const twice = seat !== null && doubledBy.includes(seat) ? 2 : 1;
              const progress = seat === null || mine ? null : irelandProgress(game, seat, missionId);
              return (
                <Mission
                  key={missionId} image={missionArt(missionId)} title={title} text={description} met={mine} picked={doubling?.picked === missionId} spots={missionSpots(game.mapId, missionId)} onShow={onShow}
                  action={doubling && (
                    <button type="button" className="rb-btn" aria-pressed={doubling.picked === missionId} disabled={mine} onClick={() => doubling.onPick(missionId)}>{mine ? 'Done' : doubling.picked === missionId ? 'Chosen' : 'Choose'}</button>
                  )}
                >
                  <small>
                    {mine ? <><Check size={15} strokeWidth={3} aria-hidden="true" /> You have done it</>
                      : firstWinner === null ? `${firstPoints * twice} points for the first, ${laterPoints * twice} after that` : `${pointsText(laterPoints * twice)} for everybody else now`}
                    {twice === 2 && !mine && ', doubled for you'}
                    {progress && <span>You have {Math.min(progress.have, progress.need)} of {progress.need}</span>}
                  </small>
                  {(done.length > 0 || doubledBy.length > 0) && (
                    <small className="rb-who">
                      {done.map((s, i) => <i key={s} style={clanColor(game, s)}>{i === 0 ? '1st: ' : ''}{nameOf(s)}</i>)}
                      {doubledBy.map((s) => <i key={`x2-${s}`} style={clanColor(game, s)}>×2: {nameOf(s)}</i>)}
                    </small>
                  )}
                </Mission>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
};

/* ==================== POINTS ==================== */

export const PointsPanel: React.FC<{
  game: RebirthState;
  /** Whose secret missions may be counted. */
  seat: number | null;
  you: number | null;
  /** The end has been told, so the totals may be shown. */
  counted: boolean;
}> = ({ game, seat, you, counted }) => {
  const scotland = game.mapId === 'scotland';
  const now = computeFinalScores(game).scores;
  const seats = game.players.map((p) => p.id);
  const totalOf = (s: number) => now.find((x) => x.seat === s)!;
  const count = (image: string, n: number, one: string) => <span><img src={image} alt="" /> {n} {one}{n === 1 ? '' : 's'}</span>;
  return (
    <ul className="rb-points">
      {(counted ? [...seats].sort((a, b) => Number(game.winners.includes(b)) - Number(game.winners.includes(a)) || totalOf(b).total - totalOf(a).total) : seats).map((s) => {
        const p = game.players[s]!;
        const sum = totalOf(s);
        const castles = sum.castles / 5;
        const open = counted || s === seat || p.privateMissions.length === 0;
        const more = sum.total - p.score - (open ? 0 : sum.missions);
        return (
          <li key={s} style={clanColor(game, s)} data-turn={(game.phase !== 'game-over' && s === game.activePlayer) || undefined}>
            <header>
              <img src={tileArt(p.clan, 'back')} alt="" data-glide-spot={`supply-${s}`} />
              <strong>{s === you ? 'You' : p.name}</strong>
              <b>{counted ? sum.total : p.score}</b>
            </header>
            <p>
              {count(REBIRTH_DELUXE_ASSETS.castles[p.clan], castles, 'castle')}
              {scotland ? count(REBIRTH_DELUXE_ASSETS.cathedrals[p.clan], p.visitedCathedrals.length, 'cathedral') : count(towerBonusArt('pts3'), p.visitedTowers.length, 'round tower')}
              {count(scotland ? SCOTLAND_MISSION_BACK : IRELAND_MISSION_BACK, p.privateMissions.length, 'secret mission')}
              {game.phase !== 'game-over' && count(tileArt(p.clan, 'back'), p.supply.length + p.hand.length, 'tile')}
              {!scotland && game.phase !== 'game-over' && <span>and {p.clanBoardTiles.length} set aside for towers</span>}
            </p>
            {game.phase !== 'game-over' && more > 0 && <small>If it ended now: {open ? '' : 'at least '}{p.score + more}</small>}
            {counted && sum.missionDetails.length > 0 && (
              <ul>{sum.missionDetails.map((m, i) => <li key={i} data-met={m.completed || undefined}>{m.title}<b>{m.completed ? `+${m.points}` : '0'}</b></li>)}</ul>
            )}
          </li>
        );
      })}
    </ul>
  );
};

/* ==================== WHAT HAPPENED ==================== */

export const LogPanel: React.FC<{ game: RebirthState; you: number | null }> = ({ game, you }) => (
  <ol className="rb-log">
    {game.log.map((entry, i) => (
      <li key={game.log.length - i} style={isMove(entry) ? clanColor(game, entry.seat) : undefined}>{tellEntry(game, entry, you)}</li>
    ))}
  </ol>
);
