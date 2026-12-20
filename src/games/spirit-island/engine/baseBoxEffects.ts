import { facing, fearDeckSizes } from './adversaries';
import {
  addScripts, asPlayer, drawCards, Effect, has, ids, opt, perPlayer, type Option, type Step,
} from './branchAndClawEffects';
import {
  addLog,
  autoDistributeDamage,
  buildingCount,
  canBuild,
  canHoldPresence,
  cardCost,
  checkVictoryDefeat,
  destroyDahan,
  drownInvader,
  getLandsWithinRange,
  getPlayerElements,
  landMatchesInvaderCard,
  landsWithPresence,
  moveDahan,
  movePresence,
  queuePending,
  removePresence,
} from './coreOps';
import { resolveNextFearCard } from './effects';
import { addInvader, buildForCard, buildInLand, exploreForCard, ravageLand } from './invaderActions';
import { ALL_POWERS, FEAR_CARDS } from './powers';
import { SPIRITS } from './spirits';
import { ALL_ELEMENTS, type GameState, type LandState, type PlayerState } from './types';

// Scripts for the Spirits, Adversaries and Scenarios that complete the base box.
// They use the same step system as the Branch & Claw cards.

const oceanOf = (state: GameState, boardId: string): LandState | undefined => state.lands[`${boardId}-0`];
const tiers = (c: Effect) => c.str('tiers').split(',').map(Number);
const list = (c: Effect, key: string) => c.str(key).split(',').filter(Boolean);
/** Rules of the table itself: shown in the log as Invader actions, not as a Power. */
const note = (c: Effect, message: string) => addLog(c.state, 'invader', message);
const step = (state: GameState, script: string, data: Effect['data'] = {}, at: { landId?: string } = {}) => queuePending(state, {
  type: 'effect_step', playerId: state.players[0].id, script, step: 0, data, ...at,
});

const loseWoundedDahan = (land: LandState) => { land.dahanDamage = Math.min(land.dahanDamage, land.dahan); };

// === Ocean's Hungry Grasp ===

const drownPicked = (key: string): Step => c => {
  const unit = c.unit(key);
  if (unit) drownInvader(c.state, c.land.id, unit.id);
};

