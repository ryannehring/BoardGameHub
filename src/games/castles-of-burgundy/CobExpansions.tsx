import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, X } from 'lucide-react';
import { isTypingInInput } from '../../hub/useTabletopPreferences';
import { getAnimalImageUrl, SHIELD_IMAGE_URLS } from './assets';
import {
  canStoreGoodsColor,
  describeTile,
  getCraneOptions,
  getPlayer,
  hasShield,
} from './cobEngine';
import { GoodsCrateBadge, HexTileSvg, SilverlingTokenIcon, WorkerTokenIcon } from './CobIcons';
import { ANIMAL_META, BUILDING_META, GOODS_META, SHIELD_META } from './data';
import {
  AnimalType,
  BuildingType,
  CobExpansions,
  CobGameState,
  CobPendingAction,
  CobPlayerState,
  ShieldTile,
} from './types';

type GoodsColor = 1 | 2 | 3 | 4 | 5 | 6;

// === SETUP ===
const EXPANSION_OPTIONS: { id: keyof CobExpansions; name: string; detail: string }[] = [
  { id: 'bonusTiles', name: 'Bonus Tiles', detail: 'Bridge, Workers, Crane and Geese' },
  { id: 'whiteCastles', name: 'White Castles', detail: '9 tiles that act with the white die' },
  { id: 'inns', name: 'The Inns', detail: 'Fill any space and enlarge its region' },
  { id: 'shields', name: 'The Shields', detail: 'Spend doubles on powers for your Castles' },
];

export const ExpansionPicker: React.FC<{
  value: CobExpansions;
  onChange?: (next: CobExpansions) => void;
}> = ({ value, onChange }) => (
  <fieldset className="cob-exp-picker" disabled={!onChange}>
    <legend>EXPANSIONS</legend>
    <div className="cob-exp-grid">
      {EXPANSION_OPTIONS.map((o) => (
        <label key={o.id} className="cob-parchment-inset cob-exp-option">
          <input
            type="checkbox"
            checked={Boolean(value[o.id])}
            onChange={(e) => onChange?.({ ...value, [o.id]: e.target.checked })}
          />
          <span>
            <strong>{o.name}</strong>
            <small>{o.detail}</small>
          </span>
        </label>
      ))}
    </div>
    <p>For The Border Posts, choose Estate #11 as your map.</p>
  </fieldset>
);

export const ShieldIcon: React.FC<{ shield: ShieldTile; size?: number }> = ({ shield, size = 26 }) => (
  <img
    src={SHIELD_IMAGE_URLS[shield.kind]}
    alt={`${SHIELD_META[shield.kind].name} Shield`}
    draggable={false}
    style={{ width: size, height: size * 1.13, display: 'block', filter: 'drop-shadow(0 2px 2px rgba(24,12,4,.5))' }}
  />
);

// === DIALOG SHELL ===
const Dialog: React.FC<{
  title: string;
  children: React.ReactNode;
  onClose?: () => void;
  /** Lets the player look at the table before deciding (button or P) */
  peekable?: boolean;
}> = ({ title, children, onClose, peekable }) => {
  const [peek, setPeek] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (peekable && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        e.stopPropagation();
        setPeek((v) => !v);
      } else if (onClose && e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [peekable, onClose]);

  return (
    <>
      {!peek && (
        <div className="modal-backdrop" style={{ zIndex: 111 }} onClick={onClose}>
          <div
            className="cob-parchment-panel cob-exp-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={title}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="cob-burgundy-ribbon cob-exp-dialog-head">
              <h2 className="font-display">{title}</h2>
              {onClose && (
                <button type="button" className="cob-btn-wood" aria-label={`Close ${title}`} onClick={onClose}>
                  <X size={14} />
                </button>
              )}
            </div>
            {children}
          </div>
        </div>
      )}
      {peekable && (
        <button type="button" className="cob-btn-brass cob-exp-peek" onClick={() => setPeek((v) => !v)}>
          {peek ? <EyeOff size={15} /> : <Eye size={15} />}
          {peek ? 'Return to Choice' : 'Peek Board'} (P)
        </button>
      )}
    </>
  );
};

