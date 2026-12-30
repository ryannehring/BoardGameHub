import React, { useRef } from 'react';
import { TvTable, type TvTableProps } from '../../hub/tvRoom';
import { CLAN_META, IRELAND_MISSION_BACK, SCOTLAND_MISSION_BACK, missionArt, tileArt, towerBonusArt } from './assets';
import { TOWER_BONUS_META } from './engine';
import { mapById } from './maps';
import { irelandMissionById } from './missions';
import { RebirthMap, type RebirthMapProps } from './RebirthMap';
import { REBIRTH_DELUXE_ASSETS } from './rebirthCutoutAssets';
import { tellEntry } from './story';
import { lastMove, seatStatus, tvPrompt } from './tvStatus';
import type { RebirthState, TowerBonusId } from './types';
import './rebirthTv.css';

const clanColor = (game: RebirthState, seat: number) => CLAN_META[game.players[seat]!.clan].color;

const PublicMissions: React.FC<{ game: RebirthState }> = ({ game }) => (
  <section>
    <h2>Public missions <small>Whoever is first gets more</small></h2>
    <ul className="rb-tv-missions">
      {game.publicMissions.map((pm) => {
        const def = irelandMissionById(pm.missionId);
        const winners = pm.firstWinner === null ? [] : [pm.firstWinner, ...pm.laterWinners];
        return (
          <li key={pm.missionId}>
            <img src={missionArt(pm.missionId)} alt={def.title} />
            <div>
              {winners.map((seat, i) => <b key={seat} style={{ background: clanColor(game, seat) }}>{i === 0 ? '1st ' : ''}{game.players[seat]!.name}</b>)}
              {pm.doubledBy.map((seat) => <img key={seat} src={tileArt(game.players[seat]!.clan, 'x2')} alt={`Doubled for ${game.players[seat]!.name}`} />)}
              {winners.length === 0 && pm.doubledBy.length === 0 ? <span>Nobody yet</span> : null}
            </div>
          </li>
        );
      })}
    </ul>
  </section>
);

const TOWER_ORDER: TowerBonusId[] = ['extra-tile', 'draw3', 'double', 'set13', 'private-mission', 'pts3'];

const Towers: React.FC = () => (
  <section>
    <h2>Round towers <small>Your first tile next to one brings what its sign shows</small></h2>
    <ul className="rb-tv-towers">
      {TOWER_ORDER.map((id) => <li key={id}><img src={towerBonusArt(id)} alt="" /><strong>{TOWER_BONUS_META[id].name}</strong></li>)}
    </ul>
  </section>
);

const Castles: React.FC<{ game: RebirthState }> = ({ game }) => {
  // With two players some of them are covered.
  const castles = mapById(game.mapId).hexes.filter((hex) => hex.terrain === 'castle' && !game.board[hex.id]);
  const held = (seat?: number) => castles.filter((hex) => game.castleOwners[hex.id] === seat);
  const names = (list: typeof castles) => list.map((hex) => hex.name!.replace(/ Castle$/, '')).join(', ');
  return (
    <section>
      <h2>Castles <small>5 points each at the end</small></h2>
      <ul className="rb-tv-castles">
        {game.players.map((p) => (
          <li key={p.id} style={{ '--cc': CLAN_META[p.clan].color } as React.CSSProperties}>
            <img src={REBIRTH_DELUXE_ASSETS.castles[p.clan]} alt="" />
            <strong>{p.name}</strong>
            <span>{names(held(p.id)) || 'None yet'}</span>
          </li>
        ))}
      </ul>
      {held().length > 0 && <p>{held().length} {held().length === 1 ? 'belongs' : 'belong'} to nobody yet</p>}
    </section>
  );
};

