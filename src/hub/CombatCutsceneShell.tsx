import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Eye, Keyboard, Swords, X } from 'lucide-react';
import { AutoCloseSwitch, CUTSCENE_AUTO_CLOSE_MS, readingMs, useAutoCloseCutscene } from './autoCloseCutscenes';
import { DiceWatchContext, useDiceWatch } from './RollingDie';
import { holdTaps, windowIsOnTop } from './taps';
import { useModalFocusTrap } from './useModalFocusTrap';
import { isTypingInInput } from './useTabletopPreferences';
import './combatCutsceneShell.css';

export interface HotkeySpec {
  keys: string[];
  label: string;
}

export interface CombatantPanelData {
  roleLabel: string;
  name: string;
  sublabel?: string;
  accentColor?: string;
  imageUrl?: string;
  imageAlt?: string;
  imageFit?: 'contain' | 'cover';
  badgeText?: string;
  stats?: Array<{ label: string; value: string; tone?: 'good' | 'bad' | 'neutral' | 'gold' }>;
  hpBar?: { before: number; after: number; max: number; label?: string };
  sprites?: Array<{ src: string; alt: string; fallen?: boolean }>;
  stamp?: { text: string; tone: 'destroyed' | 'victory' | 'shield' | 'gold' };
}

export interface CombatCutsceneModalProps {
  kicker: string;
  title: string;
  subtitle?: string;
  accentColor?: string;
  peekBoard: boolean;
  onTogglePeek: () => void;
  onDisableCutscenes: () => void;
  onClose: () => void;
  continueLabel?: string;
  returnLabel?: string;
  /** Never closes by itself: closing it makes a game move, or it shows the final result. */
  stay?: boolean;
  /** Leave it out, and a scene stays up as long as it takes to read. */
  autoCloseMs?: number;
  /**
   * The game still tells how the dice came out. Until then the result (subtitle, numbers, badge, stamps)
   * stays hidden and the scene stays open. Hub dice inside the scene do this by themselves.
   */
  rolling?: boolean;
  leftSide?: CombatantPanelData;
  rightSide?: CombatantPanelData;
  centerBadge?: { primary: string; secondary?: string; tone?: 'danger' | 'gold' | 'info' };
  /** For games that draw their own scene and need more room for it. */
  className?: string;
  /** As a function, it learns whether dice are still rolling, so that it can keep the result to itself. */
  children?: React.ReactNode | ((rolling: boolean) => React.ReactNode);
}

/** A tap this soon was meant for whatever was there before the scene opened. */
const JUST_OPENED_MS = 320;

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest('button, a[href], [role="button"], summary'));
}

/**
 * Shared Hub Combat / Action Cutscene Pop-up with mandatory Peek Board (`P`),
 * Cutscenes Off quick-link, and Enter/Esc keyboard handling.
 */
