import { getEffectiveDefend, landMatchesInvaderCard, ravageAttack } from '../engine/coreOps';
import type { GameState, InvaderUnit } from '../engine/types';

export type MapTone = 'presence' | 'dahan' | 'blight' | 'defend' | 'invader' | 'damage' | 'wilds' | 'disease' | 'beasts' | 'strife';

interface ChangeLabel {
  tone: MapTone;
  label: string;
  detail?: string;
}

export interface MapChanges {
  lands: { id: string; changes: ChangeLabel[] }[];
  moves: { from: string; to: string; pieces: string[] }[];
}

const pieceNames = {
  city: ['City', 'Cities'],
  town: ['Town', 'Towns'],
  explorer: ['Explorer', 'Explorers'],
} as const;

function invaderLocations(state: GameState) {
  const result = new Map<string, { landId: string; unit: InvaderUnit }>();
  for (const land of Object.values(state.lands)) {
    for (const unit of land.invaders) result.set(unit.id, { landId: land.id, unit });
  }
  return result;
}

export function collectMapChanges(before: GameState | null, after: GameState): MapChanges {
  const result: MapChanges = { lands: [], moves: [] };
  if (!before || before === after || before.turn > after.turn ||
      before.boards.join() !== after.boards.join()) return result;

  const oldUnits = invaderLocations(before);
  const newUnits = invaderLocations(after);
  const dahanGains: string[] = [];
  const dahanLosses: string[] = [];

  function addMove(from: string, to: string, piece: string) {
    const route = result.moves.find(move => move.from === from && move.to === to);
    if (!route) result.moves.push({ from, to, pieces: [piece] });
    else if (!route.pieces.includes(piece)) route.pieces.push(piece);
  }

  for (const land of Object.values(after.lands)) {
    const old = before.lands[land.id];
    if (!old) continue;
    const changes: ChangeLabel[] = [];
    function signed(tone: MapTone, delta: number, name: string, detail?: string) {
      if (delta) changes.push({ tone, label: (delta > 0 ? '+' : '−') + Math.abs(delta) + ' ' + name, detail });
    }

    const wildsDelta = (land.wilds ?? 0) - (old.wilds ?? 0);
    const diseaseDelta = (land.disease ?? 0) - (old.disease ?? 0);
    const previousDefend = getEffectiveDefend(before, old);
    if (before.phase === 'invader_phase' && before.invaderSubPhase !== after.invaderSubPhase && !old.skipInvaderActions) {
      if (before.invaderSubPhase === 'ravage' && !after.winner && previousDefend > 0 && landMatchesInvaderCard(old, before.ravageCard)) {
        const attack = ravageAttack(before, old);
        if (attack > 0 && previousDefend >= attack) changes.push({ tone: 'defend', label: 'Ravage defended' });
      }
      if (before.invaderSubPhase === 'build' && diseaseDelta < 0 && old.invaders.length && landMatchesInvaderCard(old, before.buildCard)) {
        changes.push({ tone: 'disease', label: 'Build prevented' });
      }
      const revealed = after.exploreCard ?? (after.phase === 'slow_powers' ? after.buildCard : null);
      if (before.invaderSubPhase === 'explore' && wildsDelta < 0 && landMatchesInvaderCard(old, revealed)) {
        changes.push({ tone: 'wilds', label: 'Explore prevented' });
      }
    }
    signed('wilds', wildsDelta, 'Wilds');
    signed('disease', diseaseDelta, 'Disease');
    signed('beasts', (land.beasts ?? 0) - (old.beasts ?? 0), 'Beasts');
    const strifeIn = (where: typeof land) => where.invaders.reduce((sum, unit) => sum + (unit.strife ?? 0), 0);
    signed('strife', strifeIn(land) - strifeIn(old), 'Strife');
    signed('blight', land.blight - old.blight, 'Blight');
    for (const player of after.players) {
      signed('presence', (land.presence[player.id] ?? 0) - (old.presence[player.id] ?? 0), 'Presence', player.name);
    }
    const dahanDelta = land.dahan - old.dahan;
    signed('dahan', dahanDelta, 'Dahan');
    if (dahanDelta > 0) dahanGains.push(land.id);
    if (dahanDelta < 0) dahanLosses.push(land.id);

    const defendDelta = getEffectiveDefend(after, land) - previousDefend;
    if (after.turn === before.turn || defendDelta > 0) signed('defend', defendDelta, 'Defend');

    // IDs distinguish actual Push/Gather movement from a removal and a new piece
    // of the same kind. They also survive serialization in LAN snapshots.
    let damage = 0;
    for (const unit of land.invaders) {
      const prior = oldUnits.get(unit.id);
      if (!prior) continue;
      if (prior.unit.type === unit.type) damage += Math.max(0, unit.damage - prior.unit.damage);
      if (prior.landId !== land.id) addMove(prior.landId, land.id, pieceNames[unit.type][0]);
    }
    if (damage) changes.push({ tone: 'damage', label: damage + ' Invader damage' });
    const dahanDamage = land.dahanDamage - old.dahanDamage;
    if (dahanDamage > 0) changes.push({ tone: 'damage', label: dahanDamage + ' Dahan damage' });

    for (const type of ['city', 'town', 'explorer'] as const) {
      const present = land.invaders.filter(unit => unit.type === type);
      const previous = old.invaders.filter(unit => unit.type === type);
      const added = present.filter(unit => oldUnits.get(unit.id)?.unit.type !== type).length;
      const removed = previous.filter(unit => newUnits.get(unit.id)?.unit.type !== type).length;
      const delta = added - removed;
      const [one, many] = pieceNames[type];
      signed(delta < 0 ? 'damage' : 'invader', delta, Math.abs(delta) === 1 ? one : many);

      const movedIn = present.filter(unit => {
        const from = oldUnits.get(unit.id);
        return from && from.landId !== land.id;
      }).length;
      const movedOut = previous.filter(unit => {
        const to = newUnits.get(unit.id);
        return to && to.landId !== land.id;
      }).length;
      if (movedIn) changes.push({ tone: 'invader', label: (movedIn === 1 ? one : movedIn + ' ' + many) + ' moved in' });
      if (movedOut) changes.push({ tone: 'invader', label: (movedOut === 1 ? one : movedOut + ' ' + many) + ' moved out' });
    }
    if (changes.length) result.lands.push({ id: land.id, changes });
  }

  // Dahan are counts. A single, balanced transfer with a known source or target
  // is the only case in which the two snapshots identify their route.
  if (dahanGains.length === 1 && dahanLosses.length === 1) {
    const from = dahanLosses[0];
    const to = dahanGains[0];
    const pending = before.pending;
    const isTransfer = (pending?.type === 'push_tokens' && pending.sourceLandId === from) ||
      (pending?.type === 'gather_tokens' && pending.targetLandId === to);
    const removed = before.lands[from].dahan - after.lands[from].dahan;
    const added = after.lands[to].dahan - before.lands[to].dahan;
    if (isTransfer && removed === added && before.lands[from].adjacentLandIds.includes(to)) {
      addMove(from, to, 'Dahan');
    }
  }
  return result;
}

