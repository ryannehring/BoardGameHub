import React from 'react';
import { X } from 'lucide-react';
import { CombatCutsceneModal, HotkeysGuideModal, type HotkeySpec } from '../../hub/CombatCutsceneShell';
import { TableDialog } from '../../hub/TableDialog';
import { personOf } from '../../hub/words';
import {
  AID_TIES_ART, AID_TOWERS_ART, BOARD_ISLAND_ART, CLAN_META, missionArt, SCOTLAND_MISSION_BACK, tileArt, towerBonusArt,
} from './assets';
import { isMove, TOWER_BONUS_META } from './engine';
import { mapById } from './maps';
import { irelandMissionById, tileInfluence, tileLabel } from './missions';
import { REBIRTH_DELUXE_ASSETS } from './rebirthCutoutAssets';
import { housesText, missionsDrawn, missionStatus, pointsText, sceneKind, sceneTitle, settlementOf, tellMove } from './story';
import type { HexDef, MapDef, MapId, MoveRecord, RebirthState, SettlementSize, TileKind, TowerBonusId } from './types';

/* ==================== WHAT LIES ON THE MAP ==================== */

const SIGN_PX = 46;
/** A space as it is printed on the board. */
const Sign: React.FC<{ map: MapDef; hex: HexDef }> = ({ map, hex }) => {
  const width = SIGN_PX / (map.hexRadiusPct / 100) / 1.08;
  const height = (width * 2240) / 1500;
  return (
    <i
      className="rb-sign" aria-hidden="true"
      style={{
        backgroundImage: `url(${BOARD_ISLAND_ART[map.id]})`, backgroundSize: `${width}px ${height}px`,
        backgroundPosition: `${SIGN_PX / 2 - (hex.xPct / 100) * width}px ${SIGN_PX / 2 - (hex.yPct / 100) * height}px`,
      }}
    />
  );
};

/** For the most houses in a full settlement. A single space pays its houses. */
const PRIZES: Record<Exclude<SettlementSize, 'small'>, string> = {
  medium: 'The most houses win 5 points, the second most 3. Alone in it: 8.',
  large: 'The most houses win 8 points, the second most 5. Alone in it: 13.',
  sprawling: 'The most houses win 12 points, then 8 and 5. Alone in it: 25.',
};

const tilesText = (n: number) => `${n} tile${n === 1 ? '' : 's'}`;

/** How many tiles everybody has next to a castle, and how many of them are Food or Energy: now, or right after an earlier move. */
function tilesAround(game: RebirthState, hexId: string, after = Infinity) {
  const later = game.log.filter(isMove).filter((m) => m.n > after).map((m) => m.hexId);
  const near = (mapById(game.mapId).neighbors[hexId] ?? []).filter((id) => !later.includes(id));
  return game.players.map((p) => {
    const mine = near.map((id) => game.board[id]).filter((tile) => tile?.owner === p.id);
    return { seat: p.id, tiles: mine.length, farms: mine.filter((tile) => !tileInfluence(tile!.kind)).length };
  });
}

