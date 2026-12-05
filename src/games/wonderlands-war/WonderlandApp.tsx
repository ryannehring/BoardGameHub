import React, { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import {
  ALLY_NAME,
  FACTION_COLOR,
  FACTION_NAME,
  FACTION_RULE,
  FORGE_SPACES,
  questById,
  REGION_NAME,
  REGION_ORDER,
  rewardLabel,
  UNLOCKS,
  wonderById,
} from './data';
import {
  actorSeat,
  apply,
  bagCounts,
  breakdown,
  createGame,
  crossesHead,
  forgeChipOptions,
  forgeTracksOpen,
  moveDir,
  promptLine,
  takeAiTurn,
  unitsInRegion,
} from './engine';
import type { Action, FactionId, RegionId, TeaCard, TrackId, WonderState } from './types';
import './wonderland.css';

const FACTIONS: FactionId[] = ['alice', 'hatter', 'queen', 'jabberwock', 'cheshire'];

const TRACK_LABEL: Record<TrackId, string> = {
  leader: 'Leader track',
  supporters: 'Supporter track',
  castle: 'Castle track',
};

interface SeatRow {
  name: string;
  faction: FactionId;
  ai: boolean;
}

function freshRows(count: number): SeatRow[] {
  return Array.from({ length: count }, (_, index) => ({
    name: `Player ${index + 1}`,
    faction: FACTIONS[index] ?? 'alice',
    ai: index > 0,
  }));
}

function spot(index: number, count: number): React.CSSProperties {
  const angle = -Math.PI / 2 + (index / count) * Math.PI * 2;
  return {
    left: `${50 + Math.cos(angle) * 39}%`,
    top: `${48 + Math.sin(angle) * 37}%`,
  };
}

function phaseLabel(phase: WonderState['phase']): string {
  if (phase === 'tea') return 'Tea';
  if (phase === 'venture') return 'Venture';
  if (phase === 'wager') return 'Wagers';
  if (phase === 'battle') return 'Battle';
  if (phase === 'award') return 'Spoils';
  if (phase === 'forge') return 'Forge';
  return 'Scored';
}

export const WonderlandApp: React.FC<{
  initialRoomCode: string | null;
  onBackHome: () => void;
}> = ({ initialRoomCode, onBackHome }) => {
  const [count, setCount] = useState(3);
  const [rows, setRows] = useState<SeatRow[]>(() => freshRows(3));
  const [game, setGame] = useState<WonderState | null>(null);
  const [seen, setSeen] = useState<number | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [splitCount, setSplitCount] = useState(1);
  const [forgeId, setForgeId] = useState<string | null>(null);
  const [note, setNote] = useState('');

  const actor = game ? actorSeat(game) : null;
  const actorPlayer = actor != null ? game?.players[actor] : undefined;
  const curtain = !!game && actor != null && !actorPlayer?.ai && seen !== actor && game.phase !== 'game-over';

  useEffect(() => {
    setPicked(null);
    setForgeId(null);
  }, [game?.phase, game?.pending?.kind, game?.active, game?.battle?.region]);

  useEffect(() => {
    if (!game || game.phase === 'game-over') return;
    const seat = actorSeat(game);
    if (seat == null || !game.players[seat]?.ai) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const delay = reduced || game.players.every((player) => player.ai) ? 30 : 260;
    const timer = window.setTimeout(() => {
      setGame((current) => {
        if (!current) return current;
        const who = actorSeat(current);
        if (who == null || !current.players[who]?.ai) return current;
        try {
          return takeAiTurn(current);
        } catch (err) {
          const next = structuredClone(current);
          next.log = [err instanceof Error ? err.message : 'The turn failed.', ...next.log].slice(0, 40);
          return next;
        }
      });
    }, delay);
    return () => window.clearTimeout(timer);
  }, [game]);

  function act(action: Action) {
    setGame((current) => {
      if (!current) return current;
      try {
        setNote('');
        return apply(current, action);
      } catch (err) {
        setNote(err instanceof Error ? err.message : 'That move is not open.');
        return current;
      }
    });
  }

  function start() {
    setSeen(null);
    setPicked(null);
    setNote('');
    setGame(createGame({ players: rows.slice(0, count) }));
  }

  if (!game) {
    const taken = new Set(rows.slice(0, count).map((row) => row.faction));
    const duplicate = taken.size !== count;
    return (
      <div className="ww">
        <div className="ww-top">
          <button type="button" className="ww-back" onClick={onBackHome}>
            <ArrowLeft size={16} /> Hub
          </button>
        </div>
        <div className="ww-invite">
          <div>
            <p className="ww-kicker">Three rounds</p>
            <h1>The tea, then the war.</h1>
            <p className="ww-lede">
              Walk the cups, fill a bag, and fight for the regions. Highest score after three wars takes the table.
            </p>
            {initialRoomCode ? (
              <p className="ww-lede">Room {initialRoomCode} stays unused. This sitting is on one machine.</p>
            ) : null}
            <details className="ww-rules">
              <summary>How this table plays</summary>
              <ul>
                <li>Alice moves counter-clockwise. Everyone else moves clockwise. Passing the head rolls shards and refills empty cups.</li>
                <li>After four cups, place your leader. Tea ends when every leader is in a region.</li>
                <li>The first draw in a battle is required. After that you may halt. Busting sets you to 0.</li>
                <li>Forge rings sit on 2, 5, 9, 13, 17, and 21. Forging here uses three short tracks.</li>
                <li>Ally chips are set A. Quests and the four unlocks are written for this table.</li>
                <li>This sitting uses sixteen cups, a chosen starting bag, and forge marks after 2 and 5 that belong to this table.</li>
                <li>With fewer than five players, the Meadow stays quiet.</li>
              </ul>
            </details>
          </div>
          <div className="ww-card">
            <div className="ww-count">
              {[2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  className={count === n ? 'is-on' : ''}
                  onClick={() => {
                    setCount(n);
                    setRows((current) => {
                      const next = current.slice(0, n);
                      while (next.length < n) next.push(freshRows(n)[next.length]!);
                      return next;
                    });
                  }}
                >
                  {n}
                </button>
              ))}
            </div>
            {rows.slice(0, count).map((row, index) => (
              <div className="ww-seat" key={index}>
                <input
                  aria-label={`Name for seat ${index + 1}`}
                  value={row.name}
                  onChange={(event) =>
                    setRows((current) => current.map((item, i) => (i === index ? { ...item, name: event.target.value } : item)))
                  }
                />
                <select
                  aria-label={`Faction for seat ${index + 1}`}
                  value={row.faction}
                  onChange={(event) =>
                    setRows((current) =>
                      current.map((item, i) =>
                        i === index ? { ...item, faction: event.target.value as FactionId } : item
                      )
                    )
                  }
                >
                  {FACTIONS.map((faction) => (
                    <option key={faction} value={faction} disabled={faction !== row.faction && taken.has(faction)}>
                      {FACTION_NAME[faction]}
                    </option>
                  ))}
                </select>
                <label className="ww-check">
                  <input
                    type="checkbox"
                    checked={row.ai}
                    onChange={(event) =>
                      setRows((current) => current.map((item, i) => (i === index ? { ...item, ai: event.target.checked } : item)))
                    }
                  />
                  AI
                </label>
              </div>
            ))}
            <button type="button" className="ww-go" disabled={duplicate} onClick={start}>
              Sit down
            </button>
            {duplicate ? <p className="ww-note">Each seat needs its own faction.</p> : null}
          </div>
        </div>
      </div>
    );
  }

  const seated = seen != null ? game.players[seen] : undefined;

  return (
    <div className="ww">
      <div className="ww-top">
        <button type="button" className="ww-back" onClick={onBackHome}>
          <ArrowLeft size={16} /> Hub
        </button>
        <div>
          <p className="ww-kicker">Round {game.round} · {phaseLabel(game.phase)}</p>
          <h1>{game.phase === 'game-over' ? 'The scores' : promptLine(game) || 'Wonderland’s War'}</h1>
        </div>
        <div className="ww-pips" aria-label="Rounds">
          {[1, 2, 3].map((round) => (
            <span key={round} className={round <= game.round ? 'ww-pip is-on' : 'ww-pip'} />
          ))}
        </div>
      </div>
      <div className="ww-play">
        {game.phase === 'game-over' ? (
          <ScoreSheet game={game} onAgain={() => setGame(null)} />
        ) : curtain && actorPlayer ? (
          <div className="ww-curtain">
            <p className="ww-kicker">Pass the machine</p>
            <h2>{actorPlayer.name}</h2>
            <p>{FACTION_NAME[actorPlayer.faction]}. {FACTION_RULE[actorPlayer.faction]}</p>
            <button type="button" className="ww-go" onClick={() => setSeen(actor)}>
              I’m {actorPlayer.name}
            </button>
          </div>
        ) : (
          <div className="ww-layout">
            <div>
              {game.phase === 'tea' || game.phase === 'venture' ? (
                <TeaTable
                  game={game}
                  picked={picked}
                  onPick={(index) => {
                    if (actorPlayer?.ai) return;
                    if (game.pending?.kind === 'poison') {
                      act({ type: 'poison', plate: index });
                      return;
                    }
                    setPicked(index);
                  }}
                />
              ) : (
                <WarTable game={game} />
              )}
              <RegionStrip
                game={game}
                onRegion={(region) => {
                  if (actorPlayer?.ai) return;
                  chooseRegion(game, region, splitCount, act);
                }}
              />
              <Dock
                game={game}
                picked={picked}
                splitCount={splitCount}
                setSplitCount={setSplitCount}
                forgeId={forgeId}
                setForgeId={setForgeId}
                act={act}
                note={note}
              />
            </div>
            <aside className="ww-rail">
              {game.players.map((player) => {
                const score = breakdown(game, player.id);
                const counts = bagCounts(player);
                const showBag = game.phase === 'tea' && seen === player.id;
                return (
                  <article key={player.id} className={player.id === actor ? 'ww-who is-turn' : 'ww-who'}>
                    <header>
                      <h2 style={{ color: FACTION_COLOR[player.faction] }}>{player.name}</h2>
                      <span className="ww-scoreline">{score.total}</span>
                    </header>
                    <p>
                      {FACTION_NAME[player.faction]}
                      {player.ai ? ' · AI' : ''} · leader {player.leaderStrength} · shards {player.shards}
                    </p>
                    <p>
                      {player.teaCards} cups · {player.castles.length} castles at {player.castleValue} · {player.discs} discs left
                    </p>
                    <p>
                      Bag {counts.total} · madness {counts.madness}
                      {counts.poison ? ` · poison ${counts.poison}` : ''}
                    </p>
                    {showBag ? (
                      <div className="ww-bag">
                        {player.bag.map((chip) => (
                          <span key={chip.id} className="ww-chip">
                            {chip.name} {chip.strength || ''}
                          </span>
                        ))}
                      </div>
                    ) : null}
                    {seen === player.id
                      ? player.quests.map((quest) => (
                          <p key={quest.id}>
                            {questById(quest.id)?.title}
                            {quest.feat ? ' · feat done' : ''}
                          </p>
                        ))
                      : player.quests.length > 0 && <p>{player.quests.length} quests</p>}
                  </article>
                );
              })}
              {seated ? null : <p className="ww-kicker">Scores count castles, quests, and shards as of now.</p>}
            </aside>
          </div>
        )}
      </div>
    </div>
  );
};

