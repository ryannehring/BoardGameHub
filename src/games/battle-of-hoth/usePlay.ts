import { useMemo, useState } from 'react';
import { NO_MARKS, type BoardMarks } from './HothBoard';
import {
  airReady, attackUnit, callAirSupport, canEvacuate, canExit, canLeaveOfficer, canPassForAttrition, canSkipDeploy, cancelAim, canUndoCommand, cardDef, cardLabel, cardPlayable, chooseAimTarget, chooseReconCard,
  chooseSection, confirmFleet, deployUnit, discardRidgeCard, drawInstead, endTurn, evacuateOfficer, exitUnit, fireIonCannon, hexKey, keepRoll, leaveOfficer, legalDeployHexes,
  lockMovement, lockOrders, moveUnit, orderLimit, passForAttrition, playCampaign, playCommand, reachableHexes, resolveStrike, retreatHexes, retreatUnit, rollAgain, SCENARIO_BY_ID, skipBreakthrough,
  skipDeploy, supportBlock, takeBreakthrough, takeDiscard, toggleOrder, undoCommand, unitById, UNIT_STATS,
  type FieldUnit, type HothState, type Section, type StepResult,
} from './hothEngine';
import { canGoBack, nobodyFires, previewCard, readyUnits, sectionReach, shotChoices, type ShotChoice } from './plan';
import { count } from './story';

/** Something picked on this screen. It is over as soon as `step` changes. */
export function useChoice<T>(step: string, start: T): [T, (next: T) => void] {
  const [choice, setChoice] = useState({ step, value: start });
  return [choice.step === step ? choice.value : start, (value) => setChoice({ step, value })];
}

/** A button. The label is its key: a new meaning is a new button, so a second tap never hits it by accident. */
export interface Act {
  label: string;
  run: () => void;
  disabled?: boolean;
  /** It takes a step back that the others have seen. */
  undo?: boolean;
}

export interface Question {
  title: string;
  text: string;
  yes: string;
  run: () => void;
}

export interface Play {
  canAct: boolean;
  /** What to do now, in one or two sentences. */
  prompt: string;
  marks: BoardMarks;
  main: Act | null;
  back: Act | null;
  more: Act[];
  /** Cards to choose from right now, and what is picked. */
  cards: { from: 'hand' | 'discard' | 'recon' | null; picked: ReadonlySet<string>; pick: (uid: string) => void };
  /** The card that is being read, and what it would do. */
  reading: { uid: string; note: string; playable: boolean } | null;
  read: (uid: string | null) => void;
  unit: FieldUnit | null;
  chooseUnit: (id: string | null) => void;
  shots: readonly ShotChoice[];
  shot: ShotChoice | null;
  aimAt: (id: string | null) => void;
  parts: { id: Section; label: string; units: number; run: () => void }[] | null;
  support: { uid: string; block: string | null; use: () => void }[];
  dice: { again: (dice: number[]) => void; keep: (restOfTurn: boolean) => void };
  tapHex: (col: number, row: number) => void;
  question: Question | null;
  setQuestion: (question: Question | null) => void;
  problem: string | null;
}

const ok = (state: HothState): StepResult => ({ ok: true, state });
const NOTHING: ReadonlySet<string> = new Set();