/** A closer look at one space, beside the map and not over it. */
export const SpaceCard: React.FC<{ game: RebirthState; hex: HexDef; me: number | null; onClose: () => void }> = ({ game, hex, me, onClose }) => {
  const map = mapById(game.mapId);
  const tile = game.board[hex.id];
  const settlement = map.settlements.find((s) => s.id === hex.settlementId);
  const who = (seat: number) => personOf(game.players[seat]!.name, seat === me);
  const rows = (list: { seat: number; text: string }[]) => list.length > 0 && (
    <ul>
      {list.map(({ seat, text }) => <li key={seat} style={{ '--cc': CLAN_META[game.players[seat]!.clan].color } as React.CSSProperties}><b>{who(seat).name}</b><span>{text}</span></li>)}
    </ul>
  );

  let title = '';
  let image: string | null = null;
  let body: React.ReactNode = null;
  if (hex.terrain === 'castle' && !tile) {
    const owner = game.castleOwners[hex.id];
    title = hex.name!;
    image = owner === undefined ? null : REBIRTH_DELUXE_ASSETS.castles[game.players[owner]!.clan];
    body = (
      <>
        <p>{owner === undefined ? 'Nobody holds it yet. The first tile next to it takes it.' : `${who(owner).name} ${who(owner).me ? 'hold' : 'holds'} it. You need more tiles around it to take it, or as many with more Food and Energy.`} 5 points at the end.</p>
        {rows(tilesAround(game, hex.id).filter((s) => s.tiles > 0).sort((a, b) => Number(b.seat === owner) - Number(a.seat === owner) || b.tiles - a.tiles)
          .map(({ seat, tiles, farms }) => ({ seat, text: `${tilesText(tiles)}, ${farms || 'none'} with Food or Energy` })))}
        {hex.tiebreaker && <p>With the same points at the end, this castle decides {hex.tiebreaker === 1 ? 'who wins' : 'if Edinburgh Castle does not'}.</p>}
      </>
    );
  } else if (hex.terrain === 'cathedral') {
    const been = game.cathedralStacks[hex.id] ?? [];
    title = hex.name!;
    image = been.length > 0 ? REBIRTH_DELUXE_ASSETS.cathedrals[game.players[been[0]!]!.clan] : null;
    body = (
      <>
        <p>Your first tile next to it brings you a secret mission.</p>
        {rows(been.map((seat) => ({ seat, text: 'has been here' })).map((r) => (r.seat === me ? { ...r, text: 'have been here' } : r)))}
      </>
    );
  } else if (hex.terrain === 'tower') {
    const bonus = game.towerBonuses[hex.id];
    title = hex.tiebreaker ? 'The Hill of Tara' : 'Round tower';
    image = bonus ? towerBonusArt(bonus) : null;
    body = (
      <>
        {bonus && <p><b>{TOWER_BONUS_META[bonus].name}.</b> {TOWER_BONUS_META[bonus].detail} It counts with your first tile next to this tower.</p>}
        {rows(game.players.filter((p) => p.visitedTowers.includes(hex.id)).map((p) => ({ seat: p.id, text: p.id === me ? 'have been here' : 'has been here' })))}
        {hex.tiebreaker && <p>With the same points at the end, the most tiles next to this tower can decide.</p>}
      </>
    );
  } else {
    const placed = tile && tile.kind !== 'blocked' ? (tile.kind as TileKind) : null;
    title = tile?.kind === 'blocked' ? 'A covered space' : placed ? `${who(tile!.owner).me ? 'Your' : who(tile!.owner).whose} ${tileLabel(placed).replace(/^Tile/, 'tile')}` : settlement ? 'A settlement'
      : hex.terrain === 'food' ? 'A space for Food' : hex.terrain === 'energy' ? 'A space for Energy' : 'A green space';
    image = tile ? tileArt(tile.clan, tile.kind === 'blocked' ? 'back' : tile.kind) : null;
    const filled = settlement?.hexIds.filter((id) => game.board[id]).length ?? 0;
    const size = settlement?.hexIds.length ?? 0;
    const houses = settlement ? game.players.map((p) => ({ seat: p.id, n: settlement.hexIds.reduce((sum, id) => sum + (game.board[id]?.owner === p.id ? tileInfluence(game.board[id]!.kind) : 0), 0) })) : [];
    body = (
      <>
        {tile?.kind === 'blocked' && <p>With two players it is out of play{settlement ? ', and counts as full' : ''}.</p>}
        {!tile && !settlement && <p>{hex.terrain === 'food' ? 'Food tiles go on a leaf.' : hex.terrain === 'energy' ? 'Energy tiles go on a lightning bolt.' : 'Food or Energy goes here, as you like.'}</p>}
        {settlement && settlement.size === 'small' && !tile && <p>A tile with houses pays them at once here (for example, 3 houses pay 3 points).</p>}
        {settlement && settlement.size !== 'small' && (
          <>
            <p>{filled === size ? 'This settlement is full and has paid.' : `A settlement with ${size} spaces, ${filled} filled so far. It pays when it is full.`} {PRIZES[settlement.size]}</p>
            {rows(houses.filter((h) => h.n > 0).sort((a, b) => b.n - a.n).map(({ seat, n }) => ({ seat, text: housesText(n) })))}
          </>
        )}
        {hex.port && !tile && <p>{game.mapId === 'ireland' ? 'An offshore farm' : 'A port'}: 1 extra point for the tile that goes here.</p>}
      </>
    );
  }
  return (
    <section className="rb-space" role="dialog" aria-label={title}>
      <header>
        {image ? <img src={image} alt="" /> : <Sign map={map} hex={hex} />}
        <h2>{title}</h2>
        <button type="button" className="rb-icon-btn" onClick={onClose} aria-label={`Close: ${title}`}><X size={20} /></button>
      </header>
      {body}
    </section>
  );
};

