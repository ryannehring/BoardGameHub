import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, X } from 'lucide-react';
import { useFreshScreen } from '../../hub/partyCoach';
import { isTypingInInput } from '../../hub/useTabletopPreferences';
import { listNames } from '../../hub/words';
import { getAnimalImageUrl, SHIELD_IMAGE_URLS } from './assets';
import {
  canStoreGoodsColor,
  count,
  describeTile,
  findLostBonus,
  getCraneOptions,
  getPlayer,
  getShipLoad,
  hasShield,
} from './cobEngine';
import { GoodsCrateBadge, HexTileSvg, SilverlingTokenIcon, WorkerTokenIcon } from './CobIcons';
import { ANIMAL_META, BUILDING_META, GOODS_META, goodsWord, SHIELD_META } from './data';
import {
  AnimalType,
  BuildingType,
  CobExpansions,
  CobGameState,
  CobPendingAction,
  CobPlayerState,
  GoodsColor,
  GoodsTile,
  ShieldTile,
} from './types';

// === SETUP ===
const EXPANSION_OPTIONS: { id: keyof CobExpansions; name: string; detail: string }[] = [
  { id: 'bonusTiles', name: 'Bonus tiles', detail: 'Geese, a crane and two more yellow tiles' },
  { id: 'whiteCastles', name: 'White Castles', detail: 'Buildings that act with the white die' },
  { id: 'inns', name: 'Inns', detail: 'They fit anywhere and make an area bigger' },
  { id: 'shields', name: 'Shields', detail: 'Both dice together win a power for a castle' },
];

export const ExpansionPicker: React.FC<{
  value: CobExpansions;
  onChange: (next: CobExpansions) => void;
}> = ({ value, onChange }) => (
  <details className="cob-exp-picker">
    <summary>Expansions: {listNames(EXPANSION_OPTIONS.filter((o) => value[o.id]).map((o) => o.name)) || 'none'}</summary>
    <div className="cob-exp-grid">
      {EXPANSION_OPTIONS.map((o) => (
        <label key={o.id} className="cob-exp-option">
          <input
            type="checkbox"
            checked={Boolean(value[o.id])}
            onChange={(e) => onChange({ ...value, [o.id]: e.target.checked })}
          />
          <span>
            <strong>{o.name}</strong>
            <small>{o.detail}</small>
          </span>
        </label>
      ))}
    </div>
    <p>For your first match, leave them out. The map Border Posts is an expansion, too.</p>
  </details>
);

export const ShieldIcon: React.FC<{ shield: ShieldTile; size?: number }> = ({ shield, size = 26 }) => (
  <img
    src={SHIELD_IMAGE_URLS[shield.kind]}
    alt={`Shield: ${SHIELD_META[shield.kind].name}`}
    draggable={false}
    style={{ width: size, height: size * 1.13, display: 'block', filter: 'drop-shadow(0 2px 2px rgba(24,12,4,.5))' }}
  />
);

