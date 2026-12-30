import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Keyboard, ScrollText, Sparkles } from 'lucide-react';
import { HotkeysGuideModal } from '../../../hub/CombatCutsceneShell';
import { FinalCount } from '../../../hub/finalCount';
import { GameMenu } from '../../../hub/GameMenu';
import { useMatchMemory } from '../../../hub/partyCoach';
import { AwayNote, Moment, useTableTurn } from '../../../hub/tableCoach';
import { NextGame } from '../../../hub/tableRoom';
import { useTvHotkeys, type TvRole } from '../../../hub/tvRoom';
import type { useLanRoom } from '../../../hub/useLanRoom';
import { SetupStageToast } from '../../../hub/useSetupChoreography';
import { useCutscenesPreference } from '../../../hub/useTabletopPreferences';
import { useIsPhone } from '../../../hub/useViewport';
import { getActivePlayer, getPlayer, isComputersMove, runCobAiStep, setStandIn } from '../cobEngine';
import { IconHelpModal } from '../CobIcons';
import { finalRows, tieReason } from '../finalRows';
import { COB_GUIDE } from '../guide';
import { newsOf, roundMoment } from '../turnWords';
import type { CobGameState, CobPlayerState } from '../types';
import { useCobMoment, useCobShow, useLineOn } from '../useCobShow';
import { COB_HOTKEYS, COB_TV_HOTKEYS, GAME_ID } from '../viewHelpers';
import { LogDialog, RoundStage, ScoreScene } from './CobPopups';
import { CobSeat } from './CobSeat';
import { CobTvTable } from './CobTvTable';

/** For each step of a computer player: the tile travels, and the eye goes with it. */
const COMPUTER_STEP_MS = 1500;
/** In a room, the match does not wait longer than this for a pop-up that somebody has left open. */
const PATIENCE_MS = 9000;

interface CobTableProps {
  state: CobGameState;
  lan: ReturnType<typeof useLanRoom<CobGameState>>;
  role: TvRole;
  onNewGame: () => void;
  onBackHome: () => void;
}

