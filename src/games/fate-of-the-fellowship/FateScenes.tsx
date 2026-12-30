import React, { useEffect, useRef, useState } from 'react';
import { CombatCutsceneModal } from '../../hub/CombatCutsceneShell';
import { RollingCustomDie } from '../../hub/RollingDie';
import { FOTF_ASSETS, getFactionMiniAsset } from './assets';
import { BATTLE_DIE_FACES, LOCATIONS, OBJECTIVES, SEARCH_DIE_FACES } from './data';
import { BATTLE_FACES, battleOutcome, SEARCH_FACES, searchOutcome, type Outcome } from './dice';
import { getNazgulCountInRegion, isSearchHarmless } from './engine';
import { andList, capital, dice, enemies, heroInText, placeInText, regionInText, symbolCount, troops, verb } from './tell';
import type { BattleRollReport, CharacterId, FateAction, FateGameState, LocationId, SearchRollReport, StoryEvent } from './types';

/** The dice that everybody looks at. */
export type Roll = { kind: 'battle'; report: BattleRollReport } | { kind: 'search'; report: SearchRollReport };

/** How often each die of this roll was thrown again. */
export const throwsOf = ({ report }: Roll): number[] => report.diceFaces.map((_, i) => report.rolls?.[i] ?? 0);

/** Names what lies on the table: another throw, a paid hit or the Ring make it something new. */
export const rollName = (roll: Roll): string =>
  [roll.report.id, throwsOf(roll).join('.'), roll.kind === 'battle' ? roll.report.valorBonusSpent : Number(roll.report.usedOneRing)].join('/');

/** One after the other, and slow enough to hope and to fear. */
const DIE_MS = 1150;
const NEXT_DIE_MS = 280;

const imagesOf = <F extends string>(faces: Record<F, { image: string }>) => Object.fromEntries(Object.entries<{ image: string }>(faces).map(([f, side]) => [f, side.image])) as Record<F, string>;
const SEARCH_IMAGES = imagesOf(SEARCH_FACES);
const BATTLE_IMAGES = imagesOf(BATTLE_FACES);

interface Told { outcomes: Outcome[]; /** Where the number of dice comes from. */ why: string; result: string; tone: Outcome['tone']; more: string[] }

function tellSearch(state: FateGameState, r: SearchRollReport, pending: { actor: string } | null): Told {
  const { hasHaven, shadowTroops } = state.locations[r.locationId];
  const nazgul = getNazgulCountInRegion(state, r.regionId);
  const harmless = isSearchHarmless(state, r) || Boolean(r.shielded);
  const seen = [...(shadowTroops ? [enemies(shadowTroops)] : []), ...(nazgul ? [`${nazgul} Nazgûl`] : []), ...(state.eyeRegion === r.regionId ? ['the Eye'] : [])];
  const outcomes = r.diceFaces.map((face) => searchOutcome(face, { haven: hasHaven, nazgul: nazgul > 0 && r.regionId !== 'mordor', harmless }));
  const samHelps = !state.characters['frodo-sam'].abilityUsedThisTurn;
  const canReroll = !r.usedOneRing && !harmless && outcomes.some((o) => o.tone === 'bad') && (samHelps || state.players[r.actorPlayerIndex].tokens.ring > 0);
  const canRing = !r.usedOneRing && !harmless && r.hopeLost >= 2 && state.hope > 1;
  const open = Boolean(pending && (canReroll || canRing));
  const maybe = open ? `${pending!.actor} may still ${canReroll && canRing ? 'roll again or put on the Ring' : canReroll ? 'roll again' : 'put on the Ring'}.` : null;
  return {
    outcomes,
    why: `${dice(r.diceCount)} for ${andList(seen)}${r.cloaksSpent ? `. ${symbolCount('cloak', r.cloaksSpent)} took ${r.cloaksSpent} away` : ''}.`,
    result: r.usedOneRing ? 'Frodo wears the Ring. Nobody can find him.' : harmless ? 'They are protected. Nothing happens.'
      : open ? (r.hopeLost ? `If they keep this: ${r.hopeLost} Hope lost.` : 'Nobody found them yet.')
      : r.hopeLost ? `The Eye found them: ${r.hopeLost} Hope lost.` : 'Nobody found them.',
    tone: harmless || !r.hopeLost ? 'good' : 'bad',
    more: [...(r.nazgulRecalled ? ['A Nazgûl flies away toward Mordor.'] : []), ...(maybe ? [maybe] : [])],
  };
}

