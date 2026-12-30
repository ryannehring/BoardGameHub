/** The course of a match: who acts when, and what follows by itself. rules.ts and powers.ts know the cards. */
import { nextStateRandom, resolveGameSeed, shuffleArray } from '../../hub/random';
import { distinctNames } from '../../hub/words';
import {
  ALL_KINGDOM_CARDS,
  BASE_KINGDOM_CARDS,
  getFactionBasicDeckIds,
  LOCATION_ORDER,
  REGION_IDS,
  TACTICS,
  WILD_KINGDOM_CARDS,
} from './data';
import { usePower } from './powers';
import {
  ask,
  atPlace,
  clashCards,
  clashSide,
  clean,
  count,
  councilName,
  drawCards,
  emptySlot,
  ensureKingdomDeck,
  everyCard,
  fearsFollowers,
  freshCommands,
  gainInfluence,
  getCardCommands,
  getCardLore,
  getCardTraits,
  getCardVotes,
  getEffectiveCardDef,
  goOnJourney,
  hasText,
  inRegion,
  theRegion,
  isCardBlankedInRegion,
  kindOf,
  list,
  moveSupporters,
  named,
  nextId,
  orderBids,
  placedCards,
  playerHasKingdom,
  playerOf,
  reportBids,
  rivalsOf,
  startChoosing,
  supportersIn,
  takeFrom,
  takeFromMap,
  tell,
  titleOf,
  toHand,
  verb,
  who,
  whoMustAct,
  whose,
} from './rules';
import {
  CardInstance,
  ClashReport,
  ClashReportCard,
  LocationId,
  OkcAction,
  OkcConfig,
  OkcPlayerState,
  OkcState,
  RegionId,
} from './types';

const byRegion = <T>(make: () => T): Record<RegionId, T> => ({
  highlands: make(),
  plateau: make(),
  lowlands: make(),
});
const byPlace = <T>(make: () => T) =>
  Object.fromEntries(LOCATION_ORDER.map((place) => [place, make()])) as Record<LocationId, T>;

// ---------------------------------------------------------------------------
// Setup

export function createOkcGame(config: OkcConfig): OkcState {
  const seed = resolveGameSeed(config.seed);
  const dice = { seed, rng: seed };
  const shuffle = <T>(items: T[]) => shuffleArray(items, () => nextStateRandom(dice));

  const wildCount = config.wildKingdomCount ?? 0;
  let kingdomIds: string[];
  if (wildCount > 0) {
    const wild = shuffle(WILD_KINGDOM_CARDS.map((c) => c.id)).slice(0, wildCount);
    const base = shuffle(BASE_KINGDOM_CARDS.map((c) => c.id)).slice(0, 30 - wild.length);
    kingdomIds = shuffle([...wild, ...base]);
  } else {
    kingdomIds = shuffle(BASE_KINGDOM_CARDS.map((c) => c.id));
  }

  let uidSeq = 1;
  const players: OkcPlayerState[] = config.players.map((seat) => {
    const basic = getFactionBasicDeckIds(seat.faction);
    const makeCard = (defId: string): CardInstance => ({
      uid: `c_${uidSeq++}_${defId}`,
      defId,
      ownerId: seat.id,
      originalFaction: seat.faction,
      deployInfluence: 0,
      tempCommands: [],
      tempTraits: [],
    });
    const heir = makeCard(basic.heirId);
    const deck = shuffle(basic.deckIds.map(makeCard));
    const hand = [heir, ...deck.splice(0, 5)];
    return {
      id: seat.id,
      name: seat.name,
      faction: seat.faction,
      isAi: seat.isAi,
      aiDifficulty: seat.aiDifficulty ?? 'normal',
      influence: 0,
      ledger: {},
      lore: 0,
      handSize: 6,
      deck,
      hand,
      discard: [],
      lost: [],
      burned: [],
      siteOfPowerCards: [...basic.siteCardIds],
      siteOfPowerHqs: [...basic.siteHqIds],
      hqs: [],
      tactics: basic.tacticIds.map((id) => ({
        defId: id,
        exhausted: false,
        burned: false,
        markers: TACTICS[id].setupMarkers ?? 0,
      })),
      occupiedKingdom: [],
      supplyKingdom: [],
      heraldLocation: null,
      supportersReady: 5,
      supportersLost: 0,
      secretMarkersByLocation: byPlace(() => 0),
      ...freshYear(),
    };
  });
  const orderTrack = shuffle(players.map((p) => p.id));

  const state: OkcState = {
    seed,
    rng: dice.rng,
    round: 1,
    maxRounds: config.maxRounds,
    wildKingdomCount: wildCount,
    phase: 'spring_bids',
    players,
    orderTrack,
    activePlayerId: orderTrack[0],
    kingdomDeck: kingdomIds,
    greatRoad: [null, null, null],
    kingdomDiscard: [],
    kingdomBurned: [],
    regionCards: byRegion(() => []),
    regionSupporters: byRegion(() => Object.fromEntries(players.map((p) => [p.id, 0]))),
    regionAttachments: byRegion(() => []),
    locationAttachments: byPlace(() => []),
    martialLawRegions: [],
    clashOrder: null,
    currentClashIndex: 0,
    supportersUsedClashRegions: [],
    tiedPlayerIds: [],
    tiebreakPlayed: {},
    councils: { relics: [], secrets: [], oaths: [] },
    favourHolderId: null,
    favourUses: 3,
    arrowsBlankResilientThisRound: false,
    unnaturalAbundanceThisRound: false,
    bidQueue: [],
    greatRoadTakenCountThisRound: 0,
    royalSealTriggeredBy: null,
    winnerId: null,
    log: [],
  };
  fillGreatRoad(state);
  tell(state, `Year 1 of ${config.maxRounds} begins. The turn order: ${orderWords(state)}.`);
  return state;
}

