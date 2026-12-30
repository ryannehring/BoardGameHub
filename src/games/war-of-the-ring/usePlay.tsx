import React, { useMemo, useState } from 'react';
import { Check, Lock, MapPin, X } from 'lucide-react';
import { listNames } from '../../hub/words';
import { EVENT_CARD_BY_ID } from './cardsData';
import { COMPANIONS, MINIONS, REGIONS, REGION_BY_ID } from './mapData';
import { ringPlaces, SIDE_NAME } from './story';
import type { ActionDie, ActionDieFace, ArmyStack, CompanionId, MinionId, NationId, Side, WotrState } from './types';
import {
  FACE_NAME, FP_NATIONS, FREE, SHADOW_NATIONS, actionAdvancePolitics, actionAttack, actionDrawEventCard, actionHideFellowship, actionMoveArmy,
  actionMoveCharacters, actionMoveFellowship, actionMusterUnits, actionPlayEventCard, actionRemoveTableCard, actionSeparateCompanion, actionSummonCharacter,
  actionVoiceOfSaruman, answerChoice, attackParty, attackTargets, canAttackWith, canDeclare, canHideWith, canMarch, canMoveArmyBetween, canPassActionTurn,
  canPlayEventCardWithDie, canRestAgain, canSummonCharacter, capital, cardQuestion, changeFellowshipGuide, characterName, companionMoveLimit, confirmHuntAllocation, count,
  declareFellowship, describeArmy, dieFitsCard, distancesFrom, endFellowshipPhase, endFreeCard, endMarch, enterMordor, fellowshipWays, foundPlaces, gateInReach,
  getArmyUnitCount, getDiceCountForSide, getEligibleGuides, getEventCardPlayability, getHuntAllocationBounds, getMusterTargetsForNation, getShadowEyesInHuntBox,
  getUnusedDice, isArmyDie, isHaven, layDieAside, nationName, otherSide, passActionTurn, placeFoundFellowship, placeName, politicsProblem, removals, searchOdds,
  separationTargets, strengthOf, unitWord, useElvenRing, voiceOfSaruman, type CharacterMove, type Recruit,
} from './wotrEngine';
import type { MapFocus, MapMarks } from './WotrMap';
import { getMovers, groupOf, moverName, planTargets, remainingMovers, validPlan, type Mover, type SummonId } from './wotrMovers';
import { DieFace, NationSign, Portrait, unitPicture } from './WotrPieces';

/* What a player can do now: one step at a time, with every place and every reason in words. The map shows the same places. */

type Move = (state: WotrState) => WotrState;

type Flow =
  | { kind: 'show' | 'found'; at: string | null }
  | { kind: 'leave'; who: CompanionId[]; placing: boolean; at: string | null }
  | { kind: 'march'; from: string | null; at: string | null; keepOne: boolean }
  | { kind: 'fly'; plan: CharacterMove[]; who: Mover | null }
  | { kind: 'muster'; pick: Pick<Recruit, 'nation' | 'kind'> | null; recruits: Recruit[] }
  | { kind: 'politics'; nation: NationId | null }
  | { kind: 'summon'; who: SummonId; at: string | null }
  | { kind: 'voice'; what: 'recruit' | 'upgrade' | null }
  | { kind: 'ring'; face: ActionDieFace | null }
  | { kind: 'cards' }
  | { kind: 'remove'; cardId: string; paid: (string | null)[] }
  | { kind: 'card'; cardId: string; dieId: string; answers: string[]; pick: string | null }
  | { kind: 'answer'; pick: string }
  | { kind: 'sure'; title: string; text: string; go: string; run: Move; ring: boolean };

export interface Button { label: string; run: () => void; off?: boolean; danger?: boolean }

interface View {
  prompt: string;
  body?: React.ReactNode;
  /** Places that can be chosen now, and what happens there. */
  places?: ReadonlyMap<string, 'go' | 'fight'>;
  picked?: readonly string[];
  from?: string | null;
  tap?: (regionId: string) => void;
  /** Why a place next to it is closed. */
  closed?: ReadonlyMap<string, string>;
  /** Nothing can be chosen on the map, but it is about something there. */
  look?: readonly string[];
  back?: Button;
  go?: Button;
}

export interface Play extends View {
  /** This device has something to decide. */
  active: boolean;
  /** The dice can be chosen. */
  dice: { list: ActionDie[]; chosen: ActionDie | null; choose: (die: ActionDie) => void } | null;
  marks: MapMarks;
  focus: MapFocus | null;
  /** A place is asked for: whatever is not needed makes room. */
  picking: boolean;
  onRegion: (regionId: string) => boolean;
  /** Why the tapped place cannot be chosen. */
  note: string | null;
  /** Starts a march of the army that stands there. Null: no die can do that now. */
  marchFrom: (regionId: string) => (() => void) | null;
  /** Dice that can play a card now, the chosen one first. */
  diceFor: (cardId: string) => { dieId: string; label: string }[];
  /** Why no die can. */
  cardProblem: (cardId: string) => string | null;
  playCard: (cardId: string, dieId: string) => void;
}

const NOBODY: MapMarks = { targets: new Map(), picked: [], from: null };
const RING_FACES: readonly ActionDieFace[] = ['character', 'army', 'muster', 'event', 'muster_army', 'eye'];
/** Which die an army takes, if several can move it. */
const MARCHES: readonly ActionDieFace[] = ['army', 'muster_army', 'character', 'muster', 'will_of_the_west', 'event'];

// ---- Small parts ----

export interface Option {
  id: string;
  label: string;
  detail?: string;
  /** Why it is not possible. */
  lock?: string | null;
  picked?: boolean;
  /** What this die is best for. */
  main?: boolean;
  sign?: React.ReactNode;
  run: () => void;
}

/** What is possible comes first. */
export const Options: React.FC<{ list: readonly Option[] }> = ({ list }) => (
  <div className="wr-options">
    {[...list.filter((o) => !o.lock), ...list.filter((o) => o.lock)].map((o) => (
      <button key={o.id} type="button" data-action={o.id} disabled={Boolean(o.lock)} aria-pressed={o.picked} className={`wr-option${o.main ? ' is-main' : ''}`} onClick={o.run}>
        {o.sign}
        <span>
          <b>{o.label}</b>
          {(o.lock || o.detail) && <small>{o.lock && <Lock size={12} aria-hidden="true" />}{o.lock || o.detail}</small>}
        </span>
        {o.picked && <Check size={18} aria-hidden="true" />}
      </button>
    ))}
  </div>
);