const OCEAN: Record<string, Step[]> = {
  'power:call_of_the_deeps': [
    c => c.gather(c.land.id, ['explorer'], 1, 'Gather 1 Explorer', true),
    c => { if (c.land.isOcean) c.gather(c.land.id, ['explorer'], 1, 'You may Gather 1 more Explorer'); },
  ],
  'power:grasping_tide': [c => { c.fear(2); c.defend(c.land, 4); }],
  'power:swallow_the_land_dwellers': [
    c => c.pickUnit('explorer', c.land.id, ['explorer'], 'Choose an Explorer to drown.'),
    drownPicked('explorer'),
    c => c.pickUnit('town', c.land.id, ['town'], 'Choose a Town to drown.'),
    drownPicked('town'),
    c => { if (destroyDahan(c.state, c.land, 1)) { loseWoundedDahan(c.land); c.log(`drowned 1 Dahan from ${c.land.id}.`); } },
  ],
  'power:tidal_boon': [
    c => {
      c.target.energy += 2;
      c.log(`${c.target.name} gained 2 Energy.`);
      const open = landsWithPresence(c.state, c.target.id).filter(land => land.dahan > 0 || has(land, ['town']));
      c.pickLand('where', ids(open), `${c.target.name}: you may choose one of your lands to Push from.`, 'Push nothing', c.target.id);
    },
    c => {
      const land = c.landOf('where');
      if (!land) { c.end(); return; }
      if (!has(land, ['town'])) return;
      queuePending(c.state, {
        type: 'push_tokens', playerId: c.target.id, sourceLandId: land.id, allowedTypes: ['town'], maxCount: 1, movedCount: 0,
        title: `${c.name}: You may Push 1 Town`, pushedIntoInvaderLand: false,
      });
    },
    c => {
      const land = c.landOf('where')!;
      if (c.num('moved') >= 2 || !land.dahan) { c.end(); return; }
      c.pickLand('to', land.adjacentLandIds, `${c.target.name}: you may Push a Dahan from ${land.id} (${2 - c.num('moved')} left). Choose where it goes.`, 'Push no more Dahan', c.target.id);
    },
    c => {
      const to = c.landOf('to');
      if (!to) { c.end(); return; }
      c.data.refuge = '';
      if (to.isOcean) {
        c.pickLand('refuge', ids(c.lands.filter(l => l.isCoastal && !l.isOcean)),
          `${c.target.name}: the Dahan reaches the Ocean. You may carry it to any Coastal land instead.`, 'Let it drown', c.target.id);
      }
    },
    c => {
      const from = c.landOf('where')!;
      const to = c.landOf('refuge') ?? c.landOf('to')!;
      if (to.id !== from.id) moveDahan(c.state, from, to, c.target.id);
      loseWoundedDahan(from);
      c.log(`1 Dahan moved from ${from.id} to ${to.isOcean ? 'the Ocean' : to.id}.`);
      c.data.moved = c.num('moved') + 1;
      c.jump(-2);
    },
  ],
  'power:innate_pound_ships': [c => c.fear(tiers(c).reduce((sum, tier) => sum + [1, 1, 2][tier], 0))],
  'power:innate_breaks_the_shore': [
    c => {
      const city = tiers(c).includes(1);
      c.pickUnit('first', c.land.id, city ? ['town', 'city'] : ['town'], city ? 'Choose a Town or City to drown.' : 'Choose a Town to drown.');
    },
    drownPicked('first'),
    c => { if (tiers(c).includes(2)) c.pickUnit('second', c.land.id, ['town', 'city'], 'Choose 1 more Town or City to drown.'); else c.end(); },
    drownPicked('second'),
  ],
  // Growth: move 1 Presence between each Ocean and its coast.
  'growth:into_oceans': [
    c => {
      const ocean = oceanOf(c.state, c.state.boards[c.num('at')] ?? '');
      if (c.num('at') >= c.state.boards.length) { c.end(); return; }
      const from = ocean ? ocean.adjacentLandIds.filter(id => (c.state.lands[id].presence[c.p.playerId] ?? 0) > 0) : [];
      c.pickLand('from', from, `Choose the Coastal land on board ${ocean?.boardId} whose Presence returns to the Ocean.`);
    },
    c => {
      const ocean = oceanOf(c.state, c.state.boards[c.num('at')]);
      const from = c.landOf('from');
      if (ocean && from) { movePresence(from, ocean, c.p.playerId); c.log(`1 Presence moved from ${from.id} into the Ocean.`); }
      c.data.at = c.num('at') + 1;
      c.jump(-1);
    },
  ],
  'growth:from_oceans': [
    c => {
      if (c.num('at') >= c.state.boards.length) { c.end(); return; }
      const ocean = oceanOf(c.state, c.state.boards[c.num('at')]);
      const here = ocean && (ocean.presence[c.p.playerId] ?? 0) > 0;
      c.pickLand('to', here ? ocean.adjacentLandIds : [], `Choose the Coastal land on board ${ocean?.boardId} that gains 1 Presence from the Ocean.`);
    },
    c => {
      const ocean = oceanOf(c.state, c.state.boards[c.num('at')]);
      const to = c.landOf('to');
      if (ocean && to) { movePresence(ocean, to, c.p.playerId); c.log(`1 Presence moved from the Ocean to ${to.id}.`); }
      c.data.at = c.num('at') + 1;
      c.jump(-1);
    },
  ],
};

// === Bringer of Dreams and Nightmares ===

const terrorOfDeckCard = (state: GameState, position: number): string => {
  if (state.scenario === 'terror') return '';
  // `position` cards are earned before this one is on top.
  const left = state.fearDeck.length - position;
  const [, middle, last] = fearDeckSizes(state);
  return left <= last ? ' · Terror Level III' : left <= middle + last ? ' · Terror Level II' : ' · Terror Level I';
};

