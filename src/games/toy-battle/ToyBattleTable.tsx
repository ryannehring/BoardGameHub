import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Info, Keyboard, Map as MapIcon, ScrollText, Shield, Swords, Trophy, UserPlus, X } from 'lucide-react';
import { HotkeysGuideModal, type HotkeySpec } from '../../hub/CombatCutsceneShell';
import { GameMenu } from '../../hub/GameMenu';
import { useMatchMemory } from '../../hub/partyCoach';
import { AwayNote, Moment, TurnLine, useHandOver, useTableTurn } from '../../hub/tableCoach';
import { TableDialog } from '../../hub/TableDialog';
import { NextGame } from '../../hub/tableRoom';
import { holdTaps } from '../../hub/taps';
import { useTvHotkeys, type TvRole } from '../../hub/tvRoom';
import type { useLanRoom } from '../../hub/useLanRoom';
import { SetupStageToast, useSetupChoreography, type SetupWave } from '../../hub/useSetupChoreography';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useIsPhone, useIsTouch } from '../../hub/useViewport';
import { getTroopImageUrl, TABLE_BG_URL } from './assets';
import { ruleCounts, TERRAINS, TROOP_DEFS } from './data';
import { toyBattleGuide } from './guide';
import { useScenes, untilTold } from './scenes';
import { aboutBase, almostOut, latestTurn, outcome, sceneText, tell, turnNow, warning, type Reader } from './story';
import { ToyBattleDesk } from './ToyBattleDesk';
import { ToyBattleHelpCard, type ToyHelpContext } from './ToyBattleHelpCard';
import { ToyBattlePhone } from './ToyBattlePhone';
import { ToyBattleResult, ToyBattleScene } from './ToyBattleScenes';
import { ToyBattleTvTable } from './ToyBattleTvTable';
import { getConnectedTargetableBaseIds, getValidTargetBaseIds, rivalOf, setStandIn, takeAiTurn, troopLabel } from './toyBattleEngine';
import type { BaseNodeDef, ToyBattleState, TroopKind, TroopTile } from './types';
import { usePlay, type Ask } from './usePlay';

const SETUP_WAVES: readonly SetupWave[] = [
  { id: 'board', label: 'The board is laid out', delayMs: 0 },
  { id: 'hud', label: 'The medals lie between the bases', delayMs: 320 },
  { id: 'bases', label: 'Both headquarters are ready', delayMs: 780 },
  { id: 'rack', label: 'Both players take their first troops', delayMs: 1420 },
];

const HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '–', '8'], label: 'Pick a troop from your hand, or put it back' },
  { keys: ['Tab', 'Enter'], label: 'Go from base to base, and choose one' },
  { keys: ['D'], label: 'Draw troops from your bag' },
  { keys: ['S'], label: 'Skip a trick' },
  { keys: ['P'], label: 'Look at the board while a cutscene is open' },
  { keys: ['L'], label: 'What happened so far' },
  { keys: ['G'], label: 'All troops, boards and rules' },
  { keys: ['C'], label: 'Cutscenes on or off' },
  { keys: ['Esc'], label: 'Close, or choose again' },
  { keys: ['?'], label: 'This list' },
];

const TV_HOTKEYS: HotkeySpec[] = [
  { keys: ['Q'], label: 'Show the join code' },
  { keys: ['F'], label: 'Full screen' },
  { keys: ['C'], label: 'Cutscenes on or off' },
  { keys: ['P'], label: 'Look at the board while a cutscene is open' },
  { keys: ['G'], label: 'All troops, boards and rules' },
  { keys: ['?'], label: 'This list' },
];

/** Everybody has seen the last step by now. The next one of a computer player comes this much later. */
const COMPUTER_AFTER_MS = 900;
/** After a draw, people look at their new troops first. */
const COMPUTER_AFTER_DRAW_MS = 1700;
/** An announcement lies across the board so long, and nobody can follow a move behind it. */
const ANNOUNCED_MS = 4600;
/** The match does not stand still because somebody reads a pop-up on the device that moves the computer. */
const COMPUTER_ANYWAY_MS = 15000;

