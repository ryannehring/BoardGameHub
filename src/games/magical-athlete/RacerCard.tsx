import React from 'react';
import { Info } from 'lucide-react';
import { getRacerCardUrl } from './assets';
import { getRacerDef } from './data';
import type { ShowCards } from './RacersPanel';
import type { RacerId } from './types';

/**
 * The card of a racer: the printed picture with its name, and below it what the racer can do, in letters that
 * can be read. A tap chooses it, or shows the printed card when there is nothing to choose.
 */
export const RacerCard: React.FC<{
  id: RacerId;
  on?: boolean;
  hotkey?: number;
  onPick?: (() => void) | null;
  /** It travels to whoever takes it. */
  glide?: boolean;
  onCards: ShowCards;
}> = ({ id, on = false, hotkey, onPick, glide, onCards }) => {
  const { name, fullText } = getRacerDef(id);
  return (
    <li className={`ma-racer-card${on ? ' is-on' : ''}`} data-glide={glide ? id : undefined}>
      <button type="button" aria-pressed={onPick ? on : undefined} onClick={onPick ?? (() => onCards([id]))}>
        <img src={getRacerCardUrl(id)} alt={name} loading="lazy" decoding="async" draggable={false} />
        <span>{fullText}</span>
      </button>
      {onPick && <button type="button" className="ma-info" aria-label={`The card of ${name}`} onClick={() => onCards([id])}><Info size={20} /></button>}
      {hotkey && <kbd aria-hidden="true">{hotkey}</kbd>}
    </li>
  );
};