const Places: React.FC<{ state: WotrState; places: ReadonlyMap<string, 'go' | 'fight'>; picked?: readonly string[]; notes?: ReadonlyMap<string, string>; onPick: (id: string) => void }> = ({ state, places, picked = [], notes, onPick }) => (
  <div className="wr-places">
    {[...places].map(([id, kind]) => {
      const reg = state.regions[id]!;
      const army = reg.army ?? reg.besiegedArmy;
      const chosen = picked.includes(id);
      return (
        <button key={id} type="button" className={`wr-place is-${kind}`} aria-pressed={chosen} onClick={() => onPick(id)}>
          {chosen && <Check size={15} aria-hidden="true" />}
          <span>{REGION_BY_ID[id]!.name}{notes?.get(id) && <small>{notes.get(id)}</small>}</span>
          {army && <b className={`is-${army.side}`} title={`${SIDE_NAME[army.side]}: ${count(getArmyUnitCount(army), 'unit')}`}>{getArmyUnitCount(army)}</b>}
        </button>
      );
    })}
  </div>
);

const Text: React.FC<{ quiet?: boolean; children: React.ReactNode }> = ({ quiet, children }) => <p className={`wr-text${quiet ? ' is-quiet' : ''}`}>{children}</p>;

const all = (ids: readonly string[], kind: 'go' | 'fight' = 'go'): Map<string, 'go' | 'fight'> => new Map(ids.map((id) => [id, kind]));

// ---- Words for what is about to happen ----

/** What a step of the Fellowship risks. */
export function riskWords(state: WotrState): string {
  const f = state.fellowship;
  const eyes = getShadowEyesInHuntBox(state);
  if (f.mordorStep !== null) return `In Mordor every step draws a Hunt tile. An Eye does ${count(eyes + f.fpDiceInHuntBox, 'damage', 'damage')} now.`;
  const { dice, target, retries, chance } = searchOdds(state);
  if (dice === 0) return 'The Hunt Box is empty: nobody searches. This step is safe.';
  return `${count(dice, 'die searches', 'dice search')} for it and ${dice === 1 ? 'needs' : 'each needs'} ${target === 6 ? 'a 6' : `a ${target} or more`}${retries > 0 ? `, with ${count(retries, 'second try', 'second tries')}` : ''}. The Fellowship is noticed ${Math.round(chance * 10)} times in 10.`;
}

/** Both sides of an attack before it begins. */
function oddsWords(state: WotrState, side: Side, from: string, at: string, keepOne: boolean): string[] {
  const party = attackParty(state, side, from, keepOne);
  const reg = state.regions[at]!;
  const enemy = [reg.army, reg.besiegedArmy].find((a) => a?.side === otherSide(side));
  if (!party || !enemy) return [];
  const own = state.regions[from]!.besiegedArmy?.side === side;
  const storm = from === at && !own;
  const { settlement } = REGION_BY_ID[at]!;
  const wall = from !== at && (settlement === 'fortification' || (settlement === 'city' && reg.control !== side));
  const strength = (army: ArmyStack) => {
    const { dice, leads } = strengthOf(state, army);
    return `${count(dice, 'die', 'dice')}${leads > 0 ? `, and ${count(Math.min(leads, dice), 'die', 'dice')} again if they miss` : ''}`;
  };
  return [
    `You roll ${strength(party.going)}. ${storm ? 'Only a 6 hits, because they stand behind walls.' : wall ? 'In the first round only a 6 hits, after that also a 5.' : 'A 5 or a 6 hits.'}`,
    `They roll ${strength(enemy)}. A 5 or a 6 hits.`,
    ...(party.staying && !keepOne ? [`${capital(describeArmy(party.staying))} ${getArmyUnitCount(party.staying) === 1 ? 'stays' : 'stay'} behind: that nation is not at war yet.`] : []),
    ...(settlement === 'stronghold' && from !== at && reg.control !== side ? ['They can go behind their walls. Then you lay siege.'] : []),
    ...(from !== at ? ['If you win, your army marches in.'] : []),
  ];
}

const SUMMON_NEEDS: Record<SummonId, string> = {
  aragorn: 'Strider has to stand in Minas Tirith, Dol Amroth or Pelargir.',
  gandalf_white: 'Gandalf the Grey has left the Fellowship or died, and a minion has come into play.',
  saruman: 'Isengard has to be at war, and Orthanc has to be yours.',
  witch_king: 'Sauron and one nation of the Free Peoples have to be at war, and he comes to an army of Sauron.',
  mouth_of_sauron: 'The Fellowship is in Mordor, or all nations of the Free Peoples are at war.',
};

export const stepsToWar = (state: WotrState, nation: NationId): string => {
  const { step, active } = state.politics[nation];
  return step === 0 ? 'At war' : `${count(step, 'step')} from war${active ? '' : ', not active yet'}`;
};

// ---- The hook ----

interface Setup {
  state: WotrState;
  /** The side this device plays right now. Null: it has nothing to decide. */
  side: Side | null;
  act: (move: Move) => void;
  onCard: (cardId: string) => void;
}

