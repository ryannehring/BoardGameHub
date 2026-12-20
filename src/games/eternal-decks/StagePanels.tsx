import React, { useState } from 'react';
import { Check, Lock } from 'lucide-react';
import { ED_CUTOUT_ASSETS } from './edCutoutAssets';
import {
  COLOR_HEX,
  COLOR_NAME,
  ED_ASSETS,
  ETERNAL_BY_ID,
  FAMILY_NOTE,
  FIELD_NAME,
  GHOST_TOWN,
  gkLabel,
  KEY_BONUSES,
  layoutFor,
  MODES,
  modesFor,
  PLAYER_COLORS,
  PUZZLES,
  recipeById,
  RIVER_RECIPES,
  ROW_IDS,
  STAGES,
  stageById,
  suitLabel,
  TASK_LABEL,
  type FieldSpec,
} from './data';
import { isFinisher, jewelTargets, keyStops, MAX_HP, riverSets, revivedSlots, stageOf, type RevivedSlot } from './engine';
import type {
  Action,
  Card,
  Color,
  EternalState,
  Family,
  FieldRule,
  GameEvent,
  ModeId,
  RiverRecipeId,
  RowId,
  StageId,
  TaskId,
} from './types';

/* ---------------------------------------------------------------- card names and art */

export function cardImage(card: Card): string {
  switch (card.kind) {
    case 'ability':
      return ED_ASSETS.ability(card.eternal);
    case 'skull':
      return ED_ASSETS.skull(card.suit);
    case 'special':
      return card.power === 'hearts'
        ? ED_ASSETS.hearts
        : ED_ASSETS.gk(card.power === 'jewel-3' ? { kind: 'jewel', recipe: 'triple' } : { kind: 'shuffle' });
    case 'rare':
      return card.id === 'key-rare' ? ED_ASSETS.keyRare : ED_ASSETS.rare;
    default:
      return ED_ASSETS.card(card.suit, card.n);
  }
}

export const SPECIAL_TEXT = {
  hearts: { name: 'Heart card', text: 'Restores all three Hearts.' },
  'jewel-3': { name: 'Jewel card', text: 'Makes the Three of a Kind Jewel for an Eternal you choose.' },
  shuffle: { name: 'Shuffle card', text: 'All hands are shuffled and dealt again, starting with the next player.' },
} as const;

export function cardTitle(card: Card): string {
  switch (card.kind) {
    case 'ability':
      return `${ETERNAL_BY_ID[card.eternal].name} Ability`;
    case 'skull':
      return `${card.suit === 'white' ? 'White' : COLOR_NAME[card.suit]} Skull`;
    case 'special':
      return SPECIAL_TEXT[card.power].name;
    case 'rare':
      return card.id === 'key-rare' ? 'Key Rare' : 'Rare';
    default:
      return `${suitLabel(card.suit)} ${card.n}`;
  }
}

/* ---------------------------------------------------------------- setup */

function fieldText(spec: FieldSpec): string {
  if (spec === 'pool') return '4 random Field Cards';
  if (!Array.isArray(spec)) return FIELD_NAME[spec];
  return spec === GHOST_TOWN ? 'Ghost Town cards' : spec.map((rule) => FIELD_NAME[rule]).join(', ');
}

function coverField(spec: FieldSpec, pool?: FieldRule[]): FieldRule {
  return spec === 'pool' ? pool![0]! : Array.isArray(spec) ? spec[0]! : spec;
}

const ROW_LABEL: Record<RowId, string> = { top: 'Top', mid: 'Middle', bot: 'Bottom' };