const BRINGER: Record<string, Step[]> = {
  'power:dread_apparitions': [c => { c.land.dread = true; c.fear(1); }],
  'power:dreams_of_the_dahan': [
    c => {
      const near = c.land.adjacentLandIds.some(id => c.state.lands[id].dahan > 0);
      const fear = Math.min(3, c.land.dahan);
      const settled = has(c.land, ['town', 'city']);
      c.choose('mode', `Choose an effect in ${c.land.id}.`, [
        opt('gather', 'Gather up to 2 Dahan', near ? 'From adjacent lands.' : 'No adjacent land has Dahan.', !near),
        opt('fear', `${fear} Fear`, settled ? '1 Fear per Dahan here, up to 3.' : 'Needs a Town or City in this land.', !settled || !fear),
      ]);
    },
    c => {
      if (c.data.mode === 'gather') c.gather(c.land.id, ['dahan'], 2, 'Gather up to 2 Dahan');
      else if (c.data.mode === 'fear') c.fear(Math.min(3, c.land.dahan));
    },
  ],
  'power:predatory_nightmares': [
    c => c.damage(c.land.id, 2),
    c => c.push(c.land.id, ['dahan'], 2, 'Push up to 2 Dahan'),
  ],
  'power:call_on_midnights_dream': [
    c => {
      const invaders = has(c.land, ['explorer', 'town', 'city']);
      c.choose('mode', `Choose an effect in ${c.land.id}.`, [
        opt('major', 'Gain a Major Power', c.land.dahan ? `Forget this card for it to gain ${c.land.dahan} Energy and play the Major now.` : 'Needs Dahan in this land.', !c.land.dahan),
        opt('fear', '2 Fear', invaders ? 'Invaders are present.' : 'Needs Invaders in this land.', !invaders),
      ]);
    },
    c => {
      if (c.data.mode === 'fear') c.fear(2);
      if (c.data.mode !== 'major') { c.end(); return; }
      c.data.dahan = c.land.dahan;
      const options = drawCards(c, 'major', 4);
      if (!options.length) { c.end(); return; }
      queuePending(c.state, { type: 'gain_power_draft', playerId: c.p.playerId, deck: 'major', options, effectKey: 'major' });
    },
    c => {
      const { player } = c;
      const kept = [...player.hand, ...player.played, ...player.discard].includes(c.str('card'));
      if (kept) { c.end(); return; }
      player.energy += c.num('dahan');
      c.log(`${player.name} gained ${c.num('dahan')} Energy.`);
      const card = ALL_POWERS[c.str('major')];
      if (!card || !player.hand.includes(card.id)) { c.end(); return; }
      const cost = cardCost(c.state, card.id);
      c.choose('play', `You may play ${card.name} now.`, [
        opt('play', cost < 0 ? `Play ${card.name} and gain 1 Energy` : `Play ${card.name} for ${cost} Energy`, cost > player.energy ? `You have ${player.energy} Energy.` : 'It does not use one of your card plays.', cost > player.energy),
        opt('keep', 'Keep it in hand', 'Play it on a later turn.'),
      ]);
    },
    c => {
      const { player } = c;
      const id = c.str('major');
      if (c.data.play !== 'play') return;
      player.hand.splice(player.hand.indexOf(id), 1);
      player.played.push(id);
      player.energy -= cardCost(c.state, id);
      c.log(`${player.name} played ${ALL_POWERS[id].name}.`);
    },
  ],
  'power:innate_spirits_may_yet_dream': [
    c => {
      if (!tiers(c).includes(0)) return;
      const shown = c.state.shownFearIds ?? [];
      const options: Option[] = [
        ...c.state.earnedFearCards.map((id, i) => ({ id, o: opt(`earned:${i}`, `Earned card ${i + 1}`, 'Waiting to be resolved.') })),
        ...c.state.fearDeck.map((id, i) => ({ id, o: opt(`deck:${i}`, i ? `Fear Deck, card ${i + 1}` : 'Top of the Fear Deck', `Not earned yet${terrorOfDeckCard(c.state, i)}.`) })),
      ].filter(({ id }) => !shown.includes(id)).map(({ o }) => o);
      c.choose('peek', 'Choose a face-down Fear Card to turn face up.', options);
    },
    c => {
      const [pile, at] = c.str('peek').split(':');
      const id = pile ? (pile === 'earned' ? c.state.earnedFearCards : c.state.fearDeck)[Number(at)] : undefined;
      if (id) {
        c.state.shownFearIds = [...(c.state.shownFearIds ?? []), id];
        c.log(`"${FEAR_CARDS[id].name}" is now face up.`);
      }
      if (!tiers(c).includes(1)) { c.end(); return; }
      const have = getPlayerElements(c.target);
      c.choose('element', `${c.target.name}: choose an Element you already have to gain 1 more.`,
        ALL_ELEMENTS.filter(el => have[el] > 0).map(el => opt(el, el[0].toUpperCase() + el.slice(1), `You have ${have[el]}.`)), c.target.id);
    },
    c => {
      const el = ALL_ELEMENTS.find(e => e === c.data.element);
      if (!el) return;
      c.target.bonusElements[el] = (c.target.bonusElements[el] ?? 0) + 1;
      c.log(`${c.target.name} gained 1 ${el[0].toUpperCase() + el.slice(1)}.`);
    },
  ],
  'power:innate_night_terrors': [c => c.fear(tiers(c).length)],
};