/** What starts anew for a player every year. */
const freshYear = () => ({
  bidCard: null,
  bidResolved: false,
  governedThisRound: false,
  journeyedThisRound: false,
  usedCouncilSecrets: false,
  usedCouncilOaths: false,
  usedFavourThisRound: 0,
  usedSimulacrumThisRound: false,
  passedStep: false,
  heirsResilientThisRound: false,
  heirsDeadlyThisRound: false,
  eliminateBonusThisRound: false,
  stormsBonusThisRound: false,
  stonesBonusThisRound: false,
});

const orderWords = (state: OkcState) => state.orderTrack.map((id) => who({ id })).join(', ');

// ---------------------------------------------------------------------------
// The Great Road

function fillGreatRoad(state: OkcState) {
  for (let space = 2; space >= 0; space--) {
    if (state.greatRoad[space]) continue;
    ensureKingdomDeck(state);
    state.greatRoad[space] = state.kingdomDeck.shift() ?? null;
  }
  ensureKingdomDeck(state);
}

/** One card leaves the road, two when nobody took one; the others move up and new ones come. */
function moveGreatRoad(state: OkcState) {
  const leaving: string[] = [];
  // the top card of the deck lies open too
  const known = [...state.greatRoad, state.kingdomDeck[0]];
  const toDiscard = state.greatRoadTakenCountThisRound > 0 ? 1 : 2;
  for (let space = 2; space >= 0 && leaving.length < toDiscard; space--) {
    const id = state.greatRoad[space];
    if (!id) continue;
    leaving.push(id);
    state.greatRoad[space] = null;
  }
  if (leaving.length < toDiscard && state.kingdomDeck.length > 0) leaving.push(state.kingdomDeck.shift()!);
  state.kingdomDiscard.push(...leaving);
  const staying = state.greatRoad.filter((id): id is string => id !== null);
  state.greatRoad = [...Array<null>(3 - staying.length).fill(null), ...staying];
  fillGreatRoad(state);
  const fresh = [...state.greatRoad, state.kingdomDeck[0]].filter((id): id is string => Boolean(id) && !known.includes(id));
  const titles = (ids: string[]) => list(ids.map((id) => ALL_KINGDOM_CARDS[id].title));
  const news = [...(leaving.length ? [`${titles(leaving)} left`] : []), ...(fresh.length ? [`${titles(fresh)} came`] : [])];
  if (news.length) tell(state, `The Great Road moves on: ${news.join(', ')}.`);
}

// ---------------------------------------------------------------------------
// Spring

function openBids(state: OkcState) {
  state.phase = 'spring_resolve_bids';
  reportBids(state);
  const sealed = state.players.find(
    (p) => p.bidCard && p.tactics.some((t) => t.defId === 'tac_royal_seal' && !t.exhausted && !t.burned),
  );
  if (sealed && state.bidQueue.length > 1) ask(state, { kind: 'royal_seal', playerId: sealed.id });
  else startChoosing(state);
}

/** The next player in turn order who has not finished this step; true when all have. */
function stepIsOver(state: OkcState): boolean {
  const next = state.orderTrack.find((id) => !playerOf(state, id).passedStep);
  if (next) {
    state.activePlayerId = next;
    return false;
  }
  startStep(state);
  return true;
}
function startStep(state: OkcState, phase = state.phase) {
  state.phase = phase;
  for (const p of state.players) p.passedStep = false;
  state.activePlayerId = state.orderTrack[0];
}

function layRegionCards(state: OkcState, me: OkcPlayerState, assignments: Partial<Record<RegionId, string>>): boolean {
  const laid = REGION_IDS.filter((r) => assignments[r]);
  const uids = laid.map((r) => assignments[r]!);
  if (laid.length !== Math.min(3, me.hand.length) || new Set(uids).size !== uids.length) return false;
  if (uids.some((uid) => !me.hand.some((c) => c.uid === uid))) return false;
  for (const region of laid) {
    state.regionCards[region].push({
      card: takeFrom(me.hand, assignments[region]!)!,
      ownerId: me.id,
      revealed: false,
    });
  }
  me.passedStep = true;
  return true;
}