export const CombatCutsceneModal: React.FC<CombatCutsceneModalProps> = ({
  kicker,
  title,
  subtitle,
  accentColor = '#f59e0b',
  peekBoard,
  onTogglePeek,
  onDisableCutscenes,
  onClose: close,
  continueLabel = 'Continue',
  returnLabel = 'Return to Cutscene',
  stay = false,
  autoCloseMs,
  rolling = false,
  leftSide,
  rightSide,
  centerBadge,
  className = '',
  children,
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  useModalFocusTrap(!peekBoard, modalRef);
  // Counts what was closed, so that the next scene is a new one even if it says the same.
  const [closed, setClosed] = useState(0);
  const onClose = () => {
    setClosed((n) => n + 1);
    close();
  };
  const sceneKey = `${closed}|${kicker}|${title}|${subtitle ?? ''}`;
  const dice = useDiceWatch();
  const inAir = rolling || dice.rolling;
  const hadDice = useRef(false);
  if (inAir) hadDice.current = true;
  const bodyRef = useRef<HTMLDivElement>(null);
  const [readMs, setReadMs] = useState(CUTSCENE_AUTO_CLOSE_MS);
  useLayoutEffect(() => {
    setReadMs(readingMs(`${title} ${subtitle ?? ''} ${bodyRef.current?.innerText ?? ''}`));
  }, [sceneKey, inAir, peekBoard]);
  const closeMs = autoCloseMs ?? readMs;
  // The scenes tell what the others do, so nobody loses them all through one tap that went wrong.
  const [leaving, setLeaving] = useState({ scene: '', at: 0 });
  const sure = leaving.scene === sceneKey;
  const turnOff = () => {
    if (!sure) return setLeaving({ scene: sceneKey, at: performance.now() });
    if (performance.now() - leaving.at < JUST_OPENED_MS) return;
    onDisableCutscenes();
    onClose();
  };
  useAutoCloseCutscene(stay || peekBoard || inAir || sure ? null : sceneKey, onClose, closeMs);
  // Closing this one makes a move, so nobody does it before they know the result.
  const locked = stay && inAir;
  const openedAt = useRef(0);
  useLayoutEffect(() => {
    openedAt.current = performance.now();
    // This goes by when a tap was made, however late a busy phone hands it on, and refuses a finger that is down already.
    if (!peekBoard && !windowIsOnTop()) holdTaps(JUST_OPENED_MS);
  }, [sceneKey, locked]);
  // The next scene uses the same window, and begins at its top.
  useLayoutEffect(() => { modalRef.current?.scrollTo(0, 0); }, [closed, kicker]);
  const tooSoon = () => performance.now() - openedAt.current < JUST_OPENED_MS;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || windowIsOnTop()) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if ((k === 'enter' || k === ' ' || k === 'escape') && !peekBoard && tooSoon()) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (k === 'p') {
        e.preventDefault();
        e.stopPropagation();
        if (!locked) onTogglePeek();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (peekBoard) onTogglePeek();
        else if (!locked) onClose();
      } else if (e.key === 'Enter' || e.key === ' ') {
        if (isInteractiveTarget(e.target)) return;
        e.preventDefault();
        e.stopPropagation();
        if (!locked) onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [peekBoard, onTogglePeek, onClose, locked]);

  const portalTarget = typeof document !== 'undefined' ? document.body : null;

  if (peekBoard) {
    const bar = (
      <div
        className="bgh-cs-peek-bar"
        role="status"
        aria-live="polite"
        style={{ ['--cs-accent' as string]: accentColor }}
      >
        <span className="bgh-cs-peek-label">
          <Swords size={14} color={accentColor} />
          <strong>{title}</strong>
        </span>
        <button type="button" className="bgh-cs-btn is-primary" onClick={onTogglePeek}>
          <Eye size={13} /> {returnLabel} <kbd className="bgh-cs-kbd">P</kbd>
        </button>
        <button type="button" className="bgh-cs-btn" onClick={onClose} disabled={locked}>
          {continueLabel} <kbd className="bgh-cs-kbd">Enter</kbd>
        </button>
      </div>
    );
    return portalTarget ? createPortal(bar, portalTarget) : bar;
  }

  const renderSide = (side: CombatantPanelData) => {
    const pct = side.hpBar && side.hpBar.max > 0
      ? Math.max(0, Math.min(100, ((inAir ? side.hpBar.before : side.hpBar.after) / side.hpBar.max) * 100))
      : null;
    return (
      <div
        className="bgh-cs-side"
        style={{ ['--side-accent' as string]: side.accentColor ?? accentColor }}
      >
        <div className="bgh-cs-side-top">
          <span className="bgh-cs-role">{side.roleLabel}</span>
          {side.badgeText && <span className="bgh-cs-pill">{side.badgeText}</span>}
        </div>
        <div className="bgh-cs-side-name">{side.name}</div>
        {side.sublabel && <div className="bgh-cs-side-sub">{side.sublabel}</div>}

        {side.imageUrl && (
          <div className={`bgh-cs-art ${side.imageFit === 'cover' ? 'is-cover' : 'is-contain'}`}>
            <img src={side.imageUrl} alt={side.imageAlt ?? side.name} draggable={false} />
            {side.stamp && (
              <span className={`bgh-cs-stamp tone-${side.stamp.tone}`}>{side.stamp.text}</span>
            )}
          </div>
        )}

        {side.sprites && side.sprites.length > 0 && (
          <div className="bgh-cs-sprites">
            {side.sprites.map((sp, i) => (
              <span key={`${sp.alt}-${i}`} className={`bgh-cs-sprite-wrap ${sp.fallen && !inAir ? 'is-fallen' : ''}`}>
                <img src={sp.src} alt={sp.alt} draggable={false} />
                {sp.fallen && !inAir && <i>✕</i>}
              </span>
            ))}
          </div>
        )}

        {side.hpBar && pct !== null && (
          <div className="bgh-cs-hp">
            <div className="bgh-cs-hp-head">
              <span>{side.hpBar.label ?? 'HP'}</span>
              <strong>
                {side.hpBar.before}{!inAir && ` → ${side.hpBar.after}`}/{side.hpBar.max}
              </strong>
            </div>
            <div className="bgh-cs-hp-track">
              <div className="bgh-cs-hp-fill" style={{ width: `${pct}%` }} />
            </div>
          </div>
        )}

        {side.stats && side.stats.length > 0 && (
          <div className="bgh-cs-stats">
            {side.stats.map((st) => (
              <span key={st.label} className={`bgh-cs-stat tone-${st.tone ?? 'neutral'}`}>
                <small>{st.label}</small> <strong>{st.value}</strong>
              </span>
            ))}
          </div>
        )}

        {!side.imageUrl && side.stamp && (
          <div className={`bgh-cs-inline-stamp tone-${side.stamp.tone}`}>{side.stamp.text}</div>
        )}
      </div>
    );
  };

  const modal = (
    <div
      className={`bgh-cs-backdrop ${className}`.trim()}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      style={{ ['--cs-accent' as string]: accentColor }}
    >
      <div className="bgh-cs-modal" ref={modalRef} data-rolling={inAir || undefined} data-told={(hadDice.current && !inAir) || undefined}
        onClickCapture={(e) => { if (tooSoon()) { e.preventDefault(); e.stopPropagation(); } }}>
        <div className="bgh-cs-head bgh-cs-lead">
          <div>
            <div className="bgh-cs-kicker">
              <Swords size={12} /> {kicker}
            </div>
            <h2 className="bgh-cs-title">{title}</h2>
            {subtitle && <p className="bgh-cs-sub">{subtitle}</p>}
          </div>
          <div className="bgh-cs-head-actions">
            <button
              type="button"
              className="bgh-cs-btn is-accent"
              disabled={locked}
              onClick={onTogglePeek}
              title="Temporarily hide popup to inspect the board (P)"
            >
              <Eye size={13} /> Peek Board <kbd className="bgh-cs-kbd">P</kbd>
            </button>
            <button
              type="button"
              className="bgh-cs-close"
              disabled={locked}
              onClick={onClose}
              aria-label="Close cutscene"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {leftSide && (
          <div className="bgh-cs-arena" data-single={!rightSide || undefined}>
            {renderSide(leftSide)}
            {(rightSide || centerBadge) && (
              <div className="bgh-cs-vs">
                {rightSide && (
                  <div className="bgh-cs-vs-orb">
                    <Swords size={20} />
                  </div>
                )}
                {centerBadge && (
                  <div className={`bgh-cs-center-badge tone-${centerBadge.tone ?? 'gold'}`}>
                    <strong>{centerBadge.primary}</strong>
                    {centerBadge.secondary && <span>{centerBadge.secondary}</span>}
                  </div>
                )}
              </div>
            )}
            {rightSide && renderSide(rightSide)}
          </div>
        )}

        {children && (
          <DiceWatchContext.Provider value={dice}>
            <div className="bgh-cs-body" ref={bodyRef}>{typeof children === 'function' ? children(inAir) : children}</div>
          </DiceWatchContext.Provider>
        )}

        <div className="bgh-cs-foot">
          <button type="button" className="bgh-cs-link" disabled={locked} onClick={turnOff}>
            {sure ? 'Tap again for no more of these scenes. The menu brings them back.' : 'Turn these scenes off'}
          </button>
          {!stay && <AutoCloseSwitch sceneKey={sceneKey} ms={closeMs} paused={inAir || sure} />}
          <button type="button" className="bgh-cs-btn is-primary" onClick={onClose} disabled={locked}>
            {locked ? 'Rolling…' : inAir ? 'Continue' : continueLabel} <kbd className="bgh-cs-kbd">Enter</kbd>
          </button>
        </div>
      </div>
    </div>
  );
  return portalTarget ? createPortal(modal, portalTarget) : modal;
};

