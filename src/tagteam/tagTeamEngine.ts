import { shuffleArray } from '../engine/powers';
import { ALL_FIGHT_CARDS, FIGHTERS } from './fighters';
import {
  ClashSummary,
  FightCardDef,
  FighterId,
  FighterRuntimeState,
  TagTeamConfig,
  TagTeamLogEntry,
  TagTeamPlayerState,
  TagTeamState,
} from './types';

const MAX_POWER = 6;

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
  if (state.log.length > 120) state.log.length = 120;
}

function clampPower(val: number): number {
  return Math.max(0, Math.min(MAX_POWER, val));
}

function clampHp(val: number, maxHp: number): number {
  return Math.max(0, Math.min(maxHp, val));
}

function makeFighterRuntime(fighterId: FighterId): FighterRuntimeState {
  const def = FIGHTERS[fighterId];
  return {
    fighterId,
    hp: def.maxHp,
    maxHp: def.maxHp,
    power: def.startingPower,
    poison: 0,
  };
}

export function createTagTeamGame(
  config: TagTeamConfig,
  rng: () => number = Math.random
): TagTeamState {
  const buildPlayer = (
    idx: 0 | 1,
    cfg: TagTeamConfig['players'][0]
  ): TagTeamPlayerState => {
    const f0 = FIGHTERS[cfg.fighterIds[0]];
    const f1 = FIGHTERS[cfg.fighterIds[1]];

    const start0 = f0.cards.find((c) => c.isStarting) ?? f0.cards[0];
    const start1 = f1.cards.find((c) => c.isStarting) ?? f1.cards[0];

    const pool = [
      ...f0.cards.filter((c) => c.id !== start0.id).map((c) => c.id),
      ...f1.cards.filter((c) => c.id !== start1.id).map((c) => c.id),
    ];

    return {
      id: `p_${idx + 1}`,
      name: cfg.name.trim() || `Player ${idx + 1}`,
      isAi: Boolean(cfg.isAi),
      fighters: [makeFighterRuntime(f0.id), makeFighterRuntime(f1.id)],
      activeFighterIndex: 0,
      lastActiveFighterId: null,
      fightDeck: [
        { cardId: start0.id, revealedEver: false },
        { cardId: start1.id, revealedEver: false },
      ],
      buildDeck: shuffleArray(pool, rng),
      buildOptions: [],
      buildLocked: false,
    };
  };

  const state: TagTeamState = {
    round: 1,
    phase: 'fight',
    fightTurnIndex: 0,
    players: [buildPlayer(0, config.players[0]), buildPlayer(1, config.players[1])],
    lastClash: null,
    roundClashes: [],
    winnerIndex: null,
    winReason: null,
    log: [],
  };

  addTagLog(
    state,
    'system',
    `Match started! ${state.players[0].name} (${FIGHTERS[config.players[0].fighterIds[0]].name} & ${FIGHTERS[config.players[0].fighterIds[1]].name}) vs ${state.players[1].name} (${FIGHTERS[config.players[1].fighterIds[0]].name} & ${FIGHTERS[config.players[1].fighterIds[1]].name})!`
  );

  return state;
}

function getFighterIndexById(
  player: TagTeamPlayerState,
  fighterId: FighterId
): 0 | 1 {
  return player.fighters[0].fighterId === fighterId ? 0 : 1;
}

function cardHasAttack(card: FightCardDef): boolean {
  return card.effects.some((e) => e.kind === 'attack');
}

function cardHasBlock(card: FightCardDef): boolean {
  return card.effects.some((e) => e.kind === 'block');
}

function checkKo(state: TagTeamState): void {
  if (state.winnerIndex !== null) return;
  const p1Down = state.players[0].fighters.find((f) => f.hp <= 0);
  const p2Down = state.players[1].fighters.find((f) => f.hp <= 0);

  if (p1Down && p2Down) {
    state.winnerIndex = 'draw';
    state.phase = 'game_over';
    state.winReason = `DOUBLE KO! ${FIGHTERS[p1Down.fighterId].name} and ${FIGHTERS[p2Down.fighterId].name} fell on the exact same clash!`;
    addTagLog(state, 'ko', state.winReason);
  } else if (p1Down) {
    state.winnerIndex = 1;
    state.phase = 'game_over';
    state.winReason = `KNOCKOUT! ${FIGHTERS[p1Down.fighterId].name} was KO'd — ${state.players[1].name} wins the match!`;
    addTagLog(state, 'ko', state.winReason);
  } else if (p2Down) {
    state.winnerIndex = 0;
    state.phase = 'game_over';
    state.winReason = `KNOCKOUT! ${FIGHTERS[p2Down.fighterId].name} was KO'd — ${state.players[0].name} wins the match!`;
    addTagLog(state, 'ko', state.winReason);
  }
}