// === DIALOG SHELL ===
export const Dialog: React.FC<{
  title: string;
  children: React.ReactNode;
  onClose?: () => void;
  /** Lets the player look at the table before deciding (button or P) */
  peekable?: boolean;
}> = ({ title, children, onClose, peekable }) => {
  const [peek, setPeek] = useState(false);
  // It comes up by itself, and the finger may already be on its way to what was there before.
  const [beat, setBeat] = useState('new');
  useEffect(() => setBeat('open'), []);
  const fresh = useFreshScreen(beat, 600);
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
                <button type="button" className="cob-btn-wood cob-modal-close" aria-label={`Close: ${title}`} onClick={onClose}>
                  <X size={18} />
                </button>
              )}
            </div>
            <div className="cob-exp-dialog-body" {...fresh}>{children}</div>
          </div>
        </div>
      )}
      {peekable && (
        <button type="button" className="cob-btn-brass cob-exp-peek" onClick={() => setPeek((v) => !v)}>
          {peek ? <EyeOff size={15} /> : <Eye size={15} />}
          {peek ? 'Back to the choice' : 'Look at the board'}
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
      : `To make both dice show ${depot} you need ${count(workerCost, 'worker')}. You have ${player.workers}.`;
  return (
    <Dialog title={`Shield: ${meta.name}`} onClose={onClose}>
      <div className="cob-exp-shield-intro">
        <ShieldIcon shield={shield} size={96} />
        <div>
          <p>{meta.description}</p>
          <p>
            {meta.endVp} points at the end. After every phase it costs 1 silver, or it is gone.
          </p>
        </div>
      </div>
      {affordable ? (
        <>
          <p>
            It costs <strong>both dice</strong>
            {workerCost ? ` and ${count(workerCost, 'worker')}` : ''}. Choose the castle that gets it:
          </p>
          <div className="cob-exp-choices">
            {castles.map(([hexId, tile], i) => {
              const held = player.shields?.[hexId];
              return (
                <Choice
                  key={hexId}
                  art={held ? <ShieldIcon shield={held} size={38} /> : <HexTileSvg tile={tile} size={46} />}
                  title={`Castle ${i + 1}`}
                  detail={held ? `Instead of ${SHIELD_META[held.kind].name}` : 'No shield yet'}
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
  title: string;
  canChoosePlayer: boolean;
  onChoosePlayer: () => void;
}> = ({ state, player, title, canChoosePlayer, onChoosePlayer }) => {
  const shields = Object.values(player.shields ?? {});
  const copied = state.players.find((p) => p.id === player.shieldCopyPlayerId);
  return (
    <section className="cob-parchment-panel cob-exp-shields">
      <h3>{title}</h3>
      {shields.length === 0 && (
        <p>Before you use a die, both dice together can take a shield from a depot. Both must show its number.</p>
      )}
      {shields.map((s) => (
        <div key={s.id} className="cob-parchment-inset cob-exp-shield-row">
          <ShieldIcon shield={s} size={28} />
          <span>
            <strong>
              {SHIELD_META[s.kind].name}: {SHIELD_META[s.kind].endVp} points
            </strong>
            <small>
              {SHIELD_META[s.kind].description}
              {s.kind === 6 && copied ? ` You chose ${copied.name}.` : ''}
            </small>
          </span>
        </div>
      ))}
      {canChoosePlayer && hasShield(player, 6) && !copied && (
        <button type="button" className="cob-btn-brass" onClick={onChoosePlayer}>
          Choose whose yellow tiles to share
        </button>
      )}
    </section>
  );
};

// === A SHIP WITH MORE KINDS OF GOODS THAN ROOM ===
export const ShipGoodsDialog: React.FC<{
  player: CobPlayerState;
  depot: number;
  goods: GoodsTile[];
  onTake: (keep: GoodsColor[]) => void;
  onClose: () => void;
}> = ({ player, depot, goods, onTake, onClose }) => {
  const { fits, newKinds, room } = getShipLoad(player, goods);
  const [keep, setKeep] = useState<GoodsColor[]>([]);
  const amount = (c: GoodsColor) => goodsWord(c, goods.filter((g) => g.colorIndex === c).length);
  const stored = fits.filter((c) => !newKinds.includes(c));
  const missing = room - keep.length;
  return (
    <Dialog title="Which goods do you take?" onClose={onClose}>
      <p>
        You have room for {count(room, 'more kind', 'more kinds')}. {stored.length > 0 && `You get ${listNames(stored.map(amount))} anyway. `}
        The rest stays in depot {depot}.
      </p>
      <div className="cob-exp-choices">
        {newKinds.map((c) => {
          const on = keep.includes(c);
          return (
            <Choice
              key={c}
              art={<GoodsCrateBadge colorIndex={c} size={40} />}
              title={amount(c)}
              detail={on ? 'You take it' : 'It stays there'}
              pressed={on}
              onClick={() => setKeep((k) => (on ? k.filter((o) => o !== c) : [...k, c].slice(-room)))}
            />
          );
        })}
      </div>
      <button type="button" className="cob-btn-burgundy" disabled={missing > 0} onClick={() => onTake(keep)}>
        {missing > 0 ? `Choose ${count(missing, 'more kind', 'more kinds')}` : `Take ${listNames([...stored, ...keep].map(amount))}`}
      </button>
    </Dialog>
  );
};

// === PROMPTS RAISED BY EXPANSION TILES ===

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
        Each shield costs 1 silver now, before your mines pay. You have {player.silverlings} silver and{' '}
        {count(player.workers, 'worker')}. A shield you do not keep is out of the game.
      </p>
      <div className="cob-exp-choices">
        {entries.map(([hexId, s]) => {
          const on = keep.includes(hexId);
          return (
            <Choice
              key={hexId}
              art={<ShieldIcon shield={s} size={40} />}
              title={`${on ? 'Keep' : 'Give up'}: ${SHIELD_META[s.kind].name}`}
              detail={`${SHIELD_META[s.kind].endVp} points at the end`}
              pressed={on}
              onClick={() => setKeep((k) => (on ? k.filter((id) => id !== hexId) : [...k, hexId]))}
            />
          );
        })}
      </div>
      {mayUseWorkers && maxWorkers > 0 && (
        <div className="cob-exp-workers" role="group" aria-label="Workers to pay with">
          <span>Pay with workers:</span>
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
          That needs {silver} silver. Give up a shield{mayUseWorkers ? ' or pay with workers' : ''}.
        </p>
      )}
      <button
        type="button"
        className="cob-btn-burgundy"
        disabled={!affordable}
        onClick={() => onPay(keep, paidWorkers)}
      >
        {keep.length === 0 ? `Give ${entries.length === 1 ? 'it' : 'them'} up` : (
          <>
            Pay {silver > 0 && <><SilverlingTokenIcon size={15} /> {silver}</>}
            {silver > 0 && paidWorkers > 0 && ' + '}
            {paidWorkers > 0 && <><WorkerTokenIcon size={15} /> {paidWorkers}</>}
          </>
        )}
      </button>
    </>
  );
};

export const ExpansionPrompt: React.FC<
  { state: CobGameState; pending: CobPendingAction; isMine?: boolean } & ExpansionPromptHandlers
> = ({ state, pending, isMine, onCrane, onGeese, onShipColor, onShieldPlayer, onTribute, onTrim }) => {
  const player = getPlayer(state, pending.playerId);
  switch (pending.type) {
    case 'crane_choose':
      return (
        <Dialog title="Crane: which bonus do you want?" peekable>
          <div className="cob-exp-choices">
            {getCraneOptions(state).map((b) => {
              const lost = findLostBonus(state, player, 'building', b);
              return (
                <Choice
                  key={b}
                  art={<HexTileSvg tile={{ id: `crane_${b}`, category: 'building', buildingType: b }} size={46} label={false} />}
                  title={BUILDING_META[b].name}
                  detail={lost ? `Not now: ${lost}` : BUILDING_META[b].summary.replace(/^When you place it: (\w)/, (_, c: string) => c.toUpperCase())}
                  disabled={Boolean(lost)}
                  onClick={() => onCrane(b)}
                />
              );
            })}
          </div>
          <button type="button" className="cob-btn-parchment" onClick={() => onCrane('skip')}>
            No bonus
          </button>
        </Dialog>
      );
    case 'geese_choose':
      return (
        <Dialog title="Geese: which animals score once more?" peekable>
          <div className="cob-exp-choices">
            {pending.options.map((o) => (
              <Choice
                key={o.animalType}
                art={<img src={getAnimalImageUrl(o.animalType, 2)} alt="" width={46} height={46} />}
                title={ANIMAL_META[o.animalType].name}
                detail={`${o.vp} points`}
                onClick={() => onGeese(o.animalType)}
              />
            ))}
          </div>
        </Dialog>
      );
    case 'ship_choose_color':
      return (
        <Dialog title="Goods Fleet: which goods do you take?" peekable>
          <p>You get all of one kind, from every depot.</p>
          <div className="cob-exp-choices">
            {([1, 2, 3, 4, 5, 6] as const).map((c) => {
              const there = ([1, 2, 3, 4, 5, 6] as const).reduce(
                (sum, d) => sum + state.depots[d].goods.filter((g) => g.colorIndex === c).length,
                0
              );
              const fits = canStoreGoodsColor(player, c);
              return (
                <Choice
                  key={c}
                  art={<GoodsCrateBadge colorIndex={c} size={34} />}
                  title={GOODS_META[c].name}
                  detail={!there ? 'None in the depots' : fits ? `${there} in the depots` : 'No room: you have 3 kinds'}
                  disabled={!there || !fits}
                  onClick={() => onShipColor(c)}
                />
              );
            })}
          </div>
          <button type="button" className="cob-btn-parchment" onClick={() => onShipColor('skip')}>
            No goods
          </button>
        </Dialog>
      );
    case 'shield_choose_player':
      return (
        <ShieldPlayerDialog state={state} playerId={player.id} onPick={onShieldPlayer} onLater={() => onShieldPlayer('later')} />
      );
    case 'shield_tribute':
      return (
        <Dialog key={player.id} title={isMine ? 'Which shields do you keep?' : `${player.name}, which shields do you keep?`} peekable>
          <TributePrompt player={player} onPay={onTribute} />
        </Dialog>
      );
    case 'storage_trim':
      return (
        <Dialog title="Which tile do you give up?" peekable>
          <p>Your shield Endless Storage is gone, so your storage holds only 3 tiles again.</p>
          <div className="cob-exp-choices">
            {player.storage.map(
              (t, i) =>
                t && (
                  <Choice
                    key={t.id}
                    art={<HexTileSvg tile={t} size={46} />}
                    title={describeTile(t)}
                    detail="Give up"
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
  <Dialog title="Whose yellow tiles do you share?" peekable>
    <p>They count for you, too, as long as you keep this shield. You choose only once.</p>
    <div className="cob-exp-choices">
      {state.players
        .filter((p) => p.id !== playerId)
        .map((p) => {
          const yellow = Object.values(p.estateTiles).filter((t) => t.knowledgeId).map(describeTile);
          return (
            <Choice
              key={p.id}
              title={p.name}
              detail={listNames(yellow) || 'No yellow tiles yet'}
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
