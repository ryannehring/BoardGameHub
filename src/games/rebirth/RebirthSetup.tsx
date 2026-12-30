import React from 'react';
import { ArrowLeft, Play, RefreshCw } from 'lucide-react';
import type { LobbyMember, LobbyState } from '../../hub/lanSync';
import { savedPlayerName, savePlayerName } from '../../hub/partyCoach';
import { animalsOf, Stepper, useOwnAnimal, withoutGhosts, type PartyLook } from '../../hub/partyLobby';
import { resolveGameSeed } from '../../hub/random';
import { SeedInputRow } from '../../hub/SeedControls';
import { GuideButton } from '../../hub/tableCoach';
import { roomBots, roomSeats, TableRoom } from '../../hub/tableRoom';
import { TvLobby } from '../../hub/tvRoom';
import type { useLanRoom } from '../../hub/useLanRoom';
import { NameInput, WaysToPlay, type Way } from '../../hub/waysToPlay';
import { distinctNames } from '../../hub/words';
import { BOARD_ISLAND_ART, CLAN_META, CLANS, tileArt } from './assets';
import { createGame } from './engine';
import { REBIRTH_GUIDE } from './guide';
import { MAPS } from './maps';
import { REBIRTH_DELUXE_ASSETS } from './rebirthCutoutAssets';
import type { ClanId, MapId, RebirthState } from './types';

export type Lan = ReturnType<typeof useLanRoom<RebirthState>>;

const MAX_PLAYERS = 4;

// ---- The map ----

export const MapChoice: React.FC<{ value: MapId; /** Leave it out where others decide. */ onChange?: (id: MapId) => void }> = ({ value, onChange }) => (
  <div className="rb-maps" role="group" aria-label="Which map?">
    {Object.values(MAPS).map((map) => (
      <button key={map.id} type="button" aria-pressed={map.id === value} disabled={!onChange} onClick={() => onChange?.(map.id)}>
        <img src={BOARD_ISLAND_ART[map.id]} alt="" />
        <span><strong>{map.name}</strong><small>{map.subtitle}</small></span>
      </button>
    ))}
  </div>
);

// ---- A match on this device ----

export interface SetupChoices {
  way: Way;
  name: string;
  /** Computer players. */
  opponents: number;
  /** Everybody who shares this device. */
  people: string[];
  /** In the order of the seats, and then the ones nobody has. */
  clans: ClanId[];
  mapId: MapId;
  seed: string;
}

export const firstChoices = (): SetupChoices => ({
  way: 'friends', name: savedPlayerName(), opponents: 1, people: ['', ''], clans: [...CLANS], mapId: 'scotland', seed: '',
});

export function localGame({ way, name, opponents, people, clans, mapId, seed }: SetupChoices): RebirthState {
  const names = way === 'device'
    ? people.map((p, i) => p.trim() || `Player ${i + 1}`)
    : [name.trim() || 'You', ...clans.slice(1, 1 + opponents).map((clan) => CLAN_META[clan].animal)];
  return createGame({
    mapId, seed: resolveGameSeed(seed),
    players: distinctNames(names).map((n, i) => ({ name: n, clan: clans[i]!, ai: way === 'computer' && i > 0 })),
  });
}

/** The same people once more, on the same map with other tiles. Somebody else begins. */
export function nextGame({ mapId, players: [first, ...others] }: RebirthState): RebirthState {
  return createGame({
    mapId, seed: resolveGameSeed(''),
    players: [...others, first!].map((p) => ({ name: p.name, clan: p.clan, ai: p.ai && !p.standIn })),
  });
}

/** Another clan for one of `count` players: a free one if there is any, or else the next player's. */
export function otherClan(clans: readonly ClanId[], seat: number, count: number): ClanId[] {
  const next = [...clans];
  if (count < next.length) {
    const [free] = next.splice(count, 1);
    next.push(next[seat]!);
    next[seat] = free!;
  } else {
    const other = (seat + 1) % count;
    [next[seat], next[other]] = [next[other]!, next[seat]!];
  }
  return next;
}

// ---- A room ----

const CLAN = 'clan';
const CLAN_PICKS = CLANS.map((id) => ({ id, label: CLAN_META[id].name, emoji: '' }));

const roomMap = (lobby: LobbyState | null): MapId => (lobby?.settings?.mapId === 'ireland' ? 'ireland' : 'scotland');

const clanLook = (clan: ClanId): PartyLook => ({ image: tileArt(clan, 'back'), color: CLAN_META[clan].color });

/** Everybody's clan, and never the same one twice: somebody may come back after another player has picked theirs. */
function clansOf(members: readonly LobbyMember[]): ClanId[] {
  const picks = members.map((m) => m.meta?.[CLAN]);
  return animalsOf(members.map((m, i) => (picks.indexOf(picks[i]) < i ? { ...m, meta: undefined } : m)), CLAN_PICKS, CLAN).map((c) => c.id);
}

