import { describe, expect, it } from 'vitest';
import type { LobbyMember } from '../../hub/lanSync';
import { cardLabel, chooseReconCard, createHothGame, type HothState } from './hothEngine';
import { publicLogText, seatsBySide, seatStatus, tvPhase, tvPrompt, waitingFor } from './tvStatus';

const game = (): HothState =>
  createHothGame({ scenarioId: 'scout-mission', rebelName: 'Ana', empireName: 'Ben', aiSide: 'none', seed: 2 });

const member = (clientId: string, side?: string): LobbyMember => ({
  clientId,
  name: clientId,
  spiritId: null,
  boardId: null,
  fighterIds: [],
  ready: false,
  ...(side ? { meta: { side } } : {}),
});

describe('TV status', () => {
  it('names the player whose turn it is', () => {
    const state = game();
    expect(tvPrompt(state).title).toBe('Ana: play a card');
    expect(state.players.map((p) => seatStatus(state, p))).toEqual(['Play a card', 'Waiting']);
  });

  it('waits for the side that lost the ridge, even on the other side’s turn', () => {
    const state: HothState = { ...game(), phase: 'ridge-discard', ridgeDiscardSide: 'empire' };
    expect(waitingFor(state).name).toBe('Ben');
    expect(tvPrompt(state).title).toBe('Ben lost the ridge');
    expect(seatStatus(state, state.players[0])).toBe('Waiting');
  });

  it('never names a card that is in a hand or waiting to be picked', () => {
    const base = game();
    const phases: HothState['phase'][] = ['play', 'fleet', 'pick-discard', 'pick-recon', 'ridge-discard', 'order'];
    const hidden = base.players
      .flatMap((p) => [...p.hand, ...p.deck, ...p.campaign])
      .map((uid) => cardLabel(uid).name);
    for (const phase of phases) {
      const state = { ...base, phase, reconChoices: base.players[0].deck.slice(0, 2) };
      const words = [tvPhase(state), ...Object.values(tvPrompt(state)), ...state.players.map((p) => seatStatus(state, p))];
      for (const name of hidden) expect(words.join(' | ')).not.toContain(name);
    }
  });

  it('hides the card a Recon draw kept but shows the discard', () => {
    const base = game();
    const [keep, drop] = base.players[0].deck.filter(
      (uid, i, all) => all.findIndex((other) => cardLabel(other).name === cardLabel(uid).name) === i
    ) as [string, string];
    const picked = chooseReconCard({ ...base, phase: 'pick-recon', reconChoices: [keep, drop] }, keep);
    if (!picked.ok) throw new Error(picked.error);
    const line = picked.state.log.map((l) => l.text).find((text) => text.includes('keeps'))!;
    expect(line).toContain(cardLabel(keep).name);
    expect(publicLogText(line)).toBe(`Ana keeps 1 card and discards ${cardLabel(drop).name}.`);
    expect(publicLogText('Ana keeps Search and Destroy.')).toBe('Ana keeps 1 card.');
    expect(publicLogText('Ana draws 2 for Recon, keeps Assault, and discards Attack.')).toBe(
      'Ana draws 2 for Recon, keeps 1 card, and discards Attack.'
    );
  });
});

describe('sides in a TV room', () => {
  it('gives players the side they picked and fills the rest by join order', () => {
    const a = member('a');
    const b = member('b', 'rebel');
    expect(seatsBySide([a, b])).toEqual({ rebel: b, empire: a });
    expect(seatsBySide([a, member('c')]).rebel).toBe(a);
  });

  it('moves the later player over when both picked the same side', () => {
    const a = member('a', 'empire');
    const b = member('b', 'empire');
    expect(seatsBySide([a, b])).toEqual({ empire: a, rebel: b });
  });
});
