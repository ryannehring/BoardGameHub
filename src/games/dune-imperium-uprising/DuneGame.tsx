import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BookOpen, Keyboard, Lightbulb, Sparkles, UserPlus, Users } from 'lucide-react';
import { GameMenu } from '../../hub/GameMenu';
import { useKeptMatch } from '../../hub/keptMatch';
import { generateShortRoomCode } from '../../hub/lanNetwork';
import type { LobbyMember } from '../../hub/lanSync';
import { savePlayerName, useFirstTimeTips } from '../../hub/partyCoach';
import { Segment, withoutGhosts } from '../../hub/partyLobby';
import { resolveGameSeed } from '../../hub/random';
import { AwayNote, useHandOver } from '../../hub/tableCoach';
import { atTheDoor, NextGame, roomSeats, TableRoom } from '../../hub/tableRoom';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useIsTouch } from '../../hub/useViewport';
import { isMadeUp } from '../../hub/words';
import { DIU_ASSETS } from './assets';
import { CONTRACT_TEXT, DuneSetup, LeaderPicker, TEAM_PLACES, choicesOf, firstChoices, localChairs, modeOf, placeName, placeText, type SetupChoices } from './DuneSetup';
import { DUNE_GUIDE, DUNE_TEAM_GUIDE } from './guide';
import { MOST, chairsFor, leadersFor, newMatch, type Chair, type Wish } from './seating';
import type { LeaderId } from './six/types';
import { RulesWindow } from './table/dialogs';
import { DuneTable } from './table/DuneTable';
import { TEAM_NAMES, act, colorOf, computerStep, plural, waitingSeat, type AnyAction, type AnyState, type Mode, type Seat } from './table/facts';
import { tell } from './table/tell';
import type { DuneUprisingState } from './types';
import './table/table.css';

const GAME = 'dune-imperium-uprising';
const THEME = 'industrial';
type Room = ReturnType<typeof useLanRoom<AnyState>>;

const seatId = (seat: Seat) => `s${seat}`;
const seatOf = (id: string | null): Seat | null => (id && /^s[0-5]$/.test(id) ? Number(id[1]) : null);
/** A match of the earlier version has no mode. */
const isLegacy = (s: AnyState | DuneUprisingState): s is DuneUprisingState => !('mode' in s);
/** Everybody has the same color in the waiting room as at the table. */
const lookFor = (name: string, mode: Mode, seat: Seat) => ({ badge: name.trim().slice(0, 2).toUpperCase() || '?', color: colorOf(mode, seat) });

// ---- Waiting room -------------------------------------------------------------------
const wishOf = (m: LobbyMember): Wish => ({ name: m.name, human: true, leader: m.meta?.leader, place: m.meta?.place });

/** What this player chooses. What is shown at first is theirs as well, or it would change when somebody else comes. */
const MyChoice: React.FC<{ lan: Room; mode: Mode; contracts: boolean }> = ({ lan, mode, contracts }) => {
  const { lobby, clientId, updateMember } = lan;
  const members = lobby ? withoutGhosts(lobby, lan.here, clientId).members.slice(0, MOST[mode]) : [];
  const at = members.findIndex((m) => m.clientId === clientId);
  const chairs = chairsFor(mode, contracts, members.map(wishOf));
  const mine = chairs[at];
  const saved = members[at]?.meta;
  const others = members.map((m, i) => ({ clientId: m.clientId, name: m.name, meta: m.meta, chair: chairs[i]! })).filter((_, i) => i !== at);
  const place = mode === 'six' && mine && saved?.place !== mine.seat ? mine.seat : null;
  const leader = mine && saved?.leader !== mine.leader ? mine.leader : null;
  // Avoid firing a 409 uniqueMetaKey request when another member still holds this value (e.g. switching std -> six),
  // and combine place + leader into one write instead of two parallel requests.
  const freePlace = place !== null && !others.some((o) => o.meta?.place === place) ? place : null;
  const freeLeader = leader && !others.some((o) => o.meta?.leader === leader) ? leader : null;
  useEffect(() => {
    if (freePlace === null && !freeLeader) return;
    const meta: Record<string, unknown> = {};
    if (freePlace !== null) meta.place = freePlace;
    if (freeLeader) meta.leader = freeLeader;
    const uniqueMetaKey = freePlace !== null ? 'place' : 'leader';
    void updateMember({ meta, uniqueMetaKey }, true);
  }, [freePlace, freeLeader, updateMember]);
  if (!mine) return null;
  const taken = Object.fromEntries(others.map(({ name, chair }) => [chair.leader, name])) as Partial<Record<LeaderId, string>>;
  const leaders = leadersFor(mode, contracts, mine.seat);
  return (
    <>
      {mode === 'six' && (
        <section className="dsx-pick is-places">
          <h2>Your place</h2>
          {TEAM_PLACES.map(({ team, seats }) => (
            <div key={team} role="group" aria-label={TEAM_NAMES[team]}>
              <h3>{TEAM_NAMES[team]}</h3>
              {seats.map((seat) => {
                const who = others.find((x) => x.chair.seat === seat)?.name;
                return (
                  <button
                    key={seat} type="button" aria-pressed={seat === mine.seat} disabled={Boolean(who)} style={{ ['--seat' as string]: colorOf('six', seat) }}
                    onClick={() => void updateMember({ meta: { place: seat }, uniqueMetaKey: 'place' })}
                  >
                    <b>{placeName(seat)}</b><small>{who ?? (seat === mine.seat ? 'You' : 'Computer')}</small>
                  </button>
                );
              })}
            </div>
          ))}
          <p>{placeText(leaders.length === 1)}</p>
        </section>
      )}
      <LeaderPicker mode={mode} leaders={leaders} value={mine.leader} taken={taken} onPick={(id) => void updateMember({ meta: { leader: id }, uniqueMetaKey: 'leader' })} />
    </>
  );
};