/** Two people with open hands look at what their move brought, before the other hand comes. */
const OPEN_HAND_MS = 2200;

/** What has come into a hand with its latest draw. */
function useNewTiles(rack: readonly TroopTile[], lost: readonly TroopTile[], whose: string): ReadonlySet<string> {
  const hand = useRef({ whose, rack, fresh: new Set<string>() as ReadonlySet<string> });
  const last = hand.current;
  if (last.whose !== whose) hand.current = { whose, rack, fresh: new Set() };
  else if (last.rack !== rack) {
    const added = rack.filter((t) => !last.rack.some((o) => o.id === t.id));
    const placed = last.rack.some((o) => !rack.some((t) => t.id === o.id) && !lost.some((t) => t.id === o.id));
    hand.current = { whose, rack, fresh: added.length ? new Set(added.map((t) => t.id)) : placed ? new Set() : last.fresh };
  }
  return hand.current.fresh;
}

/** What the player has picked, and what it will do. */
const AskBox: React.FC<{ ask: Ask }> = ({ ask }) => (
  <div className="tb-ask" role="status">
    {ask.tile && <img src={getTroopImageUrl(ask.tile.ownerIndex, ask.tile.kind)} alt="" />}
    <div>
      <p>{ask.question}</p>
      <ul>{ask.lines.map((line) => <li key={line}>{line}</li>)}</ul>
    </div>
  </div>
);

interface ToyBattleTableProps {
  state: ToyBattleState;
  lan: ReturnType<typeof useLanRoom<ToyBattleState>>;
  role: TvRole;
  /** Two people share this device, and do not want to show each other their troops. */
  handOver: boolean;
  /** Without a room: the same match once more. */
  onAgain: () => void;
  onNewGame: () => void;
  onOtherBoard: () => void;
  /** Somebody who watches wants to play after all. */
  onTakeSeat?: () => void;
  onBackHome: () => void;
}

