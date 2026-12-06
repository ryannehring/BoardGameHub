import React, { useEffect, useMemo, useState } from 'react';
import { generateCryptoSeed } from '../../hub/random';
import type { GameAppProps } from '../../hub/types';
import {
  COLOR_HEX,
  COLOR_NAME,
  DECK_NOTE,
  ETERNAL_BY_ID,
  ROW_IDS,
  ROW_NAME,
  RULE_LINE,
  STAR_ORDER,
  recipeById,
  suitColors,
  suitLabel,
} from './data';
import { actorSeat, apply, createGame, legalFaces, promptLine, recipeWorks, takeAiTurn } from './engine';
import type { Action, Card, Color, EternalId, Face, PlacedCard, RecipeId, RowId, Signal } from './types';
import './eternal.css';

const HELP = [
  'Take one action, then the next seat.',
  'Mountain climbs. Cave falls. Camp only minds what touches.',
  'The same color and the same number cannot sit side by side.',
  'Four of the six stars win together.',
  'A turn with no card to play loses. An empty river bonus loses.',
  'If that same play earns the fourth star, the table still wins.',
  'Number cards in hand stay private. Talk about the plan, not the number or the color.',
  'This table is Stage A, beginner lanes. Later stages are not here.',
  'The eternal piles are a stand-in mix.',
  'With three seats, Any two and Any three stay covered.',
  'Kraken draws up to three cards here, from your deck first, then around the table.',
  'Solo on this table is you and two partners. The printed solo uses three open hands.',
];

const ENERGY: Record<Color, string> = {
  red: 'Passion',
  blue: 'Calm',
  green: 'Harmony',
  yellow: 'Challenge',
  purple: 'Inspiration',
};

const ABILITY_LINE: Record<EternalId, string> = {
  phoenix: 'Stage card. The third stage card is a star.',
  mermaid: 'Stage card. The third stage card is a star.',
  king: 'Stage card. The third stage card is a star.',
  ghost: 'Open every hand until this turn ends.',
  skeleton: 'Bring one heart back.',
  witch: 'Make a jewel other than 1, 5, and 9.',
  minotaur: 'Trade with a field card. This card stays and is read as a rare.',
  medusa: 'Move one rare from the discard back onto the river pile.',
  kraken: 'Draw up to three cards, from your deck first. This table’s reading.',
};

interface SeatDraft {
  name: string;
  ai: boolean;
}

function draftsFor(count: number): SeatDraft[] {
  if (count === 1) return [{ name: 'You', ai: false }];
  return Array.from({ length: count }, (_, index) => ({
    name: `Player ${index + 1}`,
    ai: index > 0,
  }));
}

function signalLabel(at: Signal): string {
  if (at === 'top') return 'Mountain';
  if (at === 'mid') return 'Cave';
  if (at === 'bot') return 'Camp';
  if (at === 'river') return 'River';
  return 'Open';
}

function nextSignal(at: Signal): Signal {
  const order: Signal[] = [null, 'top', 'mid', 'bot', 'river'];
  return order[(order.indexOf(at) + 1) % order.length] ?? null;
}

function placedFace(slot: PlacedCard): Face {
  if (slot.card.kind !== 'number') return 'a';
  const [first, second] = suitColors(slot.card.suit);
  return slot.left === second && first !== second ? 'b' : 'a';
}

