import React from 'react';
import { Info, RotateCcw, RotateCw } from 'lucide-react';
import type { SetupChoreographyResult } from '../../../hub/useSetupChoreography';
import {
  BOARD_ART,
  CASTLE_TOWER_ART,
  FACTION_CARD_ART,
  FACTION_FIG_ART,
  MADNESS_CHIP_ART,
  REGION_ART,
  SHIELD_ART,
  STARTING_BATTLE_ART,
  TEA_CLOTH_BOARD_ART,
  WONDER_FIG_ART,
  WONDERLAND_MAP_CANVAS_ART,
} from '../assets';
import {
  FACTION_COLOR,
  FACTION_NAME,
  FORGE_SPACES,
  REGION_NAME,
  REGION_ORDER,
  rewardLabel,
  wonderById,
} from '../data';
import { breakdown, crossesHead, moveDir, unitsInRegion } from '../engine';
import type { Action, Chip, FactionId, RegionId, TeaCard, WonderState } from '../types';
import { ChipToken, TeaPlateCard, type ZoomItem } from '../WonderlandVisuals';
import { ringPlateStyle, ringStandeeStyle, spot, type BattleFx } from '../viewHelpers';

export function TeaTable({
  game,
  picked,
  locked,
  isPhone,
  setupAnim,
  onPick,
  onZoom,
}: {
  game: WonderState;
  picked: number | null;
  locked: boolean;
  isPhone: boolean;
  setupAnim?: Pick<SetupChoreographyResult, 'waveClass' | 'itemStyle'>;
  onPick: (index: number) => void;
  onZoom: (item: ZoomItem) => void;
}) {
  const active = game.players[game.active];
  const isPoisonPending = game.pending?.kind === 'poison';
  const canPickPlate = !locked && ((game.phase === 'tea' && !game.pending) || isPoisonPending);
  const ccw = active ? moveDir(active.faction) === -1 : false;

  return (
    <div className={`ww-table ww-tea-stage ${setupAnim ? setupAnim.waveClass('tea', 'slide') : ''}`}>
      <div className="ww-tea-backdrop" aria-hidden="true">
        <img src={TEA_CLOTH_BOARD_ART} alt="" />
        <div className="ww-tea-scrim" />
      </div>

      <div className="ww-head-badge" title="Crossing the Head refills empty cups and rolls the Shard Die">
        <span>{isPhone ? 'Head' : 'Head of Table'}</span>
      </div>

      {active ? (
        <div
          className="ww-dir-badge"
          style={{ borderColor: FACTION_COLOR[active.faction] }}
          title={ccw ? 'Alice walks counter-clockwise' : 'Walks clockwise around the Tea Party table'}
        >
          {ccw ? <RotateCcw size={13} /> : <RotateCw size={13} />}
          <span>
            {isPhone ? '' : `${FACTION_NAME[active.faction]} · `}
            {ccw ? 'Counter-Clockwise' : 'Clockwise'}
          </span>
        </div>
      ) : null}

      <div className="ww-plates">
        {game.plates.map((plate, index) => {
          const crosses =
            !!active &&
            !!plate.card &&
            crossesHead(active.pos, index, moveDir(active.faction), game.plates.length);
          const isLegal = canPickPlate && Boolean(plate.card) && (!isPoisonPending || !plate.poison);
          return (
            <TeaPlateCard
              key={index}
              card={plate.card}
              round={game.round}
              poison={plate.poison}
              picked={picked === index}
              crosses={crosses}
              locked={!isLegal}
              legal={isLegal}
              poisonMode={isPoisonPending}
              style={isPhone ? ringPlateStyle(index) : spot(index, game.plates.length)}
              tapInspect={isPhone}
              onPick={() => plate.card && onPick(index)}
              onZoom={onZoom}
            />
          );
        })}
      </div>

      {game.players.map((player, index) => {
        const atHead = player.pos < 0;
        const posStyle = isPhone
          ? atHead
            ? { left: `${29 + index * 10.5}%`, top: '58%' }
            : ringStandeeStyle(player.pos)
          : atHead
          ? { left: `${40 + index * 6.5}%`, top: '49%' }
          : spot(player.pos, game.plates.length);
        const offsetX = atHead ? 0 : (index - 1.5) * 9;
        return (
          <div
            key={player.id}
            className={`ww-standee${atHead ? ' is-at-head' : ''}${player.id === game.active ? ' is-active' : ''}`}
            style={{
              ...posStyle,
              marginLeft: `${offsetX}px`,
              '--fc': FACTION_COLOR[player.faction],
            } as React.CSSProperties}
            title={`${player.name} (${FACTION_NAME[player.faction]})`}
          >
            <img src={FACTION_FIG_ART[player.faction]} alt={player.name} />
          </div>
        );
      })}
    </div>
  );
}