/* ==================== THE POP-UP ABOUT A TILE ==================== */

/** The cards a tile brought, as they lie in their owner's hand. */
function drawnMissions(game: RebirthState, move: MoveRecord): string[] {
  const later = game.log.filter(isMove).filter((m) => m.seat === move.seat && m.n > move.n).reduce((sum, m) => sum + missionsDrawn(game, m), 0);
  const all = game.players[move.seat]!.privateMissions;
  return all.slice(Math.max(0, all.length - later - missionsDrawn(game, move)), all.length - later);
}

/** The spaces a pop-up is about, to show them while somebody looks at the map. */
export function sceneSpots(game: RebirthState, move: MoveRecord): string[] {
  return [move.hexId, ...(settlementOf(game, move)?.hexIds ?? []), ...(move.castles ?? []).map((c) => c.hexId), ...(move.cathedrals ?? []), ...(move.towers ?? []).map((t) => t.hexId)];
}

export const RebirthScene: React.FC<{
  game: RebirthState;
  move: MoveRecord;
  /** The seat that is called "you", or null. */
  me: number | null;
  /** The seat whose secret missions may be on this screen. */
  secretOf: number | null;
  /** The TV tells the same, without the secret. */
  beside: boolean;
  ms: number;
  peeking: boolean;
  onPeek: () => void;
  onDisable: () => void;
  onClose: () => void;
}> = ({ game, move, me, secretOf, beside, ms, peeking, onPeek, onDisable, onClose }) => {
  const kind = sceneKind(game, move);
  if (!kind) return null;
  const { clan } = game.players[move.seat]!;
  const { color } = CLAN_META[clan];
  const { kicker, title } = sceneTitle(game, move, kind, me);
  const nameOf = (seat: number) => (seat === me ? 'You' : game.players[seat]!.name);
  const own = secretOf === move.seat;
  const cards = drawnMissions(game, move);

  let art: React.ReactNode = null;
  if (kind === 'castle-taken') {
    const { hexId, from } = move.castles!.find((c) => c.from !== null)!;
    const around = tilesAround(game, hexId, move.n);
    const lost = around[from!]!;
    const won = around[move.seat]!;
    const castle = ({ seat, tiles, farms }: typeof won) => (
      <figure data-lost={seat === from || undefined}>
        <img src={REBIRTH_DELUXE_ASSETS.castles[game.players[seat]!.clan]} alt="" />
        {/* Food and Energy only decide between equals. */}
        <figcaption><b>{nameOf(seat)}</b>{tilesText(tiles)} around it{lost.tiles === won.tiles && `, ${farms || 'none'} with Food or Energy`}</figcaption>
      </figure>
    );
    art = <div className="rb-scene-art">{castle(lost)}<span aria-hidden="true">→</span>{castle(won)}</div>;
  } else if (kind === 'settlement') {
    art = (
      <ol className="rb-shares">
        {move.settlement!.shares.map(({ seat, houses, points }) => (
          <li key={seat} style={{ '--cc': CLAN_META[game.players[seat]!.clan].color } as React.CSSProperties}>
            <img src={tileArt(game.players[seat]!.clan, houses > 4 ? 'back' : `s${Math.max(1, houses)}` as TileKind)} alt="" />
            <b>{nameOf(seat)}</b><span>{housesText(houses)}</span><em>{points > 0 ? `+${points}` : '0'}</em>
          </li>
        ))}
      </ol>
    );
  } else if (kind === 'mission') {
    art = <div className="rb-scene-art">{move.missions!.map((m) => <img key={m.id} className="is-card" src={missionArt(m.id)} alt={irelandMissionById(m.id).description} />)}</div>;
  } else {
    art = (
      <div className="rb-scene-art">
        {(move.castles ?? []).map((c) => <img key={c.hexId} src={REBIRTH_DELUXE_ASSETS.castles[clan]} alt="" />)}
        {kind === 'cathedral' && <img src={REBIRTH_DELUXE_ASSETS.cathedrals[clan]} alt="" />}
        {(move.towers ?? []).map((t) => {
          const bonus = game.towerBonuses[t.hexId];
          if (!bonus) return null;
          return (
            <figure key={t.hexId}>
              <img src={towerBonusArt(bonus)} alt="" />
              {!(own && bonus === 'private-mission') && (
                <figcaption><b>{TOWER_BONUS_META[bonus].name}</b>{TOWER_BONUS_META[bonus].detail}</figcaption>
              )}
            </figure>
          );
        })}
        {/* On Ireland the sign of the tower shows it already. */}
        {!own && game.mapId === 'scotland' && cards.map((_, i) => <img key={i} className="is-card" src={SCOTLAND_MISSION_BACK} alt="A secret mission" />)}
      </div>
    );
  }
  return (
    <CombatCutsceneModal
      className={`rb-scene${beside ? ' is-beside' : ''}`} kicker={kicker} title={title} subtitle={tellMove(game, move, me)} accentColor={color} autoCloseMs={ms} returnLabel="Back to the pop-up"
      peekBoard={peeking} onTogglePeek={onPeek} onDisableCutscenes={onDisable} onClose={onClose}
    >
      {art}
      {own && cards.length > 0 && (
        <ul className="rb-drawn">
          {cards.map((id, i) => {
            const mission = missionStatus(game, move.seat, id);
            return (
              <li key={i}>
                <img src={missionArt(id)} alt="" />
                <p><small>Only you see this mission</small><b>{mission.title}</b>{mission.description} {pointsText(mission.points)} at the end.</p>
              </li>
            );
          })}
        </ul>
      )}
    </CombatCutsceneModal>
  );
};

