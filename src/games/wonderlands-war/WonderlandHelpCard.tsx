import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Compass,
  Crown,
  Flame,
  Hammer,
  MapPin,
  ScrollText,
  Shield,
  Sparkles,
  Swords,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  ALLY_CARD_ART,
  FACTION_BOARD_ART,
  FACTION_CARD_ART,
  FACTION_FIG_ART,
  FORGE_CHIP_ART,
  MADNESS_CHIP_ART,
  POISON_CHIP_ART,
  QUEST_BACK_ART,
  REGION_ART,
  SHIELD_ART,
  STARTING_BATTLE_ART,
  WONDER_ART,
  WONDER_FIG_ART,
  allyChipArt,
  chipArt,
  factionChipArt,
} from './assets';
import {
  ALLY_NAME,
  ALLY_RULE,
  ALLY_STRENGTH,
  ALLY_TYPES,
  FACTION_COLOR,
  FACTION_NAME,
  FACTION_RULE,
  FORGE_SPACES,
  REGION_NAME,
  REGION_ORDER,
  UNLOCKS,
  WONDERS,
  questById,
  wonderById,
} from './data';
import { useIsTouch } from '../../hub/useViewport';
import { breakdown, unitsInRegion } from './engine';
import type { AllyType, Chip, FactionId, RegionId, Tier, WonderState } from './types';

export type GuideTab = 'tea' | 'war' | 'madness';

export type HelpTarget =
  | { kind: 'faction'; faction: FactionId; playerSeat?: number }
  | { kind: 'chip'; chip: Chip; ownerFaction?: FactionId }
  | { kind: 'ally'; ally: AllyType; tier?: Tier }
  | { kind: 'wonder'; wonderId: string }
  | { kind: 'region'; region: RegionId }
  | { kind: 'quest'; questId: string; featDone?: boolean }
  | { kind: 'guide'; tab?: GuideTab };

type ModalTab = 'inspect' | 'leaders' | 'chips' | 'tea' | 'war' | 'madness';

const FACTIONS: FactionId[] = ['alice', 'hatter', 'queen', 'jabberwock', 'cheshire'];

export const FACTION_TAG: Record<FactionId, string> = {
  alice: 'Counter-Clockwise Walk',
  hatter: 'Refill & Free Tea Cup',
  queen: 'Split Supporter Drops',
  jabberwock: 'Poison Tea Cups',
  cheshire: 'Pass Madness Shards',
};

const REGION_LORE: Record<RegionId, string> = {
  'red-keep': 'Seat of the Red Queen. Holding the Keep yields strong battle spoils and brass forge opportunities.',
  tulgey: 'Shadowed forest paths where quiet cups and sly Wonderlandians tip closely fought battles.',
  meadow: 'Blooming battleground — stays quiet when fewer than 5 leaders sit at the Tea Party.',
  pool: 'Flooded shores of Wonderland. A prime battleground for claiming castles and quest victories.',
  witzend: 'Borderland of riddles connecting the Pool of Tears back to the Red Keep.',
};

export interface WonderlandHelpCardProps {
  target: HelpTarget | null;
  game: WonderState | null;
  onClose: () => void;
  onSelectTarget: (target: HelpTarget) => void;
  onOpenReference: (galleryId?: string) => void;
}