const Choice: React.FC<{
  art?: React.ReactNode;
  title: string;
  detail?: string;
  disabled?: boolean;
  pressed?: boolean;
  onClick: () => void;
}> = ({ art, title, detail, disabled, pressed, onClick }) => (
  <button
    type="button"
    className="cob-parchment-inset cob-exp-choice"
    disabled={disabled}
    aria-pressed={pressed}
    onClick={onClick}
  >
    {art}
    <span>
      <strong>{title}</strong>
      {detail && <small>{detail}</small>}
    </span>
  </button>
);

// === TAKING A SHIELD ===
export const ShieldTakeModal: React.FC<{
  shield: ShieldTile;
  depot: number;
  player: CobPlayerState;
  /** Workers needed to turn both dice into this depot, or null when it is not possible now */
  workerCost: number | null;
  blockedReason: string;
  onTake: (castleHexId: string) => void;
  onClose: () => void;
}> = ({ shield, depot, player, workerCost, blockedReason, onTake, onClose }) => {
  const meta = SHIELD_META[shield.kind];
  const castles = Object.entries(player.estateTiles).filter(([, t]) => t.category === 'castle');
  const affordable = workerCost !== null && player.workers >= workerCost;
  const reason =
    workerCost === null
      ? blockedReason
      : `Turning both dice into ${depot} needs ${workerCost} Workers. You have ${player.workers}.`;
  return (
    <Dialog title={`${meta.name} Shield`} onClose={onClose}>
      <div className="cob-exp-shield-intro">
        <ShieldIcon shield={shield} size={96} />
        <div>
          <p>{meta.description}</p>
          <p>
            +{meta.endVp} VP at game end. Tribute: 1 Silverling at the end of every phase, or the Shield is lost.
          </p>
        </div>
      </div>
      {affordable ? (
        <>
          <p>
            Spend <strong>both dice</strong>
            {workerCost ? ` and ${workerCost} ${workerCost === 1 ? 'Worker' : 'Workers'}` : ''}, then choose the Castle
            that holds it:
          </p>
          <div className="cob-exp-choices">
            {castles.map(([hexId, tile], i) => {
              const held = player.shields?.[hexId];
              return (
                <Choice
                  key={hexId}
                  art={held ? <ShieldIcon shield={held} size={38} /> : <HexTileSvg tile={tile} size={46} />}
                  title={`Castle ${i + 1}`}
                  detail={held ? `Replaces ${SHIELD_META[held.kind].name}` : 'No Shield yet'}
                  onClick={() => onTake(hexId)}
                />
              );
            })}
          </div>
        </>
      ) : (
        <p className="cob-exp-blocked">{reason}</p>
      )}
    </Dialog>
  );
};

// === SHIELDS ON THE VIEWED ESTATE ===
export const ShieldsPanel: React.FC<{
  state: CobGameState;
  player: CobPlayerState;
  canChoosePlayer: boolean;
  onChoosePlayer: () => void;
}> = ({ state, player, canChoosePlayer, onChoosePlayer }) => {
  const shields = Object.values(player.shields ?? {});
  const copied = state.players.find((p) => p.id === player.shieldCopyPlayerId);
  return (
    <div className="cob-parchment-panel cob-exp-shields">
      <div className="cob-fine cob-exp-heading">
        {player.name === 'You' ? 'YOUR SHIELDS' : `${player.name.toUpperCase()}'S SHIELDS`} ({shields.length})
      </div>
      {shields.length === 0 && (
        <p>Spend a pair of dice to take a Shield from that Depot and place it on a Castle.</p>
      )}
      {shields.map((s) => (
        <div key={s.id} className="cob-parchment-inset cob-exp-shield-row">
          <ShieldIcon shield={s} size={28} />
          <span>
            <strong>
              {SHIELD_META[s.kind].name} (+{SHIELD_META[s.kind].endVp} VP)
            </strong>
            <small>
              {SHIELD_META[s.kind].description}
              {s.kind === 6 && copied ? ` Sharing: ${copied.name}.` : ''}
            </small>
          </span>
        </div>
      ))}
      {canChoosePlayer && hasShield(player, 6) && !copied && (
        <button type="button" className="cob-btn-brass" onClick={onChoosePlayer}>
          Choose whose Knowledge to share
        </button>
      )}
    </div>
  );
};