export function usePlay({ state, side, act, onCard }: Setup): Play {
  const key = `${side} ${state.phase} ${state.nextLogId} ${state.nextStoryId}`;
  const [{ flow, note, eyes, ...mine }, setMine] = useState<{ key: string; flow: Flow | null; note: string | null; eyes: number | null }>({ key, flow: null, note: null, eyes: null });
  const [dieId, setDieId] = useState<string | null>(null);
  // Whatever was half chosen is dropped when the table has changed.
  if (mine.key !== key) setMine({ key, flow: null, note: null, eyes: null });
  const step = (next: Flow | null) => setMine({ key, flow: next, note: null, eyes });
  const say = (text: string | null) => setMine({ key, flow, note: text, eyes });

  const own = useMemo(() => (side ? getUnusedDice(state, side) : []), [state, side]);
  const choosing = side !== null && state.phase === 'action_resolution' && !state.pendingHandDiscardSide && !state.pendingChoice;
  const second = choosing ? state.secondMarch ?? null : null;
  const free = choosing && Boolean(state.freeCard);
  const sameFace = own.every((d) => d.face === own[0]?.face);
  const die = second ? state.dice.find((d) => d.id === second.dieId) ?? null
    : choosing && !free ? own.find((d) => d.id === dieId) ?? (sameFace ? own[0] ?? null : null) : null;
  const face = die?.face ?? null;

  /** An army and where it can go with the chosen die. */
  const armies = useMemo(() => {
    const list = new Map<string, { go: string[]; fight: string[] }>();
    if (!side || !choosing || !face) return list;
    for (const { id, neighbors } of REGIONS) {
      const reg = state.regions[id]!;
      if (reg.army?.side !== side && reg.besiegedArmy?.side !== side) continue;
      const to = neighbors.filter((n) => canMarch(state, id, n, face) || canMarch(state, id, n, face, true));
      const fight = !second && canAttackWith(state, id, face) ? attackTargets(state, side, id) : [];
      if (to.length + fight.length > 0) list.set(id, { go: to, fight });
    }
    return list;
  }, [state, side, choosing, face, second]);

  const signOf = (icon: ActionDieFace) => <DieFace side={side ?? 'fp'} face={icon} className="wr-sign" />;
  const run = (move: Move) => { step(null); act(move); };
  const sure = (title: string, text: string, label: string, move: Move, ring = false) => step({ kind: 'sure', title, text, go: label, run: move, ring });
  const back: Button = { label: 'Back', run: () => step(null) };

  // ---- Cards ----

  const diceFor = (cardId: string): { dieId: string; label: string }[] => {
    if (!choosing || !side || second || !state.players[side].hand.includes(cardId) || !getEventCardPlayability(state, cardId).playable) return [];
    if (free) return cardId.startsWith('fp_character') ? [{ dieId: FREE, label: 'Play it without a die' }] : [];
    const fits = [...(die ? [die] : []), ...own].filter((d) => canPlayEventCardWithDie(state, d, cardId));
    return fits.filter((d, i) => fits.findIndex((o) => o.face === d.face) === i).map((d) => ({ dieId: d.id, label: `Play it with ${/^[AE]/.test(FACE_NAME[d.face]) ? 'an' : 'a'} ${FACE_NAME[d.face]} die` }));
  };
  const cardProblem = (cardId: string): string | null => {
    const { playable, reason } = getEventCardPlayability(state, cardId);
    if (!playable) return reason!;
    if (free && !cardId.startsWith('fp_character')) return 'Only a Character card can be played now.';
    return own.some((d) => dieFitsCard(d.face, cardId)) || free ? null : `None of your dice plays it: it needs ${faceWords(EVENT_CARD_BY_ID[cardId]!.side, EVENT_CARD_BY_ID[cardId]!.eventIcon)}.`;
  };
  const playCard = (cardId: string, with_: string) => {
    if (cardQuestion(state, with_, cardId, [])) step({ kind: 'card', cardId, dieId: with_, answers: [], pick: null });
    else run((s) => actionPlayEventCard(s, with_, cardId));
  };

  // ---- Marching ----

  const startMarch = (from: string | null) => {
    const { settlement } = (from && REGION_BY_ID[from]) || {};
    // A city without a garrison falls to whoever walks by.
    step({ kind: 'march', from, at: null, keepOne: Boolean(settlement && settlement !== 'fortification' && from && state.regions[from]!.control === side) });
  };
  const marchFrom = (regionId: string) => {
    if (!choosing || !side || free || state.regions[regionId]?.army?.side !== side) return null;
    if (armies.has(regionId)) return () => startMarch(regionId);
    const neighbors = REGION_BY_ID[regionId]!.neighbors;
    const other = second ? undefined : [...own].sort((a, b) => MARCHES.indexOf(a.face) - MARCHES.indexOf(b.face)).find((d) =>
      (canAttackWith(state, regionId, d.face) && attackTargets(state, side, regionId).length > 0) || neighbors.some((n) => canMarch(state, regionId, n, d.face)));
    return other ? () => { setDieId(other.id); startMarch(regionId); } : null;
  };

  // ---- One view for each step ----

  const placesView = (view: View & { places: ReadonlyMap<string, 'go' | 'fight'> }, notes?: ReadonlyMap<string, string>, more?: React.ReactNode): View => ({
    ...view, body: <>{more}<Places state={state} places={view.places} picked={view.picked} notes={notes} onPick={view.tap!} /></>,
  });

  const cardView = (current: Extract<Flow, { kind: 'card' }>): View => {
    const { cardId, dieId: with_, answers, pick } = current;
    const question = cardQuestion(state, with_, cardId, answers);
    const { name } = EVENT_CARD_BY_ID[cardId]!;
    const before: Button = { label: 'Back', run: () => step(answers.length > 0 ? { ...current, answers: answers.slice(0, -1), pick: null } : null) };
    if (!question) return { prompt: `Play “${name}” now?`, back: before, go: { label: 'Play it', run: () => run((s) => actionPlayEventCard(s, with_, cardId, answers)) } };
    const last = pick !== null && !cardQuestion(state, with_, cardId, [...answers, pick]);
    return {
      ...choiceView(question.text, question.options, pick, (id) => step({ ...current, pick: id })), back: before,
      go: {
        label: pick === null ? 'Choose one' : last ? 'Play the card' : 'Go on', off: pick === null,
        run: () => (last ? run((s) => actionPlayEventCard(s, with_, cardId, [...answers, pick!])) : step({ ...current, answers: [...answers, pick!], pick: null })),
      },
    };
  };

  /** A question with places, or with answers in words, or with both. */
  const choiceView = (text: string, options: readonly { id: string; label: string; note?: string; regionId?: string }[], pick: string | null, choose: (id: string) => void): View => {
    const places = options.filter((o) => o.regionId && options.filter((p) => p.regionId === o.regionId).length === 1);
    const chosen = options.find((o) => o.id === pick);
    return {
      prompt: text, places: places.length > 0 ? all(places.map((o) => o.regionId!)) : undefined, picked: chosen?.regionId ? [chosen.regionId] : [],
      tap: (id) => { const option = places.find((o) => o.regionId === id); if (option) choose(option.id); },
      body: <Options list={options.map((o) => ({ id: o.id, label: o.label, detail: o.note, picked: o.id === pick, sign: o.regionId ? <MapPin size={17} aria-hidden="true" /> : undefined, run: () => choose(o.id) }))} />,
    };
  };

  const marchView = ({ from, at, keepOne }: Extract<Flow, { kind: 'march' }>): View => {
    const stop: Button = second ? { label: 'No second army', run: () => run(endMarch) } : back;
    if (!side || !die) return { prompt: '' };
    if (!from) {
      const ids = [...armies.keys()].sort((a, b) => Number(armies.get(b)!.fight.length > 0) - Number(armies.get(a)!.fight.length > 0) || getArmyUnitCount(state.regions[b]!.army) - getArmyUnitCount(state.regions[a]!.army));
      const notes = new Map(ids.filter((id) => armies.get(id)!.fight.length > 0).map((id) => [id, 'can attack']));
      return placesView({
        prompt: second ? 'A second army can march now. Which one?' : 'Which army?', places: all(ids), tap: startMarch, back: stop,
      }, notes);
    }
    const ways = armies.get(from) ?? { go: [], fight: [] };
    const places = new Map([...all(ways.fight, 'fight'), ...all(ways.go)]);
    const attack = at !== null && ways.fight.includes(at);
    const army = (attack && state.regions[from]!.besiegedArmy?.side === side ? state.regions[from]!.besiegedArmy : state.regions[from]!.army ?? state.regions[from]!.besiegedArmy)!;
    const units = getArmyUnitCount(army);
    // Too many for the next region: then one stays in any case.
    const whole = at === null || attack || canMarch(state, from, at, die.face);
    const part = units >= 2 && at !== from && (at === null || attack || canMarch(state, from, at, die.face, true));
    const keep = part && (keepOne || !whole);
    const closed = new Map(REGION_BY_ID[from]!.neighbors.flatMap((n) => {
      const { reason } = canMoveArmyBetween(state, side, from, n);
      return reason && !places.has(n) ? [[n, reason] as const] : [];
    }));
    const why = [...new Set(closed.values())].map((reason) => `${listNames([...closed].filter(([, r]) => r === reason).map(([id]) => capital(placeName(id))))}: ${reason}`);
    const fighters = attack ? getArmyUnitCount(attackParty(state, side, from, keep)?.going) : units - Number(keep);
    return {
      from, places, picked: at ? [at] : [], closed, tap: (id) => step({ kind: 'march', from, at: id === at ? null : id, keepOne }),
      prompt: at === null ? `Where does the army from ${placeName(from)} go?` : attack ? (at === from ? (army === state.regions[from]!.besiegedArmy ? `Break out of ${placeName(from)}?` : `Storm the walls of ${placeName(at)}?`) : `Attack ${placeName(at)}?`) : `March to ${placeName(at)}?`,
      body: (
        <>
          {attack && <div className="wr-odds">{oddsWords(state, side, from, at, keep).map((line) => <Text key={line}>{line}</Text>)}</div>}
          <Places state={state} places={places} picked={at ? [at] : []} notes={new Map([...ways.fight.map((id) => [id, id === from ? 'storm the walls' : 'attack'] as const)])} onPick={(id) => step({ kind: 'march', from, at: id === at ? null : id, keepOne })} />
          {part && (
            <div className="wr-switch" role="group" aria-label="Who goes">
              <button type="button" aria-pressed={!keep} disabled={!whole} onClick={() => step({ kind: 'march', from, at, keepOne: false })}>All {units} go</button>
              <button type="button" aria-pressed={keep} onClick={() => step({ kind: 'march', from, at, keepOne: true })}>1 stays here</button>
            </div>
          )}
          <Text quiet>Your army: {describeArmy(army)}.</Text>
          {why.map((line) => <Text key={line} quiet>{line}</Text>)}
        </>
      ),
      back: armies.size > 1 ? { label: 'Other army', run: () => startMarch(null) } : stop,
      go: {
        label: at === null ? 'Choose a place' : attack ? `Attack with ${fighters}` : `March with ${fighters}`, off: at === null, danger: attack,
        run: () => run((s) => (attack ? actionAttack(s, die.id, from, at, keep) : actionMoveArmy(s, die.id, from, at!, keep))),
      },
    };
  };

  const flyView = ({ plan, who }: Extract<Flow, { kind: 'fly' }>): View => {
    if (!side || !die) return { prompt: '' };
    const lands = state.fellowship.mordorStep === null ? state.fellowship.regionId : null;
    if (who) {
      const targets = planTargets(state, side, plan, who);
      // The Nazgûl help to search where the Fellowship was last seen.
      const ids = side === 'shadow' && lands && targets.includes(lands) ? [lands, ...targets.filter((id) => id !== lands)] : targets;
      const joins = plan.filter((p) => p.from === who.from);
      const notes = new Map(joins.map((p) => [p.to, `with ${characterName(p.who as CompanionId)}`]));
      if (side === 'shadow' && lands) notes.set(lands, 'the Fellowship was last seen here');
      return placesView({
        prompt: `Where does ${who.id === 'nazgul' ? 'the Nazgûl' : characterName(who.id)} go?`, places: all(ids), from: who.from,
        tap: (id) => step({ kind: 'fly', plan: [...plan, { who: who.id, from: who.from, to: id }], who: null }), back: { label: 'Back', run: () => step({ kind: 'fly', plan, who: null }) },
      }, side === 'fp' || lands ? notes : undefined);
    }
    const left = remainingMovers(state, side, plan);
    const nameOf = (p: CharacterMove) => moverName({ id: p.who, from: p.from, count: 1 });
    return {
      prompt: plan.length > 0 ? 'Does anybody else move?' : side === 'fp' ? 'Which companion moves?' : 'Who moves?',
      body: (
        <>
          {plan.length === 0 && <Text quiet>One die moves any of them, or all.</Text>}
          {plan.length > 0 && (
            <ul className="wr-plan" aria-label="Planned moves">
              {plan.map((p, i) => {
                const group = side === 'fp' ? groupOf(plan.slice(0, i), p) : [];
                return (
                  <li key={`${p.who} ${p.from} ${p.to} ${i}`}>
                    <span><b>{nameOf(p)}</b> goes to {placeName(p.to)}{group.length > 0 && ` with ${listNames(group.map(nameOf))}`}</span>
                    <button type="button" aria-label={`Take it back: ${nameOf(p)} to ${placeName(p.to)}`} onClick={() => step({ kind: 'fly', who: null, plan: validPlan(state, side, plan.filter((_, j) => j !== i)) })}><X size={17} /></button>
                  </li>
                );
              })}
            </ul>
          )}
          <Options list={left.map((m) => ({
            id: `${m.id} ${m.from}`, label: `${moverName(m)}${m.count > 1 ? `, 1 of ${m.count}` : ''}`, detail: `In ${placeName(m.from)}`,
            lock: planTargets(state, side, plan, m).length > 0 ? null : 'Has nowhere to go.', sign: <Portrait who={m.id} />, run: () => step({ kind: 'fly', plan, who: m }),
          }))} />
        </>
      ),
      back,
      go: plan.length > 0 ? { label: count(plan.length, 'move'), run: () => run((s) => actionMoveCharacters(s, die.id, plan)) } : undefined,
    };
  };

  const nations: readonly NationId[] = side === 'fp' ? FP_NATIONS : SHADOW_NATIONS;
  const kinds = (nation: NationId): Recruit['kind'][] => ['regular', 'elite', ...(nation === 'sauron' || side === 'fp' && nation !== 'elves' ? ['leader' as const] : [])];

  const unitDoes = (nation: NationId, kind: Recruit['kind']): string =>
    kind === 'regular' ? '1 die in a battle' : kind === 'elite' ? '1 die, and it takes 2 hits' : nation === 'sauron' ? 'leads armies, and flies anywhere' : 'rolls 1 missed die again';

  const musterView = ({ pick, recruits }: Extract<Flow, { kind: 'muster' }>): View => {
    if (!side || !die) return { prompt: '' };
    const [first] = recruits;
    const targetsOf = (nation: NationId, kind: Recruit['kind']) => getMusterTargetsForNation(state, nation, kind).filter((id) => id !== first?.regionId);
    const left = (nation: NationId, kind: Recruit['kind']) => state.reserves[nation][kind] - recruits.filter((r) => r.nation === nation && r.kind === kind).length;
    const words = (r: Recruit) => `1 ${unitWord(r.kind, r.nation)} of ${nationName(r.nation)} in ${placeName(r.regionId)}`;
    const recruit: Button = { label: recruits.length > 1 ? 'Recruit both' : 'Recruit 1', run: () => run((s) => actionMusterUnits(s, die.id, recruits)) };
    const undo: Button = { label: 'Back', run: () => step(recruits.length > 0 ? { kind: 'muster', pick: null, recruits: recruits.slice(0, -1) } : null) };
    if (pick) {
      return placesView({
        prompt: `Where does the ${unitWord(pick.kind, pick.nation)} of ${nationName(pick.nation)} come?`, places: all(targetsOf(pick.nation, pick.kind)),
        tap: (id) => step({ kind: 'muster', pick: null, recruits: [...recruits, { ...pick, regionId: id }] }), back: { label: 'Back', run: () => step({ kind: 'muster', pick: null, recruits }) },
      });
    }
    const list = nations.flatMap((nation) => kinds(nation).filter((kind) => !first || kind !== 'elite').map((kind): Option => ({
      id: `${nation} ${kind}`, label: `${unitWord(kind, nation)} of ${nationName(nation)}`, detail: `${capital(unitDoes(nation, kind))}. ${left(nation, kind)} left.`, sign: <img src={unitPicture(kind, side)} alt="" />,
      lock: state.politics[nation].step > 0 ? stepsToWar(state, nation) : left(nation, kind) <= 0 ? 'None left' : targetsOf(nation, kind).length === 0 ? 'No free place for it' : null,
      run: () => step({ kind: 'muster', pick: { nation, kind }, recruits }),
    })));
    if (!first) return { prompt: '1 Elite, or 2 others in two places. Who comes first?', body: <Options list={list} />, back };
    const more = first.kind !== 'elite' && recruits.length < 2 && list.some((o) => !o.lock);
    return {
      prompt: `${capital(listNames(recruits.map(words)))}.${more ? ' One more in another place?' : ''}`, picked: recruits.map((r) => r.regionId), places: all(recruits.map((r) => r.regionId)), tap: () => undefined,
      body: more ? <Options list={list.filter((o) => !o.lock)} /> : undefined, back: undo, go: recruit,
    };
  };

  const leaveView = (current: Extract<Flow, { kind: 'leave' }>): View => {
    if (!die) return { prompt: '' };
    const { who, placing, at } = current;
    const { fellowship: f } = state;
    if (!placing) {
      return {
        prompt: 'Who leaves the Fellowship?',
        body: (
          <>
            <Text quiet>They go together, as far as the highest level among them{f.progress > 0 ? `, and ${count(f.progress, 'step')} more that the Fellowship has walked` : ''}. Nobody can come back.</Text>
            <Options list={f.companions.map((c) => ({
              id: c, label: COMPANIONS[c].name, detail: `Level ${companionMoveLimit(c)}`, picked: who.includes(c), sign: <Portrait who={c} />,
              run: () => step({ ...current, who: who.includes(c) ? who.filter((o) => o !== c) : [...who, c] }),
            }))} />
          </>
        ),
        back, go: { label: who.length > 0 ? 'Choose where' : 'Choose somebody', off: who.length === 0, run: () => step({ ...current, placing: true }) },
      };
    }
    const names = listNames(who.map(characterName));
    const from = distancesFrom(f.regionId);
    const ids = separationTargets(state, who).sort((a, b) => from[a]! - from[b]!);
    return placesView({
      prompt: at ? `${names}: go to ${placeName(at)}?` : `Where ${who.length === 1 ? 'does' : 'do'} ${names} go?`, places: all(ids), picked: at ? [at] : [], from: f.regionId, tap: (id) => step({ ...current, at: id }),
      back: { label: 'Back', run: () => step({ ...current, placing: false, at: null }) },
      go: { label: at ? 'Send them' : 'Choose a place', off: !at, run: () => run((s) => actionSeparateCompanion(s, die.id, who, at!)) },
    });
  };

  const ringView = (picked: ActionDieFace | null): View => {
    const ring = state.rings.find((r) => r.owner === side);
    if (!die || !ring || !side) return { prompt: '' };
    return {
      prompt: `What does the ${FACE_NAME[die.face]} die become?`,
      body: (
        <>
          <Options list={RING_FACES.filter((f) => f !== die.face && (f !== 'eye' || side === 'shadow')).map((f) => ({
            id: f, label: FACE_NAME[f], detail: f === 'eye' ? 'Goes into the Hunt Box.' : undefined, picked: picked === f, sign: signOf(f), run: () => step({ kind: 'ring', face: f }),
          }))} />
          <Text quiet>{side === 'fp' ? 'After that the Shadow gets this Ring and can use it once.' : 'After that the Ring is out of the game.'} You still take your action.</Text>
        </>
      ),
      back, go: { label: 'Use the Ring', off: !picked, run: () => run((s) => useElvenRing(s, ring.id, die.id, picked!)) },
    };
  };

  const removeView = ({ cardId, paid }: Extract<Flow, { kind: 'remove' }>): View => {
    const offer = side && removals(state, side).find((r) => r.cardId === cardId);
    if (!offer) return { prompt: '' };
    const with_ = die && offer.dieIds.includes(die.id) ? die.id : offer.dieIds[0]!;
    const ready = offer.cards.every((_, i) => paid[i]);
    return {
      prompt: `Remove “${EVENT_CARD_BY_ID[cardId]!.name}” from the table?`,
      body: (
        <>
          <Text>It costs: {offer.text}</Text>
          {offer.cards.map((ids, i) => (
            <Options key={i} list={ids.map((id) => ({
              id, label: EVENT_CARD_BY_ID[id]!.name, detail: `Pay with it: ${FACE_NAME[EVENT_CARD_BY_ID[id]!.eventIcon]} sign`, picked: paid[i] === id, sign: signOf(EVENT_CARD_BY_ID[id]!.eventIcon),
              run: () => step({ kind: 'remove', cardId, paid: offer.cards.map((_, j) => (j === i ? id : paid[j] ?? null)) }),
            }))} />
          ))}
        </>
      ),
      back, go: { label: 'Remove it', off: !ready, run: () => run((s) => actionRemoveTableCard(s, with_, cardId, paid as string[])) },
    };
  };

  const flowView = (current: Flow): View => {
    switch (current.kind) {
      case 'march': return marchView(current);
      case 'fly': return flyView(current);
      case 'muster': return musterView(current);
      case 'leave': return leaveView(current);
      case 'card': return cardView(current);
      case 'ring': return ringView(current.face);
      case 'remove': return removeView(current);
      case 'sure': return { prompt: current.title, body: <Text>{current.text}</Text>, look: current.ring ? ringPlaces(state) : undefined, back, go: { label: current.go, run: () => run(current.run) } };
      case 'show': {
        const { fellowship: f } = state;
        const ways = fellowshipWays(state, f.progress);
        const haven = (id: string) => isHaven(state, id);
        const ids = Object.keys(ways).sort((a, b) => Number(haven(b)) - Number(haven(a)) || ways[a]!.steps - ways[b]!.steps);
        const at = current.at;
        return placesView({
          prompt: at ? `Show the Fellowship in ${placeName(at)}?` : 'Where does the Fellowship show itself?', places: all(ids), picked: at ? [at] : [], from: f.regionId, tap: (id) => step({ kind: 'show', at: id }), back,
          go: { label: at ? 'Show it here' : 'Choose a place', off: !at, run: () => run((s) => declareFellowship(s, at!)) },
        }, new Map(ids.filter(haven).map((id) => [id, `${f.corruption > 0 ? 'rest: 1 Corruption less' : 'shelter'}${REGION_BY_ID[id]!.nation && !state.politics[REGION_BY_ID[id]!.nation!].active ? ', wakes the nation' : ''}`])));
      }
      case 'found': {
        const ways = foundPlaces(state);
        const ids = Object.keys(ways).sort((a, b) => ways[a]!.strongholds.length - ways[b]!.strongholds.length || ways[b]!.steps - ways[a]!.steps);
        const at = current.at;
        return placesView({
          prompt: at ? `The Fellowship was in ${placeName(at)}?` : 'Where was the Fellowship when it was found?', places: all(ids), picked: at ? [at] : [], from: state.fellowship.regionId, tap: (id) => step({ kind: 'found', at: id }),
          go: { label: at ? 'It was here' : 'Choose a place', off: !at, run: () => run((s) => placeFoundFellowship(s, at!)) },
        }, new Map(ids.filter((id) => ways[id]!.strongholds.length > 0).map((id) => [id, `${count(ways[id]!.strongholds.length, 'more Hunt tile')}`])),
        <Text quiet>It has walked {count(state.fellowship.progress, 'step')} since it was last seen. A way past a stronghold of the Shadow costs another Hunt tile.</Text>);
      }
      case 'politics': return {
        prompt: current.nation ? `Move ${nationName(current.nation)} closer to war?` : 'Which nation moves closer to war?',
        body: (
          <Options list={nations.map((nation) => ({
            id: nation, label: capital(nationName(nation)), detail: state.politics[nation].step === 1 ? 'The next step is war.' : stepsToWar(state, nation), lock: face && politicsProblem(state, nation, face),
            picked: current.nation === nation, sign: <NationSign nation={nation} active={state.politics[nation].active} />, run: () => step({ kind: 'politics', nation }),
          }))} />
        ),
        back, go: { label: 'One step', off: !current.nation, run: () => run((s) => actionAdvancePolitics(s, die!.id, current.nation!)) },
      };
      case 'summon': {
        const { who, at } = current;
        return placesView({
          prompt: at ? `Bring ${characterName(who)} to ${placeName(at)}?` : `Where does ${characterName(who)} come?`, places: all(canSummonCharacter(state, who).validRegionIds), picked: at ? [at] : [],
          tap: (id) => step({ kind: 'summon', who, at: id }), back, go: { label: at ? 'Bring him in' : 'Choose a place', off: !at, run: () => run((s) => actionSummonCharacter(s, die!.id, who, at!)) },
        }, undefined, <Text quiet>{(COMPANIONS[who as CompanionId] ?? MINIONS[who as MinionId]).abilitySummary}</Text>);
      }
      case 'voice': {
        const { recruit, upgrade } = voiceOfSaruman(state);
        return {
          prompt: 'The Voice of Saruman', back, go: { label: 'Do it', off: !current.what, run: () => run((s) => actionVoiceOfSaruman(s, die!.id, current.what!)) },
          body: <Options list={[
            { id: 'recruit', label: `${count(recruit.length, 'Regular')} of Isengard`, detail: recruit.length > 0 ? `One in ${listNames(recruit.map(placeName))}` : undefined, lock: recruit.length > 0 ? null : 'No free place or none left.', picked: current.what === 'recruit', run: () => step({ kind: 'voice', what: 'recruit' }) },
            { id: 'upgrade', label: `${count(upgrade, 'new Elite')} in Orthanc`, detail: 'Regulars there become Elites.', lock: upgrade > 0 ? null : 'No Regular in Orthanc, or no Elite left.', picked: current.what === 'upgrade', run: () => step({ kind: 'voice', what: 'upgrade' }) },
          ]} />,
        };
      }
      case 'cards': return {
        prompt: 'Which card? Tap it to read it.', back,
        body: <Options list={state.players[side!].hand.map((id) => ({
          id, label: EVENT_CARD_BY_ID[id]!.name, sign: signOf(EVENT_CARD_BY_ID[id]!.eventIcon), detail: 'Can be played now',
          lock: diceFor(id).length > 0 ? null : cardProblem(id) ?? 'Cannot be played now.', run: () => onCard(id),
        }))} />,
      };
      default: return { prompt: '' };
    }
  };

  // ---- What this die can do ----

  const actionList = (): Option[] => {
    if (!die || !side || !face) return [];
    const list: Option[] = [];
    const will = face === 'will_of_the_west';
    const forPeople = face === 'character' || will;
    const forTroops = face === 'muster' || face === 'muster_army' || will;
    const f = state.fellowship;
    if (side === 'fp' && f.revealed && canHideWith(state, face)) {
      list.push({
        id: 'hide', label: 'Hide the Fellowship', detail: 'Then it can move again.', main: true,
        run: () => sure('Hide the Fellowship?', 'The Shadow knows where it is. Once it is hidden, it can move on with another die.', 'Hide it', (s) => actionHideFellowship(s, die.id), true),
      });
    }
    if (side === 'fp' && forPeople) {
      list.push({
        id: 'step', label: f.mordorStep !== null ? 'One step further in Mordor' : 'Move the Fellowship', detail: riskWords(state), lock: f.revealed ? 'It was found: hide it first.' : null, main: true,
        run: () => sure(f.mordorStep !== null ? 'One step further?' : 'Move the Fellowship 1 step?', `${riskWords(state)} The Ring-bearers have ${f.corruption} of 12 Corruption.`, 'Move it', (s) => actionMoveFellowship(s, die.id), true),
      });
    }
    const marches = isArmyDie(state, face);
    if (marches || forPeople) {
      const fights = [...armies.values()].some((a) => a.fight.length > 0);
      list.push({
        id: 'march', label: marches ? 'March or attack' : 'March or attack with a leader', main: face === 'army' || face === 'muster_army',
        detail: marches ? `Two armies march, or one attacks${fights ? '' : ' (no enemy is near)'}.` : `One army with a leader${fights ? '' : ' (no enemy is near)'}.`,
        lock: armies.size > 0 ? null : marches ? 'No army can move.' : 'No army with a leader can move.', run: () => startMarch(null),
      });
    }
    if (forTroops) {
      const atWar = nations.filter((n) => state.politics[n].step === 0);
      const ready = atWar.some((n) => kinds(n).some((kind) => getMusterTargetsForNation(state, n, kind).length > 0));
      list.push({
        id: 'muster', label: 'Recruit troops', detail: `For ${listNames(atWar.map(nationName))}.`, lock: atWar.length === 0 ? 'None of your nations is at war yet.' : ready ? null : 'No free place, or nobody left.', main: face === 'muster',
        run: () => step({ kind: 'muster', pick: null, recruits: [] }),
      });
    }
    const steps = nations.filter((n) => politicsProblem(state, n, face) === null);
    if (forTroops || steps.length > 0) {
      list.push({
        id: 'politics', label: 'Move a nation closer to war', detail: `Now: ${listNames(steps.map(nationName))}.`, lock: steps.length > 0 ? null : 'No nation can move closer now.', main: face === 'muster',
        run: () => step({ kind: 'politics', nation: steps.length === 1 ? steps[0]! : null }),
      });
    }
    if (side === 'fp' && forPeople) {
      list.push({
        id: 'leave', label: 'Send companions away', detail: 'They leave the Fellowship and wake up nations.', lock: f.mordorStep !== null ? 'Not in Mordor.' : f.companions.length === 0 ? 'Nobody is left.' : null,
        run: () => step({ kind: 'leave', who: [], placing: false, at: null }),
      });
    }
    const movers = forPeople ? getMovers(state, side) : [];
    if (forPeople && (side === 'shadow' || movers.length > 0)) {
      list.push({
        id: 'fly', label: side === 'fp' ? 'Move companions' : 'Move Nazgûl and minions', detail: side === 'fp' ? 'Those who have left the Fellowship.' : 'Nazgûl fly anywhere. One die moves them all.', lock: movers.length > 0 ? null : 'Nobody is on the map.',
        run: () => step({ kind: 'fly', plan: [], who: null }),
      });
    }
    const summons: SummonId[] = side === 'fp' ? (will ? ['aragorn', 'gandalf_white'] : []) : face === 'muster' || face === 'muster_army' ? ['saruman', 'witch_king', 'mouth_of_sauron'] : [];
    for (const who of summons) {
      const now = state.companions[who as CompanionId] ?? state.minions[who as MinionId];
      if (now.status !== 'available') continue;
      const { ok, validRegionIds } = canSummonCharacter(state, who);
      list.push({
        id: who, label: who === 'aragorn' ? 'Crown Aragorn' : `Bring in ${characterName(who)}`, detail: '1 more die for you in every round.', lock: ok ? null : SUMMON_NEEDS[who], main: ok, sign: <Portrait who={who} />,
        run: () => step({ kind: 'summon', who, at: validRegionIds.length === 1 ? validRegionIds[0]! : null }),
      });
    }
    if (side === 'shadow' && (face === 'muster' || face === 'muster_army') && state.minions.saruman.status === 'on_map') {
      const { recruit, upgrade } = voiceOfSaruman(state);
      list.push({ id: 'voice', label: 'The Voice of Saruman', detail: 'New Regulars all over Isengard, or Elites in Orthanc.', lock: recruit.length + upgrade > 0 ? null : 'Nothing to recruit in Isengard.', run: () => step({ kind: 'voice', what: null }) });
    }
    const hand = state.players[side].hand;
    const ready = hand.filter((id) => canPlayEventCardWithDie(state, die, id));
    if (hand.some((id) => dieFitsCard(face, id))) {
      list.push({ id: 'cards', label: 'Play a card', detail: `${count(ready.length, 'card')} can be played with this die.`, lock: ready.length > 0 ? null : 'No card of yours can be played with this die now.', run: () => step({ kind: 'cards' }) });
    }
    if (face === 'event' || will) {
      for (const kind of ['strategy', 'character'] as const) {
        const deck = kind === 'strategy' ? 'Strategy' : 'Character';
        const left = state.players[side][`${kind}Deck`].length;
        list.push({
          id: `draw ${kind}`, label: `Draw a ${deck} card`, detail: `${kind === 'strategy' ? 'More for armies and nations.' : 'More for characters and the Ring.'} ${left} left.`, lock: left > 0 ? null : 'No card is left.', main: face === 'event',
          run: () => sure(`Draw a ${deck} card?`, `You hold ${count(hand.length, 'card')}.${hand.length >= 6 ? ' 6 are the limit, so you put one away after that.' : ''}`, 'Draw it', (s) => actionDrawEventCard(s, die.id, kind)),
        });
      }
    }
    for (const offer of removals(state, side)) {
      if (!offer.dieIds.includes(die.id)) continue;
      list.push({ id: `remove ${offer.cardId}`, label: `Remove “${EVENT_CARD_BY_ID[offer.cardId]!.name}”`, detail: `Costs: ${offer.text}`, run: () => step({ kind: 'remove', cardId: offer.cardId, paid: offer.cards.map(() => null) }) });
    }
    const rings = state.rings.filter((r) => r.owner === side).length;
    if (rings > 0) {
      list.push({ id: 'ring', label: 'Use an Elven Ring', detail: `Turns this die to another side. ${count(rings, 'Ring')} left.`, lock: state.ringUsedThisTurn ? 'Only one in a turn.' : null, run: () => step({ kind: 'ring', face: null }) });
    }
    const theirs = getUnusedDice(state, otherSide(side)).length;
    const { name } = state.players[otherSide(side)];
    if (theirs > 0) {
      list.push({
        id: 'wait', label: 'Wait', detail: `Keep all your dice. ${name} goes first.`, lock: canPassActionTurn(state) ? null : `Only with fewer dice than ${name}: you have ${own.length}, ${name} has ${theirs}.`,
        run: () => sure('Wait this time?', `You keep ${count(own.length, 'die', 'dice')}, and ${name} takes the next action.`, 'Wait', passActionTurn),
      });
    }
    list.push({ id: 'aside', label: 'Lay this die aside', detail: 'It does nothing.', run: () => sure('Lay this die aside?', 'It is gone for this round and does nothing.', 'Lay it aside', (s) => layDieAside(s, die.id)) });
    return list;
  };

  // ---- Where the player stands ----

  const phaseView = (): View => {
    if (!side) return { prompt: '' };
    const { fellowship: f, players } = state;
    if (state.pendingHandDiscardSide) {
      const { hand, drawn = [] } = players[side];
      return {
        prompt: `You hold ${hand.length} cards, and 6 are the limit. Put ${count(hand.length - 6, 'card')} away.`,
        body: <Options list={hand.map((id) => ({ id, label: EVENT_CARD_BY_ID[id]!.name, detail: `${drawn.includes(id) ? 'New. ' : ''}Tap to read it.`, sign: signOf(EVENT_CARD_BY_ID[id]!.eventIcon), run: () => onCard(id) }))} />,
      };
    }
    if (state.pendingChoice) {
      const { text, options } = state.pendingChoice;
      const pick = flow?.kind === 'answer' ? flow.pick : null;
      return {
        ...choiceView(text, options, pick, (id) => step({ kind: 'answer', pick: id })),
        go: { label: pick ? options.find((o) => o.id === pick)!.label : 'Choose one', off: !pick, run: () => run((s) => answerChoice(s, pick!)) },
      };
    }
    if (state.phase === 'fellowship_found') return flowView(flow?.kind === 'found' ? flow : { kind: 'found', at: null });
    if (state.phase === 'fellowship_phase') {
      if (flow) return flowView(flow);
      const gate = gateInReach(state);
      const guides = getEligibleGuides(state);
      const rests = canRestAgain(state);
      const shows = canDeclare(state) && f.progress > 0;
      const gifts: Partial<Record<CompanionId, string>> = { gandalf_grey: 'Brings a new card when you play one with an Event die.', strider: 'Hides the Fellowship with any die.' };
      return {
        prompt: gate ? 'The Fellowship can enter Mordor now.' : rests ? `Before the dice: does the Fellowship rest in ${placeName(f.regionId)}?` : shows ? 'Before the dice: does the Fellowship show itself?' : guides.length > 1 ? 'Before the dice: who guides the Fellowship?' : 'Before the dice: nothing to do for the Fellowship.',
        look: ringPlaces(state),
        body: (
          <>
            <Options list={[
              ...(gate ? [{
                id: 'mordor', label: 'Enter Mordor', detail: `Through ${placeName(gate)}. Then five steps to Mount Doom.`, main: true,
                run: () => sure('Enter Mordor?', `The Fellowship leaves the map and needs five steps to Mount Doom. From now on every step draws a Hunt tile, and whoever stays put for a round takes 1 Corruption. The Ring-bearers have ${f.corruption} of 12.`, 'Enter Mordor', enterMordor, true),
              }] : []),
              rests ? {
                id: 'rest', label: `Rest in ${placeName(f.regionId)}`, detail: `1 Corruption less. The Ring-bearers have ${f.corruption} of 12.`, main: true, run: () => run((s) => declareFellowship(s, f.regionId)),
              } : {
                id: 'show', label: 'Show where it is', detail: `Rest and wake up a nation, up to ${count(f.progress, 'step')} from ${placeName(f.regionId)}.`,
                lock: f.mordorStep !== null ? 'It is in Mordor.' : f.revealed ? 'It was found already.' : f.progress === 0 ? 'It has not moved since it was last seen.' : shows ? null : 'Only once in a round.', run: () => step({ kind: 'show', at: null }),
              },
              ...(guides.length > 1 ? guides.map((who): Option => ({
                id: `guide ${who}`, label: `${COMPANIONS[who].name} guides`, detail: gifts[who] ?? 'He leads the way.', picked: f.guideId === who, sign: <Portrait who={who} />,
                run: () => { if (f.guideId !== who) run((s) => changeFellowshipGuide(s, who)); },
              })) : []),
            ]} />
          </>
        ),
        go: { label: f.revealed || f.mordorStep !== null || f.progress === 0 ? 'Go on to the dice' : 'Stay hidden', run: () => run(endFellowshipPhase) },
      };
    }
    if (state.phase === 'hunt_allocation') {
      const { min, max } = getHuntAllocationBounds(state);
      const n = Math.max(min, Math.min(max, eyes ?? Math.max(min, 1)));
      return {
        prompt: 'How many dice search for the Ring?', look: ringPlaces(state),
        body: (
          <>
            <div className="wr-numbers" role="group" aria-label="Dice for the Hunt Box">
              {Array.from({ length: max - min + 1 }, (_, i) => min + i).map((v) => <button key={v} type="button" aria-pressed={v === n} onClick={() => setMine({ key, flow, note: null, eyes: v })}>{v}</button>)}
            </div>
            <Text>They go into the Hunt Box and search whenever the Fellowship moves. You roll the other {getDiceCountForSide(state, 'shadow') - n} dice, and every Eye among them goes there too.</Text>
            <Text quiet>{min > 0 ? 'At least 1, because the Fellowship moved in the last round. ' : ''}At most {max}: one for each companion with the Ring.</Text>
          </>
        ),
        go: { label: n === 0 ? 'Roll all dice' : `Put ${n} in and roll`, run: () => run((s) => confirmHuntAllocation(s, n)) },
      };
    }
    if (!choosing) return { prompt: '' };
    if (second) return marchView(flow?.kind === 'march' ? flow : { kind: 'march', from: null, at: null, keepOne: false });
    if (flow) return flowView(flow);
    if (free) return { prompt: 'You can play one more Character card, without a die.', body: <Text quiet>Tap a card in your hand to read it.</Text>, go: { label: 'No more cards', run: () => run(endFreeCard) } };
    if (!die) return { prompt: 'Your turn. Choose one of your dice.' };
    return { prompt: `${FACE_NAME[die.face]} die: what do you do?`, body: <Options list={actionList()} /> };
  };

  const view: View = phaseView();
  const { places, picked = [], from = null } = view;
  const marks: MapMarks = places ? { targets: places, picked, from } : NOBODY;
  const look = view.look && { key: `${key} ${flow?.kind}`, ids: view.look };
  const focusIds = picked.length > 0 ? picked : [...(places?.keys() ?? [])];
  return {
    ...view, note, marks, diceFor, cardProblem, playCard, marchFrom, active: side !== null && view.prompt !== '',
    picking: Boolean(places), focus: places && places.size > 0 ? { key: `${key} ${from} ${focusIds.join()}`, ids: focusIds, anchor: from } : look ?? null,
    dice: choosing && !second && !free ? { list: own, chosen: die, choose: (d) => { setDieId(d.id); step(null); } } : null,
    onRegion: (id) => {
      if (!places || !view.tap) return false;
      if (places.has(id)) view.tap(id);
      else say(view.closed?.get(id) ? `${capital(placeName(id))}: ${view.closed.get(id)}` : `${capital(placeName(id))} cannot be chosen now.`);
      return true;
    },
  };
}

/** Which dice play a card with this sign: "a Character die, an Event die or a Will of the West die". */
export function faceWords(side: Side, icon: ActionDieFace): string {
  const dice = [
    ...(icon === 'character' ? ['a Character die'] : icon === 'muster' ? ['a Muster die'] : side === 'shadow' ? ['an Army die'] : []),
    ...(icon === 'character' ? [] : ['a Muster or Army die']), 'an Event die', ...(side === 'fp' ? ['a Will of the West die'] : []),
  ];
  return `${dice.slice(0, -1).join(', ')} or ${dice.at(-1)}`;
}