export const HotkeysGuideModal: React.FC<{
  title: string;
  subtitle?: string;
  accentColor?: string;
  shortcuts: HotkeySpec[];
  onClose: () => void;
}> = ({ title, subtitle, accentColor = '#f59e0b', shortcuts, onClose }) => {
  const modalRef = useRef<HTMLDivElement>(null);
  useModalFocusTrap(true, modalRef);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === '?' || e.key === 'Enter') {
        if (isTypingInInput(e)) return;
        if (e.key === 'Enter' && isInteractiveTarget(e.target)) return;
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  const portalTarget = typeof document !== 'undefined' ? document.body : null;
  const dialog = (
    <div
      className="bgh-cs-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      style={{ ['--cs-accent' as string]: accentColor }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bgh-cs-modal bgh-hk-modal" ref={modalRef}>
        <div className="bgh-cs-head">
          <div>
            <div className="bgh-cs-kicker">
              <Keyboard size={12} /> KEYBOARD CONTROLS
            </div>
            <h2 className="bgh-cs-title">{title}</h2>
            {subtitle && <p className="bgh-cs-sub">{subtitle}</p>}
          </div>
          <button type="button" className="bgh-cs-close" onClick={onClose} aria-label="Close keyboard controls">
            <X size={16} />
          </button>
        </div>

        <div className="bgh-hk-grid">
          {shortcuts.map((row) => (
            <div key={row.label} className="bgh-hk-row">
              <span className="bgh-hk-keys">
                {row.keys.map((k) => (
                  <kbd key={k} className="bgh-cs-kbd is-lg">
                    {k}
                  </kbd>
                ))}
              </span>
              <span className="bgh-hk-label">{row.label}</span>
            </div>
          ))}
        </div>

        <div className="bgh-cs-foot" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="bgh-cs-btn is-primary" onClick={onClose}>
            Got it <kbd className="bgh-cs-kbd">Esc</kbd>
          </button>
        </div>
      </div>
    </div>
  );
  return portalTarget ? createPortal(dialog, portalTarget) : dialog;
};