// === PROMPTS RAISED BY EXPANSION TILES ===
export const EXPANSION_PROMPT_TEXT: Partial<Record<CobPendingAction['type'], string>> = {
  crane_choose: 'Crane Bonus: choose which building effect to use.',
  geese_choose: 'Geese Bonus: choose one other livestock type to score.',
  ship_choose_color: 'Goods Fleet Shield: choose a type of Goods to take from every Depot.',
  shield_choose_player: 'Shared Monasteries Shield: choose whose Knowledge tiles you share.',
  shield_tribute: 'End of phase: pay tribute for your Shields.',
  storage_trim: 'Endless Storage is gone: discard down to 3 stored tiles.',
  choose_start_castle: 'Border Posts: choose a red Castle space on your Estate for your starting Castle.',
};

export interface ExpansionPromptHandlers {
  onCrane: (b: BuildingType | 'skip') => void;
  onGeese: (a: AnimalType) => void;
  onShipColor: (c: GoodsColor | 'skip') => void;
  onShieldPlayer: (id: string | 'later') => void;
  onTribute: (keepHexIds: string[], workers: number) => void;
  onTrim: (index: number) => void;
}

const TributePrompt: React.FC<{
  player: CobPlayerState;
  onPay: (keepHexIds: string[], workers: number) => void;
}> = ({ player, onPay }) => {
  const entries = Object.entries(player.shields ?? {});
  const [keep, setKeep] = useState<string[]>(() => entries.map(([id]) => id).slice(0, player.silverlings));
  const [workers, setWorkers] = useState(0);
  const mayUseWorkers = keep.some((id) => player.shields?.[id]?.kind === 3);
  const maxWorkers = mayUseWorkers ? Math.min(keep.length, player.workers) : 0;
  const paidWorkers = Math.min(workers, maxWorkers);
  const silver = keep.length - paidWorkers;
  const affordable = silver <= player.silverlings;
  return (
    <>
      <p>
        Each Shield costs 1 Silverling now, before your Mines pay out. You have {player.silverlings}{' '}
        {player.silverlings === 1 ? 'Silverling' : 'Silverlings'} and {player.workers}{' '}
        {player.workers === 1 ? 'Worker' : 'Workers'}. Any Shield you do not keep leaves the game.
      </p>
      <div className="cob-exp-choices">
        {entries.map(([hexId, s]) => {
          const on = keep.includes(hexId);
          return (
            <Choice
              key={hexId}
              art={<ShieldIcon shield={s} size={40} />}
              title={`${on ? 'Keep' : 'Give up'}: ${SHIELD_META[s.kind].name}`}
              detail={`+${SHIELD_META[s.kind].endVp} VP at game end`}
              pressed={on}
              onClick={() => setKeep((k) => (on ? k.filter((id) => id !== hexId) : [...k, hexId]))}
            />
          );
        })}
      </div>
      {mayUseWorkers && maxWorkers > 0 && (
        <div className="cob-exp-workers" role="group" aria-label="Workers used for tribute">
          <span>Pay with Workers:</span>
          {Array.from({ length: maxWorkers + 1 }, (_, n) => (
            <button
              key={n}
              type="button"
              className={paidWorkers === n ? 'cob-btn-burgundy' : 'cob-btn-parchment'}
              aria-pressed={paidWorkers === n}
              onClick={() => setWorkers(n)}
            >
              {n}
            </button>
          ))}
        </div>
      )}
      {!affordable && (
        <p className="cob-exp-blocked">
          That needs {silver} Silverlings. Give up a Shield{mayUseWorkers ? ' or pay with Workers' : ''}.
        </p>
      )}
      <button
        type="button"
        className="cob-btn-burgundy"
        disabled={!affordable}
        onClick={() => onPay(keep, paidWorkers)}
      >
        Pay <SilverlingTokenIcon size={15} /> {silver}
        {paidWorkers > 0 && (
          <>
            {' '}
            + <WorkerTokenIcon size={15} /> {paidWorkers}
          </>
        )}{' '}
        and continue
      </button>
    </>
  );
};

export const ExpansionPrompt: React.FC<
  { state: CobGameState; pending: CobPendingAction } & ExpansionPromptHandlers
