import React, { useEffect, useState } from 'react';
import { Crown, Hand, Info, ShoppingBag, Sparkles, Star, X } from 'lucide-react';
import { AskFirst, TurnLine } from '../../../hub/tableCoach';
import { listNames } from '../../../hub/words';
import { allyChipArt, CASTLE_TOWER_ART, FACTION_FIG_ART, POISON_CUP_ART, QUEST_BACK_ART, SHIELD_ART, WONDER_ART } from '../assets';
import { ALLY_NAME, ALLY_RULE, count, FACTION_COLOR, FORGE_SPACES, questById, rewardsText, UNLOCKS, wonderById, wonderText } from '../data';
import { actorSeat, bagCounts, canVisitHead, forgeChipOptions, forgeTracksOpen, hazardCost, pastHead, unitsInRegion } from '../engine';
import { chipText, cupsAhead, turnText, valueOf, type View } from '../tell';
import type { Action, Player, TrackId, WonderState } from '../types';
import type { HelpTarget } from '../WonderlandHelpCard';
import { ChipToken, Pawn } from '../WonderlandVisuals';

const capital = (text: string): string => text[0].toUpperCase() + text.slice(1);

/** How many supporters go to the next region: all of them, unless the player says something else. */
export const howMany = (wanted: number, left: number): number => Math.max(1, Math.min(wanted, left));
export const ALL_OF_THEM = 99;

const Choice: React.FC<{ go?: boolean; image?: string; icon?: React.ReactNode; text: React.ReactNode; small?: React.ReactNode; disabled?: boolean; color?: string; hotkey?: string; onClick: () => void }> = ({
  go, image, icon, text, small, disabled, color, hotkey, onClick,
}) => (
  <button type="button" className={go ? 'ww-go' : 'ww-btn'} disabled={disabled} data-key={hotkey} style={color ? { '--fc': color } as React.CSSProperties : undefined} onClick={onClick}>
    {image ? <img src={image} alt="" /> : icon}
    <span>{text}{small && <small>{small}</small>}</span>
  </button>
);

/** The questions of a tea party that are answered with a button. The others are answered on the table. */
const TeaQuestion: React.FC<{ view: View; act: (action: Action) => void; onPick: (place: number | 'head' | null) => void; onHelp: (target: HelpTarget) => void }> = ({ view: { game, picked }, act, onPick, onHelp }) => {
  const player = game.players[game.active];
  const ahead = cupsAhead(game).length > 0;
  const toHead = (go: boolean) => <Choice go={go} icon={<Crown />} text="Go to the Head of the table" onClick={() => { onPick(null); act({ type: 'head' }); }} />;
  if (picked === null) {
    const fills = player.faction === 'hatter' && !player.hatterRefilled && !player.hatterFree;
    if (!canVisitHead(game) && !fills) return null;
    return (
      <>
        {fills && <Choice go={!ahead} icon={<Sparkles />} text="Fill the table again" small="once a round, then take any cup" onClick={() => act({ type: 'hatter' })} />}
        {canVisitHead(game) && <Choice go={!ahead && !fills} icon={<Crown />} text="Head of the table" small="new cups, but roll for shards" onClick={() => onPick('head')} />}
      </>
    );
  }
  const other = <Choice icon={<X />} text={picked === 'head' ? 'Not now' : 'Another cup'} onClick={() => onPick(null)} />;
  if (picked === 'head' || pastHead(game, player, picked)) return <>{toHead(true)}{other}</>;
  const { card } = game.plates[picked];
  if (!card) return null;
  const take = (more: { half?: 0 | 1; corrupt?: boolean }) => { onPick(null); act({ type: 'take', plate: picked, ...more }); };
  return (
    <>
      {card.choice ? card.choice.map((half, i) => <Choice key={i} go text={`Take ${rewardsText(half).replace('supporter', 'more supporter')}`} onClick={() => take({ half: i as 0 | 1 })} />)
        : card.corrupt ? (
          <>
            <Choice go text={`With ${rewardsText(card.corrupt)}`} small="and roll for shards" onClick={() => take({ corrupt: true })} />
            <Choice go text={`Only ${rewardsText(card.fixed)}`} onClick={() => take({ corrupt: false })} />
          </>
        ) : <Choice go text="Take this cup" onClick={() => take({})} />}
      {other}
      <button type="button" className="ww-btn is-icon" onClick={() => onHelp({ kind: 'cup', plate: picked })} aria-label="What is in this cup?"><Info /></button>
    </>
  );
};