/** What the host decides. It is kept in the room, so that somebody else can start as well. */
const HostOptions: React.FC<{ mode: Mode; contracts: boolean; onChange: (patch: { mode?: Mode; choam?: boolean }) => void }> = ({ mode, contracts, onChange }) => (
  <>
    <div>
      <span>Which game?</span>
      <Segment label="Which game?" value={mode} options={[{ id: 'std', label: '2 to 4 players' }, { id: 'six', label: '6 in two teams' }]} onChange={(id) => onChange({ mode: id })} />
      <small>{mode === 'six' ? 'Three against three on a larger board. The computer plays the empty places. Better when you know the game.' : 'Everybody plays for themselves. Good for a first game.'}</small>
    </div>
    {mode === 'std' && (
      <div>
        <span>With contracts?</span>
        <Segment label="With contracts?" value={contracts ? 'on' : 'off'} options={[{ id: 'off', label: 'No' }, { id: 'on', label: 'Yes' }]} onChange={(id) => onChange({ choam: id === 'on' })} />
        <small>{contracts ? CONTRACT_TEXT.on : CONTRACT_TEXT.off}</small>
      </div>
    )}
  </>
);

// ---- Table --------------------------------------------------------------------------
/** Time for the eye after each step of a computer player: what it did is read, and the pieces travel. */
const pauseAfter = (s: AnyState): number => {
  const news = tell(s, null).filter((t) => t.step === (s.step ?? -1));
  // A new round: the prize card, who starts, five new cards.
  if (news.some((t) => t.seat === null)) return 5000;
  const letters = news.reduce((n, t) => n + t.text.length, 0);
  return letters ? Math.min(2400, Math.max(1500, 600 + 14 * letters)) : 700;
};