// === Adversaries ===

const ADVERSARY: Record<string, Step[]> = {
  // England: High Immigration builds before the Ravage.
  england_build: [c => {
    const card = c.state.immigrationCard;
    if (!card || c.num('times') <= 0) { c.end(); return; }
    buildForCard(c.state, card, 'High Immigration');
    c.data.times = c.num('times') - 1;
    c.jump(0);
  }],
  // England, Stage II: Build where Towns and Cities are densest on each board.
  england_boom: [
    c => {
      const board = c.state.boards[c.num('at')];
      if (!board) { c.end(); return; }
      const lands = c.lands.filter(l => l.boardId === board);
      const most = Math.max(0, ...lands.map(buildingCount));
      c.data.name = 'Building Boom';
      c.pickLand('where', most ? ids(lands.filter(l => buildingCount(l) === most)) : [], `Board ${board}: choose which of the most settled lands gains a Build.`);
    },
    c => {
      const land = c.landOf('where');
      if (land && canBuild(c.state, land)) {
        const built = buildInLand(c.state, land);
        if (built) note(c, `Building Boom added a ${built === 'city' ? 'City' : 'Town'} to ${land.id}.`);
      }
      c.data.at = c.num('at') + 1;
      c.jump(-1);
    },
  ],
  // Sweden: a Ravage that Blights a land draws settlers next door.
  sweden_mining_rush: [
    c => {
      const near = c.land.adjacentLandIds.map(id => c.state.lands[id]).filter(l => l && !l.isOcean && !has(l, ['town', 'city']));
      c.pickLand('where', ids(near), `Blight in ${c.land.id} draws miners. Choose an adjacent land without a Town or City for 1 Town.`);
    },
    c => {
      const land = c.landOf('where');
      if (land) { addInvader(c.state, land, 'town'); note(c, `Mining Rush added a Town to ${land.id}.`); }
    },
  ],
  // Ravages one land at a time, so follow-up effects settle in between.
  ravage_lands: [c => {
    const [first, ...rest] = list(c, 'lands');
    if (!first) { checkVictoryDefeat(c.state); c.end(); return; }
    c.data.lands = rest.join(',');
    const land = c.state.lands[first];
    if (land) ravageLand(c.state, land);
    queueAftermath(c.state);
    c.jump(0);
  }],
  // After each Explore: Blitz brings one more Explorer per board, then Sweden sways the Dahan.
  after_explore: [
    c => {
      const board = c.state.boards[c.num('at')];
      if (c.state.scenario !== 'blitz' || !board) { c.jump(2); return; }
      c.data.name = 'Blitz';
      c.pickLand('where', list(c, 'lands').filter(id => c.state.lands[id].boardId === board), `Board ${board}: choose the Explored land that gains 1 more Explorer.`);
    },
    c => {
      const land = c.landOf('where');
      if (land) { addInvader(c.state, land, 'explorer'); note(c, `Blitz added 1 more Explorer to ${land.id}.`); }
      c.data.at = c.num('at') + 1;
      c.jump(-1);
    },
    c => {
      if (!c.data.sway) return;
      for (const id of list(c, 'lands')) {
        const land = c.state.lands[id];
        if (!land.dahan || land.invaders.length < land.dahan) continue;
        land.dahan -= 1;
        loseWoundedDahan(land);
        addInvader(c.state, land, 'town');
        note(c, `Swayed by the Invaders: 1 Dahan in ${id} became a Town.`);
      }
    },
  ],
};