/* ==================== ALL THE RULES ==================== */

const TOWERS: TowerBonusId[] = ['extra-tile', 'draw3', 'pts3', 'private-mission', 'set13', 'double'];

export const RebirthRules: React.FC<{ mapId: MapId; onClose: () => void }> = ({ mapId, onClose }) => {
  const map = mapById(mapId);
  const scotland = mapId === 'scotland';
  const sign = (fits: (hex: HexDef) => unknown, text: React.ReactNode) => {
    const hex = map.hexes.find(fits);
    return hex && <li><Sign map={map} hex={hex} /><span>{text}</span></li>;
  };
  return (
    <TableDialog label="All the rules" onDismiss={onClose} maxWidth={760} className="bgh-dialog rb-rules">
      <header>
        <h2>Rebirth: {map.name}</h2>
        <button type="button" className="rb-icon-btn" onClick={onClose} aria-label="Close: All the rules"><X size={22} /></button>
      </header>
      <section>
        <h3>Your turn</h3>
        <p>Place the tile in your hand on a glowing space, and then you get your next one. The match is over when everybody has placed all tiles, and the most points win. If your tile fits nowhere any more, you sit out the rest.</p>
      </section>
      <section>
        <h3>What the spaces mean</h3>
        <ul className="rb-signs">
          {sign((h) => h.terrain === 'food' && !h.port, 'A leaf: for Food tiles.')}
          {sign((h) => h.terrain === 'energy' && !h.port, 'A lightning bolt: for Energy tiles.')}
          {sign((h) => h.terrain === 'blank' && !h.port, 'Plain green: for Food or Energy. When these and their own spaces are full, Food and Energy may go on each other’s.')}
          {sign((h) => h.terrain === 'settlement', 'A house: only for tiles with houses. The spaces inside one ring are a settlement.')}
          {sign((h) => h.port, `+1: ${scotland ? 'a port' : 'an offshore farm'}. The tile on it brings 1 extra point.`)}
          {sign((h) => h.terrain === 'castle', 'A castle. No tile goes here: the tiles next to it count.')}
          {scotland
            ? sign((h) => h.terrain === 'cathedral', 'A cathedral. Your first tile next to it brings you a secret mission.')
            : sign((h) => h.terrain === 'tower', 'A round tower. Your first tile next to it brings what its sign shows.')}
        </ul>
      </section>
      <section>
        <h3>Food and Energy</h3>
        <p>A new tile scores 1 point for each of your tiles of the same kind it is connected to, itself included. A sixth Food tile beside five connected ones brings 6 points.</p>
      </section>
      <section>
        <h3>Settlements</h3>
        <p>A single space pays the houses on your tile at once. A larger settlement pays as soon as all its spaces are full, no matter who fills it:</p>
        <table>
          <thead><tr><th scope="col">Spaces</th><th scope="col">Most houses</th><th scope="col">Second</th><th scope="col">Third</th><th scope="col">Alone in it</th></tr></thead>
          <tbody>
            <tr><th scope="row">2</th><td>5</td><td>3</td><td>0</td><td>8</td></tr>
            <tr><th scope="row">3</th><td>8</td><td>5</td><td>0</td><td>13</td></tr>
            {!scotland && <tr><th scope="row">4 or more</th><td>12</td><td>8</td><td>5</td><td>25</td></tr>}
          </tbody>
        </table>
        <p>With the same number of houses, whoever placed the last tile comes behind. Between the others, the one who is next to play is ahead.</p>
      </section>
      <section>
        <h3>Castles</h3>
        <p>The first tile next to a castle makes it yours. You take it from somebody with more tiles around it, or with as many tiles and more Food and Energy among them. Each castle pays 5 points at the end.</p>
      </section>
      {scotland ? (
        <section>
          <h3>Secret missions</h3>
          <p>Your first tile next to each cathedral brings you one, and nobody else sees it. It pays its 3 or 5 points at the end, if you have done it by then. For “the most” it is enough to have as many as somebody else.</p>
        </section>
      ) : (
        <>
          <section>
            <h3>Round towers</h3>
            <ul className="rb-signs">
              {TOWERS.map((id) => <li key={id}><img src={towerBonusArt(id)} alt="" /><span><b>{TOWER_BONUS_META[id].name}.</b> {TOWER_BONUS_META[id].detail}</span></li>)}
            </ul>
          </section>
          <section>
            <h3>Public missions</h3>
            <p>Eight lie open for everybody. You score one as soon as you complete it. Whoever is first gets the higher number, and everybody after that the lower one.</p>
          </section>
        </>
      )}
      <section>
        <h3>The end</h3>
        <p>Three things are added to your points: the houses on each of your tiles in an unfinished settlement, 5 for each castle, and the secret missions you have done.</p>
        <p>
          The same points? {scotland
            ? 'Whoever of them holds Edinburgh Castle wins. If none of them does, whoever holds Stirling Castle wins the match, even with fewer points.'
            : 'Whoever of them holds Blarney Castle wins. If none of them does, the most tiles next to the Hill of Tara win the match, even with fewer points.'}
        </p>
      </section>
      <section>
        <h3>Good to know</h3>
        <p>{scotland ? 'Two of everybody’s tiles are set aside before the game and stay out of it.' : 'Four of everybody’s tiles are set aside before the game, face down. You place one when you reach a tower with a second tile.'} With two players some spaces are covered. They are out of play, and a covered space in a settlement counts as full, without houses.</p>
      </section>
      <section className="rb-aids">
        <h3>The printed cards</h3>
        <img src={AID_TIES_ART} alt="Printed card: resolving ties" loading="lazy" />
        {!scotland && <img src={AID_TOWERS_ART} alt="Printed card: the round towers" loading="lazy" />}
      </section>
    </TableDialog>
  );
};