export function isFightRoundFinished(state: TagTeamState): boolean {
  if (state.phase !== 'fight') return false;
  const minLen = Math.min(
    state.players[0].fightDeck.length,
    state.players[1].fightDeck.length
  );
  return state.fightTurnIndex >= minLen;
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

  const aIdx0 = getFighterIndexById(p0, c0.fighterId);
  const aIdx1 = getFighterIndexById(p1, c1.fighterId);
  const partnerIdx0: 0 | 1 = aIdx0 === 0 ? 1 : 0;
  const partnerIdx1: 0 | 1 = aIdx1 === 0 ? 1 : 0;

  const wasPartner0 =
    p0.lastActiveFighterId !== null && p0.lastActiveFighterId !== c0.fighterId;
  const wasPartner1 =
    p1.lastActiveFighterId !== null && p1.lastActiveFighterId !== c1.fighterId;

  p0.activeFighterIndex = aIdx0;
  p1.activeFighterIndex = aIdx1;

  const f0 = p0.fighters[aIdx0];
  const f1 = p1.fighters[aIdx1];
  const pf0 = p0.fighters[partnerIdx0];
  const pf1 = p1.fighters[partnerIdx1];

  const notes: string[] = [];

  // Snapshot HP & Power at start of clash for simultaneous condition checks
  const startMissingHp = [f0.maxHp - f0.hp, f1.maxHp - f1.hp];
  const startHasAttack = [cardHasAttack(c0), cardHasAttack(c1)];
  const startHasBlock = [cardHasBlock(c0), cardHasBlock(c1)];
  const wasPartner = [wasPartner0, wasPartner1];

  // Accumulators for truly simultaneous resolution
  const dmgToActive = [0, 0];
  const dmgToPartner = [0, 0];
  const healActive = [0, 0];
  const healPartner = [0, 0];
  const powerDeltaActive = [0, 0];
  const powerDeltaPartner = [0, 0];
  const poisonAdd = [0, 0];

  // Poison ticks on Active Fighters stepping in
  for (const side of [0, 1] as const) {
    const active = side === 0 ? f0 : f1;
    if (active.poison > 0) {
      const tick = Math.min(3, active.poison);
      dmgToActive[side] += tick;
      active.poison = Math.max(0, active.poison - 1);
      notes.push(
        `${FIGHTERS[active.fighterId].name} suffers ${tick} Poison damage!`
      );
    }
  }

  // Evaluate pre-attack power modifiers (for cards like "Gain +1 Power, THEN Attack")
  const effectivePowerAtAttack = [f0.power, f1.power];
  for (const side of [0, 1] as const) {
    const card = side === 0 ? c0 : c1;
    const attackIdx = card.effects.findIndex((e) => e.kind === 'attack');
    if (attackIdx > 0) {
      for (let i = 0; i < attackIdx; i++) {
        const eff = card.effects[i];
        if (
          eff.kind === 'power' &&
          (eff.target === undefined || eff.target === 'active' || eff.target === 'both')
        ) {
          effectivePowerAtAttack[side] = clampPower(
            effectivePowerAtAttack[side] + eff.amount
          );
        }
        if (eff.kind === 'drain_power' && eff.steal) {
          const oppActive = side === 0 ? f1 : f0;
          if (oppActive.power > 0) {
            effectivePowerAtAttack[side] = clampPower(
              effectivePowerAtAttack[side] + Math.min(eff.amount, oppActive.power)
            );
          }
        }
      }
    }
  }

  // Evaluate both cards simultaneously
  for (const side of [0, 1] as const) {
    const opp: 0 | 1 = side === 0 ? 1 : 0;
    const card = side === 0 ? c0 : c1;
    const myActive = side === 0 ? f0 : f1;
    const oppActive = side === 0 ? f1 : f0;
    const myName = FIGHTERS[myActive.fighterId].name;
    const oppName = FIGHTERS[oppActive.fighterId].name;

    // Gather attack bonuses from conditional effects
    let extraAttackBonus = 0;
    for (const eff of card.effects) {
      if (eff.kind === 'combo_after_partner' && wasPartner[side]) {
        if (eff.attackBonus) extraAttackBonus += eff.attackBonus;
        if (eff.directDamage) {
          dmgToActive[opp] += eff.directDamage;
          notes.push(`${myName} Tag-In Combo: ${eff.directDamage} Direct Dmg!`);
        }
        if (eff.power) {
          powerDeltaActive[side] += eff.power;
          notes.push(`${myName} Tag-In Combo: +${eff.power} Power!`);
        }
        if (eff.heal) {
          healActive[side] += eff.heal;
          notes.push(`${myName} Tag-In Combo: Heal ${eff.heal}!`);
        }
      } else if (
        eff.kind === 'if_power_at_least' &&
        effectivePowerAtAttack[side] >= eff.threshold
      ) {
        if (eff.attackBonus) extraAttackBonus += eff.attackBonus;
        if (eff.directDamage) {
          dmgToActive[opp] += eff.directDamage;
          notes.push(`${myName} Power Surge: ${eff.directDamage} Direct Dmg!`);
        }
        if (eff.heal) {
          healActive[side] += eff.heal;
        }
      } else if (
        eff.kind === 'if_wounded' &&
        startMissingHp[side] >= eff.thresholdMissingHp
      ) {
        if (eff.attackBonus) extraAttackBonus += eff.attackBonus;
        if (eff.power) {
          powerDeltaActive[side] += eff.power;
          notes.push(`${myName} Rage: +${eff.power} Power!`);
        }
        if (eff.heal) {
          healActive[side] += eff.heal;
          notes.push(`${myName} Rage: Heal ${eff.heal}!`);
        }
      }
    }

    for (const eff of card.effects) {
      switch (eff.kind) {
        case 'attack': {
          const rawAtk = Math.max(
            0,
            effectivePowerAtAttack[side] + (eff.bonus ?? 0) + extraAttackBonus
          );
          if (startHasBlock[opp] && !eff.piercing) {
            notes.push(`${myName}'s ${rawAtk}-dmg Attack was BLOCKED by ${oppName}!`);
          } else {
            dmgToActive[opp] += rawAtk;
            notes.push(
              `${myName} hits ${oppName} for ${rawAtk}${
                eff.piercing ? ' PIERCING' : ''
              } Attack damage!`
            );
          }
          break;
        }
        case 'direct_damage': {
          const tgt = eff.target ?? 'active';
          if (tgt === 'active' || tgt === 'both') dmgToActive[opp] += eff.amount;
          if (tgt === 'partner' || tgt === 'both') dmgToPartner[opp] += eff.amount;
          notes.push(
            `${myName} deals ${eff.amount} Direct Damage (${
              tgt === 'both' ? 'both foes' : tgt === 'partner' ? 'Partner' : oppName
            }).`
          );
          break;
        }
        case 'heal': {
          const tgt = eff.target ?? 'active';
          if (tgt === 'active' || tgt === 'both') healActive[side] += eff.amount;
          if (tgt === 'partner' || tgt === 'both') healPartner[side] += eff.amount;
          notes.push(
            `${myName} heals ${eff.amount} HP (${
              tgt === 'both' ? 'both' : tgt === 'partner' ? 'Partner' : 'self'
            }).`
          );
          break;
        }
        case 'power': {
          const tgt = eff.target ?? 'active';
          if (tgt === 'active' || tgt === 'both') powerDeltaActive[side] += eff.amount;
          if (tgt === 'partner' || tgt === 'both') powerDeltaPartner[side] += eff.amount;
          notes.push(
            `${myName} grants +${eff.amount} Power (${
              tgt === 'both' ? 'both' : tgt === 'partner' ? 'Partner' : 'self'
            }).`
          );
          break;
        }
        case 'drain_power': {
          const tgt = eff.target ?? 'opp_active';
          if (tgt === 'opp_partner') {
            powerDeltaPartner[opp] -= eff.amount;
          } else {
            powerDeltaActive[opp] -= eff.amount;
            if (eff.steal && oppActive.power > 0) {
              const stolen = Math.min(eff.amount, oppActive.power);
              powerDeltaActive[side] += stolen;
              notes.push(`${myName} stole ${stolen} Power from ${oppName}!`);
              break;
            }
          }
          notes.push(`${myName} drained ${eff.amount} Power.`);
          break;
        }
        case 'poison': {
          poisonAdd[opp] += eff.amount;
          notes.push(`${myName} inflicts +${eff.amount} Poison on ${oppName}!`);
          break;
        }
        case 'self_damage': {
          dmgToActive[side] += eff.amount;
          notes.push(`${myName} pays ${eff.amount} self-damage.`);
          break;
        }
        case 'counter_vs_attack': {
          if (startHasAttack[opp]) {
            if (eff.directDamage) {
              dmgToActive[opp] += eff.directDamage;
              notes.push(`${myName} COUNTERED for ${eff.directDamage} Direct Dmg!`);
            }
            if (eff.power) {
              powerDeltaActive[side] += eff.power;
              notes.push(`${myName} Counter: +${eff.power} Power!`);
            }
            if (eff.heal) {
              healActive[side] += eff.heal;
              notes.push(`${myName} Counter: Heal ${eff.heal}!`);
            }
          }
          break;
        }
        case 'counter_vs_block': {
          if (startHasBlock[opp]) {
            if (eff.directDamage) {
              dmgToActive[opp] += eff.directDamage;
              notes.push(`${myName} BROKE GUARD for ${eff.directDamage} Direct Dmg!`);
            }
            if (eff.power) powerDeltaActive[side] += eff.power;
            if (eff.drainPower) powerDeltaActive[opp] -= eff.drainPower;
          }
          break;
        }
        default:
          break;
      }
    }
  }

  // Apply accumulated deltas simultaneously
  const pairs: [FighterRuntimeState, FighterRuntimeState][] = [
    [f0, pf0],
    [f1, pf1],
  ];

  for (const side of [0, 1] as const) {
    const [active, partner] = pairs[side];
    active.hp = clampHp(active.hp - dmgToActive[side] + healActive[side], active.maxHp);
    partner.hp = clampHp(
      partner.hp - dmgToPartner[side] + healPartner[side],
      partner.maxHp
    );
    active.power = clampPower(active.power + powerDeltaActive[side]);
    partner.power = clampPower(partner.power + powerDeltaPartner[side]);
    active.poison += poisonAdd[side];
  }

  p0.lastActiveFighterId = c0.fighterId;
  p1.lastActiveFighterId = c1.fighterId;

  const summary: ClashSummary = {
    round: next.round,
    turnNumber: idx + 1,
    p1CardId: c0.id,
    p2CardId: c1.id,
    p1FighterId: c0.fighterId,
    p2FighterId: c1.fighterId,
    notes,
  };

  next.lastClash = summary;
  next.roundClashes.push(summary);
  next.fightTurnIndex += 1;

  addTagLog(
    next,
    'clash',
    `R${next.round} T${idx + 1}: ${FIGHTERS[c0.fighterId].name} (${c0.name}) vs ${FIGHTERS[c1.fighterId].name} (${c1.name}) — ${notes.join(' ')}`
  );

  checkKo(next);
  return next;
}