/** The computer players are called after the clans that nobody has picked. */
function startRoom(lan: Lan) {
  const { lobby } = lan;
  if (!lobby) return;
  const seats = roomSeats(lobby, lan.here, lan.clientId, MAX_PLAYERS, ['Computer']);
  const picked = clansOf(seats.flatMap((s) => s.member ?? []));
  const clans = [...picked, ...CLANS.filter((c) => !picked.includes(c))];
  const names = distinctNames(seats.map((s, i) => (s.isAi ? CLAN_META[clans[i]!].animal : s.name)));
  const owners = Object.fromEntries(seats.flatMap((s, i) => (s.clientId ? [[String(i), s.clientId]] : [])));
  void lan.startGame(createGame({
    mapId: roomMap(lobby), seed: resolveGameSeed(''),
    players: seats.map((s, i) => ({ name: names[i]!, clan: clans[i]!, ai: s.isAi })),
  }), owners);
}

/** The shared screen, before the match. */
export const RebirthTvLobby: React.FC<{ lan: Lan; onLeave: () => void }> = ({ lan, onLeave }) => {
  if (!lan.lobby || !lan.roomId) return null;
  const lobby = withoutGhosts(lan.lobby, lan.here, lan.clientId);
  const isHost = lobby.hostClientId === lan.clientId;
  const free = Math.max(0, MAX_PLAYERS - lobby.members.length);
  const bots = Math.min(roomBots(lobby), free);
  const mapId = roomMap(lobby);
  const clans = clansOf(lobby.members);
  return (
    <TvLobby
      gameType="rebirth" gameName="Rebirth" roomId={lan.roomId} lobby={lobby} isHost={isHost} seats={MAX_PLAYERS} minPlayers={2 - bots} bots={bots} blockedBy={lobby.members.length === 0 ? 'Join on at least one phone to start' : undefined} error={lan.error}
      background={REBIRTH_DELUXE_ASSETS.tabletopBg} accent="#86d98a" howTo={REBIRTH_GUIDE[mapId].cards}
      describe={(_, i) => ({ ...clanLook(clans[i]!), detail: CLAN_META[clans[i]!].name })}
      options={(
        <div className="rb-tv-options">
          <MapChoice value={mapId} onChange={isHost ? (next) => void lan.updateSettings({ mapId: next }) : undefined} />
          <div className="pl-options">
            <div>
              <span>Computer players</span>
              {isHost ? <Stepper value={bots} min={0} max={free} label="computer players" onChange={(n) => void lan.updateSettings({ bots: n })} /> : <b>{bots}</b>}
            </div>
          </div>
        </div>
      )}
      onKick={(id) => void lan.kickMember(id)} onStart={() => startRoom(lan)} onLeave={onLeave}
    />
  );
};

const ClanPick: React.FC<{ lan: Lan; members: readonly LobbyMember[]; clans: readonly ClanId[] }> = ({ lan, members, clans }) => {
  const me = members.findIndex((m) => m.clientId === lan.clientId);
  /** The room keeps the clan of a visitor who has left. It is free again, but the room would refuse it. */
  const left = (clan: ClanId) => lan.lobby?.members.some((m) => m.meta?.[CLAN] === clan && !members.some((other) => other.clientId === m.clientId));
  return (
    <section className="rb-clans">
      <h2>Your clan</h2>
      <div role="group" aria-label="Your clan">
        {CLANS.map((clan) => {
          const mine = clans[me] === clan;
          const owner = mine ? undefined : members[clans.indexOf(clan)];
          return (
            <button
              key={clan} type="button" aria-pressed={mine} disabled={Boolean(owner)} style={{ '--cc': CLAN_META[clan].color } as React.CSSProperties}
              onClick={() => void lan.updateMember({ meta: { [CLAN]: clan }, uniqueMetaKey: left(clan) ? undefined : CLAN })}
            >
              <img src={tileArt(clan, 'back')} alt="" />
              <b>{CLAN_META[clan].animal}</b>
              {owner && <small>{owner.name}</small>}
            </button>
          );
        })}
      </div>
    </section>
  );
};

/** The waiting room, and "Who are you?" for whoever opens a running match. */
export const RebirthRoom: React.FC<{
  lan: Lan;
  initialCode: string | null;
  game: RebirthState | null;
  onTakeOver: (seat: number, name: string) => void;
  onRules: () => void;
  onWatch: () => void;
}> = ({ lan, initialCode, game, onTakeOver, onRules, onWatch }) => {
  const members = lan.lobby ? withoutGhosts(lan.lobby, lan.here, lan.clientId).members : [];
  const clans = clansOf(members);
  useOwnAnimal(lan.lobby && lan.phase === 'lobby' ? lan.lobby.members : [], lan.clientId, CLAN_PICKS, CLAN, lan.updateMember);
  const mapId = game?.mapId ?? roomMap(lan.lobby);
  const playing = game !== null && game.phase !== 'game-over';
  return (
    <TableRoom
      lan={lan} gameType="rebirth" guide={REBIRTH_GUIDE[mapId]} theme="forest" cover={REBIRTH_DELUXE_ASSETS.hubCover} background={REBIRTH_DELUXE_ASSETS.tabletopBg}
      initialCode={initialCode} minPlayers={2} maxPlayers={MAX_PLAYERS} computers
      options={<div className="rb-room-map"><span>Which map?</span><MapChoice value={mapId} onChange={(next) => void lan.updateSettings({ mapId: next })} /></div>}
      pick={<ClanPick lan={lan} members={members} clans={clans} />}
      lookOf={(member, i) => clanLook(clans[members.findIndex((m) => m.clientId === member.clientId)] ?? CLANS[i % CLANS.length]!)}
      seats={game?.players.filter((p) => !p.ai || p.standIn || playing).map((p) => ({ id: String(p.id), name: p.name, look: clanLook(p.clan), computer: p.ai && !p.standIn }))}
      onTakeOver={playing ? (id, name) => onTakeOver(Number(id), name) : undefined}
      onStart={() => startRoom(lan)} onRules={onRules} onWatch={onWatch}
    />
  );
};

