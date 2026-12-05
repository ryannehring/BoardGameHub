import { shuffleArray } from '../engine/powers';
import {
  ALL_FIGHT_CARDS,
  FIGHTERS,
  MILADY_INITIAL_SCHEMES,
  SCHEME_LABELS,
} from './fighters';
import {
  ClashSummary,
  DeckSlot,
  FighterId,
  FighterRuntimeState,
  SchemeKind,
  TagTeamConfig,
  TagTeamLogEntry,
  TagTeamPlayerState,
  TagTeamState,
} from './types';

function cloneTagState(state: TagTeamState): TagTeamState {
  return structuredClone(state);
}

function addTagLog(
  state: TagTeamState,
  category: TagTeamLogEntry['category'],
  message: string
): void {
  state.log.unshift({
    id: `tt_${state.round}_${state.fightTurnIndex}_${state.log.length}`,
    round: state.round,
    category,
    message,
  });
  if (state.log.length > 160) state.log.length = 160;
}

function nextSlotUid(state: TagTeamState): string {
  state.nextUid += 1;
  return `slot_${state.nextUid}`;
}

function makeFighterRuntime(
  fighterId: FighterId,
  rng: () => number
): FighterRuntimeState {
  const def = FIGHTERS[fighterId];
  const base: FighterRuntimeState = {
    fighterId,
    hp: def.maxHp,
    maxHp: def.maxHp,
    power: def.startingPower,
    aflameTokens: 0,
    concentrationTokens: 0,
  };

  if (fighterId === 'bodvar') {
    base.rage = 0;
    base.isBear = false;
  } else if (fighterId === 'ching-shih') {
    base.ships = 0;
  } else if (fighterId === 'joan') {
    base.divineVoice = 0;
  } else if (fighterId === 'mephisto') {
    base.serpentSide = 'white';
  } else if (fighterId === 'milady') {
    base.schemeBag = shuffleArray(MILADY_INITIAL_SCHEMES, rng);
    base.plantedSchemes = [];
  } else if (fighterId === 'the-golem') {
    base.hasGolemToken = true;
  } else if (fighterId === 'the-wild-bunch') {
    base.hasSheriffToken = true;
  } else if (fighterId === 'the-fey-folk') {
    base.feySprites = [3, 4, 5];
    base.feySpirits = 1; // starts with 1 base Spirit; 3 sprites falling -> 4 total!
    base.hp = 12;
  }

  return base;
}

export function createTagTeamGame(
  config: TagTeamConfig,
  rng: () => number = Math.random
): TagTeamState {
  let uidCounter = 0;
  const genUid = () => {
    uidCounter += 1;
    return `slot_${uidCounter}`;
  };

  const buildPlayer = (
    idx: 0 | 1,
    cfg: TagTeamConfig['players'][0]
  ): TagTeamPlayerState => {
    const f0 = makeFighterRuntime(cfg.fighterIds[0], rng);
    const f1 = makeFighterRuntime(cfg.fighterIds[1], rng);

    // Apply Partner starting Power bonus (e.g. The Wild Bunch gives Partner +1 Power at setup!)
    const d0 = FIGHTERS[f0.fighterId];
    const d1 = FIGHTERS[f1.fighterId];
    if (d0.partnerStartingPowerBonus) f1.power += d0.partnerStartingPowerBonus;
    if (d1.partnerStartingPowerBonus) f0.power += d1.partnerStartingPowerBonus;

    // Build Starting Cards (1 copy of each fighter's starting card) + 18-card Build Deck
    const buildPool: string[] = [];
    const startingSlots: DeckSlot[] = [];

    for (const def of [d0, d1]) {
      let tookStart = false;
      for (const card of def.cards) {
        for (let c = 0; c < card.copies; c++) {
          if (card.isStartingCard && !tookStart) {
            tookStart = true;
            startingSlots.push({
              uid: genUid(),
              cardId: card.id,
              revealedEver: false,
            });
          } else {
            buildPool.push(card.id);
          }
        }
      }
    }

    return {
      id: `p_${idx + 1}`,
      name: cfg.name.trim() || `Player ${idx + 1}`,
      isAi: Boolean(cfg.isAi),
      fighters: [f0, f1],
      activeFighterIndex: 0,
      fightDeck: startingSlots,
      buildDeck: shuffleArray(buildPool, rng),
      buildOptions: [],
      buildLocked: false,
      pendingInstantBonus: null,
      doubleNextTurn: false,
      shangoSupplyAflame: 5,
      wongSupplyConcentration: 2,
    };
  };

  const state: TagTeamState = {
    round: 1,
    phase: 'fight',
    fightTurnIndex: 0,
    players: [
      buildPlayer(0, config.players[0]),
      buildPlayer(1, config.players[1]),
    ],
    lastClash: null,
    roundClashes: [],
    winnerIndex: null,
    winReason: null,
    log: [],
    nextUid: uidCounter,
  };

  addTagLog(
    state,
    'system',
    `Match started! ${state.players[0].name} (${FIGHTERS[config.players[0].fighterIds[0]].name} & ${FIGHTERS[config.players[0].fighterIds[1]].name}) vs ${state.players[1].name} (${FIGHTERS[config.players[1].fighterIds[0]].name} & ${FIGHTERS[config.players[1].fighterIds[1]].name})!`
  );

  return state;
}

// Allow swapping starting 2 cards before Clash #1 of Round 1!
export function swapStartingOrder(
  state: TagTeamState,
  playerIndex: 0 | 1
): TagTeamState {
  if (state.round !== 1 || state.phase !== 'fight' || state.fightTurnIndex > 0) {
    return state;
  }
  const next = cloneTagState(state);
  const deck = next.players[playerIndex].fightDeck;
  if (deck.length === 2) {
    [deck[0], deck[1]] = [deck[1], deck[0]];
  }
  return next;
}

export function isFightRoundFinished(state: TagTeamState): boolean {
  if (state.phase !== 'fight') return false;
  const minLen = Math.min(
    state.players[0].fightDeck.length,
    state.players[1].fightDeck.length
  );
  return state.fightTurnIndex >= minLen;
}

function getFighterIdx(player: TagTeamPlayerState, fid: FighterId): 0 | 1 {
  return player.fighters[0].fighterId === fid ? 0 : 1;
}

function findSheriffHolder(state: TagTeamState): { side: 0 | 1; fIdx: 0 | 1 } | null {
  for (const s of [0, 1] as const) {
    for (const fi of [0, 1] as const) {
      if (state.players[s].fighters[fi].hasSheriffToken) {
        return { side: s, fIdx: fi };
      }
    }
  }
  return null;
}

function giveSheriffToken(
  state: TagTeamState,
  toSide: 0 | 1,
  toFIdx: 0 | 1
): void {
  for (const s of [0, 1] as const) {
    for (const fi of [0, 1] as const) {
      state.players[s].fighters[fi].hasSheriffToken = false;
    }
  }
  state.players[toSide].fighters[toFIdx].hasSheriffToken = true;
}

function cardIsBlock(cardId: string, flipped?: boolean): boolean {
  if (flipped) return false;
  const c = ALL_FIGHT_CARDS[cardId];
  return Boolean(c && c.tags.includes('block'));
}

function cardIsCancel(cardId: string): boolean {
  return cardId === 'brijit_black_rooster' || cardId === 'fey_entanglement';
}

interface PendingAttack {
  attackerSide: 0 | 1;
  attackerFighter: FighterRuntimeState;
  targetSide: 0 | 1;
  targetFIdx: 0 | 1;
  power: number;
  sourceCardId: string;
}

