import { useEffect, useRef, useState } from 'react';
import type { LobbyMember, LobbyState } from '../../../hub/lanSync';
import { statusOf, withoutGhosts } from '../../../hub/partyLobby';
import { TableRoom, type RoomLan } from '../../../hub/tableRoom';
import { TvLobby } from '../../../hub/tvRoom';
import { listNames } from '../../../hub/words';
import { SPIRITS } from '../engine/spirits';
import type { BoardId, GameState, SpiritId } from '../engine/types';
import { SPIRIT_ISLAND_GUIDE } from '../guide';
import { SPIRIT_ISLAND_DELUXE_ASSETS } from '../spiritIslandCutoutAssets';
import { MatchOptions, optionsText, readMatchOptions } from './MatchOptions';
import { BoardPick, BOARDS, ChooseSpirit, lookOfSpirit, SpiritPick } from './SpiritPick';

const { hubCover, tabletopBg } = SPIRIT_ISLAND_DELUXE_ASSETS;
export const MAX_SPIRITS = 4;

const spiritOf = (member: LobbyMember) => member.spiritId as SpiritId | null;

/** Whoever left before choosing a spirit holds nobody up. If they come back, they are in again. */
export const inRoom = (lobby: LobbyState, here: readonly string[] | null, me: string): LobbyState => {
  const shown = withoutGhosts(lobby, here, me);
  return { ...shown, members: shown.members.filter(m => m.spiritId || !here || m.clientId === me || here.includes(m.clientId)) };
};

const undecided = (lobby: LobbyState): string[] => lobby.members.filter(m => !m.spiritId).map(m => m.name);
const settingsSeed = (lobby: LobbyState): string => (typeof lobby.settings?.seed === 'string' ? lobby.settings.seed : '');

function HostOptions({ lan, lobby }: { lan: RoomLan; lobby: LobbyState }) {
  return <MatchOptions value={readMatchOptions(lobby.settings)} blighted={lobby.useBlightedIslandCard ?? true} seed={settingsSeed(lobby)}
    onChange={patch => void lan.updateSettings({ ...patch })}
    onBlighted={useBlightedIslandCard => void lan.updateSettings({}, { useBlightedIslandCard })}
    onSeed={seed => void lan.updateSettings({ seed: seed || null })} />;
}

interface SpiritRoomProps {
  lan: RoomLan;
  state: GameState | null;
  initialCode: string | null;
  onStart: () => void;
  onRules: () => void;
  onWatch: () => void;
}

