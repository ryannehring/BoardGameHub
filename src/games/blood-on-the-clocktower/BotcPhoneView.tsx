import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Crosshair,
  Eye,
  EyeOff,
  Gavel,
  Hand,
  Moon,
  NotebookPen,
  Send,
  Shield,
  Skull,
  Smartphone,
  Sparkles,
  Sun,
  Tv,
  UserCheck,
  Users,
} from 'lucide-react';
import type { LobbyState } from '../../hub/lanSync';
import { useIsTouch } from '../../hub/useViewport';
import { BOTC_ASSETS, getTeamTokenAsset } from './assets';
import { CHARACTERS, SCRIPTS, TEAM_META, TRAVELLER_LIST } from './data';
import {
  advanceToDawn,
  canPlayerVote,
  castVote,
  declareSlayerShot,
  endDayToNight,
  getPlayerById,
  getRequiredNightChoice,
  openNomination,
  postPublicSpeech,
  resolveNightActions,
  storytellerSendWhisper,
  storytellerToggleStatus,
  submitNightAction,
  tallyNominationVote,
} from './engine';
import { displayAlive } from './scriptCore';
import { endDayBlock, nominationBlock, nomineeBlock, shownVotes } from './scriptEngine';
import { cardAlignment, ScriptGrimoire, ScriptPlayerPanel, selfNote, TravellerOptions } from './ScriptPanels';
import type { BotcGameState, CharacterId, CharacterTeam, ScriptId } from './types';

type NoteTag = 'unknown' | 'good' | 'suspect' | 'evil';

interface PlayerNote {
  tag: NoteTag;
  claim: string;
}

export interface BotcPhoneViewProps {
  roomId: string;
  clientId: string;
  connected: boolean;
  lobbyPhase: 'lobby' | 'playing' | null;
  lobby: LobbyState | null;
  seatOwners: Record<string, string>;
  controlledPlayerId: string | null;
  state: BotcGameState | null;
  error: string | null;
  onUpdateMember: (patch: { name?: string; ready?: boolean; meta?: Record<string, unknown> }) => Promise<void>;
  onClaimSeat: (playerId: string, force?: boolean) => Promise<void>;
  onMutateState: (
    updater: (prev: BotcGameState) => BotcGameState,
    canReplay?: (before: BotcGameState, current: BotcGameState) => boolean
  ) => void;
  onSwitchToTv: () => void;
  onLeaveRoom: () => void;
}

