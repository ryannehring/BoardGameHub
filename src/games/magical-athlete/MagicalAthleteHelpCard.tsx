import React, { useMemo, useState } from 'react';
import { BookOpen, Search, Sparkles, X } from 'lucide-react';
import { getRacerCardUrl, getTwistCardUrl, MA_ASSETS } from './assets';
import {
  getRacerDef,
  getTrackDef,
  GOLD_TROPHY_VALUES,
  RACERS,
  SILVER_TROPHY_VALUES,
  TRACKS,
  TWIST_CARDS,
} from './data';
import type { ActiveRacer, RacerId, TrackSpace } from './types';

interface MagicalAthleteHelpCardProps {
  /** Cards of the tapped racer, its current power first. */
  inspectedRacerIds?: RacerId[];
  inspectedSpace?: { space: TrackSpace; racers: ActiveRacer[]; trackId: keyof typeof TRACKS } | null;
  onClose: () => void;
}

export const MagicalAthleteHelpCard: React.FC<MagicalAthleteHelpCardProps> = ({
  inspectedRacerIds = [],
  inspectedSpace,
  onClose,
}) => {
  const [tab, setTab] = useState<'rules' | 'racers' | 'tracks'>(
    inspectedRacerIds.length > 0 ? 'racers' : inspectedSpace ? 'tracks' : 'rules'
  );
  const [search, setSearch] = useState('');
  const [edFilter, setEdFilter] = useState<'all' | 'original' | 'second_wind'>('all');

  const inspectedDefs = inspectedRacerIds.map(getRacerDef);

  const filteredRacers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return RACERS.filter((r) => {
      if (edFilter !== 'all' && r.edition !== edFilter) return false;
      if (!q) return true;
      return `${r.name} ${r.powerName} ${r.fullText}`.toLowerCase().includes(q);
    });
  }, [search, edFilter]);

  return (
    <div className="ma-modal-backdrop" onClick={onClose}>
      <div
        className="ma-modal-card ma-help-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Magical Athlete Rules & 72-Racer Almanac"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ma-modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <BookOpen size={18} color="#fde047" />
            <h2 style={{ margin: 0, fontSize: 18 }}>Magical Athlete Guide</h2>
          </div>
          <button
            type="button"
            className="ma-btn is-sm"
            aria-label="Close rules guide"
            onClick={onClose}
          >
            <X size={15} /> Close
          </button>
        </div>

        {/* Focused Racer Inspector Banner with Official Full Card Scan */}
        {inspectedDefs.map((inspectedDef) => (
          <div
            key={inspectedDef.id}
            className="ma-inspector-banner"
            style={{
              borderColor: inspectedDef.primaryColor,
              background: 'rgba(15, 23, 42, 0.9)',
            }}
          >
            <img
              src={getRacerCardUrl(inspectedDef.id)}
              alt={`${inspectedDef.name} card`}
              style={{
                width: 112,
                height: 156,
                objectFit: 'contain',
                borderRadius: 8,
                flexShrink: 0,
              }}
              draggable={false}
            />
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <strong style={{ fontSize: 18, color: '#fef08a' }}>{inspectedDef.name}</strong>
                <span className={`ma-ed-pill is-${inspectedDef.edition}`}>
                  {inspectedDef.edition === 'original' ? 'Original Base' : 'Second Wind'}
                </span>
                <span className="ma-cat-pill">{inspectedDef.category.replace(/_/g, ' ')}</span>
              </div>
              <div style={{ fontSize: 13, color: '#38bdf8', fontWeight: 700, marginTop: 2 }}>
                {inspectedDef.powerName}
              </div>
              <p style={{ margin: '6px 0 0', fontSize: 13.5, color: '#f8fafc', lineHeight: 1.45 }}>
                {inspectedDef.fullText}
              </p>
            </div>
          </div>
        ))}

        {/* Focused Space Inspector Banner */}
        {inspectedSpace && (
          <div className="ma-inspector-banner" style={{ borderColor: '#fbbf24' }}>
            <div className="ma-space-badge-big">#{inspectedSpace.space.index}</div>
            <div style={{ flex: 1 }}>
              <strong style={{ fontSize: 16, color: '#fde047' }}>
                {getTrackDef(inspectedSpace.trackId).name} — Space {inspectedSpace.space.index} (
                {inspectedSpace.space.kind.toUpperCase()})
              </strong>
              <div style={{ fontSize: 12.5, color: '#cbd5e1', marginTop: 4 }}>
                {inspectedSpace.space.kind === 'star' && 'Stopping here grants 1 Bronze point chip.'}
                {inspectedSpace.space.kind === 'trip' && 'Stopping here trips your racer (skip next main move).'}
                {inspectedSpace.space.kind === 'arrow' &&
                  `Stopping here immediately pushes you ${inspectedSpace.space.arrowDelta} spaces.`}
                {inspectedSpace.space.kind === 'whirl' &&
                  `Whirl tube warps you directly to space ${inspectedSpace.space.whirlTarget} (does NOT trigger passing).`}
                {inspectedSpace.space.kind === 'corner1' && 'First Corner (space 12 — Nepo Baby starts here!).'}
                {inspectedSpace.space.kind === 'corner2' &&
                  'Second Corner (space 15 — Blimp switches from +3 to -1; Gloth scores +3 if not past here).'}
                {inspectedSpace.space.kind === 'start' && 'Starting gate (becomes Finish under Mirror World Twist!).'}
                {inspectedSpace.space.kind === 'finish' && '1st/2nd Podium Finish! Race ends the moment 2 racers finish.'}
                {inspectedSpace.space.kind === 'normal' && 'Standard track space.'}
              </div>
              {inspectedSpace.racers.length > 0 && (
                <div style={{ marginTop: 6, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {inspectedSpace.racers.map((r) => (
                    <span key={r.instanceId} className="ma-cat-pill">
                      {getRacerDef(r.racerId).name}
                      {r.tripped ? ' (TRIPPED)' : ''}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <div className="ma-help-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'rules'}
            className={`ma-btn is-sm${tab === 'rules' ? ' is-gold' : ''}`}
            onClick={() => setTab('rules')}
          >
            Quick Rules
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'racers'}
            className={`ma-btn is-sm${tab === 'racers' ? ' is-gold' : ''}`}
            onClick={() => setTab('racers')}
          >
            All 72 Racers
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'tracks'}
            className={`ma-btn is-sm${tab === 'tracks' ? ' is-gold' : ''}`}
            onClick={() => setTab('tracks')}
          >
            4 Tracks &amp; 13 Twists
          </button>
        </div>

        <div className="ma-help-body">
          {tab === 'rules' && (
            <div className="ma-rules-grid">
              <div className="ma-rule-box">
                <h3>1. Snake Draft</h3>
                <p>
                  Draft order is randomized at the start of each match. Players draft <strong>4 racers</strong> across
                  two snake-draft waves, with Wave 2 starting on the next player clockwise (in <strong>2-player mode</strong>,
                  Wave 2 reverses order so each player drafts <strong>8 racers</strong> and runs <strong>2 racers per race!</strong>).
                </p>
              </div>
              <div className="ma-rule-box">
                <h3>2. Escalating 4-Race Podium</h3>
                <p>
                  Before each race, everyone <strong>secretly picks 1 racer</strong> from their hand (2 in 2P) and reveals
                  simultaneously. A race ends <strong>immediately</strong> when 2 racers finish!
                </p>
                <div style={{ display: 'flex', gap: 10, marginTop: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <span className="ma-inline-chip">
                    <img src={MA_ASSETS.tokens.gold3} alt="" className="ma-tok-mini" /> Gold: {GOLD_TROPHY_VALUES.join(' / ')} pts
                  </span>
                  <span className="ma-inline-chip">
                    <img src={MA_ASSETS.tokens.silver1} alt="" className="ma-tok-mini" /> Silver: {SILVER_TROPHY_VALUES.join(' / ')} pts
                  </span>
                  <span className="ma-inline-chip">
                    <img src={MA_ASSETS.tokens.bronze1} alt="" className="ma-tok-mini" /> Bronze: 1 pt each
                  </span>
                </div>
              </div>
              <div className="ma-rule-box">
                <h3>3. Core Keywords</h3>
                <ul>
                  <li><strong>Main Move:</strong> Your standard roll-and-move action each turn.</li>
                  <li><strong>Passing:</strong> Starting a move behind a racer and ending that move ahead of them (or, moving backwards, starting ahead and ending behind).</li>
                  <li><strong>Warping:</strong> Instant placement (Whirls, Hypnotist, Tail, Kraken, Soulmate). Not a move, so it never passes anyone, but it <em>does</em> count as stopping on the space.</li>
                  <li><strong>Tripping:</strong> Skip your next main move to stand back up (except Penguin, who doubles!). Powers used before the main move still work.</li>
                  <li><strong>Who goes first:</strong> After race 1, the player whose racer was farthest behind (or first eliminated). With 2–3 players, whoever scored least. Ties roll off.</li>
                  <li><strong>Two racers:</strong> Choose their order when they are revealed, then move both on your turn, one after the other.</li>
                </ul>
              </div>
              <div className="ma-rule-box">
                <h3>4. Playing Together</h3>
                <p>
                  <strong>No TV needed:</strong> choose <strong>Everyone on Their Own Screen</strong> and send the invite
                  link. Each phone or computer shows the track, your own cards and your dice.
                </p>
                <p>
                  Host the room on an iPad, laptop, or TV in <strong>Shared Board Mode</strong>. Friends scan the QR code or
                  type the 4-letter Room Code on their phones for secret picks, big dice rolls, and private prompts like <em>Cheatah</em>!
                </p>
              </div>
            </div>
          )}

          {tab === 'racers' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <div style={{ position: 'relative', flex: '1 1 200px' }}>
                  <Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: '#94a3b8' }} />
                  <input
                    type="search"
                    className="ma-input"
                    style={{ paddingLeft: 32, width: '100%' }}
                    placeholder="Search racers or powers…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                {(['all', 'original', 'second_wind'] as const).map((ed) => (
                  <button
                    key={ed}
                    type="button"
                    className={`ma-btn is-sm${edFilter === ed ? ' is-gold' : ''}`}
                    onClick={() => setEdFilter(ed)}
                  >
                    {ed === 'all' ? 'All (72)' : ed === 'original' ? 'Original (36)' : 'Second Wind (36)'}
                  </button>
                ))}
              </div>
              <div className="ma-almanac-grid">
                {filteredRacers.map((r) => (
                  <div key={r.id} className="ma-almanac-card">
                    <img
                      src={getRacerCardUrl(r.id)}
                      alt={`${r.name} — ${r.powerName}: ${r.fullText}`}
                      loading="lazy"
                      decoding="async"
                      style={{ width: '100%', aspectRatio: '5 / 7', objectFit: 'contain', borderRadius: 8, display: 'block' }}
                      draggable={false}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'tracks' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="ma-rules-grid">
                {Object.values(TRACKS).map((t) => (
                  <div key={t.id} className="ma-rule-box" style={{ borderColor: `${t.accentColor}88` }}>
                    <h3 style={{ color: t.accentColor }}>{t.name}</h3>
                    <img
                      src={MA_ASSETS.boards[t.id]}
                      alt={`${t.name} board`}
                      loading="lazy"
                      style={{ width: '100%', height: 'auto', borderRadius: 6, marginBottom: 6 }}
                      draggable={false}
                    />
                    <p style={{ fontSize: 12.5, margin: 0 }}>{t.subtitle}</p>
                  </div>
                ))}
              </div>
              <div>
                <h3 style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '4px 0 8px', color: '#fde047' }}>
                  <Sparkles size={15} /> All 13 Twist Cards (Twisty Twirl gate 13 → 14)
                </h3>
                <p style={{ fontSize: 12.5, margin: '0 0 8px' }}>
                  Every game shuffles this deck again, and the cards from your latest games stay out of the first draws.
                </p>
                <div className="ma-almanac-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
                  {TWIST_CARDS.map((tw) => (
                    <div key={tw.id} className="ma-almanac-card">
                      <img
                        src={getTwistCardUrl(tw.id)}
                        alt={`${tw.name}: ${tw.fullText}`}
                        loading="lazy"
                        decoding="async"
                        style={{ width: '100%', aspectRatio: '560 / 308', objectFit: 'contain', borderRadius: 8, display: 'block' }}
                        draggable={false}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
