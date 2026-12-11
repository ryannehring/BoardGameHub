import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  Crown,
  Eye,
  Flag,
  HelpCircle,
  Keyboard,
  MapPin,
  ScrollText,
  Shield,
  Sparkles,
  Swords,
  Users,
  Wifi,
  X,
  ZoomIn,
} from 'lucide-react';
import { CardHandFan } from '../../hub/CardHandFan';
import {
  CombatCutsceneModal,
  HotkeysGuideModal,
  type HotkeySpec,
} from '../../hub/CombatCutsceneShell';
import { GameMenu, type GameMenuAction } from '../../hub/GameMenu';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { SeedInputRow } from '../../hub/SeedControls';
import { resolveGameSeed } from '../../hub/random';
import { useLanRoom } from '../../hub/useLanRoom';
import {
  SetupStageToast,
  useSetupChoreography,
  type SetupWave,
} from '../../hub/useSetupChoreography';
import type { GameAppProps } from '../../hub/types';
import {
  ALL_BORDERS,
  COALITIONS,
  COALITION_CREST,
  COALITION_HEX,
  COALITION_NAME,
  DECK_NOTE,
  GIFT_COST,
  PAMIR_ASSETS,
  REGION_NAME,
  REGIONS,
  SUIT_HEX,
  SUIT_NAME,
  borderEnds,
  bordersOf,
  isCourt,
} from './data';
import {
  actorSeat,
  apply,
  courtLimit,
  createGame,
  handLimit,
  promptLine,
  purchaseCost,
  rulerOf,
  stars,
  takeAiTurn,
  tribesIn,
} from './engine';
import { PAX_PAMIR_CUTOUT_ASSETS } from './paxPamirCutoutAssets';
import type {
  Action,
  ActKind,
  BattlePick,
  Card,
  Coalition,
  CourtCard,
  DominanceReport,
  Impact,
  PamirState,
  RegionId,
  Side,
  Suit,
} from './types';
import './pamir.css';

const ACT_NAME: Record<ActKind, string> = {
  tax: 'Tax',
  gift: 'Gift',
  build: 'Build',
  move: 'Move',
  betray: 'Betray',
  battle: 'Battle',
};

const IMPACT_LABEL: Record<Impact, string> = {
  road: 'Road',
  army: 'Army',
  spy: 'Spy',
  tribe: 'Tribe',
  leverage: '+2 ₹',
  favor: 'Favor',
};

const SUIT_SYMBOL: Record<Suit, string> = {
  economic: '✦',
  military: '⚔',
  political: '♛',
  intelligence: '◉',
};

const HELP = [
  'Take up to two core actions per turn, plus bonus free actions on court cards matching the Favored Suit.',
  'Buy from the priced Bazaar columns (0–5 rupees; doubled when Military is favored). Rupees paid land on cards to the left in that row.',
  'Play a court card onto either end of your court. Pay the ruler one rupee per tribe they hold in that region.',
  'Rule a region by holding at least one tribe there and the strictly greatest combined tribes + loyal armies.',
  'Four Dominance Checks emerge from the deck. If one coalition leads by 4+ blocks, its loyalists score; otherwise cylinder count scores. The 4th check scores double.',
  'A 4+ VP lead immediately after any Dominance Check ends the game in triumph.',
];

/** Geographic coordinates (0..1000 x 0..500 SVG viewBox) matching the 19th-century cloth map of Afghanistan */
const REGION_POS: Record<RegionId, { x: number; y: number; tint: string; subtitle: string }> = {
  persia: { x: 118, y: 270, tint: '#63415f', subtitle: 'Qajar Frontier' },
  transcaspia: { x: 345, y: 108, tint: '#7d6338', subtitle: 'Bukhara & Steppe' },
  herat: { x: 350, y: 346, tint: '#7a523e', subtitle: 'Western Citadel' },
  kabul: { x: 642, y: 132, tint: '#385278', subtitle: 'Durrani Seat' },
  kandahar: { x: 622, y: 368, tint: '#84653f', subtitle: 'Southern Passes' },
  punjab: { x: 878, y: 248, tint: '#386954', subtitle: 'Indus & Lahore' },
};

const HERO_PREVIEW_CARDS = [
  { img: '/assets/pax-pamir/cards/court-18.webp', title: 'Shah Shujah', loyalty: 'british' as Coalition },
  { img: '/assets/pax-pamir/cards/court-19.webp', title: 'Dost Mohammad', loyalty: 'russian' as Coalition },
  { img: '/assets/pax-pamir/cards/court-32.webp', title: 'Ranjit Singh', loyalty: 'afghan' as Coalition },
  { img: '/assets/pax-pamir/cards/court-9.webp', title: 'Arthur Conolly', loyalty: 'british' as Coalition },
];

interface Draft {
  name: string;
  ai: boolean;
  loyalty: Coalition;
}

function borderLabel(id: string): string {
  const [left, right] = borderEnds(id);
  return `${REGION_NAME[left]} – ${REGION_NAME[right]}`;
}

function pickKey(pick: BattlePick): string {
  if (pick.kind === 'army') return `army:${pick.region}:${pick.coalition}`;
  if (pick.kind === 'tribe') return `tribe:${pick.region}:${pick.seat}`;
  if (pick.kind === 'road') return `road:${pick.border}:${pick.coalition}`;
  return `spy:${pick.owner}:${pick.index}:${pick.spy}`;
}

function randomRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

const SEAT_CYLINDER_KEYS = ['blue', 'amber', 'red', 'ivory', 'black'] as const;

function seatCylinderSrc(seat: number): string {
  const key = SEAT_CYLINDER_KEYS[seat % SEAT_CYLINDER_KEYS.length]!;
  return PAX_PAMIR_CUTOUT_ASSETS.cylinders[key];
}

function coalitionInk(coalition: Coalition): string {
  return coalition === 'russian' ? '#1c140a' : '#ffffff';
}

function InspectCardButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="pp-zoom-btn"
      title={label}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <ZoomIn size={12} />
    </button>
  );
}

function RupeePill({ count, compact = false }: { count: number; compact?: boolean }) {
  return (
    <span className={compact ? 'pp-rupee-pill is-compact' : 'pp-rupee-pill'}>
      <img src={PAX_PAMIR_CUTOUT_ASSETS.tokens.rupeeCoin} alt="" className="pp-rupee-img" />
      <span>{count}</span>
    </span>
  );
}