const Cathedrals: React.FC<{ game: RebirthState }> = ({ game }) => (
  <section>
    <h2>Cathedrals <small>Your first tile next to one brings a secret mission</small></h2>
    <ul className="rb-tv-cathedrals">
      {mapById(game.mapId).hexes.filter((hex) => hex.terrain === 'cathedral').map((hex) => (
        <li key={hex.id}>
          <strong>{hex.name!.replace(/ Cathedral$/, '')}</strong>
          {(game.cathedralStacks[hex.id] ?? []).map((seat) => <img key={seat} src={REBIRTH_DELUXE_ASSETS.cathedrals[game.players[seat]!.clan]} alt={game.players[seat]!.name} />)}
        </li>
      ))}
    </ul>
  </section>
);

export const RebirthTvTable: React.FC<
  Pick<TvTableProps, 'roomId' | 'connected' | 'menu' | 'showJoin' | 'onShowJoin'> & {
    game: RebirthState;
    mapProps: Omit<RebirthMapProps, 'canvasRef' | 'className' | 'style'>;
    /** By seat, as soon as the points of the end have been counted. */
    totals: ReadonlyMap<number, number> | null;
  }
> = ({ game, mapProps, totals, ...room }) => {
  const canvas = useRef<HTMLDivElement>(null);
  const prompt = tvPrompt(game);
  const last = lastMove(game);
  const scotland = game.mapId === 'scotland';
  return (
    <TvTable
      {...room}
      gameType="rebirth" kicker="Rebirth" phase={mapById(game.mapId).name} accent="#86d98a" background={REBIRTH_DELUXE_ASSETS.celticSeaBg}
      prompt={{
        title: prompt.title, text: prompt.text,
        color: prompt.player ? CLAN_META[prompt.player.clan].color : undefined, image: prompt.player ? tileArt(prompt.player.clan, 'back') : undefined,
      }}
      side={(
        <section className="rb-tv-last">
          <h2>Last tile</h2>
          {last ? (
            <div>
              <img src={tileArt(last.player.clan, last.kind)} alt="" />
              <p>
                <strong style={{ color: CLAN_META[last.player.clan].color }}>{last.player.name}</strong>
                <b>{last.title}</b>
                <span>{last.text}</span>
              </p>
            </div>
          ) : <p>No tile lies on the map yet.</p>}
        </section>
      )}
      log={game.log.slice(0, 6).map((entry, i) => ({ id: game.log.length - i, text: tellEntry(game, entry, null) }))}
      board={(
        <div className="rb-tv-table">
          <div className="rb-tv-map" inert><RebirthMap {...mapProps} canvasRef={canvas} /></div>
          <div className="rb-tv-info">
            {scotland ? <><Castles game={game} /><Cathedrals game={game} /></> : <><PublicMissions game={game} /><Towers /></>}
          </div>
        </div>
      )}
      seats={game.players.map((p) => ({
        id: p.id, name: p.name, color: CLAN_META[p.clan].color, image: tileArt(p.clan, 'back'),
        detail: p.standIn ? 'The computer plays' : p.ai ? 'Computer' : CLAN_META[p.clan].name,
        status: seatStatus(game, p), active: prompt.player?.id === p.id,
        stats: [
          { label: totals ? 'Points in the end' : 'Points', value: totals?.get(p.id) ?? p.score },
          {
            label: 'Castles', value: Object.values(game.castleOwners).filter((owner) => owner === p.id).length,
            icon: <img src={REBIRTH_DELUXE_ASSETS.castles[p.clan]} alt="" />,
          },
          ...(scotland ? [] : [{ label: 'Towers', value: p.visitedTowers.length }]),
          { label: 'Secret missions', value: p.privateMissions.length, icon: <img src={scotland ? SCOTLAND_MISSION_BACK : IRELAND_MISSION_BACK} alt="" /> },
          ...(game.phase === 'game-over' ? [] : [{ label: 'Tiles left', value: p.supply.length + p.hand.length }]),
        ],
        // Tiles set off from here.
        extra: <i className="rb-tv-spot" data-glide-spot={`supply-${p.id}`} aria-hidden="true" />,
      }))}
    />
  );
};