export function enterBuildPhase(state: TagTeamState): TagTeamState {
  if (state.phase !== 'fight' || state.winnerIndex !== null) return state;
  if (!isFightRoundFinished(state)) return state;

  const next = cloneTagState(state);
  next.phase = 'build';

  for (const p of next.players) {
    p.lastActiveFighterId = null;
    p.buildLocked = false;
    p.buildOptions = [];
    for (let i = 0; i < 3 && p.buildDeck.length > 0; i++) {
      p.buildOptions.push(p.buildDeck.shift()!);
    }
  }

  addTagLog(
    next,
    'system',
    `--- Round ${next.round} Build! Step: Draft 1 of 3 cards and slot it into your Fight Deck ---`
  );

  // If either player is AI, immediately compute and lock in their secret Build! choice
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
  const opp = next.players[playerIndex === 0 ? 1 : 0];

  if (player.buildLocked) return state;
  if (!player.buildOptions.includes(cardId)) return state;
  const clampedInsert = Math.max(0, Math.min(player.fightDeck.length, insertIndex));

  // Insert card at chosen position without reordering existing cards!
  player.fightDeck.splice(clampedInsert, 0, {
    cardId,
    revealedEver: false,
  });

  // Put the other 2 unchosen cards on the bottom of the Build Deck
  const unchosen = player.buildOptions.filter((id) => id !== cardId);
  player.buildDeck.push(...unchosen);
  player.buildOptions = [];
  player.buildLocked = true;

  // Trigger Instant Bonus if present (announce bonus WITHOUT revealing card or slot!)
  const card = ALL_FIGHT_CARDS[cardId];
  if (card?.instantBonus) {
    const bonus = card.instantBonus;
    const fIdx = getFighterIndexById(player, card.fighterId);
    const pIdx: 0 | 1 = fIdx === 0 ? 1 : 0;
    const thisF = player.fighters[fIdx];
    const partF = player.fighters[pIdx];

    if (bonus.power) {
      if (bonus.target === 'this_fighter' || bonus.target === 'both') {
        thisF.power = clampPower(thisF.power + bonus.power);
      }
      if (bonus.target === 'partner' || bonus.target === 'both') {
        partF.power = clampPower(partF.power + bonus.power);
      }
    }
    if (bonus.heal) {
      if (bonus.target === 'this_fighter' || bonus.target === 'both') {
        thisF.hp = clampHp(thisF.hp + bonus.heal, thisF.maxHp);
      }
      if (bonus.target === 'partner' || bonus.target === 'both') {
        partF.hp = clampHp(partF.hp + bonus.heal, partF.maxHp);
      }
    }
    if (bonus.directDamage && bonus.target === 'opp_both') {
      opp.fighters[0].hp = clampHp(
        opp.fighters[0].hp - bonus.directDamage,
        opp.fighters[0].maxHp
      );
      opp.fighters[1].hp = clampHp(
        opp.fighters[1].hp - bonus.directDamage,
        opp.fighters[1].maxHp
      );
    }

    addTagLog(
      next,
      'bonus',
      `${player.name} triggered an Instant Bonus: ${bonus.label}!`
    );
    checkKo(next);
    if (next.winnerIndex !== null) return next;
  }

  // If BOTH players have locked in their Build! card, advance straight to next Fight! round!
  if (next.players[0].buildLocked && next.players[1].buildLocked) {
    next.round += 1;
    next.phase = 'fight';
    next.fightTurnIndex = 0;
    next.roundClashes = [];
    next.players[0].buildLocked = false;
    next.players[1].buildLocked = false;
    addTagLog(
      next,
      'system',
      `=== Round ${next.round} FIGHT! (${next.players[0].fightDeck.length} cards per deck) ===`
    );
  }

  return next;
}