function chooseRegion(game: WonderState, region: RegionId, splitCount: number, act: (action: Action) => void) {
  if (game.closed === region) return;
  const pending = game.pending;
  if (pending?.kind === 'supporters') {
    act({ type: 'supporters', region, count: pending.split ? splitCount : pending.left });
    return;
  }
  if (pending?.kind === 'figure') act({ type: 'figure', region });
  else if (pending?.kind === 'castle') act({ type: 'castle', region });
  else if (game.phase === 'venture' && !pending) act({ type: 'leader', region });
}

function TeaTable({
  game,
  picked,
  onPick,
}: {
  game: WonderState;
  picked: number | null;
  onPick: (index: number) => void;
}) {
  const active = game.players[game.active];
  return (
    <div className="ww-table">
      <div className="ww-oval" aria-hidden="true">
        <div className="ww-head">Head</div>
      </div>
      <div className="ww-plates">
        {game.plates.map((plate, index) => {
          const crosses =
            !!active &&
            !!plate.card &&
            crossesHead(active.pos, index, moveDir(active.faction), game.plates.length);
          return (
            <button
              key={index}
              type="button"
              className={[
                'ww-plate',
                plate.card ? '' : 'is-empty',
                plate.poison ? 'is-poison' : '',
                picked === index ? 'is-on' : '',
                crosses ? 'is-cross' : '',
              ].join(' ')}
              style={spot(index, game.plates.length)}
              onClick={() => plate.card && onPick(index)}
              disabled={!plate.card}
            >
              {plate.card ? (
                <>
                  <strong>{plate.card.label}</strong>
                  <small>{plate.poison ? 'Poisoned' : crosses ? 'Past the head' : cupHint(plate.card)}</small>
                </>
              ) : (
                <small>Empty</small>
              )}
            </button>
          );
        })}
      </div>
      {game.players.map((player, index) => {
        const atHead = player.pos < 0;
        const style = atHead
          ? { left: `${46 + index * 3}%`, top: '12%' }
          : spot(player.pos, game.plates.length);
        return (
          <span
            key={player.id}
            className="ww-seal"
            style={{ ...style, background: FACTION_COLOR[player.faction] }}
            title={player.name}
          />
        );
      })}
    </div>
  );
}

