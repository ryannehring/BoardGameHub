import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Crown,
  Link2,
  LogOut,
  Play,
  Shield,
  Users,
  Wifi,
} from 'lucide-react';
import { copyTextToClipboard } from '../../../hub/clipboard';
import { buildRoomInviteUrl } from '../../../hub/lanNetwork';
import { LobbyState } from '../../../hub/lanSync';
import { useIsTouch } from '../../../hub/useViewport';
import { SPIRIT_LIST, spiritInnates, SPIRITS } from '../engine/spirits';
import { SPIRIT_ISLAND_DELUXE_ASSETS } from '../spiritIslandCutoutAssets';
import { MatchOptions, readMatchOptions, type SpiritMatchOptions } from './MatchOptions';
import { SpiritPortrait } from './SpiritPortrait';
import { WorkshopButton } from './WorkshopButton';
import { BoardId, SpiritId } from '../engine/types';

interface LobbyScreenProps {
  roomId: string;
  lobby: LobbyState;
  clientId: string;
  connectedClients: number;
  errorMsg: string | null;
  onUpdateMe: (patch: {
    name?: string;
    spiritId?: SpiritId | null;
    boardId?: BoardId | null;
    ready?: boolean;
  }) => void;
  onToggleBlightedCard: (enabled: boolean) => void;
  onMatchOptions: (patch: Partial<SpiritMatchOptions>) => void;
  onStartGame: () => void;
  onLeaveLobby: () => void;
}