// Move HP step-by-step respecting official STOP spaces, Maman Brijit's double-KO/Resurrect, Fey Folk's 3-sprite tracks, and Health Track Icons!
function applyHpChangeWithTrack(
  fighter: FighterRuntimeState,
  partner: FighterRuntimeState,
  delta: number,
  notes: string[],
  onUnleashMilady: () => void
): void {
  if (delta === 0) return;
  const def = FIGHTERS[fighter.fighterId];

  // Special case: The Fey Folk (3 separate sprites: [3, 4, 5] HP, no spill!)
  if (fighter.fighterId === 'the-fey-folk' && fighter.feySprites) {
    if (delta < 0) {
      const dmg = -delta;
      // Hit first living sprite (index 0 -> 1 -> 2); excess damage does NOT spill!
      const aliveIdx = fighter.feySprites.findIndex((hp) => hp > 0);
      if (aliveIdx !== -1) {
        const before = fighter.feySprites[aliveIdx];
        const after = Math.max(0, before - dmg);
        fighter.feySprites[aliveIdx] = after;
        if (after === 0 && before > 0) {
          fighter.feySpirits = Math.min(4, (fighter.feySpirits ?? 1) + 1);
          partner.power += 1;
          notes.push(
            `A Fey Folk sprite became a Spirit (${fighter.feySpirits}/4 Spirits)! Partner gained +1 Power!`
          );
        }
      }
    } else if (delta > 0) {
      // Heal the highest-max damaged living sprite
      const maxes = [3, 4, 5];
      for (let i = 2; i >= 0; i--) {
        if (fighter.feySprites[i] > 0 && fighter.feySprites[i] < maxes[i]) {
          fighter.feySprites[i] = Math.min(
            maxes[i],
            fighter.feySprites[i] + delta
          );
          break;
        }
      }
    }
    fighter.hp =
      fighter.feySprites[0] + fighter.feySprites[1] + fighter.feySprites[2];
    return;
  }

  // Already KO'd cannot heal
  if (fighter.hp <= 0 && delta > 0 && fighter.fighterId !== 'maman-brijit') {
    return;
  }

  const icons = fighter.isBear ? {} : def.healthTrackIcons;
  const minFloor = fighter.fighterId === 'maman-brijit' ? -2 : 0;
  const step = delta > 0 ? 1 : -1;
  const stepsTotal = Math.abs(delta);
  const triggeredIcons: string[] = [];

  for (let s = 0; s < stepsTotal; s++) {
    const nextHp = fighter.hp + step;
    if (nextHp > fighter.maxHp || nextHp < minFloor) break;
    fighter.hp = nextHp;

    const icon = icons[nextHp];
    if (icon === 'stop') {
      notes.push(`${def.name} hit a STOP space at ${nextHp} HP!`);
      break;
    } else if (icon) {
      triggeredIcons.push(icon);
    }
  }

  // Maman Brijit Immortal Resurrection: reaching -2 (past both KO spaces!) resurrects to 16 HP +1 Power!
  if (fighter.fighterId === 'maman-brijit' && fighter.hp <= -2) {
    fighter.hp = fighter.maxHp;
    fighter.power += 1;
    notes.push(
      `Maman Brijit overshot both KO spaces and RESURRECTED to ${fighter.maxHp} HP with +1 Power!`
    );
  }

  // Trigger all passed/landed Health Track icons simultaneously after movement!
  for (const icon of triggeredIcons) {
    if (icon === 'power_1') {
      fighter.power += 1;
      notes.push(`${def.name} Health Track triggered: +1 Power!`);
    } else if (icon === 'flip_serpent') {
      fighter.serpentSide = fighter.serpentSide === 'white' ? 'black' : 'white';
      notes.push(
        `Mephisto Health Track (8 HP) flipped Serpent Token to ${fighter.serpentSide.toUpperCase()}!`
      );
    } else if (icon === 'unleash_scheme') {
      notes.push(`Milady Health Track triggered: Unleash a Scheme!`);
      onUnleashMilady();
    }
  }
}