function tellBattle(state: FateGameState, b: BattleRollReport, pending: { actor: string } | null): Told {
  const count = (...faces: string[]) => b.diceFaces.filter((f) => faces.includes(f)).length;
  const lostTo = b.inHaven ? 0 : count('overrun');
  const fell = [...(b.shadowRemoved ? [enemies(b.shadowRemoved)] : []), ...(b.friendlyRemoved ? [`${b.friendlyRemoved} of our troops`] : [])];
  const saves = (b.characterId === 'gimli' && lostTo > 0) || (b.characterId === 'faramir' && !b.nazgulPresent && lostTo > 0)
    || (b.characterId === 'boromir' && LOCATIONS[b.locationId].region === 'gondor' && lostTo + count('exchange') + (b.nazgulPresent ? count('nazgul') : 0) > 0);
  const outcomes = b.diceFaces.map((face) => battleOutcome(face, b));
  const tokens = state.players[b.actorPlayerIndex].tokens;
  const canReroll = tokens.ring > 0 && outcomes.some((o) => o.tone === 'bad' || o.tone === 'mixed');
  const canValor = tokens.valor > 0 && b.shadowRemoved < b.shadowBefore;
  const open = Boolean(pending && (canReroll || canValor));
  const maybe = open ? `${pending!.actor} may still ${canReroll && canValor ? 'roll again or pay Valor' : canReroll ? 'roll again' : 'pay Valor'}.` : null;
  const finalResult = fell.length ? `${capital(andList(fell))} ${b.shadowRemoved + b.friendlyRemoved === 1 ? 'falls' : 'fall'}.` : 'Nobody falls.';
  return {
    outcomes,
    why: `${dice(b.diceCount)} for ${troops(b.diceCount)} of ours.`,
    result: open ? `If they keep this: ${finalResult.charAt(0).toLowerCase()}${finalResult.slice(1)}` : finalResult,
    tone: b.shadowRemoved > b.friendlyRemoved ? 'good' : b.shadowRemoved === b.friendlyRemoved ? (b.shadowRemoved ? 'mixed' : 'none') : 'bad',
    more: [
      ...(b.characterId === 'aragorn' && count('rout', 'exchange') ? ['Aragorn beats 1 enemy more.'] : []),
      ...(saves ? [`${heroInText(b.characterId)} saves 1 of our troops.`] : []),
      ...(b.valorBonusSpent ? [`${symbolCount('valor', b.valorBonusSpent)} paid for ${b.valorBonusSpent === 1 ? 'one more hit' : `${b.valorBonusSpent} more hits`}.`] : []),
      ...(b.nazgulPushed ? ['Éowyn drives a Nazgûl back to Mordor.'] : []),
      ...(maybe ? [maybe] : []),
    ],
  };
}

/** One die. What was already seen when it came on the table lies still, only a new throw turns. */
function Die<F extends string>({ face, faces, images, throws, landed, delay, onLanded }: { face: F; faces: readonly F[]; images: Record<F, string>; throws: number; landed: number; delay: number; onLanded: () => void }) {
  const [seen] = useState(landed);
  return <RollingCustomDie value={face} allFaces={faces} faceImages={images} rollKey={seen >= throws ? null : throws} durationMs={DIE_MS} delayMs={throws === 0 ? delay : 0} size={58} onRollEnd={onLanded} />;
}

/** Everybody who stands in the battle, and who falls once the dice have come to rest. */
const Ranks: React.FC<{ b: BattleRollReport; look: string; told: boolean }> = ({ b, look, told }) => (
  <div className="fotf-ranks">
    {([['Ours', b.friendlyBefore, b.friendlyRemoved, look], ['Enemies', b.shadowBefore, b.shadowRemoved, FOTF_ASSETS.minis.shadow]] as const).map(([side, n, fallen, image]) => (
      <div key={side}>
        <b>{side}: {told ? n - fallen : n}</b>
        <span>{Array.from({ length: Math.min(n, 9) }, (_, i) => <img key={i} src={image} alt="" data-fallen={(told && i >= Math.min(n, 9) - fallen) || undefined} />)}</span>
      </div>
    ))}
  </div>
);

