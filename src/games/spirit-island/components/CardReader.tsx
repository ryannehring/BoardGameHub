import { useId, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Check, ChevronRight, Maximize2, Minimize2, X } from 'lucide-react';
import { getPlayerElements, meetsElementThreshold } from '../engine/coreOps';
import { ALL_POWERS, BLIGHT_CARDS, FEAR_CARDS } from '../engine/powers';
import { SPIRITS } from '../engine/spirits';
import type { ElementType, GameState } from '../engine/types';
import { handCardCommand, powerRangeLabel, powerTargetLabel, rangeOrigin, type CardZone, type HandCardAction } from '../powerPresentation';
import { cardAtTable } from '../tableRules';
import { blightText, fearText } from '../tableTalk';
import { workshopCardArt } from '../workshopArt';
import { CardWords } from './CardWords';
import { ElementIcon } from './ElementIcon';
import { SpiritCardArt } from './SpiritCardArt';
import { TableDialog } from './TableDialog';
import './cardReader.css';

export type CardInspection =
  | { kind: 'power'; id: string; playerId: string; zone: CardZone }
  | { kind: 'power'; id: string; choices: string[] }
  | { kind: 'blight' | 'fear'; id: string };

interface CardReaderProps {
  item: CardInspection;
  state: GameState;
  canControl: (playerId: string) => boolean;
  onChange: (item: CardInspection) => void;
  onClose: () => void;
  onCardAction: (playerId: string, id: string, action: HandCardAction) => void;
}

const pileLabel: Record<CardZone, string> = { hand: 'Hand', played: 'Played', discard: 'Used' };

