import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronRight,
  Crown,
  Hand,
  History,
  Info,
  Lightbulb,
  Map as MapIcon,
  MapPin,
  Maximize2,
  Minus,
  Plus,
  ScrollText,
  Sparkles,
  X,
} from 'lucide-react';
import { PanZoomStage, type PanZoomHandle, type PanZoomRect } from '../../hub/PanZoomStage';
import { CLAN_META, airshipArt, clanBoardArt, missionArt, tileArt, towerBonusArt } from './assets';
import { TOWER_BONUS_META, applyAction } from './engine';
import { mapById } from './maps';
import {
  evaluateIrelandMission,
  evaluateScotlandMission,
  irelandMissionById,
  scotlandMissionById,
  tileLabel,
} from './missions';
import { REBIRTH_DELUXE_ASSETS } from './rebirthCutoutAssets';
import type { HexDef, RebirthState, TileKind } from './types';

export type RebirthSheet = 'missions' | 'clan' | 'log' | 'scores';

/** Board art is 1500x2240; everything inside the pan/zoom stage is laid out at 1000 wide. */
const BOARD_W = 1000;
const BOARD_H = (BOARD_W * 2240) / 1500;
/** Centre-to-centre distance between neighbouring hexes at that size. */
const HEX = 78.4;
/** On-screen hex width the map glides to. */
const COMFY_PX = 45;
const MIN_TAP_PX = 36;
const BOUNDS: PanZoomRect = { x: 66, y: 80, width: 862, height: 1320 };

const hexX = (h: HexDef) => (h.xPct / 100) * BOARD_W;
const hexY = (h: HexDef) => (h.yPct / 100) * BOARD_H;

const SHORT_TILE: Record<TileKind, string> = {
  energy: 'Energy',
  food: 'Food',
  s1: 'Settle 1',
  s2: 'Settle 2',
  s3: 'Settle 3',
  s4: 'Settle 4',
};

/** Views (at a comfortable zoom) that together show every usable space, fullest first. */
function spaceViews(hexes: HexDef[], w: number, h: number): PanZoomRect[] {
  if (!w || !h) return [];
  const scale = COMFY_PX / HEX;
  const width = w / scale;
  const height = h / scale;
  const innerW = width - HEX * 1.1;
  const innerH = height - HEX * 1.25;
  const views: PanZoomRect[] = [];
  let left = hexes.map((x) => ({ x: hexX(x), y: hexY(x) }));
  while (left.length > 0 && views.length < 12) {
    let best: typeof left = [];
    for (const a of left) {
      for (const b of left) {
        const inside = left.filter(
          (p) => p.x >= a.x && p.x <= a.x + innerW && p.y >= b.y && p.y <= b.y + innerH
        );
        if (inside.length > best.length) best = inside;
      }
    }
    const xs = best.map((p) => p.x);
    const ys = best.map((p) => p.y);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    views.push({ x: cx - width / 2, y: cy - height / 2, width, height });
    left = left.filter((p) => !best.includes(p));
  }
  return views;
}

/** What placing here does right now, in plain words. Never names a card the player has not drawn. */
function previewPlacement(game: RebirthState, hexId: string, handIndex: number) {
  const seat = game.activePlayer;
  let next: RebirthState;
  try {
    next = applyAction(game, { type: 'place-tile', hexId, handIndex });
  } catch {
    return null;
  }
  const map = mapById(game.mapId);
  const nameOf = (id: string) => map.hexes.find((h) => h.id === id)?.name ?? 'Castle';
  const me = game.players[seat]!;
  const after = next.players[seat]!;
  const lines: string[] = [];

  for (const [id, owner] of Object.entries(next.castleOwners)) {
    const was = game.castleOwners[id];
    if (was === owner) continue;
    lines.push(
      was === undefined
        ? `Claims ${nameOf(id)} (+5 at the end)`
        : `Takes ${nameOf(id)} from ${game.players[was]!.name} (+5 at the end)`
    );
  }
  for (const id of after.visitedCathedrals) {
    if (!me.visitedCathedrals.includes(id)) lines.push(`Visits ${nameOf(id)}: draw a secret mission`);
  }
  for (const id of after.visitedTowers) {
    const bonus = next.towerBonuses[id];
    if (!me.visitedTowers.includes(id) && bonus) lines.push(`Round Tower: ${TOWER_BONUS_META[bonus].name}`);
  }
  next.publicMissions.forEach((pm, i) => {
    const old = game.publicMissions[i]!;
    const won = (x: typeof pm) => x.firstWinner === seat || x.laterWinners.includes(seat);
    if (won(pm) && !won(old)) lines.push(`Completes “${irelandMissionById(pm.missionId).title}”`);
  });
  const sett = map.settlements.find((s) => s.hexIds.includes(hexId));
  if (sett) {
    const filled = sett.hexIds.filter((id) => next.board[id]).length;
    lines.push(
      filled === sett.hexIds.length
        ? `Completes a ${sett.size} settlement`
        : `${sett.size[0]!.toUpperCase()}${sett.size.slice(1)} settlement: ${filled} of ${sett.hexIds.length} filled`
    );
  }
  for (const p of next.players) {
    const gain = p.score - game.players[p.id]!.score;
    if (p.id !== seat && gain > 0) lines.push(`${p.name} also gets +${gain}`);
  }
  return { vp: after.score - me.score, lines };
}