const ALL_BOARDS: BoardId[] = ['A', 'B', 'C', 'D'];

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  roomId,
  lobby,
  clientId,
  connectedClients,
  errorMsg,
  onUpdateMe,
  onToggleBlightedCard,
  onMatchOptions,
  onStartGame,
  onLeaveLobby,
}) => {
  const touch = useIsTouch();
  const [linkCopyState, setLinkCopyState] = useState<'copied' | 'failed' | null>(null);

  const me = lobby.members.find((m) => m.clientId === clientId) ?? null;
  const isHost = lobby.hostClientId === clientId;

  const allPicked =
    lobby.members.length > 0 &&
    lobby.members.every((m) => m.spiritId !== null && m.boardId !== null);
  const allReady = allPicked && lobby.members.every((m) => m.ready);

  const handleCopyLink = async () => {
    const ok = await copyTextToClipboard(buildRoomInviteUrl());
    setLinkCopyState(ok ? 'copied' : 'failed');
    setTimeout(() => setLinkCopyState(null), 2200);
  };

  return (
    <div
      className="setup-screen si-preparation si-network-lobby"
      style={{ '--si-tabletop-bg': `url(${SPIRIT_ISLAND_DELUXE_ASSETS.tabletopBg})` } as React.CSSProperties}
    >
      <div className="setup-container">
        <div className="setup-hero" style={{ marginBottom: 18 }}>
          <h1 style={{ fontSize: 32 }}>Choose your spirit</h1>
          <p>
            Choose a spirit and a starting board, then ready up with the other players.
          </p>
          <WorkshopButton />
        </div>

        {/* Room Header Bar */}
        <div
          className="dash-card-panel"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            padding: '12px 16px',
            borderColor: 'rgba(52, 211, 153, 0.45)',
            marginBottom: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                color: '#6ee7b7',
                fontWeight: 800,
                fontSize: 14,
                letterSpacing: '0.06em',
              }}
            >
              <Wifi size={15} /> ROOM: {roomId}
            </span>
            <span
              style={{
                fontSize: 12,
                padding: '2px 9px',
                borderRadius: 99,
                background: 'rgba(56, 189, 248, 0.16)',
                color: '#7dd3fc',
                fontWeight: 700,
              }}
            >
              <Users size={11} style={{ marginRight: 4, verticalAlign: -1 }} />
              {lobby.members.length}/4 Players ({connectedClients} online)
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="btn btn-accent btn-sm"
              onClick={handleCopyLink}
            >
              {linkCopyState === 'copied' ? <Check size={13} /> : <Link2 size={13} />}
              {linkCopyState === 'copied' ? 'Link Copied!' : linkCopyState === 'failed' ? 'Copy failed' : 'Copy Invite Link'}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onLeaveLobby}
            >
              <LogOut size={13} /> Leave
            </button>
          </div>
        </div>

        {errorMsg && (
          <div
            style={{
              padding: '8px 12px',
              marginBottom: 12,
              borderRadius: 8,
              background: 'rgba(220, 38, 38, 0.22)',
              border: '1px solid rgba(248, 113, 113, 0.45)',
              color: '#fecaca',
              fontSize: 12.5,
            }}
          >
            {errorMsg}
          </div>
        )}

        {/* Roster of Players in Lobby */}
        <div className="dash-card-panel" style={{ padding: '12px 16px', marginBottom: 16 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 10,
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--gold)', letterSpacing: '0.08em' }}>
              PLAYERS IN LOBBY
            </span>

            {isHost ? (
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 7,
                  fontSize: 12,
                  cursor: 'pointer',
                  color: 'var(--text-secondary)',
                }}
              >
                <input
                  type="checkbox"
                  checked={lobby.useBlightedIslandCard ?? true}
                  onChange={(e) => onToggleBlightedCard(e.target.checked)}
                />
                <Shield size={13} color="#f59e0b" />
                <span>Use Blighted Island Card</span>
              </label>
            ) : (
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                Blighted Island Card: {(lobby.useBlightedIslandCard ?? true) ? 'Enabled' : 'Disabled'}
              </span>
            )}
          </div>

          <MatchOptions value={readMatchOptions(lobby.settings)} onChange={isHost ? onMatchOptions : undefined} />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
            {lobby.members.map((m) => {
              const isMe = m.clientId === clientId;
              const sp = m.spiritId ? SPIRITS[m.spiritId as SpiritId] : null;
              return (
                <div
                  key={m.clientId}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 9,
                    background: isMe
                      ? 'rgba(31, 51, 74, 0.95)'
                      : 'rgba(10, 18, 28, 0.72)',
                    border: `1.5px solid ${
                      isMe
                        ? 'var(--gold)'
                        : sp
                        ? `${sp.color}55`
                        : 'var(--border-subtle)'
                    }`,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 6 }}>
                    {isMe ? (
                      <input
                        className="setup-input"
                        style={{ padding: '4px 8px', fontSize: 13, fontWeight: 700 }}
                        value={m.name}
                        onChange={(e) => onUpdateMe({ name: e.target.value })}
                        placeholder="Your Name"
                      />
                    ) : (
                      <strong style={{ fontSize: 13.5 }}>{m.name}</strong>
                    )}
                    {m.clientId === lobby.hostClientId && (
                      <span title="Lobby Host" style={{ color: '#facc15', flexShrink: 0 }}>
                        <Crown size={14} />
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12 }}>
                    <span style={{ color: sp ? sp.color : 'var(--text-muted)', fontWeight: 600 }}>
                      {sp ? sp.name : 'Choosing Spirit...'}
                    </span>
                    <span
                      style={{
                        fontSize: 11,
                        padding: '1px 7px',
                        borderRadius: 99,
                        background: m.ready
                          ? 'rgba(52, 211, 153, 0.2)'
                          : 'rgba(148, 179, 209, 0.14)',
                        color: m.ready ? '#6ee7b7' : 'var(--text-muted)',
                        fontWeight: 700,
                      }}
                    >
                      {m.ready ? 'Ready ✓' : m.boardId ? `Board ${m.boardId}` : 'No Board'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* My Board Picker */}
        {me && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              marginBottom: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--gold)' }}>
                YOUR STARTING BOARD:
              </span>
              {ALL_BOARDS.map((b) => {
                const owner = lobby.members.find((m) => m.boardId === b);
                const isMine = me.boardId === b;
                const takenByOther = Boolean(owner && owner.clientId !== clientId);
                return (
                  <button
                    key={b}
                    type="button"
                    className={`btn btn-sm ${
                      isMine ? 'btn-primary' : 'btn-ghost'
                    }`}
                    disabled={takenByOther}
                    onClick={() => onUpdateMe({ boardId: b })}
                  >
                    Board {b}
                    {takenByOther && owner ? ` (${owner.name})` : ''}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              className={`btn btn-sm ${me.ready ? 'btn-ghost' : 'btn-success'}`}
              disabled={!me.spiritId || !me.boardId}
              onClick={() => onUpdateMe({ ready: !me.ready })}
            >
              <CheckCircle2 size={14} />
              {me.ready ? 'Cancel Ready' : 'Lock In Ready'}
            </button>
          </div>
        )}

        {/* 4 Spirits Character Select Grid */}
        <div className="setup-grid" style={{ marginTop: 6 }}>
          {SPIRIT_LIST.map((spirit) => {
            const owner = lobby.members.find((m) => m.spiritId === spirit.id);
            const isMine = owner?.clientId === clientId;
            const takenByOther = Boolean(owner && !isMine);

            return (
              <div
                key={spirit.id}
                className="setup-player-card"
                style={{
                  borderColor: isMine
                    ? spirit.color
                    : takenByOther
                    ? 'rgba(148, 179, 209, 0.14)'
                    : `${spirit.color}55`,
                  boxShadow: isMine ? `0 0 20px ${spirit.color}44` : undefined,
                  opacity: takenByOther ? 0.58 : 1,
                }}
              >
                <div className="si-spirit-heading">
                  <SpiritPortrait id={spirit.id} />
                  <div>
                  <div
                    className="font-display"
                    style={{ fontSize: 16, fontWeight: 700, color: spirit.color }}
                  >
                    {spirit.name}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    {spirit.subtitle}
                  </div>
                  </div>
                </div>

                {/* Stat Bars */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  {(
                    [
                      ['Offense', spirit.stats.offense, '#ef4444'],
                      ['Control', spirit.stats.control, '#38bdf8'],
                      ['Fear', spirit.stats.fear, '#c084fc'],
                      ['Defense', spirit.stats.defense, '#22c55e'],
                      ['Utility', spirit.stats.utility, '#eab308'],
                    ] as [string, number, string][]
                  ).map(([label, val, col]) => (
                    <div key={label} className="stat-bar-row">
                      <span style={{ width: 48 }}>{label}</span>
                      <div className="stat-bar-track">
                        <div
                          className="stat-bar-fill"
                          style={{ width: `${(val / 5) * 100}%`, background: col }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.35, flex: 1 }}>
                  <strong style={{ color: 'var(--gold)' }}>
                    {spirit.specialRuleName}:
                  </strong>{' '}
                  {spirit.specialRuleText}
                  <div style={{ marginTop: 5, fontSize: 11, color: 'var(--text-muted)' }}>
                    <strong>Innate:</strong> {spiritInnates(spirit.id).map((innate) => `${innate.name} (${innate.speed})`).join(', ')}
                  </div>
                </div>

                <button
                  type="button"
                  className={`btn btn-sm ${
                    isMine
                      ? 'btn-success'
                      : takenByOther
                      ? 'btn-ghost'
                      : 'btn-primary'
                  }`}
                  style={{ width: '100%' }}
                  disabled={takenByOther || !me}
                  onClick={() =>
                    onUpdateMe({
                      spiritId: isMine ? null : spirit.id,
                      ready: false,
                    })
                  }
                >
                  {isMine
                    ? `✓ Selected (${touch ? 'Tap' : 'Click'} to Change)`
                    : takenByOther && owner
                    ? `Claimed by ${owner.name}`
                    : `Choose ${spirit.id === 'green' ? 'Rampant Green' : spirit.id === 'earth' ? 'Vital Earth' : spirit.id === 'ocean' ? 'Ocean' : spirit.name.split(' ')[0]}`}
                </button>
              </div>
            );
          })}
        </div>

        {/* Start Game Footer */}
        <div
          className="si-lobby-start"
          style={{
            marginTop: 22,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 8,
          }}
        >
          {isHost ? (
            <>
              <button
                type="button"
                className="btn btn-primary"
                style={{ padding: '12px 34px', fontSize: 15 }}
                disabled={!allPicked}
                onClick={onStartGame}
              >
                <Play size={16} />{' '}
                {allReady
                  ? `Start Game (${lobby.members.length} Spirits Ready!)`
                  : allPicked
                  ? `Start Game Now (${lobby.members.length} Spirits)`
                  : 'Waiting for Everyone to Choose a Spirit...'}
              </button>
              {allPicked && !allReady && (
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Everyone has chosen a Spirit — you can start now or wait for everyone to {touch ? 'tap' : 'click'} Ready.
                </span>
              )}
            </>
          ) : (
            <div
              className="dash-card-panel"
              style={{ padding: '10px 20px', fontSize: 13, color: 'var(--text-secondary)' }}
            >
              {lobby.hostAsDisplay ? 'Once everyone has chosen, start the game on the TV.' : <>Waiting for the Host (
              <strong>
                {lobby.members.find((m) => m.clientId === lobby.hostClientId)?.name ??
                  'Host'}
              </strong>
              ) to start the game...</>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