function tellSupporters(state: OkcState, me: OkcPlayerState) {
  const placed = REGION_IDS.filter((r) => me.placedThisTurn?.[r]);
  if (placed.length) {
    tell(
      state,
      `${who(me)} placed ${list(placed.map((r) => `${count(me.placedThisTurn![r]!, 'supporter')} ${inRegion(r)}`))}.`,
      { by: me },
    );
  }
  delete me.placedThisTurn;
}

// ---------------------------------------------------------------------------
// Battles

const onlyStrengthCounts = (state: OkcState, region: RegionId) =>
  state.regionAttachments[region].some((a) => a.defId === 'kg_cracked_sundial');

function beginBattle(state: OkcState) {
  const region = state.clashOrder?.[state.currentClashIndex];
  if (!region) {
    beginAutumn(state);
    return;
  }
  state.tieRound = 0;
  state.clashBonuses = [];
  for (const rc of state.regionCards[region]) rc.revealed = true;
  const sides = state.orderTrack.flatMap((id) => {
    const cards = state.regionCards[region].filter((rc) => rc.ownerId === id);
    return cards.length ? [`${who({ id })} ${verb({ id }, 'has', 'have')} ${list(cards.map((rc) => named(rc.card)))}`] : [];
  });
  startStep(state, 'summer_clash_day');
  tell(
    state,
    `Battle ${state.currentClashIndex + 1} of 3, ${inRegion(region)}: ${sides.length ? sides.join('; ') : 'nobody has a card there'}.`,
  );
  startDay(state, region);
}

function startDay(state: OkcState, region: RegionId) {
  freshCommands(state);
  if (onlyStrengthCounts(state, region)) fight(state, region);
}

/** Who is killed when the night comes, and by what. Everything that kills works at the same moment. */
function nightPlan(state: OkcState, region: RegionId) {
  const cards = clashCards(state, region).map((rc) => {
    const owner = playerOf(state, rc.ownerId);
    const traits = getCardTraits(state, owner, rc.card, region);
    return {
      rc,
      owner,
      traits,
      title: titleOf(rc.card),
      kind: kindOf(state, owner.id, rc.card, region),
      safe: traits.includes('invulnerable'),
      deadly: getCardCommands(state, owner, rc.card, region).includes('deadly'),
      blank: isCardBlankedInRegion(state, owner.id, rc.card, region),
    };
  });
  type Fighter = (typeof cards)[number];
  const lines: string[] = [];
  const killed = new Map<Fighter, string>();
  const killers = new Set<Fighter>();
  const powder: string[] = [];
  const faces = (f: Fighter, kind: string) => cards.some((o) => o.owner !== f.owner && o.kind === kind);

  for (const f of cards) {
    if (!f.blank && !f.safe && fearsFollowers(f.rc.card) && faces(f, 'follower')) {
      killed.set(f, 'a rival Follower');
      lines.push(`${f.title} is killed: a rival Follower is here.`);
    }
    // these two are killed even when they are Invulnerable
    if (!f.blank && hasText(f.rc.card, 'uprising_adv_guerrilla') && faces(f, 'heir')) {
      killed.set(f, 'a rival Heir');
      lines.push(`${f.title} are killed: a rival Heir is here.`);
    }
    if (f.kind === 'heir' && playerHasKingdom(f.owner, 'kg_assassins_guild') && faces(f, 'follower')) {
      killed.set(f, 'a rival Follower');
      lines.push(`${f.title} is killed: a rival Follower is here (Assassins’ Guild).`);
    }
  }
  for (const f of cards) {
    const rivals = cards.filter((o) => o.owner !== f.owner);
    const goesOff = !f.blank && hasText(f.rc.card, 'uprising_adv_black_powder');
    const inReach = f.deadly ? rivals : goesOff ? rivals.filter((o) => o.kind === 'captain' || o.kind === 'heir') : [];
    if (!inReach.length) continue;
    const victims = inReach.filter((o) => !o.safe);
    const spared = inReach.filter((o) => o.safe && !killed.has(o));
    for (const victim of victims) if (!killed.has(victim)) killed.set(victim, f.title);
    if (victims.length) killers.add(f);
    if (goesOff && victims.some((o) => o.kind === 'captain' || o.kind === 'heir')) powder.push(f.owner.id);
    lines.push(
      `${f.title}${f.deadly ? ' is Deadly' : ' goes off'}: ${victims.length ? `it kills ${list(victims.map((o) => o.title))}` : 'nobody is killed'}.${
        spared.length ? ` ${list(spared.map((o) => o.title))} cannot be killed.` : ''
      }`,
    );
  }
  return { lines, killed, killers, powder };
}

