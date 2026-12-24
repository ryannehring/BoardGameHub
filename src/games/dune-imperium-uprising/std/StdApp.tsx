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
import type { LeaderId } from '../six/types';
import { chooseAction } from './ai';
import { SEAT_COLORS, leaderImg } from './assets';
import { LEADERS, LEADER_ORDER } from './data';
import { MAX_SEATS, MIN_SEATS, applyAction, createStdGame, nameOf, waitingSeat } from './engine';
import { InspectDialog, type Inspect } from './StdDialogs';
import { StdTable } from './StdTable';
import type { Seat, StdAction, StdSeatSetup, StdState } from './types';
import '../dune.css';
import '../six/six.css';
import './std.css';

const seatId = (seat: Seat) => `s${seat}`;
const seatOf = (id: string | null): Seat | null => (id && /^s[0-3]$/.test(id) ? Number(id[1]) : null);
const DEFAULT_LEADERS: LeaderId[] = ['muaddib', 'feyd', 'gurney', 'margot'];
const HUMAN_NAMES = ['Player 1', 'Player 2', 'Player 3', 'Player 4'];

const store = {
  get: (k: string, d: string) => { try { return window.localStorage.getItem(k) ?? d; } catch { return d; } },
  set: (k: string, v: string) => { try { window.localStorage.setItem(k, v); } catch { /* storage is optional */ } },
};
type Speed = 'normal' | 'fast' | 'turbo';
/** Leaders a seat may take: Shaddam only with the CHOAM Module, and never one another seat already has. */
const allowed = (choam: boolean) => LEADER_ORDER.filter((l) => choam || l !== 'shaddam');
function fixLeaders(list: LeaderId[], choam: boolean): LeaderId[] {
  const used = new Set<LeaderId>();
  const ok = allowed(choam);
  const out = list.map((l) => (ok.includes(l) && !used.has(l) ? (used.add(l), l) : null));
  return out.map((l) => l ?? (() => { const f = ok.find((x) => !used.has(x))!; used.add(f); return f; })());
}