export function resolveNextClash(state: TagTeamState): TagTeamState {
  if (state.phase !== 'fight' || state.winnerIndex !== null) return state;
  if (isFightRoundFinished(state)) return state;

  const next = cloneTagState(state);
  const idx = next.fightTurnIndex;
  const p0 = next.players[0];
  const p1 = next.players[1];

  const slot0 = p0.fightDeck[idx];
  const slot1 = p1.fightDeck[idx];
  if (!slot0 || !slot1) return state;

  slot0.revealedEver = true;
  slot1.revealedEver = true;

  const c0 = ALL_FIGHT_CARDS[slot0.cardId];
  const c1 = ALL_FIGHT_CARDS[slot1.cardId];
  const cards = [c0, c1] as const;
  const slots = [slot0, slot1] as const;

  const aIdx: [0 | 1, 0 | 1] = [
    getFighterIdx(p0, c0.fighterId),
    getFighterIdx(p1, c1.fighterId),
  ];
  const partIdx: [0 | 1, 0 | 1] = [
    aIdx[0] === 0 ? 1 : 0,
    aIdx[1] === 0 ? 1 : 0,
  ];

  p0.activeFighterIndex = aIdx[0];
  p1.activeFighterIndex = aIdx[1];

  const activeF: [FighterRuntimeState, FighterRuntimeState] = [
    p0.fighters[aIdx[0]],
    p1.fighters[aIdx[1]],
  ];
  const partnerF: [FighterRuntimeState, FighterRuntimeState] = [
    p0.fighters[partIdx[0]],
    p1.fighters[partIdx[1]],
  ];

  // Snapshot start-of-turn Power, HP, Spirits, Reanimation flags
  const startPower: [number, number] = [activeF[0].power, activeF[1].power];
  const startPartnerPower: [number, number] = [
    partnerF[0].power,
    partnerF[1].power,
  ];
  const startSpirits: [number, number] = [
    activeF[0].feySpirits ?? 0,
    activeF[1].feySpirits ?? 0,
  ];
  const timesToApply: [number, number] = [
    p0.doubleNextTurn ? 2 : 1,
    p1.doubleNextTurn ? 2 : 1,
  ];
  p0.doubleNextTurn = false;
  p1.doubleNextTurn = false;

  const notes: string[] = [];

  if (timesToApply[0] === 2) notes.push(`${p0.name}’s Reanimation doubles ${c0.name}!`);
  if (timesToApply[1] === 2) notes.push(`${p1.name}’s Reanimation doubles ${c1.name}!`);

  // Step 1: Check Cancel cards (The Black Rooster / Entanglement)
  const cancelled: [boolean, boolean] = [false, false];
  const c0Cancels = cardIsCancel(c0.id);
  const c1Cancels = cardIsCancel(c1.id);
  if (c0Cancels) {
    cancelled[1] = true;
    notes.push(`${FIGHTERS[c0.fighterId].name}’s ${c0.name} CANCELLED ${c1.name}!`);
  }
  if (c1Cancels) {
    cancelled[0] = true;
    notes.push(`${FIGHTERS[c1.fighterId].name}’s ${c1.name} CANCELLED ${c0.name}!`);
  }

  // Track Fey Folk instant KO condition (All Legends Must Pass at 4 Spirits at start of turn)
  const feyKoTriggered: [boolean, boolean] = [false, false];

  // Accumulators
  const directDmg: [[number, number], [number, number]] = [
    [0, 0],
    [0, 0],
  ];
  const healAmt: [[number, number], [number, number]] = [
    [0, 0],
    [0, 0],
  ];
  const powerDelta: [[number, number], [number, number]] = [
    [0, 0],
    [0, 0],
  ];
  const ching20Override: [boolean, boolean] = [false, false]; // drops opp team to 1 HP!
  const attacks: PendingAttack[] = [];
  const hasBlock: [boolean, boolean] = [
    !cancelled[0] && cardIsBlock(c0.id, slot0.flipped),
    !cancelled[1] && cardIsBlock(c1.id, slot1.flipped),
  ];

  // Helper to advance Joan's 4-step Divine Voice loop
  const gainDivineVoice = (side: 0 | 1) => {
    const joan = activeF[side];
    const nextStep = ((joan.divineVoice ?? 0) + 1) % 4;
    joan.divineVoice = nextStep;
    if (nextStep === 1) {
      powerDelta[side][aIdx[side]] += 1;
      notes.push(`Joan’s Divine Voice (Step 1): Joan gains +1 Power!`);
    } else if (nextStep === 3) {
      powerDelta[side][partIdx[side]] += 1;
      notes.push(`Joan’s Divine Voice (Step 3): Partner gains +1 Power!`);
    } else {
      notes.push(`Joan advances Divine Voice (Step ${nextStep === 0 ? 4 : nextStep}).`);
    }
  };

  // Helper to place Aflame! token from Shango's supply
  const applyAflame = (shangoSide: 0 | 1, targetSide: 0 | 1, targetFIdx: 0 | 1) => {
    const shangoPlayer = next.players[shangoSide];
    if (shangoPlayer.shangoSupplyAflame > 0) {
      shangoPlayer.shangoSupplyAflame -= 1;
      const tgt = next.players[targetSide].fighters[targetFIdx];
      tgt.aflameTokens += 1;
      notes.push(
        `Shango placed an Aflame! token on ${FIGHTERS[tgt.fighterId].name} (${tgt.aflameTokens}/5)!`
      );
    }
  };

  // Helper for Milady Plant & Unleash Scheme
  const plantScheme = (side: 0 | 1) => {
    const milady = next.players[side].fighters.find(
      (f) => f.fighterId === 'milady'
    );
    if (!milady || !milady.schemeBag || !milady.plantedSchemes) return;
    if (milady.schemeBag.length > 0) {
      const drawn = milady.schemeBag.shift()!;
      milady.plantedSchemes.push(drawn);
      notes.push(
        `Milady planted a secret Scheme (${milady.plantedSchemes.length} planted).`
      );
    }
  };

  const unleashScheme = (side: 0 | 1, depth = 0) => {
    if (depth > 5) return;
    const opp: 0 | 1 = side === 0 ? 1 : 0;
    const miladyIdx = getFighterIdx(next.players[side], 'milady');
    const milady = next.players[side].fighters[miladyIdx];
    const mPartnerIdx: 0 | 1 = miladyIdx === 0 ? 1 : 0;
    if (!milady.plantedSchemes || milady.plantedSchemes.length === 0) {
      notes.push(`Milady had no planted Schemes to unleash!`);
      return;
    }
    const scheme: SchemeKind = milady.plantedSchemes.pop()!;
    notes.push(`Milady UNLEASHED Scheme: ${SCHEME_LABELS[scheme]}!`);

    switch (scheme) {
      case 'attack_both':
        attacks.push(
          {
            attackerSide: side,
            attackerFighter: milady,
            targetSide: opp,
            targetFIdx: aIdx[opp],
            power: milady.power,
            sourceCardId: 'scheme',
          },
          {
            attackerSide: side,
            attackerFighter: milady,
            targetSide: opp,
            targetFIdx: partIdx[opp],
            power: milady.power,
            sourceCardId: 'scheme',
          }
        );
        break;
      case 'partner_power_unleash':
        powerDelta[side][mPartnerIdx] += 1;
        unleashScheme(side, depth + 1);
        break;
      case 'partner_heal_6':
        healAmt[side][mPartnerIdx] += 6;
        break;
      case 'self_power_2':
        powerDelta[side][miladyIdx] += 2;
        break;
      case 'partner_power_2':
        powerDelta[side][mPartnerIdx] += 2;
        break;
      case 'poison_halve': {
        const oppActive = activeF[opp];
        const halveDmg = Math.max(1, Math.floor(oppActive.hp / 2));
        directDmg[opp][aIdx[opp]] += halveDmg;
        notes.push(
          `Milady’s POISON halves ${FIGHTERS[oppActive.fighterId].name}’s HP (-${halveDmg} Direct Dmg)!`
        );
        break;
      }
      case 'direct_4':
        directDmg[opp][aIdx[opp]] += 4;
        break;
      case 'both_power_1':
        powerDelta[side][0] += 1;
        powerDelta[side][1] += 1;
        break;
      case 'attack_unleash':
        attacks.push({
          attackerSide: side,
          attackerFighter: milady,
          targetSide: opp,
          targetFIdx: aIdx[opp],
          power: milady.power,
          sourceCardId: 'scheme',
        });
        unleashScheme(side, depth + 1);
        break;
    }
  };

  // Step 2: Gather main non-conditional & primary Attack / Effect declarations for both sides
  const evaluatePrimarySide = (side: 0 | 1) => {
    if (cancelled[side]) return;
    const opp: 0 | 1 = side === 0 ? 1 : 0;
    const card = cards[side];
    const slot = slots[side];
    const myF = activeF[side];
    const myP = partnerF[side];
    const oppF = activeF[opp];
    const myAi = aIdx[side];
    const myPi = partIdx[side];
    const oppAi = aIdx[opp];
    const oppPi = partIdx[opp];
    const myStartPwr = startPower[side];
    const myPartStartPwr = startPartnerPower[side];

    for (let rep = 0; rep < timesToApply[side]; rep++) {
      switch (card.id) {
        // === BODVAR ===
        case 'bodvar_enrage':
          if (myF.isBear) {
            attacks.push({
              attackerSide: side,
              attackerFighter: myF,
              targetSide: opp,
              targetFIdx: oppAi,
              power: myStartPwr,
              sourceCardId: card.id,
            });
          } else {
            myF.rage = (myF.rage ?? 0) + 1;
            notes.push(`Bödvar gained +1 Rage (${myF.rage}/8).`);
          }
          break;
        case 'bodvar_berserk':
          attacks.push({
            attackerSide: side,
            attackerFighter: myF,
            targetSide: opp,
            targetFIdx: oppAi,
            power: myStartPwr,
            sourceCardId: card.id,
          });
          if (myF.isBear) {
            attacks.push({
              attackerSide: side,
              attackerFighter: myF,
              targetSide: opp,
              targetFIdx: oppPi,
              power: myStartPwr,
              sourceCardId: card.id,
            });
          }
          break;
        case 'bodvar_blood_ties':
          if (myF.isBear) {
            attacks.push({
              attackerSide: side,
              attackerFighter: myF,
              targetSide: opp,
              targetFIdx: oppAi,
              power: myStartPwr,
              sourceCardId: card.id,
            });
          } else {
            healAmt[side][myPi] += 2;
            notes.push(`Blood Ties heals Partner for 2 HP.`);
          }
          break;
        case 'bodvar_spirit_trance':
          powerDelta[side][myAi] += 2;
          notes.push(`Bödvar’s Spirit Trance: +2 Power!`);
          break;

        // === CHING SHIH ===
        case 'ching_terror': {
          const ships = myF.ships ?? 0;
          if (ships <= 7) {
            attacks.push({
              attackerSide: side,
              attackerFighter: myF,
              targetSide: opp,
              targetFIdx: oppAi,
              power: myStartPwr,
              sourceCardId: card.id,
            });
          } else if (ships <= 15) {
            healAmt[side][myAi] += 2;
            notes.push(`Terror of the Seas (8–15 Ships): Ching Shih heals 2 HP.`);
          } else if (ships >= 20) {
            ching20Override[opp] = true;
            myF.ships = 0;
            notes.push(
              `20 SHIPS! Terror of the Seas devastates BOTH Opponents down to 1 HP!`
            );
          }
          // THEN Gain 1 Ship
          myF.ships = Math.min(20, (myF.ships ?? 0) + 1);
          notes.push(`Ching Shih gained +1 Ship (${myF.ships}/20).`);
          break;
        }
        case 'ching_gunpowder_wine': {
          const ships = myF.ships ?? 0;
          healAmt[side][myAi] += 3;
          if (ships >= 8 && ships <= 15) {
            healAmt[side][myPi] += 3;
            notes.push(`Gunpowder Wine heals Ching Shih & Partner for 3 HP!`);
          } else {
            notes.push(`Gunpowder Wine heals Ching Shih for 3 HP.`);
          }
          break;
        }
        case 'ching_join_fleet':
          myF.ships = Math.min(20, (myF.ships ?? 0) + 2);
          notes.push(`Join the Fleet!: +2 Ships (${myF.ships}/20).`);
          break;
        case 'ching_outmaneuvered':
          attacks.push({
            attackerSide: side,
            attackerFighter: myF,
            targetSide: opp,
            targetFIdx: oppAi,
            power: myStartPwr,
            sourceCardId: card.id,
          });
          myF.ships = Math.min(20, (myF.ships ?? 0) + 1);
          notes.push(`Outmaneuvered: +1 Ship (${myF.ships}/20).`);
          break;
        case 'ching_raiding_party':
          if ((myF.ships ?? 0) <= 7) {
            powerDelta[side][myPi] += 1;
            notes.push(`Raiding Party (0–7 Ships): Partner gains +1 Power!`);
          }
          break;
        case 'ching_revenge': {
          attacks.push({
            attackerSide: side,
            attackerFighter: myF,
            targetSide: opp,
            targetFIdx: oppAi,
            power: myStartPwr,
            sourceCardId: card.id,
          });
          const ships = myF.ships ?? 0;
          if (ships >= 8 && ships <= 15) {
            attacks.push({
              attackerSide: side,
              attackerFighter: myP,
              targetSide: opp,
              targetFIdx: oppAi,
              power: myPartStartPwr,
              sourceCardId: card.id,
            });
            notes.push(`Red Flag Fleet (8–15 Ships): Partner joins the Attack!`);
          }
          break;
        }

        // === JOAN ===
        case 'joan_dieu':
          gainDivineVoice(side);
          break;
        case 'joan_divine_vision':
          healAmt[side][myAi] += 2;
          healAmt[side][myPi] += 2;
          notes.push(`Divine Vision: Joan and Partner each heal 2 HP.`);
          break;
        case 'joan_hand_righteous':
          attacks.push({
            attackerSide: side,
            attackerFighter: myF,
            targetSide: opp,
            targetFIdx: oppAi,
            power: myStartPwr,
            sourceCardId: card.id,
          });
          gainDivineVoice(side);
          break;
        case 'joan_sword_michael':
          attacks.push({
            attackerSide: side,
            attackerFighter: myF,
            targetSide: opp,
            targetFIdx: oppAi,
            power: myStartPwr,
            sourceCardId: card.id,
          });
          break;

        // === MAMAN BRIJIT ===
        case 'brijit_chili_rum':
          directDmg[side][myAi] += 1;
          attacks.push({
            attackerSide: side,
            attackerFighter: myF,
            targetSide: opp,
            targetFIdx: oppAi,
            power: myStartPwr,
            sourceCardId: card.id,
          });
          break;
        case 'brijit_sacrifice':
          directDmg[side][myPi] += 1;
          healAmt[side][myAi] += 4;
          notes.push(`Sacrifice of Love: Partner takes 1 Direct Dmg; Maman Brijit heals 4 HP.`);
          break;
        case 'brijit_soul_embrace':
          directDmg[side][myPi] += 1;
          powerDelta[side][myAi] += 1;
          notes.push(`Soul Embrace: Partner takes 1 Direct Dmg; Maman Brijit gains +1 Power.`);
          break;

        // === MEPHISTO ===
        case 'mephisto_twin_serpents':
          if (myF.serpentSide === 'black') {
            attacks.push({
              attackerSide: side,
              attackerFighter: myF,
              targetSide: opp,
              targetFIdx: oppAi,
              power: myStartPwr,
              sourceCardId: card.id,
            });
          } else {
            powerDelta[side][myAi] += 1;
            notes.push(`Twin Serpents (White): Mephisto gains +1 Power.`);
          }
          break;
        case 'mephisto_fury_damned':
          if (cards[opp].isStartingCard) {
            directDmg[opp][oppAi] += 4;
            notes.push(`Fury of the Damned caught Opponent’s Starting Card for 4 Direct Dmg!`);
          }
          break;
        case 'mephisto_serpent_pit':
          if (myF.serpentSide === 'black') {
            attacks.push({
              attackerSide: side,
              attackerFighter: myF,
              targetSide: opp,
              targetFIdx: oppAi,
              power: myStartPwr,
              sourceCardId: card.id,
            });
          } else {
            directDmg[side][myAi] += 1;
            notes.push(`Serpent of the Pit (White): Mephisto takes 1 Direct Dmg.`);
          }
          break;
        case 'mephisto_serpent_void': {
          const h = myF.serpentSide === 'white' ? 3 : 1;
          healAmt[side][myAi] += h;
          notes.push(`Serpent of the Void (${myF.serpentSide}): Mephisto heals ${h} HP.`);
          break;
        }

        // === MILADY ===
        case 'milady_dressed':
          plantScheme(side);
          break;
        case 'milady_checkmate':
          unleashScheme(side);
          break;
        case 'milady_friends_close':
          healAmt[side][myPi] += myStartPwr;
          notes.push(`I Keep My Friends Close: Partner heals ${myStartPwr} HP.`);
          break;
        case 'milady_licking_wounds':
          healAmt[side][myAi] += 2;
          break;
        case 'milady_stronger':
        case 'milady_stab_smile':
          attacks.push({
            attackerSide: side,
            attackerFighter: myF,
            targetSide: opp,
            targetFIdx: oppAi,
            power: myStartPwr,
            sourceCardId: card.id,
          });
          break;

        // === MORDRED ===
        case 'mordred_dark_power':
          if (myStartPwr >= 8) {
            attacks.push({
              attackerSide: side,
              attackerFighter: myF,
              targetSide: opp,
              targetFIdx: oppAi,
              power: myStartPwr,
              sourceCardId: card.id,
            });
          }
          powerDelta[side][myAi] += 1;
          notes.push(`Mordred’s Dark Power: +1 Power.`);
          break;

        // === SHANGO ===
        case 'shango_aflame':
          applyAflame(side, opp, oppAi);
          break;
        case 'shango_breath_fire':
          attacks.push({
            attackerSide: side,
            attackerFighter: myF,
            targetSide: opp,
            targetFIdx: oppAi,
            power: myStartPwr + oppF.aflameTokens,
            sourceCardId: card.id,
          });
          break;
        case 'shango_cauterize':
          healAmt[side][myPi] += 3;
          notes.push(`Cauterize heals Shango’s Partner for 3 HP.`);
          break;
        case 'shango_lightning_strike':
          attacks.push(
            {
              attackerSide: side,
              attackerFighter: myF,
              targetSide: opp,
              targetFIdx: oppAi,
              power: myStartPwr + oppF.aflameTokens,
              sourceCardId: card.id,
            },
            {
              attackerSide: side,
              attackerFighter: myF,
              targetSide: opp,
              targetFIdx: oppPi,
              power: myStartPwr + partnerF[opp].aflameTokens,
              sourceCardId: card.id,
            },
            {
              attackerSide: side,
              attackerFighter: myF,
              targetSide: side,
              targetFIdx: myPi,
              power: myStartPwr + myP.aflameTokens,
              sourceCardId: card.id,
            }
          );
          notes.push(`Lightning Strike hits ALL other Fighters (including Partner)!`);
          break;
        case 'shango_thunder_stone': {
          const xfer = Math.min(1, startPartnerPower[side]);
          if (xfer > 0) {
            powerDelta[side][myPi] -= xfer;
            powerDelta[side][myAi] += xfer;
            notes.push(`Thunder Stone transferred 1 Power from Partner to Shango.`);
          }
          break;
        }

        // === THE FEY FOLK ===
        case 'fey_legends':
          if (startSpirits[side] >= 4) {
            feyKoTriggered[side] = true;
            notes.push(`All Legends Must Pass: All 4 Fey Folk are Spirits — KO!`);
          }
          break;
        case 'fey_fairy_ring': {
          const h = 2 * startSpirits[side];
          healAmt[side][myPi] += h;
          notes.push(`Fairy Ring heals Partner for ${h} HP (${startSpirits[side]} Spirits).`);
          break;
        }
        case 'fey_spirit_storm':
          attacks.push({
            attackerSide: side,
            attackerFighter: myF,
            targetSide: opp,
            targetFIdx: oppAi,
            power: myStartPwr + startSpirits[side],
            sourceCardId: card.id,
          });
          break;
        case 'fey_leshi':
          if (slot.flipped) {
            powerDelta[side][myAi] += 1;
            powerDelta[side][myPi] += 1;
            notes.push(`Summoned Leshi: Fey Folk and Partner each gain +1 Power!`);
          }
          break;
        case 'fey_redcap':
          if (slot.flipped) {
            attacks.push(
              {
                attackerSide: side,
                attackerFighter: myF,
                targetSide: opp,
                targetFIdx: oppAi,
                power: myStartPwr,
                sourceCardId: card.id,
              },
              {
                attackerSide: side,
                attackerFighter: myP,
                targetSide: opp,
                targetFIdx: oppAi,
                power: myPartStartPwr,
                sourceCardId: card.id,
              }
            );
            notes.push(`Summoned Redcap: Fey Folk AND Partner Attack!`);
          }
          break;
        case 'fey_green_man':
          if (slot.flipped) {
            healAmt[side][myAi] += 3;
            healAmt[side][myPi] += 3;
            notes.push(`Summoned Green Man: Fey Folk and Partner heal 3 HP!`);
          }
          break;

        // === THE GOLEM ===
        case 'golem_protect':
          if (myP.hasGolemToken) {
            attacks.push({
              attackerSide: side,
              attackerFighter: myF,
              targetSide: opp,
              targetFIdx: oppAi,
              power: myStartPwr,
              sourceCardId: card.id,
            });
          } else {
            myF.hasGolemToken = false;
            myP.hasGolemToken = true;
            directDmg[side][myAi] += 3;
            notes.push(
              `Protect the Innocent: Golem gives Presence token to Partner and takes 3 Direct Dmg.`
            );
          }
          break;
        case 'golem_fist_clay':
          attacks.push({
            attackerSide: side,
            attackerFighter: myF,
            targetSide: opp,
            targetFIdx: oppAi,
            power: myStartPwr,
            sourceCardId: card.id,
          });
          break;
        case 'golem_heal_wounded':
          healAmt[side][myPi] += 1;
          notes.push(`Heal the Wounded: Partner heals 1 HP.`);
          break;
        case 'golem_reanimation':
          next.players[side].doubleNextTurn = true;
          notes.push(`Reanimation: Next turn’s card will trigger TWICE!`);
          break;
        case 'golem_self_sacrifice': {
          const xfer = Math.min(1, myStartPwr);
          if (xfer > 0) {
            powerDelta[side][myAi] -= xfer;
            powerDelta[side][myPi] += xfer;
            notes.push(`Self Sacrifice transferred 1 Power to Partner.`);
          }
          break;
        }

        // === THE WILD BUNCH ===
        case 'wild_corrupted_lawman': {
          const holder = findSheriffHolder(next);
          if (holder && holder.side === side && holder.fIdx === myAi) {
            giveSheriffToken(next, opp, oppAi);
            attacks.push({
              attackerSide: side,
              attackerFighter: myF,
              targetSide: opp,
              targetFIdx: oppAi,
              power: myStartPwr,
              sourceCardId: card.id,
            });
            notes.push(`Corrupted Lawman passed Sheriff token to Opponent & Attacked!`);
          } else if (holder && holder.side === opp) {
            powerDelta[opp][holder.fIdx] += 1;
            giveSheriffToken(next, side, myAi);
            powerDelta[side][myAi] += 1;
            notes.push(`Corrupted Lawman reclaimed Sheriff token (+1 Power to both)!`);
          }
          break;
        }
        case 'wild_hideout':
          healAmt[side][myAi] += 1;
          healAmt[side][myPi] += 1;
          notes.push(`Back to the Hideout: Wild Bunch & Partner heal 1 HP.`);
          break;
        case 'wild_keys_armory': {
          const holder = findSheriffHolder(next);
          if (holder) {
            powerDelta[holder.side][holder.fIdx] += 2;
            notes.push(
              `Keys to the Armory: ${FIGHTERS[next.players[holder.side].fighters[holder.fIdx].fighterId].name} (Sheriff) gains +2 Power!`
            );
          }
          giveSheriffToken(next, opp, oppAi);
          notes.push(`Sheriff token passed to Opponent.`);
          break;
        }
        case 'wild_outlaw_doc':
          healAmt[side][myPi] += 3;
          notes.push(`Outlaw Doc heals Partner for 3 HP.`);
          break;
        case 'wild_gatling':
          if (myF.hasSheriffToken) {
            attacks.push(
              {
                attackerSide: side,
                attackerFighter: myF,
                targetSide: opp,
                targetFIdx: oppAi,
                power: myStartPwr,
                sourceCardId: card.id,
              },
              {
                attackerSide: side,
                attackerFighter: myF,
                targetSide: opp,
                targetFIdx: oppPi,
                power: myStartPwr,
                sourceCardId: card.id,
              }
            );
          } else {
            notes.push(`Gatling Gun misfired (Wild Bunch does not hold Sheriff token).`);
          }
          break;
        case 'wild_aint_talk':
          attacks.push({
            attackerSide: side,
            attackerFighter: myF,
            targetSide: opp,
            targetFIdx: oppPi,
            power: myStartPwr,
            sourceCardId: card.id,
          });
          break;

        // === WONG FEI-HUNG ===
        case 'wong_harder_fall':
          if (oppF.concentrationTokens > 0) {
            oppF.concentrationTokens -= 1;
            next.players[side].wongSupplyConcentration += 1;
            attacks.push({
              attackerSide: side,
              attackerFighter: myF,
              targetSide: opp,
              targetFIdx: oppAi,
              power: startPower[opp],
              sourceCardId: card.id,
            });
            notes.push(
              `...The Harder They Fall used Opponent’s own Power (${startPower[opp]})!`
            );
          } else if (next.players[side].wongSupplyConcentration > 0) {
            next.players[side].wongSupplyConcentration -= 1;
            oppF.concentrationTokens += 1;
            notes.push(`Wong placed a Concentration token on ${FIGHTERS[oppF.fighterId].name}.`);
          }
          break;
        case 'wong_chi_focus':
          powerDelta[side][myAi] += 1;
          healAmt[side][myPi] += 2;
          notes.push(`Chi Focus: Wong +1 Power, Partner heals 2 HP.`);
          break;
        case 'wong_ging_bridge': {
          const xfer = Math.min(2, myStartPwr);
          if (xfer > 0) {
            powerDelta[side][myAi] -= xfer;
            powerDelta[side][myPi] += xfer;
            notes.push(`Ging Bridge transferred ${xfer} Power to Partner.`);
          }
          break;
        }
        case 'wong_tiger_fist':
          attacks.push({
            attackerSide: side,
            attackerFighter: myF,
            targetSide: opp,
            targetFIdx: oppAi,
            power: myStartPwr,
            sourceCardId: card.id,
          });
          break;

        default:
          break;
      }
    }
  };

  evaluatePrimarySide(0);
  evaluatePrimarySide(1);

  // Step 3: Conditional Attacks that depend on whether opponent Attacked (Hidden Dagger)
  for (const side of [0, 1] as const) {
    if (cancelled[side]) continue;
    const opp: 0 | 1 = side === 0 ? 1 : 0;
    const oppHasAttack = attacks.some((a) => a.attackerSide === opp);

    if (cards[side].id === 'mordred_hidden_dagger' && !oppHasAttack) {
      for (let rep = 0; rep < timesToApply[side]; rep++) {
        attacks.push({
          attackerSide: side,
          attackerFighter: activeF[side],
          targetSide: opp,
          targetFIdx: aIdx[opp],
          power: startPower[side],
          sourceCardId: cards[side].id,
        });
      }
      notes.push(`Hidden Dagger struck an unattacking foe!`);
    }
  }

  // Step 4: Resolve Blocks, Block Successes (including Vicious Riposte & You Are Mine!), and Attack Successes
  const blockSucceeded: [boolean, boolean] = [false, false];
  const blockedTotalPower: [number, number] = [0, 0];
  const finalAttackDmg: [[number, number], [number, number]] = [
    [0, 0],
    [0, 0],
  ];
  const sideWasAttacked: [boolean, boolean] = [false, false];

  // Check if opponent's attacks hit each side
  for (const atk of attacks) {
    const defSide = atk.targetSide;
    const isEnemyAttack = atk.attackerSide !== defSide;
    if (isEnemyAttack) sideWasAttacked[defSide] = true;

    if (isEnemyAttack && hasBlock[defSide]) {
      blockSucceeded[defSide] = true;
      blockedTotalPower[defSide] += atk.power;

      // Maman Brijit's You Are Mine deflects blocked attacks onto Opponent's Partner!
      if (cards[defSide].id === 'brijit_you_are_mine') {
        const oppSide = atk.attackerSide;
        finalAttackDmg[oppSide][partIdx[oppSide]] += atk.power;
        notes.push(
          `You Are Mine deflected ${atk.power} Attack damage onto ${FIGHTERS[partnerF[oppSide].fighterId].name}!`
        );
      } else {
        notes.push(
          `${FIGHTERS[activeF[defSide].fighterId].name} BLOCKED ${FIGHTERS[atk.attackerFighter.fighterId].name}’s ${atk.power}-dmg Attack!`
        );
      }
    } else {
      // Attack connects! Check Golem Presence token redirection if targeting Partner
      let actualTargetFIdx = atk.targetFIdx;
      const tgtFighter = next.players[defSide].fighters[actualTargetFIdx];
      if (
        tgtFighter.hasGolemToken &&
        tgtFighter.fighterId !== 'the-golem'
      ) {
        const golemIdx = getFighterIdx(next.players[defSide], 'the-golem');
        actualTargetFIdx = golemIdx;
        notes.push(`The Golem intercepted the ${atk.power}-dmg Attack for its Partner!`);
      }

      finalAttackDmg[defSide][actualTargetFIdx] += atk.power;
      notes.push(
        `${FIGHTERS[atk.attackerFighter.fighterId].name} hit ${FIGHTERS[next.players[defSide].fighters[actualTargetFIdx].fighterId].name} for ${atk.power} Attack damage!`
      );

      // Attack Success bonuses (when NOT Blocked!)
      const s = atk.attackerSide;
      if (atk.sourceCardId === 'joan_sword_michael') {
        healAmt[s][aIdx[s]] += startPower[s];
        notes.push(`Sword of St. Michael healed Joan for ${startPower[s]} HP!`);
      } else if (atk.sourceCardId === 'shango_breath_fire') {
        applyAflame(s, defSide, actualTargetFIdx);
      } else if (atk.sourceCardId === 'wild_gatling') {
        directDmg[s][aIdx[s]] += 1;
      } else if (atk.sourceCardId === 'wong_tiger_fist') {
        const xfer = Math.min(1, startPower[s]);
        if (xfer > 0) {
          powerDelta[s][aIdx[s]] -= xfer;
          powerDelta[s][partIdx[s]] += xfer;
          notes.push(`Tiger Fist transferred 1 Power to Partner!`);
        }
      }
    }
  }

  // Trigger Block Success bonuses (max once per turn per official rule p.12!) & "If Attacked / If Blocked" effects
  for (const side of [0, 1] as const) {
    if (cancelled[side]) continue;
    const opp: 0 | 1 = side === 0 ? 1 : 0;
    const card = cards[side];
    const slot = slots[side];
    const myAi = aIdx[side];
    const myPi = partIdx[side];

    if (blockSucceeded[side]) {
      switch (card.id) {
        case 'bodvar_rune_strength':
          powerDelta[side][myAi] += 1;
          notes.push(`Rune of Strength Success: Bödvar +1 Power!`);
          break;
        case 'bodvar_rune_transformation':
          activeF[side].rage = (activeF[side].rage ?? 0) + 1;
          notes.push(`Rune of Transformation Success: Bödvar +1 Rage (${activeF[side].rage}/8)!`);
          break;
        case 'ching_secret_harbor':
          activeF[side].ships = Math.min(20, (activeF[side].ships ?? 0) + 3);
          notes.push(`Secret Harbor Success: +3 Ships (${activeF[side].ships}/20)!`);
          break;
        case 'ching_spirited_defense':
          powerDelta[side][myAi] += 1;
          notes.push(`Spirited Defense Success: Ching Shih +1 Power!`);
          break;
        case 'joan_holy_shield':
          gainDivineVoice(side);
          break;
        case 'mephisto_soul_siphon':
          healAmt[side][myAi] += blockedTotalPower[side];
          notes.push(`Soul Siphon healed Mephisto for ${blockedTotalPower[side]} HP!`);
          break;
        case 'milady_so_predictable':
          unleashScheme(side);
          break;
        case 'mordred_cloak':
          healAmt[side][myAi] += 3;
          notes.push(`Cloak of Shadow Success: Mordred heals 3 HP!`);
          break;
        case 'mordred_vicious_riposte':
          finalAttackDmg[opp][aIdx[opp]] += startPower[side];
          notes.push(`Vicious Riposte counter-attacked for ${startPower[side]} damage!`);
          break;
        case 'shango_wall_flame':
          powerDelta[side][myAi] += 1;
          powerDelta[side][myPi] += 1;
          notes.push(`Wall of Flame Success: Shango & Partner +1 Power!`);
          break;
        case 'fey_leshi':
        case 'fey_redcap':
        case 'fey_green_man':
          slot.flipped = true;
          notes.push(`${card.name} succeeded and FLIPPED permanently for the rest of the Fight!`);
          break;
        case 'wild_bribe':
          giveSheriffToken(next, side, myAi);
          notes.push(`Bribe Success: Wild Bunch took the Sheriff token!`);
          break;
        case 'wong_ging_balance':
          activeF[side].power = startPartnerPower[side];
          notes.push(`Ging Balance set Wong’s Power equal to Partner’s (${startPartnerPower[side]})!`);
          break;
      }
    }

    // "If you are Attacked" / "If Blocked" cards
    if (card.id === 'bodvar_spirit_trance' && sideWasAttacked[side]) {
      directDmg[side][myAi] += 2;
      notes.push(`Spirit Trance vulnerability: Bödvar takes 2 extra Direct Dmg!`);
    }
    if (card.id === 'milady_stab_smile' && sideWasAttacked[side]) {
      unleashScheme(side);
    }
    if (card.id === 'milady_stronger' && blockSucceeded[opp]) {
      powerDelta[side][myAi] += 1;
      notes.push(`What Doesn’t Kill You: Attack was blocked -> Milady +1 Power!`);
    }
  }

  // Step 5: Eternal Youth (Maman Brijit) steals enemy Heals!
  for (const side of [0, 1] as const) {
    if (cancelled[side]) continue;
    const opp: 0 | 1 = side === 0 ? 1 : 0;
    if (cards[side].id === 'brijit_eternal_youth') {
      const oppTotalHeal = healAmt[opp][0] + healAmt[opp][1];
      if (oppTotalHeal > 0) {
        healAmt[opp][0] = 0;
        healAmt[opp][1] = 0;
        healAmt[side][aIdx[side]] += oppTotalHeal;
        powerDelta[side][aIdx[side]] += 2;
        notes.push(
          `Eternal Youth STOLE ${oppTotalHeal} Healing and gave Maman Brijit +2 Power!`
        );
      }
    }
  }

  // Step 6: Apply all Power Deltas and Net HP changes (with Health Track icons & STOP spaces!)
  for (const side of [0, 1] as const) {
    for (const fi of [0, 1] as const) {
      const f = next.players[side].fighters[fi];
      const p = next.players[side].fighters[fi === 0 ? 1 : 0];
      f.power = Math.max(0, f.power + powerDelta[side][fi]);

      if (ching20Override[side]) {
        if (f.hp > 1) f.hp = 1;
        continue;
      }

      const netDelta =
        healAmt[side][fi] - finalAttackDmg[side][fi] - directDmg[side][fi];
      if (netDelta !== 0) {
        applyHpChangeWithTrack(f, p, netDelta, notes, () => unleashScheme(side));
      }
    }
  }

  // Step 7: Post-Resolution Effects ("THEN" & "After Opponent's card is resolved")
  const removeSlotSide: [boolean, boolean] = [false, false];

  for (const side of [0, 1] as const) {
    if (cancelled[side]) continue;
    const opp: 0 | 1 = side === 0 ? 1 : 0;
    const card = cards[side];
    const myF = activeF[side];
    const oppF = activeF[opp];

    if (card.id === 'mephisto_twin_serpents') {
      myF.serpentSide = myF.serpentSide === 'white' ? 'black' : 'white';
      notes.push(`Twin Serpents flipped Serpent Token to ${myF.serpentSide.toUpperCase()}.`);
    }
    if (card.id === 'milady_licking_wounds' && myF.hp >= 16) {
      plantScheme(side);
    }
    if (card.id === 'mordred_execution' && oppF.hp > 0 && oppF.hp <= 4) {
      const killDmg = oppF.hp;
      applyHpChangeWithTrack(
        oppF,
        partnerF[opp],
        -killDmg,
        notes,
        () => unleashScheme(opp)
      );
      notes.push(
        `EXECUTION! Mordred dealt ${killDmg} Direct Damage to finish ${FIGHTERS[oppF.fighterId].name}!`
      );
    }
    if (card.id === 'wong_crippling_touch') {
      removeSlotSide[0] = true;
      removeSlotSide[1] = true;
      notes.push(
        `Crippling Touch permanently REMOVED ${cards[opp].name} and Crippling Touch from play!`
      );
    }
  }

  // Check Bödvar -> Berserker Bear transformation (at 8 Rage!)
  for (const side of [0, 1] as const) {
    for (const f of next.players[side].fighters) {
      if (f.fighterId === 'bodvar' && !f.isBear && (f.rage ?? 0) >= 8) {
        f.isBear = true;
        f.maxHp = 15;
        f.hp = 15;
        f.power += 3;
        notes.push(
          `BÖDVAR TRANSFORMED INTO THE BERSERKER BEAR! (15 HP, +3 Power -> ${f.power} Power!)`
        );
      }
    }
  }

  // Remove cards if Crippling Touch triggered
  if (removeSlotSide[0] && removeSlotSide[1]) {
    p0.fightDeck.splice(idx, 1);
    p1.fightDeck.splice(idx, 1);
    // Do NOT increment fightTurnIndex because next card shifted into `idx`!
  } else {
    next.fightTurnIndex += 1;
  }

  const summary: ClashSummary = {
    round: next.round,
    turnNumber: idx + 1,
    p1CardId: c0.id,
    p2CardId: c1.id,
    p1CardFlipped: slot0.flipped,
    p2CardFlipped: slot1.flipped,
    p1FighterId: c0.fighterId,
    p2FighterId: c1.fighterId,
    notes: notes.length > 0 ? notes : ['No effect this turn.'],
  };

  next.lastClash = summary;
  next.roundClashes.push(summary);

  addTagLog(
    next,
    'clash',
    `R${next.round} T${idx + 1}: ${FIGHTERS[c0.fighterId].name} (${c0.name}) vs ${FIGHTERS[c1.fighterId].name} (${c1.name}) — ${summary.notes.join(' ')}`
  );

  // Step 8: KO / Win Check (including Mephisto's Drag You to Hell!)
  const checkSideLost = (side: 0 | 1): string | null => {
    if (feyKoTriggered[side]) return 'All 4 Fey Folk became Spirits';
    for (const f of next.players[side].fighters) {
      if (f.aflameTokens >= 5) {
        return `${FIGHTERS[f.fighterId].name} was INCINERATED by 5 Aflame! tokens`;
      }
      if (f.fighterId === 'the-fey-folk') continue; // Fey Folk only KO via All Legends Must Pass
      if (f.hp <= 0) {
        return `${FIGHTERS[f.fighterId].name} was Knocked Out`;
      }
    }
    return null;
  };

  const p0Loss = checkSideLost(0);
  const p1Loss = checkSideLost(1);

  const p0DragHell = !cancelled[0] && c0.id === 'mephisto_drag_hell';
  const p1DragHell = !cancelled[1] && c1.id === 'mephisto_drag_hell';

  if (p0Loss && p0DragHell) {
    next.winnerIndex = 0;
    next.phase = 'game_over';
    next.winReason = `DRAG YOU TO HELL! ${p0.name} would have lost (${p0Loss}), reversing defeat into an INSTANT VICTORY!`;
    addTagLog(next, 'ko', next.winReason);
  } else if (p1Loss && p1DragHell) {
    next.winnerIndex = 1;
    next.phase = 'game_over';
    next.winReason = `DRAG YOU TO HELL! ${p1.name} would have lost (${p1Loss}), reversing defeat into an INSTANT VICTORY!`;
    addTagLog(next, 'ko', next.winReason);
  } else if (p0Loss && p1Loss) {
    next.winnerIndex = 'draw';
    next.phase = 'game_over';
    next.winReason = `DOUBLE KO! ${p0Loss} AND ${p1Loss} on the exact same turn!`;
    addTagLog(next, 'ko', next.winReason);
  } else if (p0Loss) {
    next.winnerIndex = 1;
    next.phase = 'game_over';
    next.winReason = `KNOCKOUT! ${p0Loss} — ${p1.name} wins the Fight!`;
    addTagLog(next, 'ko', next.winReason);
  } else if (p1Loss) {
    next.winnerIndex = 0;
    next.phase = 'game_over';
    next.winReason = `KNOCKOUT! ${p1Loss} — ${p0.name} wins the Fight!`;
    addTagLog(next, 'ko', next.winReason);
  }

  return next;
}