const lowestWinsIn = (state: OkcState, region: RegionId, dead: string[] = []) =>
  clashCards(state, region).some(
    (rc) =>
      !dead.includes(rc.card.uid) &&
      hasText(rc.card, 'gathering_adv_ritual_eye') &&
      !isCardBlankedInRegion(state, rc.ownerId, rc.card, region),
  );

/** How a battle would end if the night came now. Cards that lie face down count too: do not show this to anybody. */
export function forecast(state: OkcState, region: RegionId) {
  const dead = onlyStrengthCounts(state, region)
    ? []
    : [...nightPlan(state, region).killed.keys()].map((f) => f.rc.card.uid);
  return {
    lowestWins: lowestWinsIn(state, region, dead),
    totalOf: (id: string) => clashSide(state, region, id, { dead, hiddenToo: true }).total,
  };
}

function night(state: OkcState, region: RegionId) {
  const { lines, killed, killers, powder } = nightPlan(state, region);
  const fallen: (ClashReportCard & { ownerId: string })[] = [];
  for (const [f, killedBy] of killed) {
    const { card } = takeFromMap(state, f.rc.card.uid)!;
    const strength = getEffectiveCardDef(card).strength;
    const siege = f.kind === 'heir' && f.owner.occupiedKingdom.find((s) => s.kingdomDefId === 'kg_siege_commander');
    const helm = playerHasKingdom(f.owner, 'kg_old_kings_helm');
    const wentTo = siege || helm ? 'hand' : f.traits.includes('resilient') ? 'discard' : 'lost';
    fallen.push({
      ownerId: f.owner.id,
      uid: card.uid,
      defId: card.defId,
      ...(card.copiedDefId ? { copiedDefId: card.copiedDefId } : {}),
      strength,
      ...(f.rc.via ? { via: f.rc.via } : {}),
      killedBy,
      wentTo,
    });
    if (siege) {
      lines.push(`The Siege Commander brings ${f.title} back to the hand and is gone.`);
      state.kingdomDiscard.push(emptySlot(state, f.owner, siege));
    } else if (helm) lines.push(`Old King’s Helm: ${f.title} comes back to the hand.`);
    if (wentTo === 'hand') toHand(state, f.owner, card);
    else f.owner[wentTo].push(clean(card));
  }

  if (killed.size > 0) {
    const gain = (p: OkcPlayerState, from: string, lore: number, source: 'kingdom' | 'people') => {
      const gained = gainInfluence(state, p, 1, source);
      p.lore += lore;
      lines.push(`${from}: ${gained} Influence${lore ? ` and ${lore} Lore` : ''} for ${who(p)}.`);
    };
    for (const p of state.players) {
      const mine = [...killers].filter((f) => f.owner === p);
      if (playerHasKingdom(p, 'wkg_blood_seeking_box')) gain(p, 'Blood Seeking Box', 1, 'kingdom');
      if (mine.length && p.eliminateBonusThisRound) gain(p, 'School of the Streets', 1, 'people');
      if (mine.some((f) => f.kind === 'heir') && playerHasKingdom(p, 'kg_assassins_guild')) gain(p, 'Assassins’ Guild', 0, 'kingdom');
    }
  }
  for (const playerId of powder) ask(state, { kind: 'powder', playerId });
  return { lines, fallen };
}

