import { applyAction, legalHexesForTile } from './engine';
import { mapById } from './maps';
import { irelandMissionById, tileInfluence } from './missions';
import type { RebirthAction, RebirthState } from './types';

export function chooseAiAction(state: RebirthState): RebirthAction {
  const seat = state.activePlayer;
  const player = state.players[seat]!;

  if (state.phase === 'pick-double-mission') {
    const open = state.publicMissions.filter(
      (pm) => pm.firstWinner !== seat && !pm.laterWinners.includes(seat)
    );
    if (open.length === 0) return { type: 'pick-double-mission', missionId: null };
    open.sort((a, b) => {
      const da = irelandMissionById(a.missionId);
      const db = irelandMissionById(b.missionId);
      const va = a.firstWinner === null ? da.firstPoints : da.laterPoints;
      const vb = b.firstWinner === null ? db.firstPoints : db.laterPoints;
      return vb - va;
    });
    return { type: 'pick-double-mission', missionId: open[0]!.missionId };
  }

  const map = mapById(state.mapId);
  const hexById = new Map(map.hexes.map((h) => [h.id, h]));

  const handChoices =
    state.phase === 'place-bonus-tile' && state.bonusTileInHand
      ? [{ handIndex: 0, kind: state.bonusTileInHand }]
      : player.hand.map((kind, handIndex) => ({ handIndex, kind }));

  let bestMove: { action: RebirthAction; value: number } | null = null;

  for (const { handIndex, kind } of handChoices) {
    const legals = legalHexesForTile(state, kind);
    for (const hexId of legals) {
      let value = 0;
      const hex = hexById.get(hexId)!;

      // 1. Evaluate immediate score delta via quick simulation
      try {
        const after = applyAction(state, { type: 'place-tile', hexId, handIndex });
        const myGain = after.players[seat]!.score - player.score;
        const oppGain = after.players.reduce(
          (s, p, idx) => (idx === seat ? s : s + (p.score - state.players[idx]!.score)),
          0
        );
        value += myGain * 2.4 - oppGain * 1.6;

        // Castle flips are worth 5 VP each!
        const myCastlesBefore = Object.values(state.castleOwners).filter((o) => o === seat).length;
        const myCastlesAfter = Object.values(after.castleOwners).filter((o) => o === seat).length;
        value += (myCastlesAfter - myCastlesBefore) * 7.5;

        // New Cathedral missions are worth ~3.8 expected VP
        const myMissionsAfter = after.players[seat]!.privateMissions.length;
        value += (myMissionsAfter - player.privateMissions.length) * 4.5;

        // New Ireland Round Towers are super valuable
        const myTowersAfter = after.players[seat]!.visitedTowers.length;
        value += (myTowersAfter - player.visitedTowers.length) * 3.5;

        // Small bonus for staying adjacent to castles & farms for future chaining
        for (const n of map.neighbors[hexId] ?? []) {
          const nh = hexById.get(n);
          if (nh?.terrain === 'castle') value += 0.9;
          if (state.board[n]?.owner === seat && state.board[n]?.kind === kind) value += 0.6;
        }
        if (hex.settlementId && (kind === 's3' || kind === 's4')) {
          const sDef = map.settlements.find((s) => s.id === hex.settlementId);
          if (sDef && sDef.size !== 'small') value += tileInfluence(kind) * 0.4;
        }
      } catch {
        continue;
      }

      if (!bestMove || value > bestMove.value) {
        bestMove = { action: { type: 'place-tile', hexId, handIndex }, value };
      }
    }
  }

  return bestMove?.action ?? { type: 'place-tile', hexId: legalHexesForTile(state, handChoices[0]!.kind)[0]!, handIndex: 0 };
}

/** The next step of the player whose turn it is. */
export function takeAiTurn(state: RebirthState): RebirthState {
  try {
    return applyAction(state, chooseAiAction(state));
  } catch {
    // Something simpler, so that the table does not wait for ever.
    if (state.phase === 'pick-double-mission') return applyAction(state, { type: 'pick-double-mission', missionId: null });
    const tiles = state.phase === 'place-bonus-tile' ? [state.bonusTileInHand!] : state.players[state.activePlayer]!.hand;
    const handIndex = tiles.findIndex((kind) => legalHexesForTile(state, kind).length > 0);
    return handIndex < 0 ? state : applyAction(state, { type: 'place-tile', hexId: legalHexesForTile(state, tiles[handIndex]!)[0]!, handIndex });
  }
}