const Match: React.FC<{ s: AnyState; lan: Room; watching: boolean; onRememberName: (name: string) => void; onSit?: () => void; onNewGame: () => void; onBackHome: () => void }> = ({ s, lan, watching, onRememberName, onSit, onNewGame, onBackHome }) => {
  const touch = useIsTouch();
  const tips = useFirstTimeTips(GAME);
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference(GAME);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const { mutateShared, runsComputers, seatOwners } = lan;
  const online = Boolean(lan.roomId);
  const playing = s.phase !== 'over';

  /** A match from before could have a person on a computer's seat. */
  const isComputer = useCallback((now: AnyState, seat: Seat) => {
    const p = now.players[seat]!;
    return Boolean(p.standIn) || (!p.human && !(online && seatOwners[seatId(seat)]));
  }, [online, seatOwners]);
  const waiting = waitingSeat(s);
  const computers = waiting !== null && isComputer(s, waiting);

  // ---- Who is at this device ----
  const people = s.players.filter((p) => p.human);
  const shared = !online && people.length > 1;
  const next = waiting !== null && !computers ? s.players[waiting]! : null;
  const { holder, cover } = useHandOver(next && { id: seatId(next.seat), name: next.name }, shared && playing, THEME, s.seed);
  const me = online ? seatOf(lan.controlledPlayerId) : shared ? seatOf(holder) : people[0]?.seat ?? null;
  useEffect(() => {
    if (online && me !== null) {
      const myName = s.players[me]?.name;
      if (myName && !isMadeUp(myName)) onRememberName(myName);
    }
  }, [online, me, s.players, onRememberName]);

  // The turn may be over by the time a move arrives: then it must not count for somebody else.
  const dispatch = (a: AnyAction) => mutateShared((now) => (waitingSeat(now) === a.seat ? act(now, a) : now), (then, now) => then.step === now.step);

  // ---- Computer players. One device moves them: the host's, or another one while the host is gone. ----
  const goes = computers && runsComputers && !busy;
  useEffect(() => {
    if (!goes) return;
    const timer = window.setTimeout(() => {
      // Chosen from the newest table: another device may have moved in the meantime.
      mutateShared((now) => {
        const seat = waitingSeat(now);
        return seat !== null && isComputer(now, seat) ? computerStep(now) : now;
      }, undefined, true);
    }, pauseAfter(s));
    return () => window.clearTimeout(timer);
  }, [s, goes, isComputer, mutateShared]);

  const seats = s.players.map((p) => ({ id: seatId(p.seat), name: p.name, standIn: p.standIn }));
  const menu = (
    <GameMenu
      theme={THEME} seed={s.seed} guide={s.mode === 'six' ? DUNE_TEAM_GUIDE : DUNE_GUIDE} onRules={() => setRulesOpen(true)} playing={playing}
      lan={online ? { roomId: lan.roomId, connected: lan.connected, unsent: lan.unsent, clientsCount: lan.clientsCount } : null}
      infoItems={[{ id: 'mode', icon: <Users size={14} />, label: s.mode === 'six' ? 'Six players, two teams' : `${plural(s.players.length, 'player')}${s.choam ? ', with contracts' : ''}` }]}
      actions={[
        ...(onSit && playing ? [{ id: 'sit', label: 'Take a seat', icon: <UserPlus size={15} />, onClick: onSit }] : []),
        { id: 'cutscenes', label: `Cutscenes: ${cutscenesEnabled ? 'ON' : 'OFF'}`, icon: <Sparkles size={15} />, keepOpen: true, onClick: toggleCutscenes },
        { id: 'tips', label: `Tips: ${tips.enabled ? 'ON' : 'OFF'}`, icon: <Lightbulb size={15} />, keepOpen: true, onClick: () => tips.setEnabled(!tips.enabled) },
        { id: 'rules', label: touch ? 'All the rules' : 'All the rules (G)', icon: <BookOpen size={15} />, onClick: () => setRulesOpen(true) },
        ...(touch ? [] : [{ id: 'keys', label: 'Keys (?)', icon: <Keyboard size={15} />, onClick: () => setKeysOpen(true) }]),
      ]}
      onNewGame={online ? () => void lan.leaveRoom() : onNewGame} onBackHome={onBackHome}
    />
  );

  return (
    <div className="dsx-shell" style={{ backgroundImage: `url(${DIU_ASSETS.tabletopBg})` }}>
      <AwayNote
        lan={lan} seats={seats} waitingFor={waiting !== null && waiting !== me ? seatId(waiting) : null}
        onStandIn={(id, on) => mutateShared((now) => act(now, { type: 'stand-in', seat: seatOf(id)!, on }), () => true, true)}
      />
      <DuneTable
        s={s} me={me} canAct={me !== null && waiting === me && !computers && !cover} watching={watching && me === null} shared={shared} online={online} covered={Boolean(cover)}
        dispatch={dispatch} error={lan.error} menu={menu} tips={tips} cutscenes={cutscenesEnabled} onCutscenesOff={() => setCutscenesEnabled(false)} onBusy={setBusy}
        next={<NextGame lan={lan} seats={seats} onLocal={onNewGame} theme={THEME} />} rulesOpen={rulesOpen} onRules={setRulesOpen} keysOpen={keysOpen} onKeys={setKeysOpen}
      />
      {cover}
    </div>
  );
};