const TRACKS: Record<TrackId, { icon: React.ReactNode; text: (player: Player) => string }> = {
  leader: { icon: <Crown />, text: (player) => (player.leaderStrength >= 6 ? 'Your leader is as strong as can be: 1 shard less' : `Your leader has strength ${player.leaderStrength + 1} instead of ${player.leaderStrength}`) },
  supporters: { icon: <Pawn />, text: () => '2 more supporters to place later' },
  castle: { icon: <img src={CASTLE_TOWER_ART} alt="" />, text: (player) => `Your castles count ${Math.min(6, player.castleValue + 1)} instead of ${player.castleValue}` },
};

/** First which chip leaves the bag, and then what for. */
const ForgeQuestion: React.FC<{ game: WonderState; player: Player; act: (action: Action) => void }> = ({ game, player, act }) => {
  const [chipId, setChipId] = useState<string | null>(null);
  const chip = forgeChipOptions(game).find(({ id }) => id === chipId);
  if (!chip) {
    return (
      <>
        <div className="ww-forge" role="group" aria-label="Which chip?">
          {forgeChipOptions(game).map((option) => <ChipToken key={option.id} chip={{ ...option, counted: undefined }} faction={player.faction} onClick={() => setChipId(option.id)} />)}
        </div>
        <Choice text="No, keep my chips" onClick={() => act({ type: 'forge-skip' })} />
      </>
    );
  }
  const forge = (track: TrackId | 'star') => act({ type: 'forge', chipId: chip.id, track });
  return (
    <>
      <p className="ww-ask-note">
        <ChipToken chip={{ ...chip, counted: undefined }} faction={player.faction} small />
        <span>{chipText(chip)}. It leaves your bag.{chip.ally === 'rose' ? ' A rose brings 2 more points.' : ''}{player.unlocks.includes('vault') ? ' Keen forge brings 1 more point.' : ''} What do you want for it?</span>
      </p>
      {!player.starUsed && <Choice go icon={<Star />} text="4 points now" small="only once in the game" onClick={() => forge('star')} />}
      {forgeTracksOpen(game, player.id).map((track) => (
        <Choice key={track} go icon={TRACKS[track].icon} text={TRACKS[track].text(player)} small={player.tracks[track].length === 2 ? 'and a relic chip, strength 2' : undefined} onClick={() => forge(track)} />
      ))}
      <Choice icon={<X />} text="Go back" onClick={() => setChipId(null)} />
    </>
  );
};

