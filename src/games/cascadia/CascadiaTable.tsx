import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Keyboard, ScrollText, Sparkles, UserPlus, X } from 'lucide-react';
import { CombatCutsceneModal, HotkeysGuideModal, type HotkeySpec } from '../../hub/CombatCutsceneShell';
import { FinalCount } from '../../hub/finalCount';
import { GameMenu } from '../../hub/GameMenu';
import { CoachTip, useFirstTimeTips, useMatchMemory } from '../../hub/partyCoach';
import { AskFirst, AwayNote, Moment, TurnLine, useTableTurn } from '../../hub/tableCoach';
import { NextGame } from '../../hub/tableRoom';
import type { useLanRoom } from '../../hub/useLanRoom';
import { SetupStageToast, useSetupChoreography } from '../../hub/useSetupChoreography';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useIsPhone } from '../../hub/useViewport';
import { playComputerStep } from './ai';
import { ALL_ANIMALS, ANIMAL_META, CASCADIA_ASSETS, holdPictures } from './assets';
import { placeTowards, type Placing } from './CascadiaBoard';
import { CascadiaDock, KindIcon } from './CascadiaDock';
import { CascadiaHelpCard, type CascadiaInspectTarget } from './CascadiaHelpCard';
import { CascadiaMap } from './CascadiaMap';
import { CascadiaMarket, type MixedPair } from './CascadiaMarket';
import { CascadiaPhone, SEE_RESULT_MS } from './CascadiaPhone';
import { CascadiaPlayers } from './CascadiaPlayers';
import { ScoringList } from './CascadiaScoring';
import { getScoringCard } from './data';
import { applyCascadiaAction, coordKey, finalPoints, getLegalTileCoords, getLegalTokenCoords, getMarketOverpopulation, landPoints, pointChanges, withAnimal, withTile } from './engine';
import { CASCADIA_GUIDE } from './guide';
import { againText, finalRows, handTile, logText, newsFor, nowText, sceneText, tieText, wrongTileText } from './tell';
import type { Animal, AxialCoord, CascadiaAction, CascadiaPlayer, CascadiaState, PlacedTile, Points } from './types';

const HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '2', '3', '4'], label: 'Take one of the four pairs' },
  { keys: ['←', '↑', '↓', '→'], label: 'Choose a space for the tile or the animal' },
  { keys: ['Q', 'E'], label: 'Turn the tile to the left or to the right' },
  { keys: ['Enter'], label: 'Place the tile or the animal where you have put it' },
  { keys: ['+', '-', '0'], label: 'Make the map larger or smaller, or show the whole land' },
  { keys: ['G'], label: 'All the rules' },
  { keys: ['L'], label: 'What happened so far' },
  { keys: ['P'], label: 'Look at the board while a pop-up is open' },
  { keys: ['Esc'], label: 'Close, or choose again' },
  { keys: ['?'], label: 'This list' },
];

/** Each line stays long enough to be read. */
const SETUP_LINE_MS = 1100;
const SETUP_WAVES = [
  { id: 'board', label: 'Everybody gets three tiles', delayMs: 0 },
  { id: 'market', label: 'Four pairs are laid out', delayMs: SETUP_LINE_MS },
  { id: 'cards', label: 'Every animal gets a goal card', delayMs: 2 * SETUP_LINE_MS },
];

/** What is on the table comes first, then all the pictures that may still come out of the bag. */
const PICTURES_AFTER_MS = 4000;
/** For each step of a computer player: long enough for a piece to travel, and for the eye to go with it. */
const COMPUTER_STEP_MS = 1400;
/** The piece arrives first, and then the pop-up tells about it. */
const SCENE_AFTER_MS = 900;
const PINECONE_SCENE_MS = 5000;
const HINT_MS = 3500;

/** Something chosen on this screen. It is over as soon as `step` changes. */
function useChoice<T>(step: string, start: T): [T, (next: T) => void] {
  const [choice, setChoice] = useState({ step, value: start });
  return [choice.step === step ? choice.value : start, (value) => setChoice({ step, value })];
}

