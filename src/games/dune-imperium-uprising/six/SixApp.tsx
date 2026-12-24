import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Flame, Keyboard, Play, Users, Wifi, Zap } from 'lucide-react';
import { GameMenu } from '../../../hub/GameMenu';
import { generateNumericRoomCode } from '../../../hub/lanNetwork';
import { SeedInputRow } from '../../../hub/SeedControls';
import { resolveGameSeed } from '../../../hub/random';
import { useCutscenesPreference } from '../../../hub/useTabletopPreferences';
import { useIsTouch } from '../../../hub/useViewport';
import { useLanRoom } from '../../../hub/useLanRoom';
import { useSeedForOneGame } from '../../../hub/useSeedForOneGame';
import { DIU_ASSETS } from '../assets';
import { SEAT_COLORS, leaderImg } from './assets';
import { chooseAction } from './ai';
import { ALLY_LEADERS, LEADERS } from './data';
import { DEFAULT_ALLIES, SEATS, applyAction, createSixGame, isCommander, nameOf, waitingSeat } from './engine';
import { InspectDialog, TEAM_NAMES, type Inspect } from './SixDialogs';
import { SixTable } from './SixTable';
import type { AllyLeaderId, LeaderId, Seat, SeatSetup, SixAction, SixState } from './types';
import '../dune.css';
import './six.css';

const seatId = (seat: Seat) => `s${seat}`;
const seatOf = (id: string | null): Seat | null => (id && /^s[0-5]$/.test(id) ? Number(id[1]) : null);
const SEAT_PLACE: Record<Seat, string> = { 0: 'Commander', 2: 'Left Ally', 4: 'Right Ally', 3: 'Commander', 5: 'Left Ally', 1: 'Right Ally' };
const leaderFor = (seat: Seat, l?: LeaderId): LeaderId => (seat === 0 ? 'muaddib' : seat === 3 ? 'shaddam' : l ?? DEFAULT_ALLIES[seat]!);
const HUMAN_NAMES = ['Player 1', 'Player 2', 'Player 3', 'Player 4', 'Player 5', 'Player 6'];

const store = {
  get: (k: string, d: string) => { try { return window.localStorage.getItem(k) ?? d; } catch { return d; } },
  set: (k: string, v: string) => { try { window.localStorage.setItem(k, v); } catch { /* storage is optional */ } },
};
type Speed = 'normal' | 'fast' | 'turbo';