/** The night, then the count, and who wins. */
function fight(state: OkcState, region: RegionId) {
  for (const rc of state.regionCards[region]) rc.revealed = true;
  const onlyStrength = onlyStrengthCounts(state, region);
  const { lines, fallen } = onlyStrength ? { lines: [], fallen: [] } : night(state, region);
  const sides = state.orderTrack
    .map((id) => {
      const side = clashSide(state, region, id);
      const dead = fallen.filter((c) => c.ownerId === id).map(({ ownerId: _, ...card }) => card);
      return { ...side, cards: [...side.cards, ...dead] };
    })
    .filter((side) => side.cards.length > 0 || side.bonuses.length > 0);
  if (!state.supportersUsedClashRegions.includes(region)) state.supportersUsedClashRegions.push(region);

  const lowestWins = lowestWinsIn(state, region);
  const totals = sides.map((s) => s.total).filter((n) => n > 0);
  const best = lowestWins ? Math.min(...totals) : Math.max(...totals);
  const ahead = sides.filter((s) => s.total > 0 && s.total === best).map((s) => s.playerId);
  const report: ClashReport = {
    id: nextId(state),
    round: state.round,
    battle: state.currentClashIndex + 1,
    region,
    tieRound: state.tieRound ?? 0,
    ...(onlyStrength ? { onlyStrength } : {}),
    ...(lowestWins ? { lowestWins } : {}),
    night: lines,
    sides,
    outcome: ahead.length === 1 ? 'won' : ahead.length ? 'tie' : 'nobody',
    winnerId: ahead.length === 1 ? ahead[0] : null,
  };
  state.clashReport = report;
  if (lines.length) {
    tell(state, `The night ${inRegion(region)}: ${lines.join(' ')}`, { about: [...new Set(fallen.map((c) => c.ownerId))] });
  }
  const score = sides.map((s) => `${who({ id: s.playerId })} ${s.total}`).join(', ');
  const everybody = sides.map((s) => s.playerId);
  if (report.outcome === 'won') {
    const winner = playerOf(state, report.winnerId!);
    tell(
      state,
      `${who(winner)} won the battle ${inRegion(region)}${lowestWins ? ' (the lowest strength wins)' : ''}. The strengths: ${score}.`,
      { by: winner, about: everybody },
    );
    settle(state, region, winner);
    return;
  }
  if (report.outcome === 'nobody') {
    tell(state, `Nobody has any strength ${inRegion(region)}: nobody wins there.`, { about: everybody });
    settle(state, region);
    return;
  }
  tell(state, `A tie ${inRegion(region)}: ${score}.`, { about: ahead });
  const tied = state.orderTrack.filter((id) => ahead.includes(id));
  state.phase = 'summer_clash_tiebreak';
  state.tiedPlayerIds = tied;
  state.tiebreakPlayed = {};
  nextTied(state, region);
}

/** The next tied player who can add a card; when all have decided, the battle goes on or ends without a winner. */
function nextTied(state: OkcState, region: RegionId) {
  for (const id of state.tiedPlayerIds) {
    if (state.tiebreakPlayed[id] !== undefined) continue;
    if (playerOf(state, id).hand.length > 0) {
      state.activePlayerId = id;
      return;
    }
    state.tiebreakPlayed[id] = 'pass';
  }
  const added = state.tiedPlayerIds.flatMap((id) => {
    const card = state.tiebreakPlayed[id];
    return card === 'pass' ? [] : [{ id, card }];
  });
  state.tiebreakPlayed = {};
  if (added.length === 0) {
    tell(state, `Nobody added a card ${inRegion(region)}: the battle ends without a winner.`, { about: state.tiedPlayerIds });
    settle(state, region);
    return;
  }
  // only the new cards count now, and they have a Day and a Night again
  state.tieRound = (state.tieRound ?? 0) + 1;
  state.clashBonuses = [];
  for (const { id, card } of added) {
    state.regionCards[region].push({ card, ownerId: id, revealed: true, tieRound: state.tieRound });
  }
  tell(
    state,
    `New cards ${inRegion(region)}: ${added.map(({ id, card }) => `${who({ id })} ${verb({ id }, 'has', 'have')} ${named(card)}`).join('; ')}.`,
  );
  startStep(state, 'summer_clash_day');
  for (const p of state.players) p.passedStep = !state.tiedPlayerIds.includes(p.id);
  stepIsOver(state);
  startDay(state, region);
}

/** The region is decided. The winner takes a place, otherwise the next battle begins. */
function settle(state: OkcState, region: RegionId, winner?: OkcPlayerState) {
  state.tiedPlayerIds = [];
  for (const p of state.players) {
    if (!p.stormsBonusThisRound) continue;
    const most = (n: (id: string) => number) => n(p.id) > 0 && rivalsOf(state, p.id).every((r) => n(r.id) < n(p.id));
    const parts: string[] = [];
    if (most((id) => supportersIn(state, region, id))) {
      parts.push(`${gainInfluence(state, p, 1, 'people')} Influence for the most supporters`);
    }
    if (most((id) => state.regionCards[region].filter((rc) => rc.ownerId === id).length)) {
      p.lore += 1;
      parts.push('1 Lore for the most cards');
    }
    if (parts.length) tell(state, `School of the Storms: ${who(p)} ${verb(p, 'gets', 'get')} ${list(parts)} ${inRegion(region)}.`, { by: p });
  }
  if (!winner) {
    state.clashDone = true;
    return;
  }
  const mine = state.regionCards[region].filter((rc) => rc.ownerId === winner.id);
  if (mine.some((rc) => hasText(rc.card, 'clans_adv_riders_north_sky') && !isCardBlankedInRegion(state, winner.id, rc.card, region))) {
    tell(state, `Riders of the North Sky: ${gainInfluence(state, winner, 1, 'people')} Influence for ${who(winner)}.`, { by: winner });
  }
  if (
    playerHasKingdom(winner, 'kg_old_kings_signet') &&
    mine.some((rc) => kindOf(state, winner.id, rc.card, region) === 'heir')
  ) {
    tell(state, `Old King’s Signet: ${gainInfluence(state, winner, 1, 'kingdom')} Influence for ${who(winner)}, whose Heir won.`, { by: winner });
  }
  state.phase = 'summer_claim_reward';
  state.activePlayerId = winner.id;
}