export const BotcPhoneView: React.FC<BotcPhoneViewProps> = ({
  roomId,
  clientId,
  connected,
  lobbyPhase,
  lobby,
  seatOwners,
  controlledPlayerId,
  state,
  error,
  onUpdateMember,
  onClaimSeat,
  onMutateState,
  onSwitchToTv,
  onLeaveRoom,
}) => {
  const myLobbyMember = lobby?.members.find((m) => m.clientId === clientId) ?? null;
  const [nameInput, setNameInput] = useState(myLobbyMember?.name ?? '');
  const [nameSaved, setNameSaved] = useState(false);

  const [phoneTab, setPhoneTab] = useState<'play' | 'notes' | 'script' | 'grimoire'>('play');
  const [roleRevealed, setRoleRevealed] = useState(false);
  const [inboxRevealed, setInboxRevealed] = useState(false);
  const [selectedTargets, setSelectedTargets] = useState<string[]>([]);
  const [nomTargetId, setNomTargetId] = useState<string>('');
  const [slayerTargetId, setSlayerTargetId] = useState<string>('');
  const [claimRoleId, setClaimRoleId] = useState<CharacterId | ''>('');
  const [speechText, setSpeechText] = useState('');
  const [whisperTargetId, setWhisperTargetId] = useState('');
  const [whisperText, setWhisperText] = useState('');
  // Touch handsets get a labelled TV button (a title tooltip never shows under a finger).
  const isTouch = useIsTouch();

  // Private local-only detective notebook saved per room in localStorage
  const notesKey = `botc.notes.${roomId}`;
  const [notes, setNotes] = useState<Record<string, PlayerNote>>(() => {
    try {
      const raw = window.localStorage.getItem(notesKey);
      return raw ? (JSON.parse(raw) as Record<string, PlayerNote>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    if (myLobbyMember?.name && !nameInput) {
      setNameInput(myLobbyMember.name);
    }
  }, [myLobbyMember?.name, nameInput]);

  useEffect(() => {
    try {
      window.localStorage.setItem(notesKey, JSON.stringify(notes));
    } catch {
      // ignore storage errors
    }
  }, [notesKey, notes]);

  // Reset selected night targets when day/phase changes
  useEffect(() => {
    setSelectedTargets([]);
    setInboxRevealed(false);
  }, [state?.day, state?.phase]);

  const isStoryteller = Boolean(
    state &&
      state.storytellerMode === 'human' &&
      (controlledPlayerId === '__storyteller__' || state.storytellerClientId === clientId)
  );

  const me = useMemo(
    () => (state && controlledPlayerId ? getPlayerById(state, controlledPlayerId) ?? null : null),
    [state, controlledPlayerId]
  );

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nameInput.trim().slice(0, 20);
    if (!cleaned) return;
    await onUpdateMember({ name: cleaned, ready: true, meta: { isScreen: false } });
    setNameSaved(true);
    window.setTimeout(() => setNameSaved(false), 1800);
  };

  // ── LOBBY PHONE VIEW ──
  if (lobbyPhase === 'lobby' || !state) {
    const seatedMembers = (lobby?.members ?? []).filter(
      (m) =>
        !(
          Boolean(m.meta?.isScreen) ||
          (Boolean(lobby?.settings?.isJackboxScreen) && m.clientId === lobby?.hostClientId)
        )
    );
    const storytellerMode = lobby?.settings?.storytellerMode === 'human' ? 'human' : 'auto';
    const isClaimedStoryteller = Boolean(myLobbyMember?.meta?.isStoryteller);
    const lobbyScript = (lobby?.settings?.scriptId as ScriptId | undefined) ?? 'trouble-brewing';
    const myTraveller = (myLobbyMember?.meta?.travellerId as CharacterId | undefined) ?? '';
    const takenTravellers = seatedMembers
      .filter((m) => m.clientId !== clientId)
      .map((m) => m.meta?.travellerId as CharacterId | undefined)
      .filter((c): c is CharacterId => Boolean(c));

    return (
      <div className="botc-phone-shell">
        <header className="botc-phone-header">
          <div className="botc-phone-brand">
            <Smartphone size={16} />
            <span>Room {roomId}</span>
            <span className={`botc-conn-dot${connected ? ' is-on' : ''}`} />
          </div>
          <button type="button" className="botc-phone-mini-btn" onClick={onLeaveRoom}>
            Leave
          </button>
        </header>

        <main className="botc-phone-main">
          <div className="botc-phone-card">
            <div className="botc-kicker">BLOOD ON THE CLOCKTOWER</div>
            <h1 className="botc-phone-h1">You’re in Ravenswood Bluff!</h1>
            <p className="botc-phone-muted">
              Enter your name below. Your secret role and midnight prompts will appear privately on
              this phone while the main TV shows the Town Square.
            </p>

            {error && <div className="botc-phone-error">{error}</div>}

            <form className="botc-phone-form" onSubmit={handleSaveName}>
              <label htmlFor="botc-phone-name">Your Villager Name</label>
              <input
                id="botc-phone-name"
                type="text"
                maxLength={20}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="e.g. Clara"
                autoComplete="name"
              />
              <button type="submit" className="botc-phone-primary-btn">
                {nameSaved ? (
                  <>
                    <Check size={16} /> Name Updated & Ready!
                  </>
                ) : (
                  <>
                    <UserCheck size={16} /> Save Name & Ready Up
                  </>
                )}
              </button>
            </form>

            {storytellerMode === 'human' && (
              <button
                type="button"
                className={`botc-phone-secondary-btn${isClaimedStoryteller ? ' is-active' : ''}`}
                onClick={() =>
                  onUpdateMember({
                    meta: { isScreen: false, isStoryteller: !isClaimedStoryteller },
                    ready: true,
                  })
                }
              >
                <BookOpen size={15} />
                {isClaimedStoryteller
                  ? 'You Are the Human Storyteller (Tap to Switch to Villager)'
                  : 'Volunteer as Human Storyteller (Grimoire)'}
              </button>
            )}

            {!isClaimedStoryteller && (
              <div className="botc-sp-travellers">
                <label>
                  <span>Your character ({SCRIPTS[lobbyScript].name})</span>
                  <select
                    value={myTraveller}
                    onChange={(e) =>
                      onUpdateMember({
                        ready: myLobbyMember?.ready,
                        meta: {
                          ...(myLobbyMember?.meta ?? {}),
                          isScreen: false,
                          travellerId: e.target.value || null,
                        },
                      })
                    }
                  >
                    <option value="">Secret, from the script</option>
                    <optgroup label="Join as a Traveller">
                      <TravellerOptions scriptId={lobbyScript} taken={takenTravellers} />
                    </optgroup>
                  </select>
                </label>
                {myTraveller && <p>{CHARACTERS[myTraveller].ability}</p>}
              </div>
            )}
          </div>

          <div className="botc-phone-card">
            <div className="botc-phone-card-head">
              <Users size={15} />
              <strong>Gathered in Town Square ({seatedMembers.length})</strong>
            </div>
            <div className="botc-phone-roster">
              {seatedMembers.map((m) => (
                <div
                  key={m.clientId}
                  className={`botc-phone-roster-pill${m.clientId === clientId ? ' is-me' : ''}`}
                >
                  <span>{m.name}</span>
                  {Boolean(m.meta?.isStoryteller) && <em>Storyteller</em>}
                  {Boolean(m.meta?.travellerId) && !m.meta?.isStoryteller && (
                    <em>{CHARACTERS[m.meta!.travellerId as CharacterId]?.name}</em>
                  )}
                  {m.ready && <Check size={13} />}
                </div>
              ))}
            </div>
            <p className="botc-phone-wait-hint">
              Waiting for the host on the main screen to ring the midnight bell…
            </p>
          </div>
        </main>
      </div>
    );
  }

  // ── MID-GAME RECONNECT / SEAT PICKER ON PHONE ──
  if (!me && !isStoryteller) {
    return (
      <div className="botc-phone-shell">
        <header className="botc-phone-header">
          <div className="botc-phone-brand">
            <Smartphone size={16} />
            <span>Room {roomId}</span>
          </div>
          <button type="button" className="botc-phone-mini-btn" onClick={onSwitchToTv}>
            <Tv size={14} /> TV View
          </button>
        </header>
        <main className="botc-phone-main">
          <div className="botc-phone-card">
            <div className="botc-kicker">RECLAIM YOUR SEAT</div>
            <h1 className="botc-phone-h1">Tap Your Name to Rejoin</h1>
            <p className="botc-phone-muted">
              This match is already underway. Choose your seat below to restore your private role
              card and phone controls.
            </p>
            <div className="botc-reclaim-list">
              {state.players
                .filter((p) => !p.isAI)
                .map((p) => {
                  const taken = Boolean(seatOwners[p.id] && seatOwners[p.id] !== clientId);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className="botc-reclaim-btn"
                      onClick={() => onClaimSeat(p.id, true)}
                    >
                      <strong>{p.name}</strong>
                      <span>{taken ? 'Reclaim Seat' : 'Claim Seat'}</span>
                    </button>
                  );
                })}
              {state.storytellerMode === 'human' && (
                <button
                  type="button"
                  className="botc-reclaim-btn is-st"
                  onClick={() => onClaimSeat('__storyteller__', true)}
                >
                  <strong>Storyteller Grimoire</strong>
                  <span>Claim Grimoire</span>
                </button>
              )}
            </div>
          </div>
        </main>
      </div>
    );
  }

  const perceivedDef = me ? CHARACTERS[me.perceivedRoleId] : null;
  const trueDef = me ? CHARACTERS[me.roleId] : null;
  const nightReq = me ? getRequiredNightChoice(state, me) : 'none';
  const latestMessages = me ? [...me.nightInbox].reverse() : [];
  const nom = state.nomination;
  const voteCheck = me ? canPlayerVote(state, me) : { allowed: false, isGhostVote: false };
  const myCurrentVote = me && nom ? nom.votes[me.id] : undefined;

  const script = state.v2;
  const canNominate = me
    ? script
      ? !nominationBlock(state, me)
      : me.alive && !me.nominatedToday && !state.executionOccurredToday
    : false;
  const endBlock = script && state.phase === 'day_discussion' ? endDayBlock(state) : null;

  const toggleNightTarget = (targetId: string) => {
    if (nightReq === 'single' || nightReq === 'single_other') {
      setSelectedTargets([targetId]);
    } else if (nightReq === 'pair') {
      setSelectedTargets((prev) => {
        if (prev.includes(targetId)) return prev.filter((id) => id !== targetId);
        if (prev.length >= 2) return [prev[1], targetId];
        return [...prev, targetId];
      });
    }
  };

  const canSubmitNight =
    nightReq === 'none' ||
    ((nightReq === 'single' || nightReq === 'single_other') && selectedTargets.length === 1) ||
    (nightReq === 'pair' && selectedTargets.length === 2);

  const updatePlayerNote = (pid: string, patch: Partial<PlayerNote>) => {
    setNotes((prev) => ({
      ...prev,
      [pid]: {
        tag: prev[pid]?.tag ?? 'unknown',
        claim: prev[pid]?.claim ?? '',
        ...patch,
      },
    }));
  };

  const isNight =
    state.phase === 'night_actions' ||
    state.phase === 'night_ravenkeeper' ||
    state.phase === 'night_info';

  return (
    <div className="botc-phone-shell">
      <header className="botc-phone-header">
        <div className="botc-phone-brand">
          {isNight ? <Moon size={15} color="#93c5fd" /> : <Sun size={15} color="#fbbf24" />}
          <span>
            {isNight ? `Night ${state.day}` : `Day ${state.day}`} · {me ? me.name : 'Storyteller'}
          </span>
          <span className={`botc-conn-dot${connected ? ' is-on' : ''}`} />
        </div>
        <div className="botc-phone-head-right">
          {me && (
            <span className={`botc-status-chip${displayAlive(state, me) ? ' is-alive' : ' is-dead'}`}>
              {displayAlive(state, me) ? 'Alive' : me.hasGhostVote ? 'Ghost Vote' : 'Dead'}
            </span>
          )}
          <button
            type="button"
            className="botc-phone-mini-btn"
            onClick={onSwitchToTv}
            title="Switch to TV Display"
            aria-label="Switch to TV Display"
          >
            <Tv size={14} />
            {isTouch && <span>TV View</span>}
          </button>
        </div>
      </header>

      <main className="botc-phone-main">
        {error && <div className="botc-phone-error">{error}</div>}

        {/* ── TAB 1: MY ROLE & LIVE ACTIONS ── */}
        {phoneTab === 'play' && me && script && !script.ready && (
          <div className="botc-phone-card">
            <p className="botc-phone-muted">The Storyteller is setting up the game.</p>
          </div>
        )}
        {phoneTab === 'play' && me && perceivedDef && (!script || script.ready) && (
          <>
            {/* Privacy-Protected Secret Role Card */}
            <div
              className={`botc-phone-card botc-secret-card${
                roleRevealed ? ' is-revealed' : ' is-concealed'
              }`}
            >
              <div className="botc-secret-head">
                <span className="botc-kicker">YOUR SECRET CHARACTER</span>
                <button
                  type="button"
                  className="botc-peek-toggle"
                  onClick={() => setRoleRevealed((v) => !v)}
                >
                  {roleRevealed ? <EyeOff size={15} /> : <Eye size={15} />}
                  <span>{roleRevealed ? 'Hide Role' : 'Tap to Peek'}</span>
                </button>
              </div>

              {roleRevealed ? (
                <div className="botc-secret-revealed">
                  <div className="botc-secret-hero">
                    <img
                      src={getTeamTokenAsset(
                        state.phase === 'game_over' && trueDef ? trueDef.team : perceivedDef.team
                      )}
                      alt={perceivedDef.name}
                      className="botc-secret-token"
                    />
                    <div>
                      <div
                        className="botc-team-badge"
                        style={{
                          color: TEAM_META[perceivedDef.team].color,
                          background: TEAM_META[perceivedDef.team].bg,
                          borderColor: TEAM_META[perceivedDef.team].border,
                        }}
                      >
                        {TEAM_META[perceivedDef.team].label} ·{' '}
                        {cardAlignment(state, me) === 'good' ? 'Good' : 'Evil'}
                      </div>
                      <h2 className="botc-secret-name">{perceivedDef.name}</h2>
                    </div>
                  </div>
                  <p className="botc-secret-ability">{perceivedDef.ability}</p>
                  {selfNote(state, me) && (
                    <p className="botc-secret-ability">{selfNote(state, me)}</p>
                  )}
                  {state.phase === 'game_over' && (script ? me.roleId === 'drunk' : me.isDrunk) && (
                    <div className="botc-drunk-reveal">
                      Plot Twist: You were actually the <strong>Drunk</strong> all along!
                    </div>
                  )}
                  {perceivedDef.bluffTip && (
                    <p className="botc-secret-tip">Tip: {perceivedDef.bluffTip}</p>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  className="botc-privacy-curtain"
                  onClick={() => setRoleRevealed(true)}
                >
                  <Shield size={22} />
                  <strong>Hidden for Privacy</strong>
                  <span>Shield your screen & tap to reveal your character</span>
                </button>
              )}
            </div>

            {/* PHASE PANEL: GAME OVER */}
            {state.phase === 'game_over' && (
              <div className={`botc-phone-card botc-victory-card tone-${state.winner ?? 'good'}`}>
                <div className="botc-kicker">MATCH COMPLETE</div>
                <h2>{state.winner === 'good' ? 'Good Wins!' : 'Evil Wins!'}</h2>
                <p>{state.winReason}</p>
                <div className="botc-grim-mini-list">
                  {state.players.map((p) => (
                    <div key={p.id} className="botc-grim-mini-row">
                      <span>{p.name}</span>
                      <strong style={{ color: TEAM_META[CHARACTERS[p.roleId].team].color }}>
                        {CHARACTERS[p.roleId].name}
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* PHASE PANEL: SCRIPT ENGINE (one decision at a time) */}
            {script && state.phase === 'night_actions' && (
              <div className="botc-phone-card botc-night-card">
                <ScriptPlayerPanel state={state} me={me} mutate={onMutateState} />
              </div>
            )}

            {/* PHASE PANEL: NIGHT ACTIONS / RAVENKEEPER */}
            {!script && (state.phase === 'night_actions' || state.phase === 'night_ravenkeeper') && (
              <div className="botc-phone-card botc-night-card">
                <div className="botc-kicker">
                  <Moon size={13} /> NIGHT {state.day} — SECRET ACTION
                </div>

                {me.nightReady ? (
                  <div className="botc-ready-confirmed">
                    <Check size={24} />
                    <strong>Choice Locked In</strong>
                    <p>Wait quietly while the rest of Ravenswood Bluff finishes their night.</p>
                  </div>
                ) : nightReq !== 'none' ? (
                  <>
                    <h3 className="botc-phone-h2">
                      {state.phase === 'night_ravenkeeper'
                        ? 'Ravenkeeper: Choose 1 Player to Inspect'
                        : nightReq === 'pair'
                        ? `${perceivedDef.name}: Choose 2 Players`
                        : `${perceivedDef.name}: Choose 1 Player`}
                    </h3>
                    <p className="botc-phone-muted botc-night-ability">{perceivedDef.ability}</p>

                    <div
                      className={`botc-target-grid${state.players.length > 8 ? ' is-dense' : ''}${
                        state.players.length > 12 ? ' is-packed' : ''
                      }`}
                    >
                      {state.players.map((p) => {
                        // Any player may be chosen at night, the dead included.
                        const disabled = nightReq === 'single_other' && p.id === me.id;
                        const shownDead = !displayAlive(state, p);
                        const chosen = selectedTargets.includes(p.id);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            disabled={disabled}
                            className={`botc-target-pill${chosen ? ' is-selected' : ''}${
                              shownDead ? ' is-dead' : ''
                            }`}
                            onClick={() => toggleNightTarget(p.id)}
                          >
                            <span>{p.name}</span>
                            {p.id === me.id && <small>(You)</small>}
                            {shownDead && <Skull size={12} />}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      className="botc-phone-primary-btn"
                      disabled={!canSubmitNight}
                      onClick={() =>
                        onMutateState(
                          (s) => submitNightAction(s, me.id, selectedTargets),
                          (before, cur) =>
                            before.phase === 'night_actions' &&
                            cur.phase === 'night_actions' &&
                            cur.day === before.day
                        )
                      }
                    >
                      <Sparkles size={16} /> Confirm Night Choice
                    </button>
                  </>
                ) : (
                  <>
                    <h3 className="botc-phone-h2">Night Watch</h3>
                    <p className="botc-phone-muted">
                      You have no target to select right now. Tap the button below so everyone
                      taps their phone together—keeping night roles hidden!
                    </p>
                    <button
                      type="button"
                      className="botc-phone-primary-btn"
                      onClick={() =>
                      onMutateState(
                        (s) => submitNightAction(s, me.id, []),
                        (before, cur) =>
                          before.phase === 'night_actions' &&
                          cur.phase === 'night_actions' &&
                          cur.day === before.day
                      )
                    }
                    >
                      <Check size={16} /> Tap Ready (Blend In)
                    </button>
                  </>
                )}
              </div>
            )}

            {/* PHASE PANEL: NIGHT INFORMATION REPORT */}
            {state.phase === 'night_info' && (
              <div className="botc-phone-card botc-night-card">
                <div className="botc-kicker">
                  <Sparkles size={13} /> NIGHT {state.day} — PRIVATE WHISPERS
                </div>

                {!inboxRevealed ? (
                  <button
                    type="button"
                    className="botc-privacy-curtain"
                    onClick={() => setInboxRevealed(true)}
                  >
                    <Eye size={22} />
                    <strong>Tap to Read Your Night {state.day} Message</strong>
                    <span>Make sure no neighbors can see your screen</span>
                  </button>
                ) : (
                  <div className="botc-inbox-list">
                    {latestMessages
                      .filter((m) => m.night === state.day)
                      .map((m) => (
                        <div
                          key={m.id}
                          className={`botc-inbox-msg${m.isEvilTeamInfo ? ' is-evil' : ''}`}
                        >
                          <strong>{m.title}</strong>
                          <p>{m.body}</p>
                          {m.detail && <div className="botc-inbox-detail">{m.detail}</div>}
                        </div>
                      ))}
                  </div>
                )}

                {me.nightReady ? (
                  <div className="botc-ready-confirmed">
                    <Check size={20} />
                    <strong>Ready for Dawn!</strong>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="botc-phone-primary-btn"
                    onClick={() =>
                      onMutateState(
                        (s) => submitNightAction(s, me.id, []),
                        (before, cur) =>
                          before.phase === 'night_actions' &&
                          cur.phase === 'night_actions' &&
                          cur.day === before.day
                      )
                    }
                  >
                    <Sun size={16} /> Ready for Dawn
                  </button>
                )}
              </div>
            )}

            {/* PHASE PANEL: LIVE CLOCKTOWER VOTING */}
            {state.phase === 'day_voting' && nom && (
              <div className="botc-phone-card botc-vote-card">
                <div className="botc-kicker">
                  <Gavel size={13} /> CLOCKTOWER NOMINATION VOTE
                </div>
                <h2 className="botc-phone-h1">
                  {nom.exile ? 'Exile' : 'Execute'} {getPlayerById(state, nom.nomineeId)?.name}?
                </h2>
                <p className="botc-phone-muted">
                  {nom.exile ? 'Called' : 'Nominated'} by{' '}
                  {getPlayerById(state, nom.nominatorId)?.name ?? 'the Storyteller'} ·{' '}
                  <strong>
                    {shownVotes(state)} / {nom.votesRequired}
                  </strong>{' '}
                  hands raised
                </p>

                {!voteCheck.allowed && (
                  <div className="botc-phone-warn">{voteCheck.reason}</div>
                )}

                {voteCheck.isGhostVote && (
                  <div className="botc-ghost-alert">
                    <img src={BOTC_ASSETS.tokens.ghostVote} alt="" className="botc-mini-tok" />
                    <span>
                      Voting YES spends your <strong>last Ghost Vote</strong> for the entire game!
                    </span>
                  </div>
                )}

                <div className="botc-vote-btn-row">
                  <button
                    type="button"
                    disabled={!voteCheck.allowed}
                    className={`botc-vote-big-btn is-yes${myCurrentVote === 'yes' ? ' is-active' : ''}`}
                    onClick={() =>
                      onMutateState(
                        (s) => castVote(s, me.id, 'yes'),
                        (before, cur) =>
                          before.phase === 'day_voting' &&
                          cur.phase === 'day_voting' &&
                          cur.day === before.day &&
                          cur.nomination?.nomineeId === before.nomination?.nomineeId &&
                          cur.nomination?.nominatorId === before.nomination?.nominatorId
                      )
                    }
                  >
                    <Hand size={24} />
                    <strong>RAISE HAND</strong>
                    <span>{nom.exile ? 'Vote to Exile' : 'Vote to Execute'}</span>
                  </button>
                  <button
                    type="button"
                    className={`botc-vote-big-btn is-no${myCurrentVote === 'no' ? ' is-active' : ''}`}
                    onClick={() =>
                      onMutateState(
                        (s) => castVote(s, me.id, 'no'),
                        (before, cur) =>
                          before.phase === 'day_voting' &&
                          cur.phase === 'day_voting' &&
                          cur.day === before.day &&
                          cur.nomination?.nomineeId === before.nomination?.nomineeId &&
                          cur.nomination?.nominatorId === before.nomination?.nominatorId
                      )
                    }
                  >
                    <Check size={24} />
                    <strong>LOWER HAND</strong>
                    <span>Pass / Abstain</span>
                  </button>
                </div>
                {script && <ScriptPlayerPanel state={state} me={me} mutate={onMutateState} />}
              </div>
            )}

            {/* PHASE PANEL: DAY DISCUSSION, NOMINATION & SLAYER SHOT */}
            {state.phase === 'day_discussion' && (
              <div className="botc-phone-card">
                <div className="botc-kicker">
                  <Sun size={13} /> DAY {state.day} — TOWN SQUARE
                </div>
                <p className="botc-phone-muted">{state.dawnAnnouncement}</p>

                {/* Nominate a Suspect */}
                {script && <ScriptPlayerPanel state={state} me={me} mutate={onMutateState} />}
                {canNominate && (
                  <div className="botc-action-section">
                    <label htmlFor="botc-phone-nom">Nominate for Execution (1/day)</label>
                    <div className="botc-inline-row">
                      <select
                        id="botc-phone-nom"
                        value={nomTargetId}
                        onChange={(e) => setNomTargetId(e.target.value)}
                      >
                        <option value="">Choose a villager…</option>
                        {state.players
                          .filter((p) => (script ? !nomineeBlock(state, p) : !p.wasNominatedToday))
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                              {!p.alive ? ' (Dead)' : ''}
                            </option>
                          ))}
                      </select>
                      <button
                        type="button"
                        className="botc-phone-danger-btn"
                        disabled={!nomTargetId}
                        onClick={() => {
                          if (!nomTargetId) return;
                          onMutateState((s) => openNomination(s, me.id, nomTargetId));
                          setNomTargetId('');
                        }}
                      >
                        <Gavel size={15} /> Nominate
                      </button>
                    </div>
                  </div>
                )}

                {/* Public Slayer Shot */}
                {!script && me.alive && !me.slayerAbilityUsed && (
                  <div className="botc-action-section">
                    <label htmlFor="botc-phone-slayer">
                      Public Slayer Shot (Anyone may claim Slayer 1×/game)
                    </label>
                    <div className="botc-inline-row">
                      <select
                        id="botc-phone-slayer"
                        value={slayerTargetId}
                        onChange={(e) => setSlayerTargetId(e.target.value)}
                      >
                        <option value="">Choose target…</option>
                        {state.players
                          .filter((p) => p.alive && p.id !== me.id)
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                      </select>
                      <button
                        type="button"
                        className="botc-phone-secondary-btn"
                        disabled={!slayerTargetId}
                        onClick={() => {
                          if (!slayerTargetId) return;
                          onMutateState((s) => declareSlayerShot(s, me.id, slayerTargetId));
                          setSlayerTargetId('');
                        }}
                      >
                        <Crosshair size={15} /> Shoot
                      </button>
                    </div>
                  </div>
                )}

                {/* Post Public Claim / Speech to TV Screen */}
                <div className="botc-action-section">
                  <label htmlFor="botc-phone-claim">Post Claim to Main Screen (Optional)</label>
                  <div className="botc-inline-row">
                    <select
                      id="botc-phone-claim"
                      value={claimRoleId}
                      onChange={(e) => setClaimRoleId(e.target.value as CharacterId | '')}
                    >
                      <option value="">No role badge</option>
                      {SCRIPTS[state.scriptId].characters.map((r) => (
                        <option key={r.id} value={r.id}>
                          Claim {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="botc-inline-row" style={{ marginTop: 6 }}>
                    <input
                      type="text"
                      maxLength={140}
                      placeholder="Share a clue or bluff on the TV…"
                      value={speechText}
                      onChange={(e) => setSpeechText(e.target.value)}
                    />
                    <button
                      type="button"
                      className="botc-phone-primary-btn is-compact"
                      disabled={!speechText.trim() && !claimRoleId}
                      onClick={() => {
                        const msg =
                          speechText.trim() ||
                          (claimRoleId ? `Claiming ${CHARACTERS[claimRoleId].name}.` : '');
                        if (!msg) return;
                        onMutateState(
                          (s) => postPublicSpeech(s, me.id, msg, claimRoleId || undefined),
                          (before, cur) =>
                            before.phase === 'day_discussion' &&
                            cur.phase === 'day_discussion' &&
                            cur.day === before.day
                        );
                        setSpeechText('');
                      }}
                    >
                      <Send size={14} />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Past Private Night Visions Archive */}
            {latestMessages.length > 0 && (
              <div className="botc-phone-card">
                <div className="botc-secret-head">
                  <span className="botc-kicker">PRIVATE NIGHT JOURNAL ({latestMessages.length})</span>
                  <button
                    type="button"
                    className="botc-peek-toggle"
                    onClick={() => setInboxRevealed((v) => !v)}
                  >
                    {inboxRevealed ? <EyeOff size={14} /> : <Eye size={14} />}
                    <span>{inboxRevealed ? 'Hide' : 'Show'}</span>
                  </button>
                </div>
                {inboxRevealed && (
                  <div className="botc-inbox-list">
                    {latestMessages.map((m) => (
                      <div
                        key={m.id}
                        className={`botc-inbox-msg${m.isEvilTeamInfo ? ' is-evil' : ''}`}
                      >
                        <strong>{m.title}</strong>
                        <p>{m.body}</p>
                        {m.detail && <div className="botc-inbox-detail">{m.detail}</div>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {/* ── TAB 2: PRIVATE DETECTIVE NOTEBOOK (LOCAL ONLY) ── */}
        {phoneTab === 'notes' && (
          <div className="botc-phone-card">
            <div className="botc-kicker">PRIVATE DETECTIVE NOTEBOOK</div>
            <p className="botc-phone-muted">
              Saved privately on this phone only. Track role claims and suspects around the circle.
            </p>
            <div className="botc-notes-list">
              {state.players.map((p) => {
                const entry = notes[p.id] ?? { tag: 'unknown', claim: '' };
                return (
                  <div key={p.id} className="botc-note-row">
                    <div className="botc-note-top">
                      <strong>
                        {p.name} {!displayAlive(state, p) && '(Dead)'}
                      </strong>
                      <div className="botc-note-tags">
                        {(['unknown', 'good', 'suspect', 'evil'] as NoteTag[]).map((t) => (
                          <button
                            key={t}
                            type="button"
                            className={`botc-tag-chip tone-${t}${entry.tag === t ? ' is-active' : ''}`}
                            onClick={() => updatePlayerNote(p.id, { tag: t })}
                          >
                            {t === 'unknown' ? '?' : t}
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type="text"
                      placeholder="Claimed role or clue…"
                      value={entry.claim}
                      onChange={(e) => updatePlayerNote(p.id, { claim: e.target.value })}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── TAB 3: TROUBLE BREWING SCRIPT REFERENCE ── */}
        {phoneTab === 'script' && (
          <div className="botc-phone-card">
            <div className="botc-kicker">{SCRIPTS[state.scriptId].name.toUpperCase()} SCRIPT</div>
            {(
              [
                ...(state.players.some((p) => CHARACTERS[p.roleId].team === 'traveller')
                  ? ['traveller']
                  : []),
                'townsfolk',
                'outsider',
                'minion',
                'demon',
              ] as CharacterTeam[]
            ).map((team) => (
              <div key={team} className="botc-phone-script-group">
                <h3 style={{ color: TEAM_META[team].color }}>{TEAM_META[team].label}</h3>
                {(team === 'traveller'
                  ? TRAVELLER_LIST.filter((c) => state.players.some((p) => p.roleId === c.id))
                  : SCRIPTS[state.scriptId].characters.filter((c) => c.team === team)
                ).map((r) => (
                  <div key={r.id} className="botc-phone-script-item">
                    <strong>{r.name}</strong>
                    <p>{r.ability}</p>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}

        {/* ── TAB 4: HUMAN STORYTELLER GRIMOIRE ── */}
        {(phoneTab === 'grimoire' || (isStoryteller && !me)) && isStoryteller && (
          <div className="botc-phone-card">
            <div className="botc-kicker">STORYTELLER GRIMOIRE (PRIVATE)</div>
            <div className="botc-st-phase-bar">
              {!script && state.phase === 'night_actions' && (
                <button
                  type="button"
                  className="botc-phone-primary-btn"
                  onClick={() => onMutateState((s) => resolveNightActions(s))}
                >
                  Resolve Night Actions → Whispers
                </button>
              )}
              {state.phase === 'night_info' && (
                <button
                  type="button"
                  className="botc-phone-primary-btn"
                  onClick={() => onMutateState((s) => advanceToDawn(s))}
                >
                  Ring Bell: Dawn Breaks
                </button>
              )}
              {state.phase === 'day_voting' && (
                <button
                  type="button"
                  className="botc-phone-primary-btn"
                  onClick={() => onMutateState((s) => tallyNominationVote(s))}
                >
                  Tally Clocktower Votes
                </button>
              )}
              {state.phase === 'day_discussion' && (
                <button
                  type="button"
                  className="botc-phone-danger-btn"
                  disabled={Boolean(endBlock)}
                  onClick={() => onMutateState((s) => endDayToNight(s))}
                >
                  {endBlock ?? 'End Day → Dusk & Next Night'}
                </button>
              )}
            </div>

            <div className="botc-st-bluffs">
              Demon Bluffs:{' '}
              <strong>{state.demonBluffs.map((b) => CHARACTERS[b].name).join(', ')}</strong>
            </div>

            {script && <ScriptGrimoire state={state} mutate={onMutateState} />}
            {!script && (
            <div className="botc-st-list">
              {state.players.map((p) => {
                const def = CHARACTERS[p.roleId];
                return (
                  <div key={p.id} className="botc-st-row">
                    <div>
                      <strong>{p.name}</strong>{' '}
                      <span style={{ color: TEAM_META[def.team].color }}>
                        {def.name}
                        {p.isDrunk ? ` (Thinks: ${CHARACTERS[p.perceivedRoleId].name})` : ''}
                      </span>
                      <div className="botc-st-flags">
                        {p.isPoisoned && <span>Poisoned</span>}
                        {p.isProtectedByMonk && <span>Monk Safe</span>}
                        {p.isRedHerring && <span>Red Herring</span>}
                        {!p.alive && <span>Dead</span>}
                      </div>
                    </div>
                    <div className="botc-st-actions">
                      <button
                        type="button"
                        onClick={() =>
                          onMutateState((s) => storytellerToggleStatus(s, p.id, 'alive'))
                        }
                      >
                        {p.alive ? 'Kill' : 'Revive'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onMutateState((s) => storytellerToggleStatus(s, p.id, 'isPoisoned'))
                        }
                      >
                        {p.isPoisoned ? 'Unpoison' : 'Poison'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            )}

            <div className="botc-action-section" style={{ marginTop: 12 }}>
              <label htmlFor="botc-st-whisper-target">Send Custom Whisper to Phone</label>
              <select
                id="botc-st-whisper-target"
                value={whisperTargetId}
                onChange={(e) => setWhisperTargetId(e.target.value)}
              >
                <option value="">Choose player…</option>
                {state.players.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({CHARACTERS[p.roleId].name})
                  </option>
                ))}
              </select>
              <div className="botc-inline-row" style={{ marginTop: 6 }}>
                <input
                  type="text"
                  placeholder="Whisper message…"
                  value={whisperText}
                  onChange={(e) => setWhisperText(e.target.value)}
                />
                <button
                  type="button"
                  className="botc-phone-primary-btn is-compact"
                  disabled={!whisperTargetId || !whisperText.trim()}
                  onClick={() => {
                    onMutateState((s) =>
                      storytellerSendWhisper(
                        s,
                        whisperTargetId,
                        `Storyteller (${s.v2 && !s.phase.startsWith('night') ? 'Day' : 'Night'} ${s.day})`,
                        whisperText
                      )
                    );
                    setWhisperText('');
                  }}
                >
                  <Send size={14} />
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Mobile Thumb-Friendly Bottom Nav */}
      <nav className="botc-phone-nav" aria-label="Phone controller navigation">
        {me && (
          <button
            type="button"
            className={phoneTab === 'play' ? 'is-active' : ''}
            onClick={() => setPhoneTab('play')}
          >
            <Shield size={18} />
            <span>Role & Act</span>
          </button>
        )}
        <button
          type="button"
          className={phoneTab === 'notes' ? 'is-active' : ''}
          onClick={() => setPhoneTab('notes')}
        >
          <NotebookPen size={18} />
          <span>Notes</span>
        </button>
        <button
          type="button"
          className={phoneTab === 'script' ? 'is-active' : ''}
          onClick={() => setPhoneTab('script')}
        >
          <BookOpen size={18} />
          <span>Script</span>
        </button>
        {isStoryteller && (
          <button
            type="button"
            className={phoneTab === 'grimoire' ? 'is-active' : ''}
            onClick={() => setPhoneTab('grimoire')}
          >
            <Sparkles size={18} />
            <span>Grimoire</span>
          </button>
        )}
      </nav>
    </div>
  );
};