function CardFace({ card, face, wild, compact }: { card: Card; face?: Face; wild?: boolean; compact?: boolean }) {
  const rareLook = Boolean(wild || card.kind === 'rare');
  let background = '#f4efe4';
  let ink = true;
  if (card.kind === 'number' && !rareLook) {
    const [first, second] = suitColors(card.suit);
    const left = face === 'b' ? second : first;
    const right = face === 'b' ? first : second;
    background = first === second
      ? COLOR_HEX[first]
      : `linear-gradient(90deg, ${COLOR_HEX[left]} 0 50%, ${COLOR_HEX[right]} 50% 100%)`;
    ink = left === 'yellow' || right === 'yellow';
  } else if (card.kind === 'rare' || rareLook) {
    background = '#f2d48a';
    ink = true;
  }
  const word = card.kind === 'ability'
    ? ETERNAL_BY_ID[card.eternal].name
    : card.kind === 'rare' || rareLook
      ? 'Rare'
      : null;
  const meta = card.kind === 'number' && !rareLook
    ? suitLabel(card.suit)
    : card.kind === 'ability'
      ? rareLook ? 'Read as rare' : 'Ability'
      : 'River rare';
  return (
    <div className={`ed-tablet ${ink ? 'is-ink' : 'is-paper'} ${compact ? 'is-compact' : ''}`} style={{ background }}>
      {word ? <span className="ed-num ed-num-word">{word}</span> : <span className="ed-num">{card.kind === 'number' ? card.n : ''}</span>}
      <span className="ed-card-meta">{meta}</span>
    </div>
  );
}