export function CardReader({ item, state, canControl, onChange, onClose, onCardAction }: CardReaderProps) {
  const titleId = useId();
  const [failedArt, setFailedArt] = useState<string>();
  const [enlarged, setEnlarged] = useState(false);
  const power = item.kind === 'power' ? ALL_POWERS[item.id] : undefined;
  const fear = item.kind === 'fear' ? FEAR_CARDS[item.id] : undefined;
  const blight = item.kind === 'blight' ? BLIGHT_CARDS[item.id] : undefined;
  const player = 'playerId' in item ? state.players.find(p => p.id === item.playerId) : undefined;
  const cards = 'choices' in item ? item.choices : 'zone' in item && player ? player[item.zone] : [];
  const position = cards.indexOf(item.id);
  const canBrowse = position >= 0 && cards.length > 1;
  const move = (direction: number) => {
    if (canBrowse) onChange({ ...item, id: cards[(position + direction + cards.length) % cards.length] });
  };
  const title = power?.name ?? fear?.name ?? blight?.name ?? 'Card';
  const art = workshopCardArt(title) ?? power?.imageUrl ?? fear?.imageUrl ?? blight?.imageUrl;
  const deck = item.kind === 'fear' ? 'Fear card' : item.kind === 'blight' ? 'Blight card' : power ? power.deck + ' power' : 'Power card';
  const fullFace = Boolean(enlarged && art && art !== failedArt);
  const command = power && player ? handCardCommand(state, player, power, !canControl(player.id)) : null;
  const thresholdMet = power?.threshold && player && meetsElementThreshold(getPlayerElements(player), power.threshold.elements);
  return (
    <TableDialog className="si-card-reader" label={fullFace ? title : undefined} labelledBy={fullFace ? undefined : titleId}
      onDismiss={fullFace ? () => setEnlarged(false) : onClose}
      onKeyDown={event => {
        if (!canBrowse || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
        event.preventDefault();
        move(event.key === 'ArrowLeft' ? -1 : 1);
      }}>
      <article className="si-reader-sheet" data-full-face={fullFace}>
        <header className="si-reader-top">
          <span><BookOpen size={16} aria-hidden="true" /> {deck}</span>
          {art && art !== failedArt && <button type="button" className="si-reader-zoom" aria-pressed={fullFace} onClick={() => setEnlarged(!fullFace)}>
            {fullFace ? <Minimize2 size={15} /> : <Maximize2 size={15} />}{fullFace ? 'Show rules' : 'Enlarge card'}
          </button>}
          <button type="button" aria-label="Close card preview" title={fullFace ? "Close card preview" : "Close (Esc)"} onClick={onClose} autoFocus><X size={20} /></button>
        </header>
        <div className="si-reader-body">
          <div className="si-reader-front">
            {art && art !== failedArt
              ? <img src={art} alt={`Printed card face for ${title}`} onError={() => setFailedArt(art)} />
              : <div className="si-reader-fallback">{power?.spiritId ? <SpiritCardArt id={power.spiritId} /> : <BookOpen aria-hidden="true" />}<strong>{title}</strong></div>}
          </div>
          <div className="si-reader-text">
            {power?.spiritId && <p className="si-reader-spirit">{SPIRITS[power.spiritId].name}</p>}
            <h2 id={titleId}>{title}</h2>
            {power && <>
              <dl className="si-card-stats">
                <div><dt>Energy</dt><dd>{cardAtTable(state, power).cost}</dd></div>
                <div><dt>Speed</dt><dd className={'si-reader-speed ' + cardAtTable(state, power).speed}>{cardAtTable(state, power).speed}</dd></div>
                <div><dt>Range</dt><dd>{powerRangeLabel(power.target)}</dd></div>
                <div><dt>Target</dt><dd>{powerTargetLabel(power.target)}</dd></div>
              </dl>
              {state.scenario === 'blitz' && <p className="si-reader-origin">Blitz: every Power is Fast. {power.speed === 'fast' ? `This one costs 1 less Energy${power.cost ? '' : ', so it gives 1'}.` : 'Printed as Slow.'}</p>}
              {rangeOrigin(power.target, player?.spiritId) && <p className="si-reader-origin">{rangeOrigin(power.target, player?.spiritId)}</p>}
              <div className="si-reader-elements">
                {power.elements.length > 0 && <span>When played, it gives</span>}
                {power.elements.map((el, i) => <ElementIcon key={el + i} element={el} size={21} showLabel />)}
              </div>
              <p className="si-reader-effect">{power.description}</p>
              {power.threshold && <section className="si-reader-rule">
                <h3>Also, with these elements {thresholdMet && <span><Check size={14} /> You have them</span>}</h3>
                <div className="si-reader-elements">{(Object.entries(power.threshold.elements) as [ElementType, number][]).map(([el, n]) =>
                  <ElementIcon key={el} element={el} size={20} count={n} showLabel />)}</div>
                <p>{power.threshold.description}</p>
              </section>}
            </>}
            {fear && [fear.terror1, fear.terror2, fear.terror3].map((rule, i) =>
              <section key={i} className={'si-reader-rule' + (i + 1 === state.terrorLevel ? ' is-active' : '')}>
                <h3>Terror Level {['I', 'II', 'III'][i]} {i + 1 === state.terrorLevel && <span><Check size={14} /> Now</span>}</h3>
                <p>{rule}</p>
              </section>)}
            {blight && <>
              <p className="si-reader-effect">{blight.immediateText}</p>
              <section className="si-reader-rule"><h3>From now on</h3><p>{blight.ongoingText.startsWith('No ') ? 'Nothing more.' : blightText(blight.id)}</p></section>
            </>}
            <CardWords text={power ? `${power.description} ${power.threshold?.description ?? ''}` : fear ? fearText(fear.id, state.terrorLevel) : blight?.ongoingText ?? ''} />
          </div>
        </div>
        {(canBrowse || command || 'choices' in item) && <footer className="si-reader-pages">
          {command?.kind && player
            ? <button type="button" className="si-reader-do" onClick={() => { if (command.kind) onCardAction(player.id, item.id, command.kind); }}>{command.label}<ChevronRight size={17} /></button>
            : command && <p className="si-reader-do">{command.label}</p>}
          {canBrowse && <button type="button" aria-label="Previous card" title="Previous card (←)" onClick={() => move(-1)}><ArrowLeft size={18} /></button>}
          {canBrowse && <span aria-live="polite">{'zone' in item ? `${pileLabel[item.zone]}: card` : 'Card'} {position + 1} of {cards.length}</span>}
          {canBrowse && <button type="button" aria-label="Next card" title="Next card (→)" onClick={() => move(1)}><ArrowRight size={18} /></button>}
          {'choices' in item && <button type="button" className="si-reader-back" onClick={onClose}>Back to choices</button>}
        </footer>}
      </article>
    </TableDialog>
  );
}