export function enterBuildPhase(state: TagTeamState): TagTeamState {
  if (state.phase !== 'fight' || state.winnerIndex !== null) return state;
  if (!isFightRoundFinished(state)) return state;

  const next = cloneTagState(state);

  // Official rule (p.9): If a player cannot draw 3 cards from Build Deck -> Draw!
  if (
    next.players[0].buildDeck.length < 3 ||
    next.players[1].buildDeck.length < 3
  ) {
    next.winnerIndex = 'draw';
    next.phase = 'game_over';
    next.winReason =
      'DEPLETED BUILD DECK! Both Fighters are exhausted — the Fight is judged a Draw!';
    addTagLog(next, 'system', next.winReason);
    return next;
  }

  next.phase = 'build';
  for (const p of next.players) {
    p.buildLocked = false;
    p.pendingInstantBonus = null;
    p.buildOptions = p.buildDeck.splice(0, 3);
    p.doubleNextTurn = false;
  }

  addTagLog(
    next,
    'system',
    `--- Round ${next.round} BUILD! Step: Draft 1 of 3 cards and secretly slide it into your Fight Deck ---`
  );

  let result = next;
  for (const idx of [0, 1] as const) {
    if (result.players[idx].isAi && !result.players[idx].buildLocked) {
      const pick = chooseAiBuildChoice(result, idx);
      if (pick) {
        result = commitBuildChoice(result, idx, pick.cardId, pick.insertIndex);
      }
    }
  }

  return result;
}