export function EternalDecksApp({ initialRoomCode, onBackHome }: GameAppProps) {
  const [count, setCount] = useState(2);
  const [drafts, setDrafts] = useState<SeatDraft[]>(() => draftsFor(2));
  const [seedInput, setSeedInput] = useState('');
  const [game, setGame] = useState<ReturnType<typeof createGame> | null>(null);
  const [seen, setSeen] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [jewelOn, setJewelOn] = useState(false);
  const [jewelIds, setJewelIds] = useState<string[]>([]);
  const [jewelRecipe, setJewelRecipe] = useState<RecipeId | null>(null);
  const [note, setNote] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);

  const actor = game ? actorSeat(game) : null;
  const actorPlayer = actor != null ? game?.players[actor] : undefined;
  const humanCount = game ? game.players.filter((player) => !player.ai).length : 0;
  const curtain = Boolean(
    game && !game.outcome && humanCount > 1 && actor != null && actorPlayer && !actorPlayer.ai && seen !== actor
  );
  const aiThinking = Boolean(game && !game.outcome && actorPlayer?.ai);
  const canAct = Boolean(game && !game.outcome && actor != null && actorPlayer && !actorPlayer.ai && !curtain);
  const choosing = Boolean(game?.pending);

  const viewer = useMemo(() => {
    if (!game) return null;
    if (humanCount === 1) return game.players.find((player) => !player.ai)?.id ?? null;
    return seen;
  }, [game, humanCount, seen]);

  useEffect(() => {
    setSelectedId(null);
    setJewelOn(false);
    setJewelIds([]);
    setJewelRecipe(null);
  }, [game?.active, game?.pending?.kind, game?.outcome]);

  useEffect(() => {
    if (!game || game.outcome) return;
    const seat = actorSeat(game);
    if (seat == null || !game.players[seat]?.ai) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const delay = reduced || game.players.every((player) => player.ai) ? 30 : 270;
    const timer = window.setTimeout(() => {
      setGame((current) => {
        if (!current || current.outcome) return current;
        const now = actorSeat(current);
        if (now == null || !current.players[now]?.ai) return current;
        try {
          return takeAiTurn(current);
        } catch (error) {
          const message = error instanceof Error ? error.message : 'The partner cannot move.';
          window.setTimeout(() => setNote(message), 0);
          return current;
        }
      });
    }, delay);
    return () => window.clearTimeout(timer);
  }, [game]);

  function showPrivate(seat: number): boolean {
    if (!game) return false;
    if (game.reveal) return true;
    if (aiThinking && humanCount > 1) return false;
    return viewer === seat;
  }

  function act(action: Action) {
    if (!game || !canAct) return;
    try {
      const next = apply(game, action);
      setNote('');
      setGame(next);
      if (action.type !== 'disc') {
        setSelectedId(null);
        setJewelOn(false);
        setJewelIds([]);
        setJewelRecipe(null);
      }
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'That play is not available.');
    }
  }

  function sit() {
    const seats = count === 1
      ? [
          { name: drafts[0]?.name || 'You', ai: false },
          { name: 'Partner A', ai: true },
          { name: 'Partner B', ai: true },
        ]
      : drafts.map((row) => ({ name: row.name, ai: row.ai }));
    const typed = seedInput.trim();
    const parsed = Number(typed);
    const next = createGame({
      players: seats,
      seed: typed && Number.isFinite(parsed) ? parsed : generateCryptoSeed(),
    });
    const humans = next.players.filter((player) => !player.ai);
    setGame(next);
    setSeen(humans.length === 1 ? humans[0]!.id : null);
    setNote('');
  }

  function setSeatCount(next: number) {
    setCount(next);
    setDrafts((current) => draftsFor(next).map((row, index) => {
      const previous = current[index];
      if (!previous) return row;
      return { name: previous.name, ai: next === 1 ? false : previous.ai };
    }));
  }

  const viewerPlayer = viewer != null ? game?.players[viewer] : undefined;
  const selected = viewerPlayer?.hand.find((card) => card.id === selectedId) ?? null;

  function playRow(rowId: RowId, face?: Face) {
    if (!game || !canAct || !selected) return;
    const faces = legalFaces(game, selected, rowId);
    if (!faces.length) return;
    if (!face && faces.length > 1) {
      setNote('Choose which color faces the card on the left.');
      return;
    }
    act({ type: 'field', cardId: selected.id, row: rowId, face: face ?? faces[0] });
  }

  return (
    <div className="ed" data-testid="ed-root">
      <header className="ed-top">
        <div className="ed-brand">
          <p className="ed-kicker">Stage A · Beginner</p>
          <h1>Eternal Decks</h1>
        </div>
        <button type="button" className="ed-back" data-testid="ed-back" onClick={onBackHome}>
          Leave the table
        </button>
      </header>

      {!game ? (
        <section className="ed-setup">
          <p className="ed-lead">
            Three lanes, one shared hand of hearts, and six ways to earn a star. You win and lose together.
          </p>
          {initialRoomCode ? (
            <p className="ed-room">Room {initialRoomCode} stays unused. This sitting is on this machine.</p>
          ) : null}
          <div className="ed-counts" role="group" aria-label="How many seats">
            {[1, 2, 3, 4].map((seatCount) => (
              <button
                key={seatCount}
                type="button"
                className="ed-back"
                aria-pressed={count === seatCount}
                onClick={() => setSeatCount(seatCount)}
              >
                {seatCount === 1 ? 'Solo' : seatCount}
              </button>
            ))}
          </div>
          {count === 1 ? (
            <p className="ed-lead">Solo here seats you with two partners. The printed solo uses three open hands.</p>
          ) : null}
          <div className="ed-seats">
            {drafts.map((row, index) => (
              <div key={index} className="ed-seat-form">
                <label className="ed-field">
                  <span>{count === 1 ? 'Your name' : `Seat ${index + 1}`}</span>
                  <input
                    type="text"
                    value={row.name}
                    aria-label={count === 1 ? 'Your name' : `Seat ${index + 1} name`}
                    onChange={(event) => {
                      const value = event.target.value;
                      setDrafts((current) => current.map((seat, seatIndex) => (
                        seatIndex === index ? { ...seat, name: value } : seat
                      )));
                    }}
                  />
                </label>
                {count > 1 ? (
                  <label className="ed-check">
                    <input
                      type="checkbox"
                      checked={row.ai}
                      onChange={(event) => {
                        const ai = event.target.checked;
                        setDrafts((current) => current.map((seat, seatIndex) => (
                          seatIndex === index ? { ...seat, ai } : seat
                        )));
                      }}
                    />
                    Partner plays this seat
                  </label>
                ) : null}
              </div>
            ))}
            <label className="ed-field">
              <span>Seed</span>
              <input
                type="number"
                inputMode="numeric"
                value={seedInput}
                aria-label="Seed"
                placeholder="Random"
                onChange={(event) => setSeedInput(event.target.value)}
              />
            </label>
          </div>
          <p className="ed-note" role="status">{note}</p>
          <button type="button" className="ed-go" data-testid="ed-sit" onClick={sit}>
            Sit down
          </button>
          <p className="ed-lead">{DECK_NOTE}</p>
          <details className="ed-help">
            <summary>How this table plays</summary>
            <ul>
              {HELP.map((line) => <li key={line}>{line}</li>)}
            </ul>
          </details>
        </section>
      ) : curtain && actorPlayer ? (
        <section className="ed-curtain">
          <p className="ed-kicker">Pass the table</p>
          <h2>{actorPlayer.name}</h2>
          <p>{COLOR_NAME[actorPlayer.color]} · {ENERGY[actorPlayer.color]}. Hands stay covered until you sit.</p>
          <button type="button" className="ed-go" data-testid="ed-curtain" onClick={() => setSeen(actor)}>
            I&apos;m {actorPlayer.name}
          </button>
        </section>
      ) : (
        <section className="ed-play">
          <div className="ed-meters">
            <span className="ed-meter ed-stars" aria-label={`${game.stars.length} of 4 stars`}>
              {STAR_ORDER.map((star) => (
                <i key={star} className={`ed-star ${game.stars.includes(star) ? 'is-on' : ''}`} title={star} />
              ))}
              <strong>{game.stars.length}/4</strong>
            </span>
            <span className="ed-meter">Hearts <strong>{game.hearts}</strong></span>
            <span className="ed-meter">River <strong>{game.river.length}/5</strong></span>
            <span className="ed-meter">River bonus <strong>{game.rarePile}</strong></span>
            <span className="ed-meter">Stage <strong>{game.stageCards}/3</strong></span>
          </div>

          {game.outcome ? (
            <div className="ed-outcome" role="status">
              <p className="ed-kicker">{game.outcome === 'win' ? 'Clear' : 'Stopped'}</p>
              <h2>{game.outcome === 'win' ? 'Four stars.' : 'The cycle stops.'}</h2>
              <p>{game.reason}</p>
              <button type="button" className="ed-go" onClick={() => setGame(null)}>Sit again</button>
            </div>
          ) : null}

          <div className="ed-lanes">
            {ROW_IDS.map((rowId) => {
              const row = game.rows[rowId];
              const singleFace = selected && !choosing && canAct && legalFaces(game, selected, rowId).length === 1;
              return (
                <article key={rowId} className={`ed-lane ${row.closed ? 'is-closed' : ''}`}>
                  <div>
                    <h3>{ROW_NAME[rowId]}</h3>
                    <p>{RULE_LINE[row.rule]}</p>
                    <p>{row.closed ? 'Closed' : `Lap ${row.lap}`}</p>
                  </div>
                  <div className="ed-slots">
                    {row.cards.map((slot, index) => {
                      const body = slot.kind === 'mark'
                        ? <div className="ed-mark">Camp</div>
                        : (
                          <CardFace
                            card={slot.card}
                            face={slot.card.kind === 'number' ? placedFace(slot) : undefined}
                            wild={slot.wild}
                          />
                        );
                      if (game.pending?.kind === 'swap' && slot.kind === 'card' && !row.closed) {
                        return (
                          <button
                            key={`${rowId}-${index}`}
                            type="button"
                            className="ed-hit"
                            disabled={!canAct}
                            data-testid={`ed-swap-${rowId}-${index}`}
                            onClick={() => act({ type: 'swap', row: rowId, index })}
                          >
                            {body}
                          </button>
                        );
                      }
                      return <div key={`${rowId}-${index}`}>{body}</div>;
                    })}
                    {singleFace ? (
                      <button
                        type="button"
                        className="ed-choice"
                        data-testid={`ed-play-${rowId}`}
                        onClick={() => playRow(rowId)}
                      >
                        Play here
                      </button>
                    ) : null}
                    {Array.from({ length: Math.max(0, 4 - row.cards.length - (singleFace ? 1 : 0)) }, (_, index) => (
                      <div key={`${rowId}-pit-${index}`} className="ed-pit" />
                    ))}
                  </div>
                  <div className="ed-seals">
                    {game.sleeping[rowId].map((eternalId) => (
                      <div key={eternalId} className="ed-seal" title={ETERNAL_BY_ID[eternalId].curse}>
                        <b>{ETERNAL_BY_ID[eternalId].name}</b>
                      </div>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>

          <div className="ed-rowline">
            <div className="ed-revival">
              {game.revival.length === 0 ? <span className="ed-meter">No one is awake</span> : null}
              {game.revival.map((slot, index) => (
                <div key={`${slot.eternal}-${index}`} className={`ed-chip ${slot.jewel ? 'is-jewel' : ''}`}>
                  <b>{ETERNAL_BY_ID[slot.eternal].name}</b>
                  <small>{slot.jewel ? 'Jewel set' : ETERNAL_BY_ID[slot.eternal].curse}</small>
                </div>
              ))}
            </div>
            <div className="ed-river" aria-label="River">
              {game.river.map((card) => <CardFace key={card.id} card={card} compact />)}
            </div>
          </div>

          <div className="ed-well">
            {viewerPlayer && showPrivate(viewerPlayer.id) ? (
              <div className="ed-hand" data-testid="ed-hand">
                {viewerPlayer.hand.map((card) => {
                  const marked = jewelOn ? jewelIds.includes(card.id) : selectedId === card.id;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      className={`ed-hit ${marked ? 'is-on' : ''}`}
                      data-testid="ed-card"
                      disabled={!canAct || choosing}
                      onClick={() => {
                        if (jewelOn) {
                          setJewelIds((ids) => (
                            ids.includes(card.id) ? ids.filter((id) => id !== card.id) : [...ids, card.id]
                          ));
                          return;
                        }
                        setSelectedId(card.id);
                      }}
                    >
                      <CardFace card={card} />
                    </button>
                  );
                })}
              </div>
            ) : (
              <p>Hands stay covered.</p>
            )}
            <div className="ed-people">
              {game.players.map((player) => (
                <div key={player.id} className={`ed-seat ${player.id === actor ? 'is-turn' : ''}`}>
                  <div className="ed-seat-top">
                    <b>{player.name}</b>
                    <small>{player.ai ? 'Partner' : 'Person'}</small>
                  </div>
                  <small style={{ color: COLOR_HEX[player.color] }}>
                    {COLOR_NAME[player.color]} · {ENERGY[player.color]}
                  </small>
                  <small>{player.hand.length} in hand · {player.deck.length} in deck</small>
                  {showPrivate(player.id) && player.id !== viewer ? (
                    <div className="ed-hand">
                      {player.hand.map((card) => <CardFace key={card.id} card={card} compact />)}
                    </div>
                  ) : null}
                  <div className="ed-discs">
                    {([0, 1] as const).map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        className="ed-disc"
                        disabled={!canAct || choosing || player.id !== actor}
                        onClick={() => act({ type: 'disc', slot, at: nextSignal(player.discs[slot]) })}
                      >
                        {signalLabel(player.discs[slot])}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="ed-dock" data-testid="ed-dock">
            <p className="ed-prompt" data-testid="ed-prompt">
              {aiThinking ? 'The AI is choosing.' : promptLine(game)}
            </p>
            {note ? <p className="ed-note" role="alert">{note}</p> : null}
            <div className="ed-actions">
              {game.pending?.kind === 'revive'
                ? game.pending.options.map((eternalId) => (
                    <button key={eternalId} type="button" className="ed-choice" disabled={!canAct} onClick={() => act({ type: 'revive', eternal: eternalId })}>
                      Wake {ETERNAL_BY_ID[eternalId].name}
                    </button>
                  ))
                : null}
              {game.pending?.kind === 'camp'
                ? game.pending.options.map((rowId) => (
                    <button key={rowId} type="button" className="ed-choice" disabled={!canAct} onClick={() => act({ type: 'camp', row: rowId })}>
                      Camp mark on {ROW_NAME[rowId]}
                    </button>
                  ))
                : null}
              {game.pending?.kind === 'witch'
                ? game.recipes.filter((id) => id !== 'one-five-nine').map((id) => (
                    <button
                      key={id}
                      type="button"
                      className="ed-back"
                      aria-pressed={jewelRecipe === id}
                      disabled={!canAct}
                      onClick={() => setJewelRecipe(id)}
                    >
                      {recipeById(id).name}
                    </button>
                  ))
                : null}
              {game.pending?.kind === 'witch' && jewelRecipe
                ? game.revival.map((slot, index) => slot.jewel ? null : (
                    <button key={index} type="button" className="ed-choice" disabled={!canAct} onClick={() => act({ type: 'witch', recipe: jewelRecipe, target: index })}>
                      Cover {ETERNAL_BY_ID[slot.eternal].name}
                    </button>
                  ))
                : null}
              {!choosing && selected ? (
                <>
                  {ROW_IDS.map((rowId) => legalFaces(game, selected, rowId).map((face) => (
                    <button
                      key={`${rowId}-${face}`}
                      type="button"
                      className="ed-choice"
                      disabled={!canAct}
                      data-testid={`ed-play-${rowId}-${face}`}
                      onClick={() => playRow(rowId, face)}
                    >
                      {ROW_NAME[rowId]}
                      {selected.kind === 'number' && suitColors(selected.suit)[0] !== suitColors(selected.suit)[1]
                        ? ` · ${COLOR_NAME[face === 'b' ? suitColors(selected.suit)[1] : suitColors(selected.suit)[0]]} faces left`
                        : ''}
                    </button>
                  )))}
                  <button type="button" className="ed-back" data-testid="ed-river" disabled={!canAct} onClick={() => act({ type: 'river', cardId: selected.id })}>
                    River
                  </button>
                  {selected.kind === 'ability' ? (
                    <button type="button" className="ed-choice" disabled={!canAct} onClick={() => act({ type: 'ability', cardId: selected.id })}>
                      Use {ETERNAL_BY_ID[selected.eternal].name}
                    </button>
                  ) : null}
                  {game.hearts > 0 && game.players.length > 1
                    ? game.players.map((player) => player.id === actor ? null : (
                        <button key={player.id} type="button" className="ed-back" disabled={!canAct} onClick={() => act({ type: 'give', cardId: selected.id, to: player.id })}>
                          Pass to {player.name}
                        </button>
                      ))
                    : null}
                </>
              ) : null}
              {!choosing && game.revival.some((slot) => !slot.jewel) ? (
                <button
                  type="button"
                  className="ed-back"
                  aria-pressed={jewelOn}
                  disabled={!canAct}
                  onClick={() => {
                    setJewelOn((on) => !on);
                    setSelectedId(null);
                    setJewelIds([]);
                    setJewelRecipe(null);
                  }}
                >
                  Make a jewel
                </button>
              ) : null}
              {jewelOn && viewerPlayer
                ? game.recipes.filter((id) => recipeWorks(id, jewelIds.flatMap((id) => {
                    const card = viewerPlayer.hand.find((item) => item.id === id);
                    return card ? [card] : [];
                  }))).map((id) => (
                    <button key={id} type="button" className="ed-back" aria-pressed={jewelRecipe === id} disabled={!canAct} onClick={() => setJewelRecipe(id)}>
                      {recipeById(id).name}
                    </button>
                  ))
                : null}
              {jewelOn && jewelRecipe && viewerPlayer && recipeWorks(jewelRecipe, jewelIds.flatMap((id) => {
                const card = viewerPlayer.hand.find((item) => item.id === id);
                return card ? [card] : [];
              }))
                ? game.revival.map((slot, index) => slot.jewel ? null : (
                    <button
                      key={index}
                      type="button"
                      className="ed-choice"
                      disabled={!canAct}
                      onClick={() => act({ type: 'jewel', recipe: jewelRecipe, cardIds: jewelIds, target: index })}
                    >
                      Cover {ETERNAL_BY_ID[slot.eternal].name}
                    </button>
                  ))
                : null}
            </div>
            {selected?.kind === 'ability' ? <p className="ed-lead">{ABILITY_LINE[selected.eternal]}</p> : null}
            <button type="button" className="ed-quiet" onClick={() => setHelpOpen((open) => !open)}>
              How this table plays
            </button>
            {helpOpen ? (
              <ul className="ed-help">
                {HELP.map((line) => <li key={line}>{line}</li>)}
              </ul>
            ) : null}
            <ul className="ed-log">
              {game.log.slice(0, 6).map((line, index) => <li key={`${index}-${line}`}>{line}</li>)}
            </ul>
          </div>
        </section>
      )}
    </div>
  );
}
