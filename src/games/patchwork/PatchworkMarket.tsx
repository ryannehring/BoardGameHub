import React, { useRef } from 'react';
import { Clock3, Info } from 'lucide-react';
import { useGlide } from '../../hub/useGlide';
import { PATCHWORK_ASSETS } from './assets';
import { PATCH_BY_ID, TRACK_LAST_SPACE } from './data';
import { getAvailablePatches, type PatchAvailability } from './engine';
import { PatchTileArt } from './PatchTileArt';
import { count, patchText } from './tell';
import type { PatchDef, PatchworkState, PlayerId } from './types';

interface PatchworkMarketProps {
  state: PatchworkState;
  /** Whose buttons and cloth decide what can be bought. */
  seat: PlayerId;
  /** It is the seat of whoever holds this device, so "you" is clear. */
  own: boolean;
  /** The patch that somebody is trying out. */
  chosen: string | null;
  phone: boolean;
  hold: boolean;
  glideKey?: string | number;
  /** Points at the three patches. */
  calling: boolean;
  onPick: (patchId: string) => void;
  /** A finger pulls a patch to this place on the screen. */
  onPull: (patchId: string, x: number, y: number) => void;
  onHover: (patchId: string | null) => void;
  onInspect: (patchId: string) => void;
}

/** A pull starts here. Anything shorter is a tap. */
const PULL_PX = 14;
/** The finger must not hide the patch that it pulls. */
const ABOVE_FINGER_PX = 64;

const Art: React.FC<{ patch: PatchDef; size: number }> = ({ patch, size }) => (
  <PatchTileArt cells={patch.cells} color={patch.color} accent={patch.accent} pattern={patch.pattern} buttonIncome={patch.buttonIncome} cellSize={size} />
);

const noteOf = ({ isLegal, disabledReason, preview, patch }: PatchAvailability, own: boolean): { text: string; tone?: 'good' | 'bad' } =>
  (!isLegal ? { text: disabledReason ?? '', tone: 'bad' }
    : preview.nextTurnIsMine ? { text: own ? 'You go again' : 'Another turn', tone: 'good' }
    : { text: count(patch.cells.length, 'square') });

/** The three patches that can be bought now, and those that come after them. */
export const PatchworkMarket = React.memo<PatchworkMarketProps>(({ state, seat, own, chosen, phone, hold, glideKey, calling, onPick, onPull, onHover, onInspect }) => {
  const root = useRef<HTMLDivElement>(null);
  useGlide(root, glideKey ?? state.seed, { hold });
  const pull = useRef<{ x: number; y: number; on: boolean } | null>(null);
  const offers = getAvailablePatches(state, seat);
  const later = state.circle.slice(3);
  // After the last move of this seat nothing can be bought, and nobody has to know why.
  const goesOn = state.phase === 'playing' && state.players[seat].timePos < TRACK_LAST_SPACE;

  const card = (offer: PatchAvailability) => {
    const { patch } = offer;
    const note: ReturnType<typeof noteOf> = goesOn ? noteOf(offer, own) : { text: count(patch.cells.length, 'square') };
    return (
      <div key={patch.id} className="pw-card" data-glide={patch.id} data-glide-from="later" data-chosen={chosen === patch.id || undefined} data-off={(goesOn && !offer.isLegal) || undefined}>
        <button
          type="button" className="pw-pick" aria-pressed={chosen === patch.id}
          aria-label={`${patch.name}: ${count(patch.buttonCost, 'button')}, ${count(patch.timeCost, 'space')}. ${patchText(patch)}.${note.tone ? ` ${note.text}.` : ''}`}
          onPointerEnter={(e) => { if (e.pointerType === 'mouse') onHover(patch.id); }} onPointerLeave={() => onHover(null)}
          onPointerDown={(e) => { pull.current = e.button === 0 ? { x: e.clientX, y: e.clientY, on: false } : null; }}
          onPointerMove={(e) => {
            const now = pull.current;
            if (!now || (!now.on && Math.hypot(e.clientX - now.x, e.clientY - now.y) < PULL_PX)) return;
            if (!now.on) e.currentTarget.setPointerCapture(e.pointerId);
            now.on = true;
            onPull(patch.id, e.clientX, e.clientY - (e.pointerType === 'mouse' ? 0 : ABOVE_FINGER_PX));
          }}
          onPointerCancel={() => { pull.current = null; }}
          onClick={() => {
            const pulled = pull.current?.on;
            pull.current = null;
            if (!pulled) onPick(patch.id);
          }}
        >
          <span className="pw-card-art"><Art patch={patch} size={phone ? 17 : 24} /></span>
          {!phone && <strong>{patch.name}</strong>}
          <span className="pw-price">
            <span><img src={PATCHWORK_ASSETS.tokens.button1} alt="" /><b>{patch.buttonCost}</b><i>{patch.buttonCost === 1 ? 'button' : 'buttons'}</i></span>
            <span><Clock3 aria-hidden="true" /><b>{patch.timeCost}</b><i>{patch.timeCost === 1 ? 'space' : 'spaces'}</i></span>
          </span>
          {/* On the smallest cards "6 buttons short" is "6 short". */}
          <small data-tone={note.tone}>{note.text.split(/( buttons?(?= short))/).map((part, i) => (i % 2 ? <i key={i}>{part}</i> : part))}</small>
        </button>
        {!phone && <button type="button" className="pw-info" onClick={() => onInspect(patch.id)} aria-label={`About ${patch.name}`}><Info size={17} /></button>}
      </div>
    );
  };

  return (
    <div ref={root} className="pw-market" data-calling={calling || undefined}>
      <div className="pw-offers">
        <i data-glide-spot="later" />
        {[0, 1, 2].map((slot) => (
          <div key={slot} className="pw-slot" data-glide-spot={`slot-${slot}`}>{offers[slot] && card(offers[slot])}</div>
        ))}
      </div>
      {later.length > 0 && (
        <div className="pw-later">
          <span>Then come</span>
          <div>
            {later.map((id) => (
              <button key={id} type="button" data-glide={id} onClick={() => onInspect(id)} aria-label={`Comes later: ${PATCH_BY_ID[id].name}`}><Art patch={PATCH_BY_ID[id]} size={phone ? 8 : 9} /></button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
});