export const DiceScene: React.FC<{
  state: FateGameState;
  roll: Roll;
  /** This device decides what becomes of them. */
  mine: boolean;
  /** The prompt is still open on the actor's device. */
  live?: boolean;
  actor: string;
  /** Up to which throw this device has seen each die come to rest. -1 is never. */
  landed: readonly number[];
  onLanded: (throws: number[]) => void;
  peeking: boolean;
  onPeek: () => void;
  onAct: (action: FateAction) => void;
  onClose: () => void;
  onOff: () => void;
}> = ({ state, roll, mine, live = false, actor, landed, onLanded, peeking, onPeek, onAct, onClose, onOff }) => {
  const { report } = roll;
  const throws = throwsOf(roll);
  const [down, setDown] = useState(landed);
  const told = throws.every((n, i) => (down[i] ?? -1) >= n);
  const key = throws.join();
  useEffect(() => { if (told) onLanded(throws); }, [told, key]);
  const go = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (told && mine && !peeking) go.current?.focus({ preventScroll: true }); }, [told, mine, peeking]);

  const { tokens } = state.players[report.actorPlayerIndex];
  const place = placeInText(report.locationId);
  const pending = !mine && live ? { actor } : null;
  const { outcomes, why, result, tone, more } = roll.kind === 'search' ? tellSearch(state, roll.report, pending) : tellBattle(state, roll.report, pending);
  const search = roll.kind === 'search' ? roll.report : null;
  const battle = roll.kind === 'battle' ? roll.report : null;
  const samHelps = search !== null && !state.characters['frodo-sam'].abilityUsedThisTurn;
  const again = (i: number, useSamAid?: boolean): FateAction => (search ? { type: 'SEARCH_REROLL', dieIndex: i, useSamAid } : { type: 'BATTLE_REROLL', dieIndex: i });
  const accept = search?.hopeLost ? `Take it: ${search.hopeLost} Hope lost` : 'Go on';
  const confirm = () => onAct({ type: search ? 'SEARCH_CONFIRM' : 'BATTLE_CONFIRM' });

  return (
    <CombatCutsceneModal
      className={`fotf-scene${mine ? ' is-mine' : ''}`} accentColor={search ? '#ef4444' : '#f59e0b'} rolling={!told} stay={mine}
      kicker={search ? `Search at ${place}` : mine ? `Battle at ${place}` : `${actor}’s battle at ${place}`}
      title={battle ? `${heroInText(battle.characterId)} ${verb(battle.characterId, 'attacks', 'attack')}` : mine ? 'Will they find Frodo and Sam?' : `${actor} rolls for Frodo and Sam`}
      peekBoard={peeking} onTogglePeek={onPeek} returnLabel="Back to the dice"
      // Closing it is not a decision: whoever has to decide only looks at the map.
      onClose={!mine ? onClose : peeking ? confirm : onPeek} continueLabel={mine ? accept : 'Go on'}
      onDisableCutscenes={onOff}
    >
      <div className="fotf-dice" style={{ '--per-row': Math.min(4, throws.length) } as React.CSSProperties}>
        {report.diceFaces.map((_, i) => {
          const still = (down[i] ?? -1) >= throws[i];
          const bad = outcomes[i].tone === 'bad' || outcomes[i].tone === 'mixed';
          const common = {
            throws: throws[i], landed: down[i] ?? -1, delay: 350 + i * NEXT_DIE_MS,
            onLanded: () => setDown((now) => throws.map((n, j) => (j === i ? n : now[j] ?? -1))),
          };
          return (
            <div key={i} data-tone={still ? outcomes[i].tone : undefined}>
              {search ? <Die {...common} face={search.diceFaces[i]} faces={SEARCH_DIE_FACES} images={SEARCH_IMAGES} />
                : <Die {...common} face={battle!.diceFaces[i]} faces={BATTLE_DIE_FACES} images={BATTLE_IMAGES} />}
              <b>{still ? outcomes[i].text : ''}</b>
              {mine && told && bad && samHelps && <button type="button" onClick={() => onAct(again(i, true))}>Roll again with Sam</button>}
              {mine && told && bad && tokens.ring > 0 && <button type="button" onClick={() => onAct(again(i))}>Roll again for 1 Ring</button>}
            </div>
          );
        })}
      </div>
      {battle && <Ranks b={battle} look={getFactionMiniAsset(state.locations[battle.locationId].friendlyFaction)} told={told} />}
      <div className="fotf-result" data-tone={told ? tone : undefined} role="status">
        <strong>{told ? result : 'The dice roll …'}</strong>
        <span>{told && more.length ? more.join(' ') : why}{told && mine && outcomes.some((o) => o.tone === 'bad' || o.tone === 'mixed') && (samHelps || tokens.ring > 0) && ' You can roll a bad die again.'}</span>
      </div>
      {mine && (
        <div className="fotf-scene-go">
          {search && !search.usedOneRing && search.hopeLost >= 2 && state.hope > 1 && (
            <button type="button" className="fotf-btn" disabled={!told} onClick={() => onAct({ type: 'SEARCH_USE_RING' })}>Frodo puts on the Ring: only 1 Hope lost</button>
          )}
          {battle && tokens.valor > 0 && battle.shadowRemoved < battle.shadowBefore && (
            <button type="button" className="fotf-btn" disabled={!told} onClick={() => onAct({ type: 'BATTLE_SPEND_VALOR' })}>Pay {tokens.valor === 1 ? 'your last Valor' : `1 of ${tokens.valor} Valor`} for one more hit</button>
          )}
          <button ref={go} type="button" className="fotf-btn is-go" disabled={!told} onClick={confirm}>{told ? accept : 'Rolling …'}</button>
        </div>
      )}
    </CombatCutsceneModal>
  );
};