export const SixApp: React.FC<{ initialRoomCode: string | null; onBackHome: () => void; onStandardGame: (room?: string | null) => void }> = ({ initialRoomCode, onBackHome, onStandardGame }) => {
  const touch = useIsTouch();
  const [s, setS] = useState<SixState | null>(null);
  const [mode, setMode] = useState<'local' | 'lan'>(initialRoomCode ? 'lan' : 'local');
  const [seats, setSeats] = useState<SeatSetup[]>(() => SEATS.map((i) => ({ name: i === 0 ? 'You' : '', human: i === 0, leader: leaderFor(i) })));
  const [seed, setSeed] = useState('');
  const [lanName, setLanName] = useState('Player');
  const [joinCode, setJoinCode] = useState(initialRoomCode ?? '');
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [cutsceneOpen, setCutsceneOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  const [inspect, setInspect] = useState<Inspect | null>(null);
  const [speed, setSpeed] = useState<Speed>(() => store.get('bgh-diu-ai-speed', 'fast') as Speed);
  const [pass, setPass] = useState(() => store.get('bgh-diu-six-pass', 'on') === 'on');
  const [shown, setShown] = useState<Seat | null>(null);
  const { cutscenesEnabled, setCutscenesEnabled } = useCutscenesPreference('dune-imperium-uprising');
  const toastTimer = useRef<number | null>(null);

  const lan = useLanRoom<SixState>({
    gameType: 'dune-imperium-uprising', initialRoomCode, maxPlayers: 6, setLocalState: setS,
    onStateSync: (synced, payload) => {
      if (payload.lobby?.settings?.mode !== 'six') onStandardGame(payload.roomId);
      else if (synced?.mode === 'six') setS(synced);
    },
  });
  useSeedForOneGame(s, lan.roomId, setSeed);
  const online = Boolean(lan.roomId);
  const host = !online || lan.lobby?.hostClientId === lan.clientId;

  const isAi = useCallback((seat: Seat) => (online ? !lan.seatOwners[seatId(seat)] : !s?.players[seat]?.human), [online, lan.seatOwners, s]);
  const wait = s ? waitingSeat(s) : null;
  const humans = useMemo(() => (s ? SEATS.filter((x) => s.players[x]!.human) : []), [s]);
  const turnSeat = wait != null && !isAi(wait) ? wait : null;
  const mySeat = online ? seatOf(lan.controlledPlayerId) : null;

  // On a shared screen the hand follows the player who has to act, after they confirm it.
  const needPass = !online && humans.length > 1 && pass && turnSeat != null && turnSeat !== shown;
  useEffect(() => { if (!online && turnSeat != null && (humans.length < 2 || !pass)) setShown(turnSeat); }, [online, turnSeat, humans.length, pass]);
  const me: Seat | null = online ? mySeat : humans.length === 1 ? humans[0]! : shown ?? null;
  const canAct = me != null && wait === me && !needPass;

  const dispatch = useCallback((a: SixAction) => {
    setError(null);
    const step = (cur: SixState) => {
      try { return applyAction(cur, a); } catch (e) { setError(e instanceof Error ? e.message : 'That isn’t allowed'); return cur; }
    };
    if (online) lan.mutateShared((cur) => step(cur));
    else setS((cur) => (cur ? step(cur) : cur));
  }, [online, lan]);

  // AI turns: only the host plays them in an online room.
  useEffect(() => {
    if (!s || wait == null || !isAi(wait) || !host || cutsceneOpen) return;
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const base = still ? 80 : speed === 'turbo' ? 40 : speed === 'fast' ? 260 : 750;
    const t = window.setTimeout(() => {
      try {
        const a = chooseAction(s);
        const next = applyAction(s, a);
        if (online) lan.mutateShared((cur) => { try { return applyAction(cur, a); } catch { return cur; } });
        else setS(next);
        if (a.type !== 'choose' || /^(buy|plot)/.test(a.id)) {
          const line = next.log.filter((l) => !s.log.some((x) => x.id === l.id)).find((l) => l.seat === wait);
          if (line) {
            setToast(`${nameOf(next, wait)}: ${line.text}`);
            if (toastTimer.current) window.clearTimeout(toastTimer.current);
            toastTimer.current = window.setTimeout(() => setToast(null), 2600);
          }
        }
      } catch (e) { setError(e instanceof Error ? e.message : 'The AI could not move'); }
    }, s.prompt ? base * 0.4 : base);
    return () => window.clearTimeout(t);
  }, [s, wait, isAi, host, cutsceneOpen, speed, online, lan]);
  useEffect(() => () => { if (toastTimer.current) window.clearTimeout(toastTimer.current); }, []);

  const start = () => {
    // "You" only makes sense with one person at the screen.
    const shared = seats.filter((x) => x.human).length > 1;
    let n = shared ? 0 : 1;
    const typed = (x: SeatSetup) => (shared && x.name === 'You' ? '' : x.name.trim());
    const list = seats.map((x, i) => ({ ...x, name: x.human ? typed(x) || HUMAN_NAMES[n++]! : LEADERS[leaderFor(i, x.leader)].name }));
    setShown(null);
    setError(null);
    setS(createSixGame({ seed: resolveGameSeed(seed), seats: list }));
  };

  // Lobby: members may pick a seat and, for an Ally, a leader. Open seats are played by the AI.
  const members = lan.lobby?.members ?? [];
  const placed = useMemo(() => {
    const out: Partial<Record<Seat, { clientId: string; name: string; leader?: LeaderId }>> = {};
    const rest: typeof members = [];
    for (const m of members) {
      const want = typeof m.meta?.seat === 'number' ? (m.meta.seat as number) : null;
      if (want != null && want >= 0 && want < 6 && !out[want]) out[want] = { clientId: m.clientId, name: m.name, leader: m.meta?.leader as LeaderId | undefined };
      else rest.push(m);
    }
    for (const m of rest) {
      const free = [0, 3, 2, 5, 4, 1].find((x) => !out[x]);
      if (free != null) out[free] = { clientId: m.clientId, name: m.name, leader: m.meta?.leader as LeaderId | undefined };
    }
    return out;
  }, [members]);
  const lobbyLeaders = useMemo(() => {
    const used = new Set<LeaderId>();
    const out: Record<Seat, LeaderId> = {};
    for (const x of SEATS) { if (isCommander(x)) out[x] = leaderFor(x); else { const l = placed[x]?.leader; if (l && !used.has(l) && ALLY_LEADERS.includes(l as AllyLeaderId)) { out[x] = l; used.add(l); } } }
    for (const x of SEATS) if (!out[x]) { const l = [DEFAULT_ALLIES[x]!, ...ALLY_LEADERS].find((y) => !used.has(y))!; out[x] = l; used.add(l); }
    return out;
  }, [placed]);
  const startLan = async () => {
    const owners: Record<string, string> = {};
    const list = SEATS.map((x): SeatSetup => {
      const m = placed[x];
      if (m) owners[seatId(x)] = m.clientId;
      return { human: !!m, name: m?.name ?? LEADERS[lobbyLeaders[x]!].name, leader: lobbyLeaders[x] };
    });
    await lan.startGame(createSixGame({ seed: resolveGameSeed(seed), seats: list }), owners);
  };
  const reset = () => {
    if (online) void lan.leaveRoom();
    setS(null);
    setShown(null);
    setToast(null);
  };

  if (!s) {
    const pickLeader = (seat: Seat, l: LeaderId) => setSeats((prev) => prev.map((x, i) => (i === seat ? { ...x, leader: l } : x.leader === l ? { ...x, leader: prev[seat]!.leader } : x)));
    const group = (team: Seat[], body: (seat: Seat) => React.ReactNode) => (
      <div className="dsx-team" key={team[0]} style={{ ['--seat' as string]: SEAT_COLORS[team[0]!] }}>
        <h3>{TEAM_NAMES[team[0] === 0 ? 'muaddib' : 'shaddam']}</h3>
        {team.map((x) => body(x))}
      </div>
    );
    const teams: Seat[][] = [[0, 2, 4], [3, 5, 1]];
    return (
      <div className="diu-shell dsx-setup" style={{ backgroundImage: `url(${DIU_ASSETS.tabletopBg})` }}>
        <div className="dsx-setup-box">
          <header>
            <div><h1>Dune: Uprising for six</h1><p>Two teams of three. Each Commander plays through two Allies.</p></div>
            <div className="dsx-setup-nav">
              <button type="button" className="diu-btn is-ghost" onClick={() => setInspect({ kind: 'rules' })}><BookOpen size={14} /> Rules</button>
              {!online && <button type="button" className="diu-btn is-ghost" onClick={() => onStandardGame()}>1–4 player game</button>}
              <button type="button" className="diu-btn is-ghost" onClick={onBackHome}>Back to Hub</button>
            </div>
          </header>
          {!online && (
            <div className="diu-mode-tabs" role="tablist">
              <button type="button" role="tab" aria-selected={mode === 'local'} className={mode === 'local' ? 'is-active' : ''} onClick={() => setMode('local')}><Users size={15} /> This device</button>
              <button type="button" role="tab" aria-selected={mode === 'lan'} className={mode === 'lan' ? 'is-active' : ''} onClick={() => setMode('lan')}><Wifi size={15} /> LAN room</button>
            </div>
          )}
          {mode === 'local' && !online && (
            <>
              <p className="dsx-note">Set each seat to a person or the AI. People share this screen and pass it around.</p>
              <div className="dsx-team-grid">{teams.map((t) => group(t, (seat) => {
                const x = seats[seat]!;
                const l = leaderFor(seat, x.leader);
                return (
                  <div key={seat} className="dsx-setup-seat">
                    <img src={leaderImg(l)} alt="" />
                    <div>
                      <span><b>{SEAT_PLACE[seat]}</b>{isCommander(seat) ? ` · ${LEADERS[l].name}` : ''}</span>
                      {!isCommander(seat) && <LeaderSelect seat={seat} value={l} onPick={(v) => pickLeader(seat, v)} />}
                      {x.human && <input className="diu-input" aria-label={`Name for ${SEAT_PLACE[seat]}`} placeholder="Name" maxLength={18} value={x.name} onChange={(e) => setSeats((prev) => prev.map((y, i) => (i === seat ? { ...y, name: e.target.value } : y)))} />}
                    </div>
                    <button type="button" className={`diu-btn is-compact ${x.human ? 'is-primary' : ''}`} aria-label={`${SEAT_PLACE[seat]}: ${x.human ? 'person' : 'AI'}. Change`} onClick={() => setSeats((prev) => prev.map((y, i) => (i === seat ? { ...y, human: !y.human } : y)))}>{x.human ? 'Person' : 'AI'}</button>
                  </div>
                );
              }))}</div>
              <div className="dsx-start"><SeedInputRow value={seed} onChange={setSeed} /><button type="button" className="diu-btn is-primary is-xl" onClick={start}><Play size={18} /> Start game</button></div>
            </>
          )}
          {mode === 'lan' && !online && (
            <div className="diu-lan-join-grid">
              <div className="diu-lan-box"><h3>Create a room</h3><p>For two to six people. The AI plays the open seats.</p><input className="diu-input" aria-label="Your name" value={lanName} onChange={(e) => setLanName(e.target.value)} /><button type="button" className="diu-btn is-primary" onClick={() => void lan.createLobby(generateNumericRoomCode('DUNE', 10, 89), lanName || 'Host', { mode: 'six' })}><Wifi size={15} /> Create room</button></div>
              <div className="diu-lan-box"><h3>Join a room</h3><p>Enter the code from the host’s screen.</p><input className="diu-input" aria-label="Room code" value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())} /><button type="button" className="diu-btn is-accent" onClick={() => void lan.joinRoom(joinCode, lanName || 'Guest')}>Join room</button></div>
            </div>
          )}
          {online && (
            <>
              <div className="diu-lan-lobby-head"><h3>Room <code>{lan.roomId}</code> · {members.length} of 6 people</h3><button type="button" className="diu-btn" onClick={() => void lan.leaveRoom()}>Leave room</button></div>
              <div className="dsx-team-grid">{teams.map((t) => group(t, (seat) => {
                const m = placed[seat];
                const mine = m?.clientId === lan.clientId;
                const l = lobbyLeaders[seat]!;
                const meta = members.find((x) => x.clientId === lan.clientId)?.meta ?? {};
                return (
                  <div key={seat} className={`dsx-setup-seat ${mine ? 'is-mine' : ''}`}>
                    <img src={leaderImg(l)} alt="" />
                    <div>
                      <span><b>{SEAT_PLACE[seat]}</b> · {m ? `${m.name}${mine ? ' (you)' : ''}` : 'AI'}</span>
                      {mine && !isCommander(seat) ? <LeaderSelect seat={seat} value={l} onPick={(v) => void lan.updateMember({ meta: { ...meta, seat, leader: v } })} /> : <small>{LEADERS[l].name}</small>}
                    </div>
                    {!m && <button type="button" className="diu-btn is-compact" onClick={() => void lan.updateMember({ meta: { ...meta, seat } })}>Sit here</button>}
                  </div>
                );
              }))}</div>
              {host ? <div className="dsx-start"><SeedInputRow value={seed} onChange={setSeed} /><button type="button" className="diu-btn is-primary is-xl" onClick={() => void startLan()}><Play size={18} /> Start game</button></div> : <p className="dsx-note">Waiting for the host to start.</p>}
            </>
          )}
          {lan.error && <p className="diu-error-banner">{lan.error}</p>}
        </div>
        {inspect && <InspectDialog s={null} target={inspect} onInspect={setInspect} onClose={() => setInspect(null)} />}
      </div>
    );
  }

  const menu = (
    <GameMenu
      theme="temple" seed={s.seed} onBackHome={onBackHome} onNewGame={reset} newGameLabel={online ? 'Leave room' : 'New game'}
      lan={online ? { roomId: lan.roomId, connected: lan.connected, clientsCount: lan.clientsCount } : null}
      infoItems={[{ id: 'mode', icon: <Users size={14} />, label: 'Six players, two teams' }]}
      actions={[
        { id: 'cutscenes', label: 'Cutscenes', icon: <Flame size={14} />, badge: cutscenesEnabled ? 'ON' : 'OFF', keepOpen: true, onClick: () => setCutscenesEnabled(!cutscenesEnabled) },
        { id: 'speed', label: 'AI speed', icon: <Zap size={14} />, badge: speed.toUpperCase(), keepOpen: true, onClick: () => { const n: Speed = speed === 'normal' ? 'fast' : speed === 'fast' ? 'turbo' : 'normal'; setSpeed(n); store.set('bgh-diu-ai-speed', n); } },
        ...(!online && humans.length > 1 ? [{ id: 'pass', label: 'Hide hands when passing', icon: <Users size={14} />, badge: pass ? 'ON' : 'OFF', keepOpen: true, onClick: () => { setPass(!pass); store.set('bgh-diu-six-pass', pass ? 'off' : 'on'); } }] : []),
        { id: 'rules', label: touch ? 'Six-player rules' : 'Six-player rules (G)', icon: <BookOpen size={14} />, onClick: () => setRulesOpen(true) },
        ...(touch ? [] : [{ id: 'keys', label: 'Keyboard (?)', icon: <Keyboard size={14} />, onClick: () => setKeysOpen(true) }]),
      ]}
    />
  );
  return (
    <div className="diu-shell dsx-shell" style={{ backgroundImage: `url(${DIU_ASSETS.tabletopBg})` }}>
      <SixTable
        s={s} me={needPass ? null : me} canAct={canAct} isAi={isAi} dispatch={dispatch} error={error} toast={toast} menu={menu}
        cutscenes={cutscenesEnabled} onCutscenes={setCutscenesEnabled} onCutsceneOpen={setCutsceneOpen}
        onTakeSeat={online ? (x) => void lan.claimSeat(seatId(x), true) : undefined} onNewGame={reset}
        rulesOpen={rulesOpen} setRulesOpen={setRulesOpen} keysOpen={keysOpen} setKeysOpen={setKeysOpen}
      />
      {needPass && !cutsceneOpen && (
        <div className="dsx-backdrop" role="dialog" aria-modal="true" aria-label="Pass the screen">
          <div className="dsx-dialog is-pass" style={{ ['--seat' as string]: SEAT_COLORS[turnSeat!] }}>
            <img src={leaderImg(s.players[turnSeat!]!.leader)} alt="" />
            <h2>Pass the screen to {nameOf(s, turnSeat!)}</h2>
            <p>{s.prompt ? s.prompt.title : 'It is their turn.'}</p>
            <button type="button" className="diu-btn is-primary is-xl" autoFocus onClick={() => setShown(turnSeat)}>Show my hand</button>
          </div>
        </div>
      )}
    </div>
  );
};

const LeaderSelect: React.FC<{ seat: Seat; value: LeaderId; onPick: (l: LeaderId) => void }> = ({ seat, value, onPick }) => {
  const side = seat % 2 === 0 ? 'muaddib' : 'shaddam';
  const mine = ALLY_LEADERS.filter((l) => LEADERS[l].side === side || LEADERS[l].side === 'either');
  const other = ALLY_LEADERS.filter((l) => !mine.includes(l));
  return (
    <select className="diu-select" aria-label={`Leader for ${SEAT_PLACE[seat]}`} value={value} onChange={(e) => onPick(e.target.value as LeaderId)}>
      <optgroup label="Recommended">{mine.map((l) => <option key={l} value={l}>{LEADERS[l].name}</option>)}</optgroup>
      <optgroup label="What if?">{other.map((l) => <option key={l} value={l}>{LEADERS[l].name}</option>)}</optgroup>
    </select>
  );
};