const WarQuestion: React.FC<{ view: View; act: (action: Action) => void }> = ({ view: { game }, act }) => {
  const { pending, battle, players } = game;
  const [askStop, setAskStop] = useState(false);
  if (!battle) return null;
  if (game.phase === 'wager' && !pending) {
    return (
      <>
        {battle.participants.map((seat) => (
          <Choice key={seat} image={FACTION_FIG_ART[players[seat].faction]} color={FACTION_COLOR[players[seat].faction]} text={players[seat].name} small={`starts with ${battle.strength[seat] ?? 0}`} onClick={() => act({ type: 'wager', pick: seat })} />
        ))}
        <Choice text="No bet" onClick={() => act({ type: 'wager', pick: null })} />
      </>
    );
  }
  const player = players[pending?.seat ?? battle.pulse ?? 0];
  const strength = battle.strength[player.id] ?? 0;
  if (pending?.kind === 'shield') {
    const cost = hazardCost(player, pending.chip);
    const out = cost >= unitsInRegion(player, battle.region);
    return (
      <>
        <Choice go image={SHIELD_ART.ready} text="Block it with the shield" small="the chip goes back into your bag" onClick={() => act({ type: 'shield', use: true })} />
        <Choice text={out ? 'Take it, and be out' : `Take it: lose ${count(cost, 'unit')}`} onClick={() => act({ type: 'shield', use: false })} />
      </>
    );
  }
  if (pending?.kind === 'soldier') {
    const once = pending.chip.strength * (pending.armed ? 2 : 1);
    const used = player.exhausted[player.exhausted.length - 1];
    return (
      <>
        <Choice go text={`Count it double: +${2 * once}`} onClick={() => act({ type: 'soldier', mode: 'double' })} />
        <Choice disabled={!used} text={`Count it once: +${once}`} small={used ? `and put back a used chip: ${chipText(used)}` : 'and a used chip comes back, but you have none yet'} onClick={() => act({ type: 'soldier', mode: 'return' })} />
      </>
    );
  }
  if (pending?.kind === 'award') {
    return (
      <>
        <Choice go icon={<Crown />} text={`Take ${count(valueOf(game), 'point')} now`} onClick={() => act({ type: 'award', choice: 'vp' })} />
        {pending.options.includes('castle') && <Choice go image={CASTLE_TOWER_ART} text="Build a castle" small={`${count(player.castleValue, 'point')} at the end, +2 strength here`} onClick={() => act({ type: 'award', choice: 'castle' })} />}
      </>
    );
  }
  if (pending?.kind === 'forge') return <ForgeQuestion key={`${pending.seat} ${game.forgeQueue.length}`} game={game} player={player} act={act} />;
  if (pending || game.phase !== 'battle') return null;
  if (!player.bag.length) return <Choice go hotkey="h" icon={<Hand />} text={`Stop at ${strength}`} onClick={() => act({ type: 'halt' })} />;
  const { total, madness, poison } = bagCounts(player);
  const bad = [madness && `${madness} Madness`, poison && `${poison} Poison`].filter(Boolean).join(', ');
  const ahead = battle.participants.filter((seat) => !battle.busted.includes(seat) && (battle.strength[seat] ?? 0) > strength);
  const stop = () => { setAskStop(false); act({ type: 'halt' }); };
  return (
    <>
      <Choice go hotkey="d" icon={<ShoppingBag />} text="Draw a chip" small={`${total} left${bad ? `, ${bad}` : ', no Madness'}`} onClick={() => act({ type: 'draw' })} />
      <Choice hotkey="h" icon={<Hand />} text={`Stop at ${strength}`} small={FORGE_SPACES.includes(strength) && player.active.length ? 'gold space: forge a chip' : undefined} onClick={() => (ahead.length ? setAskStop(true) : stop())} />
      {askStop && (
        <AskFirst title={`Stop at ${strength}?`} yes="Stop" no="Go back" theme="wonderland" onYes={stop} onNo={() => setAskStop(false)}>
          {listNames(ahead.map((seat) => players[seat].name))} {ahead.length > 1 ? 'have' : 'has'} more, and you cannot draw again in this battle.
        </AskFirst>
      )}
    </>
  );
};

/** Cards to choose from. */
const CardQuestion: React.FC<{ view: View; act: (action: Action) => void; onHelp: (target: HelpTarget) => void }> = ({ view: { game }, act, onHelp }) => {
  const { pending, players } = game;
  if (pending?.kind === 'wonder') {
    return (
      <div className="ww-cards">
        {game.market.map((raw) => {
          const wonder = wonderById(raw.id) ?? raw;
          return (
            <div key={wonder.id} className="ww-card">
              <button type="button" className="ww-card-pick" onClick={() => act({ type: 'wonder', id: wonder.id })}>
                <span className="ww-portrait"><img src={WONDER_ART[wonder.id]} alt="" /></span>
                <span><strong>{wonder.name}</strong><small>{wonder.kind === 'figure' ? `Strength ${wonder.strength}. ` : ''}{wonder.blurb}</small></span>
              </button>
              <button type="button" className="ww-card-info" onClick={() => onHelp({ kind: 'wonder', id: wonder.id })} aria-label={`About ${wonderText(wonder.id)}`}><Info size={18} /></button>
            </div>
          );
        })}
      </div>
    );
  }
  if (pending?.kind === 'quest') {
    return (
      <div className="ww-cards">
        {pending.options.map((id) => {
          const quest = questById(id);
          return quest && (
            <div key={id} className="ww-card">
              <button type="button" className="ww-card-pick" onClick={() => act({ type: 'quest', id })}>
                <img src={QUEST_BACK_ART} alt="" />
                <span><strong>{quest.title}</strong><small><b>In a battle:</b> {quest.feat}</small><small><b>At the end:</b> {quest.objective}</small></span>
              </button>
            </div>
          );
        })}
      </div>
    );
  }
  if (pending?.kind === 'unlock') {
    return <>{UNLOCKS.filter(({ id }) => !players[pending.seat].unlocks.includes(id)).map(({ id, name, detail }) => <Choice key={id} icon={<Sparkles />} text={name} small={capital(detail)} onClick={() => act({ type: 'unlock', id })} />)}</>;
  }
  if (pending?.kind === 'ally') {
    return <>{pending.options.map((ally) => <Choice key={ally} image={allyChipArt(ally, pending.tier)} text={`${capital(pending.tier)} ${ALLY_NAME[ally].toLowerCase()}`} small={ALLY_RULE[ally]} onClick={() => act({ type: 'ally', ally })} />)}</>;
  }
  if (pending?.kind === 'cheshire') {
    return (
      <>
        {players.filter(({ id }) => id !== pending.seat).map(({ id, name, faction }) => <Choice key={id} image={FACTION_FIG_ART[faction]} color={FACTION_COLOR[faction]} text={`One for ${name}`} onClick={() => act({ type: 'cheshire', target: id })} />)}
        <Choice text="Keep them all" onClick={() => act({ type: 'cheshire', target: null })} />
      </>
    );
  }
  return null;
};