type BigNews = Extract<StoryEvent, { kind: 'darken' | 'fallen' | 'freed' | 'quest' }>;
interface SceneWords { kicker: string; title: string; image: string; portrait?: CharacterId; good: boolean; lines: [image: string | null, text: string][] }

const { minis, tokens: tokenArt } = FOTF_ASSETS;

/** What has happened, what it costs or brings, and what is different from now on. */
export function newsWords(news: BigNews, nameOf: (seat: number) => string): SceneWords {
  const { hope } = news.after;
  const placeName = (id: LocationId) => capital(placeInText(id));
  switch (news.kind) {
    case 'darken': return {
      kicker: 'The Shadow grows', title: 'The Skies Darken', image: minis.eye, good: false,
      lines: [
        [minis.nazgul, `The Eye and a Nazgûl go to ${regionInText(news.region)}.`],
        ...(news.count ? [[minis.shadow, `${news.count} new enemies come to ${placeInText(news.place)}.`] as [string, string]] : []),
        ...(news.found ? [[minis.oneRing, news.shielded ? 'Frodo and Sam are there, but they are protected.' : `Frodo and Sam are there: 1 Hope lost.`] as [string, string]] : []),
        ...(news.hopeLost > (news.found && !news.shielded ? 1 : 0) ? [[minis.hopeStar, 'No enemy piece was left to place: 1 Hope lost.'] as [string, string]] : []),
        [FOTF_ASSETS.cardBack, `${news.more ? 'From now on' : 'Still'} ${news.cards} Shadow cards after every turn. Those that were used come back on top: the same places are in danger again.`],
      ],
    };
    case 'fallen': return {
      kicker: 'A Haven is lost', title: `${placeName(news.place)} has fallen`, image: minis.stronghold, good: false,
      lines: [
        [minis.shadow, 'Enemies are there, and none of our troops were left.'],
        [minis.hopeStar, `2 Hope lost. ${hope} ${hope === 1 ? 'is' : 'are'} left.`],
        [minis.stronghold, 'It is an enemy stronghold now. Beat the enemies there, and a hero can free it again.'],
      ],
    };
    case 'freed': return {
      kicker: 'A place is free', title: `${placeName(news.place)} is free!`, image: minis.haven, portrait: news.hero, good: true,
      lines: [
        [null, `${heroInText(news.hero)} freed it, led by ${nameOf(news.seat)}.`],
        [minis.haven, 'It is a Haven now. Heroes can collect symbols and call troops there.'],
        ...(news.hope ? [[minis.hopeStar, `1 Hope won. You have ${hope} now.`] as [string, string]] : []),
      ],
    };
    case 'quest': return {
      kicker: 'A quest is done', title: OBJECTIVES[news.quest].title, image: minis.hopeStar, portrait: news.hero, good: true,
      lines: [
        [null, `${heroInText(news.hero)} did it, led by ${nameOf(news.seat)}.`],
        [minis.hopeStar, news.hope ? `${news.hope} Hope won. You have ${hope} now.` : `Hope is full: ${hope}.`],
        ...(news.token ? [[tokenArt[news.token], `${symbolCount(news.token, 1)} for ${nameOf(news.seat)}.`] as [string, string]] : []),
        [minis.oneRing, news.left ? `${news.left} more ${news.left === 1 ? 'quest' : 'quests'}, then Mount Doom.` : 'All quests are done. Now bring Frodo and Sam to Mount Doom!'],
      ],
    };
  }
}

export const NewsScene: React.FC<{
  news: BigNews; nameOf: (seat: number) => string;
  /** The person on turn closes it, and the table waits for that. */
  stay: boolean;
  peeking: boolean; onPeek: () => void; onClose: () => void; onOff: () => void;
}> = ({ news, nameOf, stay, peeking, onPeek, onClose, onOff }) => {
  const { kicker, title, image, portrait, good, lines } = newsWords(news, nameOf);
  return (
    <CombatCutsceneModal
      className="fotf-scene" kicker={kicker} title={title} accentColor={good ? '#fbbf24' : '#ef4444'} stay={stay} peekBoard={peeking} onTogglePeek={onPeek} returnLabel="Back to the news"
      continueLabel="Go on" onClose={onClose} onDisableCutscenes={onOff}
    >
      <div className="fotf-news" data-good={good || undefined}>
        <div>{portrait && <img src={FOTF_ASSETS.portraits[portrait]} alt="" />}<img src={image} alt="" /></div>
        <ul className="fotf-legend">{lines.map(([icon, text], i) => <li key={i} style={{ '--nth': i } as React.CSSProperties}>{icon && <img src={icon} alt="" />}<span>{text}</span></li>)}</ul>
      </div>
    </CombatCutsceneModal>
  );
};

export const isBigNews = (event: StoryEvent | null): event is BigNews => event !== null && ['darken', 'fallen', 'freed', 'quest'].includes(event.kind);