export const StdApp: React.FC<{ initialRoomCode: string | null; onBackHome: () => void; onSixGame: (room?: string | null) => void; onOtherRoom: (room: string) => void; onLegacy?: () => void }> = ({ initialRoomCode, onBackHome, onSixGame, onOtherRoom, onLegacy }) => {
  const touch = useIsTouch();
  const [s, setS] = useState<StdState | null>(null);
  const [mode, setMode] = useState<'local' | 'lan'>(initialRoomCode ? 'lan' : 'local');
  const [count, setCount] = useState(() => Number(store.get('bgh-diu-std-count', '3')) || 3);
  const [choam, setChoam] = useState(() => store.get('bgh-diu-std-choam', 'off') === 'on');
  const [seats, setSeats] = useState<StdSeatSetup[]>(() => DEFAULT_LEADERS.map((leader, i) => ({ name: i === 0 ? 'You' : '', human: i === 0, leader })));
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
  const [pass, setPass] = useState(() => store.get('bgh-diu-std-pass', 'on') === 'on');
  const [shown, setShown] = useState<Seat | null>(null);
  const { cutscenesEnabled, setCutscenesEnabled } = useCutscenesPreference('dune-imperium-uprising');
  const toastTimer = useRef<number | null>(null);

  const lan = useLanRoom<StdState>({
    gameType: 'dune-imperium-uprising', initialRoomCode, maxPlayers: MAX_SEATS, setLocalState: setS,
    onStateSync: (synced, payload) => {
      if (payload.lobby?.settings?.mode !== 'std') onOtherRoom(payload.roomId);
      else if (synced?.mode === 'std') setS(synced);
    },
  });
  useSeedForOneGame(s, lan.roomId, setSeed);
  const online = Boolean(lan.roomId);
  const host = !online || lan.lobby?.hostClientId === lan.clientId;

  const isAi = useCallback((seat: Seat) => (online ? !lan.seatOwners[seatId(seat)] : !s?.players[seat]?.human), [online, lan.seatOwners, s]);
  const wait = s ? waitingSeat(s) : null;
  const humans = useMemo(() => (s ? s.players.filter((p) => p.human).map((p) => p.seat) : []), [s]);
  const turnSeat = wait != null && !isAi(wait) ? wait : null;
  const mySeat = online ? seatOf(lan.controlledPlayerId) : null;

  // On a shared screen the hand follows the player who has to act, after they confirm it.
  const needPass = !online && humans.length > 1 && pass && turnSeat != null && turnSeat !== shown;
  useEffect(() => { if (!online && turnSeat != null && (humans.length < 2 || !pass)) setShown(turnSeat); }, [online, turnSeat, humans.length, pass]);
  const me: Seat | null = online ? mySeat : humans.length === 1 ? humans[0]! : shown ?? null;
  const canAct = me != null && wait === me && !needPass;

  const dispatch = useCallback((a: StdAction) => {
    setError(null);
    const step = (cur: StdState) => {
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

  const local = seats.slice(0, count);
  const start = () => {
    const shared = local.filter((x) => x.human).length > 1;
    let n = shared ? 0 : 1;
    const typed = (x: StdSeatSetup) => (shared && x.name === 'You' ? '' : x.name.trim());
    const leaders = fixLeaders(local.map((x) => x.leader), choam);
    const list = local.map((x, i) => ({ ...x, leader: leaders[i]!, name: x.human ? typed(x) || HUMAN_NAMES[n++]! : LEADERS[leaders[i]!].name }));
    setShown(null);
    setError(null);
    try { setS(createStdGame({ seed: resolveGameSeed(seed), choam, seats: list })); } catch (e) { setError(e instanceof Error ? e.message : 'Could not start'); }
  };

  // Lobby: members pick a seat and a leader. Open seats are played by the AI.
  const members = lan.lobby?.members ?? [];
  const lobbyCount = Math.max(MIN_SEATS, Math.min(MAX_SEATS, Number(lan.lobby?.settings?.seats) || 3));
  const lobbyChoam = lan.lobby?.settings?.choam === true;
  const placed = useMemo(() => {
    const out: Partial<Record<Seat, { clientId: string; name: string; leader?: LeaderId }>> = {};
    const rest: typeof members = [];
    for (const m of members) {
      const want = typeof m.meta?.seat === 'number' ? (m.meta.seat as number) : null;
      if (want != null && want >= 0 && want < lobbyCount && !out[want]) out[want] = { clientId: m.clientId, name: m.name, leader: m.meta?.leader as LeaderId | undefined };
      else rest.push(m);
    }
    for (const m of rest) {
      const free = [0, 1, 2, 3].slice(0, lobbyCount).find((x) => !out[x]);
      if (free != null) out[free] = { clientId: m.clientId, name: m.name, leader: m.meta?.leader as LeaderId | undefined };
    }
    return out;
  }, [members, lobbyCount]);
  const lobbyLeaders = useMemo(() => fixLeaders(Array.from({ length: lobbyCount }, (_, i) => placed[i]?.leader ?? DEFAULT_LEADERS[i]!), lobbyChoam), [placed, lobbyCount, lobbyChoam]);
  const startLan = async () => {
    const owners: Record<string, string> = {};
    const list = lobbyLeaders.map((leader, x): StdSeatSetup => {
      const m = placed[x];
      if (m) owners[seatId(x)] = m.clientId;
      return { human: !!m, name: m?.name ?? LEADERS[leader].name, leader };
    });
    await lan.startGame(createStdGame({ seed: resolveGameSeed(seed), choam: lobbyChoam, seats: list }), owners);
  };
  const reset = () => {
    if (online) void lan.leaveRoom();
    setS(null);
    setShown(null);
    setToast(null);
  };

  if (!s) {
    const pickLeader = (seat: Seat, l: LeaderId) => setSeats((prev) => prev.map((x, i) => (i === seat ? { ...x, leader: l } : x.leader === l ? { ...x, leader: prev[seat]!.leader } : x)));
    const setOpt = (k: 'count' | 'choam', v: number | boolean) => {
      if (k === 'count') { setCount(v as number); store.set('bgh-diu-std-count', String(v)); }
      else { setChoam(v as boolean); store.set('bgh-diu-std-choam', v ? 'on' : 'off'); if (!v) setSeats((prev) => { const fixed = fixLeaders(prev.map((x) => x.leader), false); return prev.map((x, i) => ({ ...x, leader: fixed[i]! })); }); }
    };
    const options = (n: number, c: boolean, onN: (n: number) => void, onC: (c: boolean) => void, disabled = false) => (
      <div className="dst-options">
        <div role="group" aria-label="Number of players" className="dst-count">
          <span>Players</span>
          {[2, 3, 4].map((k) => <button key={k} type="button" disabled={disabled} className={`diu-btn is-compact ${n === k ? 'is-primary' : ''}`} aria-pressed={n === k} onClick={() => onN(k)}>{k}</button>)}
        </div>
        <label className="dst-check"><input type="checkbox" disabled={disabled} checked={c} onChange={(e) => onC(e.target.checked)} /> CHOAM Module <small>contracts, 4 Imperium and 4 Intrigue cards, Shaddam</small></label>
        {n === 2 && <p className="dsx-note">The printed two-player game adds a House Hagal Rival, which is not included here. This plays as a two-player duel.</p>}
      </div>
    );
    return (
      <div className="diu-shell dsx-setup" style={{ backgroundImage: `url(${DIU_ASSETS.tabletopBg})` }}>
        <div className="dsx-setup-box">
          <header>
            <div><h1>Dune: Imperium – Uprising</h1><p>The printed game for two to four players, with every card, leader and board space.</p></div>
            <div className="dsx-setup-nav">
              <button type="button" className="diu-btn is-ghost" onClick={() => setInspect({ kind: 'rules' })}><BookOpen size={14} /> Rules</button>
              {!online && <button type="button" className="diu-btn is-ghost" onClick={() => onSixGame()}>Six-player teams</button>}
              {!online && onLegacy && <button type="button" className="diu-btn is-ghost" onClick={onLegacy}>Previous version</button>}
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
              {options(count, choam, (n) => setOpt('count', n), (c) => setOpt('choam', c))}
              <p className="dsx-note">Set each seat to a person or the AI. People share this screen and pass it around.</p>
              <div className="dst-seat-grid">{local.map((x, seat) => (
                <div key={seat} className="dsx-setup-seat" style={{ ['--seat' as string]: SEAT_COLORS[seat] }}>
                  <img src={leaderImg(x.leader)} alt="" />
                  <div>
                    <span><b>Seat {seat + 1}</b>{LEADERS[x.leader].house ? ` · ${LEADERS[x.leader].house}` : ''}</span>
                    <LeaderSelect label={`Leader for seat ${seat + 1}`} value={x.leader} choam={choam} onPick={(v) => pickLeader(seat, v)} />
                    {x.human && <input className="diu-input" aria-label={`Name for seat ${seat + 1}`} placeholder="Name" maxLength={18} value={x.name} onChange={(e) => setSeats((prev) => prev.map((y, i) => (i === seat ? { ...y, name: e.target.value } : y)))} />}
                  </div>
                  <button type="button" className={`diu-btn is-compact ${x.human ? 'is-primary' : ''}`} aria-label={`Seat ${seat + 1}: ${x.human ? 'person' : 'AI'}. Change`} onClick={() => setSeats((prev) => prev.map((y, i) => (i === seat ? { ...y, human: !y.human } : y)))}>{x.human ? 'Person' : 'AI'}</button>
                </div>
              ))}</div>
              <div className="dsx-start"><SeedInputRow value={seed} onChange={setSeed} /><button type="button" className="diu-btn is-primary is-xl" onClick={start}><Play size={18} /> Start game</button></div>
              {error && <p className="diu-error-banner">{error}</p>}
            </>
          )}
          {mode === 'lan' && !online && (
            <div className="diu-lan-join-grid">
              <div className="diu-lan-box"><h3>Create a room</h3><p>For up to four people. The AI plays the open seats.</p><input className="diu-input" aria-label="Your name" value={lanName} onChange={(e) => setLanName(e.target.value)} /><button type="button" className="diu-btn is-primary" onClick={() => void lan.createLobby(generateNumericRoomCode('DUNE', 10, 89), lanName || 'Host', { mode: 'std', seats: count, choam })}><Wifi size={15} /> Create room</button></div>
              <div className="diu-lan-box"><h3>Join a room</h3><p>Enter the code from the host’s screen.</p><input className="diu-input" aria-label="Room code" value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())} /><button type="button" className="diu-btn is-accent" onClick={() => void lan.joinRoom(joinCode, lanName || 'Guest')}>Join room</button></div>
            </div>
          )}
          {online && (
            <>
              <div className="diu-lan-lobby-head"><h3>Room <code>{lan.roomId}</code> · {members.length} {members.length === 1 ? 'person' : 'people'}</h3><button type="button" className="diu-btn" onClick={() => void lan.leaveRoom()}>Leave room</button></div>
              {options(lobbyCount, lobbyChoam, (n) => void lan.updateSettings({ ...lan.lobby?.settings, mode: 'std', seats: n }), (c) => void lan.updateSettings({ ...lan.lobby?.settings, mode: 'std', choam: c }), !host)}
              <div className="dst-seat-grid">{lobbyLeaders.map((l, seat) => {
                const m = placed[seat];
                const mine = m?.clientId === lan.clientId;
                const meta = members.find((x) => x.clientId === lan.clientId)?.meta ?? {};
                return (
                  <div key={seat} className={`dsx-setup-seat ${mine ? 'is-mine' : ''}`} style={{ ['--seat' as string]: SEAT_COLORS[seat] }}>
                    <img src={leaderImg(l)} alt="" />
                    <div>
                      <span><b>Seat {seat + 1}</b> · {m ? `${m.name}${mine ? ' (you)' : ''}` : 'AI'}</span>
                      {mine ? <LeaderSelect label={`Leader for seat ${seat + 1}`} value={l} choam={lobbyChoam} onPick={(v) => void lan.updateMember({ meta: { ...meta, seat, leader: v } })} /> : <small>{LEADERS[l].name}</small>}
                    </div>
                    {!m && <button type="button" className="diu-btn is-compact" onClick={() => void lan.updateMember({ meta: { ...meta, seat } })}>Sit here</button>}
                  </div>
                );
              })}</div>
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
      infoItems={[{ id: 'mode', icon: <Users size={14} />, label: `${s.players.length} players${s.choam ? ' · CHOAM Module' : ''}` }]}
      actions={[
        { id: 'cutscenes', label: 'Cutscenes', icon: <Flame size={14} />, badge: cutscenesEnabled ? 'ON' : 'OFF', keepOpen: true, onClick: () => setCutscenesEnabled(!cutscenesEnabled) },
        { id: 'speed', label: 'AI speed', icon: <Zap size={14} />, badge: speed.toUpperCase(), keepOpen: true, onClick: () => { const n: Speed = speed === 'normal' ? 'fast' : speed === 'fast' ? 'turbo' : 'normal'; setSpeed(n); store.set('bgh-diu-ai-speed', n); } },
        ...(!online && humans.length > 1 ? [{ id: 'pass', label: 'Hide hands when passing', icon: <Users size={14} />, badge: pass ? 'ON' : 'OFF', keepOpen: true, onClick: () => { setPass(!pass); store.set('bgh-diu-std-pass', pass ? 'off' : 'on'); } }] : []),
        { id: 'rules', label: touch ? 'Tips & Scoring' : 'Tips & Scoring (G)', icon: <BookOpen size={14} />, onClick: () => setRulesOpen(true) },
        ...(touch ? [] : [{ id: 'keys', label: 'Keyboard (?)', icon: <Keyboard size={14} />, onClick: () => setKeysOpen(true) }]),
      ]}
    />
  );
  return (
    <div className="diu-shell dsx-shell" style={{ backgroundImage: `url(${DIU_ASSETS.tabletopBg})` }}>
      <StdTable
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

const LeaderSelect: React.FC<{ label: string; value: LeaderId; choam: boolean; onPick: (l: LeaderId) => void }> = ({ label, value, choam, onPick }) => (
  <select className="diu-select" aria-label={label} value={value} onChange={(e) => onPick(e.target.value as LeaderId)}>
    {LEADER_ORDER.map((l) => <option key={l} value={l} disabled={l === 'shaddam' && !choam}>{LEADERS[l].name}{l === 'shaddam' && !choam ? ' (CHOAM Module)' : ''}</option>)}
  </select>
);