// === Dahan Insurrection ===

export function queueAftermath(state: GameState): boolean {
  if (!state.raids && !state.reprisals) return false;
  step(state, 'aftermath');
  return true;
}

function nearestDahanLands(state: GameState, from: string): string[] {
  // The land may be gone: a board can sink.
  const origins = state.lands[from] ? [from] : Object.keys(state.lands);
  for (let range = 0; range < 16; range++) {
    const found = getLandsWithinRange(state, origins, range).filter(id => state.lands[id].dahan > 0 && !state.lands[id].isOcean);
    if (found.length) return found;
  }
  return [];
}

/** Lands where Towns and Cities outnumber the Dahan. */
export function contestedLands(state: GameState): number {
  return Object.values(state.lands).filter(land => buildingCount(land) > land.dahan).length;
}

export function insurrectionGoalMet(state: GameState): boolean {
  const contested = contestedLands(state);
  return state.terrorLevel === 2 ? contested === 0 : state.terrorLevel === 3 && contested < state.players.length;
}

const INSURRECTION: Record<string, Step[]> = {
  aftermath: [
    c => {
      const raids = c.state.raids ?? {};
      const next = Object.keys(raids)[0];
      if (!next) { delete c.state.raids; return; }
      const land = c.state.lands[next];
      const damage = land && !land.isOcean ? Math.min(raids[next], land.dahan) : 0;
      delete raids[next];
      c.data.name = 'Constant Raiding';
      if (damage && land.invaders.length) c.damage(next, damage);
      c.jump(0);
    },
    c => {
      const next = c.state.reprisals?.[0];
      if (!next) { delete c.state.reprisals; c.end(); return; }
      c.data.name = 'Military Response';
      c.pickLand('where', nearestDahanLands(c.state, next.from), `Choose the nearest land with Dahan. 1 ${next.type === 'town' ? 'Town' : 'Explorer'} arrives there.`);
    },
    c => {
      const { type } = c.state.reprisals!.shift()!;
      const land = c.landOf('where');
      if (land) { addInvader(c.state, land, type); note(c, `Military Response: 1 ${type === 'town' ? 'Town' : 'Explorer'} arrived in ${land.id}.`); }
      c.jump(-1);
    },
  ],
  uprising: [
    c => {
      addLog(c.state, 'system', 'Coordinated Insurrection! The Dahan strike in every land at once.');
      for (const land of c.lands) {
        if (land.dahan && land.invaders.length) autoDistributeDamage(c.state, land.id, land.dahan * 2);
      }
      queueAftermath(c.state);
    },
    c => {
      const { state } = c;
      const won = insurrectionGoalMet(state);
      state.winner = won ? 'spirits' : 'invaders';
      state.phase = 'game_over';
      state.winLossReason = won
        ? 'Insurrection Victory! The Dahan hold their own across the island.'
        : 'Insurrection Defeat! The uprising came, but Towns and Cities still outnumber the Dahan in too many lands.';
      addLog(state, 'system', state.winLossReason);
    },
  ],
};

// === Rituals of Terror ===

export function ritualLands(state: GameState): string[] {
  if (state.scenario !== 'terror' || (state.phase !== 'fast_powers' && state.phase !== 'slow_powers')) return [];
  if (state.players.reduce((sum, p) => sum + p.energy, 0) < 3) return [];
  return Object.values(state.lands).filter(land => !land.isOcean && land.dahan >= 3 * state.players.length &&
    state.players.every(p => (land.presence[p.id] ?? 0) > 0) &&
    Object.values(land.presence).reduce((sum, n) => sum + n, 0) >= 3).map(land => land.id);
}

const payers = (c: Effect, key: string, title: string, fits: (p: PlayerState) => number, unit: string) => {
  const open = c.state.players.filter(p => fits(p) > 0);
  if (open.length === 1) { c.data[key] = open[0].id; return; }
  c.choose(key, title, open.map(p => opt(p.id, p.name, `${fits(p)} ${unit}`)));
};