export function WarTable({
  game,
  battleFx,
  onInspectChip,
  onInspectRegion,
}: {
  game: WonderState;
  battleFx: BattleFx | null;
  onInspectChip: (chip: Chip, ownerFaction?: FactionId) => void;
  onInspectRegion: (region: RegionId) => void;
}) {
  const battle = game.battle;
  const region = battle?.region ?? game.token;
  const tile = region ? game.tiles[region] : null;
  const regionBg = region ? REGION_ART[region] : BOARD_ART;

  return (
    <div className="ww-table ww-war-stage">
      <div className="ww-war-bg" aria-hidden="true">
        <img src={regionBg} alt="" />
        <div className="ww-war-scrim" />
      </div>

      <div className="ww-war">
        <div className="ww-war-head">
          <div>
            <p className="ww-kicker">
              {battle ? `War Battle in ${REGION_NAME[battle.region]}` : 'Preparing Next Battle'}
            </p>
            <div className="ww-war-title-row">
              <h2 className="ww-region-name">{region ? REGION_NAME[region] : 'War Phase'}</h2>
              {region ? (
                <button
                  type="button"
                  className="ww-btn ww-btn-sm"
                  onClick={() => onInspectRegion(region)}
                  aria-label={`Inspect ${REGION_NAME[region]}`}
                >
                  <Info size={13} /> Region Info
                </button>
              ) : null}
            </div>
          </div>

          <div className="ww-war-head-right">
            {battleFx ? (
              <div className={`ww-draw-callout is-${battleFx.tone}`} role="status">
                {battleFx.label}
              </div>
            ) : null}

            {tile ? (
              <div className="ww-tile-badge" title="Region VP by Round (I / II / III)">
                {tile.map((value, index) => (
                  <span key={index} className={index === game.round - 1 ? 'is-now' : ''}>
                    <small>{index === 0 ? 'I' : index === 1 ? 'II' : 'III'}</small>
                    <b>{value}</b>
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        </div>

        {battle ? (
          <>
            <div className="ww-track" aria-label="Battle track">
              {Array.from({ length: 26 }, (_, strength) => {
                const here = battle.participants.filter((seat) => (battle.strength[seat] ?? 0) === strength);
                const isForge = FORGE_SPACES.includes(strength);
                return (
                  <div key={strength} className={isForge ? 'ww-cell is-forge' : 'ww-cell'}>
                    <span className="ww-cell-num">{strength}</span>
                    {isForge ? <span className="ww-forge-dot" title="Forge space">⚒</span> : null}
                    <span className="ww-dots">
                      {here.map((seat) => {
                        const f = game.players[seat]?.faction ?? 'alice';
                        return (
                          <img
                            key={seat}
                            src={FACTION_FIG_ART[f]}
                            alt={game.players[seat]?.name ?? ''}
                            className="ww-track-fig"
                            style={{ borderColor: FACTION_COLOR[f] }}
                            title={`${game.players[seat]?.name}: ${strength}`}
                          />
                        );
                      })}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="ww-fighters">
              {battle.participants.map((seat) => {
                const player = game.players[seat];
                if (!player) return null;
                const busted = battle.busted.includes(seat);
                const halted = battle.halted.includes(seat);
                const isActiveDrawer = battle.pulse === seat && !busted && !halted;
                const isJustBusted = battleFx?.bustSeat === seat;
                const status = busted ? 'BUST' : halted ? 'HALTED' : isActiveDrawer ? 'DRAWING' : 'READY';
                return (
                  <div
                    key={seat}
                    className={[
                      'ww-fighter',
                      busted ? 'is-bust' : halted ? 'is-halt' : '',
                      isActiveDrawer ? 'is-pulse-turn' : '',
                      isJustBusted ? 'is-just-busted' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    style={{ '--fc': FACTION_COLOR[player.faction] } as React.CSSProperties}
                  >
                    <div className="ww-fighter-id">
                      <img src={FACTION_FIG_ART[player.faction]} alt={player.name} className="ww-fighter-fig" />
                      <div>
                        <strong style={{ color: FACTION_COLOR[player.faction] }}>{player.name}</strong>
                        <span className={`ww-status-pill is-${status.toLowerCase()}`}>{status}</span>
                      </div>
                    </div>

                    <div className="ww-fighter-str">
                      <b>{battle.strength[seat] ?? 0}</b>
                      <small>STR</small>
                    </div>

                    <div className="ww-fighter-meta">
                      <span className="ww-mad-meter" title="Madness Track (4 = Bust)">
                        <img src={MADNESS_CHIP_ART[1]} alt="Madness" />
                        <span>{player.madnessTrack.length}/4</span>
                      </span>
                      <span className="ww-shield-pill" title={`Shield ${player.shield}`}>
                        <img src={SHIELD_ART[player.shield]} alt={player.shield} />
                      </span>
                    </div>

                    <div className="ww-fighter-chips">
                      {player.active.length === 0 ? (
                        <span className="ww-sub">No active chips drawn yet</span>
                      ) : (
                        player.active.map((chip) => (
                          <ChipToken
                            key={chip.id}
                            chip={chip}
                            players={game.players}
                            fallbackFaction={player.faction}
                            size="md"
                            className={battleFx?.chipId === chip.id ? 'is-just-drawn' : ''}
                            onClick={() => onInspectChip(chip, player.faction)}
                          />
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}

export function RegionStrip({
  game,
  locked,
  setupAnim,
  onRegion,
  onInspectRegion,
}: {
  game: WonderState;
  locked: boolean;
  setupAnim?: Pick<SetupChoreographyResult, 'waveClass' | 'itemStyle'>;
  onRegion: (region: RegionId) => void;
  onInspectRegion: (region: RegionId) => void;
}) {
  const choosing =
    game.pending?.kind === 'supporters' ||
    game.pending?.kind === 'figure' ||
    game.pending?.kind === 'castle' ||
    (game.phase === 'venture' && !game.pending);

  const targetActionTag =
    game.pending?.kind === 'supporters'
      ? 'Deploy Supporters'
      : game.pending?.kind === 'figure'
        ? 'Place Wonder'
        : game.pending?.kind === 'castle'
          ? 'Build Castle'
          : game.phase === 'venture' && !game.pending
            ? 'Deploy Leader'
            : null;

  return (
    <div
      className="ww-regions ww-map-cloth-frame"
      style={{ backgroundImage: `url(${WONDERLAND_MAP_CANVAS_ART})` }}
    >
      {REGION_ORDER.map((region, regionIdx) => {
        const quiet = game.closed === region;
        const tile = game.tiles[region];
        const castleSeat = game.pending?.kind === 'castle' ? game.pending.seat : null;
        const castleBlocked =
          castleSeat != null &&
          (game.players[castleSeat]?.castles.includes(region) ||
            (game.players[castleSeat]?.castles.length ?? 0) >= 5);
        const isCurrent = game.battle?.region === region || game.token === region;
        const clickable = choosing && !quiet && !castleBlocked && !locked;

        return (
          <div
            key={region}
            className={`ww-region-cell ${setupAnim ? setupAnim.waveClass('regions', 'drop') : ''}`}
            style={setupAnim?.itemStyle('regions', regionIdx, 85)}
          >
            <button
              type="button"
              className={[
                'ww-region',
                quiet ? 'is-quiet' : '',
                isCurrent ? 'is-now' : '',
                clickable ? 'is-target' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              disabled={!clickable}
              onClick={() => onRegion(region)}
            >
              <div className="ww-region-art">
                <img src={REGION_ART[region]} alt={REGION_NAME[region]} loading="lazy" />
                <div className="ww-region-scrim" />
                {game.token === region ? (
                  <img
                    src={STARTING_BATTLE_ART}
                    alt="Starting Battle"
                    className="ww-start-sword"
                    title="Starting Battle Region"
                  />
                ) : null}
                {clickable && targetActionTag ? (
                  <span className="ww-region-cta-pill">{targetActionTag}</span>
                ) : null}
                {tile && !quiet ? (
                  <span className="ww-region-vp" title="VP for Rounds I / II / III">
                    {tile.map((v, i) => (
                      <b key={i} className={i === game.round - 1 ? 'is-cur' : ''}>
                        {v}
                      </b>
                    ))}
                  </span>
                ) : null}
              </div>

              <div className="ww-region-body">
                <strong>{REGION_NAME[region]}</strong>
                {quiet ? (
                  <span className="ww-region-quiet">Quiet (&lt;5P)</span>
                ) : (
                  <div className="ww-region-presence">
                    {game.players.map((player) => {
                      const units = unitsInRegion(player, region);
                      const castle = player.castles.includes(region);
                      const hasLeader = player.leaderRegion === region;
                      const wondersHere = player.wonders.filter((w) => w.region === region);
                      if (!units && !castle && !hasLeader && wondersHere.length === 0) return null;
                      return (
                        <span
                          key={player.id}
                          className="ww-presence-pill"
                          style={{ borderColor: FACTION_COLOR[player.faction] }}
                          title={`${player.name}: ${units} total units${hasLeader ? ', Leader' : ''}${castle ? ', Castle' : ''}`}
                        >
                          {hasLeader ? (
                            <img src={FACTION_FIG_ART[player.faction]} alt="Leader" className="ww-p-fig" />
                          ) : (
                            <i className="ww-p-dot" style={{ background: FACTION_COLOR[player.faction] }} />
                          )}
                          <span>{units}</span>
                          {castle ? (
                            <img
                              src={CASTLE_TOWER_ART}
                              alt="Castle"
                              className="ww-p-castle ww-inline-tok"
                            />
                          ) : null}
                          {wondersHere.map((w) => (
                            <img
                              key={w.id}
                              src={WONDER_FIG_ART[w.id]}
                              alt={w.id}
                              className="ww-p-fig"
                              title={wonderById(w.id)?.name}
                            />
                          ))}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            </button>

            <button
              type="button"
              className="ww-region-info-btn"
              aria-label={`Inspect ${REGION_NAME[region]} details`}
              title={`Inspect ${REGION_NAME[region]}`}
              onClick={() => onInspectRegion(region)}
            >
              <Info size={12} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function TeaConfirm({
  card,
  hatter,
  refill,
  setRefill,
  isPhone,
  onTake,
}: {
  card: TeaCard;
  hatter: boolean;
  refill: boolean;
  setRefill: (value: boolean) => void;
  isPhone: boolean;
  onTake: (action: Extract<Action, { type: 'take' | 'hatter' }>) => void;
}) {
  const halves: Array<0 | 1 | undefined> = card.choice ? [0, 1] : [undefined];
  const corrupts: Array<boolean | undefined> = card.corrupt ? [true, false] : [undefined];
  return (
    <>
      {hatter ? (
        <label className="ww-check">
          <input type="checkbox" checked={refill} onChange={(event) => setRefill(event.target.checked)} />
          Hatter Power: Refill &amp; take free
        </label>
      ) : null}
      {halves.flatMap((half) =>
        corrupts.map((corrupt) => {
          const label = [
            half != null && isPhone && card.choice
              ? card.choice[half].map(rewardLabel).join(' + ')
              : half == null ? 'Draft This Cup' : half === 0 ? 'Take First Choice' : 'Take Second Choice',
            corrupt == null ? '' : corrupt ? '+ Roll Shards' : '(No Shards)',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <button
              key={`${half ?? 'x'}-${String(corrupt)}`}
              type="button"
              className="ww-go ww-battle-btn"
              onClick={() => onTake({ type: refill && hatter ? 'hatter' : 'take', plate: 0, half, corrupt })}
            >
              {label}
            </button>
          );
        })
      )}
    </>
  );
}

export function ScoreSheet({ game, onAgain }: { game: WonderState; onAgain: () => void }) {
  return (
    <div className="ww-score ww-card">
      <h2>Final Scores — Ruler of Wonderland</h2>
      <div className="ww-score-rows">
        {game.ranking.map((row, index) => {
          const player = game.players[row.seat];
          const score = breakdown(game, row.seat);
          if (!player) return null;
          return (
            <article key={row.seat} className={index === 0 ? 'is-winner' : ''}>
              <div className="ww-score-who">
                <img src={FACTION_CARD_ART[player.faction]} alt={FACTION_NAME[player.faction]} />
                <div>
                  <strong>
                    #{index + 1} {player.name}
                  </strong>
                  <small>{FACTION_NAME[player.faction]}</small>
                </div>
              </div>
              <span>{score.vp} battles</span>
              <span>
                {score.castles} × {score.castleValue} castles
              </span>
              <span>{score.quests} quests</span>
              <span className="is-neg">−{score.shards} shards</span>
              <b className="ww-score-total">{score.total} VP</b>
            </article>
          );
        })}
      </div>
      <button type="button" className="ww-go" onClick={onAgain}>
        Play Again
      </button>
    </div>
  );
}