export function commitBuildChoice(
  state: TagTeamState,
  playerIndex: 0 | 1,
  cardId: string,
  insertIndex: number
): TagTeamState {
  if (state.phase !== 'build' || state.winnerIndex !== null) return state;
  const next = cloneTagState(state);
  const player = next.players[playerIndex];

  if (player.buildLocked) return state;
  const optIdx = player.buildOptions.indexOf(cardId);
  if (optIdx === -1) return state;

  const clampedInsert = Math.max(0, Math.min(player.fightDeck.length, insertIndex));
  player.fightDeck.splice(clampedInsert, 0, {
    uid: nextSlotUid(next),
    cardId,
    revealedEver: false,
  });

  // Remove the 1 picked copy from buildOptions (handling duplicates safely!) and return other 2 to bottom of buildDeck
  const remaining = [...player.buildOptions];
  remaining.splice(optIdx, 1);
  player.buildDeck.push(...remaining);
  player.buildOptions = [];
  player.buildLocked = true;

  // Store Instant Bonus to announce AFTER both players have locked in (Official Rule p.9!)
  const card = ALL_FIGHT_CARDS[cardId];
  if (card?.instantBonus) {
    player.pendingInstantBonus = {
      playerIndex,
      fighterId: card.fighterId,
      label: card.instantBonus.label,
      healSelf: card.instantBonus.healSelf,
    };
  }

  // Once BOTH players have locked in -> apply Instant Bonuses & start next Fight! round!
  if (next.players[0].buildLocked && next.players[1].buildLocked) {
    for (const side of [0, 1] as const) {
      const bonus = next.players[side].pendingInstantBonus;
      if (bonus) {
        const fIdx = getFighterIdx(next.players[side], bonus.fighterId);
        const f = next.players[side].fighters[fIdx];
        const p = next.players[side].fighters[fIdx === 0 ? 1 : 0];
        const bonusNotes: string[] = [];
        if (bonus.healSelf) {
          applyHpChangeWithTrack(f, p, bonus.healSelf, bonusNotes, () => {});
        }
        addTagLog(
          next,
          'bonus',
          `${next.players[side].name} announced an Instant Bonus: ${bonus.label}${
            bonusNotes.length ? ` (${bonusNotes.join(' ')})` : ''
          }`
        );
        next.players[side].pendingInstantBonus = null;
      }
    }

    next.round += 1;
    next.phase = 'fight';
    next.fightTurnIndex = 0;
    next.roundClashes = [];
    next.players[0].buildLocked = false;
    next.players[1].buildLocked = false;
    addTagLog(
      next,
      'system',
      `=== Round ${next.round} FIGHT! (${next.players[0].fightDeck.length} cards) ===`
    );
  }

  return next;
}