function CourtCardVisual({
  card,
  favored,
  used,
  playerNames,
}: {
  card: CourtCard;
  favored?: boolean;
  used?: boolean;
  playerNames?: string[];
}) {
  return (
    <div className={`pp-card-inner${favored ? ' is-favored' : ''}${used ? ' is-used' : ''}`}>
      <div className="pp-card-art-wrap">
        {card.image ? (
          <img src={card.image} alt={card.name ?? REGION_NAME[card.region]} className="pp-card-art" loading="lazy" />
        ) : (
          <div className="pp-card-art-fallback" />
        )}
        <span
          className="pp-suit-medallion"
          style={{ background: SUIT_HEX[card.suit] }}
          title={`${SUIT_NAME[card.suit]} · Rank ${card.rank}`}
        >
          <span className="pp-suit-glyph">{SUIT_SYMBOL[card.suit]}</span>
          <span className="pp-rank-stars">{'★'.repeat(card.rank)}</span>
        </span>
        <span className="pp-region-chip">{REGION_NAME[card.region]}</span>
        {card.spies.length > 0 ? (
          <div className="pp-spy-stack" title={`${card.spies.length} spy token(s)`}>
            {card.spies.map((spy, idx) => (
              <span key={`${spy.seat}-${idx}`} className="pp-spy-disc">
                {(playerNames?.[spy.seat] ?? `P${spy.seat + 1}`).slice(0, 1).toUpperCase()}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      <div
        className="pp-card-banner"
        style={{ background: COALITION_HEX[card.loyalty], color: coalitionInk(card.loyalty) }}
      >
        <span className="pp-card-name">{card.name ?? REGION_NAME[card.region]}</span>
      </div>

      <div className="pp-card-meta">
        <span className="pp-card-sub">
          <span style={{ color: SUIT_HEX[card.suit] }}>{SUIT_NAME[card.suit]}</span>
          {' · '}
          <span style={{ color: card.loyalty === 'russian' ? '#8a6408' : COALITION_HEX[card.loyalty] }}>
            {COALITION_NAME[card.loyalty]}
          </span>
        </span>
        <span className="pp-tags">
          {card.actions.map((action) => (
            <span key={action} className="pp-tag is-act">{ACT_NAME[action]}</span>
          ))}
          {card.impacts.map((impact, i) => (
            <span key={`${impact}-${i}`} className="pp-tag">{IMPACT_LABEL[impact]}</span>
          ))}
          {card.patriot ? <span className="pp-tag is-patriot">Patriot</span> : null}
          {card.prize ? <span className="pp-tag is-prize">Prize</span> : null}
        </span>
      </div>
    </div>
  );
}

function MarketBody({
  card,
  rupees,
  favoredSuit,
}: {
  card: Card | null;
  rupees: number;
  favoredSuit: Suit;
}) {
  if (!card) {
    return (
      <div className="pp-empty-slot">
        <img src={PAMIR_ASSETS.cardBack} alt="" className="pp-empty-watermark" />
        <span className="pp-empty">Open slot</span>
        {rupees > 0 ? <RupeePill count={rupees} compact /> : null}
      </div>
    );
  }
  if (card.kind === 'dominance') {
    return (
      <div className="pp-card-inner is-dominance">
        <div className="pp-card-art-wrap">
          <img src={PAMIR_ASSETS.dominance} alt="Dominance Check" className="pp-card-art" />
          <span className="pp-dom-seal">IV</span>
        </div>
        <div className="pp-card-banner is-dom-banner">
          <span className="pp-card-name">Dominance Check</span>
        </div>
        <div className="pp-card-meta">
          <span className="pp-tags">
            <span className="pp-tag is-dom">Resolves on purchase or discard</span>
          </span>
          {rupees > 0 ? (
            <div className="pp-market-rupees">
              <RupeePill count={rupees} compact />
            </div>
          ) : null}
        </div>
      </div>
    );
  }
  if (card.kind === 'event') {
    return (
      <div className="pp-card-inner is-event">
        <div className="pp-card-art-wrap">
          {card.image ? (
            <img src={card.image} alt={card.name} className="pp-card-art" loading="lazy" />
          ) : (
            <div className="pp-card-art-fallback" />
          )}
          <span className="pp-event-chip">EVENT</span>
        </div>
        <div className="pp-card-banner is-event-banner">
          <span className="pp-card-name">{card.name}</span>
        </div>
        <div className="pp-card-meta">
          <span className="pp-event-line"><strong>Buy:</strong> {card.buyLine}</span>
          <span className="pp-event-line is-muted"><strong>Discard:</strong> {card.discardLine}</span>
          {rupees > 0 ? (
            <div className="pp-market-rupees">
              <RupeePill count={rupees} compact />
            </div>
          ) : null}
        </div>
      </div>
    );
  }
  return (
    <>
      <CourtCardVisual card={card} favored={card.suit === favoredSuit} />
      {rupees > 0 ? (
        <div className="pp-market-rupees">
          <RupeePill count={rupees} compact />
        </div>
      ) : null}
    </>
  );
}

/** Interactive 19th-Century Woven Cloth Map of Afghanistan & Borderlands */
function AfghanistanClothMap({
  game,
  highlightRegions,
  selectedRegion,
  onSelectRegion,
  highlightBorders,
  selectedBorder,
  onSelectBorder,
  className,
}: {
  game: PamirState;
  highlightRegions: Set<RegionId>;
  selectedRegion: RegionId | null;
  onSelectRegion?: (region: RegionId) => void;
  highlightBorders: Set<string>;
  selectedBorder: string;
  onSelectBorder?: (border: string) => void;
  className?: string;
}) {
  return (
    <div className={`pp-cloth-map${className ? ` ${className}` : ''}`} data-testid="pp-cloth-map">
      <div className="pp-cloth-header">
        <span className="pp-cloth-title">
          <MapPin size={14} /> Political Map of 19th-Century Afghanistan
        </span>
        <div className="pp-coalition-legend">
          {COALITIONS.map((c) => {
            const totalBlocks =
              REGIONS.reduce((s, r) => s + game.armies[r][c], 0) +
              ALL_BORDERS.reduce((s, b) => s + (game.roads[b]?.[c] ?? 0), 0);
            return (
              <span key={c} className="pp-legend-chip">
                <img src={PAX_PAMIR_CUTOUT_ASSETS.blocks[c]} alt="" className="pp-block-sprite" />
                <span>{COALITION_NAME[c]}</span>
                <strong>{totalBlocks}</strong>
              </span>
            );
          })}
        </div>
      </div>

      <div className="pp-map-stage">
        {/* SVG stitched caravan borders & road tokens */}
        <svg className="pp-map-svg" viewBox="0 0 1000 500" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <pattern id="pp-weave" width="12" height="12" patternUnits="userSpaceOnUse">
              <path d="M0 6 H12 M6 0 V12" stroke="rgba(239,230,210,0.06)" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="1000" height="500" fill="url(#pp-weave)" />
          {/* Decorative compass & Hindu Kush ridge hints */}
          <path
            d="M 240 245 Q 480 215 745 245"
            fill="none"
            stroke="rgba(215,181,106,0.16)"
            strokeWidth="2"
            strokeDasharray="4 6"
          />
          {ALL_BORDERS.map((border) => {
            const [a, b] = borderEnds(border);
            const pa = REGION_POS[a];
            const pb = REGION_POS[b];
            const isHighlighted = highlightBorders.has(border);
            const isChosen = selectedBorder === border;
            const totalRoads = COALITIONS.reduce((sum, c) => sum + (game.roads[border]?.[c] ?? 0), 0);
            return (
              <g key={border}>
                <line
                  x1={pa.x}
                  y1={pa.y}
                  x2={pb.x}
                  y2={pb.y}
                  stroke={
                    isChosen
                      ? '#f6d887'
                      : isHighlighted
                        ? 'rgba(246, 216, 135, 0.72)'
                        : totalRoads > 0
                          ? 'rgba(239, 230, 210, 0.45)'
                          : 'rgba(215, 181, 106, 0.22)'
                  }
                  strokeWidth={isChosen ? 5 : isHighlighted ? 3.5 : totalRoads > 0 ? 3 : 2}
                  strokeDasharray={totalRoads > 0 ? undefined : '7 6'}
                />
              </g>
            );
          })}
        </svg>

        {/* Border Road Pills positioned on border midpoints */}
        {ALL_BORDERS.map((border) => {
          const [a, b] = borderEnds(border);
          const pa = REGION_POS[a];
          const pb = REGION_POS[b];
          const mx = (pa.x + pb.x) / 20; // % of 1000
          const my = (pa.y + pb.y) / 10; // % of 500
          const activeRoads = COALITIONS.filter((c) => (game.roads[border]?.[c] ?? 0) > 0);
          const isHighlighted = highlightBorders.has(border);
          const isChosen = selectedBorder === border;
          if (!activeRoads.length && !isHighlighted && !isChosen) return null;
          return (
            <button
              key={border}
              type="button"
              className={`pp-road-node${isHighlighted ? ' is-target' : ''}${isChosen ? ' is-chosen' : ''}`}
              style={{ left: `${mx}%`, top: `${my}%` }}
              title={borderLabel(border)}
              onClick={() => onSelectBorder?.(border)}
            >
              {activeRoads.length > 0 ? (
                activeRoads.map((c) => (
                  <span
                    key={c}
                    className="pp-road-block"
                    style={{ background: COALITION_HEX[c], color: coalitionInk(c) }}
                    title={`${game.roads[border]![c]} ${COALITION_NAME[c]} road(s) on ${borderLabel(border)}`}
                  >
                    <img src={PAX_PAMIR_CUTOUT_ASSETS.blocks[c]} alt="" className="pp-block-sprite is-road" />
                    <span>×{game.roads[border]![c]}</span>
                  </span>
                ))
              ) : (
                <span className="pp-road-empty">+ Road</span>
              )}
            </button>
          );
        })}

        {/* 6 Interactive Regions */}
        {REGIONS.map((region) => {
          const pos = REGION_POS[region];
          const ruler = rulerOf(game, region);
          const rulerPerson = ruler != null ? game.players[ruler] : undefined;
          const isTarget = highlightRegions.has(region);
          const isSelected = selectedRegion === region;
          return (
            <button
              key={region}
              type="button"
              className={`pp-map-region${isTarget ? ' is-target' : ''}${isSelected ? ' is-selected' : ''}`}
              style={{
                left: `${pos.x / 10}%`,
                top: `${pos.y / 5}%`,
                ['--reg-tint' as string]: pos.tint,
                ['--ruler-hex' as string]: rulerPerson ? COALITION_HEX[rulerPerson.loyalty] : 'rgba(215,181,106,0.35)',
              }}
              onClick={() => onSelectRegion?.(region)}
            >
              <div className="pp-reg-top">
                <span className="pp-reg-name">{REGION_NAME[region]}</span>
                {rulerPerson ? (
                  <span
                    className="pp-ruler-seal"
                    style={{
                      background: COALITION_HEX[rulerPerson.loyalty],
                      color: coalitionInk(rulerPerson.loyalty),
                    }}
                    title={`${rulerPerson.name} rules ${REGION_NAME[region]}`}
                  >
                    <Crown size={10} />
                    <span>{rulerPerson.name}</span>
                  </span>
                ) : (
                  <span className="pp-ruler-open">Open</span>
                )}
              </div>
              <div className="pp-reg-pieces">
                {COALITIONS.map((c) => {
                  const n = game.armies[region][c];
                  if (!n) return null;
                  return (
                    <span
                      key={c}
                      className="pp-army-chip"
                      style={{ borderColor: COALITION_HEX[c], color: '#fff' }}
                      title={`${n} ${COALITION_NAME[c]} arm${n === 1 ? 'y' : 'ies'}`}
                    >
                      <img src={PAX_PAMIR_CUTOUT_ASSETS.blocks[c]} alt="" className="pp-block-sprite" />
                      {n}
                    </span>
                  );
                })}
                {game.players.map((person, seat) => {
                  const t = game.tribes[region][seat] ?? 0;
                  if (!t) return null;
                  return (
                    <span
                      key={person.id}
                      className="pp-tribe-chip"
                      style={{ borderColor: COALITION_HEX[person.loyalty] }}
                      title={`${t} ${person.name} tribe(s)`}
                    >
                      <img src={seatCylinderSrc(seat)} alt="" className="pp-cylinder-sprite" />
                      {person.name.length > 10 ? `${person.name.slice(0, 9)}…` : person.name} ×{t}
                    </span>
                  );
                })}
                {COALITIONS.every((c) => game.armies[region][c] === 0) &&
                game.players.every((_, seat) => (game.tribes[region][seat] ?? 0) === 0) ? (
                  <span className="pp-reg-quiet">{pos.subtitle}</span>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const PAMIR_HOTKEYS: HotkeySpec[] = [
  { keys: ['E'], label: 'End Turn / Cleanup (when legal)' },
  { keys: ['P'], label: 'Peek Board during Dominance / Battle cutscene' },
  { keys: ['L'], label: 'Toggle Court Chronicle log' },
  { keys: ['G'], label: 'Open Official Reference Sheets' },
  { keys: ['R'], label: 'Toggle Quick Rules Summary' },
  { keys: ['C'], label: 'Toggle Combat & Dominance Cutscenes ON / OFF' },
  { keys: ['?'], label: 'Open or close Keyboard Hotkeys' },
  { keys: ['Esc'], label: 'Close modals or cancel current selection' },
];

interface PamirClashEvent {
  id: number;
  kind: 'dominance' | 'battle';
  title: string;
  subtitle: string;
  leftRole: string;
  leftName: string;
  leftSub: string;
  leftImg: string;
  leftBadge: string;
  rightRole: string;
  rightName: string;
  rightSub: string;
  rightImg: string;
  rightBadge: string;
  centerPrimary: string;
  centerSecondary?: string;
  dominance?: DominanceReport | null;
}

const PAMIR_SETUP_WAVES: readonly SetupWave[] = [
  {
    id: 'board',
    label: 'Unfurling the Woven Afghanistan Cloth Map…',
    delayMs: 0,
  },
  {
    id: 'market',
    label: 'Dealing the Painted Bazaar Market (12 Opening Cards)…',
    delayMs: 420,
  },
  {
    id: 'courts',
    label: 'Setting Player Courts, Rupees & Cylinders…',
    delayMs: 1040,
  },
  {
    id: 'dock',
    label: 'Preparing Action Dock & Court Chronicle…',
    delayMs: 1560,
  },
];

export function PaxPamirApp({ initialRoomCode, onBackHome }: GameAppProps) {
  const [setupMode, setSetupMode] = useState<'local' | 'lan'>(initialRoomCode ? 'lan' : 'local');
  const [count, setCount] = useState(2);
  const [drafts, setDrafts] = useState<Draft[]>(() =>
    [0, 1, 2, 3, 4].map((index) => ({
      name: '',
      ai: false,
      loyalty: COALITIONS[index % COALITIONS.length]!,
    }))
  );
  const [opponentLoyalty, setOpponentLoyalty] = useState<Coalition>('russian');
  const [seedInput, setSeedInput] = useState('');
  const [lanName, setLanName] = useState('Player 1');
  const [lanCodeInput, setLanCodeInput] = useState(initialRoomCode ?? '');
  const [lanFillAi, setLanFillAi] = useState(false);

  const [game, setGame] = useState<PamirState | null>(null);
  const [setupRunSeq, setSetupRunSeq] = useState<number>(0);
  const [seen, setSeen] = useState(0);
  const [note, setNote] = useState('');
  const [help, setHelp] = useState(false);
  const [showRefs, setShowRefs] = useState(false);
  const [showLog, setShowLog] = useState(true);
  const [inspectedCard, setInspectedCard] = useState<Card | null>(null);

  const [selectedHand, setSelectedHand] = useState<string | null>(null);
  const [selectedCourt, setSelectedCourt] = useState<string | null>(null);
  const [roadChoice, setRoadChoice] = useState('');
  const [spyChoice, setSpyChoice] = useState('');
  const [buildRegion, setBuildRegion] = useState<RegionId | null>(null);
  const [buildArmies, setBuildArmies] = useState(1);
  const [buildBorder, setBuildBorder] = useState('');
  const [battleRegion, setBattleRegion] = useState<RegionId | null>(null);
  const [battleOwner, setBattleOwner] = useState<number | null>(null);
  const [battleIndex, setBattleIndex] = useState<number | null>(null);
  const [picks, setPicks] = useState<BattlePick[]>([]);
  const [moveFrom, setMoveFrom] = useState<RegionId | null>(null);
  const [moveTo, setMoveTo] = useState<RegionId | null>(null);
  const alive = useRef(true);
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } =
    useCutscenesPreference('pax-pamir');
  const [showHotkeys, setShowHotkeys] = useState(false);
  const [clashEvent, setClashEvent] = useState<PamirClashEvent | null>(null);
  const [clashPeek, setClashPeek] = useState(false);
  const [aiToast, setAiToast] = useState<{ id: number; text: string } | null>(null);
  const prevPamirRef = useRef<PamirState | null>(null);
  const clashSeqRef = useRef(0);
  const aiToastSeqRef = useRef(0);
  const ppHotkeyRef = useRef<(e: KeyboardEvent) => void>(() => {});

  const handleStateSync = useCallback((synced: PamirState | null) => {
    setGame(synced);
  }, []);

  const lan = useLanRoom<PamirState>({
    gameType: 'pax-pamir',
    initialRoomCode,
    maxPlayers: 5,
    setLocalState: setGame,
    onStateSync: handleStateSync,
  });

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // Staged tabletop setup waves: Cloth Map -> Bazaar Market -> Player Courts -> Action Dock & Chronicle
  const setupAnim = useSetupChoreography({
    matchKey: game ? `${game.seed}-${setupRunSeq}` : null,
    waves: PAMIR_SETUP_WAVES,
    enabled: Boolean(game && !game.over && game.checks === 0 && game.log.length <= 2),
    settleDurationMs: 560,
  });

  // Escape / Space skips setup animation (unless typing in a form field)
  useEffect(() => {
    if (!setupAnim.isAnimating) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && e.key !== ' ') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      setupAnim.skip();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setupAnim.isAnimating, setupAnim.skip]);

  const inLanGame = Boolean(lan.roomId && game);
  const myLanSeat = useMemo<number | null>(() => {
    if (!inLanGame || !lan.controlledPlayerId) return null;
    const parsed = Number(lan.controlledPlayerId);
    return Number.isFinite(parsed) ? parsed : null;
  }, [inLanGame, lan.controlledPlayerId]);

  const humanCount = game ? game.players.filter((person) => !person.ai).length : 0;
  const actor = game ? actorSeat(game) : null;
  const actorPlayer = actor != null ? game?.players[actor] : undefined;
  const curtain = Boolean(
    !inLanGame &&
      game &&
      !game.over &&
      humanCount > 1 &&
      actor != null &&
      actorPlayer &&
      !actorPlayer.ai &&
      seen !== actor
  );
  const aiThinking = Boolean(game && !game.over && actorPlayer?.ai);
  const isMyLanTurn = !inLanGame || (myLanSeat != null && myLanSeat === actor);
  const canAct = Boolean(
    game && !game.over && !setupAnim.isAnimating && actorPlayer && !actorPlayer.ai && !curtain && isMyLanTurn
  );

  const viewer = useMemo(() => {
    if (!game) return 0;
    if (inLanGame && myLanSeat != null) return myLanSeat;
    const humans = game.players.filter((person) => !person.ai);
    if (humans.length === 1) return humans[0]!.id;
    if (humans.length === 0) return game.active;
    return seen;
  }, [game, inLanGame, myLanSeat, seen]);

  useEffect(() => {
    setSelectedHand(null);
    setSelectedCourt(null);
    setPicks([]);
    setBattleRegion(null);
    setBattleOwner(null);
    setBattleIndex(null);
    setMoveFrom(null);
    setMoveTo(null);
    setBuildRegion(null);
    setBuildArmies(1);
    setBuildBorder('');
  }, [game?.active, game?.pending?.pile, game?.actionsTaken, game?.over]);

  // Detect Dominance Checks, Battles & AI Actions for Cutscene Pop-ups + Non-blocking AI Toasts
  useEffect(() => {
    const prev = prevPamirRef.current;
    prevPamirRef.current = game;
    if (!game) {
      setClashEvent(null);
      setClashPeek(false);
      setAiToast(null);
      return;
    }
    if (!prev) return;

    // Non-blocking AI Action Spotlight toast whenever an AI seat logs a new action
    const prevActor = actorSeat(prev);
    if (
      prevActor != null &&
      prev.players[prevActor]?.ai &&
      game.log.length > prev.log.length &&
      game.log[0]
    ) {
      aiToastSeqRef.current += 1;
      const nextToastId = aiToastSeqRef.current;
      setAiToast({ id: nextToastId, text: game.log[0] });
    }

    if (!cutscenesEnabled) return;

    if (game.checks > prev.checks) {
      const report = game.lastDominance ?? null;
      const ranked = [...game.players].sort((a, b) => b.vp - a.vp);
      const leader = ranked[0]!;
      const triggerSeat = report?.triggeredBySeat;
      const triggerPlayer = triggerSeat != null ? game.players[triggerSeat] : null;
      const latestLog =
        game.log.find((l) => /dominance/i.test(l)) ??
        game.log[0] ??
        `Dominance Check #${game.checks} resolved!`;
      const dominant = report?.successful ? report.dominantCoalition : null;
      clashSeqRef.current += 1;
      setClashEvent({
        id: clashSeqRef.current,
        kind: 'dominance',
        title: `Dominance Check #${game.checks}${game.checks === 4 ? ' (2× Final!)' : ''}`,
        subtitle: latestLog,
        leftRole: dominant ? 'DOMINANT COALITION' : 'OVERALL LEADER',
        leftName: dominant ? COALITION_NAME[dominant] : leader.name,
        leftSub: dominant
          ? `${COALITION_CREST[dominant]} · Influence Scores`
          : `${COALITION_NAME[leader.loyalty]} Loyalist · Cylinders Score`,
        leftImg: dominant
          ? PAX_PAMIR_CUTOUT_ASSETS.blocks[dominant]
          : PAX_PAMIR_CUTOUT_ASSETS.blocks[leader.loyalty],
        leftBadge: dominant
          ? `${report!.coalitionBlocks[dominant]} Blocks`
          : `${leader.vp} VP`,
        rightRole: triggerPlayer ? 'TRIGGERED BY' : 'MARKET CHECK',
        rightName: triggerPlayer ? triggerPlayer.name : 'Market Discard',
        rightSub: report?.successful
          ? 'Successful Check (4+ Block Lead)'
          : 'Unsuccessful Check (No 4+ Lead)',
        rightImg: PAMIR_ASSETS.dominance,
        rightBadge: game.checks === 4 ? '2× DOUBLE VP' : `CHECK ${game.checks}/4`,
        centerPrimary: report?.successful ? 'SUCCESSFUL' : 'UNSUCCESSFUL',
        centerSecondary: game.checks === 4 ? '2× FINAL' : `CHECK ${game.checks}/4`,
        dominance: report,
      });
      setClashPeek(false);
      return;
    }

    const newLog = game.log.length > prev.log.length ? game.log[0] : null;
    if (newLog && /\bbattl|\bremoved\b/i.test(newLog)) {
      const actingP = game.players[prev.active] ?? game.players[0]!;
      const rivalP =
        game.players.find((p) => p.id !== actingP.id && p.loyalty !== actingP.loyalty) ??
        game.players.find((p) => p.id !== actingP.id) ??
        actingP;
      clashSeqRef.current += 1;
      setClashEvent({
        id: clashSeqRef.current,
        kind: 'battle',
        title: `Battle in the Great Game`,
        subtitle: newLog,
        leftRole: 'ATTACKER',
        leftName: actingP.name,
        leftSub: COALITION_NAME[actingP.loyalty],
        leftImg: PAX_PAMIR_CUTOUT_ASSETS.blocks[actingP.loyalty],
        leftBadge: `${actingP.vp} VP`,
        rightRole: 'OPPOSITION',
        rightName: rivalP.name,
        rightSub: COALITION_NAME[rivalP.loyalty],
        rightImg: PAX_PAMIR_CUTOUT_ASSETS.blocks[rivalP.loyalty],
        rightBadge: `${rivalP.vp} VP`,
        centerPrimary: 'BATTLE',
        centerSecondary: SUIT_NAME[game.favored],
      });
      setClashPeek(false);
    }
  }, [game, cutscenesEnabled]);

  useEffect(() => {
    if (!aiToast) return;
    const timer = window.setTimeout(() => {
      setAiToast((cur) => (cur && cur.id === aiToast.id ? null : cur));
    }, 2800);
    return () => window.clearTimeout(timer);
  }, [aiToast]);

  useEffect(() => {
    if (!cutscenesEnabled) {
      setClashEvent(null);
      setClashPeek(false);
    }
  }, [cutscenesEnabled]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => ppHotkeyRef.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // AI turn driver (in LAN, only host drives AI turns to avoid double-execution; pauses during setup waves & clash cutscene)
  const isLanHost = Boolean(lan.lobby && lan.lobby.hostClientId === lan.clientId) || !inLanGame;
  useEffect(() => {
    if (!game || game.over || setupAnim.isAnimating || clashEvent) return;
    if (inLanGame && !isLanHost) return;
    const seat = actorSeat(game);
    if (seat == null || !game.players[seat]?.ai) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const delay = reduced || game.players.every((person) => person.ai) ? 30 : 320;
    const timer = window.setTimeout(() => {
      const runStep = (current: PamirState): PamirState => {
        if (current.over) return current;
        const now = actorSeat(current);
        if (now == null || !current.players[now]?.ai) return current;
        try {
          return takeAiTurn(current);
        } catch (error) {
          const message = error instanceof Error ? error.message : 'The opponent cannot move.';
          window.setTimeout(() => {
            if (alive.current) setNote(message);
          }, 0);
          return current;
        }
      };
      if (inLanGame) {
        lan.mutateShared((cur) => runStep(cur));
      } else {
        setGame((current) => (current ? runStep(current) : current));
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [game, inLanGame, isLanHost, lan, setupAnim.isAnimating, clashEvent]);

  function tell(message: string) {
    window.setTimeout(() => {
      if (alive.current) setNote(message);
    }, 0);
  }

  function act(action: Action) {
    const transform = (current: PamirState): PamirState => {
      try {
        const next = apply(current, action);
        tell('');
        return next;
      } catch (error) {
        tell(error instanceof Error ? error.message : 'That action cannot be taken.');
        return current;
      }
    };
    if (inLanGame) {
      lan.mutateShared(transform);
    } else {
      setGame((current) => (current ? transform(current) : current));
    }
  }

  function updateDraft(index: number, patch: Partial<Draft>) {
    setDrafts((current) => current.map((seat, seatIndex) => (seatIndex === index ? { ...seat, ...patch } : seat)));
  }

  function startLocal() {
    const listed = drafts.slice(0, count).map((seat, index) => ({
      name: seat.name.trim() || `Player ${index + 1}`,
      ai: count === 1 ? false : seat.ai,
      loyalty: seat.loyalty,
    }));
    const players =
      count === 1
        ? [listed[0]!, { name: 'Table opponent', ai: true, loyalty: opponentLoyalty }]
        : listed;
    setSetupRunSeq((n) => n + 1);
    setGame(createGame({ players, seed: resolveGameSeed(seedInput) }));
    setSeen(0);
    setNote('');
    setHelp(false);
  }

  async function startLanMatch() {
    if (!lan.lobby) return;
    const members = lan.lobby.members;
    const players = members.map((m, idx) => ({
      name: m.name || `Player ${idx + 1}`,
      ai: false,
      loyalty: ((m.meta?.loyalty as Coalition) || COALITIONS[idx % COALITIONS.length]!) as Coalition,
    }));
    if (players.length === 1 || (lanFillAi && players.length < 3)) {
      players.push({
        name: 'Table opponent',
        ai: true,
        loyalty: COALITIONS[players.length % COALITIONS.length]!,
      });
    }
    const seed = resolveGameSeed(seedInput);
    const initial = createGame({ players, seed });
    const owners: Record<string, string> = {};
    members.forEach((m, idx) => {
      owners[String(idx)] = m.clientId;
    });
    setSetupRunSeq((n) => n + 1);
    await lan.startGame(initial, owners);
  }

  async function handleLeaveOrReset() {
    if (lan.roomId) {
      await lan.leaveRoom();
    }
    setGame(null);
    setNote('');
  }

  const refModal = showRefs ? (
    <div className="pp-modal-backdrop" onClick={() => setShowRefs(false)}>
      <div
        className="pp-modal is-wide"
        role="dialog"
        aria-modal="true"
        aria-label="Pax Pamir 2nd Edition Reference Sheets"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pp-modal-head">
          <div>
            <p className="pp-kicker">Wehrlegig Games · Official Aids</p>
            <h2>Pax Pamir 2nd Edition Reference Sheets</h2>
          </div>
          <button type="button" className="pp-icon-btn" onClick={() => setShowRefs(false)} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="pp-ref-grid">
          <figure className="pp-ref-figure">
            <figcaption>Turn Structure &amp; How to Win</figcaption>
            <img src={PAMIR_ASSETS.refTurn} alt="Turn Structure & How to Win" />
          </figure>
          <figure className="pp-ref-figure">
            <figcaption>Core Actions &amp; Impact Icons</figcaption>
            <img src={PAMIR_ASSETS.refCore} alt="Core Actions & Impact Icons" />
          </figure>
          <figure className="pp-ref-figure">
            <figcaption>Card-Based Actions</figcaption>
            <img src={PAMIR_ASSETS.refActions} alt="Card-Based Actions" />
          </figure>
          <figure className="pp-ref-figure">
            <figcaption>Player Board (Cylinders, Rank &amp; Dominance)</figcaption>
            <img src={PAMIR_ASSETS.playerBoard} alt="Player Board" />
          </figure>
        </div>
      </div>
    </div>
  ) : null;

  const inspectModal = inspectedCard ? (
    <div className="pp-modal-backdrop" onClick={() => setInspectedCard(null)}>
      <div
        className="pp-modal is-card"
        role="dialog"
        aria-modal="true"
        aria-label="Inspect Card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pp-modal-head">
          <div>
            <p className="pp-kicker">
              {inspectedCard.kind === 'court'
                ? `${REGION_NAME[inspectedCard.region]} · ${SUIT_NAME[inspectedCard.suit]} · Rank ${inspectedCard.rank}`
                : inspectedCard.kind === 'event'
                  ? 'Historical Event'
                  : 'Dominance Check'}
            </p>
            <h2>
              {inspectedCard.kind === 'court'
                ? inspectedCard.name ?? REGION_NAME[inspectedCard.region]
                : inspectedCard.kind === 'event'
                  ? inspectedCard.name
                  : 'Dominance Check'}
            </h2>
          </div>
          <button type="button" className="pp-icon-btn" onClick={() => setInspectedCard(null)} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="pp-inspect-body">
          <img
            src={
              inspectedCard.kind === 'dominance'
                ? PAMIR_ASSETS.dominance
                : inspectedCard.image ?? PAMIR_ASSETS.cardBack
            }
            alt=""
            className="pp-inspect-img"
          />
          {inspectedCard.kind === 'court' ? (
            <div className="pp-inspect-details">
              {inspectedCard.flavor ? <p className="pp-flavor-quote">“{inspectedCard.flavor}”</p> : null}
              <div className="pp-tags">
                <span
                  className="pp-tag"
                  style={{
                    background: COALITION_HEX[inspectedCard.loyalty],
                    color: coalitionInk(inspectedCard.loyalty),
                    borderColor: 'transparent',
                  }}
                >
                  {COALITION_NAME[inspectedCard.loyalty]} Loyalty
                </span>
                {inspectedCard.actions.map((a) => (
                  <span key={a} className="pp-tag is-act">Action: {ACT_NAME[a]}</span>
                ))}
                {inspectedCard.impacts.map((imp, idx) => (
                  <span key={`${imp}-${idx}`} className="pp-tag">Impact: {IMPACT_LABEL[imp]}</span>
                ))}
                {inspectedCard.patriot ? <span className="pp-tag is-patriot">Patriot (+1 Influence)</span> : null}
                {inspectedCard.prize ? <span className="pp-tag is-prize">Prize (Claim on Betray)</span> : null}
              </div>
            </div>
          ) : inspectedCard.kind === 'event' ? (
            <div className="pp-inspect-details">
              <p><strong>If Purchased:</strong> {inspectedCard.buyLine}</p>
              <p><strong>If Discarded from Market:</strong> {inspectedCard.discardLine}</p>
            </div>
          ) : (
            <div className="pp-inspect-details">
              <p>
                Checks whether one coalition holds at least 4 more blocks (armies + roads) than every other coalition.
                If dominant, loyal players score 5 / 3 / 1 VP by Influence. Otherwise, all players score 3 / 1 VP by Cylinders in play.
                The 4th Dominance Check scores double!
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  ) : null;

  // ===================== SETUP & LAN LOBBY SCREEN =====================
  if (!game) {
    const myMember = lan.lobby?.members.find((m) => m.clientId === lan.clientId);
    const isHost = Boolean(lan.lobby && lan.lobby.hostClientId === lan.clientId);

    return (
      <div className="pp" data-testid="pp-root">
        <header className="pp-top">
          <div className="pp-brand">
            <p className="pp-kicker">The Great Game · Second Edition</p>
            <h1>Pax Pamir</h1>
          </div>
          <div className="pp-top-actions">
            <button type="button" className="pp-btn" onClick={() => setShowRefs(true)}>
              <BookOpen size={15} /> Official Aids
            </button>
            <button type="button" className="pp-btn is-quiet" data-testid="pp-back" onClick={onBackHome}>
              <ArrowLeft size={16} /> Home
            </button>
          </div>
        </header>

        <div className="pp-setup" data-testid="pp-setup">
          <section className="pp-hero-col">
            <div className="pp-hero-banner">
              <img src={PAMIR_ASSETS.cover} alt="Pax Pamir Second Edition" className="pp-hero-img" />
              <div className="pp-hero-overlay">
                <div className="pp-hero-fan" aria-hidden="true">
                  {HERO_PREVIEW_CARDS.map((c) => (
                    <div
                      key={c.title}
                      className="pp-fan-card"
                      style={{ ['--ribbon' as string]: COALITION_HEX[c.loyalty] }}
                    >
                      <img src={c.img} alt="" />
                      <span>{c.title}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <p className="pp-lead">
              Command a horizontal court of 19th-century Afghan firmans, bid across a painted Bazaar market, and shift
              loyalties between British, Russian, and Afghan coalitions as empires collide across six regions.
            </p>
            <p className="pp-fine">{DECK_NOTE}</p>

            <div className="pp-coalition-cards">
              {COALITIONS.map((c) => (
                <div key={c} className="pp-coalition-pill" style={{ borderColor: COALITION_HEX[c] }}>
                  <img src={PAX_PAMIR_CUTOUT_ASSETS.blocks[c]} alt="" className="pp-block-sprite is-lg" />
                  <div>
                    <strong>{COALITION_NAME[c]}</strong>
                    <span>{COALITION_CREST[c]}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="pp-row" style={{ marginTop: 12 }}>
              <button type="button" className="pp-btn" onClick={() => setHelp((open) => !open)}>
                <ScrollText size={15} /> {help ? 'Hide rules summary' : 'Rules summary'}
              </button>
              <button type="button" className="pp-btn" onClick={() => setShowRefs(true)}>
                <BookOpen size={15} /> View Official Reference Sheets
              </button>
            </div>
            {help ? (
              <ol className="pp-help" data-testid="pp-help">
                {HELP.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ol>
            ) : null}
          </section>

          <section className="pp-panel pp-setup-panel">
            <div className="pp-mode-tabs">
              <button
                type="button"
                className={setupMode === 'local' ? 'pp-tab is-active' : 'pp-tab'}
                onClick={() => setSetupMode('local')}
              >
                <Users size={15} /> Local / vs AI
              </button>
              <button
                type="button"
                className={setupMode === 'lan' ? 'pp-tab is-active' : 'pp-tab'}
                onClick={() => setSetupMode('lan')}
              >
                <Wifi size={15} /> LAN Multiplayer
              </button>
            </div>

            {setupMode === 'local' ? (
              <div className="pp-seat-grid">
                <div>
                  <div className="pp-section-label" style={{ marginTop: 4 }}>Seats</div>
                  <div className="pp-row">
                    {[1, 2, 3, 4, 5].map((seatCount) => (
                      <button
                        key={seatCount}
                        type="button"
                        className={count === seatCount ? 'pp-btn is-gold' : 'pp-btn'}
                        data-testid={`pp-seats-${seatCount}`}
                        aria-pressed={count === seatCount}
                        onClick={() => setCount(seatCount)}
                      >
                        {seatCount}
                      </button>
                    ))}
                  </div>
                  <p className="pp-fine" style={{ marginTop: 6 }}>
                    {count === 1
                      ? 'Solo seat paired against an AI rival. You can switch loyalties freely during play.'
                      : 'Toggle AI on any seat to let the computer play it.'}
                  </p>
                </div>

                {drafts.slice(0, count === 1 ? 1 : count).map((seat, index) => (
                  <div key={index} className="pp-seat-form">
                    <label className="pp-field">
                      Name
                      <input
                        value={seat.name}
                        placeholder={count === 1 ? 'You' : `Player ${index + 1}`}
                        data-testid={`pp-name-${index}`}
                        onChange={(event) => updateDraft(index, { name: event.target.value })}
                      />
                    </label>
                    <label className="pp-field">
                      Loyalty
                      <select
                        value={seat.loyalty}
                        data-testid={`pp-loyalty-${index}`}
                        onChange={(event) => updateDraft(index, { loyalty: event.target.value as Coalition })}
                      >
                        {COALITIONS.map((coalition) => (
                          <option key={coalition} value={coalition}>
                            {COALITION_NAME[coalition]}
                          </option>
                        ))}
                      </select>
                    </label>
                    {count > 1 ? (
                      <label className="pp-check">
                        <input
                          type="checkbox"
                          checked={seat.ai}
                          data-testid={`pp-ai-seat-${index}`}
                          onChange={(event) => updateDraft(index, { ai: event.target.checked })}
                        />
                        <Bot size={14} /> AI
                      </label>
                    ) : (
                      <span className="pp-fine">You</span>
                    )}
                  </div>
                ))}

                {count === 1 ? (
                  <label className="pp-field">
                    Opponent loyalty
                    <select
                      value={opponentLoyalty}
                      data-testid="pp-opponent-loyalty"
                      onChange={(event) => setOpponentLoyalty(event.target.value as Coalition)}
                    >
                      {COALITIONS.map((coalition) => (
                        <option key={coalition} value={coalition}>
                          {COALITION_NAME[coalition]}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}

                <SeedInputRow value={seedInput} onChange={setSeedInput} />
                <button type="button" className="pp-btn is-gold is-large" data-testid="pp-start" onClick={startLocal}>
                  Open the Court
                </button>
              </div>
            ) : !lan.roomId ? (
              <div className="pp-seat-grid">
                <label className="pp-field">
                  Your Name
                  <input value={lanName} onChange={(e) => setLanName(e.target.value)} placeholder="Your name" />
                </label>
                <label className="pp-field">
                  Room Code (leave blank to generate)
                  <input
                    value={lanCodeInput}
                    onChange={(e) => setLanCodeInput(e.target.value.toUpperCase())}
                    placeholder="e.g. PAMR"
                  />
                </label>
                {lan.error ? <p className="pp-note">{lan.error}</p> : null}
                <div className="pp-row">
                  <button
                    type="button"
                    className="pp-btn is-gold"
                    onClick={() => lan.createLobby(lanCodeInput || randomRoomCode(), lanName)}
                  >
                    Host LAN Room
                  </button>
                  <button
                    type="button"
                    className="pp-btn"
                    disabled={!lanCodeInput.trim()}
                    onClick={() => lan.joinRoom(lanCodeInput, lanName)}
                  >
                    Join Room
                  </button>
                </div>
              </div>
            ) : (
              <div className="pp-seat-grid">
                <div className="pp-lan-banner">
                  <div>
                    <span className="pp-kicker">LAN Room</span>
                    <h3>{lan.roomId}</h3>
                  </div>
                  <span className="pp-fine">
                    {lan.connected ? `${lan.clientsCount} connected` : 'Reconnecting…'}
                  </span>
                </div>
                <div className="pp-lobby-list">
                  {lan.lobby?.members.map((m, idx) => {
                    const loyalty = (m.meta?.loyalty as Coalition) || COALITIONS[idx % COALITIONS.length]!;
                    return (
                      <div key={m.clientId} className="pp-lobby-member">
                        <i className="pp-dot" style={{ background: COALITION_HEX[loyalty] }} />
                        <strong>{m.name}</strong>
                        <span className="pp-fine">{COALITION_NAME[loyalty]}</span>
                        {m.clientId === lan.clientId ? (
                          <select
                            className="pp-select"
                            value={loyalty}
                            onChange={(e) =>
                              lan.updateMember({ meta: { ...(m.meta ?? {}), loyalty: e.target.value } })
                            }
                          >
                            {COALITIONS.map((c) => (
                              <option key={c} value={c}>{COALITION_NAME[c]}</option>
                            ))}
                          </select>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
                {myMember ? (
                  <label className="pp-check">
                    <input
                      type="checkbox"
                      checked={lanFillAi}
                      onChange={(e) => setLanFillAi(e.target.checked)}
                    />
                    <Bot size={14} /> Add an AI rival if under 3 seats
                  </label>
                ) : null}
                {isHost ? (
                  <>
                    <SeedInputRow value={seedInput} onChange={setSeedInput} />
                    <button type="button" className="pp-btn is-gold is-large" onClick={startLanMatch}>
                      Start LAN Match
                    </button>
                  </>
                ) : (
                  <p className="pp-fine">Waiting for the host to open the court…</p>
                )}
                <button type="button" className="pp-btn is-quiet" onClick={() => lan.leaveRoom()}>
                  Leave Room
                </button>
              </div>
            )}
          </section>
        </div>
        {refModal}
      </div>
    );
  }

  // ===================== ACTIVE GAMEPLAY SCREEN =====================
  const viewPerson = game.players[viewer];
  const handCard = actorPlayer?.hand.find((card) => card.id === selectedHand) ?? null;
  const courtCard = actorPlayer?.court.find((card) => card.id === selectedCourt) ?? null;
  const favoredFree = (card: CourtCard) => card.suit === game.favored || game.actionsTaken < 2;
  const coreLeft = game.actionsTaken < 2 && !game.pending;
  const playerNames = game.players.map((p) => p.name);

  function addPick(pick: BattlePick, available: number, cap: number) {
    setPicks((current) => {
      if (current.length >= cap) return current;
      const used = current.filter((item) => pickKey(item) === pickKey(pick)).length;
      if (used >= available) return current;
      return [...current, pick];
    });
  }

  function confirmPlay(side: Side) {
    if (!handCard) return;
    const needsRoad = handCard.impacts.includes('road');
    const spyHits = handCard.impacts.filter((impact) => impact === 'spy').length;
    if (needsRoad && !roadChoice) {
      tell('Choose a border for the road.');
      return;
    }
    act({
      type: 'play',
      cardId: handCard.id,
      side,
      roads: needsRoad ? [roadChoice] : undefined,
      spies: spyHits > 0 ? Array.from({ length: spyHits }, () => spyChoice || handCard.id) : undefined,
    });
  }

  const rulerBribe = handCard
    ? (() => {
        const ruler = rulerOf(game, handCard.region);
        if (ruler == null || ruler === actor) return 0;
        return tribesIn(game, handCard.region, ruler);
      })()
    : 0;

  const battleCap = (() => {
    if (!courtCard || !actorPlayer) return 0;
    if (battleRegion) {
      return Math.min(
        courtCard.rank,
        game.armies[battleRegion][actorPlayer.loyalty] + tribesIn(game, battleRegion, actorPlayer.id)
      );
    }
    if (battleOwner != null && battleIndex != null) {
      const site = game.players[battleOwner]?.court[battleIndex];
      const spies = site?.spies.filter((spy) => spy.seat === actor).length ?? 0;
      return Math.min(courtCard.rank, spies);
    }
    return 0;
  })();

  const moveTargets =
    moveFrom && actorPlayer
      ? bordersOf(moveFrom).flatMap((border) => {
          if ((game.roads[border]?.[actorPlayer.loyalty] ?? 0) <= 0) return [];
          const [left, right] = borderEnds(border);
          const next = left === moveFrom ? right : left;
          return [next];
        })
      : [];

  // Interactive map highlight sets based on current selected hand/court card
  const highlightRegions = new Set<RegionId>();
  const highlightBorders = new Set<string>();
  if (canAct && handCard && coreLeft) {
    highlightRegions.add(handCard.region);
    if (handCard.impacts.includes('road')) {
      bordersOf(handCard.region).forEach((b) => highlightBorders.add(b));
    }
  } else if (canAct && courtCard && favoredFree(courtCard) && !actorPlayer?.used.includes(courtCard.id)) {
    if (courtCard.actions.includes('build') && actor != null) {
      REGIONS.filter((r) => rulerOf(game, r) === actor).forEach((r) => highlightRegions.add(r));
      if (buildRegion) bordersOf(buildRegion).forEach((b) => highlightBorders.add(b));
    }
    if (courtCard.actions.includes('battle') && actorPlayer) {
      REGIONS.filter(
        (r) => game.armies[r][actorPlayer.loyalty] + tribesIn(game, r, actorPlayer.id) > 0
      ).forEach((r) => highlightRegions.add(r));
    }
    if (courtCard.actions.includes('move') && actorPlayer) {
      if (moveFrom) {
        moveTargets.forEach((r) => highlightRegions.add(r));
      } else {
        REGIONS.filter((r) => game.armies[r][actorPlayer.loyalty] > 0).forEach((r) => highlightRegions.add(r));
      }
    }
  }

  function handleMapRegionClick(region: RegionId) {
    if (!game || !canAct || !courtCard || !actorPlayer || actorPlayer.used.includes(courtCard.id)) return;
    if (courtCard.actions.includes('build') && rulerOf(game, region) === actor) {
      setBuildRegion(region);
      setBuildBorder('');
      return;
    }
    if (
      courtCard.actions.includes('battle') &&
      game.armies[region][actorPlayer.loyalty] + tribesIn(game, region, actorPlayer.id) > 0
    ) {
      setBattleRegion(region);
      setBattleOwner(null);
      setBattleIndex(null);
      setPicks([]);
      return;
    }
    if (courtCard.actions.includes('move')) {
      if (moveFrom && moveTargets.includes(region)) {
        setMoveTo(region);
      } else if (game.armies[region][actorPlayer.loyalty] > 0) {
        setMoveFrom(region);
        setMoveTo(null);
      }
    }
  }

  function handleMapBorderClick(border: string) {
    if (handCard && handCard.impacts.includes('road') && bordersOf(handCard.region).includes(border)) {
      setRoadChoice(border);
    } else if (buildRegion && bordersOf(buildRegion).includes(border)) {
      setBuildBorder((cur) => (cur === border ? '' : border));
    }
  }

  const menuActions: GameMenuAction[] = [
    {
      id: 'cutscenes',
      label: 'Combat & Dominance Cutscenes',
      icon: <Swords size={15} />,
      badge: cutscenesEnabled ? 'ON' : 'OFF',
      keepOpen: true,
      onClick: toggleCutscenes,
    },
    {
      id: 'hotkeys',
      label: 'Keyboard Hotkeys',
      icon: <Keyboard size={15} />,
      badge: '?',
      onClick: () => setShowHotkeys(true),
    },
    {
      id: 'refs',
      label: 'Official Reference Sheets',
      icon: <BookOpen size={15} />,
      onClick: () => setShowRefs(true),
    },
    {
      id: 'log',
      label: showLog ? 'Hide Chronicle Log' : 'Show Chronicle Log',
      icon: <ScrollText size={15} />,
      onClick: () => setShowLog((v) => !v),
    },
    {
      id: 'notes',
      label: help ? 'Hide Quick Rules' : 'Quick Rules Summary',
      icon: <HelpCircle size={15} />,
      onClick: () => setHelp((v) => !v),
    },
  ];

  const remainingCore = Math.max(0, 2 - game.actionsTaken);

  return (
    <div
      className="pp is-playing"
      data-testid="pp-root"
      style={{ ['--pp-tabletop-bg' as string]: `url(${PAX_PAMIR_CUTOUT_ASSETS.tabletopBg})` }}
    >
      <SetupStageToast setup={setupAnim} />

      <header className="pp-top is-playing">
        <div className="pp-brand">
          <p className="pp-kicker">Pax Pamir · 2nd Edition</p>
          <div className="pp-status-strip">
            <span
              className="pp-favored-pill"
              data-testid="pp-favored"
              style={{ borderColor: SUIT_HEX[game.favored], background: `${SUIT_HEX[game.favored]}24` }}
            >
              <img
                src={PAX_PAMIR_CUTOUT_ASSETS.tokens.favoredSuitMarker}
                alt=""
                className="pp-favored-marker-img"
              />
              <span>{SUIT_SYMBOL[game.favored]}</span>
              <strong>{SUIT_NAME[game.favored]}</strong> favored
            </span>
            {game.favored === 'military' ? (
              <span className="pp-mil-double" title="Market purchase costs are doubled while Military is favored">
                <img src={PAMIR_ASSETS.militaryDouble} alt="Market Costs Doubled" />
                <span>2× Market</span>
              </span>
            ) : null}
            <span className="pp-checks" aria-label={`${game.checks} of 4 dominance checks`} title={`${game.checks} of 4 Dominance Checks resolved`}>
              {[0, 1, 2, 3].map((index) => (
                <i key={index} className={index < game.checks ? 'is-on' : ''}>
                  {index === 3 ? '2×' : index + 1}
                </i>
              ))}
            </span>
            <span className="pp-deck-pill" title="Cards remaining in the draw deck">
              Deck: <strong>{game.deck.length}</strong>
            </span>
          </div>
        </div>

        <div className="pp-scores">
          {game.players.map((person, seat) => {
            const isActive = seat === actor;
            const claimed = inLanGame && myLanSeat === seat;
            return (
              <div key={person.id} className={isActive ? 'pp-score is-turn' : 'pp-score'}>
                <img src={seatCylinderSrc(seat)} alt="" className="pp-cylinder-sprite is-md" />
                <div className="pp-score-text">
                  <span className="pp-score-name">
                    {person.name}
                    {person.ai ? ' (AI)' : ''}
                    {claimed ? ' · You' : ''}
                  </span>
                  <span className="pp-score-sub">
                    <img
                      src={PAX_PAMIR_CUTOUT_ASSETS.blocks[person.loyalty]}
                      alt=""
                      className="pp-block-sprite is-xs"
                    />
                    {COALITION_NAME[person.loyalty]}
                  </span>
                </div>
                <strong className="pp-vp-badge">{person.vp} VP</strong>
                <RupeePill count={person.rupees} compact />
              </div>
            );
          })}
        </div>

        <div className="pp-top-actions">
          <GameMenu
            theme="burgundy"
            seed={game.seed}
            lan={
              lan.roomId
                ? {
                    roomId: lan.roomId,
                    connected: lan.connected,
                    clientsCount: lan.clientsCount,
                  }
                : null
            }
            infoItems={[
              {
                id: 'turn-info',
                icon: <Sparkles size={14} />,
                label: `${actorPlayer?.name ?? 'Table'} · ${remainingCore} core action${remainingCore === 1 ? '' : 's'} left`,
              },
              {
                id: 'favored-info',
                icon: <Flag size={14} />,
                label: `Favored Suit: ${SUIT_NAME[game.favored]}`,
              },
            ]}
            actions={menuActions}
            onNewGame={handleLeaveOrReset}
            newGameLabel={lan.roomId ? 'Leave Room' : 'New Sitting'}
            onBackHome={onBackHome}
          />
          <button
            type="button"
            className="pp-sr-back"
            data-testid="pp-back"
            onClick={onBackHome}
            tabIndex={-1}
            aria-hidden="true"
          >
            Home
          </button>
        </div>
      </header>

      {inLanGame && myLanSeat == null ? (
        <section className="pp-claim-bar">
          <span>Spectating LAN Room {lan.roomId}. Claim an open seat to play:</span>
          {game.players.map((p, idx) =>
            !p.ai && !lan.seatOwners[String(idx)] ? (
              <button key={p.id} type="button" className="pp-btn is-gold" onClick={() => lan.claimSeat(String(idx))}>
                Sit as {p.name}
              </button>
            ) : null
          )}
        </section>
      ) : null}

      {help ? (
        <ol className="pp-help" data-testid="pp-help">
          {HELP.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ol>
      ) : null}

      {game.over ? (
        <section className="pp-result" data-testid="pp-result">
          <Crown size={22} />
          <div>
            <h2>{game.reason}</h2>
            <p>
              Victor: <strong>{game.winners.map((seat) => game.players[seat]?.name).filter(Boolean).join(', ')}</strong>
            </p>
          </div>
          <button type="button" className="pp-btn is-gold" onClick={handleLeaveOrReset}>
            New Sitting
          </button>
        </section>
      ) : null}

      <div className={showLog ? 'pp-board' : 'pp-board is-no-log'} data-testid="pp-table">
        <main>
          {/* 1. Interactive 19th-Century Woven Cloth Map */}
          <AfghanistanClothMap
            game={game}
            highlightRegions={highlightRegions}
            selectedRegion={buildRegion ?? battleRegion ?? moveFrom ?? handCard?.region ?? null}
            onSelectRegion={handleMapRegionClick}
            highlightBorders={highlightBorders}
            selectedBorder={roadChoice || buildBorder}
            onSelectBorder={handleMapBorderClick}
            className={setupAnim.waveClass('board', 'slide')}
          />

          {/* 2. Official Painted Bazaar Market Board */}
          <div className={`pp-section-head ${setupAnim.waveClass('market', 'slide')}`}>
            <span className="pp-section-label">Bazaar Market</span>
            <span className="pp-fine">
              {game.favored === 'military'
                ? 'Military favored — purchase costs doubled!'
                : 'Click a card to purchase · Rupees paid subsidize cards to the left'}
            </span>
          </div>
          <div
            className={`pp-market-board ${setupAnim.waveClass('market', 'slide')}`}
            style={{ backgroundImage: `url(${PAMIR_ASSETS.marketBoard})` }}
          >
            <div className="pp-market">
              {Array.from({ length: 6 }, (_, col) => {
                const cost = purchaseCost(game, 0, col);
                return (
                  <div key={col} className="pp-column">
                    <span className="pp-price">
                      <img src={PAX_PAMIR_CUTOUT_ASSETS.tokens.rupeeCoin} alt="" className="pp-price-coin" />
                      {cost} {cost === 1 ? 'rupee' : 'rupees'}
                    </span>
                    {([0, 1] as const).map((row) => {
                      const slot = game.market[row]?.[col];
                      const card = slot?.card ?? null;
                      const tainted = Boolean(card && game.tainted.includes(card.id));
                      const affordable = (actorPlayer?.rupees ?? 0) >= purchaseCost(game, row, col);
                      const disabled = !canAct || !coreLeft || !card || tainted || !affordable;
                      const marketSlotIdx = row * 6 + col;
                      const slotStagger = setupAnim.itemStyle('market', marketSlotIdx, 48);
                      return (
                        <div key={row} className={`pp-slot-wrap ${setupAnim.waveClass('market', 'deal')}`} style={slotStagger}>
                          <button
                            type="button"
                            className={`pp-slot${tainted ? ' is-tainted' : ''}${card?.kind === 'dominance' ? ' is-dom-slot' : ''}${card?.kind === 'event' ? ' is-event-slot' : ''}`}
                            style={
                              isCourt(card) ? { ['--ribbon' as string]: COALITION_HEX[card.loyalty] } : undefined
                            }
                            data-testid={`pp-buy-${row}-${col}`}
                            disabled={disabled}
                            onClick={() => act({ type: 'purchase', row, col })}
                          >
                            <MarketBody
                              card={card}
                              rupees={slot?.rupees ?? 0}
                              favoredSuit={game.favored}
                            />
                            {tainted ? <span className="pp-tainted-ribbon">Paid this turn</span> : null}
                          </button>
                          {card ? (
                            <InspectCardButton
                              label={
                                card.kind === 'dominance'
                                  ? 'Inspect Dominance Check'
                                  : card.kind === 'event'
                                    ? `Inspect ${card.name}`
                                    : `Inspect ${card.name ?? REGION_NAME[card.region]}`
                              }
                              onClick={() => setInspectedCard(card)}
                            />
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. Action Dock — Positioned prominently between Market and Courts/Hand */}
          <footer className={`pp-dock ${setupAnim.waveClass('dock', 'slide')}`} data-testid="pp-dock">
            <div className="pp-dock-top">
              <div>
                <p className="pp-dock-prompt" data-testid="pp-prompt">
                  <strong>{actorPlayer ? `${actorPlayer.name}: ` : ''}</strong>
                  {promptLine(game)}
                </p>
                {note ? <p className="pp-note" data-testid="pp-note">{note}</p> : null}
                {aiThinking ? <p className="pp-ai-status" data-testid="pp-ai"><Bot size={14} /> The opponent is deliberating…</p> : null}
              </div>
              {canAct && !game.pending ? (
                <button type="button" className="pp-btn is-end" data-testid="pp-end" onClick={() => act({ type: 'end' })}>
                  End Turn
                </button>
              ) : null}
            </div>

            {canAct && handCard && coreLeft ? (
              <div className="pp-dock-controls">
                <span className="pp-dock-label">
                  Playing <strong>{handCard.name ?? REGION_NAME[handCard.region]}</strong> in {REGION_NAME[handCard.region]}
                  {rulerBribe > 0 ? ` · Bribe ${rulerBribe} ₹ to ruler` : ' · No bribe'}
                </span>
                {handCard.impacts.includes('road') ? (
                  <label className="pp-inline-field">
                    Road Border
                    <select className="pp-select" value={roadChoice} onChange={(event) => setRoadChoice(event.target.value)}>
                      {bordersOf(handCard.region).map((border) => (
                        <option key={border} value={border}>{borderLabel(border)}</option>
                      ))}
                    </select>
                  </label>
                ) : null}
                {handCard.impacts.includes('spy') ? (
                  <label className="pp-inline-field">
                    Place Spy
                    <select className="pp-select" value={spyChoice} onChange={(event) => setSpyChoice(event.target.value)}>
                      <option value={handCard.id}>On this firman</option>
                      {game.players.flatMap((person) =>
                        person.court
                          .filter((card) => card.region === handCard.region)
                          .map((card) => (
                            <option key={card.id} value={card.id}>
                              {person.name} · {card.name ?? SUIT_NAME[card.suit]}
                            </option>
                          ))
                      )}
                    </select>
                  </label>
                ) : null}
                <button
                  type="button"
                  className="pp-btn is-gold"
                  data-testid="pp-play-left"
                  disabled={actorPlayer != null && actorPlayer.rupees < rulerBribe}
                  onClick={() => confirmPlay('left')}
                >
                  ← Play Left
                </button>
                <button
                  type="button"
                  className="pp-btn is-gold"
                  data-testid="pp-play-right"
                  disabled={actorPlayer != null && actorPlayer.rupees < rulerBribe}
                  onClick={() => confirmPlay('right')}
                >
                  Play Right →
                </button>
              </div>
            ) : null}

            {canAct && courtCard && favoredFree(courtCard) && !actorPlayer?.used.includes(courtCard.id) ? (
              <div className="pp-dock-controls">
                <span className="pp-dock-label">
                  <strong>{courtCard.name ?? REGION_NAME[courtCard.region]}</strong>
                  {courtCard.suit === game.favored ? ' (Free Favored Action!)' : ''}
                </span>
                {courtCard.actions.includes('tax') ? (
                  <>
                    <button type="button" className="pp-btn" onClick={() => act({ type: 'tax', cardId: courtCard.id, from: { kind: 'market' } })}>
                      Tax Market
                    </button>
                    {game.players.map((person, seat) => {
                      if (seat === actor) return null;
                      const touched = person.court.some((card) => rulerOf(game, card.region) === actor);
                      if (!touched) return null;
                      return (
                        <button
                          key={person.id}
                          type="button"
                          className="pp-btn"
                          onClick={() => act({ type: 'tax', cardId: courtCard.id, from: { kind: 'player', seat } })}
                        >
                          Tax {person.name}
                        </button>
                      );
                    })}
                  </>
                ) : null}

                {courtCard.actions.includes('gift') ? (
                  <button
                    type="button"
                    className="pp-btn"
                    title="Paid onto rightmost Market cards (official 2E rules)"
                    disabled={actorPlayer != null && (actorPlayer.gifts >= 3 || actorPlayer.rupees < (GIFT_COST[actorPlayer.gifts] ?? 6))}
                    onClick={() => act({ type: 'gift', cardId: courtCard.id })}
                  >
                    Gift · {GIFT_COST[actorPlayer?.gifts ?? 0] ?? 6} ₹ (to Market)
                  </button>
                ) : null}

                {courtCard.actions.includes('build') && actor != null ? (
                  <>
                    {REGIONS.filter((region) => rulerOf(game, region) === actor).map((region) => (
                      <button
                        key={region}
                        type="button"
                        className={buildRegion === region ? 'pp-btn is-gold' : 'pp-btn'}
                        onClick={() => setBuildRegion(region)}
                      >
                        Build in {REGION_NAME[region]}
                      </button>
                    ))}
                    {buildRegion ? (
                      <>
                        {[1, 2, 3].map((amount) => (
                          <button
                            key={amount}
                            type="button"
                            className={buildArmies === amount ? 'pp-btn is-gold' : 'pp-btn'}
                            onClick={() => setBuildArmies(amount)}
                          >
                            {amount} arm{amount === 1 ? 'y' : 'ies'}
                          </button>
                        ))}
                        <select className="pp-select" value={buildBorder} onChange={(event) => setBuildBorder(event.target.value)}>
                          <option value="">No road</option>
                          {bordersOf(buildRegion).map((border) => (
                            <option key={border} value={border}>{borderLabel(border)}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="pp-btn is-gold"
                          title="2 ₹ per piece placed onto rightmost Market cards (official 2E rules)"
                          onClick={() => {
                            const pieces = buildArmies + (buildBorder ? 1 : 0);
                            if (pieces > 3) {
                              tell('Build one, two, or three pieces.');
                              return;
                            }
                            act({
                              type: 'build',
                              cardId: courtCard.id,
                              region: buildRegion,
                              armies: buildArmies,
                              border: buildBorder || undefined,
                            });
                          }}
                        >
                          Place Pieces · {(buildArmies + (buildBorder ? 1 : 0)) * 2} ₹ (to Market)
                        </button>
                      </>
                    ) : (
                      <span className="pp-fine">
                        {REGIONS.some((r) => rulerOf(game, r) === actor)
                          ? 'Choose a ruled region above (2 ₹ per piece, paid to Market).'
                          : 'Rule a region before building there.'}
                      </span>
                    )}
                  </>
                ) : null}

                {courtCard.actions.includes('battle') && actorPlayer ? (() => {
                  const battleRegions = REGIONS.filter(
                    (region) =>
                      game.armies[region][actorPlayer.loyalty] + tribesIn(game, region, actorPlayer.id) > 0
                  );
                  const spySites = game.players.flatMap((person, owner) =>
                    person.court.flatMap((card, index) => {
                      const mine = card.spies.filter((spy) => spy.seat === actor).length;
                      if (!mine) return [];
                      return [{ person, owner, card, index }];
                    })
                  );
                  const regionEnemyArmies = battleRegion
                    ? COALITIONS.filter(
                        (coalition) => coalition !== actorPlayer.loyalty && game.armies[battleRegion][coalition] > 0
                      )
                    : [];
                  const regionEnemyTribes = battleRegion
                    ? game.players
                        .map((person, seat) => ({ person, seat, tribes: game.tribes[battleRegion][seat] ?? 0 }))
                        .filter((entry) => entry.person.loyalty !== actorPlayer.loyalty && entry.tribes > 0)
                    : [];
                  const cardEnemySpies =
                    battleOwner != null && battleIndex != null
                      ? (game.players[battleOwner]?.court[battleIndex]?.spies ?? [])
                          .map((spy, spyIndex) => ({ spy, spyIndex }))
                          .filter((entry) => entry.spy.seat !== actor)
                      : [];

                  return (
                    <>
                      {battleRegions.map((region) => (
                        <button
                          key={region}
                          type="button"
                          className={battleRegion === region ? 'pp-btn is-gold' : 'pp-btn'}
                          onClick={() => {
                            setBattleRegion(region);
                            setBattleOwner(null);
                            setBattleIndex(null);
                            setPicks([]);
                          }}
                        >
                          <Swords size={13} /> Battle in {REGION_NAME[region]}
                        </button>
                      ))}
                      {spySites.map(({ person, owner, card, index }) => {
                        const selected = battleOwner === owner && battleIndex === index;
                        return (
                          <button
                            key={`${owner}-${card.id}`}
                            type="button"
                            className={selected ? 'pp-btn is-gold' : 'pp-btn'}
                            onClick={() => {
                              setBattleOwner(owner);
                              setBattleIndex(index);
                              setBattleRegion(null);
                              setPicks([]);
                            }}
                          >
                            Spy Battle on {person.name}’s {card.name ?? REGION_NAME[card.region]}
                          </button>
                        );
                      })}
                      {battleRegions.length === 0 && spySites.length === 0 ? (
                        <span className="pp-fine">No armies, tribes, or spies on the board to battle with.</span>
                      ) : null}
                      {regionEnemyArmies.map((coalition) => (
                        <button
                          key={coalition}
                          type="button"
                          className="pp-btn"
                          onClick={() =>
                            addPick({ kind: 'army', region: battleRegion!, coalition }, game.armies[battleRegion!][coalition], battleCap)
                          }
                        >
                          Remove {COALITION_NAME[coalition]} Army
                        </button>
                      ))}
                      {regionEnemyTribes.map(({ person, seat, tribes }) => (
                        <button
                          key={person.id}
                          type="button"
                          className="pp-btn"
                          onClick={() => addPick({ kind: 'tribe', seat, region: battleRegion! }, tribes, battleCap)}
                        >
                          Remove {person.name}’s Tribe
                        </button>
                      ))}
                      {battleRegion && regionEnemyArmies.length === 0 && regionEnemyTribes.length === 0 ? (
                        <span className="pp-fine">No opposing armies or tribes in {REGION_NAME[battleRegion]}.</span>
                      ) : null}
                      {cardEnemySpies.map(({ spy, spyIndex }) => (
                        <button
                          key={`${spy.seat}-${spyIndex}`}
                          type="button"
                          className="pp-btn"
                          onClick={() =>
                            addPick({ kind: 'spy', owner: battleOwner!, index: battleIndex!, spy: spyIndex }, 1, battleCap)
                          }
                        >
                          Remove {game.players[spy.seat]?.name}’s Spy
                        </button>
                      ))}
                      {battleOwner != null && battleIndex != null && cardEnemySpies.length === 0 ? (
                        <span className="pp-fine">No opposing spies on this firman.</span>
                      ) : null}
                      {picks.length > 0 ? (
                        <button
                          type="button"
                          className="pp-btn is-gold"
                          onClick={() => {
                            const ordered = [...picks].sort((left, right) =>
                              left.kind === 'spy' && right.kind === 'spy' ? right.spy - left.spy : 0
                            );
                            if (battleRegion) {
                              act({ type: 'battle', cardId: courtCard.id, site: { kind: 'region', region: battleRegion }, picks: ordered });
                            } else if (battleOwner != null && battleIndex != null) {
                              act({
                                type: 'battle',
                                cardId: courtCard.id,
                                site: { kind: 'card', owner: battleOwner, index: battleIndex },
                                picks: ordered,
                              });
                            }
                          }}
                        >
                          Resolve Battle · {picks.length}/{battleCap}
                        </button>
                      ) : null}
                    </>
                  );
                })() : null}

                {courtCard.actions.includes('move') && actorPlayer && actor != null ? (
                  <>
                    {REGIONS.filter((region) => game.armies[region][actorPlayer.loyalty] > 0).map((region) => (
                      <button
                        key={region}
                        type="button"
                        className={moveFrom === region ? 'pp-btn is-gold' : 'pp-btn'}
                        onClick={() => {
                          setMoveFrom(region);
                          setMoveTo(null);
                        }}
                      >
                        March from {REGION_NAME[region]}
                      </button>
                    ))}
                    {moveTargets.map((region) => (
                      <button
                        key={region}
                        type="button"
                        className={moveTo === region ? 'pp-btn is-gold' : 'pp-btn'}
                        onClick={() => setMoveTo(region)}
                      >
                        To {REGION_NAME[region]}
                      </button>
                    ))}
                    {moveFrom && moveTo ? (
                      <button
                        type="button"
                        className="pp-btn is-gold"
                        onClick={() => act({ type: 'move', cardId: courtCard.id, steps: [{ kind: 'army', from: moveFrom, to: moveTo }] })}
                      >
                        March Army
                      </button>
                    ) : null}
                    {game.players.flatMap((person, owner) =>
                      person.court.flatMap((card, index) => {
                        if (!card.spies.some((spy) => spy.seat === actor)) return [];
                        return [
                          <span key={`${owner}-${index}`} className="pp-row">
                            <span className="pp-fine">
                              Spy on {person.name}’s {card.name ?? REGION_NAME[card.region]}
                            </span>
                            <button
                              type="button"
                              className="pp-btn"
                              onClick={() => act({ type: 'move', cardId: courtCard.id, steps: [{ kind: 'spy', owner, index, dir: -1 }] })}
                            >
                              ← Prev
                            </button>
                            <button
                              type="button"
                              className="pp-btn"
                              onClick={() => act({ type: 'move', cardId: courtCard.id, steps: [{ kind: 'spy', owner, index, dir: 1 }] })}
                            >
                              Next →
                            </button>
                          </span>,
                        ];
                      })
                    )}
                  </>
                ) : null}

                {courtCard.actions.includes('betray') && actor != null ? (() => {
                  const betrayTargets = game.players.flatMap((person, owner) =>
                    person.court.flatMap((card, index) => {
                      if (!card.spies.some((spy) => spy.seat === actor)) return [];
                      return [{ person, owner, card, index }];
                    })
                  );
                  if (betrayTargets.length === 0) {
                    return <span className="pp-fine">Place a spy on a firman first to betray it (2 ₹, paid to Market).</span>;
                  }
                  return (
                    <>
                      {betrayTargets.map(({ person, owner, card, index }) => (
                        <span key={card.id} className="pp-row">
                          <button
                            type="button"
                            className="pp-btn"
                            title="2 ₹ paid onto rightmost Market cards (official 2E rules)"
                            disabled={(actorPlayer?.rupees ?? 0) < 2}
                            onClick={() => act({ type: 'betray', cardId: courtCard.id, owner, index, takePrize: false })}
                          >
                            Betray {person.name}’s {card.name ?? REGION_NAME[card.region]} · 2 ₹
                          </button>
                          {card.prize ? (
                            <button
                              type="button"
                              className="pp-btn is-gold"
                              title="2 ₹ paid onto rightmost Market cards (official 2E rules)"
                              disabled={(actorPlayer?.rupees ?? 0) < 2}
                              onClick={() => act({ type: 'betray', cardId: courtCard.id, owner, index, takePrize: true })}
                            >
                              Betray &amp; Claim Prize · 2 ₹
                            </button>
                          ) : null}
                        </span>
                      ))}
                    </>
                  );
                })() : null}
              </div>
            ) : null}
          </footer>

          {/* 4. Personal Hand — Tactile Fanned Card Tray */}
          {!curtain && viewPerson ? (
            (() => {
              const limit = handLimit(viewPerson);
              const handCount = viewPerson.hand.length;
              const overLimit = handCount > limit;
              const isViewerActor = canAct && viewer === actor;
              const discardingHand = isViewerActor && game.pending?.pile === 'hand';
              const cardBribeOf = (card: CourtCard) => {
                const cardRuler = rulerOf(game, card.region);
                return cardRuler != null && cardRuler !== viewPerson.id
                  ? tribesIn(game, card.region, cardRuler)
                  : 0;
              };
              const isCardPlayable = (card: CourtCard) =>
                discardingHand || (isViewerActor && coreLeft && viewPerson.rupees >= cardBribeOf(card));

              return (
                <section
                  className={`pp-hand-section${discardingHand ? ' is-discard-mode' : ''}${isViewerActor ? ' is-my-turn' : ''}`}
                  style={{ ['--seat-hex' as string]: COALITION_HEX[viewPerson.loyalty] }}
                >
                  <div className="pp-hand-head">
                    <div className="pp-hand-title-group">
                      <img src={seatCylinderSrc(viewPerson.id)} alt="" className="pp-cylinder-sprite is-md" />
                      <span className="pp-section-label">{viewPerson.name}’s Hand</span>
                      <span
                        className={`pp-hand-limit-pill${overLimit ? ' is-over' : ''}`}
                        title={`Hand limit: 2 base + ${stars(viewPerson, 'intelligence')} Intelligence stars`}
                      >
                        {handCount}/{limit}
                        {overLimit ? ` (+${handCount - limit})` : ''}
                      </span>
                      {discardingHand ? (
                        <span className="pp-hand-action-pill is-warn">
                          Discard {handCount - limit} to limit
                        </span>
                      ) : game.over ? (
                        <span className="pp-hand-action-pill is-quiet">Sitting concluded</span>
                      ) : isViewerActor && coreLeft ? (
                        <span className="pp-hand-action-pill is-ready">
                          {remainingCore} core action{remainingCore === 1 ? '' : 's'} left
                        </span>
                      ) : isViewerActor ? (
                        <span className="pp-hand-action-pill is-quiet">Core actions spent</span>
                      ) : (
                        <span className="pp-hand-action-pill is-quiet">
                          Waiting for {actorPlayer?.name ?? 'opponent'}
                        </span>
                      )}
                    </div>
                    <span className="pp-hand-hint">
                      {discardingHand
                        ? 'Click a firman below to discard down to your hand limit'
                        : selectedHand && isViewerActor && coreLeft
                          ? 'Use Play Left / Play Right in the Action Dock above · Click card again to deselect'
                          : 'Hover to read · Click a playable firman to place it left or right into your court'}
                    </span>
                  </div>

                  <CardHandFan
                    items={viewPerson.hand}
                    getKey={(card) => card.id}
                    className="pp-hand"
                    testId="pp-hand"
                    ariaLabel={`${viewPerson.name}'s hand`}
                    mobileLayout="scroll"
                    isSelected={(card) => selectedHand === card.id}
                    isPlayable={isCardPlayable}
                    isDim={(card) => !isCardPlayable(card)}
                    getSlotClassName={() => (discardingHand ? 'is-discarding' : undefined)}
                    empty={
                      <div className="pp-hand-empty">
                        <img src={PAMIR_ASSETS.cardBack} alt="" className="pp-hand-empty-art" />
                        <div>
                          <strong>Empty Hand</strong>
                          <p className="pp-fine">
                            Purchase a court card from the Bazaar Market above to gather firmans into your hand.
                          </p>
                        </div>
                      </div>
                    }
                    renderItem={(card, index) => {
                      const cardRuler = rulerOf(game, card.region);
                      const cardBribe = cardBribeOf(card);
                      const canAfford = viewPerson.rupees >= cardBribe;
                      const isSelected = selectedHand === card.id;

                      return (
                        <div className="pp-firman-wrap">
                          <button
                            type="button"
                            aria-pressed={isSelected}
                            className={`pp-firman pp-hand-btn${isSelected ? ' is-selected' : ''}`}
                            style={{ ['--ribbon' as string]: COALITION_HEX[card.loyalty] }}
                            onClick={() => {
                              if (discardingHand) {
                                act({ type: 'discard', pile: 'hand', index });
                                return;
                              }
                              if (selectedHand === card.id) {
                                setSelectedHand(null);
                                return;
                              }
                              setSelectedHand(card.id);
                              setSelectedCourt(null);
                              setRoadChoice(bordersOf(card.region)[0] ?? '');
                              setSpyChoice(card.id);
                            }}
                          >
                            <CourtCardVisual
                              card={card}
                              favored={card.suit === game.favored}
                              playerNames={playerNames}
                            />
                            {discardingHand ? (
                              <span className="pp-discard-ribbon">Click to Discard</span>
                            ) : cardBribe > 0 ? (
                              <span
                                className={`pp-hand-bribe-ribbon${canAfford ? '' : ' is-unaffordable'}`}
                                title={`Must pay ${cardBribe} rupee${cardBribe === 1 ? '' : 's'} to ${game.players[cardRuler!]?.name ?? 'ruler'} of ${REGION_NAME[card.region]}`}
                              >
                                {canAfford ? `Bribe ${cardBribe} ₹` : `Need ${cardBribe} ₹ bribe`}
                              </span>
                            ) : null}
                          </button>
                          <InspectCardButton
                            label={`Inspect ${card.name ?? REGION_NAME[card.region]}`}
                            onClick={() => setInspectedCard(card)}
                          />
                        </div>
                      );
                    }}
                  />
                </section>
              );
            })()
          ) : null}

          {/* 5. All Player Courts */}
          <div className={`pp-section-head ${setupAnim.waveClass('courts', 'slide')}`}>
            <span className="pp-section-label">Courts of the Realm</span>
            <span className="pp-fine">Select any of your court cards to trigger Tax, Gift, Build, Move, Battle, or Betray</span>
          </div>
          <div className={`pp-courts ${setupAnim.waveClass('courts', 'slide')}`}>
            {game.players.map((person, seat) => {
              const discarding = canAct && game.pending?.pile === 'court' && seat === actor;
              const isActiveSeat = seat === actor;
              return (
                <section
                  key={person.id}
                  className={`pp-court-panel${isActiveSeat ? ' is-active-seat' : ''} ${setupAnim.waveClass('courts', 'drop')}`}
                  style={{
                    ['--seat-hex' as string]: COALITION_HEX[person.loyalty],
                    ...setupAnim.itemStyle('courts', seat, 80),
                  }}
                >
                  <div className="pp-court-header">
                    <div className="pp-court-identity">
                      <img src={seatCylinderSrc(seat)} alt="" className="pp-cylinder-sprite is-md" />
                      <strong>{person.name}</strong>
                      <span className="pp-loyalty-tag" style={{ borderColor: COALITION_HEX[person.loyalty] }}>
                        <img
                          src={PAX_PAMIR_CUTOUT_ASSETS.blocks[person.loyalty]}
                          alt=""
                          className="pp-block-sprite is-xs"
                        />
                        {COALITION_NAME[person.loyalty]}
                      </span>
                      <RupeePill count={person.rupees} compact />
                    </div>
                    <div className="pp-court-stats">
                      <span>Court <strong>{person.court.length}/{courtLimit(person)}</strong></span>
                      <span>Hand <strong>{person.hand.length}/{handLimit(person)}</strong></span>
                      <span className="pp-stat-with-sprite">
                        <img src={seatCylinderSrc(seat)} alt="" className="pp-cylinder-sprite" />
                        Cylinders <strong>{person.supply}/10</strong>
                      </span>
                      <span>Gifts <strong>{person.gifts}/3</strong></span>
                      <span className="pp-suit-stars" title="Political / Intelligence / Military stars">
                        <em style={{ color: SUIT_HEX.political }}>♛{stars(person, 'political')}</em>
                        <em style={{ color: SUIT_HEX.intelligence }}>◉{stars(person, 'intelligence')}</em>
                        <em style={{ color: SUIT_HEX.military }}>⚔{stars(person, 'military')}</em>
                      </span>
                      {person.prizes.length ? (
                        <span className="pp-prize-pill">
                          <Shield size={11} /> {person.prizes.length} prize{person.prizes.length === 1 ? '' : 's'}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="pp-court-row">
                    {person.court.length === 0 ? <span className="pp-fine">No firmans in court yet.</span> : null}
                    {person.court.map((card, index) => {
                      const isUsed = person.used.includes(card.id);
                      return (
                        <div key={card.id} className="pp-firman-wrap is-court-wrap">
                          <button
                            type="button"
                            className={selectedCourt === card.id ? 'pp-firman is-selected' : 'pp-firman'}
                            style={{ ['--ribbon' as string]: COALITION_HEX[card.loyalty] }}
                            onClick={() => {
                              if (discarding) {
                                act({ type: 'discard', pile: 'court', index });
                                return;
                              }
                              if (!canAct || seat !== actor) {
                                setInspectedCard(card);
                                return;
                              }
                              setSelectedCourt(card.id);
                              setSelectedHand(null);
                              setPicks([]);
                              setBattleRegion(null);
                              setBattleOwner(null);
                              setBattleIndex(null);
                            }}
                          >
                            <CourtCardVisual
                              card={card}
                              favored={card.suit === game.favored}
                              used={isUsed}
                              playerNames={playerNames}
                            />
                            {discarding ? <span className="pp-discard-ribbon">Click to Discard</span> : null}
                          </button>
                          <InspectCardButton
                            label={`Inspect ${card.name ?? REGION_NAME[card.region]}`}
                            onClick={() => setInspectedCard(card)}
                          />
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </main>

        {showLog ? (
          <aside
            className={`pp-panel pp-chronicle ${setupAnim.waveClass('dock', 'slide')}`}
            style={setupAnim.itemStyle('dock', 1, 90)}
          >
            <div className="pp-chronicle-head">
              <span className="pp-section-label" style={{ margin: 0 }}>Court Chronicle</span>
              <button type="button" className="pp-icon-btn" onClick={() => setShowLog(false)} title="Hide chronicle">
                <X size={14} />
              </button>
            </div>
            <ol className="pp-log" data-testid="pp-log">
              {game.log.map((line, index) => (
                <li key={`${index}-${line}`}>{line}</li>
              ))}
            </ol>
          </aside>
        ) : null}
      </div>

      {curtain && actorPlayer ? (
        <div className="pp-curtain">
          <section className="pp-curtain-card pp-panel" data-testid="pp-curtain">
            <img src={PAMIR_ASSETS.cardBack} alt="" className="pp-curtain-art" />
            <p className="pp-kicker">Pass the Seat</p>
            <h2>{actorPlayer.name} to Move</h2>
            <p className="pp-lead">Private hand stays concealed until this seat sits down.</p>
            <button type="button" className="pp-btn is-gold is-large" data-testid="pp-ready" onClick={() => setSeen(actorPlayer.id)}>
              <Eye size={16} /> Sit Down
            </button>
          </section>
        </div>
      ) : null}

      {(() => {
        ppHotkeyRef.current = (e: KeyboardEvent) => {
          if (isTypingInInput(e)) return;
          if (e.ctrlKey || e.metaKey || e.altKey) return;
          if (setupAnim.isAnimating || clashEvent || showHotkeys) return;
          if (e.key === 'Escape') {
            if (inspectedCard) setInspectedCard(null);
            else if (showRefs) setShowRefs(false);
            else if (help) setHelp(false);
            else if (selectedHand) setSelectedHand(null);
            else if (selectedCourt) setSelectedCourt(null);
            return;
          }
          const k = e.key.toLowerCase();
          if (e.key === '?' || k === '/') {
            e.preventDefault();
            setShowHotkeys(true);
            return;
          }
          if (k === 'c') {
            e.preventDefault();
            toggleCutscenes();
            return;
          }
          if (k === 'l') {
            e.preventDefault();
            setShowLog((v) => !v);
            return;
          }
          if (k === 'g') {
            e.preventDefault();
            setShowRefs((v) => !v);
            return;
          }
          if (k === 'r') {
            e.preventDefault();
            setHelp((v) => !v);
            return;
          }
          if (k === 'e' && canAct && !game.pending && !inspectedCard && !showRefs) {
            e.preventDefault();
            act({ type: 'end' });
          }
        };
        return null;
      })()}

      {/* NON-BLOCKING AI ACTION SPOTLIGHT TOAST */}
      {aiToast && !clashEvent ? (
        <div className="pp-ai-toast" role="status" aria-live="polite" data-testid="pp-ai-toast">
          <Bot size={15} />
          <span>{aiToast.text}</span>
        </div>
      ) : null}

      {/* DOMINANCE CHECK / BATTLE CUTSCENE POP-UP */}
      {clashEvent && cutscenesEnabled && (
        <CombatCutsceneModal
          kicker={
            clashEvent.kind === 'dominance'
              ? 'PAX PAMIR · DOMINANCE CHECK'
              : 'PAX PAMIR · GREAT GAME BATTLE'
          }
          title={clashEvent.title}
          subtitle={clashEvent.subtitle}
          accentColor="#d97706"
          peekBoard={clashPeek}
          onTogglePeek={() => setClashPeek((v) => !v)}
          onDisableCutscenes={() => setCutscenesEnabled(false)}
          onClose={() => {
            setClashEvent(null);
            setClashPeek(false);
          }}
          continueLabel={game.over ? 'View Final Verdict' : 'Continue'}
          leftSide={{
            roleLabel: clashEvent.leftRole,
            name: clashEvent.leftName,
            sublabel: clashEvent.leftSub,
            imageUrl: clashEvent.leftImg,
            imageFit: 'contain',
            badgeText: clashEvent.leftBadge,
          }}
          rightSide={{
            roleLabel: clashEvent.rightRole,
            name: clashEvent.rightName,
            sublabel: clashEvent.rightSub,
            imageUrl: clashEvent.rightImg,
            imageFit: 'contain',
            badgeText: clashEvent.rightBadge,
          }}
          centerBadge={{
            primary: clashEvent.centerPrimary,
            secondary: clashEvent.centerSecondary,
            tone: clashEvent.kind === 'dominance' ? 'gold' : 'danger',
          }}
        >
          {clashEvent.kind === 'dominance' && clashEvent.dominance ? (
            <div className="pp-dom-breakdown">
              <div className="pp-dom-blocks">
                {COALITIONS.map((c) => {
                  const blocks = clashEvent.dominance!.coalitionBlocks[c];
                  const isDom = clashEvent.dominance!.dominantCoalition === c;
                  return (
                    <span
                      key={c}
                      className={`pp-dom-coalition-chip${isDom ? ' is-dominant' : ''}`}
                      style={{ borderColor: COALITION_HEX[c] }}
                    >
                      <img src={PAX_PAMIR_CUTOUT_ASSETS.blocks[c]} alt="" className="pp-block-sprite" />
                      <span>{COALITION_NAME[c]}</span>
                      <strong>{blocks}</strong>
                    </span>
                  );
                })}
              </div>
              <div className="pp-dom-awards">
                {clashEvent.dominance.awards.map((award) => {
                  const p = game.players[award.seat];
                  return (
                    <div key={award.seat} className={`pp-dom-award-row${award.vpDelta > 0 ? ' is-scored' : ''}`}>
                      <span className="pp-dom-award-player">
                        <img src={seatCylinderSrc(award.seat)} alt="" className="pp-cylinder-sprite" />
                        <strong>{award.name}</strong>
                        {p ? (
                          <span className="pp-dom-award-coalition">
                            ({COALITION_NAME[p.loyalty]} · {clashEvent.dominance!.successful ? `${award.basis} Inf` : `${award.basis} Cyl`})
                          </span>
                        ) : null}
                      </span>
                      <span className="pp-dom-award-vp">
                        <em className={award.vpDelta > 0 ? 'is-gain' : ''}>
                          {award.vpDelta > 0 ? `+${award.vpDelta} VP` : '+0 VP'}
                        </em>
                        <strong>{award.vpAfter} VP</strong>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </CombatCutsceneModal>
      )}

      {showHotkeys && (
        <HotkeysGuideModal
          title="Pax Pamir (2E) — Keyboard Hotkeys"
          subtitle="Manage the Chronicle, Reference Sheets, End Turn, and Dominance/Battle Cutscenes."
          accentColor="#d97706"
          shortcuts={PAMIR_HOTKEYS}
          onClose={() => setShowHotkeys(false)}
        />
      )}

      {refModal}
      {inspectModal}
    </div>
  );
}