> = ({ state, pending, onCrane, onGeese, onShipColor, onShieldPlayer, onTribute, onTrim }) => {
  const player = getPlayer(state, pending.playerId);
  switch (pending.type) {
    case 'crane_choose':
      return (
        <Dialog title="Crane: use any building" peekable>
          <div className="cob-exp-choices">
            {getCraneOptions(state).map((b) => (
              <Choice
                key={b}
                art={<HexTileSvg tile={{ id: `crane_${b}`, category: 'building', buildingType: b }} size={46} />}
                title={BUILDING_META[b].name}
                detail={BUILDING_META[b].summary.replace(/^Immediately (\w)/, (_, c: string) => c.toUpperCase())}
                onClick={() => onCrane(b)}
              />
            ))}
          </div>
          <button type="button" className="cob-btn-parchment" onClick={() => onCrane('skip')}>
            Skip the effect
          </button>
        </Dialog>
      );
    case 'geese_choose':
      return (
        <Dialog title="Geese: score one more livestock type" peekable>
          <div className="cob-exp-choices">
            {pending.options.map((o) => (
              <Choice
                key={o.animalType}
                art={<img src={getAnimalImageUrl(o.animalType, 2)} alt="" width={46} height={46} />}
                title={ANIMAL_META[o.animalType].name}
                detail={`+${o.vp} VP`}
                onClick={() => onGeese(o.animalType)}
              />
            ))}
          </div>
        </Dialog>
      );
    case 'ship_choose_color':
      return (
        <Dialog title="Goods Fleet Shield" peekable>
          <p>Take every tile of one Goods type from all six Depots.</p>
          <div className="cob-exp-choices">
            {([1, 2, 3, 4, 5, 6] as const).map((c) => {
              const count = ([1, 2, 3, 4, 5, 6] as const).reduce(
                (sum, d) => sum + state.depots[d].goods.filter((g) => g.colorIndex === c).length,
                0
              );
              const fits = canStoreGoodsColor(player, c);
              return (
                <Choice
                  key={c}
                  art={<GoodsCrateBadge colorIndex={c} size={34} />}
                  title={GOODS_META[c].name}
                  detail={!count ? 'None on the Depots' : fits ? `Take ${count}` : 'Your 3 Goods spaces are full'}
                  disabled={!count || !fits}
                  onClick={() => onShipColor(c)}
                />
              );
            })}
          </div>
          <button type="button" className="cob-btn-parchment" onClick={() => onShipColor('skip')}>
            Take none
          </button>
        </Dialog>
      );
    case 'shield_choose_player':
      return (
        <ShieldPlayerDialog state={state} playerId={player.id} onPick={onShieldPlayer} onLater={() => onShieldPlayer('later')} />
      );
    case 'shield_tribute':
      return (
        <Dialog key={player.id} title={`Shield tribute: ${player.name}`} peekable>
          <TributePrompt player={player} onPay={onTribute} />
        </Dialog>
      );
    case 'storage_trim':
      return (
        <Dialog title="Discard down to 3 tiles" peekable>
          <p>You no longer hold the Endless Storage Shield. Choose a tile to discard.</p>
          <div className="cob-exp-choices">
            {player.storage.map(
              (t, i) =>
                t && (
                  <Choice
                    key={t.id}
                    art={<HexTileSvg tile={t} size={46} />}
                    title={describeTile(t)}
                    detail="Discard"
                    onClick={() => onTrim(i)}
                  />
                )
            )}
          </div>
        </Dialog>
      );
    default:
      return null;
  }
};

export const ShieldPlayerDialog: React.FC<{
  state: CobGameState;
  playerId: string;
  onPick: (id: string) => void;
  onLater: () => void;
}> = ({ state, playerId, onPick, onLater }) => (
  <Dialog title="Shared Monasteries: choose a player" peekable>
    <p>Their Knowledge tiles count as yours for as long as you keep this Shield. You choose only once.</p>
    <div className="cob-exp-choices">
      {state.players
        .filter((p) => p.id !== playerId)
        .map((p) => {
          const ids = Object.values(p.estateTiles).flatMap((t) => (t.knowledgeId ? [`#${t.knowledgeId}`] : []));
          return (
            <Choice
              key={p.id}
              title={p.name}
              detail={ids.length ? `Has Knowledge ${ids.join(', ')}` : 'No Knowledge tiles yet'}
              onClick={() => onPick(p.id)}
            />
          );
        })}
    </div>
    <button type="button" className="cob-btn-parchment" onClick={onLater}>
      Decide later
    </button>
  </Dialog>
);