// Tactical AI for 1-player vs Bot mode
export function chooseAiBuildChoice(
  state: TagTeamState,
  aiIndex: 0 | 1
): { cardId: string; insertIndex: number } | null {
  const ai = state.players[aiIndex];
  const opp = state.players[aiIndex === 0 ? 1 : 0];
  if (ai.buildOptions.length === 0) return null;

  let bestScore = -999;
  let bestChoice = { cardId: ai.buildOptions[0], insertIndex: ai.fightDeck.length };

  for (const cid of ai.buildOptions) {
    const card = ALL_FIGHT_CARDS[cid];
    if (!card) continue;
    const isBlock = card.tags.includes('block');
    const isAttack = card.tags.includes('attack');
    const isCancel = card.tags.includes('cancel');
    const isPower = card.tags.includes('power');
    const isHeal = card.tags.includes('heal');

    for (let slot = 0; slot <= ai.fightDeck.length; slot++) {
      let score = 0;
      if (card.instantBonus) score += 2.5;
      if (isPower && slot === 0) score += 2.5;
      if (isHeal && ai.fighters.some((f) => f.hp < f.maxHp - 3)) score += 2.2;
      if (isCancel) score += 2.0;

      const oppSlot = opp.fightDeck[slot];
      if (oppSlot && oppSlot.revealedEver) {
        const oppCard = ALL_FIGHT_CARDS[oppSlot.cardId];
        if (oppCard) {
          if (isBlock && oppCard.tags.includes('attack')) score += 4.5;
          if (isAttack && !oppCard.tags.includes('block')) score += 2.5;
          if (card.id === 'mephisto_fury_damned' && oppCard.isStartingCard) {
            score += 8.0;
          }
          if (card.id === 'brijit_eternal_youth' && oppCard.tags.includes('heal')) {
            score += 7.0;
          }
          if (card.id === 'mordred_hidden_dagger' && !oppCard.tags.includes('attack')) {
            score += 4.5;
          }
        }
      }

      score += slot * 0.04;
      if (score > bestScore) {
        bestScore = score;
        bestChoice = { cardId: cid, insertIndex: slot };
      }
    }
  }

  return bestChoice;
}
