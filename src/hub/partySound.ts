import { useCallback, useEffect, useMemo } from 'react';
import { useSavedFlag } from './partyCoach';

/* Small sound effects made on the spot with Web Audio: nothing to download, nothing to license. */

export type SoundName =
  | 'tick' | 'whoosh' | 'reveal' | 'drum' | 'heart'
  | 'hop' | 'fall' | 'rise' | 'spin' | 'bonk' | 'flash'
  | 'cheer' | 'groan' | 'coin' | 'loss' | 'win'
  | 'toll' | 'click' | 'rumble' | 'splash' | 'good' | 'bad'
  | 'arrive' | 'deal';

let ctx: AudioContext | null = null;
let out: GainNode | null = null;

/** Browsers keep sound off until the page has been tapped, so this also runs on the first tap. */
function wake(): AudioContext | null {
  if (typeof window === 'undefined' || typeof AudioContext === 'undefined') return null;
  if (!ctx) {
    ctx = new AudioContext();
    out = ctx.createGain();
    out.gain.value = 0.5;
    const soft = ctx.createDynamicsCompressor();
    out.connect(soft).connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  return ctx;
}

interface Tone { from: number; to?: number; at?: number; for: number; gain?: number; type?: OscillatorType }

function tone({ from, to = from, at = 0, for: length, gain = 0.3, type = 'triangle' }: Tone) {
  if (!ctx || !out) return;
  const start = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + length);
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(gain, start + Math.min(0.02, length / 3));
  amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(amp).connect(out);
  osc.start(start);
  osc.stop(start + length + 0.05);
}

let hiss: AudioBuffer | null = null;

interface Noise { at?: number; for: number; gain?: number; from: number; to?: number; q?: number; swell?: boolean; kind?: BiquadFilterType }

function noise({ at = 0, for: length, gain = 0.3, from, to = from, q = 0.8, swell = false, kind = 'bandpass' }: Noise) {
  if (!ctx || !out) return;
  if (!hiss) {
    hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = hiss.getChannelData(0);
    let seed = 7;
    for (let i = 0; i < data.length; i++) {
      seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
      data[i] = (seed / 0xffffffff) * 2 - 1;
    }
  }
  const start = ctx.currentTime + at;
  const src = ctx.createBufferSource();
  src.buffer = hiss;
  src.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = kind;
  band.Q.value = q;
  band.frequency.setValueAtTime(from, start);
  band.frequency.exponentialRampToValueAtTime(to, start + length);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(gain, start + (swell ? length * 0.45 : 0.012));
  amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
  src.connect(band).connect(amp).connect(out);
  src.start(start, (at * 0.37) % 1);
  src.stop(start + length + 0.05);
}

function drumroll(seconds: number) {
  const hits = Math.round(seconds * 22);
  for (let i = 0; i < hits; i++) {
    const t = i / hits;
    noise({ at: t * seconds, for: 0.06, gain: 0.05 + t * 0.13, from: 260 + t * 140, q: 0.7 });
  }
}

const chord = (notes: number[], gap: number, length: number, gain: number, type: OscillatorType = 'triangle') =>
  notes.forEach((from, i) => tone({ from, at: i * gap, for: length, gain, type }));

/** Seconds between two people who arrive, and between two cards that are dealt. The pictures keep the same pace. */
export const ARRIVE_S = 0.42;
export const DEAL_S = 0.26;