// ---------------------------------------------------------------------------
// Autumn, winter, and the next year

function beginAutumn(state: OkcState) {
  startStep(state, 'autumn_actions');
  freshCommands(state);
  for (const p of state.players) {
    // the Clockwork Messengers run a second time
    for (const slot of p.occupiedKingdom) if (slot.kingdomDefId === 'kg_clockwork_messengers') slot.usedThisRound = false;
  }
  tell(state, 'Autumn begins. In turn order everybody can send cards to a council or on a journey, and buy cards with Lore.');
}

/** These lie on a region for one year only. */
const ONE_YEAR = ['kg_cracked_sundial', 'kg_poisoners_ball', 'kg_ruined_citadel', 'wkg_sudden_eclipse'];

function winter(state: OkcState) {
  for (const p of state.players) {
    const deal = p.occupiedKingdom.find((s) => s.kingdomDefId === 'wkg_a_dread_deal');
    if (deal && p.lost.length > 0) {
      const burned = p.lost.splice(0);
      p.burned.push(...burned);
      p.lore += 2;
      tell(state, `A Dread Deal: ${burned.length} of ${whose(p)} lost cards ${burned.length === 1 ? 'is' : 'are'} burned, for 2 Lore.`, { by: p });
    } else if (deal) {
      state.kingdomDiscard.push(emptySlot(state, p, deal));
      tell(state, `A Dread Deal: ${who(p)} had no lost card, so the deal is off.`, { by: p });
    }
    const onMap = REGION_IDS.reduce((sum, r) => sum + supportersIn(state, r, p.id), 0);
    if (onMap && playerHasKingdom(p, 'wkg_the_wyrm')) {
      for (const r of REGION_IDS) state.regionSupporters[r][p.id] = 0;
      tell(state, `The Wyrm burned ${onMap} of ${whose(p)} supporters. They never come back.`, { by: p, about: [p.id] });
    }
  }
  for (const region of REGION_IDS) {
    state.regionAttachments[region] = state.regionAttachments[region].filter((a) => {
      a.usedThisRound = false;
      if (!ONE_YEAR.includes(a.defId)) return true;
      state.kingdomDiscard.push(a.defId);
      return false;
    });
  }

  const gone: string[] = [];
  for (const p of state.players) {
    p.heraldLocation = null;
    if (p.stonesBonusThisRound) continue;
    let n = 0;
    for (const region of REGION_IDS) {
      const here = supportersIn(state, region, p.id);
      n += here;
      p.supportersLost += here;
      state.regionSupporters[region][p.id] = 0;
    }
    if (n) gone.push(`${who(p)} ${n}`);
  }
  tell(
    state,
    `Winter: the cards on the map go to the discard piles${gone.length ? `, and the supporters there are lost (${gone.join(', ')})` : ''}.`,
    { about: state.players.filter((p) => gone.some((g) => g.startsWith(who(p)))).map((p) => p.id) },
  );
  for (const region of REGION_IDS) {
    const staying: OkcState['regionCards'][RegionId] = [];
    for (const { card, ownerId } of state.regionCards[region]) {
      if (card.temporaryToken) continue; // only in matches from before
      const years = card.deployInfluence;
      clean(card);
      if (years > 0) {
        card.deployInfluence = years - 1;
        staying.push({ card, ownerId, revealed: true, via: 'deploy' });
      } else playerOf(state, ownerId).discard.push(card);
    }
    state.regionCards[region] = staying;
  }
  if (state.round >= state.maxRounds) crown(state);
  else nextYear(state);
}

function nextYear(state: OkcState) {
  state.round += 1;
  state.clashOrder = null;
  state.currentClashIndex = 0;
  state.supportersUsedClashRegions = [];
  state.martialLawRegions = [];
  delete state.martialLawBy;
  delete state.tourney;
  state.tieRound = 0;
  state.clashBonuses = [];
  state.arrowsBlankResilientThisRound = false;
  state.unnaturalAbundanceThisRound = false;
  state.greatRoadTakenCountThisRound = 0;
  state.royalSealTriggeredBy = null;
  startStep(state, 'spring_bids');

  // the most Influence goes first; among equals the one who was behind
  const before = [...state.orderTrack];
  state.orderTrack = [...before].sort(
    (a, b) => playerOf(state, b).influence - playerOf(state, a).influence || before.indexOf(b) - before.indexOf(a),
  );
  state.activePlayerId = state.orderTrack[0];
  tell(state, `Year ${state.round} of ${state.maxRounds} begins. The turn order: ${orderWords(state)}.`);

  freshCommands(state);
  for (const card of everyCard(state)) delete card.usedThisRound;
  for (const p of state.players) {
    Object.assign(p, freshYear());
    for (const thing of [...p.occupiedKingdom, ...p.supplyKingdom, ...p.hqs, ...p.tactics]) thing.usedThisRound = false;
    drawCards(state, p);
  }
  const advisor = state.players.find((p) => playerHasKingdom(p, 'kg_propaganda_advisor'));
  if (advisor) ask(state, { kind: 'turn_order', playerId: advisor.id });
}