/** A running match, on whatever device it is shown. */
export const ToyBattleTable: React.FC<ToyBattleTableProps> = ({ state, lan, role, handOver, onAgain, onNewGame, onOtherBoard, onTakeSeat, onBackHome }) => {
  const isPhone = useIsPhone();
  const isTouch = useIsTouch();
  const { isTv } = role;
  /** The big screen shows the board. Once it has been gone for a while, everybody has the board on their own. */
  const hasTv = role.sharedBoard && !lan.hostGone;
  const tvGone = role.sharedBoard && lan.hostGone;
  const beside = role.isHandheld && hasTv;
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference('toy-battle');
  const { players, seed } = state;
  const online = Boolean(lan.roomId);
  const over = state.winnerIndex !== null;
  const terrain = TERRAINS[state.terrainId];
  const guide = useMemo(() => toyBattleGuide(state.terrainId, state.specialBasesEnabled), [state.terrainId, state.specialBasesEnabled]);

  // ---- What this screen has told already. Whoever has moved is shown their own move at once. ----
  const { scene, close: closeScene, seen, untold, left } = useScenes(state, { on: cutscenesEnabled && !beside, silent: beside });
  const mover = untold.length ? untold[untold.length - 1].by : null;
  const settled = mover === null;

  // ---- Who is at this device ----
  const seatOf = (id: string | null): 0 | 1 | null => (id === players[0].id ? 0 : id === players[1].id ? 1 : null);
  const people = ([0, 1] as const).filter((i) => !players[i].isAi || players[i].standIn);
  const shared = !online && people.length === 2;
  const upNext = mover ?? state.currentPlayerIndex;
  const secret = shared && handOver;
  const { holder, cover } = useHandOver(secret && settled && !over ? { id: players[upNext].id, name: players[upNext].name } : null, secret, 'arcade', String(seed));
  const [openHand, setOpenHand] = useState(upNext);
  useEffect(() => {
    if (openHand === upNext) return;
    const timer = window.setTimeout(() => { holdTaps(); setOpenHand(upNext); }, OPEN_HAND_MS);
    return () => window.clearTimeout(timer);
  }, [openHand, upNext]);
  const seat = isTv ? null : online ? seatOf(lan.controlledPlayerId) : !shared ? people[0] ?? 0 : secret ? seatOf(holder) : openHand;
  /** "You" is only clear on a device of one's own. */
  const reader: Reader = shared ? null : seat;

  const busy = !settled && (left > 0 || mover !== seat);
  const toldLog = useRef(state.log);
  if (!busy) toldLog.current = state.log;
  /** What may be shown now: nothing gives a scene away before it has been played. */
  const view = useMemo(() => (busy ? { ...untilTold(state, seen), log: toldLog.current } : state), [state, busy, seen]);
  const viewOver = view.winnerIndex !== null;

  /** Nobody has moved yet: the table is laid out in front of everybody. */
  const fresh = !state.events?.length && state.turn === 1 && !over;
  const setup = useSetupChoreography({ matchKey: String(seed), waves: SETUP_WAVES, enabled: fresh && !isPhone, settleDurationMs: 560 });
  const myTurn = seat !== null && !viewOver && !busy && view.currentPlayerIndex === seat && !view.players[seat].isAi;
  const canAct = myTurn && !setup.isAnimating;
  useTableTurn({ mine: myTurn, online, name: 'Toy Battle' });

  // ---- Moves ----
  const { mutateShared, runsComputers } = lan;
  const act = (move: (now: ToyBattleState) => ToyBattleState) => mutateShared(
    // The turn may be over by the time this arrives: then it must not move for the other player.
    (now) => (now.currentPlayerIndex === seat && !now.players[now.currentPlayerIndex].isAi ? move(now) : now),
    (then, now) => now.turn === then.turn && now.currentPlayerIndex === then.currentPlayerIndex && now.pending?.type === then.pending?.type,
  );
  const play = usePlay(view, seat, canAct, act);

  const [help, setHelp] = useState<ToyHelpContext | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [hotkeysOpen, setHotkeysOpen] = useState(false);
  const [lostOf, setLostOf] = useState<0 | 1 | null>(null);
  const [peeking, setPeeking] = useState(false);
  const [looking, setLooking] = useState(false);
  const [showJoin, setShowJoin] = useState(false);
  const showScene = scene !== null && !beside;
  const covered = Boolean((showScene && !peeking) || cover || help || hotkeysOpen || lostOf !== null);

  // ---- The big moments ----
  const [begun, setBegun] = useMatchMemory('bgh.toy-battle.begun', String(seed), !fresh);
  useEffect(() => { if (!begun) setBegun(true); }, [begun, setBegun]);
  const low = settled ? ([0, 1] as const).filter((i) => almostOut(state, i)) : [];
  const lowId = low.join();
  const announced = useRef({ lowId: '', at: 0 });
  useEffect(() => { if (lowId && lowId !== announced.current.lowId) announced.current = { lowId, at: Date.now() }; }, [lowId]);
  useEffect(() => { if (tvGone) announced.current.at = Date.now(); }, [tvGone]);

  // ---- The computer player. One device moves it: the host’s, or another one while the host is gone. ----
  const computerMoves = !over && players[state.currentPlayerIndex].isAi && runsComputers && !setup.isAnimating && (online || (settled && !covered));
  const lastEvent = state.events?.[state.events.length - 1];
  const afterDraw = lastEvent?.kind === 'drew' && !players[lastEvent.by].isAi;
  useEffect(() => {
    if (!computerMoves) return;
    const timer = window.setTimeout(() => {
      // Chosen from the newest table: another device may have moved in the meantime.
      mutateShared((now) => (now.winnerIndex === null && now.players[now.currentPlayerIndex].isAi ? takeAiTurn(now) : now), undefined, true);
    }, !settled ? COMPUTER_ANYWAY_MS : fresh ? ANNOUNCED_MS : Math.max(announced.current.at + ANNOUNCED_MS - Date.now(), afterDraw ? COMPUTER_AFTER_DRAW_MS : COMPUTER_AFTER_MS));
    return () => window.clearTimeout(timer);
  }, [state, computerMoves, settled, fresh, afterDraw, mutateShared]);

  const threatenedHqIds = useMemo(() => {
    if (viewOver) return new Set<string>();
    return new Set(([0, 1] as const).flatMap((i) => {
      const reach = getConnectedTargetableBaseIds(view, i);
      return view.players[rivalOf(i)].hqBaseIds.filter((id) => reach.has(id));
    }));
  }, [view, viewOver]);

  const newTiles = useNewTiles(seat === null ? [] : view.players[seat].rack, seat === null ? [] : view.players[seat].discard, String(seat));

  // ---- Keyboard ----
  const openGuide = (tab: 'troops' | 'terrains' | 'rules') => setHelp({ mode: 'guide', tab, terrainId: state.terrainId });
  useTvHotkeys(isTv, () => setShowJoin(true), { c: toggleCutscenes, g: () => openGuide('rules'), '?': () => setHotkeysOpen(true) });
  useEffect(() => {
    if (isTv) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      // Pop-ups and dialogs of the hub have their own keys.
      if ((showScene && !peeking) || hotkeysOpen || document.querySelector('dialog[open], [aria-modal="true"]')) return;
      const key = e.key.toLowerCase();
      if (setup.isAnimating && (key === 'escape' || key === ' ')) {
        e.preventDefault();
        return setup.skip();
      }
      if (key === 'escape') return logOpen ? setLogOpen(false) : play.cancel();
      if (key === '?') return setHotkeysOpen(true);
      if (key === 'g') return openGuide('rules');
      if (key === 'l') return setLogOpen(!logOpen);
      if (key === 'c') return toggleCutscenes();
      if (key === 'd' && play.draws > 0) return isTouch ? play.arm('draw') : play.draw();
      if (key === 's' && canAct && view.pending) return play.arm('skip');
      const tile = play.placing && seat !== null ? view.players[seat].rack[Number(key) - 1] : undefined;
      if (tile && tile.id !== view.players[seat!].pinnedTileId && getValidTargetBaseIds(view, seat!, tile).length > 0) {
        play.pickTile(play.tile?.id === tile.id ? null : tile.id);
      } else if (key === 'enter' && play.ask?.action && !(e.target instanceof Element && e.target.closest('button, [role="button"], a, summary'))) {
        e.preventDefault();
        play.confirm();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // ---- Words ----
  const nameOf = (i: 0 | 1) => (i === reader ? 'You' : players[i].name);
  const landing = untold.filter((e) => e.kind !== 'shot' && e.kind !== 'medals' && e.kind !== 'won');
  const story = !busy ? null : scene ? sceneText(state, scene, reader) : { title: tell(state, landing, reader) || 'One moment.', text: '' };
  const passing = shared && !busy && !viewOver && seat !== view.currentPlayerIndex;
  const alarm = seat !== null && !busy ? warning(view, seat) : null;
  const news = story ? [story.text] : [alarm, ...latestTurn(view, reader)].filter((line): line is string => Boolean(line));
  const now = story ? story.title
    : viewOver ? outcome(view, reader)!.title
    : passing ? `${players[view.currentPlayerIndex].name} is next.`
    : seat !== null && players[seat].standIn ? 'The computer plays for you.'
    : `${online && seat === null && !isTv ? 'You are watching. ' : ''}${turnNow(view, shared ? view.currentPlayerIndex : reader, shared)}`;
  const line = (
    <TurnLine theme="arcade" className={`tb-line${alarm && !story ? ' is-alarm' : ''}`} mine={myTurn} last={(online ? lan.error : null) ?? news}>{now}</TurnLine>
  );
  const prompt = play.ask ? <AskBox ask={play.ask} /> : line;

  const backToResult = looking && <button type="button" className="tb-btn is-main" onClick={() => setLooking(false)}><Trophy size={18} aria-hidden="true" /> Result</button>;
  const menu = (
    <GameMenu
      theme="arcade" seed={seed} guide={guide} onRules={() => openGuide('rules')} playing={!over || !settled}
      lan={online ? { roomId: lan.roomId, connected: lan.connected, unsent: lan.unsent, clientsCount: lan.clientsCount, url: role.inviteUrl } : null}
      infoItems={[
        { id: 'board', icon: <MapIcon size={14} />, label: `${terrain.name} · ${state.medalGoal} medals win` },
        { id: 'special', icon: <Shield size={14} />, label: ruleCounts(terrain, state.specialBasesEnabled) ? terrain.specialTitle : 'Without special bases' },
      ]}
      actions={[
        ...(onTakeSeat ? [{ id: 'seat', label: 'Take a seat', icon: <UserPlus size={15} />, onClick: onTakeSeat }] : []),
        ...(isTv ? [] : [{ id: 'log', label: 'What happened so far', icon: <ScrollText size={15} />, onClick: () => setLogOpen(true) }]),
        { id: 'troops', label: 'All troops', icon: <BookOpen size={15} />, onClick: () => openGuide('troops') },
        { id: 'boards', label: 'Boards and special bases', icon: <Shield size={15} />, onClick: () => openGuide('terrains') },
        ...(beside ? [] : [{ id: 'cutscenes', label: 'Cutscenes', icon: <Swords size={15} />, badge: cutscenesEnabled ? 'ON' : 'OFF', keepOpen: true, onClick: toggleCutscenes }]),
        ...(isPhone ? [] : [{ id: 'hotkeys', label: 'Keys', icon: <Keyboard size={15} />, badge: '?', onClick: () => setHotkeysOpen(true) }]),
      ]}
      onNewGame={onNewGame} onBackHome={onBackHome}
    />
  );

  const board = {
    state: view, targets: play.targets, threatenedHqIds, untold, names: [nameOf(0), nameOf(1)] as const, side: (shared ? 0 : seat) ?? 0, hold: showScene && !peeking,
  };
  const inspectTroop = (kind: TroopKind) => setHelp({ mode: 'troop', kind, ownerIndex: seat ?? 0 });
  const inspectBase = (base: BaseNodeDef) => setHelp({ mode: 'stack', about: aboutBase(view, base, reader), stack: view.baseStacks[base.id] ?? [] });
  const table = { state: view, seat, reader, play, prompt, menu, board, newTiles, result: backToResult, onInspectTroop: inspectTroop, onInspectBase: inspectBase, onShowLost: setLostOf };

  return (
    <div className={isTv ? 'tb-tv' : `tb-shell ${isPhone ? 'tb-ph-shell' : 'tb-desk-shell'}`} style={isTv ? undefined : { backgroundImage: `url(${TABLE_BG_URL})` }}>
      <AwayNote
        lan={lan} seats={players} waitingFor={over ? null : players[state.currentPlayerIndex].id}
        onStandIn={(id, on) => mutateShared((s) => setStandIn(s, id, on), () => true, true)}
      />
      {isTv ? (
        <ToyBattleTvTable
          state={view} roomId={lan.roomId!} connected={lan.connected} menu={<>{backToResult}{menu}</>} board={board} boardClassName={setup.waveClass('bases', 'drop')}
          story={story} showJoin={showJoin} onShowJoin={setShowJoin}
        />
      ) : isPhone ? (
        <ToyBattlePhone {...table} hasTv={hasTv} onGoOn={beside && scene ? closeScene : undefined} onTakeSeat={onTakeSeat} />
      ) : (
        <ToyBattleDesk {...table} setup={setup} onShowLog={() => setLogOpen(true)} onShowBoards={() => openGuide('terrains')} onTakeSeat={onTakeSeat} />
      )}

      <SetupStageToast setup={setup} />
      <Moment
        id={begun ? 'start' : 'setup'} theme="arcade" hold={setup.isAnimating || covered}
        title={state.startingPlayerIndex === reader ? 'You go first!' : `${players[state.startingPlayerIndex].name} goes first!`}
        text={`Walk into the other headquarters, or be first to ${state.medalGoal} medals.`}
      />
      <Moment
        id={lowId} theme="arcade" hold={low.length === 0 || covered}
        title={`${low.length === 2 ? 'Both of you are' : low[0] === reader ? 'You are' : `${players[low[0] ?? 0].name} is`} almost out of troops!`}
        text="When somebody can neither draw nor place one, the match ends, and most medals win."
      />
      <Moment
        id={tvGone ? 'gone' : 'there'} theme="arcade" hold={!tvGone || isTv || covered}
        title="The big screen is gone" text="The match goes on here."
      />

      {logOpen && (
        <aside className="tb-log" role="dialog" aria-label="What happened so far">
          <header>
            <h2>What happened</h2>
            <button type="button" className="tb-close" onClick={() => setLogOpen(false)} aria-label="Close: What happened"><X size={20} /></button>
          </header>
          <ol>
            {view.log.map((entry, i, all) => (
              <li key={entry.id} className={`is-${entry.category}`}>
                {all[i - 1]?.turn !== entry.turn && <h3>Round {entry.turn}</h3>}
                {entry.message}
              </li>
            ))}
          </ol>
        </aside>
      )}
      {lostOf !== null && (
        <TableDialog className="bgh-dialog-frame" maxWidth={560} label="Lost troops" onDismiss={() => setLostOf(null)}>
          <div className="tb-card">
            <header>
              <h2>{lostOf === reader ? 'Your lost troops' : `${players[lostOf].name}’s lost troops`}</h2>
              <button type="button" className="tb-close" onClick={() => setLostOf(null)} aria-label="Close: Lost troops"><X size={20} /></button>
            </header>
            <p>Knocked out by Jumbo or shot by XB-42. They stay out of the match{state.terrainId === 'cemetery' && state.specialBasesEnabled ? ', unless a pumpkin brings them back' : ''}.</p>
            <ul className="tb-tiles">
              {view.players[lostOf].discard.map((tile) => (
                <li key={tile.id}>
                  <button type="button" onClick={() => { setLostOf(null); setHelp({ mode: 'troop', kind: tile.kind, ownerIndex: tile.ownerIndex }); }}>
                    <img src={getTroopImageUrl(tile.ownerIndex, tile.kind)} alt="" />
                    <b>{troopLabel(tile)}</b>
                    <small>{TROOP_DEFS[tile.kind].shortEffect}</small>
                    <Info size={16} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </TableDialog>
      )}

      {cover}
      {over && settled && !looking && (
        <ToyBattleResult state={state} reader={reader} onLook={() => setLooking(true)}>
          <NextGame lan={lan} seats={players} onLocal={onAgain} theme="arcade" tv={isTv} />
          {online ? <p className="tb-result-hint">Another board can be chosen in the waiting room.</p> : <button type="button" className="tb-btn" onClick={onOtherBoard}>Another board</button>}
        </ToyBattleResult>
      )}
      {showScene && (
        <ToyBattleScene
          state={state} scene={scene} reader={reader} peeking={peeking} onPeek={() => setPeeking((v) => !v)}
          onDisable={() => setCutscenesEnabled(false)} onClose={() => { setPeeking(false); closeScene(); }}
        />
      )}
      {hotkeysOpen && <HotkeysGuideModal title="Keys" subtitle={isTv ? 'For the TV. Everybody plays on their phone.' : undefined} accentColor="#f59e0b" shortcuts={isTv ? TV_HOTKEYS : HOTKEYS} onClose={() => setHotkeysOpen(false)} />}
      <ToyBattleHelpCard context={help} onChangeContext={setHelp} />
    </div>
  );
};