function missionStatus(game: RebirthState, seat: number, id: string) {
  return game.mapId === 'scotland'
    ? { met: evaluateScotlandMission(game, seat, id), pts: scotlandMissionById(id).points, def: scotlandMissionById(id) }
    : { met: evaluateIrelandMission(game, seat, id), pts: irelandMissionById(id).firstPoints, def: irelandMissionById(id) };
}

const castleCount = (game: RebirthState, seat: number) =>
  Object.values(game.castleOwners).filter((o) => o === seat).length;

/* ==================== TOP BAR: EVERY CLAN'S SCORE ==================== */

export const RebirthPhoneScores: React.FC<{
  game: RebirthState;
  viewerSeat: number;
  onOpen: () => void;
}> = ({ game, viewerSeat, onOpen }) => (
  <button type="button" className="rb-ph-scores" onClick={onOpen} aria-label="Scores and clan details">
    {game.players.map((p) => (
      <span
        key={p.id}
        className={`rb-ph-chip ${p.id === game.activePlayer ? 'is-turn' : ''}`}
        style={{ '--cc': CLAN_META[p.clan].color } as React.CSSProperties}
      >
        <img src={tileArt(p.clan, 'back')} alt="" />
        <span className="rb-ph-chip-txt">
          <b>{p.score}</b>
          <small>{p.id === viewerSeat ? 'You' : p.name.replace(/^Clan (?=.)/, '')}</small>
        </span>
      </span>
    ))}
  </button>
);

/* ==================== THE PHONE TABLE ==================== */

export interface RebirthPhoneTableProps {
  /** A TV holds the map: show tiles and missions first, and the map only while it is needed. */
  handheld: boolean;
  game: RebirthState;
  viewerSeat: number;
  canAct: boolean;
  prompt: string;
  note: string;
  board: React.ReactNode;
  legalHexList: string[];
  tileKind: TileKind | null;
  selectedHandIdx: number;
  onSelectHand: (idx: number) => void;
  pick: string | null;
  onPick: (hexId: string | null) => void;
  onPlace: (hexId: string) => void;
  onDouble: (missionId: string | null) => void;
  onInspect: (hexId: string) => void;
  onZoomArt: (data: { title: string; subtitle?: string; image: string }) => void;
  onGuide: () => void;
  sheet: RebirthSheet | null;
  setSheet: React.Dispatch<React.SetStateAction<RebirthSheet | null>>;
  /** Hexes the open event is about; the map glides there when the player peeks. */
  peekHexIds: string[];
}