function crown(state: OkcState) {
  for (const p of state.players) {
    if (playerHasKingdom(p, 'wkg_once_crown_found')) {
      gainInfluence(state, p, 3, 'kingdom', false);
      tell(state, `The Once Crown, Found: 3 Influence for ${who(p)}.`, { by: p });
    }
    const rest = Math.floor(p.lore / 2);
    if (rest > 0 && p.siteOfPowerCards.length + p.siteOfPowerHqs.length === 0) {
      gainInfluence(state, p, rest, 'lore', false);
      tell(state, `${whose(p)} Site of Power is empty: ${p.lore} Lore ${verb(p, 'turns', 'turns')} into ${rest} Influence.`, { by: p });
    }
  }
  const most = Math.max(...state.players.map((p) => p.influence));
  const first = state.orderTrack.map((id) => playerOf(state, id)).filter((p) => p.influence === most);
  const crowned = first.find((p) => playerHasKingdom(p, 'wkg_once_crown_found'));
  const favoured = first.find((p) => p.id === state.favourHolderId);
  const winner = crowned ?? favoured ?? first[0];
  if (first.length > 1) state.tieBrokenBy = crowned ? 'crown' : favoured ? 'favour' : 'order';
  state.winnerId = winner.id;
  state.phase = 'game_over';
  tell(state, `${who(winner)} ${verb(winner, 'wins', 'win')} the Old King’s Crown with ${winner.influence} Influence.`, { by: winner });
}

// ---------------------------------------------------------------------------
// Actions

/** Everything that follows by itself, until somebody has to decide again. */
function goOn(state: OkcState) {
  while (!state.questions?.length) {
    delete state.questions;
    if (state.clashDone) {
      delete state.clashDone;
      state.currentClashIndex += 1;
      beginBattle(state);
    } else if (state.phase === 'spring_bids' && whoMustAct(state).length === 0) {
      openBids(state);
    } else if (state.phase === 'spring_resolve_bids' && !state.players.some((p) => p.bidCard)) {
      moveGreatRoad(state);
      startStep(state, 'spring_heralds');
    } else if (state.phase === 'spring_region_cards' && whoMustAct(state).length === 0) {
      startStep(state, 'spring_actions');
      tell(state, 'All hidden cards lie on the map.');
    } else return;
  }
}