/* ==================== KEYS ==================== */

const HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '2', '3'], label: 'Choose one of your tiles' },
  { keys: ['↑', '↓', '←', '→'], label: 'Go to the next glowing space on that side' },
  { keys: ['Tab'], label: 'Go through all glowing spaces' },
  { keys: ['Enter'], label: 'Place the tile where it is shown' },
  { keys: ['Esc'], label: 'Choose another space, or close' },
  { keys: ['I'], label: 'About the space you have chosen' },
  { keys: ['M', 'L'], label: 'Missions, or what happened so far' },
  { keys: ['+', '-', '0'], label: 'Make the map larger or smaller, or show all of it' },
  { keys: ['P'], label: 'Look at the map during a cutscene' },
  { keys: ['C'], label: 'Cutscenes on or off' },
  { keys: ['G'], label: 'All the rules' },
  { keys: ['?'], label: 'This list' },
];

const TV_HOTKEYS: HotkeySpec[] = [
  { keys: ['Q'], label: 'Show the join code' },
  { keys: ['F'], label: 'Full screen' },
  { keys: ['P'], label: 'Look at the map during a cutscene' },
  { keys: ['C'], label: 'Cutscenes on or off' },
  { keys: ['G'], label: 'All the rules' },
  { keys: ['?'], label: 'This list' },
];

export const RebirthHotkeys: React.FC<{ tv: boolean; onClose: () => void }> = ({ tv, onClose }) => (
  <HotkeysGuideModal title="Keys" subtitle={tv ? 'For the TV. Everybody plays on their phone.' : undefined} accentColor="#86d98a" shortcuts={tv ? TV_HOTKEYS : HOTKEYS} onClose={onClose} />
);