/** One player’s side of the table: what can be done now, what is picked so far, and what to tell them. */
export function usePlay(
  state: HothState,
  seat: 0 | 1 | null,
  canAct: boolean,
  act: (move: (now: HothState) => StepResult) => void
): Play {
  const { phase, aim, shot: falling } = state;
  const actor = state.players[state.active];
  const player = seat === null ? null : state.players[seat];
  const step = [
    seat, state.turn, phase, aim, state.breakthrough?.unitId, state.attacked.length, Object.keys(state.moved).length, state.relocatedIds.length, state.incursionId,
    state.lastRoll?.rollId, state.deploy?.remaining, state.strike?.targetsLeft, falling?.steps, state.units.length,
  ].join();
  const [cardId, setCard] = useChoice<string | null>(step, null);
  const [picked, setPicked] = useChoice<ReadonlySet<string>>(step, NOTHING);
  const [unitId, setUnit] = useChoice<string | null>(step, null);
  const [spotId, setSpot] = useChoice<string | null>(`${step} ${unitId}`, null);
  const [question, setQuestion] = useChoice<Question | null>(step, null);
  const [problem, setProblem] = useChoice<string | null>(`${step} ${cardId} ${unitId} ${spotId}`, null);
  /** The table before each step of this turn that can be taken back. */
  const [past, setPast] = useState<readonly HothState[]>([]);

  const commit = (move: (now: HothState) => StepResult) => {
    const tried = move(state);
    if (!tried.ok) return setProblem(tried.error);
    // A second tap takes an order back, so that is no step of its own.
    const isStep = canGoBack(state, tried.state) && !(phase === 'order' && tried.state.phase === 'order');
    setPast([...past.filter((then) => canGoBack(then, tried.state)), ...(isStep ? [state] : [])]);
    act(move);
  };

  // ---- What can be tapped ----
  const reading = useMemo(() => {
    if (!canAct || phase !== 'play' || aim || !cardId || !player?.hand.includes(cardId)) return null;
    return { uid: cardId, playable: cardPlayable(state, cardId), ...previewCard(state, cardId) };
  }, [state, phase, aim, canAct, cardId, player]);
  const ready = useMemo(() => (canAct ? readyUnits(state) : []), [state, canAct]);
  const unit = (canAct && unitId && ready.includes(unitId) && unitById(state, unitId)) || null;
  const walks = phase === 'move' || phase === 'relocate';
  const ways = useMemo(() => {
    if (!canAct || aim) return [];
    if (state.breakthrough) return [{ ...state.breakthrough, rushed: false }];
    if (walks) return unitId ? reachableHexes(state, unitId) : [];
    const hexes = phase === 'retreat' ? retreatHexes(state) : phase === 'deploy' ? legalDeployHexes(state) : [];
    return hexes.map((hex) => ({ ...hex, rushed: false }));
  }, [state, phase, aim, walks, canAct, unitId]);
  const shots = useMemo(() => (!canAct || aim ? [] : phase === 'strike' ? shotChoices(state, null) : phase === 'battle' && unitId ? shotChoices(state, unitId) : []), [state, phase, aim, canAct, unitId]);
  const shot = shots.find((s) => s.id === spotId) ?? null;
  const way = ways.find((hex) => hexKey(hex.col, hex.row) === spotId) ?? null;
  const aimed = aim && ready.includes(spotId ?? '') ? unitById(state, spotId!) ?? null : null;
  const pickedSpot = shot ?? way ?? aimed;
  const marks: BoardMarks = !canAct ? NO_MARKS : {
    lit: new Set(reading ? reading.units : ready),
    targets: new Set(shots.map((s) => s.id)),
    hexes: new Map(ways.map((hex) => [hexKey(hex.col, hex.row), hex.rushed && phase === 'move' ? 'rush' as const : 'go' as const])),
    unitId: phase === 'retreat' ? falling?.targetId ?? null : state.breakthrough?.unitId ?? unit?.id ?? null,
    pickedKey: pickedSpot ? hexKey(pickedSpot.col, pickedSpot.row) : null,
  };

  const tapHex = (col: number, row: number) => {
    if (!canAct) return;
    const key = hexKey(col, row);
    const here = state.units.find((u) => u.col === col && u.row === row);
    if (aim) return setSpot(here && ready.includes(here.id) ? here.id : null);
    if (phase === 'order') {
      if (here && ready.includes(here.id)) commit((now) => toggleOrder(now, here.id));
      return;
    }
    if (walks) {
      if (ways.some((hex) => hexKey(hex.col, hex.row) === key)) return commit((now) => moveUnit(now, unitId!, col, row));
    } else if (ways.some((hex) => hexKey(hex.col, hex.row) === key)) return state.breakthrough ? commit(takeBreakthrough) : setSpot(key);
    const target = shots.find((s) => s.col === col && s.row === row);
    if (target) return setSpot(target.id);
    if (here && ready.includes(here.id)) return setUnit(here.id === unitId ? null : here.id);
    if (unitId) setUnit(null);
    else setSpot(null);
  };

  // ---- Words and buttons ----
  const mission = SCENARIO_BY_ID[state.setup.scenarioId];
  let prompt = '';
  let main: Act | null = null;
  let back: Act | null = null;
  const more: Act[] = [];
  let from: Play['cards']['from'] = null;
  const firstPick = [...picked][0];
  const button = (label: string, move: (now: HothState) => StepResult, disabled = false): Act => ({ label, disabled, run: () => commit(move) });
  const ask = (label: string, q: Omit<Question, 'run'>, move: (now: HothState) => StepResult): Act => ({ label, run: () => setQuestion({ ...q, run: () => { setQuestion(null); commit(move); } }) });
  const armed = phase === 'battle' && !state.breakthrough ? ready.length : 0;
  const stillArmed = `${count(armed, 'unit')} can still fire.`;

  if (aim) {
    const card = state.aimCard ? cardDef(state.aimCard).name.replace(/!$/, '') : 'Support card';
    prompt = `${card}: ${
      aim === 'reserve' ? 'tap one of the lit units. It gets all its figures back.'
        : aim === 'desperate' ? 'tap a lit unit with 1 figure left. It rolls 2 extra dice.'
        : aim === 'scout' ? 'tap 1 more infantry unit. It may act, too.'
        : 'tap a lit unit that has fired. It moves and fires again.'
    }`;
    if (aimed) main = button(`Use it on the ${UNIT_STATS[aimed.kind].name}`, (now) => chooseAimTarget(now, aimed.id));
    back = button('Not now', cancelAim);
  } else {
    switch (phase) {
      case 'play': {
        from = 'hand';
        const playable = actor.hand.filter((uid) => cardPlayable(state, uid));
        const ion = mission.ion && actor.side === 'rebel' && state.ionCharge >= mission.ion.need;
        const air = airReady(state);
        const pass = canPassForAttrition(state);
        if (reading) {
          const { name } = cardLabel(reading.uid);
          const play = (now: HothState) => playCommand(now, reading.uid);
          prompt = reading.note;
          main = reading.playable ? button(`Play ${name}`, play)
            : playable.length > 0 ? ask('Swap it for a new card', { title: 'Swap this card?', text: `Your turn is over then, and ${playable.length === 1 ? 'one other card of yours still reaches' : 'other cards of yours still reach'} a unit.`, yes: 'Swap it' }, play)
            : button('Swap it for a new card', play);
          back = { label: 'Back', run: () => setCard(null) };
        } else if (actor.hand.length === 0) {
          prompt = 'You have no card left. Draw one, and your turn is over.';
          main = button('Draw a card', drawInstead);
        } else {
          prompt = ion ? `Play a card, or fire the ion cannon instead: it brings you ${count(mission.ion!.medals, 'medal')}.`
            : air ? 'Play a card, or bring in two Snowspeeder units instead.'
            : playable.length === 0 ? 'None of your cards reaches a unit. Swap one for a new card.'
            : pass ? 'Play a card, or pass: all your cards go, and you draw one fewer.'
            : 'Your turn. Tap a card to read it, then play one.';
        }
        if (reading) break;
        if (ion) more.push(button('Fire the ion cannon', fireIonCannon));
        if (air) more.push(button('Bring in Snowspeeders', callAirSupport));
        if (pass) {
          const n = actor.hand.length;
          more.push(ask('Pass', { title: 'Pass this turn?', text: `All your ${n} cards go, you draw ${n - 1} new ${n === 2 ? 'one' : 'ones'}, and your turn is over.`, yes: 'Pass' }, passForAttrition));
        }
        break;
      }
      case 'choose-section':
        prompt = 'Which part of the map gets this order: left, center or right?';
        break;
      case 'order': {
        const n = state.orderedIds.length;
        const limit = orderLimit(state);
        const most = Math.min(limit, ready.length);
        prompt = n === 0 ? `Tap ${most === 1 ? 'a lit unit. Only it may' : `up to ${most} lit units. Only they may`} act in this turn.`
          : n >= most ? `All set. Go on, or tap a unit to take its order back.`
          : `${n} of ${most} chosen. Tap another unit, or go on.`;
        main = button(n === 0 ? 'Choose a unit first' : `Go on with ${count(n, 'unit')}`, lockOrders, n === 0);
        break;
      }
      case 'move':
        if (unit) {
          const rush = ways.some((hex) => hex.rushed);
          const leave = canExit(state, unit.id);
          const rescue = canEvacuate(state, unit.id);
          prompt = rescue ? 'This unit can bring the officer to safety here. That wins the battle!'
            : leave ? 'This unit can leave the map here. That counts for your mission goal.'
            : rush && ways.every((hex) => hex.rushed) ? `Tap an orange hex. ${nobodyFires(state) ? 'Nobody fires in this turn.' : 'The unit cannot fire afterwards.'}`
            : rush ? 'Tap a hex. Green: it can still fire. Orange: it cannot fire afterwards.'
            : 'Tap a green hex.';
          if (rescue) main = button('Bring the officer to safety', (now) => evacuateOfficer(now, unit.id));
          else if (leave) main = button('Leave the map', (now) => exitUnit(now, unit.id));
        } else if (nobodyFires(state)) {
          const end = (now: HothState): StepResult => {
            const moved = lockMovement(now);
            return moved.ok ? endTurn(moved.state) : moved;
          };
          prompt = ready.length > 0 ? 'Tap a lit unit to move it. Nobody fires in this turn.' : 'Everybody has moved. End your turn.';
          if (ready.length > 0) more.push(ask('End your turn', { title: 'End your turn already?', text: `${count(ready.length, 'unit')} can still move.`, yes: 'End your turn' }, end));
          else main = button('End your turn', end);
        } else {
          prompt = ready.some((id) => canExit(state, id) || canEvacuate(state, id)) ? 'Tap a lit unit to move it. The one on a marked hex can leave the map.'
            : ready.length > 0 ? 'Tap a lit unit to move it, or go on to the attacks.' : 'Everybody has moved. Go on to the attacks.';
          main = button('Go on to the attacks', lockMovement);
        }
        if (canLeaveOfficer(state)) more.push(button('Leave the officer here', leaveOfficer));
        break;
      case 'battle':
        if (state.breakthrough) {
          const stops = ['rocks', 'building', 'wreckage'].includes(state.terrain[hexKey(state.breakthrough.col, state.breakthrough.row)] ?? 'open');
          prompt = `The hex is free. Your unit may move in${stops ? '. It cannot fire again there.' : ' and fire once more.'}`;
          main = button('Move in', takeBreakthrough);
          more.push(button('Stay here', skipBreakthrough));
        } else if (unit) {
          prompt = shot ? 'Check the odds, then fire.' : `Tap a red target. ${shots.length === 1 ? '1 is' : `${shots.length} are`} in range.`;
          if (shot) main = button(`Fire ${count(shot.odds?.dice ?? 0, 'die', 'dice')}`, (now) => attackUnit(now, unit.id, shot.id));
        } else {
          const again = state.attacked.length > 0 && !state.fallbackOrder && Boolean(state.pendingCardId && cardDef(state.pendingCardId).moveAfterAttack);
          const label = again ? 'Go on to the last moves' : 'End your turn';
          prompt = armed > 0 ? 'Tap a lit unit, then the enemy it fires at.'
            : state.attacked.length > 0 ? `Nobody has a target any more. ${again ? 'Go on.' : 'End your turn.'}`
            : `${nobodyFires(state) ? 'Nobody fires in this turn' : 'No enemy is in range'}. ${again ? 'Go on.' : 'End your turn.'}`;
          if (armed > 0) more.push(ask(label, { title: 'Go on without firing?', text: stillArmed, yes: label }, endTurn));
          else main = button(label, endTurn);
        }
        break;
      case 'reroll':
        prompt = 'Let’s Finish This! Tap the dice that you want to roll again, or keep them.';
        break;
      case 'retreat': {
        const name = falling ? UNIT_STATS[unitById(state, falling.targetId)?.kind ?? 'echo'].name : 'units';
        const steps = falling?.steps ?? 1;
        prompt = way ? 'Fall back to this hex? You cannot take it back.' : `Your ${name} fall back${steps > 1 ? ` ${steps} hexes` : ''}. Tap a green hex.`;
        if (way) main = button('Fall back here', (now) => retreatUnit(now, way.col, way.row));
        break;
      }
      case 'relocate':
        prompt = unit ? 'Tap a green hex.' : ready.length > 0 ? 'Units that fired may still move 1 hex. Tap one, or end your turn.' : 'Everybody has moved. End your turn.';
        if (!unit) main = button('End your turn', endTurn);
        break;
      case 'strike': {
        const left = state.strike?.targetsLeft ?? 1;
        prompt = shot ? 'Check the odds, then roll.' : `Tap an enemy unit to strike it.${left > 1 ? ` ${left} strikes left.` : ''}`;
        if (shot) main = button(`Roll ${count(shot.odds?.dice ?? state.strike?.dice ?? 2, 'die', 'dice')}`, (now) => resolveStrike(now, shot.id));
        break;
      }
      case 'fleet': {
        from = 'hand';
        const n = picked.size;
        prompt = 'Tap up to 3 cards you do not want. You draw one more than you give away.';
        main = button(n === 0 ? 'Keep them all, draw 1' : `Swap ${n}, draw ${n + 1}`, (now) => confirmFleet(now, [...picked]));
        break;
      }
      case 'draw':
        prompt = state.players[state.active].campaign.some((uid) => !supportBlock(state, uid))
          ? 'Your turn is over. Draw a card, or play Special Orders to take one back.' : 'Your turn is over. Draw a card.';
        main = button('Draw a card', endTurn);
        break;
      case 'pick-discard':
        from = 'discard';
        prompt = 'Take 1 card from your discard pile instead of drawing.';
        if (firstPick) main = button(`Take ${cardLabel(firstPick).name}`, (now) => takeDiscard(now, firstPick));
        break;
      case 'pick-recon':
        from = 'recon';
        prompt = `You drew ${state.reconChoices.length} cards. Keep 1 of them.`;
        if (firstPick) main = button(`Keep ${cardLabel(firstPick).name}`, (now) => chooseReconCard(now, firstPick));
        break;
      case 'deploy': {
        const left = state.deploy?.remaining ?? 1;
        prompt = state.deploy?.kind === 'air' ? `Tap a green hex to bring in Snowspeeders. ${count(left, 'unit')} left.`
          : state.deploy?.kind === 'respawn' ? 'Tap a green hex to bring your Snowtroopers back.'
          : 'Tap a green hex next to an AT-AT to land Snowtroopers, or skip it.';
        if (way) {
          prompt = 'Bring them in on this hex?';
          main = button('Bring them in here', (now) => deployUnit(now, way.col, way.row));
        }
        if (canSkipDeploy(state)) more.push(button('Skip it', skipDeploy));
        break;
      }
      case 'ridge-discard':
        from = 'hand';
        prompt = 'You lost the ridge. Give away 1 card.';
        if (firstPick) main = button(`Give away ${cardLabel(firstPick).name}`, (now) => discardRidgeCard(now, firstPick));
        break;
      default:
        break;
    }
  }

  // ---- Back: first what is picked, then the last step ----
  const then = [...past].reverse().find((old) => canGoBack(old, state));
  if (!back && canAct) {
    if (pickedSpot) back = { label: 'Choose again', run: () => setSpot(null) };
    else if (unit) back = { label: 'Another unit', run: () => setUnit(null) };
    else if (canUndoCommand(state) && (!then || then.phase === 'play')) back = { ...button(state.strike?.card && cardDef(state.strike.card).campaign ? 'Do not use it now' : 'Another card', undoCommand), undo: true };
    else if (then) back = { label: 'Undo', undo: true, run: () => { setPast(past.slice(0, past.indexOf(then))); act((now) => (canGoBack(then, now) ? ok(then) : { ok: false, error: 'It is too late for that.' })); } };
  }

  const pickCard = (uid: string) => {
    if (!canAct || !from) return;
    if (phase === 'play') return setCard(uid === cardId ? null : uid);
    if (phase !== 'fleet') return setPicked(new Set(picked.has(uid) ? [] : [uid]));
    if (picked.has(uid)) return setPicked(new Set([...picked].filter((id) => id !== uid)));
    if (picked.size < 3) setPicked(new Set([...picked, uid]));
    else setProblem('3 cards at most.');
  };
  const playSupport = (uid: string) => {
    const play = (now: HothState) => playCampaign(now, uid);
    if (cardDef(uid).campaign === 'special-orders' && armed > 0) {
      setQuestion({ title: 'End your turn now?', text: `Special Orders ends it, and ${stillArmed}`, yes: 'End it', run: () => { setQuestion(null); commit(play); } });
    } else commit(play);
  };

  return {
    canAct, prompt, marks, more: canAct ? more : [],
    main: canAct ? main : null,
    back: canAct ? back : null,
    cards: { from: canAct ? from : null, picked: phase === 'play' ? new Set(cardId ? [cardId] : []) : picked, pick: pickCard },
    reading, read: setCard, unit, chooseUnit: setUnit, shots, shot, aimAt: setSpot,
    parts: canAct && phase === 'choose-section' ? sectionReach(state).map(({ id, label, units }) => ({ id, label, units: units.length, run: () => commit((now) => chooseSection(now, id)) })) : null,
    support: (player?.campaign ?? []).map((uid) => ({ uid, block: canAct ? supportBlock(state, uid) : 'Only in your own turn.', use: () => playSupport(uid) })),
    dice: { again: (dice) => commit((now) => rollAgain(now, dice)), keep: (restOfTurn) => commit((now) => keepRoll(now, restOfTurn)) },
    tapHex, question: canAct ? question : null, setQuestion, problem,
  };
}