const SOUNDS: Record<SoundName, (size: number) => void> = {
  tick: () => tone({ from: 1250, to: 900, for: 0.045, gain: 0.16, type: 'square' }),
  click: () => { noise({ for: 0.04, gain: 0.5, from: 2600, q: 1.4 }); noise({ at: 0.09, for: 0.05, gain: 0.4, from: 1500, q: 1.2 }); },
  whoosh: () => noise({ for: 0.34, gain: 0.3, from: 500, to: 2600, swell: true }),
  reveal: () => chord([523, 784], 0.07, 0.3, 0.2),
  drum: (seconds) => drumroll(seconds || 1),
  heart: () => { tone({ from: 74, to: 44, for: 0.16, gain: 0.7, type: 'sine' }); tone({ from: 66, to: 40, at: 0.2, for: 0.18, gain: 0.5, type: 'sine' }); },
  hop: (step) => tone({ from: 300 + step * 34, to: 520 + step * 46, for: 0.13, gain: 0.2 }),
  fall: () => { tone({ from: 880, to: 150, for: 0.52, gain: 0.2 }); noise({ at: 0.46, for: 0.2, gain: 0.55, from: 190, q: 0.6, kind: 'lowpass' }); },
  rise: () => tone({ from: 220, to: 640, for: 0.28, gain: 0.2 }),
  spin: () => { for (let i = 0; i < 5; i++) tone({ from: 420 + (i % 2) * 190, to: 610 - (i % 2) * 190, at: i * 0.11, for: 0.12, gain: 0.16 }); },
  bonk: () => { tone({ from: 190, to: 70, for: 0.22, gain: 0.6, type: 'sine' }); noise({ for: 0.12, gain: 0.5, from: 420, q: 0.7 }); tone({ from: 1500, to: 1900, at: 0.18, for: 0.35, gain: 0.07, type: 'sine' }); },
  flash: () => { noise({ for: 0.05, gain: 0.6, from: 5200, q: 0.6 }); tone({ from: 2400, to: 5200, at: 0.06, for: 0.5, gain: 0.035, type: 'sine' }); },
  cheer: (seconds) => {
    const length = seconds || 1.6;
    noise({ for: length, gain: 0.26, from: 850, to: 1250, q: 0.5, swell: true });
    noise({ for: length * 0.9, gain: 0.15, from: 1900, to: 2500, q: 0.6, swell: true });
  },
  groan: () => { noise({ for: 0.9, gain: 0.17, from: 520, to: 260, q: 0.7, swell: true }); tone({ from: 196, to: 131, for: 0.7, gain: 0.12, type: 'sawtooth' }); },
  coin: () => chord([988, 1319], 0.07, 0.24, 0.15, 'square'),
  loss: () => tone({ from: 262, to: 175, for: 0.3, gain: 0.14, type: 'sawtooth' }),
  win: () => { chord([523, 659, 784, 1047], 0.13, 0.5, 0.2); tone({ from: 1319, at: 0.55, for: 0.9, gain: 0.16 }); },
  toll: () => { for (const [n, g] of [[1, 0.4], [2.01, 0.2], [2.76, 0.12], [5.4, 0.05]]) tone({ from: 196 * n, to: 194 * n, for: 2.6 / Math.sqrt(n), gain: g, type: 'sine' }); },
  rumble: (seconds) => { noise({ for: seconds || 1.8, gain: 0.7, from: 90, to: 55, q: 0.6, kind: 'lowpass', swell: true }); tone({ from: 58, to: 34, for: seconds || 1.8, gain: 0.45, type: 'sawtooth' }); },
  splash: () => { noise({ for: 0.7, gain: 0.45, from: 2400, to: 420, q: 0.5 }); noise({ at: 0.12, for: 0.9, gain: 0.2, from: 900, to: 300, q: 0.5 }); },
  good: () => chord([659, 988], 0.1, 0.35, 0.18),
  bad: () => chord([311, 233], 0.14, 0.42, 0.18, 'sawtooth'),
  arrive: (people) => { for (let i = 0; i < people; i++) tone({ from: 300 + (i % 5) * 40, to: 500 + (i % 5) * 52, at: 0.5 + i * ARRIVE_S, for: 0.13, gain: 0.2 }); },
  deal: (cards) => { for (let i = 0; i < cards; i++) noise({ at: 0.6 + i * DEAL_S, for: 0.13, gain: 0.34, from: 1500, to: 3900, q: 1.1 }); },
};

export interface PartySound {
  on: boolean;
  setOn: (on: boolean) => void;
  /** `size` is the length in seconds for rolls and crowds, the step number for hops, or how many people or cards there are. */
  play: (name: SoundName, size?: number) => void;
}

/** Sound for one screen. Leave it off on phones next to a TV, or every pocket plays at once. */
export function usePartySound(gameType: string, defaultOn: boolean): PartySound {
  const [on, setOn] = useSavedFlag(`bgh.sound.${gameType}.${defaultOn ? 'main' : 'phone'}`, defaultOn);
  useEffect(() => {
    if (!on) return;
    const unlock = () => { wake(); };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [on]);
  const play = useCallback((name: SoundName, size = 0) => {
    // A sound that would start late, once the page is finally tapped, is worse than none.
    if (!on || wake()?.state !== 'running') return;
    SOUNDS[name](size);
  }, [on]);
  return useMemo(() => ({ on, setOn, play }), [on, setOn, play]);
}