// ---- The first page ----

export const RebirthSetup: React.FC<{
  choices: SetupChoices;
  onChoose: (patch: Partial<SetupChoices>) => void;
  error: string | null;
  /** A match on this device that can go on. */
  unfinished: React.ReactNode;
  onOpenRoom: () => Promise<unknown>;
  onTv: () => Promise<unknown>;
  onJoin: (code: string) => Promise<unknown>;
  onStart: () => void;
  onRules: () => void;
  onBackHome: () => void;
}> = ({ choices, onChoose, error, unfinished, onOpenRoom, onTv, onJoin, onStart, onRules, onBackHome }) => {
  const { way, name, people, clans, mapId, opponents } = choices;
  const count = way === 'device' ? people.length : 1 + opponents;
  const clanButton = (seat: number) => (
    <button
      type="button" className="rb-clan-swap" aria-label={`${CLAN_META[clans[seat]!].name}. Take another clan.`} title="Take another clan"
      onClick={() => onChoose({ clans: otherClan(clans, seat, count) })}
    >
      <img src={tileArt(clans[seat]!, 'back')} alt="" />
      <span>{CLAN_META[clans[seat]!].animal} <RefreshCw size={14} aria-hidden="true" /></span>
    </button>
  );
  return (
    <div className="rb-setup" style={{ backgroundImage: `linear-gradient(180deg, rgba(8, 24, 16, .74), rgba(7, 18, 14, .94)), url(${REBIRTH_DELUXE_ASSETS.tabletopBg})` }}>
      <div className="rb-setup-page">
        <header className="rb-hero tc-theme" data-theme="forest">
          <img src={REBIRTH_DELUXE_ASSETS.hubCover} alt="" />
          <h1>Rebirth</h1>
          <GuideButton guide={REBIRTH_GUIDE[mapId]} onRules={onRules} />
          <p>Bring Scotland or Ireland back to life with your clan: farms, clean energy and new homes around the old castles. 2 to 4 players, about 45 minutes.</p>
        </header>

        {error && <p className="rb-err" role="alert">{error}</p>}
        {unfinished}

        <WaysToPlay
          gameType="rebirth" theme="forest" ways={['friends', 'tv', 'computer', 'device']} way={way} onWay={(next) => onChoose({ way: next })}
          texts={{ tv: 'The map on a big screen' }} name={name} onName={(next) => onChoose({ name: next })}
          onOpen={onOpenRoom} onJoin={onJoin} onTv={onTv} computersInRooms
        >
          <section className="wp-card rb-local">
            {way === 'device' ? (
              <>
                <div className="rb-row">
                  <b>How many of you?</b>
                  <Stepper
                    value={people.length} min={2} max={MAX_PLAYERS} label="players"
                    onChange={(n) => onChoose({ people: Array.from({ length: n }, (_, i) => people[i] ?? '') })}
                  />
                </div>
                {people.map((p, i) => (
                  <div key={i} className="rb-seat">
                    <NameInput label={`Player ${i + 1}`} value={p} onChange={(next) => onChoose({ people: people.map((q, j) => (j === i ? next : q)) })} />
                    {clanButton(i)}
                  </div>
                ))}
              </>
            ) : (
              <>
                <div className="rb-seat">
                  <NameInput label="Your name" value={name} onChange={(next) => { onChoose({ name: next }); savePlayerName(next); }} />
                  {clanButton(0)}
                </div>
                <div className="rb-row">
                  <b>Computer players</b>
                  <Stepper value={opponents} min={1} max={MAX_PLAYERS - 1} label="computer players" onChange={(n) => onChoose({ opponents: n })} />
                </div>
              </>
            )}
            <b>Which map?</b>
            <MapChoice value={mapId} onChange={(next) => onChoose({ mapId: next })} />
            <button type="button" className="wp-go" onClick={onStart}><Play size={19} aria-hidden="true" /> Start the game</button>
            <details><summary>Play the same tiles again</summary><SeedInputRow value={choices.seed} onChange={(seed) => onChoose({ seed })} /></details>
          </section>
        </WaysToPlay>

        <button type="button" className="rb-btn rb-setup-back" onClick={onBackHome}><ArrowLeft size={17} aria-hidden="true" /> All games</button>
      </div>
    </div>
  );
};
