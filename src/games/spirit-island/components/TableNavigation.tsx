import { useEffect, useRef } from 'react';
import { Flag, Layers3, Map } from 'lucide-react';
import type { PendingInteraction } from '../engine/types';

const phoneQuery = '(max-width: 840px)';

export function focusTableArea(id: string) {
  const area = document.getElementById(id);
  if (!area) return;
  area.focus({ preventScroll: true });
  area.scrollIntoView({ block: 'start', behavior: 'instant' });
}

export function openLandDetails() {
  const details = document.getElementById('si-land-details');
  if (!(details instanceof HTMLDetailsElement)) return;
  details.open = true;
  details.querySelector('summary')?.focus({ preventScroll: true });
  details.scrollIntoView({ block: 'start', behavior: 'instant' });
}

function needsMap(pending?: PendingInteraction | null) {
  if (!pending) return false;
  if (pending.type === 'target_power') return pending.targetDef.targetType === 'land';
  return ['place_presence', 'blight_cascade', 'destroy_presence', 'choose_fear_land', 'choose_effect_land',
    'prussia_land_rush', 'push_tokens', 'gather_tokens'].includes(pending.type);
}

export function useMapPrompt(pending: PendingInteraction | null | undefined, canAct: boolean) {
  const targeting = canAct && needsMap(pending);
  const wasTargeting = useRef(false);
  useEffect(() => {
    if (targeting && !wasTargeting.current && window.matchMedia(phoneQuery).matches) {
      focusTableArea('si-table-island');
    }
    wasTargeting.current = targeting;
  }, [targeting]);
}

export function TableNavigation() {
  return <nav className="si-table-nav" aria-label="Table shortcuts">
    <button type="button" onClick={() => focusTableArea('si-table-island')}><Map size={16} />Island</button>
    <button type="button" onClick={() => focusTableArea('si-table-hand')}><Layers3 size={16} />Hand</button>
    <button type="button" onClick={() => focusTableArea('si-table-turn')}><Flag size={15} />Turn</button>
  </nav>;
}