/** Does what a player asked for, or nothing at all and says no. */
function act(state: OkcState, me: OkcPlayerState, action: OkcAction): boolean {
  if (action.type === 'STAND_IN' || action.type === 'TAKE_OVER') return changeSeat(state, me, action);
  if (action.type === 'USE_POWER') {
    if (!usePower(state, me, action.power, action.picks)) return false;
    if (state.phase === 'spring_resolve_bids' && !action.power.startsWith('q:')) orderBids(state);
    return true;
  }
  if (state.questions?.length || !whoMustAct(state).includes(me.id)) return false;

  switch (action.type) {
    case 'SUBMIT_BID': {
      if (state.phase !== 'spring_bids') return false;
      const card = takeFrom(me.hand, action.cardUid);
      if (!card) return false;
      me.bidCard = card;
      return true;
    }
    case 'KEEP_BID': {
      if (state.phase !== 'spring_resolve_bids' || !me.bidCard) return false;
      const card = me.bidCard;
      me.bidCard = null;
      me.bidResolved = true;
      tell(state, `${who(me)} took nothing. ${titleOf(card)} went back to the hand.`, { by: me });
      toHand(state, me, card);
      orderBids(state);
      return true;
    }
    case 'PLACE_HERALD': {
      if (state.phase !== 'spring_heralds' || !LOCATION_ORDER.includes(action.location)) return false;
      me.heraldLocation = action.location;
      me.passedStep = true;
      tell(state, `${who(me)} sent the Herald to ${atPlace(action.location)}.`, { by: me });
      if (stepIsOver(state)) state.phase = 'spring_region_cards';
      return true;
    }
    case 'SUBMIT_REGION_CARDS':
      return state.phase === 'spring_region_cards' && layRegionCards(state, me, action.assignments);
    case 'PLACE_SUPPORTERS': {
      const { region, count: n } = action;
      if (state.phase !== 'spring_actions' || !(n > 0) || me.supportersReady < n || !REGION_IDS.includes(region)) return false;
      moveSupporters(state, me.id, region, 'ready', -n);
      me.placedThisTurn = { ...me.placedThisTurn, [region]: (me.placedThisTurn?.[region] ?? 0) + n };
      return true;
    }
    case 'TAKE_BACK_SUPPORTER': {
      const placed = me.placedThisTurn?.[action.region] ?? 0;
      if (state.phase !== 'spring_actions' || placed < 1) return false;
      moveSupporters(state, me.id, action.region, 'ready');
      me.placedThisTurn![action.region] = placed - 1;
      return true;
    }
    case 'SET_CLASH_ORDER': {
      if (state.phase !== 'summer_clash_order' || !REGION_IDS.every((r) => action.order.includes(r))) return false;
      state.clashOrder = [...action.order];
      state.currentClashIndex = 0;
      tell(state, `${who(me)} set the order of the battles: ${action.order.map(theRegion).join(', then ')}.`, { by: me });
      beginBattle(state);
      return true;
    }
    case 'PASS_STEP':
      return passStep(state, me);
    case 'SUBMIT_TIEBREAK': {
      if (state.phase !== 'summer_clash_tiebreak') return false;
      const card = action.cardUid === null ? 'pass' : takeFrom(me.hand, action.cardUid);
      if (!card) return false;
      state.tiebreakPlayed[me.id] = card;
      nextTied(state, state.clashOrder![state.currentClashIndex]);
      return true;
    }
    case 'AUTUMN_GOVERN': {
      const card = me.hand.find((c) => c.uid === action.cardUid);
      if (state.phase !== 'autumn_actions' || me.governedThisRound || !card || !state.councils[action.council]) return false;
      const votes = getCardVotes(state, me, card);
      if (votes < 1) return false;
      me.governedThisRound = true;
      state.councils[action.council].push({ card: clean(takeFrom(me.hand, card.uid)!), ownerId: me.id });
      tell(state, `${who(me)} sent ${titleOf(card)} to the ${councilName(action.council)}: ${count(votes, 'vote')}.`, { by: me });
      return true;
    }
    case 'AUTUMN_JOURNEY': {
      if (state.phase !== 'autumn_actions' || me.journeyedThisRound) return false;
      const onMap = playerHasKingdom(me, 'kg_adventuring_party') ? placedCards(state, me.id).map(({ rc }) => rc.card) : [];
      const card = [...me.hand, ...onMap].find((c) => c.uid === action.cardUid);
      if (!card || getCardLore(state, me, card) < 1) return false;
      me.journeyedThisRound = true;
      goOnJourney(state, me, takeFrom(me.hand, card.uid) ?? takeFromMap(state, card.uid)!.card);
      return true;
    }
  }
}

function passStep(state: OkcState, me: OkcPlayerState): boolean {
  if (!['spring_actions', 'summer_clash_day', 'autumn_actions'].includes(state.phase)) return false;
  me.passedStep = true;
  if (state.phase === 'spring_actions') {
    tellSupporters(state, me);
    if (stepIsOver(state)) {
      state.phase = 'summer_clash_order';
      state.activePlayerId =
        state.players.find((p) => p.stormsBonusThisRound)?.id ?? state.orderTrack[state.orderTrack.length - 1];
    }
  } else if (stepIsOver(state)) {
    if (state.phase === 'summer_clash_day') fight(state, state.clashOrder![state.currentClashIndex]);
    else winter(state);
  }
  return true;
}

/** The computer plays for somebody who is gone, or a person sits down where a computer played. */
function changeSeat(
  state: OkcState,
  me: OkcPlayerState,
  action: Extract<OkcAction, { type: 'STAND_IN' | 'TAKE_OVER' }>,
): boolean {
  if (action.type === 'TAKE_OVER') {
    if (!me.isAi) return false;
    const before = me.name;
    me.name = distinctNames([...rivalsOf(state, me.id).map((p) => p.name), action.name.trim() || before]).pop()!;
    me.isAi = false;
    delete me.standIn;
    tell(state, `${who(me)} ${verb(me, 'plays', 'play')} for ${before} now.`, { by: me });
    return true;
  }
  if (action.on ? me.isAi : !me.standIn) return false;
  me.isAi = action.on;
  if (action.on) me.standIn = true;
  else delete me.standIn;
  tell(
    state,
    action.on
      ? `${who(me)} went away. The computer plays for ${verb(me, 'them', 'you')} until ${verb(me, 'they are', 'you are')} back.`
      : `${who(me)} ${verb(me, 'is back and plays', 'are back and play')} again.`,
    { by: me },
  );
  return true;
}

/** The state after this action; the very same state when it is not allowed. */
export function applyOkcAction(prev: OkcState, action: OkcAction): OkcState {
  if (prev.phase === 'game_over') return prev;
  const state = structuredClone(prev);
  const me = playerOf(state, action.playerId);
  if (!me || !act(state, me, action)) return prev;
  goOn(state);
  return state;
}