// Smart tactical AI for 1-player vs Bot mode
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
    const f = ai.fighters.find((x) => x.fighterId === card.fighterId)!;
    const isBlock = cardHasBlock(card);
    const isAttack = cardHasAttack(card);
    const isHeal = card.tags.includes('heal');
    const isPower = card.tags.includes('power');

    for (let slot = 0; slot <= ai.fightDeck.length; slot++) {
      let score = 0;
      if (card.instantBonus) score += 2.5;
      if (isPower && slot === 0) score += 2.0; // Power early boosts later attacks!
      if (isHeal && f.hp < f.maxHp - 3) score += 2.5;

      // Check opponent's known card at the corresponding slot
      const oppSlot = opp.fightDeck[slot];
      if (oppSlot && oppSlot.revealedEver) {
        const oppCard = ALL_FIGHT_CARDS[oppSlot.cardId];
        if (oppCard) {
          if (isBlock && cardHasAttack(oppCard)) score += 4.0;
          if (isAttack && !cardHasBlock(oppCard)) score += 2.5;
          if (card.tags.includes('direct') && cardHasBlock(oppCard)) score += 3.5;
          if (
            card.effects.some((e) => e.kind === 'counter_vs_block') &&
            cardHasBlock(oppCard)
          ) {
            score += 4.5;
          }
        }
      }

      // Check Tag-In combo synergy with previous card in AI's deck
      if (
        slot > 0 &&
        card.effects.some((e) => e.kind === 'combo_after_partner')
      ) {
        const prevCard = ALL_FIGHT_CARDS[ai.fightDeck[slot - 1].cardId];
        if (prevCard && prevCard.fighterId !== card.fighterId) {
          score += 3.0;
        }
      }

      // Small tiebreaker jitter
      score += (slot * 0.05) + (card.id.length * 0.01);

      if (score > bestScore) {
        bestScore = score;
        bestChoice = { cardId: cid, insertIndex: slot };
      }
    }
  }

  return bestChoice;
}