export const RebirthPhoneTable: React.FC<RebirthPhoneTableProps> = ({
  handheld,
  game,
  viewerSeat,
  canAct,
  prompt,
  note,
  board,
  legalHexList,
  tileKind,
  selectedHandIdx,
  onSelectHand,
  pick,
  onPick,
  onPlace,
  onDouble,
  onInspect,
  onZoomArt,
  onGuide,
  sheet,
  setSheet,
  peekHexIds,
}) => {
  const map = mapById(game.mapId);
  const viewer = game.players[viewerSeat] ?? game.players[0]!;
  const active = game.players[game.activePlayer]!;
  const mapRef = useRef<PanZoomHandle>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [viewIdx, setViewIdx] = useState(0);
  const [doublePick, setDoublePick] = useState<string | null>(null);
  const [pickerHidden, setPickerHidden] = useState(false);
  const [skipArmed, setSkipArmed] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const mapShown = !handheld || mapOpen;

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const legalKey = legalHexList.join();
  const views = useMemo(() => {
    const ids = new Set(legalKey ? legalKey.split(',').reduce<string[]>((acc, part, i, all) => {
      // Hex ids are "row,col", so stitch the split pairs back together.
      if (i % 2 === 0) acc.push(`${part},${all[i + 1]}`);
      return acc;
    }, []) : []);
    return spaceViews(map.hexes.filter((h) => ids.has(h.id)), size.w, size.h);
  }, [legalKey, map, size.w, size.h]);

  // A new tile to place: glide to its spaces, unless the player is already looking at some.
  const ready = size.w > 0;
  const landscape = size.w > size.h;
  useEffect(() => {
    if (!ready || views.length === 0 || !stageRef.current) return;
    const box = stageRef.current.getBoundingClientRect();
    const seen = [...stageRef.current.querySelectorAll('.rb-hex-btn.is-legal')].filter((el) => {
      const r = el.getBoundingClientRect();
      return (
        r.width >= MIN_TAP_PX && r.left >= box.left && r.right <= box.right && r.top >= box.top && r.bottom <= box.bottom
      );
    }).length;
    if (seen >= Math.min(3, legalHexList.length)) return;
    setViewIdx(0);
    mapRef.current?.focus(views[0]!);
    // Only a new set of spaces or a turned phone may move the map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [legalKey, ready, landscape, game.phase, mapShown]);

  const focusHexes = useCallback(
    (ids: string[]) => {
      const pts = map.hexes.filter((h) => ids.includes(h.id));
      if (pts.length === 0) return;
      const width = (size.w || 390) / (COMFY_PX / HEX);
      const height = (size.h || 400) / (COMFY_PX / HEX);
      const xs = pts.map(hexX);
      const ys = pts.map(hexY);
      mapRef.current?.focus({
        x: (Math.min(...xs) + Math.max(...xs)) / 2 - width / 2,
        y: (Math.min(...ys) + Math.max(...ys)) / 2 - height / 2,
        width,
        height,
      });
    },
    [map, size.w, size.h]
  );

  const peekKey = peekHexIds.join(';');
  useEffect(() => {
    if (peekKey) focusHexes(peekKey.split(';'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peekKey]);

  const doubling = game.phase === 'pick-double-mission' && canAct;
  useEffect(() => {
    setDoublePick(null);
    setPickerHidden(false);
    setSkipArmed(false);
  }, [doubling]);

  const preview = useMemo(
    () => (pick && canAct ? previewPlacement(game, pick, selectedHandIdx) : null),
    [game, pick, canAct, selectedHandIdx]
  );

  const showView = (idx: number) => {
    if (views.length === 0) return;
    const i = idx % views.length;
    setViewIdx(i);
    setSheet(null);
    mapRef.current?.focus(views[i]!);
  };

  const toggle = (id: RebirthSheet) => setSheet((cur) => (cur === id ? null : id));

  const bonusTurn = game.phase === 'place-bonus-tile' && game.bonusTileInHand && game.activePlayer === viewer.id;
  const tiles: TileKind[] = bonusTurn ? [game.bonusTileInHand!] : viewer.hand;
  // A bonus tile has to go somewhere right away; any other tile of mine on the map ends the choice.
  useEffect(() => {
    if (bonusTurn) setMapOpen(true);
    else if (game.board[game.lastPlacedHex ?? '']?.owner === viewer.id) setMapOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.lastPlacedHex, game.phase]);

  const showMissions = (show: boolean) => {
    setPickerHidden(!show);
    setMapOpen(!show);
  };

  const lastMoveByOther = game.lastPlacedHex && game.board[game.lastPlacedHex]?.owner !== viewer.id;
  const privateMet = viewer.privateMissions.filter((id) => missionStatus(game, viewer.id, id).met).length;

  const landmarkFor = (title: string) => map.hexes.find((h) => h.name === title);

  const publicMissions = (selectable: boolean) =>
    game.publicMissions.map((pm) => {
      const def = irelandMissionById(pm.missionId);
      const mine = pm.firstWinner === viewer.id || pm.laterWinners.includes(viewer.id);
      const doubled = pm.doubledBy.includes(viewer.id);
      const winners = [...(pm.firstWinner != null ? [pm.firstWinner] : []), ...pm.laterWinners];
      const nextPts = pm.firstWinner == null ? def.firstPoints : def.laterPoints;
      return (
        <div
          key={pm.missionId}
          className={`rb-ph-mission ${mine ? 'is-met' : ''} ${doublePick === pm.missionId ? 'is-picked' : ''}`}
        >
          <button
            type="button"
            className="rb-ph-mission-art"
            aria-label={`Enlarge ${def.title}`}
            onClick={() =>
              onZoomArt({
                title: def.title,
                subtitle: `First: ${def.firstPoints} VP · Later: ${def.laterPoints} VP — ${def.description}`,
                image: missionArt(pm.missionId),
              })
            }
          >
            <img src={missionArt(pm.missionId)} alt="" />
          </button>
          <div className="rb-ph-mission-txt">
            <strong>{def.title}</strong>
            <span>{def.description}</span>
            <small>
              {mine ? '✓ You completed this' : `${nextPts * (doubled ? 2 : 1)} VP for you${doubled ? ' (×2)' : ''}`}
              {pm.firstWinner == null ? ` · first ${def.firstPoints}, later ${def.laterPoints}` : ''}
            </small>
            {winners.length > 0 || pm.doubledBy.length > 0 ? (
              <small className="rb-ph-winners">
                {winners.map((s, i) => (
                  <span key={s} style={{ color: CLAN_META[game.players[s]!.clan].color }}>
                    {i === 0 ? '1st ' : ''}
                    {game.players[s]!.name}
                  </span>
                ))}
                {pm.doubledBy.map((s) => (
                  <span key={`x2-${s}`} style={{ color: CLAN_META[game.players[s]!.clan].color }}>
                    ×2 {game.players[s]!.name}
                  </span>
                ))}
              </small>
            ) : null}
          </div>
          {selectable ? (
            <button
              type="button"
              className={`rb-btn rb-ph-choose ${doublePick === pm.missionId ? 'is-on' : ''}`}
              disabled={mine}
              onClick={() => setDoublePick(pm.missionId)}
            >
              {mine ? 'Done' : doublePick === pm.missionId ? 'Chosen' : 'Choose'}
            </button>
          ) : null}
        </div>
      );
    });

  const missionsPanel = (
    <>
      <h4>
        Your secret missions ({viewer.privateMissions.length}
        {viewer.privateMissions.length > 0 ? `, ${privateMet} met now` : ''})
      </h4>
      {viewer.privateMissions.length === 0 ? (
        <p className="rb-muted">
          {game.mapId === 'scotland'
            ? 'Place a tile next to any Cathedral to draw a secret Mission Card.'
            : 'Visit a Private Mission Round Tower to draw a secret bonus Mission.'}
        </p>
      ) : null}
      {viewer.privateMissions.map((id, i) => {
        const { met, pts, def } = missionStatus(game, viewer.id, id);
        const spot = landmarkFor(def.title);
        return (
          <div key={`${id}-${i}`} className={`rb-ph-mission ${met ? 'is-met' : ''}`}>
            <button
              type="button"
              className="rb-ph-mission-art"
              aria-label={`Enlarge ${def.title}`}
              onClick={() =>
                onZoomArt({
                  title: def.title,
                  subtitle: `${pts} VP — ${def.description}`,
                  image: missionArt(id),
                })
              }
            >
              <img src={missionArt(id)} alt="" />
            </button>
            <div className="rb-ph-mission-txt">
              <strong>{def.title}</strong>
              <span>{def.description}</span>
              <small>{met ? `✓ Met now (+${pts} VP at the end)` : `Not met yet · ${pts} VP at the end`}</small>
            </div>
            {spot ? (
              <button
                type="button"
                className="rb-btn rb-ph-choose"
                aria-label={`Show ${def.title} on the map`}
                onClick={() => {
                  setSheet(null);
                  setMapOpen(true);
                  focusHexes([spot.id]);
                }}
              >
                <MapPin size={15} /> Map
              </button>
            ) : null}
          </div>
        );
      })}
      {game.mapId === 'ireland' ? (
        <>
          <h4>Public missions ({game.publicMissions.length})</h4>
          {publicMissions(false)}
        </>
      ) : null}
    </>
  );

  const reservePanel = (
    <>
      <h4>Set-aside tiles ({viewer.clanBoardTiles.length})</h4>
      {viewer.clanBoardTiles.length === 0 ? (
        <p className="rb-muted">All Clan Board bonus tiles have been used.</p>
      ) : (
        <div className="rb-ph-reserve">
          {viewer.clanBoardTiles.map((k, i) => (
            <span key={i}>
              <img src={tileArt(viewer.clan, k)} alt="" />
              {tileLabel(k)}
            </span>
          ))}
        </div>
      )}
    </>
  );

  const sheetTitle =
    sheet === 'missions'
      ? 'Missions'
      : sheet === 'clan'
      ? CLAN_META[viewer.clan].name
      : sheet === 'log'
      ? 'Chronicle'
      : 'Scores & clans';

  return (
    <div className="rb-stage rb-ph-table" data-handheld={handheld || undefined} data-map={mapOpen || undefined}>
      {/* Prompt + map zoom */}
      <div className="rb-ph-prompt">
        <p role="status">{prompt}</p>
        {handheld ? (
          <div className="rb-ph-zoom">
            {mapOpen ? (
              <button type="button" onClick={() => mapRef.current?.reset()} aria-label="Show the whole map">
                <Maximize2 size={17} />
              </button>
            ) : null}
            <button type="button" onClick={() => {
                onPick(null);
                if (doubling) showMissions(mapOpen);
                else setMapOpen(!mapOpen);
              }}>
              {mapOpen ? <Hand size={17} /> : <MapIcon size={17} />}
              {mapOpen ? 'Tiles' : 'Map'}
            </button>
          </div>
        ) : (
          <div className="rb-ph-zoom">
            <button type="button" onClick={() => mapRef.current?.zoomBy(1 / 1.4)} aria-label="Zoom out">
              <Minus size={17} />
            </button>
            <button type="button" onClick={() => mapRef.current?.zoomBy(1.4)} aria-label="Zoom in">
              <Plus size={17} />
            </button>
            <button type="button" onClick={() => mapRef.current?.reset()} aria-label="Reset the map">
              <Maximize2 size={15} />
            </button>
          </div>
        )}
      </div>

      {/* Pinch / drag map */}
      <div ref={stageRef} className="rb-ph-map">
        <PanZoomStage ref={mapRef} contentWidth={BOARD_W} contentHeight={BOARD_H} bounds={BOUNDS} maxScale={1.5}>
          {board}
        </PanZoomStage>
      </div>

      {mapShown ? null : (
        <div className="rb-ph-home">
          {missionsPanel}
          {reservePanel}
        </div>
      )}

      {/* Tile in hand, what it would do, and the one big button */}
      <div className="rb-ph-dock">
        <div className="rb-ph-dock-main">
          <div className="rb-ph-tiles">
            {tiles.map((kind, idx) => (
              <button
                key={`${kind}-${idx}`}
                type="button"
                className={`rb-ph-tile ${bonusTurn || selectedHandIdx === idx ? 'is-selected' : ''}`}
                aria-label={tileLabel(kind)}
                onClick={() => {
                  if (canAct) setMapOpen(true);
                  if (!bonusTurn && idx !== selectedHandIdx) onSelectHand(idx);
                  else showView(viewIdx);
                }}
              >
                <img src={tileArt(viewer.clan, kind)} alt="" />
                <span>{SHORT_TILE[kind]}</span>
              </button>
            ))}
          </div>
          <div className="rb-ph-info">
            {doubling ? (
              <span>
                {doublePick
                  ? `Double “${irelandMissionById(doublePick).title}”?`
                  : 'Choose one public mission. It pays you double when you complete it.'}
              </span>
            ) : preview ? (
              <>
                <b className="rb-ph-vp">+{preview.vp} VP</b>
                <ul>
                  {preview.lines.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
              </>
            ) : note ? (
              <span className="rb-ph-note">{note}</span>
            ) : canAct && tileKind ? (
              <span>
                {mapShown
                  ? `${viewer.hand.length > 1 && !bonusTurn ? 'Pick a tile, then tap' : 'Tap'} a glowing space to see what it scores.`
                  : viewer.hand.length > 1 ? 'Pick one of your tiles to place.' : 'Your turn. Place this tile on the map.'}
              </span>
            ) : (
              <span>{game.log[0]}</span>
            )}
          </div>
        </div>
        <div className="rb-ph-actions">
          {doubling ? (
            <>
              <button
                type="button"
                className={`rb-btn ${skipArmed ? 'is-warn' : ''}`}
                onClick={() => (skipArmed ? onDouble(null) : setSkipArmed(true))}
              >
                {skipArmed ? 'Lose the marker?' : 'Skip'}
              </button>
              {pickerHidden ? (
                <button type="button" className="rb-go" onClick={() => showMissions(true)}>
                  Show missions
                </button>
              ) : (
                <button
                  type="button"
                  className="rb-go"
                  disabled={!doublePick}
                  onClick={() => doublePick && onDouble(doublePick)}
                >
                  Place ×2 marker
                </button>
              )}
            </>
          ) : pick && tileKind ? (
            <>
              <button type="button" className="rb-btn rb-ph-sq" aria-label="Cancel" onClick={() => onPick(null)}>
                <X size={18} />
              </button>
              <button
                type="button"
                className="rb-btn rb-ph-sq"
                aria-label="Space details"
                onClick={() => onInspect(pick)}
              >
                <Info size={18} />
              </button>
              <button type="button" className="rb-go" onClick={() => onPlace(pick)}>
                Place {tileLabel(tileKind)}
              </button>
            </>
          ) : (
            <>
              {lastMoveByOther ? (
                <button
                  type="button"
                  className="rb-btn"
                  onClick={() => {
                    setMapOpen(true);
                    focusHexes([game.lastPlacedHex!]);
                  }}
                >
                  <History size={15} /> Last move
                </button>
              ) : null}
              {canAct && !mapShown ? (
                <button type="button" className="rb-go" onClick={() => setMapOpen(true)}>
                  Choose a space
                </button>
              ) : canAct && views.length > 0 ? (
                <button
                  type="button"
                  className="rb-btn rb-ph-views"
                  onClick={() => showView(viewIdx + 1)}
                  aria-label="Next group of usable spaces"
                >
                  {legalHexList.length} {legalHexList.length === 1 ? 'space' : 'spaces'}
                  {views.length > 1 ? ` · view ${Math.min(viewIdx, views.length - 1) + 1}/${views.length}` : ''}
                  <ChevronRight size={16} />
                </button>
              ) : !canAct ? (
                <span className="rb-ph-wait">Waiting for {active.name}…</span>
              ) : null}
            </>
          )}
        </div>
      </div>

      {/* Panels */}
      <nav className="rb-ph-tabs" aria-label="Panels">
        {(
          [
            [
              'missions',
              <Sparkles key="i" size={15} />,
              `Missions ${
                game.mapId === 'ireland'
                  ? `${game.publicMissions.length}+${viewer.privateMissions.length}`
                  : viewer.privateMissions.length
              }`,
            ],
            ['clan', <Crown key="i" size={15} />, `Clan ${viewer.clanBoardTiles.length}`],
            ['log', <ScrollText key="i" size={15} />, 'Log'],
          ] as const
        ).filter(([id]) => !handheld || id === 'log').map(([id, icon, label]) => (
          <button
            key={id}
            type="button"
            className={sheet === id ? 'is-active' : ''}
            aria-pressed={sheet === id}
            onClick={() => toggle(id)}
          >
            {icon}
            {label}
          </button>
        ))}
        {handheld ? (
          <button type="button" aria-pressed={sheet === 'scores'} className={sheet === 'scores' ? 'is-active' : ''} onClick={() => toggle('scores')}>
            <Crown size={15} />
            Scores
          </button>
        ) : null}
        <button type="button" onClick={onGuide}>
          <Lightbulb size={15} />
          Tips
        </button>
      </nav>

      {/* ×2 marker choice (Ireland) */}
      {doubling && !pickerHidden && !sheet ? (
        <section className="rb-ph-sheet is-picker" aria-label="Choose a public mission to double">
          <header>
            <strong>Double a public mission</strong>
            <button type="button" className="rb-btn rb-btn-sm" onClick={() => showMissions(false)}>
              See map
            </button>
          </header>
          <div className="rb-ph-sheet-body">{publicMissions(true)}</div>
        </section>
      ) : null}

      {sheet ? (
        <section className="rb-ph-sheet" role="dialog" aria-label={sheetTitle}>
          <header>
            <strong>{sheetTitle}</strong>
            <button type="button" className="rb-modal-close" onClick={() => setSheet(null)} aria-label="Close panel">
              <X size={18} />
            </button>
          </header>
          <div className="rb-ph-sheet-body">
            {sheet === 'missions' ? missionsPanel : null}

            {sheet === 'clan' ? (
              <>
                {reservePanel}
                <h4>Tiles left to draw: {viewer.supply.length}</h4>
                <button
                  type="button"
                  className="rb-ph-clan-art"
                  aria-label="Enlarge your clan board"
                  onClick={() =>
                    onZoomArt({ title: CLAN_META[viewer.clan].name, image: clanBoardArt(viewer.clan) })
                  }
                >
                  <img src={clanBoardArt(viewer.clan)} alt="" />
                </button>
              </>
            ) : null}

            {sheet === 'log' ? (
              <div className="rb-ph-log">
                {game.log.slice(0, 40).map((line, i) => (
                  <span key={`${i}-${line}`}>{line}</span>
                ))}
              </div>
            ) : null}

            {sheet === 'scores' ? (
              <>
                {[...game.players]
                  .sort((a, b) => b.score - a.score)
                  .map((p) => {
                    const castles = castleCount(game, p.id);
                    const metVp =
                      p.id === viewer.id
                        ? p.privateMissions.reduce((sum, id) => {
                            const s = missionStatus(game, p.id, id);
                            return sum + (s.met ? s.pts : 0);
                          }, 0)
                        : 0;
                    const badge = p.score >= 300 ? 300 : p.score >= 200 ? 200 : p.score >= 100 ? 100 : null;
                    return (
                      <div
                        key={p.id}
                        className={`rb-ph-clan ${p.id === game.activePlayer ? 'is-turn' : ''}`}
                        style={{ '--cc': CLAN_META[p.clan].color } as React.CSSProperties}
                      >
                        <header>
                          <img src={tileArt(p.clan, 'back')} alt="" />
                          <strong>
                            {p.name}
                            {p.id === viewer.id ? ' (you)' : ''}
                          </strong>
                          {badge ? <img src={airshipArt(p.clan, badge)} alt={`${badge}+`} /> : null}
                          <b>{p.score} VP</b>
                        </header>
                        <dl>
                          <div>
                            <img src={REBIRTH_DELUXE_ASSETS.castles[p.clan]} alt="" />
                            <dt>Castles</dt>
                            <dd>
                              {castles}
                              {castles > 0 ? ` (+${castles * 5})` : ''}
                            </dd>
                          </div>
                          {game.mapId === 'ireland' ? (
                            <div>
                              <img src={towerBonusArt('pts3')} alt="" />
                              <dt>Towers</dt>
                              <dd>{p.visitedTowers.length}</dd>
                            </div>
                          ) : (
                            <div>
                              <img src={REBIRTH_DELUXE_ASSETS.cathedrals[p.clan]} alt="" />
                              <dt>Cathedrals</dt>
                              <dd>{p.visitedCathedrals.length}</dd>
                            </div>
                          )}
                          <div>
                            <dt>Secret missions</dt>
                            <dd>{p.privateMissions.length}</dd>
                          </div>
                          <div>
                            <dt>Tiles left</dt>
                            <dd>{p.supply.length + p.hand.length}</dd>
                          </div>
                        </dl>
                        {castles > 0 || metVp > 0 ? (
                          <small>
                            If it ended now: at least {p.score + castles * 5 + metVp} VP with castles
                            {metVp > 0 ? ' and your met missions' : ''}
                          </small>
                        ) : null}
                      </div>
                    );
                  })}
              </>
            ) : null}
          </div>
        </section>
      ) : null}
    </div>
  );
};
