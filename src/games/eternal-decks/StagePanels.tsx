import React, { useState } from 'react';
import {
  cardImage,
  cardName,
  COLOR_HEX,
  COLOR_NAME,
  ED_ASSETS,
  ETERNAL_BY_ID,
  gkLabel,
  KEY_BONUSES,
  PLAYER_COLORS,
  PUZZLES,
  recipeById,
  RIVER_RECIPES,
  TASK_LABEL,
} from './data';
import { ED_CUTOUT_ASSETS } from './edCutoutAssets';
import { isFinisher, jewelTargets, keyStops, MAX_HP, revivedSlots, riverSets, stageOf, type RevivedSlot } from './engine';
import type { Action, Card, Color, EternalState, RiverRecipeId, TaskId } from './types';

/* ---------------------------------------------------------------- what the later stages add to the table */

const lower = (text: string) => text[0]!.toLowerCase() + text.slice(1);

export function PuzzleGrid({ puzzle, big }: { puzzle: number; big?: boolean }) {
  const shape = PUZZLES[puzzle]!;
  return (
    <div
      className={`ed-puzzle${big ? ' is-big' : ''}`}
      style={{ gridTemplateColumns: `repeat(${shape.rows[0]!.length}, 1fr)` }}
      role="img"
      aria-label={`Pattern ${shape.level}: ${shape.rows.map((row) => row.map((color) => (color ? COLOR_NAME[color] : 'anything')).join(', ')).join(' / ')}`}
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

const Block = ({ label, children, wide, more }: { label: string; children: React.ReactNode; wide?: boolean; /** Not on a phone: there the page with the goal has it. */ more?: boolean }) => (
  <div className="ed-stage-block" data-wide={wide || undefined} data-more={more || undefined}>
    <b>{label}</b>
    {children}
  </div>
);

function GateKeeper({ game }: { game: EternalState }) {
  const every = game.players.length === 2 ? 4 : game.players.length;
  const turns = every - ((game.gkTurns ?? 0) % every);
  const left = game.gkDeck!.length;
  return (
    <Block label="Gate Keeper">
      <div className="ed-gk-info" data-glide-spot="gk">
        <img src={ED_ASSETS.gatekeeper} alt="" draggable={false} />
        <span>
          <b>{turns === 1 ? 'Acts after this turn' : `Acts in ${turns} turns`}</b>
          <small>{left ? `${left} ${left === 1 ? 'card' : 'cards'} left, then you lose` : 'No card left: next time you lose'}</small>
        </span>
      </div>
    </Block>
  );
}

/** What somebody has to do in Stage E, for a page of its own. */
export interface TaskPage { task: TaskId; color: Color }

export const taskText = (game: EternalState, { task, color }: TaskPage): string =>
  task === 'start' ? `Hold a 1 to 5 in ${COLOR_NAME[color].toLowerCase()} when the ${game.mode === 'advanced' ? '4th' : '3rd or 4th'} Star is lit` : TASK_LABEL[task];

interface StageStripProps {
  game: EternalState;
  /** Who "you" are here. Nobody, when several people share this device. */
  viewer: number | null;
  /** Whose cards are on this screen. */
  seat: number | null;
  chip: (entry: RevivedSlot) => React.ReactNode;
  onTask: (page: TaskPage) => void;
  /** On a page of its own there is room for everything. */
  all?: boolean;
}

/** At first everybody knows only their own tasks. */
function Tasks({ game, viewer, seat, onTask }: Omit<StageStripProps, 'chip' | 'all'>) {
  const { players } = game;
  const plus = game.mode === 'advanced';
  const label = (i: number) => `${i === viewer ? 'Your' : `${players[i]!.name}’s`} tasks${plus ? ` (${players[(i - 1 + players.length) % players.length]!.name} does them)` : ''}`;
  const own = seat === null ? null : players[seat]!;
  return (
    <>
      {own && (
        <Block label={label(seat!)} wide>
          {own.tasks?.length ? (
            <div className="ed-task-list">
              {own.tasks.map((task, i) => (
                <button key={i} type="button" aria-label={taskText(game, { task, color: own.color })} onClick={() => onTask({ task, color: own.color })}>
                  <img src={ED_ASSETS.task(task, own.color)} alt="" draggable={false} /><span>{taskText(game, { task, color: own.color })}</span>
                </button>
              ))}
            </div>
          ) : <span className="ed-stage-note">All done</span>}
        </Block>
      )}
      <Block label="Two tasks for a Key">
        <div className="ed-key-tracks">
          {PLAYER_COLORS.map((color) => {
            const steps = game.keySteps?.[color] ?? 0;
            const owner = players.find((player) => player.color === color);
            return (
              <span key={color} role="img" aria-label={`${COLOR_NAME[color]} Key${owner ? ` of ${owner.name}` : ''}: ${steps} of 2`}>
                <img src={ED_ASSETS.tokens.key(color)} alt="" draggable={false} data-won={steps >= 2 || undefined} />
                {[1, 2].map((step) => <i key={step} data-on={steps >= step || undefined} />)}
              </span>
            );
          })}
        </div>
      </Block>
      {players.map((player, i) => i !== seat && (
        <Block key={player.id} label={label(i)} more>
          <div className="ed-task-row">
            {(player.tasks ?? []).map((task, t) =>
              game.stars.length >= 2 || game.solo || (plus && task === 'start') ? (
                <button key={t} type="button" className="ed-task-card" aria-label={taskText(game, { task, color: player.color })} onClick={() => onTask({ task, color: player.color })}>
                  <img src={ED_ASSETS.task(task, player.color)} alt="" draggable={false} />
                </button>
              ) : <img key={t} src={ED_ASSETS.taskBack} alt="Secret task" className="ed-task-back" draggable={false} />
            )}
            {!player.tasks?.length && <span className="ed-stage-note">All done</span>}
          </div>
        </Block>
      ))}
    </>
  );
}

export function StageStrip({ game, viewer, seat, chip, onTask, all }: StageStripProps) {
  const stage = stageOf(game);
  if (stage === 'A' || !game.stage) return null;
  const keys = game.keys ?? 0;
  const plus = game.mode === 'advanced';
  const ghost = game.ghost && revivedSlots(game).find((entry) => entry.ref === -1);

  return (
    <section className="ed-stage-strip" data-stage={stage} aria-label="This stage" data-testid="ed-stage-strip">
      {stage === 'B' && (
        <Block label="The newest ghost">
          {ghost ? chip(ghost) : <span className="ed-stage-note">Fill the top lane to wake one. Each one is a Key.</span>}
          {game.ghost && !game.ghost.jewel && <span className="ed-stage-note">A Jewel for it: {recipeById('ghost').shortRule.toLowerCase()}. When the next one wakes, its curse is back.</span>}
        </Block>
      )}

      {stage === 'C' && keys < 4 && (
        <Block label={plus ? 'Build both patterns, left and right' : 'Build one of these patterns'}>
          <div className="ed-puzzle-pair">
            <PuzzleGrid puzzle={game.puzzles![0][keys]!} />
            <PuzzleGrid puzzle={game.puzzles![1][keys]!} />
          </div>
        </Block>
      )}

      {stage === 'D' && (
        <Block label={`Gate Keeper: ${game.hp} of ${MAX_HP} left. Next Key at ${keyStops(game)[keys] ?? 0}`} wide>
          <div className="ed-hp" role="img" aria-label={`${game.hp} of ${MAX_HP} left. Next Key at ${keyStops(game)[keys] ?? 0}.`}>
            {Array.from({ length: MAX_HP + 1 }, (_, i) => MAX_HP - i).map((value) => {
              const stops = keyStops(game).flatMap((stop, i) => (stop === value && i >= keys ? [i] : []));
              return (
                <i key={value} data-now={value === game.hp || undefined} data-hit={value > (game.hp ?? 0) || undefined}>
                  {stops.length > 0 && <img src={ED_ASSETS.tokens.key(PLAYER_COLORS[stops[0]!]!)} alt="" draggable={false} />}
                  <span>{value % 5 === 0 || value === game.hp ? value : ''}</span>
                </i>
              );
            })}
          </div>
          {plus && keys < 4 && (
            <span className="ed-stage-note">
              Only {game.players.filter((_, i) => isFinisher(game, i)).map((player) => player.name).join(' or ')} can win the next Key
              {keys === 3 ? ', and only with an exact hit.' : '. Every point too much costs a card of the deck.'}
            </span>
          )}
        </Block>
      )}
      {game.gkDeck && <GateKeeper game={game} />}
      {stage === 'D' && <Block label="White Skulls" more><span className="ed-stage-note">{game.whiteSkulls} left. Each Star brings one.</span></Block>}
      {(stage === 'B' || stage === 'C') && (
        <Block label="Purple cards for Stars" more>
          <span className="ed-num-row">
            {(game.purpleStars ?? []).map((n) => <i key={n}>{n}</i>)}
            {!game.purpleStars?.length && <span className="ed-stage-note">None left</span>}
          </span>
        </Block>
      )}

      {stage === 'E' && <Tasks game={game} viewer={viewer} seat={seat} onTask={onTask} />}

      {stage === 'F' && (
        <>
          <Block label="Four ways to a Key">
            <ul className="ed-goal-list">
              {([
                ['hand', <><i>All 3 </i>Jewels<i> from the hand</i> ({3 - game.recipes.length} of 3)</>],
                ['river', <><i>The </i>River<i> set of five</i> 5s and 7s</>],
                ['discs', <>Cover <i>all 4 </i>discs ({Object.keys(game.discSpots ?? {}).length} of 4)</>],
                ['stars', <>Light <i>4 </i>Stars ({game.stars.length} of 4)</>],
              ] as const).map(([id, text]) => (
                <li key={id} data-done={game.keySources?.includes(id) || undefined}>
                  {text}
                  {id === 'discs' && (
                    <span className="ed-disc-spots">
                      {PLAYER_COLORS.map((color) => {
                        const by = game.discSpots?.[color];
                        return (
                          <img
                            key={color} src={by === 'gk' ? ED_ASSETS.tokens.disc.purple : ED_ASSETS.tokens.disc[color]} draggable={false} data-won={by != null || undefined}
                            alt={`${COLOR_NAME[color]}: ${by == null ? 'open' : by === 'gk' ? 'the Gate Keeper’s disc' : 'covered'}`}
                          />
                        );
                      })}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </Block>
          <Block label="Sets that a full River can give" more>
            <ul className="ed-goal-list">
              {RIVER_RECIPES.filter(({ id }) => game.riverRecipes?.includes(id)).map((recipe) => (
                <li key={recipe.id}><b>{{ jewel: 'A Jewel', key: 'A Key', star: 'A Star', disc: 'The Gate Keeper’s disc' }[recipe.gives]}:</b> {lower(recipe.rule)}</li>
              ))}
            </ul>
            {!game.riverRecipes?.length && <span className="ed-stage-note">All of them are used.</span>}
          </Block>
          {all && (
            <Block label={game.dragon ? 'The Dragon is awake' : 'The Dragon’s egg'}>
              <img className="ed-egg" src={game.dragon ? ED_ASSETS.dragon : ED_ASSETS.dragonEgg} alt="" draggable={false} />
              <span className="ed-stage-note">{game.dragon ? 'A full River can no longer lose the match.' : 'It hatches when the bottom lane is full for the 4th time.'}</span>
            </Block>
          )}
        </>
      )}
    </section>
  );
}

/* ---------------------------------------------------------------- open choices */

const purple = (n: number): Card => ({ id: `choice-${n}`, kind: 'number', suit: 'purple', n });

export function PickButton({ img, label, text, disabled, pressed, onClick }: {
  img?: string;
  label: string;
  text?: string;
  disabled?: boolean;
  pressed?: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className="ed-btn ed-pick" disabled={disabled} aria-pressed={pressed} data-testid="ed-pick" onClick={onClick}>
      {img && <img src={img} alt="" draggable={false} />}
      <span>{label}{text && <small>{text}</small>}</span>
    </button>
  );
}

/** Buttons for every choice that has no place on the table. The lanes, the Witch and the wake have their own. */
export function ChoiceBar({ game, act, me, riverPick, onRiverPick }: {
  game: EternalState;
  act: (action: Action) => void;
  me: number | null;
  riverPick: RiverRecipeId | null;
  onRiverPick: (recipe: RiverRecipeId | null) => void;
}) {
  const [taken, setTaken] = useState<string[]>([]);
  const pending = game.pending;
  if (!pending) return null;
  const whose = (seat: number) => (seat === me && !game.solo ? 'Your' : `${game.players[seat]!.name}’s`);
  switch (pending.kind) {
    case 'second':
      return pending.forced ? null : <button type="button" className="ed-btn" data-testid="ed-pass" onClick={() => act({ type: 'pass' })}>End the turn</button>;
    case 'place':
      return (
        <>
          <PickButton img={ED_ASSETS.eternal(pending.eternal)} label="To your own area" text="Its curse hits only you" onClick={() => act({ type: 'place', own: true })} />
          <PickButton img={ED_ASSETS.eternal(pending.eternal)} label="To the shared ones" text="Its curse hits everybody" onClick={() => act({ type: 'place', own: false })} />
        </>
      );
    case 'purple-star':
    case 'river-bonus':
    case 'kappa':
    case 'medusa':
      return (
        <>
          {pending.options.map((value) => (
            <PickButton
              key={value} img={value === 'rare' ? ED_ASSETS.riverRare : cardImage(purple(value))} label={value === 'rare' ? 'Wild Rare' : `Purple ${value}`}
              onClick={() => act({ type: 'pick', value })}
            />
          ))}
        </>
      );
    case 'kraken': {
      const cards = game.river.filter((card) => card.id !== 'key-rare');
      const chosen = taken.filter((id) => cards.some((card) => card.id === id));
      return (
        <>
          {cards.map((card) => (
            <PickButton
              key={card.id} img={cardImage(card)} label={cardName(card)} pressed={chosen.includes(card.id)}
              onClick={() => setTaken(chosen.includes(card.id) ? chosen.filter((id) => id !== card.id) : [...chosen, card.id].slice(-pending.count))}
            />
          ))}
          <button type="button" className="ed-btn is-go" disabled={chosen.length !== pending.count} onClick={() => act({ type: 'take', cardIds: chosen })}>
            {chosen.length === pending.count ? `Take ${pending.count === 1 ? 'it' : 'these two'}` : `${chosen.length} of ${pending.count} chosen`}
          </button>
        </>
      );
    }
    case 'mummy':
      return (
        <>
          {game.players.map((player, seat) => (
            <PickButton
              key={seat} img={ED_CUTOUT_ASSETS.cardBackEternal} label={`${whose(seat)} deck`} text={player.deck.length ? `${player.deck.length} left` : 'Empty'}
              disabled={!player.deck.length} onClick={() => act({ type: 'pick', value: seat })}
            />
          ))}
        </>
      );
    case 'key-bonus':
      return (
        <>
          {pending.options.map((id) => (
            <PickButton
              key={id} img={id === 'rare' ? ED_ASSETS.keyRare : id === 'hearts' ? ED_ASSETS.hearts : id === 'camp' ? ED_ASSETS.field('camp') : ED_ASSETS.riverRare}
              label={KEY_BONUSES[id].name} text={KEY_BONUSES[id].text} onClick={() => act({ type: 'pick', value: id })}
            />
          ))}
        </>
      );
    case 'gk-card': {
      const labels = pending.options.map((index) => gkLabel(game.gkHand![index]!));
      return (
        <>
          {pending.options.map((index, i) => {
            const same = labels.filter((label) => label === labels[i]).length;
            return labels.indexOf(labels[i]!) === i && (
              <PickButton key={index} img={ED_ASSETS.gk(game.gkHand![index]!)} label={labels[i]!} text={same > 1 ? `${same} of them` : undefined} onClick={() => act({ type: 'pick', value: index })} />
            );
          })}
        </>
      );
    }
    case 'gk-disc':
      return (
        <>
          {pending.options.map((color) => (
            <PickButton key={color} img={ED_ASSETS.tokens.disc[color]} label={`For ${COLOR_NAME[color].toLowerCase()}`} onClick={() => act({ type: 'pick', value: color })} />
          ))}
        </>
      );
    case 'task':
      return (
        <>
          {pending.options.map((task) => (
            <PickButton key={task} img={ED_ASSETS.task(task, game.players[pending.seat]!.color)} label={TASK_LABEL[task]} onClick={() => act({ type: 'pick', value: task })} />
          ))}
        </>
      );
    case 'river-recipe': {
      const ready = riverSets(game);
      const targets = jewelTargets(game, 'any3').length;
      return (
        <>
          {RIVER_RECIPES.filter((recipe) => ready.includes(recipe.id)).map((recipe) => (
            <PickButton
              key={recipe.id} label={{ jewel: 'Make a Jewel', key: 'Get a Key', star: 'Light a Star', disc: 'Take the Gate Keeper’s disc' }[recipe.gives]} text={recipe.rule}
              pressed={recipe.gives === 'jewel' ? riverPick === recipe.id : undefined} disabled={recipe.gives === 'jewel' && !targets}
              onClick={() => (recipe.gives === 'jewel' ? onRiverPick(recipe.id) : act({ type: 'river-recipe', recipe: recipe.id }))}
            />
          ))}
          <button type="button" className="ed-btn" onClick={() => act({ type: 'river-recipe', recipe: null })}>Let it wash away</button>
        </>
      );
    }
    default:
      return null;
  }
}

/** "Medusa", and for a chip or a button in the last stage whose area it is in. */
export const eternalName = (game: EternalState, { slot, owner }: RevivedSlot): string =>
  `${ETERNAL_BY_ID[slot.eternal].name}${owner === null ? '' : ` (${game.players[owner]!.name})`}`;