/** A running match: what is the same on the TV, on a laptop and on a phone. */
export const CobTable: React.FC<CobTableProps> = ({ state, lan, role: { isTv, isHandheld, inviteUrl }, onNewGame, onBackHome }) => {
  const isPhone = useIsPhone();
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference(GAME_ID);
  const { players, pending, gameOver } = state;
  const seed = state.seed ?? 0;
  const acting = pending ? getPlayer(state, pending.playerId) : getActivePlayer(state);

  // ---- Who is at this device ----
  const online = Boolean(lan.roomId);
  const people = players.filter((p) => !p.isAi || p.standIn);
  const shared = !online && people.length > 1;
  const me = isTv ? null : online ? players.find((p) => p.id === lan.controlledPlayerId) ?? null : shared && !acting.isAi ? acting : people[0] ?? null;
  /** "You" is only clear on a device of one's own. */
  const nameOf = (p: CobPlayerState) => (p.id === me?.id && !shared ? 'You' : p.name);
  useTableTurn({ mine: me !== null && acting.id === me.id && !me.isAi && !gameOver, online: online && !isTv, name: COB_GUIDE.name });

  const [open, setOpen] = useState<'rules' | 'log' | 'keys' | null>(null);
  const [showJoin, setShowJoin] = useState(false);
  /** The winner has been named, so everything else may say it as well. */
  const [counted, setCounted] = useMatchMemory('bgh.cob.counted', seed, false);
  const countRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!gameOver || counted) return;
    const node = countRef.current;
    if (!node) return;
    const done = () => Boolean(node.querySelector('.fc-root[data-over], .fc-back'));
    if (done()) { setCounted(true); return; }
    const observer = new MutationObserver(() => {
      if (done()) setCounted(true);
    });
    observer.observe(node, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-over'] });
    return () => observer.disconnect();
  }, [gameOver, counted, setCounted]);
  const show = useCobShow(state, { handheld: isHandheld, cutscenes: cutscenesEnabled, mine: (id) => isTv || shared || id === me?.id });
  const moment = useCobMoment(state);
  const { title, text } = useMemo(() => {
    const first = getPlayer(state, state.turnOrder[0]);
    return moment === 'start' ? { title: nameOf(first) === 'You' ? 'You start!' : `${first.name} starts!`, text: 'Take a tile, and place it with the other die.' } : roundMoment(state);
  }, [moment, state]);
  const holdLine = show.busy || show.roundAnim !== null || gameOver;
  const lineOn = useLineOn(moment, `${title} ${text}`, holdLine);

  // The waiting room may have been scrolled.
  useLayoutEffect(() => { window.scrollTo(0, 0); }, []);

  // ---- Computer players. One device moves them: the host’s, or another one while the host is gone. ----
  const [impatient, setImpatient] = useState(false);
  /** Behind something big, nobody would see what a computer player does. */
  const watching = show.busy || lineOn;
  useEffect(() => {
    if (!online || !watching) return;
    const timer = window.setTimeout(() => setImpatient(true), PATIENCE_MS);
    return () => {
      window.clearTimeout(timer);
      setImpatient(false);
    };
  }, [online, watching]);
  const { mutateShared, runsComputers } = lan;
  const computerMoves = isComputersMove(state) && runsComputers && (!watching || impatient) && (online || !open);
  useEffect(() => {
    if (!computerMoves) return;
    const timer = window.setTimeout(() => {
      // Chosen from the newest table: another device may have moved in the meantime.
      mutateShared((now) => (isComputersMove(now) ? runCobAiStep(now) : now), undefined, true);
    }, COMPUTER_STEP_MS);
    return () => window.clearTimeout(timer);
  }, [state, computerMoves, mutateShared]);

  const toggleWindow = (window: 'rules' | 'keys') => setOpen((now) => (now === window ? null : window));
  useTvHotkeys(isTv, () => setShowJoin(true), { g: () => toggleWindow('rules'), v: toggleCutscenes, '?': () => toggleWindow('keys') });
  const close = useRef(() => setOpen(null));
  useEffect(() => {
    if (open !== 'rules') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && e.key.toLowerCase() !== 'g') return;
      e.preventDefault();
      e.stopPropagation();
      close.current();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open]);

  const menu = (
    <GameMenu
      theme="burgundy" seed={state.seed} guide={COB_GUIDE} playing={!gameOver} onRules={() => setOpen('rules')}
      lan={online ? { roomId: lan.roomId, connected: lan.connected, unsent: lan.unsent, clientsCount: lan.clientsCount, url: inviteUrl } : null}
      actions={[
        { id: 'cutscenes', label: `Cutscenes: ${cutscenesEnabled ? 'ON' : 'OFF'}`, icon: <Sparkles size={15} />, keepOpen: true, onClick: toggleCutscenes },
        { id: 'rules', label: isPhone ? 'All the rules' : 'All the rules (G)', icon: <BookOpen size={15} />, onClick: () => setOpen('rules') },
        ...(isTv ? [] : [{ id: 'log', label: isPhone ? 'What happened so far' : 'What happened so far (L)', icon: <ScrollText size={15} />, onClick: () => setOpen('log') }]),
        ...(isPhone ? [] : [{ id: 'keys', label: 'Keys (?)', icon: <Keyboard size={15} />, onClick: () => setOpen('keys') }]),
      ]}
      onNewGame={onNewGame} onBackHome={onBackHome}
    />
  );

  return (
    <>
      <AwayNote lan={lan} seats={gameOver ? [] : players} waitingFor={gameOver || acting.id === me?.id ? null : acting.id} onStandIn={(id, on) => mutateShared((now) => setStandIn(now, id, on), () => true, true)} />
      {isTv ? (
        <CobTvTable state={state} lan={lan} show={show} counted={counted} acting={acting} menu={menu} showJoin={showJoin} onShowJoin={setShowJoin} />
      ) : (
        <CobSeat
          state={state} lan={lan} me={me} shared={shared} acting={acting} show={show} counted={counted} nameOf={nameOf} menu={menu}
          covered={open !== null} onOpen={setOpen} onToggleCutscenes={toggleCutscenes}
        />
      )}

      <SetupStageToast setup={show.setup} />
      <RoundStage show={show} />
      <Moment id={moment} title={title} text={text} theme="burgundy" hold={holdLine} />
      <ScoreScene show={show} name={show.story ? nameOf(getPlayer(state, show.story.by)) : ''} onDisable={() => setCutscenesEnabled(false)} />
      <IconHelpModal open={open === 'rules'} playerCount={players.length} onClose={() => setOpen(null)} />
      {open === 'log' && <LogDialog state={state} log={newsOf(state, counted, show.rolling)} me={shared ? null : me?.id ?? null} onClose={() => setOpen(null)} />}
      {open === 'keys' && <HotkeysGuideModal title="Keys" subtitle={isTv ? 'Everybody moves on their phone.' : undefined} accentColor="#d97706" shortcuts={isTv ? COB_TV_HOTKEYS : COB_HOTKEYS} onClose={() => setOpen(null)} />}
      {gameOver && state.finalScores && (
        <div className="cob-count" ref={countRef}>
          <FinalCount
            match={seed} players={players} rows={finalRows(state)} winners={state.winnerIds} reason={tieReason(state)} meId={shared ? null : me?.id ?? null} theme="burgundy" tv={isTv}
            next={<NextGame lan={lan} seats={players} onLocal={onNewGame} theme="burgundy" tv={isTv} />}
          />
        </div>
      )}
    </>
  );
};