/** The chip that was drawn is seen before anybody can answer, or draw the next one by accident. */
const SEE_CHIP_MS = 1000;

/** What is happening, and the answer of this player. */
export const Dock: React.FC<{
  view: View;
  /** Instead of the question: something is still moving. */
  busy: string | null;
  news: readonly string[] | string | null;
  wanted: number;
  onWanted: (n: number) => void;
  act: (action: Action) => void;
  onPick: (place: number | 'head' | null) => void;
  onHelp: (target: HelpTarget) => void;
  children?: React.ReactNode;
}> = ({ view, busy, news, wanted, onWanted, act, onPick, onHelp, children }) => {
  const { game, mine, picked } = view;
  const { pending, battle, phase } = game;
  const fights = phase === 'battle';
  const step = fights ? `${battle?.draws} ${battle?.pulse} ${pending?.kind}` : '';
  const [seen, setSeen] = useState(step);
  useEffect(() => {
    if (seen === step) return;
    const timer = window.setTimeout(() => setSeen(step), SEE_CHIP_MS);
    return () => window.clearTimeout(timer);
  }, [seen, step]);
  const asks = mine && busy === null;
  const soon = fights && seen !== step;
  const actor = game.players[actorSeat(game) ?? game.active];
  return (
    <section className="ww-dock" data-mine={asks || undefined} style={{ '--fc': FACTION_COLOR[actor.faction] } as React.CSSProperties}>
      <TurnLine theme="wonderland" className="ww-line" mine={asks} last={news}>{busy ?? turnText(view)}</TurnLine>
      {asks && (
        <div className="ww-ask" inert={soon} data-soon={soon || undefined}>
          {pending?.kind === 'supporters' && pending.split && pending.left > 1 && (
            <div className="ww-stepper" role="group" aria-label="How many supporters">
              <button type="button" aria-label="One fewer" disabled={howMany(wanted, pending.left) <= 1} onClick={() => onWanted(howMany(wanted, pending.left) - 1)}>−</button>
              <b><Pawn /> {howMany(wanted, pending.left)}</b>
              <button type="button" aria-label="One more" disabled={howMany(wanted, pending.left) >= pending.left} onClick={() => onWanted(howMany(wanted, pending.left) + 1)}>+</button>
              <span>of {pending.left} for the next region</span>
            </div>
          )}
          {phase === 'tea' && !pending && <TeaQuestion view={view} act={act} onPick={onPick} onHelp={onHelp} />}
          {pending?.kind === 'poison' && typeof picked === 'number' && (
            <>
              <Choice go image={POISON_CUP_ART} text="Poison this cup" onClick={() => { onPick(null); act({ type: 'poison', plate: picked }); }} />
              <Choice icon={<X />} text="Another cup" onClick={() => onPick(null)} />
            </>
          )}
          <WarQuestion key={step} view={view} act={act} />
          <CardQuestion view={view} act={act} onHelp={onHelp} />
        </div>
      )}
      {children}
    </section>
  );
};