// ---- Game ---------------------------------------------------------------------------
export const DuneGame: React.FC<GameAppProps & { /** The earlier version, for a room or a match that began with it, or on this device. */ onLegacy: (room: string | null, match?: DuneUprisingState) => void }> = ({ initialRoomCode, onBackHome, onLegacy }) => {
  const [s, setS] = useState<AnyState | null>(null);
  const [choices, setChoices] = useState(firstChoices);
  const [watching, setWatching] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const choose = useCallback((patch: Partial<SetupChoices>) => setChoices((now) => ({ ...now, ...patch })), []);
  const setSeed = useCallback((seed: string) => choose({ seed }), [choose]);

  const lan = useLanRoom<AnyState>({
    gameType: GAME, initialRoomCode, maxPlayers: MOST.six, setLocalState: setS, coverForHost: true,
    onStateSync: (synced, room) => (synced && isLegacy(synced) ? onLegacy(room.roomId) : setS(synced)),
  });
  // Keep the player's seat name across Play again when reopening a room after a mid-match seat reclaim.
  const lastSeatNameRef = useRef<string | null>(null);
  const restoreNameRef = useRef<string | null>(null);
  const wasPlayingRef = useRef(false);
  const rememberName = useCallback((name: string) => { lastSeatNameRef.current = name; }, []);
  useEffect(() => {
    if (lan.phase === 'playing') {
      wasPlayingRef.current = true;
    } else if (lan.phase === 'lobby' && wasPlayingRef.current) {
      wasPlayingRef.current = false;
      restoreNameRef.current = lastSeatNameRef.current;
    }
  }, [lan.phase]);
  useEffect(() => {
    const wanted = restoreNameRef.current;
    if (!wanted || lan.phase !== 'lobby' || !lan.lobby) return;
    const me = lan.lobby.members.find((m) => m.clientId === lan.clientId);
    if (!me) return;
    restoreNameRef.current = null;
    if (isMadeUp(me.name)) {
      savePlayerName(wanted);
      void lan.updateMember({ name: wanted }, true);
    }
  }, [lan.phase, lan.lobby, lan.clientId, lan.updateMember]);
  useSeedForOneGame(s, lan.roomId, setSeed);
  const goOn = (match: AnyState | DuneUprisingState) => (isLegacy(match) ? onLegacy(null, match) : setS(match));
  const unfinished = useKeptMatch<AnyState | DuneUprisingState>(GAME, lan.roomId ? null : s, { over: s?.phase === 'over', goOn, theme: THEME });

  const door = atTheDoor(lan, Boolean(s), watching);
  // The page before this one may have been scrolled down.
  useLayoutEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [door, Boolean(s)]);

  if (door) {
    const settings = lan.lobby?.settings;
    const mode: Mode = settings?.mode === 'six' ? 'six' : 'std';
    const contracts = settings?.choam === true;
    const seated = lan.lobby ? chairsFor(mode, contracts, withoutGhosts(lan.lobby, lan.here, lan.clientId).members.slice(0, MOST[mode]).map(wishOf)) : [];
    const start = () => {
      if (!lan.lobby) return;
      const sitting = roomSeats(lan.lobby, lan.here, lan.clientId, MOST[mode], ['Computer']);
      const chairs = chairsFor(mode, contracts, sitting.map(({ name, isAi, member }) => (member && !isAi ? { ...wishOf(member), name } : { name, human: false })));
      const owners = Object.fromEntries(sitting.flatMap(({ clientId }, i) => (clientId ? [[seatId(chairs[i]!.seat), clientId]] : [])));
      void lan.startGame(newMatch(mode, contracts, resolveGameSeed(''), chairs), owners);
    };
    const playing = Boolean(s) && s!.phase !== 'over';
    return (
      <>
        <TableRoom
          lan={lan} gameType={GAME} guide={(s?.mode ?? mode) === 'six' ? DUNE_TEAM_GUIDE : DUNE_GUIDE} theme={THEME} cover={DIU_ASSETS.hubCover} background={DIU_ASSETS.tabletopBg}
          initialCode={initialRoomCode} minPlayers={mode === 'six' ? 1 : 2} maxPlayers={MOST[mode]} computers={mode === 'std'}
          options={<HostOptions mode={mode} contracts={contracts} onChange={(patch) => void lan.updateSettings(patch)} />}
          pick={<MyChoice lan={lan} mode={mode} contracts={contracts} />}
          lookOf={(m, i) => lookFor(m.name, mode, seated[i]?.seat ?? i)}
          seats={s?.players.filter((p) => p.human || playing).map((p) => ({ id: seatId(p.seat), name: p.name, look: lookFor(p.name, s.mode, p.seat), computer: !p.human }))}
          onTakeOver={playing ? (id, name) => lan.mutateShared((now) => act(now, { type: 'take-over', seat: seatOf(id)!, name }), () => true) : undefined}
          onStart={start} onRules={() => setRulesOpen(true)} onWatch={() => setWatching(true)}
        />
        {rulesOpen && <RulesWindow mode={s?.mode ?? mode} onClose={() => setRulesOpen(false)} />}
      </>
    );
  }

  if (!s) {
    const mode = modeOf(choices.players);
    return (
      <>
        <DuneSetup
          choices={choices} onChoose={choose} error={lan.error} unfinished={unfinished}
          onOpenRoom={() => lan.createLobby(generateShortRoomCode(), choices.name, { mode: 'std', choam: false })} onJoin={(code) => lan.joinRoom(code, choices.name)}
          onStart={() => setS(newMatch(mode, choices.contracts, resolveGameSeed(choices.seed), localChairs(choices)))}
          onRules={() => setRulesOpen(true)} onLegacy={() => onLegacy(null)} onBackHome={onBackHome}
        />
        {rulesOpen && <RulesWindow mode={choices.way === 'friends' ? 'std' : mode} onClose={() => setRulesOpen(false)} />}
      </>
    );
  }

  return (
    <Match
      key={s.seed} s={s} lan={lan} watching={watching} onRememberName={rememberName} onNewGame={() => { choose(choicesOf(s)); setS(null); }} onBackHome={onBackHome}
      onSit={lan.roomId && !lan.controlledPlayerId ? () => setWatching(false) : undefined}
    />
  );
};