/** The way in for phones and laptops: the waiting room, or "Who are you?" while a game is on. */
export function SpiritRoom({ lan, state, initialCode, onStart, onRules, onWatch }: SpiritRoomProps) {
  const lobby = lan.lobby && inRoom(lan.lobby, lan.here, lan.clientId);
  const me = lobby?.members.find(m => m.clientId === lan.clientId);
  const spirit = me ? spiritOf(me) : null;
  const others = lobby?.members.filter(m => m !== me) ?? [];
  // The server pre-assigns a board on join before a guest confirms who they are. Release it until they pick a spirit or board.
  const released = useRef<string | null>(null);
  useEffect(() => {
    if (!lobby || !lan.roomId || lan.phase !== 'lobby' || !me || lobby.hostClientId === lan.clientId) return;
    if (released.current === lan.roomId) return;
    released.current = lan.roomId;
    if (!spirit && !me.ready && !me.meta?.pickedBoard && me.boardId) void lan.updateMember({ boardId: null }, true);
  }, [lobby, lan.roomId, lan.phase, me, spirit, lan.clientId, lan.updateMember]);
  // Whoever has played before goes straight to the second page of the waiting room and would miss the choice.
  const [pickInSight, setPickInSight] = useState(false);
  const [looked, setLooked] = useState(false);
  const [asking, setAsking] = useState(false);
  useEffect(() => setLooked(true), []);
  const missing = lan.phase === 'lobby' && Boolean(me) && !spirit && looked && !pickInSight;
  if (missing && !asking) setAsking(true);
  if (asking && (pickInSight || !me)) setAsking(false);

  const pickSpirit = (spiritId: SpiritId) => {
    if (!me) return;
    const takenBoards = others.map(m => m.boardId);
    const boardId = me.boardId ?? BOARDS.find(id => !takenBoards.includes(id)) ?? null;
    void lan.updateMember({ spiritId, ...(boardId && !me.boardId ? { boardId } : {}) });
  };
  const picks = lobby && me && <>
    <SpiritPick value={spirit} taken={Object.fromEntries(others.filter(spiritOf).map(m => [m.spiritId, m.name]))}
      onPick={pickSpirit} />
    <BoardPick value={me.boardId as BoardId | null} taken={Object.fromEntries(others.filter(m => m.boardId).map(m => [m.boardId, m.name]))}
      onPick={boardId => void lan.updateMember({ boardId, meta: { pickedBoard: true } })} />
  </>;
  const waitFor = lobby ? undecided(lobby).filter(name => name !== me?.name) : [];
  const changes = lobby && optionsText(readMatchOptions(lobby.settings), lobby.useBlightedIslandCard ?? true);
  const blockedBy = !lobby || !me ? null
    : !spirit ? 'Choose your spirit first'
    : waitFor.length ? `Waiting for ${listNames(waitFor)} to choose a spirit` : null;

  return <div className="si-room">
    <TableRoom
      lan={{
        ...lan, lobby,
        updateMember: (patch, quiet) => {
          if (patch.ready && !spirit) setAsking(true);
          return patch.ready && !spirit ? Promise.resolve() : lan.updateMember(patch, quiet);
        },
      }}
      gameType="spirit-island" guide={SPIRIT_ISLAND_GUIDE} theme="forest" cover={hubCover} background={tabletopBg} initialCode={initialCode}
      minPlayers={1} maxPlayers={MAX_SPIRITS} blockedBy={blockedBy}
      pick={picks && <InSight onChange={setPickInSight}>
        {picks}
        {changes && <p className="si-pick-rules"><b>This game:</b> {changes}</p>}
      </InSight>}
      options={lobby && <HostOptions lan={lan} lobby={lobby} />}
      lookOf={member => lookOfSpirit(spiritOf(member))}
      seats={state?.players.map(player => ({ id: player.id, name: player.name, look: lookOfSpirit(player.spiritId) }))}
      onStart={onStart} onRules={onRules} onWatch={onWatch}
    />
    {asking && picks && <ChooseSpirit spirit={spirit} onDone={() => setAsking(false)}>{picks}</ChooseSpirit>}
  </div>;
}

/** Says whether its content is on the screen at all: the waiting room shows it on one of its two pages. */
function InSight({ onChange, children }: { onChange: (on: boolean) => void; children: React.ReactNode }) {
  useEffect(() => {
    onChange(true);
    return () => onChange(false);
  }, [onChange]);
  return <div className="si-pick-all">{children}</div>;
}

/** The TV before the game: the code, who is in, and how it works. Everybody picks a spirit on their own phone. */
export function SpiritTvRoom({ lan, isHost, onStart, onLeave }: { lan: RoomLan; isHost: boolean; onStart: () => void; onLeave: () => void }) {
  if (!lan.lobby || !lan.roomId) return null;
  const lobby = inRoom(lan.lobby, lan.here, lan.clientId);
  const waitFor = undecided(lobby);
  return <TvLobby
    gameType="spirit-island" gameName="Spirit Island" roomId={lan.roomId} lobby={lobby} isHost={isHost} seats={MAX_SPIRITS} minPlayers={1} error={lan.error}
    background={tabletopBg} accent="#8fd19e" howTo={SPIRIT_ISLAND_GUIDE.cards}
    describe={member => {
      const id = spiritOf(member);
      const status = statusOf(member, lan.here);
      return { ...lookOfSpirit(id), detail: id ? `${SPIRITS[id].name} · ${status}` : 'Choosing a spirit' };
    }}
    blockedBy={waitFor.length ? `Waiting for ${listNames(waitFor)} to choose a spirit` : null}
    options={isHost ? <HostOptions lan={lan} lobby={lobby} /> : undefined}
    onKick={id => void lan.kickMember(id)} onStart={onStart} onLeave={onLeave}
  />;
}