function cupHint(card: TeaCard): string {
  const first = card.fixed[0];
  if (!first) return 'Cup';
  if (first.kind === 'supporters') return `${first.n} supporters`;
  return rewardLabel(first);
}

function WarTable({ game }: { game: WonderState }) {
  const battle = game.battle;
  const region = battle?.region;
  const tile = region ? game.tiles[region] : null;
  return (
    <div className="ww-table">
      <div className="ww-war">
        <p className="ww-kicker">{region ? REGION_NAME[region] : 'Between battles'}</p>
        <h2 className="ww-region-name">{region ? REGION_NAME[region] : 'The token moves'}</h2>
        {tile ? (
          <p className="ww-tile">
            {tile.map((value, index) => (
              <span key={index}>
                {index === game.round - 1 ? <b> {value} </b> : ` ${value} `}
              </span>
            ))}
          </p>
        ) : null}
        {battle ? (
          <>
            <div className="ww-track" aria-label="Battle track">
              {Array.from({ length: 26 }, (_, strength) => {
                const here = battle.participants.filter((seat) => (battle.strength[seat] ?? 0) === strength);
                return (
                  <div key={strength} className={FORGE_SPACES.includes(strength) ? 'ww-cell is-forge' : 'ww-cell'}>
                    <span>{strength}</span>
                    <span className="ww-dots">
                      {here.map((seat) => (
                        <i
                          key={seat}
                          className="ww-dot"
                          style={{ background: FACTION_COLOR[game.players[seat]?.faction ?? 'alice'] }}
                        />
                      ))}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="ww-fighters">
              {battle.participants.map((seat) => {
                const player = game.players[seat];
                if (!player) return null;
                const status = battle.busted.includes(seat) ? 'Bust' : battle.halted.includes(seat) ? 'Halted' : 'Drawing';
                return (
                  <div key={seat} className="ww-fighter">
                    <strong style={{ color: FACTION_COLOR[player.faction] }}>{player.name}</strong>
                    <span>{battle.strength[seat] ?? 0}</span>
                    <span>{status}</span>
                    <span>madness {player.madnessTrack.length}/4</span>
                    <span>shield {player.shield}</span>
                    {player.active.map((chip) => (
                      <span key={chip.id} className="ww-chip">
                        {chip.name} {chip.strength}
                      </span>
                    ))}
                  </div>
                );
              })}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}

function RegionStrip({ game, onRegion }: { game: WonderState; onRegion: (region: RegionId) => void }) {
  const choosing =
    game.pending?.kind === 'supporters' ||
    game.pending?.kind === 'figure' ||
    game.pending?.kind === 'castle' ||
    (game.phase === 'venture' && !game.pending);
  return (
    <div className="ww-regions">
      {REGION_ORDER.map((region) => {
        const quiet = game.closed === region;
        const tile = game.tiles[region];
        const castleSeat = game.pending?.kind === 'castle' ? game.pending.seat : null;
        const castleBlocked =
          castleSeat != null &&
          (game.players[castleSeat]?.castles.includes(region) || (game.players[castleSeat]?.castles.length ?? 0) >= 5);
        return (
          <button
            key={region}
            type="button"
            className={[
              'ww-region',
              quiet ? 'is-quiet' : '',
              game.battle?.region === region || game.token === region ? 'is-now' : '',
            ].join(' ')}
            disabled={!choosing || quiet || castleBlocked}
            onClick={() => onRegion(region)}
          >
            <strong>{REGION_NAME[region]}</strong>
            <span>{quiet ? 'Quiet this sitting' : tile ? tile.join(' · ') : ''}</span>
            {game.players.map((player) => {
              const units = unitsInRegion(player, region);
              const castle = player.castles.includes(region);
              if (!units && !castle) return null;
              return (
                <span key={player.id} style={{ color: FACTION_COLOR[player.faction] }}>
                  {player.name} {units || ''}
                  {castle ? ' castle' : ''}
                  {player.leaderRegion === region ? ' leader' : ''}
                </span>
              );
            })}
          </button>
        );
      })}
    </div>
  );
}

function Dock({
  game,
  picked,
  splitCount,
  setSplitCount,
  forgeId,
  setForgeId,
  act,
  note,
}: {
  game: WonderState;
  picked: number | null;
  splitCount: number;
  setSplitCount: (n: number) => void;
  forgeId: string | null;
  setForgeId: (id: string | null) => void;
  act: (action: Action) => void;
  note: string;
}) {
  const pending = game.pending;
  const card = picked != null ? game.plates[picked]?.card : null;
  const active = game.players[game.active];
  const actor = actorSeat(game);
  const aiTurn = actor != null && !!game.players[actor]?.ai;
  const [armRefill, setArmRefill] = useState(false);
  return (
    <div className="ww-dock">
      <p>{promptLine(game)}</p>
      {note ? <p className="ww-note">{note}</p> : null}
      <div className="ww-actions">
        {aiTurn ? (
          <span>The AI is choosing.</span>
        ) : (
          <>
        {pending?.kind === 'supporters' && pending.split ? (
          <label className="ww-step">
            Place
            <input
              type="number"
              min={1}
              max={pending.left}
              value={Math.min(splitCount, pending.left)}
              onChange={(event) => setSplitCount(Number(event.target.value) || 1)}
            />
            of {pending.left}
          </label>
        ) : null}
        {pending?.kind === 'unlock'
          ? UNLOCKS.filter((unlock) => !game.players[pending.seat]?.unlocks.includes(unlock.id)).map((unlock) => (
              <button key={unlock.id} type="button" className="ww-btn" onClick={() => act({ type: 'unlock', id: unlock.id })}>
                {unlock.name}
                <small> {unlock.detail}</small>
              </button>
            ))
          : null}
        {pending?.kind === 'wonder'
          ? game.market.map((cardItem) => (
              <button key={cardItem.id} type="button" className="ww-btn" onClick={() => act({ type: 'wonder', id: cardItem.id })}>
                {cardItem.name}: {cardItem.blurb}
              </button>
            ))
          : null}
        {pending?.kind === 'quest'
          ? pending.options.map((id) => (
              <button key={id} type="button" className="ww-btn" onClick={() => act({ type: 'quest', id })}>
                {questById(id)?.title}: {questById(id)?.feat} {questById(id)?.objective}
              </button>
            ))
          : null}
        {pending?.kind === 'ally'
          ? pending.options.map((ally) => (
              <button key={ally} type="button" className="ww-btn" onClick={() => act({ type: 'ally', ally })}>
                {pending.tier} {ALLY_NAME[ally]}
              </button>
            ))
          : null}
        {pending?.kind === 'cheshire' ? (
          <>
            {game.players
              .filter((player) => player.id !== pending.seat)
              .map((player) => (
                <button key={player.id} type="button" className="ww-btn" onClick={() => act({ type: 'cheshire', target: player.id })}>
                  Give a shard to {player.name}
                </button>
              ))}
            <button type="button" className="ww-btn" onClick={() => act({ type: 'cheshire', target: null })}>
              Keep the shards
            </button>
          </>
        ) : null}
        {pending?.kind === 'shield' ? (
          <>
            <button type="button" className="ww-btn" onClick={() => act({ type: 'shield', use: true })}>
              Spend the shield
            </button>
            <button type="button" className="ww-btn" onClick={() => act({ type: 'shield', use: false })}>
              Take the hit
            </button>
          </>
        ) : null}
        {pending?.kind === 'soldier' ? (
          <>
            <button type="button" className="ww-btn" onClick={() => act({ type: 'soldier', mode: 'double' })}>
              Double the soldier
            </button>
            <button
              type="button"
              className="ww-btn"
              disabled={!game.players[pending.seat]?.exhausted.length}
              onClick={() => act({ type: 'soldier', mode: 'return' })}
            >
              Return an exhausted chip
            </button>
          </>
        ) : null}
        {pending?.kind === 'award'
          ? pending.options.map((choice) => (
              <button key={choice} type="button" className="ww-btn" onClick={() => act({ type: 'award', choice })}>
                {choice === 'vp' ? 'Take the points' : 'Take the castle'}
              </button>
            ))
          : null}
        {pending?.kind === 'forge' ? (
          <>
            {forgeChipOptions(game).map((chip) => (
              <button
                key={chip.id}
                type="button"
                className={forgeId === chip.id ? 'ww-btn is-on' : 'ww-btn'}
                onClick={() => setForgeId(chip.id)}
              >
                {chip.name} {chip.strength}
              </button>
            ))}
            {forgeTracksOpen(game, pending.seat).map((track) => (
              <button
                key={track}
                type="button"
                className="ww-btn"
                disabled={!forgeId}
                onClick={() => forgeId && act({ type: 'forge', chipId: forgeId, track })}
              >
                {TRACK_LABEL[track]}
              </button>
            ))}
            {!game.players[pending.seat]?.starUsed ? (
              <button
                type="button"
                className="ww-btn"
                disabled={!forgeId}
                onClick={() => forgeId && act({ type: 'forge', chipId: forgeId, track: 'star' })}
              >
                Star, take 4
              </button>
            ) : null}
            <button type="button" className="ww-btn" onClick={() => act({ type: 'forge-skip' })}>
              Skip forge
            </button>
          </>
        ) : null}
        {game.phase === 'wager' && game.battle
          ? game.battle.participants.map((seat) => (
              <button key={seat} type="button" className="ww-btn" onClick={() => act({ type: 'wager', pick: seat })}>
                {game.players[seat]?.name} at {game.battle?.strength[seat] ?? 0}
              </button>
            ))
          : null}
        {game.phase === 'battle' && !pending ? (
          <>
            <button type="button" className="ww-btn" onClick={() => act({ type: 'draw' })}>
              Draw
            </button>
            <button type="button" className="ww-btn" onClick={() => act({ type: 'halt' })}>
              Halt
            </button>
          </>
        ) : null}
        {game.phase === 'tea' && !pending && card && picked != null && active ? (
          <TeaConfirm
            card={card}
            hatter={active.faction === 'hatter' && !active.hatterRefilled}
            refill={armRefill}
            setRefill={setArmRefill}
            onTake={(action) => act({ ...action, plate: picked })}
          />
        ) : null}
        {game.phase === 'venture' && !pending ? <span>Choose a region below for your leader.</span> : null}
        {pending?.kind === 'poison' ? <span>Choose a poisoned cup on the table.</span> : null}
        {(pending?.kind === 'supporters' || pending?.kind === 'figure' || pending?.kind === 'castle') && (
          <span>Choose a region below.</span>
        )}
          </>
        )}
      </div>
      {picked != null && card ? <p>{card.label}. {describe(card)}</p> : null}
      {pending?.kind === 'figure' ? <p>{wonderById(pending.wonderId)?.blurb}</p> : null}
      <div className="ww-log">
        {game.log.slice(0, 6).map((line, index) => (
          <span key={`${index}-${line}`}>{line}</span>
        ))}
      </div>
    </div>
  );
}

function describe(card: TeaCard): string {
  const parts = card.fixed.map(rewardLabel);
  if (card.choice) {
    parts.push(`Or choose: ${card.choice[0].map(rewardLabel).join(', ')} / ${card.choice[1].map(rewardLabel).join(', ')}`);
  }
  if (card.corrupt) parts.push(`Shards also grant ${card.corrupt.map(rewardLabel).join(', ')}`);
  return parts.join('. ');
}

function TeaConfirm({
  card,
  hatter,
  refill,
  setRefill,
  onTake,
}: {
  card: TeaCard;
  hatter: boolean;
  refill: boolean;
  setRefill: (value: boolean) => void;
  onTake: (action: Extract<Action, { type: 'take' | 'hatter' }>) => void;
}) {
  const halves: Array<0 | 1 | undefined> = card.choice ? [0, 1] : [undefined];
  const corrupts: Array<boolean | undefined> = card.corrupt ? [true, false] : [undefined];
  return (
    <>
      {hatter ? (
        <label className="ww-check">
          <input type="checkbox" checked={refill} onChange={(event) => setRefill(event.target.checked)} />
          Refill empty cups and take this without moving
        </label>
      ) : null}
      {halves.flatMap((half) =>
        corrupts.map((corrupt) => {
          const label = [
            half == null ? 'Take this cup' : half === 0 ? 'Take the first half' : 'Take the second half',
            corrupt == null ? '' : corrupt ? 'and the shards' : 'without the shards',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <button
              key={`${half ?? 'x'}-${String(corrupt)}`}
              type="button"
              className="ww-btn"
              onClick={() => onTake({ type: refill && hatter ? 'hatter' : 'take', plate: 0, half, corrupt })}
            >
              {label}
            </button>
          );
        })
      )}
    </>
  );
}

function ScoreSheet({ game, onAgain }: { game: WonderState; onAgain: () => void }) {
  return (
    <div className="ww-score">
      <h2>Final scores</h2>
      {game.ranking.map((row, index) => {
        const player = game.players[row.seat];
        const score = breakdown(game, row.seat);
        if (!player) return null;
        return (
          <article key={row.seat}>
            <strong>
              {index + 1}. {player.name}
            </strong>
            <span>{score.vp} from battles</span>
            <span>
              {score.castles} × {score.castleValue} castles
            </span>
            <span>{score.quests} quests</span>
            <span>−{score.shards} shards</span>
            <b>{score.total}</b>
          </article>
        );
      })}
      <button type="button" className="ww-go" onClick={onAgain}>
        Sit again
      </button>
    </div>
  );
}