const RITUAL: Record<string, Step[]> = {
  ritual: [
    c => c.pickLand('where', ritualLands(c.state), 'Choose the land for the Ritual. The Spirits spend 3 Energy and destroy 3 Presence there.', 'Not now'),
    c => { if (!c.landOf('where')) { c.end(); return; } c.state.ritualing = true; },
    c => payers(c, 'payer', `Who spends Energy ${c.num('paid') + 1} of 3?`, p => p.energy, 'Energy'),
    c => {
      const player = c.state.players.find(p => p.id === c.data.payer);
      if (player) player.energy -= 1;
      c.data.paid = c.num('paid') + 1;
      if (c.num('paid') < 3) c.jump(-1);
    },
    c => payers(c, 'giver', `Whose Presence in ${c.str('where')} is destroyed (${c.num('given') + 1} of 3)?`, p => c.landOf('where')!.presence[p.id] ?? 0, 'Presence here'),
    c => {
      removePresence(c.landOf('where')!, c.str('giver'));
      c.data.given = c.num('given') + 1;
      if (c.num('given') < 3) c.jump(-1);
    },
    c => {
      const { state } = c;
      delete state.ritualing;
      state.rituals = (state.rituals ?? 0) + 1;
      if (state.rituals >= 3) {
        state.winner = 'spirits';
        state.phase = 'game_over';
        state.winLossReason = 'Ritual Victory! The third Ritual of Terror drives the Invaders from the island.';
        addLog(state, 'system', state.winLossReason);
        return;
      }
      state.terrorLevel = state.rituals === 1 ? 2 : 3;
      addLog(state, 'fear', `The Ritual of Terror in ${c.str('where')} raises the Terror Level to ${state.terrorLevel === 2 ? 'II' : 'III'}.`);
      checkVictoryDefeat(state);
      if (!state.winner) resolveNextFearCard(state, state.earnedFearCards.splice(0));
    },
    c => {
      const land = c.landOf('where')!;
      const near = land.adjacentLandIds.filter(id => !c.state.lands[id].isOcean);
      const each = Math.floor(land.dahan / near.length);
      for (const id of near) for (let i = 0; i < each; i++) moveDahan(c.state, land, c.state.lands[id]);
      loseWoundedDahan(land);
      c.data.open = near.join(',');
    },
    c => {
      const land = c.landOf('where')!;
      if (!land.dahan) { c.end(); return; }
      c.pickLand('to', list(c, 'open'), `The Dahan of ${land.id} spread out evenly. Choose where one of the last ${land.dahan} goes.`);
    },
    c => {
      const land = c.landOf('where')!;
      const to = c.landOf('to')!;
      moveDahan(c.state, land, to);
      loseWoundedDahan(land);
      c.data.open = list(c, 'open').filter(id => id !== to.id).join(',');
      c.jump(-1);
    },
  ],
};

// === Setup ===

const spareTrack = (player: PlayerState): 'energy' | 'plays' =>
  player.energyTrackRevealed < SPIRITS[player.spiritId].energyTrack.length ? 'energy' : 'plays';