/** Several people share a device: whoever has moved keeps the table for a moment, to see what came of it. */
function useHolder(next: string | null): string | null {
  const [holder, setHolder] = useState(next);
  useEffect(() => {
    if (next === null || next === holder) return;
    const timer = window.setTimeout(() => setHolder(next), SEE_RESULT_MS);
    return () => window.clearTimeout(timer);
  }, [next, holder]);
  return holder;
}

interface CascadiaTableProps {
  state: CascadiaState;
  lan: ReturnType<typeof useLanRoom<CascadiaState>>;
  onNewGame: () => void;
  onBackHome: () => void;
  /** Somebody who only watches wants to play after all. */
  onSit?: () => void;
}

export const CascadiaTable: React.FC<CascadiaTableProps> = ({ state, lan, onNewGame, onBackHome, onSit }) => {
  const isPhone = useIsPhone();
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference('cascadia');
  const tips = useFirstTimeTips('cascadia');
  const { players, turnStep, seed } = state;
  const { cards } = state.scoringConfig;
  const playing = state.phase === 'playing';
  const lastRound = playing && state.round === state.totalRounds;
  const alone = players.length === 1;
  const active = players[state.activePlayerIndex];
  useEffect(() => {
    const timer = window.setTimeout(() => holdPictures(cards), PICTURES_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, []);

  // ---- Who is at this device ----
  const online = Boolean(lan.roomId);
  const people = players.filter((p) => !p.isAi || p.standIn);
  const shared = !online && people.length > 1;
  const holder = useHolder(shared && playing ? active.id : null);
  const meId = online ? lan.controlledPlayerId : shared ? holder : people[0]?.id ?? null;
  const me = players.find((p) => p.id === meId) ?? null;
  const isMyTurn = playing && active === me && !active.isAi;
  /** "You" is only clear on a device of one's own. */
  const youId = shared ? null : meId;
  const nameOf = (p: CascadiaPlayer) => (p.id === youId ? 'You' : p.name);
  useTableTurn({ mine: isMyTurn, online, name: 'Cascadia' });

  /** The winner has been named here, so the rest of the table may say it as well. */
  const [told, setTold] = useMatchMemory('cascadia.counted', seed, false);
  const counted = told && !playing;
  /** What a land is worth. The bonus for the biggest lands comes with the final count, and not before it. */
  const worth = (p: CascadiaPlayer): Points => {
    const score = counted ? state.scores?.find((s) => s.playerId === p.id) : undefined;
    return score ? finalPoints(score) : landPoints(p, cards);
  };

  // ---- What is chosen on this screen ----
  const step = [state.round, active.id, turnStep, state.draftedTileDefId, state.draftedToken].join();
  const [spot, setSpot] = useChoice<AxialCoord | null>(step, null);
  const [rotation, setRotation] = useChoice(step, 0);
  const [mixed, setMixed] = useChoice<MixedPair>(step, { tile: null, animal: null });
  const [swap, setSwap] = useChoice<number[] | null>(step, null);
  const [hint, setHint] = useChoice<{ text: string } | null>(step, null);
  const [viewing, setViewing] = useChoice<string | null>(`${isMyTurn ? step : 'waiting'} ${me ? Object.keys(me.board).length : ''}`, null);
  const [askGiveBack, setAskGiveBack] = useChoice(step, false);
  useEffect(() => {
    if (!hint) return;
    const timer = window.setTimeout(() => setHint(null), HINT_MS);
    return () => window.clearTimeout(timer);
  }, [hint]);

  const [inspect, setInspect] = useState<CascadiaInspectTarget | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [hotkeysOpen, setHotkeysOpen] = useState(false);
  const [peeking, setPeeking] = useState(false);

  // Whoever only watches sees the land where something happens
  const before = players[(state.activePlayerIndex + players.length - 1) % players.length];
  const watched = turnStep === 'draft' && before.lastTileKey ? before : active;
  const viewed = players.find((p) => p.id === viewing) ?? me ?? watched;
  const hand = handTile(state);
  const placing: Placing | null = !isMyTurn || viewed !== me ? null
    : turnStep === 'place-tile' && hand ? { kind: 'tile', tile: hand, rotation, spot }
    : turnStep === 'place-token' && state.draftedToken ? { kind: 'animal', animal: state.draftedToken, spot }
    : null;
  const points = useMemo(() => worth(viewed), [viewed, cards, counted]);
  const preview = useMemo(() => {
    if (!placing?.spot) return null;
    const { q, r } = placing.spot;
    const key = coordKey(q, r);
    return pointChanges(points, landPoints(placing.kind === 'tile'
      ? { ...viewed, board: withTile(viewed.board, placing.tile, q, r, placing.rotation) }
      : { board: withAnimal(viewed.board, key, placing.animal), natureTokens: viewed.natureTokens + Number(viewed.board[key].keystone) }, cards));
  }, [viewed, cards, points, placing?.kind, spot, rotation]);

  /** Nobody has moved yet: the table is laid out in front of everybody. */
  const fresh = players.every((p) => p.lastTileKey === null) && turnStep === 'draft';
  const setupAnim = useSetupChoreography({ matchKey: String(seed), waves: SETUP_WAVES, enabled: fresh, settleDurationMs: SETUP_LINE_MS });

  // ---- Moves ----
  const act = (action: CascadiaAction) => lan.mutateShared(
    // The turn may be over by the time this arrives: then it must not move for somebody else.
    (now) => (now.players[now.activePlayerIndex].id === meId && !now.players[now.activePlayerIndex].isAi ? applyCascadiaAction(now, action) : now),
    (then, now) => now.round === then.round && now.activePlayerIndex === then.activePlayerIndex && now.turnStep === then.turnStep,
  );
  const place = () => {
    if (!placing?.spot) return;
    const { q, r } = placing.spot;
    act(placing.kind === 'tile' ? { type: 'place-tile', q, r, rotation: placing.rotation } : { type: 'place-token', q, r });
  };
  const giveBack = () => {
    if (placing?.kind !== 'animal') return;
    if (getLegalTokenCoords(viewed.board, placing.animal).length > 0) setAskGiveBack(true);
    else act({ type: 'discard-token' });
  };
  const onSpace = (at: AxialCoord) => {
    if (spot?.q === at.q && spot.r === at.r) setRotation(rotation + 1);
    else setSpot(at);
  };
  const onTile = (tile: PlacedTile) => {
    if (!placing) setInspect({ kind: 'tile', tile });
    else if (placing.kind === 'tile') setHint({ text: 'Choose a green space next to your land.' });
    else if (tile.token || !tile.animals.includes(placing.animal)) setHint({ text: wrongTileText(placing.animal) });
    else setSpot({ q: tile.q, r: tile.r });
  };

  // ---- Pop-ups about something special. A page that has just been opened starts with the next one. ----
  const event = state.lastEvent;
  const [seenEvent, setSeenEvent] = useMatchMemory('cascadia.seenEvent', seed, event?.id ?? 0);
  const [dueEvent, setDueEvent] = useState(0);
  const isNews = Boolean(event && cutscenesEnabled && playing && event.id > seenEvent
    && (event.kind === 'overpopulation' ? event.animal : event.kind === 'keystone' && (shared || event.playerId === meId)));
  useEffect(() => {
    if (!isNews) return;
    const timer = window.setTimeout(() => setDueEvent(event!.id), SCENE_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [isNews, event?.id]);
  const scene = isNews && event!.id === dueEvent ? event : null;
  const sceneWords = scene && sceneText(scene, nameOf(players.find((p) => p.id === scene.playerId) ?? active), lastRound);
  const closeScene = () => {
    setPeeking(false);
    setSeenEvent(dueEvent);
  };
  const covered = Boolean((scene && !peeking) || inspect || logOpen || hotkeysOpen || askGiveBack);

  // ---- Computer players. One device moves them: the host’s, or another one while the host is gone. ----
  const { mutateShared, runsComputers } = lan;
  const computerMoves = playing && active.isAi && runsComputers && !setupAnim.isAnimating && (online || !covered);
  useEffect(() => {
    if (!computerMoves) return;
    const timer = window.setTimeout(() => {
      // Chosen from the newest table: another device may have moved in the meantime.
      mutateShared((now) => (now.phase === 'playing' && now.players[now.activePlayerIndex].isAi ? playComputerStep(now) : now), undefined, true);
    }, COMPUTER_STEP_MS);
    return () => window.clearTimeout(timer);
  }, [state, computerMoves, mutateShared]);

  // ---- The big moments ----
  const [begun, setBegun] = useMatchMemory('cascadia.begun', seed, !fresh);
  useEffect(() => { if (!begun) setBegun(true); }, [begun]);

  // ---- Keyboard ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      // Pop-ups and dialogs of the hub have their own keys.
      if (scene || hotkeysOpen || document.querySelector('dialog[open]') || (!playing && !counted)) return;
      const key = e.key.toLowerCase();
      if (key === 'escape') {
        if (inspect) setInspect(null);
        else if (logOpen) setLogOpen(false);
        else if (spot) setSpot(null);
        else if (swap) setSwap(null);
        else if (viewing) setViewing(null);
        return;
      }
      if (key === '?') return setHotkeysOpen(true);
      if (key === 'g') return setInspect(inspect ? null : { kind: 'guide' });
      if (key === 'l') return setLogOpen(!logOpen);
      if (inspect || logOpen || !isMyTurn) return;
      if (turnStep === 'draft') {
        const slot = Number(key) - 1;
        if (state.market[slot] && !state.natureDecoupleActive && !swap) act({ type: 'draft-pair', tileSlot: slot, tokenSlot: slot });
      } else if (placing && key.startsWith('arrow')) {
        const { board, lastTileKey } = viewed;
        const places = placing.kind === 'tile' ? getLegalTileCoords(board) : getLegalTokenCoords(board, placing.animal);
        const next = placeTowards(key, places, placing.spot, board[lastTileKey ?? ''] ?? Object.values(board)[0]);
        e.preventDefault();
        if (next) setSpot(next);
      } else if (placing?.kind === 'tile' && key === 'q') setRotation(rotation - 1);
      else if (placing?.kind === 'tile' && (key === 'e' || key === 'r')) setRotation(rotation + 1);
      else if (key === 'enter' && placing?.spot) {
        const button = e.target instanceof Element ? e.target.closest('button, a, summary') : null;
        if (button && !button.matches('.is-turn, .cas-place')) return;
        e.preventDefault();
        place();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  });

  // ---- The parts of the table ----
  const menu = (
    <GameMenu
      theme="forest" seed={seed} guide={CASCADIA_GUIDE} playing={playing} onRules={() => setInspect({ kind: 'guide' })}
      lan={online ? { roomId: lan.roomId, connected: lan.connected, unsent: lan.unsent, clientsCount: lan.clientsCount } : null}
      actions={[
        ...(onSit && playing ? [{ id: 'sit', label: 'Take a seat', icon: <UserPlus size={15} />, onClick: onSit }] : []),
        { id: 'cutscenes', label: `Cutscenes: ${cutscenesEnabled ? 'ON' : 'OFF'}`, icon: <Sparkles size={15} />, keepOpen: true, onClick: toggleCutscenes },
        { id: 'rules', label: isPhone ? 'All the rules' : 'All the rules (G)', icon: <BookOpen size={15} />, onClick: () => setInspect({ kind: 'guide' }) },
        isPhone
          ? { id: 'log', label: 'What happened so far', icon: <ScrollText size={15} />, onClick: () => setLogOpen(true) }
          : { id: 'hotkeys', label: 'Keys (?)', icon: <Keyboard size={15} />, onClick: () => setHotkeysOpen(true) },
      ]}
      onNewGame={online ? undefined : onNewGame} onBackHome={onBackHome}
    />
  );
  const eager = players.filter((p) => p.id !== meId && lan.lobby?.again?.includes(lan.seatOwners[p.id])).map((p) => p.name);
  const line = (
    <TurnLine theme="forest" className={`cas-line${counted ? ' is-over' : ''}`} mine={isMyTurn} last={lan.error ?? (counted ? againText(eager) : meId === null ? (newsFor(state.log, null, null)[0] ?? null) : newsFor(state.log, meId, youId))}>
      {nowText({
        state, meId, mine: isMyTurn, shared, counted, swapping: swap !== null,
        chosen: turnStep === 'draft' ? (state.natureDecoupleActive ? mixed.tile !== null && mixed.animal !== null : Boolean(swap?.length)) : spot !== null,
      })}
    </TurnLine>
  );
  const map = (toPairs?: () => void) => (
    <CascadiaMap
      board={`${seed}-${viewed.id}`} player={viewed} placing={placing} markLast={!placing} hold={Boolean(scene) && !peeking} onSpace={onSpace} onTile={onTile}
    >
      <CascadiaDock
        state={state} player={viewed} title={viewed.id === youId ? 'Your land' : `${viewed.name}’s land`} points={points}
        placing={placing} preview={preview} hint={hint?.text ?? null}
        onTurn={(by) => setRotation(rotation + by)} onPlace={place} onPutBack={() => act({ type: 'undo-draft' })} onGiveBack={giveBack}
        onKind={(of) => setInspect({ kind: 'points', of })} onHome={me && viewed !== me ? () => setViewing(null) : undefined} onMarket={toPairs}
      />
    </CascadiaMap>
  );
  const chooser = isMyTurn && turnStep === 'draft' ? me : null;
  const pairs = (
    <CascadiaMarket
      state={state} chooser={chooser} mixed={mixed} onMixed={setMixed} swap={swap} onSwap={setSwap} onAction={act} numbered={!isPhone} hold={Boolean(scene) && !peeking}
    />
  );
  const threeFree = getMarketOverpopulation(state.market)?.count === 3 && !state.usedOptionalWipeThisTurn;
  const pairTip = chooser && !swap && !state.natureDecoupleActive && !(isPhone && (threeFree || chooser.natureTokens > 0)) && (
    <div className="tc-theme" data-theme="forest">
      <CoachTip tips={tips} id="pair" title="A tile and its animal">
        The small pictures show who can live on a tile. The animal can also go on another free tile of yours.
      </CoachTip>
    </div>
  );

  return (
    <div className="cas-shell" style={{ backgroundImage: `linear-gradient(180deg, rgba(6,16,20,0.45), rgba(6,16,20,0.68)), url(${CASCADIA_ASSETS.tabletop})` }}>
      <AwayNote
        lan={lan} seats={players} waitingFor={playing && active !== me ? active.id : null}
        onStandIn={(playerId, on) => mutateShared((now) => applyCascadiaAction(now, { type: 'stand-in', playerId, on }), () => true, true)}
      />
      {isPhone ? (
        <CascadiaPhone
          state={state} me={me} isMyTurn={isMyTurn} busy={covered || setupAnim.isAnimating} menu={menu} line={line} map={map} pairs={<>{pairs}{pairTip}</>}
          goals={<ScoringList state={state} me={me} worth={worth} onCard={(of) => setInspect({ kind: 'points', of })} />}
          nameOf={nameOf} worth={worth} onView={setViewing}
        />
      ) : (
        <div className="cas-desktop">
          <header className="cas-topbar">
            <strong>Cascadia</strong>
            <span className="cas-pill">Turn {state.round} of {state.totalRounds}</span>
            <button type="button" className="cas-btn" onClick={() => setLogOpen(true)}><ScrollText size={17} /> What happened</button>
            {menu}
          </header>
          {line}
          <aside className="cas-rail">
            <section className={`cas-panel ${setupAnim.waveClass('market')}`}>
              <h2>{chooser ? 'Take one pair' : 'On offer'}</h2>
              {pairs}
            </section>
            <div className="cas-rail-more">
              {pairTip}
              <section className={`cas-panel ${setupAnim.waveClass('cards')}`}>
                <h2>What the animals want</h2>
                <ul className="cas-wishes">
                  {ALL_ANIMALS.map((animal) => (
                    <li key={animal}>
                      <button type="button" onClick={() => setInspect({ kind: 'points', of: animal })} title="Show the goal card">
                        <KindIcon kind={animal} /> {getScoringCard(animal, cards[animal]).wish}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </aside>
          <main className={`cas-stage ${setupAnim.waveClass('board')}`}>{map()}</main>
          <CascadiaPlayers state={state} nameOf={nameOf} worth={worth} viewedId={viewed.id} onView={setViewing} />
        </div>
      )}

      <SetupStageToast setup={setupAnim} />
      {playing && (
        <Moment
          id={lastRound ? 'last' : begun ? 'start' : 'setup'} theme="forest" hold={setupAnim.isAnimating || covered || isNews}
          title={lastRound ? 'The last turn!' : alone ? 'Your land begins!' : players[0].id === youId ? 'You start!' : `${players[0].name} starts!`}
          text={lastRound ? (alone ? 'Then the points are counted.' : 'Everybody has one more. Then the points are counted.')
            : alone ? 'You have 20 turns. How many points can you get?' : 'Everybody has 20 turns. The most points win.'}
        />
      )}

      {logOpen && (
        <div className="cas-drawer-backdrop" onClick={() => setLogOpen(false)}>
          <div className="cas-drawer" role="dialog" aria-modal="true" aria-label="What happened" onClick={(e) => e.stopPropagation()}>
            <div className="cas-modal-head">
              <h2>What happened</h2>
              <button type="button" className="cas-icon-btn" onClick={() => setLogOpen(false)} aria-label="Close: What happened"><X size={20} /></button>
            </div>
            <ol className="cas-log">
              {[...state.log].reverse().map((entry, i, all) => (
                <li key={entry.id}>
                  {all[i - 1]?.turn !== entry.turn && <h3>Turn {entry.turn}</h3>}
                  {logText(entry, youId)}
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
      {inspect && <CascadiaHelpCard target={inspect} state={state} me={me} nameOf={nameOf} worth={worth} onClose={() => setInspect(null)} />}
      {hotkeysOpen && <HotkeysGuideModal title="Keys" shortcuts={HOTKEYS} onClose={() => setHotkeysOpen(false)} />}
      {askGiveBack && state.draftedToken && (
        <AskFirst title={`Give the ${ANIMAL_META[state.draftedToken].one} back?`} yes="Give it back" no="Keep it" theme="forest" onNo={() => setAskGiveBack(false)} onYes={() => act({ type: 'discard-token' })}>
          It could still move in on one of your tiles. If you give it back, your turn is over.
        </AskFirst>
      )}

      {!playing && state.scores && (
        <div className="cas-count" onClick={() => { if (!counted) setTold(true); }}>
          <FinalCount
            match={seed} players={players} rows={finalRows(state)} winners={state.winners} reason={alone ? 'Maybe you get even more next time' : tieText(state)} meId={youId} theme="forest"
            next={<NextGame lan={lan} seats={players} onLocal={onNewGame} theme="forest" />}
          />
        </div>
      )}
      {scene && sceneWords && (
        <CombatCutsceneModal
          kicker={sceneWords.kicker} title={sceneWords.title} subtitle={sceneWords.text} accentColor="#22c55e" autoCloseMs={scene.kind === 'keystone' ? PINECONE_SCENE_MS : undefined}
          peekBoard={peeking} onTogglePeek={() => setPeeking((v) => !v)} onClose={closeScene}
          onDisableCutscenes={() => { setCutscenesEnabled(false); closeScene(); }}
        >
          <div className="cas-event-art">
            {(scene.kind === 'keystone' ? [scene.animal, 'nature' as const] : Array<Animal>(4).fill(scene.animal)).map((piece, i) => (
              <img key={i} src={CASCADIA_ASSETS.tokens[piece]} alt="" />
            ))}
          </div>
        </CombatCutsceneModal>
      )}
    </div>
  );
};