export const WonderlandHelpCard: React.FC<WonderlandHelpCardProps> = ({
  target,
  game,
  onClose,
  onSelectTarget,
  onOpenReference,
}) => {
  const [tab, setTab] = useState<ModalTab>('tea');
  const isTouch = useIsTouch();

  useEffect(() => {
    if (!target) return;
    if (target.kind === 'guide') {
      setTab(target.tab ?? 'tea');
    } else {
      setTab('inspect');
    }
  }, [target]);

  useEffect(() => {
    if (!target) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target, onClose]);

  if (!target) return null;

  const hasInspectTarget = target.kind !== 'guide';

  const headerTitle = (() => {
    if (tab === 'leaders') return 'Asymmetric Faction Leaders';
    if (tab === 'chips') return 'War Bag Chips, Allies & Wonderlandians';
    if (tab === 'tea') return 'Quick Guide — Tea Party Phase';
    if (tab === 'war') return 'Quick Guide — War & Bag Draw';
    if (tab === 'madness') return 'Quick Guide — Madness, Forging & Scoring';
    switch (target.kind) {
      case 'faction':
        return `${FACTION_NAME[target.faction]} — Leader Reference`;
      case 'chip':
        return `${target.chip.name} — War Bag Chip`;
      case 'ally':
        return `${ALLY_NAME[target.ally]} — Ally Chip (Set A)`;
      case 'wonder':
        return `${wonderById(target.wonderId)?.name ?? 'Wonderlandian'} — Wonder Card`;
      case 'region':
        return `${REGION_NAME[target.region]} — Battle Region`;
      case 'quest':
        return `${questById(target.questId)?.title ?? 'Quest'} — Quest Card`;
      default:
        return "Wonderland's War — Storybook Guide";
    }
  })();

  const headerSubtitle = (() => {
    if (tab === 'leaders') return 'Compare all 5 asymmetric leaders, movement directions, and table unlocks';
    if (tab === 'chips') return 'Ally Set A strengths & triggers, Madness, Poison, Forge chips, and Wonderlandians';
    if (tab === 'tea') return 'Walk the Mad Tea Party table, draft 4 cards, and deploy forces before War erupts';
    if (tab === 'war') return 'Wager, draw chips from your bag push-your-luck style, and trigger Forge rings';
    if (tab === 'madness') return 'Avoid busting at 4 Madness pips, purge shards, and score Castles & Quests';
    switch (target.kind) {
      case 'faction':
        return FACTION_TAG[target.faction];
      case 'chip':
        return target.chip.kind === 'madness'
          ? `Madness Chip · Adds ${target.chip.madness ?? 1} Madness pip${(target.chip.madness ?? 1) > 1 ? 's' : ''}`
          : target.chip.kind === 'poison'
            ? 'Jabberwock Poison Chip · Hazard in your War Bag'
            : `Battle Strength +${target.chip.strength}`;
      case 'ally':
        return `Weak +${ALLY_STRENGTH[target.ally].weak} / Strong +${ALLY_STRENGTH[target.ally].strong} Battle Strength`;
      case 'wonder': {
        const w = wonderById(target.wonderId);
        return w?.kind === 'figure'
          ? `Wonderlandian Standee · +${w.strength} Starting Strength in Region`
          : `Wonderlandian Chips · Adds 2 chips of Strength ${w?.strength ?? 1}`;
      }
      case 'region':
        return 'Wonderland Battleground · Round I–III Spoils & Force Breakdown';
      case 'quest':
        return target.featDone ? 'Feat Completed (+3 VP) · Secret Objective (+3 VP)' : 'Secret Quest Card · Up to 9 VP';
      default:
        return 'Storybook Reference';
    }
  })();

  return (
    <div
      className="ww-modal-backdrop ww-help-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={headerTitle}
    >
      <div className="ww-modal-card ww-help-modal" onClick={(e) => e.stopPropagation()}>
        <header className="ww-modal-head ww-help-head">
          <div className="ww-help-head-copy">
            <span className="ww-kicker">Storybook Reference</span>
            <h3>{headerTitle}</h3>
            <p>{headerSubtitle}</p>
          </div>
          <div className="ww-modal-head-actions">
            <button
              type="button"
              className="ww-btn ww-btn-sm"
              onClick={() => {
                const gal =
                  target.kind === 'faction'
                    ? `faction-${target.faction}`
                    : target.kind === 'ally'
                      ? `ally-${target.ally}`
                      : tab === 'tea'
                        ? 'turn-tea'
                        : tab === 'war'
                          ? 'turn-war'
                          : 'ally-a';
                onClose();
                onOpenReference(gal);
              }}
            >
              <ZoomIn size={14} /> Official Sheets
            </button>
            <button type="button" className="ww-modal-close" onClick={onClose} aria-label="Close help card">
              <X size={18} />
            </button>
          </div>
        </header>

        <nav className="ww-help-tabs" aria-label="Help card sections">
          {hasInspectTarget ? (
            <button
              type="button"
              className={`ww-help-tab ${tab === 'inspect' ? 'is-on' : ''}`}
              onClick={() => setTab('inspect')}
            >
              <Sparkles size={13} /> Inspected
            </button>
          ) : null}
          <button
            type="button"
            className={`ww-help-tab ${tab === 'tea' ? 'is-on' : ''}`}
            onClick={() => setTab('tea')}
          >
            <Compass size={13} /> Tea Party
          </button>
          <button
            type="button"
            className={`ww-help-tab ${tab === 'war' ? 'is-on' : ''}`}
            onClick={() => setTab('war')}
          >
            <Swords size={13} /> War &amp; Bag Draw
          </button>
          <button
            type="button"
            className={`ww-help-tab ${tab === 'madness' ? 'is-on' : ''}`}
            onClick={() => setTab('madness')}
          >
            <Flame size={13} /> Madness &amp; Scoring
          </button>
          <button
            type="button"
            className={`ww-help-tab ${tab === 'leaders' ? 'is-on' : ''}`}
            onClick={() => setTab('leaders')}
          >
            <Crown size={13} /> Leaders
          </button>
          <button
            type="button"
            className={`ww-help-tab ${tab === 'chips' ? 'is-on' : ''}`}
            onClick={() => setTab('chips')}
          >
            <BookOpen size={13} /> Chips &amp; Allies
          </button>
        </nav>

        <div className="ww-help-body">
          {tab === 'inspect' && target.kind === 'faction' ? (
            <FactionInspectView
              faction={target.faction}
              playerSeat={target.playerSeat}
              game={game}
              onSelectFaction={(fid) => onSelectTarget({ kind: 'faction', faction: fid })}
              onOpenBoard={() => {
                onClose();
                onOpenReference(`faction-${target.faction}`);
              }}
            />
          ) : null}

          {tab === 'inspect' && (target.kind === 'chip' || target.kind === 'ally') ? (
            <ChipInspectView target={target} game={game} onSelectTarget={onSelectTarget} />
          ) : null}

          {tab === 'inspect' && target.kind === 'wonder' ? (
            <WonderInspectView wonderId={target.wonderId} onSelectTarget={onSelectTarget} />
          ) : null}

          {tab === 'inspect' && target.kind === 'region' ? (
            <RegionInspectView
              region={target.region}
              game={game}
              onSelectRegion={(r) => onSelectTarget({ kind: 'region', region: r })}
            />
          ) : null}

          {tab === 'inspect' && target.kind === 'quest' ? (
            <QuestInspectView questId={target.questId} featDone={Boolean(target.featDone)} />
          ) : null}

          {tab === 'leaders' ? (
            <div className="ww-help-leaders-grid">
              {FACTIONS.map((fid) => (
                <button
                  key={fid}
                  type="button"
                  className="ww-help-leader-tile"
                  style={{ '--fc': FACTION_COLOR[fid] } as React.CSSProperties}
                  onClick={() => onSelectTarget({ kind: 'faction', faction: fid })}
                >
                  <div className="ww-help-leader-art">
                    <img src={FACTION_CARD_ART[fid]} alt={FACTION_NAME[fid]} />
                    <img src={FACTION_FIG_ART[fid]} alt="" className="ww-help-leader-fig" />
                  </div>
                  <div className="ww-help-leader-copy">
                    <strong style={{ color: FACTION_COLOR[fid] }}>{FACTION_NAME[fid]}</strong>
                    <span className="ww-help-tag">{FACTION_TAG[fid]}</span>
                    <p>{FACTION_RULE[fid]}</p>
                  </div>
                </button>
              ))}
            </div>
          ) : null}

          {tab === 'chips' ? (
            <div className="ww-help-chips-catalog">
              <section className="ww-help-section">
                <h4>Ally Set A Chips</h4>
                <div className="ww-help-ally-grid">
                  {ALLY_TYPES.map((ally) => (
                    <button
                      key={ally}
                      type="button"
                      className="ww-help-ally-card"
                      onClick={() => onSelectTarget({ kind: 'ally', ally })}
                    >
                      <div className="ww-help-ally-tokens">
                        <img src={allyChipArt(ally, 'weak')} alt={`Weak ${ALLY_NAME[ally]}`} />
                        <img src={allyChipArt(ally, 'strong')} alt={`Strong ${ALLY_NAME[ally]}`} />
                      </div>
                      <div>
                        <strong>{ALLY_NAME[ally]}</strong>
                        <small className="ww-help-mono">
                          Weak +{ALLY_STRENGTH[ally].weak} · Strong +{ALLY_STRENGTH[ally].strong}
                        </small>
                        <p>{ALLY_RULE[ally]}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>

              <section className="ww-help-section">
                <h4>Special &amp; Hazard Chips</h4>
                <div className="ww-help-special-grid">
                  <div className="ww-help-special-item">
                    <img src={FORGE_CHIP_ART} alt="Forge chip" />
                    <div>
                      <strong>Forge Chip (+1 STR)</strong>
                      <p>Adds +1 Battle Strength and lets you forge another active chip (except Red Rook) onto a Leader track or Star Slot (+4 VP) after battle.</p>
                    </div>
                  </div>
                  <div className="ww-help-special-item">
                    <img src={MADNESS_CHIP_ART[1]} alt="Madness chip" />
                    <div>
                      <strong>Madness Chips (1 or 2 pips)</strong>
                      <p>0 Strength. Counts toward your 4-pip Madness Bust threshold during a battle unless blocked by your Shield.</p>
                    </div>
                  </div>
                  <div className="ww-help-special-item">
                    <img src={POISON_CHIP_ART} alt="Poison chip" />
                    <div>
                      <strong>Jabberwock Poison</strong>
                      <p>0 Strength hazard added when drinking a poisoned cup at the Tea Party. Triggers a Shard roll when drawn in battle.</p>
                    </div>
                  </div>
                  <div className="ww-help-special-item">
                    <img src={SHIELD_ART.ready} alt="Shield" />
                    <div>
                      <strong>Faction Shield</strong>
                      <p>Spend once per round when you draw a Madness chip to send it straight back to your bag instead of taking the Madness pips.</p>
                    </div>
                  </div>
                </div>
              </section>

              <section className="ww-help-section">
                <h4>Wonderlandians</h4>
                <div className="ww-help-wonder-chips">
                  {WONDERS.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      className="ww-help-wonder-pill"
                      onClick={() => onSelectTarget({ kind: 'wonder', wonderId: w.id })}
                    >
                      <img src={WONDER_ART[w.id]} alt={w.name} />
                      <span>
                        <b>{w.name}</b>
                        <small>
                          {w.kind === 'figure' ? `Standee +${w.strength}` : `2 Chips (${w.strength})`} · {w.blurb}
                        </small>
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            </div>
          ) : null}

          {tab === 'tea' ? (
            <div className="ww-help-guide-grid">
              <div className="ww-help-guide-card">
                <h4>
                  <Compass size={15} /> 1. Walk the Mad Tea Party Table
                </h4>
                <ul>
                  <li>
                    <strong>Direction:</strong> Most leaders walk <b>clockwise</b>; <b>Alice</b> always walks <b>counter-clockwise</b>.
                  </li>
                  <li>
                    {isTouch ? 'Tap' : 'Click'} any glowing plate ahead of you to move there and draft its Tea Card. You draft <b>4 Tea Cards</b> per round.
                  </li>
                  <li>
                    <strong>Head of Table:</strong> Crossing the Head of Table refills all empty plates from the tray and forces you to roll the <b>Shard Die</b> (1–3 Shards).
                  </li>
                </ul>
              </div>
              <div className="ww-help-guide-card">
                <h4>
                  <Sparkles size={15} /> 2. Draft Rewards &amp; Deploy Forces
                </h4>
                <ul>
                  <li>
                    Cards grant <b>Supporters</b> ({isTouch ? 'tap' : 'click'} glowing Regions to deploy), <b>Ally Chips</b>, <b>Forge Chips</b>, <b>Castles</b>, <b>Quests</b>, <b>Wonderlandians</b>, and <b>Table Unlocks</b>.
                  </li>
                  <li>
                    <strong>Corrupted Cards:</strong> Offer an optional bonus if you accept an extra Shard Die roll.
                  </li>
                  <li>
                    <strong>Venture:</strong> After your 4th Tea Card, {isTouch ? 'tap' : 'click'} any glowing Region to deploy your <b>Leader standee</b>. Once all leaders venture, War begins!
                  </li>
                </ul>
              </div>
            </div>
          ) : null}

          {tab === 'war' ? (
            <div className="ww-help-guide-grid">
              <div className="ww-help-guide-card">
                <h4>
                  <Swords size={15} /> 1. Wagers &amp; Push-Your-Luck Bag Draw
                </h4>
                <ul>
                  <li>
                    Battles resolve clockwise around Wonderland starting at the <b>Starting Battle Sword</b> region. (In &lt;5P games, the Meadow of Living Flowers stays quiet.)
                  </li>
                  <li>
                    <strong>Wagers:</strong> Players not fighting in a region may wager on who will win for bonus VP or Shard relief.
                  </li>
                  <li>
                    <strong>Bag Draw:</strong> Your starting Battle Strength equals your Supporters + Leader Strength + Wonder Standees in the region. The <b>first draw is mandatory</b>; after that, choose <b>Draw Chip</b> or <b>Halt</b>.
                  </li>
                </ul>
              </div>
              <div className="ww-help-guide-card">
                <h4>
                  <Hammer size={15} /> 2. Forge Rings &amp; Battle Spoils
                </h4>
                <ul>
                  <li>
                    <strong>Forge Spaces ({FORGE_SPACES.join(', ')}):</strong> Halting or ending on a golden Forge space lets you permanently <b>Forge</b> an active chip onto your Leader, Supporter, or Castle upgrade track — or onto the <b>★ Star Slot (+4 VP)</b>.
                  </li>
                  <li>
                    <strong>Battle Winner:</strong> Highest non-busted strength wins the Region&apos;s Round VP tile OR may build a <b>Castle</b> there!
                  </li>
                  <li>
                    <strong>Exhaustion:</strong> Non-forged chips played in a battle move to your Exhausted pile until the next round&apos;s refill.
                  </li>
                </ul>
              </div>
            </div>
          ) : null}

          {tab === 'madness' ? (
            <div className="ww-help-guide-grid">
              <div className="ww-help-guide-card">
                <h4>
                  <Flame size={15} /> Madness Track &amp; Busting
                </h4>
                <ul>
                  <li>
                    Every <b>Madness chip</b> drawn adds 1 or 2 pips to your Madness Track for that battle (unless you spend your <b>Faction Shield</b> to return it to your bag).
                  </li>
                  <li>
                    <strong>Bust at 4 Madness:</strong> Reaching 4+ Madness pips immediately <b>busts</b> you — your battle strength drops to 0 and you cannot claim spoils!
                  </li>
                  <li>
                    <strong>Madness Shards:</strong> Accumulated Shards count <b>−1 VP each</b> at the end of Round III. Use Tea Cards, Steady Hand, or Dodo to shed Shards.
                  </li>
                </ul>
              </div>
              <div className="ww-help-guide-card">
                <h4>
                  <Crown size={15} /> Scoring After Round III
                </h4>
                <ul>
                  <li>
                    <strong>Battle VP:</strong> Points earned directly from winning Region battles, Roses, Walrus, and Forge Star Slots.
                  </li>
                  <li>
                    <strong>Castles:</strong> Each Castle on the map scores your current <b>Castle Value</b> (upgraded by forging chips onto your Castle track).
                  </li>
                  <li>
                    <strong>Quests:</strong> Each Quest scores <b>+3 VP</b> for its Battle Feat, <b>+3 VP</b> for its End-Game Objective, and <b>+3 Bonus VP</b> (9 VP total!) if you complete both.
                  </li>
                </ul>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};

const FactionInspectView: React.FC<{
  faction: FactionId;
  playerSeat?: number;
  game: WonderState | null;
  onSelectFaction: (fid: FactionId) => void;
  onOpenBoard: () => void;
}> = ({ faction, playerSeat, game, onSelectFaction, onOpenBoard }) => {
  const player =
    game && playerSeat != null
      ? game.players[playerSeat]
      : game?.players.find((p) => p.faction === faction) ?? null;
  const score = player && game ? breakdown(game, player.id) : null;

  return (
    <div className="ww-help-inspect-wrap">
      <div className="ww-help-switcher">
        {FACTIONS.map((fid) => (
          <button
            key={fid}
            type="button"
            className={`ww-help-pill-btn ${fid === faction ? 'is-on' : ''}`}
            style={{ '--fc': FACTION_COLOR[fid] } as React.CSSProperties}
            onClick={() => onSelectFaction(fid)}
          >
            <img src={FACTION_FIG_ART[fid]} alt="" />
            {FACTION_NAME[fid]}
          </button>
        ))}
      </div>

      <div className="ww-help-two-col">
        <div className="ww-help-art-col">
          <div className="ww-help-portrait-frame" style={{ borderColor: FACTION_COLOR[faction] }}>
            <img src={FACTION_CARD_ART[faction]} alt={FACTION_NAME[faction]} />
            <img src={FACTION_FIG_ART[faction]} alt="" className="ww-help-standee-corner" />
          </div>
          <div className="ww-help-house-chips">
            <span className="ww-kicker">House Chips</span>
            <div className="ww-help-chip-row">
              {[1, 2, 3].map((str) => (
                <span key={str} className="ww-help-mini-chip" title={`House Chip Strength ${str}`}>
                  <img src={factionChipArt(faction, str)} alt={`Strength ${str}`} />
                  <b>+{str}</b>
                </span>
              ))}
            </div>
          </div>
          <button type="button" className="ww-btn ww-btn-sm ww-help-board-btn" onClick={onOpenBoard}>
            <img src={FACTION_BOARD_ART[faction]} alt="" className="ww-help-board-thumb" />
            <span>View Full Faction Board</span>
          </button>
        </div>

        <div className="ww-help-detail-col">
          <div className="ww-help-callout" style={{ borderLeftColor: FACTION_COLOR[faction] }}>
            <span className="ww-kicker">Asymmetric Leader Ability</span>
            <p>{FACTION_RULE[faction]}</p>
            <div className="ww-help-badges">
              <span className="ww-help-badge">
                <Compass size={12} /> {faction === 'alice' ? 'Moves Counter-Clockwise' : 'Moves Clockwise'}
              </span>
              {player && score ? (
                <>
                  <span className="ww-help-badge is-gold">
                    <Crown size={12} /> {score.total} VP
                  </span>
                  <span className="ww-help-badge">
                    <Swords size={12} /> Leader STR {player.leaderStrength}
                  </span>
                  <span className="ww-help-badge">
                    <Flame size={12} /> {player.shards} Shards
                  </span>
                </>
              ) : null}
            </div>
          </div>

          <div className="ww-help-section">
            <h4>Leader Upgrades &amp; Table Unlocks</h4>
            <div className="ww-help-unlock-list">
              {UNLOCKS.map((u) => {
                const unlocked = Boolean(player?.unlocks.includes(u.id));
                return (
                  <div key={u.id} className={`ww-help-unlock-row ${unlocked ? 'is-unlocked' : ''}`}>
                    <Sparkles size={13} />
                    <div>
                      <strong>
                        {u.name} {unlocked ? <em className="ww-help-unlocked-tag">Unlocked</em> : null}
                      </strong>
                      <p>{u.detail}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="ww-help-section">
            <h4>Forge Tracks</h4>
            <div className="ww-help-tracks-row">
              <div className="ww-help-track-box">
                <strong>Leader Track</strong>
                <span>{player ? `${player.tracks.leader.length} forged · STR ${player.leaderStrength}` : 'Raises Leader battle strength'}</span>
              </div>
              <div className="ww-help-track-box">
                <strong>Supporter Track</strong>
                <span>{player ? `${player.tracks.supporters.length} forged · ${player.supporterSupply} supply` : 'Expands Supporter supply'}</span>
              </div>
              <div className="ww-help-track-box">
                <strong>Castle Track</strong>
                <span>{player ? `${player.tracks.castle.length} forged · ${player.castleValue} VP/castle` : 'Raises VP per Castle'}</span>
              </div>
              <div className="ww-help-track-box">
                <strong>★ Star Slot</strong>
                <span>{player ? (player.starUsed ? 'Filled (+4 VP)' : 'Open (+4 VP)') : 'One-time +4 VP forge slot'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const ChipInspectView: React.FC<{
  target: Extract<HelpTarget, { kind: 'chip' | 'ally' }>;
  game: WonderState | null;
  onSelectTarget: (target: HelpTarget) => void;
}> = ({ target, game, onSelectTarget }) => {
  const allyType: AllyType | undefined =
    target.kind === 'ally' ? target.ally : target.chip.kind === 'ally' ? target.chip.ally : undefined;

  const imgSrc =
    target.kind === 'ally'
      ? allyChipArt(target.ally, target.tier ?? 'strong')
      : chipArt(target.chip, game?.players ?? [], target.ownerFaction);

  const cardArt = allyType
    ? ALLY_CARD_ART[allyType]
    : target.kind === 'chip' && target.chip.kind === 'forge'
      ? ALLY_CARD_ART.forge
      : target.kind === 'chip' && (target.chip.kind === 'wonder' || target.chip.kind === 'artifact') && target.chip.wonderId
        ? WONDER_ART[target.chip.wonderId]
        : null;

  const wonderDef =
    target.kind === 'chip' && target.chip.wonderId ? wonderById(target.chip.wonderId) : undefined;

  const abilityText = allyType
    ? ALLY_RULE[allyType]
    : wonderDef
      ? wonderDef.blurb
      : target.kind === 'chip' && target.chip.kind === 'forge'
        ? 'Adds +1 Strength in battle and allows you to Forge an active chip onto a track or Star Slot (+4 VP) when the battle ends.'
        : target.kind === 'chip' && target.chip.kind === 'madness'
          ? `Adds ${target.chip.madness ?? 1} Madness pip(s) toward your 4-pip Bust limit. Spend an intact Shield to send it back to your bag instead.`
          : target.kind === 'chip' && target.chip.kind === 'poison'
            ? 'Placed into your bag when drinking a poisoned Tea Cup. Offers 0 Strength and forces a Shard Die roll when drawn.'
            : 'Core Faction House chip. Adds its printed Strength (+1 more if Sharper Service is unlocked).';

  const strengthLabel =
    target.kind === 'ally'
      ? `Weak +${ALLY_STRENGTH[target.ally].weak} / Strong +${ALLY_STRENGTH[target.ally].strong}`
      : target.chip.kind === 'madness'
        ? `0 STR · ${target.chip.madness ?? 1} Madness`
        : target.chip.kind === 'poison'
          ? '0 STR · Poison Hazard'
          : `+${target.chip.strength} Battle Strength`;

  return (
    <div className="ww-help-inspect-wrap">
      <div className="ww-help-switcher">
        {ALLY_TYPES.map((a) => (
          <button
            key={a}
            type="button"
            className={`ww-help-pill-btn ${allyType === a ? 'is-on' : ''}`}
            onClick={() => onSelectTarget({ kind: 'ally', ally: a })}
          >
            <img src={allyChipArt(a, 'strong')} alt="" />
            {ALLY_NAME[a]}
          </button>
        ))}
      </div>

      <div className="ww-help-two-col">
        <div className="ww-help-art-col">
          <div className="ww-help-chip-showcase">
            <img src={imgSrc} alt={target.kind === 'ally' ? ALLY_NAME[target.ally] : target.chip.name} className="ww-help-big-chip" />
            {allyType ? (
              <div className="ww-help-tier-pair">
                <span>
                  <img src={allyChipArt(allyType, 'weak')} alt="Weak tier" />
                  <small>Weak (+{ALLY_STRENGTH[allyType].weak})</small>
                </span>
                <span>
                  <img src={allyChipArt(allyType, 'strong')} alt="Strong tier" />
                  <small>Strong (+{ALLY_STRENGTH[allyType].strong})</small>
                </span>
              </div>
            ) : null}
          </div>
          {cardArt ? (
            <img src={cardArt} alt="" className="ww-help-card-art" />
          ) : null}
        </div>

        <div className="ww-help-detail-col">
          <div className="ww-help-callout">
            <span className="ww-kicker">Chip Strength &amp; Ability</span>
            <div className="ww-help-badges">
              <span className="ww-help-badge is-gold">
                <Swords size={12} /> {strengthLabel}
              </span>
              {allyType === 'rook' ? (
                <span className="ww-help-badge is-warn">Immune to Modifiers &amp; Forge Chip</span>
              ) : (
                <span className="ww-help-badge">
                  <Hammer size={12} /> Forgeable on Forge Spaces
                </span>
              )}
            </div>
            <p>{abilityText}</p>
          </div>
        </div>
      </div>
    </div>
  );
};

const WonderInspectView: React.FC<{
  wonderId: string;
  onSelectTarget: (target: HelpTarget) => void;
}> = ({ wonderId, onSelectTarget }) => {
  const wonder = wonderById(wonderId);
  if (!wonder) return null;

  return (
    <div className="ww-help-inspect-wrap">
      <div className="ww-help-switcher">
        {WONDERS.map((w) => (
          <button
            key={w.id}
            type="button"
            className={`ww-help-pill-btn ${w.id === wonderId ? 'is-on' : ''}`}
            onClick={() => onSelectTarget({ kind: 'wonder', wonderId: w.id })}
          >
            <img src={WONDER_FIG_ART[w.id]} alt="" />
            {w.name}
          </button>
        ))}
      </div>

      <div className="ww-help-two-col">
        <div className="ww-help-art-col">
          <div className="ww-help-portrait-frame">
            <img src={WONDER_ART[wonder.id]} alt={wonder.name} />
            <img src={WONDER_FIG_ART[wonder.id]} alt="" className="ww-help-standee-corner" />
          </div>
        </div>
        <div className="ww-help-detail-col">
          <div className="ww-help-callout">
            <span className="ww-kicker">
              {wonder.kind === 'figure' ? 'Wonderlandian Standee' : 'Wonderlandian War Chips'}
            </span>
            <div className="ww-help-badges">
              <span className="ww-help-badge is-gold">
                <Swords size={12} /> Strength +{wonder.strength}
              </span>
              <span className="ww-help-badge">
                {wonder.kind === 'figure' ? 'Deployed onto a Battle Region' : 'Adds 2 Chips directly to War Bag'}
              </span>
            </div>
            <p>{wonder.blurb}</p>
          </div>
          <div className="ww-help-section">
            <h4>How to Use</h4>
            <p className="ww-help-copy">
              {wonder.kind === 'figure'
                ? 'When drafted from the Market, immediately deploy this standee to any open Wonderland Region. It adds its Battle Strength whenever you fight there and triggers its end-of-battle bonus.'
                : 'When drafted from the Market, immediately add 2 matching Wonderlandian chips directly into your War Bag for future battles.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

const RegionInspectView: React.FC<{
  region: RegionId;
  game: WonderState | null;
  onSelectRegion: (r: RegionId) => void;
}> = ({ region, game, onSelectRegion }) => {
  const tile = game?.tiles[region] ?? null;
  const isQuiet = game?.closed === region;
  const isStart = game?.token === region;
  const isActiveBattle = game?.battle?.region === region;

  return (
    <div className="ww-help-inspect-wrap">
      <div className="ww-help-switcher">
        {REGION_ORDER.map((r) => (
          <button
            key={r}
            type="button"
            className={`ww-help-pill-btn ${r === region ? 'is-on' : ''}`}
            onClick={() => onSelectRegion(r)}
          >
            <MapPin size={12} /> {REGION_NAME[r]}
          </button>
        ))}
      </div>

      <div className="ww-help-two-col">
        <div className="ww-help-art-col">
          <div className="ww-help-region-frame">
            <img src={REGION_ART[region]} alt={REGION_NAME[region]} />
            {isStart ? (
              <img src={STARTING_BATTLE_ART} alt="Starting Battle" className="ww-help-start-sword" />
            ) : null}
          </div>
          {tile && !isQuiet ? (
            <div className="ww-help-vp-strip">
              {tile.map((vp, idx) => (
                <div key={idx} className={game && idx === game.round - 1 ? 'is-cur' : ''}>
                  <small>Round {idx === 0 ? 'I' : idx === 1 ? 'II' : 'III'}</small>
                  <strong>{vp} VP</strong>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        <div className="ww-help-detail-col">
          <div className="ww-help-callout">
            <span className="ww-kicker">Region Overview</span>
            <p>{REGION_LORE[region]}</p>
            <div className="ww-help-badges">
              {isQuiet ? <span className="ww-help-badge is-warn">Quiet Region (&lt;5 Players)</span> : null}
              {isStart ? <span className="ww-help-badge is-gold">Starting Battle Sword</span> : null}
              {isActiveBattle ? <span className="ww-help-badge is-gold">Active Battleground!</span> : null}
              <span className="ww-help-badge">
                <Crown size={12} /> Winner claims Round VP or Builds a Castle
              </span>
            </div>
          </div>

          {game && !isQuiet ? (
            <div className="ww-help-section">
              <h4>Current Forces in {REGION_NAME[region]}</h4>
              <div className="ww-help-forces-list">
                {game.players.map((p) => {
                  const totalUnits = unitsInRegion(p, region);
                  const hasLeader = p.leaderRegion === region;
                  const hasCastle = p.castles.includes(region);
                  const wondersHere = p.wonders.filter((w) => w.region === region);
                  const startStr =
                    p.supporters[region] +
                    (hasLeader ? p.leaderStrength : 0) +
                    wondersHere.reduce((sum, w) => sum + (wonderById(w.id)?.strength ?? 0), 0);
                  return (
                    <div
                      key={p.id}
                      className={`ww-help-force-row ${totalUnits > 0 || hasCastle ? '' : 'is-empty'}`}
                      style={{ borderLeftColor: FACTION_COLOR[p.faction] }}
                    >
                      <img src={FACTION_FIG_ART[p.faction]} alt={p.name} />
                      <div>
                        <strong>{p.name}</strong>
                        <small>
                          {p.supporters[region]} Supporters
                          {hasLeader ? ` · Leader (+${p.leaderStrength})` : ''}
                          {wondersHere.length > 0
                            ? ` · ${wondersHere.map((w) => wonderById(w.id)?.name ?? w.id).join(', ')}`
                            : ''}
                          {hasCastle ? ' · ♜ Castle' : ''}
                        </small>
                      </div>
                      <span className="ww-help-force-str">{startStr} STR</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};

const QuestInspectView: React.FC<{ questId: string; featDone: boolean }> = ({ questId, featDone }) => {
  const quest = questById(questId);
  if (!quest) return null;

  return (
    <div className="ww-help-two-col">
      <div className="ww-help-art-col">
        <div className="ww-help-portrait-frame">
          <img src={QUEST_BACK_ART} alt={quest.title} />
        </div>
      </div>
      <div className="ww-help-detail-col">
        <div className="ww-help-callout">
          <span className="ww-kicker">
            <ScrollText size={12} /> Secret Quest Card
          </span>
          <div className="ww-help-badges">
            <span className={`ww-help-badge ${featDone ? 'is-good' : ''}`}>
              <Shield size={12} /> {featDone ? '✓ Battle Feat Completed (+3 VP)' : 'Battle Feat Pending (+3 VP)'}
            </span>
            <span className="ww-help-badge is-gold">Both Complete = 9 VP Total</span>
          </div>
          <div className="ww-help-quest-blocks">
            <div>
              <strong>Battle Feat (+3 VP)</strong>
              <p>{quest.feat}</p>
            </div>
            <div>
              <strong>End-Game Objective (+3 VP)</strong>
              <p>{quest.objective}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