const SETUP: Record<string, Step[]> = {
  setup_ocean: [
    c => {
      c.data.name = SPIRITS.ocean.name;
      c.pickLand('where', ids(c.lands.filter(l => l.boardId === c.player.startingBoardId && l.isCoastal)), `${c.player.name}: choose the Coastal land for your second Presence.`);
    },
    c => {
      const land = c.landOf('where')!;
      land.presence[c.p.playerId] = (land.presence[c.p.playerId] ?? 0) + 1;
    },
  ],
  setup_explore: [c => setupExplore(c.state, 'Initial Setup Explore')],
  setup_sweden: [
    c => {
      c.data.name = 'Population Pressure at Home';
      const card = c.state.invaderDeck.shift();
      if (!card) { c.end(); return; }
      c.state.invaderDiscard.push(card);
      note(c, `${card.label} is discarded from the Invader Deck. Each board gains a Town in a matching land.`);
    },
    c => {
      const board = c.state.boards[c.num('at')];
      if (!board) { c.end(); return; }
      const card = c.state.invaderDiscard[c.state.invaderDiscard.length - 1];
      const lands = c.lands.filter(l => l.boardId === board && landMatchesInvaderCard(l, card));
      const fewest = Math.min(...lands.map(l => l.invaders.length));
      c.pickLand('where', ids(lands.filter(l => l.invaders.length === fewest)), `Board ${board}: choose the ${card.label} land with the fewest Invaders for 1 Town.`);
    },
    c => {
      const land = c.landOf('where');
      if (land) { addInvader(c.state, land, 'town'); note(c, `1 Town arrived in ${land.id}.`); }
      c.data.at = c.num('at') + 1;
      c.jump(-1);
    },
  ],
  setup_blitz: [
    c => { if (c.state.buildCard) buildForCard(c.state, c.state.buildCard, 'Setup Build'); },
    c => {
      c.state.ravageCard = c.state.buildCard;
      c.state.buildCard = null;
      setupExplore(c.state, 'Setup Explore');
    },
  ],
  setup_heart: [
    c => {
      c.data.name = "Guard the Isle's Heart";
      for (const land of c.lands) land.invaders = land.invaders.filter(u => u.type !== 'town');
      for (const id of c.state.innerLandIds ?? []) addInvader(c.state, c.state.lands[id], 'explorer');
      note(c, `All Towns leave the island. The Inner lands are ${(c.state.innerLandIds ?? []).join(', ')}.`);
    },
    ...perPlayer([
      c => {
        const player = asPlayer(c);
        const inner = (c.state.innerLandIds ?? []).find(id => c.state.lands[id].boardId === player.startingBoardId)!;
        const legal = (id: string) => c.state.lands[id].boardId === player.startingBoardId && canHoldPresence(player, c.state.lands[id], false) && !c.state.lands[id].isOcean;
        let near: string[] = [];
        for (let range = 0; !near.length && range < 8; range++) near = getLandsWithinRange(c.state, [inner], range).filter(legal);
        c.pickLand('where', near, `${player.name}: your Presence cannot enter ${inner}. Choose the nearest legal land.`);
      },
      c => queuePending(c.state, {
        type: 'place_presence', playerId: asPlayer(c).id, range: 0, selectedTrack: spareTrack(asPlayer(c)), validLandIds: [c.str('where')],
      }),
      c => {
        const player = asPlayer(c);
        for (const deck of ['minor', 'major'] as const) {
          for (const id of drawCards(c, deck, 1)) {
            player.hand.push(id);
            addLog(c.state, 'spirit', `${player.name} drew ${ALL_POWERS[id].name}.`);
          }
        }
      },
    ]),
  ],
  setup_done: [c => addLog(c.state, 'system', c.str('message'))],
};

function setupExplore(state: GameState, title: string): void {
  const card = state.invaderDeck.shift();
  if (!card) return;
  const lands = exploreForCard(state, card);
  state.buildCard = card;
  addLog(state, 'invader', `${title}: ${card.label} — ${lands.length} ${lands.length === 1 ? 'Explorer' : 'Explorers'} arrived. (${card.label} now in Build slot for Turn 1.)`);
  queueAfterExplore(state, lands, false);
}

/** Steps that follow an Explore card. `escalating` is true for a Stage II Escalation symbol outside setup. */
export function queueAfterExplore(state: GameState, lands: string[], escalating: boolean): void {
  const sway = escalating && facing(state, 'sweden');
  if (state.scenario === 'blitz' || sway) step(state, 'after_explore', { lands: lands.join(','), sway });
}

/** True when setup has steps that plain games do not. Those games must keep their exact old setup. */
export function hasGuidedSetup(state: GameState): boolean {
  return state.players.some(p => p.spiritId === 'ocean') || facing(state, 'sweden', 4) || state.scenario === 'blitz' || state.scenario === 'heart';
}

export function queueSetup(state: GameState, message: string): void {
  for (const player of state.players) {
    if (player.spiritId === 'ocean') {
      queuePending(state, { type: 'effect_step', playerId: player.id, script: 'setup_ocean', step: 0, data: {} });
    }
  }
  step(state, 'setup_explore');
  if (facing(state, 'sweden', 4)) step(state, 'setup_sweden');
  if (state.scenario === 'blitz') step(state, 'setup_blitz');
  if (state.scenario === 'heart') step(state, 'setup_heart');
  step(state, 'setup_done', { message });
}

addScripts({ ...OCEAN, ...BRINGER, ...ADVERSARY, ...INSURRECTION, ...RITUAL, ...SETUP });