export function StagePicker({
  stage,
  mode,
  onStage,
  onMode,
}: {
  stage: StageId;
  mode: ModeId;
  onStage: (stage: StageId) => void;
  onMode: (mode: ModeId) => void;
}) {
  const def = stageById(stage);
  const modes = modesFor(stage);
  const shown = modes.includes(mode) ? mode : modes[0]!;
  const layout = stage === 'F' ? null : layoutFor(stage, shown);
  return (
    <div className="ed-stage-picker">
      <div className="ed-stage-tiles" role="group" aria-label="Stage">
        {STAGES.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`ed-stage-tile${item.id === stage ? ' is-selected' : ''}`}
            aria-pressed={item.id === stage}
            data-testid={`ed-stage-${item.id}`}
            onClick={() => onStage(item.id)}
          >
            <img src={ED_ASSETS.stage(item.id)} alt="" draggable={false} />
            <strong>{item.name}</strong>
          </button>
        ))}
      </div>
      <p className="ed-stage-goal">
        <strong>
          Stage {stage}
          {shown === 'advanced' ? '+' : ''}:
        </strong>{' '}
        {def.goal}
        {shown === 'advanced' && ` ${def.plus}`}
      </p>
      {modes.length > 1 && (
        <div className="ed-mode-chips" role="group" aria-label="Difficulty">
          {MODES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`ed-btn${item.id === shown ? ' ed-btn-gold' : ''}`}
              aria-pressed={item.id === shown}
              data-testid={`ed-mode-${item.id}`}
              onClick={() => onMode(item.id)}
            >
              {item.name}
            </button>
          ))}
        </div>
      )}
      <div className="ed-stage-rows">
        {ROW_IDS.map((row) => {
          const entry = layout?.rows[row];
          const text = entry
            ? fieldText(entry.field)
            : row === 'top'
            ? 'Mountain'
            : row === 'mid'
            ? '4 random Field Cards'
            : '4 random Field Cards, then Ghost Town';
          const art = entry ? coverField(entry.field, layout!.pool) : row === 'top' ? 'mountain' : row === 'mid' ? 'swamp' : 'castle';
          const family: Family | null = entry?.family ?? null;
          return (
            <div key={row} className="ed-stage-row">
              <img src={ED_ASSETS.field(art)} alt="" draggable={false} />
              <span>
                <b>{ROW_LABEL[row]}:</b> {text}
                <small>{family ? `${family}: ${FAMILY_NOTE[family]}` : 'One A, one B and one C Eternal'}</small>
              </span>
            </div>
          );
        })}
      </div>
      {shown === 'pro' && (
        <p className="ed-stage-goal">Pro: the River pays purple 1, 5 and 9 instead of Rares. The Random Deck has no Rares.</p>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- stage strip above the lanes */

function PuzzleGrid({ puzzle, big }: { puzzle: number; big?: boolean }) {
  const shape = PUZZLES[puzzle]!;
  return (
    <div
      className={`ed-puzzle${big ? ' is-big' : ''}`}
      style={{ gridTemplateColumns: `repeat(${shape.rows[0]!.length}, 1fr)` }}
      role="img"
      aria-label={`Level ${shape.level} puzzle: ${shape.rows
        .map((row) => row.map((color) => (color ? COLOR_NAME[color] : 'empty')).join(', '))
        .join(' / ')}`}
    >
      {shape.rows.flatMap((row, r) =>
        row.map((color, c) => (
          <i key={`${r}-${c}`} className={color ? '' : 'is-empty'} style={color ? { background: COLOR_HEX[color] } : undefined}>
            {color ? COLOR_NAME[color][0] : ''}
          </i>
        ))
      )}
    </div>
  );
}

function Keys({ count }: { count: number }) {
  return (
    <div className="ed-key-row" aria-label={`${count} of 4 Keys`}>
      {PLAYER_COLORS.map((color, i) => (
        <img
          key={color}
          src={ED_ASSETS.tokens.key(color)}
          alt=""
          draggable={false}
          className={i < count ? 'is-won' : ''}
        />
      ))}
      <strong>{count}/4</strong>
    </div>
  );
}

const Block = ({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) => (
  <div className={`ed-stage-block${wide ? ' is-wide' : ''}`}>
    <span className="ed-stage-label">{label}</span>
    {children}
  </div>
);

function GkInfo({ game }: { game: EternalState }) {
  const every = game.players.length === 2 ? 4 : game.players.length;
  const turns = every - ((game.gkTurns ?? 0) % every);
  return (
    <Block label="Gate Keeper deck">
      <div className="ed-gk-info">
        <img src={ED_ASSETS.gatekeeper} alt="Gate Keeper" draggable={false} />
        <span>
          <b>{game.gkDeck!.length} cards left</b>
          <small>{turns === 1 ? 'Acts after this turn' : `Acts in ${turns} turns`}</small>
        </span>
      </div>
    </Block>
  );
}

export function StageStrip({
  game,
  viewer,
  chip,
}: {
  game: EternalState;
  viewer: number | null;
  chip: (entry: RevivedSlot) => React.ReactNode;
}) {
  const [openTask, setOpenTask] = useState<{ task: TaskId; color: Color } | null>(null);
  const stage = stageOf(game);
  if (stage === 'A' || !game.stage) return null;
  const keys = game.keys ?? 0;
  const plus = game.mode === 'advanced';
  const slots = revivedSlots(game);

  return (
    <section className="ed-panel ed-stage-strip" aria-label={`Stage ${stage}`} data-testid="ed-stage-strip">
      {stage !== 'E' && (
        <Block label="Keys">
          <Keys count={keys} />
        </Block>
      )}

      {stage === 'B' && (
        <>
          <Block label="Stage B card">
            {game.ghost ? (
              <div className="ed-revival-strip is-inline">{chip(slots.find((entry) => entry.ref === -1)!)}</div>
            ) : (
              <span className="ed-stage-note">Fill the top row to wake a B Eternal.</span>
            )}
          </Block>
          {game.ghost && <span className="ed-stage-note">Its own Jewel: {recipeById('ghost').shortRule.toLowerCase()}. It returns with the next B Eternal.</span>}
        </>
      )}

      {stage === 'C' && keys < 4 && (
        <Block label={`Level ${keys + 1} ${plus ? 'puzzles: build both, left then right' : 'puzzles: build either one'}`}>
          <div className="ed-puzzle-pair">
            <PuzzleGrid puzzle={game.puzzles![0][keys]!} />
            <PuzzleGrid puzzle={game.puzzles![1][keys]!} />
          </div>
        </Block>
      )}

      {stage === 'D' && (
        <Block label={`Gate Keeper HP ${game.hp}`} wide>
          <div className="ed-hp" role="img" aria-label={`${game.hp} of ${MAX_HP} HP. Next Key at ${keyStops(game)[keys] ?? 0}.`}>
            {Array.from({ length: MAX_HP + 1 }, (_, i) => MAX_HP - i).map((value) => {
              const stops = keyStops(game).flatMap((stop, i) => (stop === value && i >= keys ? [i] : []));
              return (
                <i key={value} className={`${value === game.hp ? 'is-now' : ''}${value > (game.hp ?? 0) ? ' is-hit' : ''}`}>
                  {stops.length > 0 && (
                    <img src={ED_ASSETS.tokens.key(PLAYER_COLORS[stops[0]!]!)} alt={`Key at ${value}`} draggable={false} />
                  )}
                  <span>{value % 5 === 0 || value === game.hp ? value : ''}</span>
                </i>
              );
            })}
          </div>
          {plus && keys < 4 && (
            <span className="ed-stage-note">
              Next Key: only {game.players.filter((_, seat) => isFinisher(game, seat)).map((player) => player.name).join(' or ')} can land it
              {keys === 3 ? ', with an exact hit.' : '. Each point too much costs a deck card.'}
            </span>
          )}
        </Block>
      )}
      {game.gkDeck && <GkInfo game={game} />}
      {stage === 'D' && (
        <Block label="White Skulls">
          <span className="ed-stage-note">{game.whiteSkulls} left as Star Bonus</span>
        </Block>
      )}
      {(stage === 'B' || stage === 'C') && (
        <Block label="Star Bonus cards">
          <span className="ed-num-row">
            {(game.purpleStars ?? []).map((n) => (
              <i key={n}>{n}</i>
            ))}
            {!game.purpleStars?.length && <span className="ed-stage-note">None left</span>}
          </span>
        </Block>
      )}

      {stage === 'E' && (
        <>
          <Block label="Keys: two tasks bring each one home">
            <div className="ed-key-tracks">
              {PLAYER_COLORS.map((color) => {
                const steps = game.keySteps?.[color] ?? 0;
                const owner = game.players.find((player) => player.color === color);
                return (
                  <span key={color} title={owner ? owner.name : 'Unused colour: moves once a player has their own Key home'}>
                    <img src={ED_ASSETS.tokens.key(color)} alt={`${COLOR_NAME[color]} Key`} draggable={false} className={steps >= 2 ? 'is-won' : ''} />
                    {[1, 2].map((step) => (
                      <i key={step} className={steps >= step ? 'is-on' : ''} />
                    ))}
                  </span>
                );
              })}
            </div>
          </Block>
          {game.players.map((player) => {
            const open = player.id === viewer || game.stars.length >= 2 || !!game.solo;
            return (
              <Block key={player.id} label={`${player.name === 'You' ? 'Your' : `${player.name}:`} tasks${plus ? ' (the player before does them)' : ''}`}>
                <div className="ed-task-row">
                  {(player.tasks ?? []).map((task, i) => {
                    const hidden = !open && !(plus && task === 'start');
                    return hidden ? (
                      <img key={i} src={ED_ASSETS.taskBack} alt="Hidden task" className="ed-task-back" draggable={false} />
                    ) : (
                      <button
                        key={i}
                        type="button"
                        className="ed-task-card"
                        title={TASK_LABEL[task]}
                        aria-label={TASK_LABEL[task]}
                        onClick={() => setOpenTask({ task, color: player.color })}
                      >
                        <img src={ED_ASSETS.task(task, player.color)} alt="" draggable={false} />
                      </button>
                    );
                  })}
                  {!player.tasks?.length && <span className="ed-stage-note">No tasks left</span>}
                </div>
              </Block>
            );
          })}
          {game.players.length < 4 && (
            <Block label="Task deck">
              <span className="ed-stage-note">{game.taskDeck?.length ?? 0} left</span>
            </Block>
          )}
          {openTask && (
            <div className="ed-task-open" role="status">
              <img src={ED_ASSETS.task(openTask.task, openTask.color)} alt="" draggable={false} />
              <span>
                {openTask.task === 'start' && plus
                  ? `Show a 1 to 5 in ${COLOR_NAME[openTask.color]} when the 4th Star is gained`
                  : openTask.task === 'start'
                  ? `Show a 1 to 5 in ${COLOR_NAME[openTask.color]} when the 3rd or 4th Star is gained`
                  : TASK_LABEL[openTask.task]}
              </span>
              <button type="button" className="ed-btn" onClick={() => setOpenTask(null)}>
                Close
              </button>
            </div>
          )}
        </>
      )}

      {stage === 'F' && (
        <>
          <Block label="Key goals">
            <ul className="ed-goal-list">
              {(
                [
                  ['hand', `Make the 3 hand Jewels (${3 - game.recipes.length}/3)`],
                  ['river', 'River set of five 5s and 7s'],
                  ['discs', `Cover 4 discs (${Object.keys(game.discSpots ?? {}).length}/4)`],
                  ['stars', `Gain 4 Stars (${game.stars.length}/4)`],
                ] as const
              ).map(([id, text]) => (
                <li key={id} className={game.keySources?.includes(id) ? 'is-done' : ''}>
                  {text}
                </li>
              ))}
            </ul>
          </Block>
          <Block label="River sets (five cards)">
            <ul className="ed-goal-list is-river">
              {RIVER_RECIPES.map((recipe) => (
                <li key={recipe.id} className={game.riverRecipes?.includes(recipe.id) ? '' : 'is-done'}>
                  {recipe.rule} → {recipe.gives === 'jewel' ? 'Jewel' : recipe.gives === 'key' ? 'Key' : recipe.gives === 'star' ? 'Star' : 'Gate Keeper disc'}
                </li>
              ))}
            </ul>
          </Block>
          <Block label="Discs">
            <div className="ed-disc-spots">
              {PLAYER_COLORS.map((color) => {
                const by = game.discSpots?.[color];
                return (
                  <img
                    key={color}
                    src={by === 'gk' ? ED_ASSETS.tokens.disc.purple : ED_ASSETS.tokens.disc[color]}
                    alt={`${COLOR_NAME[color]}: ${by == null ? 'open' : by === 'gk' ? 'Gate Keeper disc' : 'placed'}`}
                    className={by == null ? '' : 'is-won'}
                    draggable={false}
                  />
                );
              })}
            </div>
          </Block>
          {game.players.map((player, seat) => (
            <Block key={player.id} label={`${player.name === 'You' ? 'Your' : `${player.name}:`} own area`}>
              <div className="ed-revival-strip is-inline">
                {slots.filter((entry) => entry.owner === seat).map((entry) => chip(entry))}
              </div>
            </Block>
          ))}
          <Block label={game.dragon ? 'The Dragon is awake' : 'Dragon Egg'}>
            <img className="ed-egg" src={game.dragon ? ED_ASSETS.dragon : ED_ASSETS.dragonEgg} alt={game.dragon ? 'Dragon' : 'Dragon Egg'} draggable={false} />
            <span className="ed-stage-note">{game.dragon ? 'It covers the Game Over card.' : 'Hatches on the bottom row’s 4th lap.'}</span>
          </Block>
        </>
      )}
    </section>
  );
}

/* ---------------------------------------------------------------- open choices */

const purple = (n: number): Card => ({ id: `choice-${n}`, kind: 'number', suit: 'purple', n });

function PickButton({
  img,
  label,
  disabled,
  pressed,
  onClick,
}: {
  img?: string;
  label: string;
  disabled?: boolean;
  pressed?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`ed-btn ed-pick${pressed ? ' ed-btn-gold' : ''}`}
      disabled={disabled}
      aria-pressed={pressed}
      data-testid="ed-pick"
      onClick={onClick}
    >
      {img && <img src={img} alt="" draggable={false} />}
      <span>{label}</span>
    </button>
  );
}

/** Buttons for every choice the stages add. Rows, Camp, Minotaur and Witch are handled by the table itself. */
export function ChoiceBar({
  game,
  canAct,
  act,
  riverPick,
  onRiverPick,
}: {
  game: EternalState;
  canAct: boolean;
  act: (action: Action) => void;
  riverPick: RiverRecipeId | null;
  onRiverPick: (recipe: RiverRecipeId | null) => void;
}) {
  const [taken, setTaken] = useState<string[]>([]);
  const pending = game.pending;
  if (!pending) return null;
  const off = !canAct;
  const bonus = (value: number | 'rare') => (
    <PickButton
      key={value}
      img={value === 'rare' ? ED_ASSETS.riverRare : cardImage(purple(value))}
      label={value === 'rare' ? 'Rare' : `Purple ${value}`}
      disabled={off}
      onClick={() => act({ type: 'pick', value })}
    />
  );
  switch (pending.kind) {
    case 'second':
      return pending.forced ? null : (
        <button type="button" className="ed-btn ed-btn-gold" disabled={off} data-testid="ed-pass" onClick={() => act({ type: 'pass' })}>
          <Check size={13} /> One card is enough
        </button>
      );
    case 'place': {
      const name = ETERNAL_BY_ID[pending.eternal].name;
      return (
        <>
          <PickButton img={ED_ASSETS.eternal(pending.eternal)} label={`${name} to your own area (places a disc)`} disabled={off} onClick={() => act({ type: 'place', own: true })} />
          <PickButton label={`${name} to the shared Revival Area`} disabled={off} onClick={() => act({ type: 'place', own: false })} />
        </>
      );
    }
    case 'purple-star':
    case 'river-bonus':
    case 'kappa':
    case 'medusa':
      return <>{pending.options.map(bonus)}</>;
    case 'kraken': {
      const cards = game.river.filter((card) => card.id !== 'key-rare');
      const chosen = taken.filter((id) => cards.some((card) => card.id === id));
      return (
        <>
          {cards.map((card) => (
            <PickButton
              key={card.id}
              img={cardImage(card)}
              label={cardTitle(card)}
              pressed={chosen.includes(card.id)}
              disabled={off}
              onClick={() =>
                setTaken(chosen.includes(card.id) ? chosen.filter((id) => id !== card.id) : [...chosen, card.id].slice(-pending.count))
              }
            />
          ))}
          <button
            type="button"
            className="ed-btn ed-btn-gold"
            disabled={off || chosen.length !== pending.count}
            onClick={() => act({ type: 'take', cardIds: chosen })}
          >
            Take {chosen.length}/{pending.count}
          </button>
        </>
      );
    }
    case 'mummy':
      return (
        <>
          {game.players.map((player, seat) => (
            <PickButton
              key={seat}
              img={ED_CUTOUT_ASSETS.cardBackEternal}
              label={`${player.name === 'You' ? 'Your' : `${player.name}’s`} deck (${player.deck.length || 'empty'})`}
              disabled={off || !player.deck.length}
              onClick={() => act({ type: 'pick', value: seat })}
            />
          ))}
        </>
      );
    case 'key-bonus':
      return (
        <>
          {pending.options.map((id) => (
            <PickButton
              key={id}
              img={id === 'rare' ? ED_ASSETS.keyRare : id === 'hearts' ? ED_ASSETS.hearts : id === 'camp' ? ED_ASSETS.field('camp') : ED_ASSETS.riverRare}
              label={`${KEY_BONUSES[id].name}: ${KEY_BONUSES[id].text}`}
              disabled={off}
              onClick={() => act({ type: 'pick', value: id })}
            />
          ))}
        </>
      );
    case 'gk-card':
      return (
        <>
          {pending.options.map((index) => {
            const card = game.gkHand![index]!;
            return <PickButton key={index} img={ED_ASSETS.gk(card)} label={gkLabel(card)} disabled={off} onClick={() => act({ type: 'pick', value: index })} />;
          })}
        </>
      );
    case 'gk-disc':
      return (
        <>
          {pending.options.map((color) => (
            <PickButton key={color} img={ED_ASSETS.tokens.disc[color]} label={`As ${COLOR_NAME[color]}`} disabled={off} onClick={() => act({ type: 'pick', value: color })} />
          ))}
        </>
      );
    case 'task':
      return (
        <>
          {pending.options.map((task) => (
            <PickButton
              key={task}
              img={ED_ASSETS.task(task, game.players[pending.seat]!.color)}
              label={TASK_LABEL[task]}
              disabled={off}
              onClick={() => act({ type: 'pick', value: task })}
            />
          ))}
        </>
      );
    case 'river-recipe': {
      const ready = riverSets(game);
      return (
        <>
          {RIVER_RECIPES.filter((recipe) => game.riverRecipes?.includes(recipe.id)).map((recipe) => {
            const ok = ready.includes(recipe.id);
            const noTarget = recipe.gives === 'jewel' && !jewelTargets(game, 'any3').length;
            return (
              <button
                key={recipe.id}
                type="button"
                className={`ed-btn${riverPick === recipe.id ? ' ed-btn-gold' : ''}`}
                disabled={off || !ok}
                title={ok ? recipe.rule : noTarget ? 'No Eternal can take a Jewel' : `Needs: ${recipe.rule}`}
                onClick={() => (recipe.gives === 'jewel' ? onRiverPick(recipe.id) : act({ type: 'river-recipe', recipe: recipe.id }))}
              >
                {!ok && <Lock size={11} />} {recipe.name}
                {!ok && <small> · {noTarget ? 'no Eternal to seal' : 'not in the River'}</small>}
              </button>
            );
          })}
          <button type="button" className="ed-btn" disabled={off} onClick={() => act({ type: 'river-recipe', recipe: null })}>
            Claim nothing
          </button>
        </>
      );
    }
    default:
      return null;
  }
}

/* ---------------------------------------------------------------- cutscenes */

const EVENT_RANK: GameEvent['kind'][] = ['dragon', 'hands', 'attack', 'key', 'puzzle', 'wake', 'gk', 'star', 'jewel', 'task', 'river'];

/** The event that leads the cutscene when one play causes several. */
export function leadEvent(events: GameEvent[]): GameEvent {
  return [...events].sort((a, b) => EVENT_RANK.indexOf(a.kind) - EVENT_RANK.indexOf(b.kind))[0]!;
}

export const EVENT_BADGE: Record<GameEvent['kind'], string> = {
  dragon: 'DRAGON',
  hands: 'HANDS SHOWN',
  attack: 'ATTACK',
  key: 'KEY GAINED',
  puzzle: 'PUZZLE',
  wake: 'ETERNAL AWAKENED',
  gk: 'GATE KEEPER',
  star: 'STAR',
  jewel: 'JEWEL MADE',
  task: 'TASK DONE',
  river: 'RIVER SET',
};

export function eventImage(event: GameEvent, game: EternalState): string {
  switch (event.kind) {
    case 'wake':
      return ED_ASSETS.eternal(event.eternal!);
    case 'gk':
      return ED_ASSETS.gk(event.gk!);
    case 'attack':
      return ED_ASSETS.attack;
    case 'dragon':
      return ED_ASSETS.dragon;
    case 'key':
    case 'puzzle':
      return ED_ASSETS.tokens.key(PLAYER_COLORS[Math.max(0, (game.keys ?? 1) - 1)] ?? 'red');
    case 'star':
      return ED_ASSETS.tokens.star;
    case 'task':
      return ED_ASSETS.task(event.task!, game.players[event.seat ?? 0]?.color ?? 'red');
    case 'hands':
      return ED_CUTOUT_ASSETS.cardBackEternal;
    default:
      return ED_ASSETS.tokens.jewel;
  }
}

export function EventDetails({ events, lead }: { events: GameEvent[]; lead: GameEvent }) {
  const puzzle = events.find((event) => event.puzzle != null)?.puzzle;
  const hands = events.filter((event) => event.hands).pop()?.hands;
  const rest = events.filter((event) => event !== lead);
  if (puzzle == null && !hands && !rest.length) return null;
  return (
    <div className="ed-event-details">
      {puzzle != null && <PuzzleGrid puzzle={puzzle} big />}
      {hands?.map((hand) => (
        <div key={hand.name} className="ed-event-hand">
          <b>{hand.name}</b>
          <span>
            {hand.cards.map((card) => (
              <img key={card.id} src={cardImage(card)} alt={cardTitle(card)} title={cardTitle(card)} draggable={false} />
            ))}
            {!hand.cards.length && 'No cards'}
          </span>
        </div>
      ))}
      {rest.length > 0 && (
        <ul>
          {rest.map((event) => (
            <li key={event.id}>
              <b>{event.title}.</b> {event.text}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
