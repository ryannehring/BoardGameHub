import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, ChevronLeft, ChevronRight, LayoutGrid, Presentation, X } from 'lucide-react';
import { isTypingInInput } from './useTabletopPreferences';
import './tvTutorial.css';

export interface TvTutorialSlide {
  title: string;
  subtitle?: string;
  text: string;
  bullets?: readonly string[];
  art: React.ReactNode;
}

export interface TvTutorialLegendItem {
  label: string;
  detail: string;
  art?: React.ReactNode;
  color?: string;
}

export interface TvTutorialOverlayProps {
  open: boolean;
  gameName: string;
  tagline?: string;
  accent?: string;
  slides: readonly TvTutorialSlide[];
  legend?: readonly TvTutorialLegendItem[];
  onClose: () => void;
}

/**
 * Big-screen, couch-readable "How to Play" tutorial overlay for TV rooms.
 * Supports both an Overview grid (all steps side-by-side) and Step-by-Step spotlight mode.
 */
export const TvTutorialOverlay: React.FC<TvTutorialOverlayProps> = ({
  open,
  gameName,
  tagline,
  accent = '#f2c46d',
  slides,
  legend,
  onClose,
}) => {
  const [mode, setMode] = useState<'overview' | 'step'>('overview');
  const [index, setIndex] = useState(0);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (open) setIndex(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e)) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
      } else if (e.key === 'ArrowRight' && mode === 'step') {
        e.preventDefault();
        setIndex((i) => Math.min(slides.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft' && mode === 'step') {
        e.preventDefault();
        setIndex((i) => Math.max(0, i - 1));
      } else if (e.key.toLowerCase() === 'h' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, mode, slides.length]);

  if (!open || typeof document === 'undefined') return null;

  const active = slides[Math.min(index, Math.max(0, slides.length - 1))];

  return createPortal(
    <div
      className="bgh-tvtut-backdrop"
      style={{ '--tut-accent': accent } as React.CSSProperties}
      onClick={onClose}
    >
      <div
        className="bgh-tvtut"
        role="dialog"
        aria-modal="true"
        aria-label={`How to play ${gameName}`}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="bgh-tvtut-head">
          <div className="bgh-tvtut-title">
            <span className="bgh-tvtut-kicker">
              <BookOpen size={18} aria-hidden="true" /> How to Play
            </span>
            <h2>{gameName}</h2>
            {tagline && <p>{tagline}</p>}
          </div>

          <div className="bgh-tvtut-controls">
            <div className="bgh-tvtut-switch" role="group" aria-label="Tutorial layout">
              <button
                type="button"
                aria-pressed={mode === 'overview'}
                onClick={() => setMode('overview')}
              >
                <LayoutGrid size={18} aria-hidden="true" /> Overview
              </button>
              <button
                type="button"
                aria-pressed={mode === 'step'}
                onClick={() => setMode('step')}
              >
                <Presentation size={18} aria-hidden="true" /> Step-by-Step
              </button>
            </div>
            <button
              type="button"
              className="bgh-tvtut-close"
              aria-label="Hide tutorial"
              onClick={onClose}
            >
              <X size={20} aria-hidden="true" /> Hide Tutorial
            </button>
          </div>
        </header>

        {mode === 'overview' ? (
          <ol className="bgh-tvtut-grid" aria-label="Steps to play">
            {slides.map((slide, i) => (
              <li key={slide.title} className="bgh-tvtut-card">
                <div className="bgh-tvtut-art">{slide.art}</div>
                <div className="bgh-tvtut-card-head">
                  <span className="bgh-tvtut-num">{i + 1}</span>
                  <div>
                    <h3>{slide.title}</h3>
                    {slide.subtitle && <small>{slide.subtitle}</small>}
                  </div>
                </div>
                <p>{slide.text}</p>
                {slide.bullets && slide.bullets.length > 0 && (
                  <ul>
                    {slide.bullets.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        ) : (
          active && (
            <div className="bgh-tvtut-spotlight">
              <div className="bgh-tvtut-spot-art">{active.art}</div>
              <div className="bgh-tvtut-spot-copy">
                <div className="bgh-tvtut-card-head">
                  <span className="bgh-tvtut-num is-big">{index + 1}</span>
                  <div>
                    <small className="bgh-tvtut-stepof">
                      Step {index + 1} of {slides.length}
                      {active.subtitle ? ` · ${active.subtitle}` : ''}
                    </small>
                    <h3>{active.title}</h3>
                  </div>
                </div>
                <p>{active.text}</p>
                {active.bullets && active.bullets.length > 0 && (
                  <ul>
                    {active.bullets.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="bgh-tvtut-nav">
                <button
                  type="button"
                  disabled={index <= 0}
                  onClick={() => setIndex((i) => Math.max(0, i - 1))}
                >
                  <ChevronLeft size={22} aria-hidden="true" /> Previous
                </button>
                <div className="bgh-tvtut-dots" role="tablist" aria-label="Choose a step">
                  {slides.map((s, i) => (
                    <button
                      key={s.title}
                      type="button"
                      role="tab"
                      aria-selected={i === index}
                      aria-label={`Step ${i + 1}: ${s.title}`}
                      onClick={() => setIndex(i)}
                    >
                      {i + 1}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className={index < slides.length - 1 ? 'is-accent' : ''}
                  onClick={() => {
                    if (index < slides.length - 1) setIndex((i) => i + 1);
                    else onClose();
                  }}
                >
                  {index < slides.length - 1 ? (
                    <>Next <ChevronRight size={22} aria-hidden="true" /></>
                  ) : (
                    <>Done <X size={20} aria-hidden="true" /></>
                  )}
                </button>
              </div>
            </div>
          )
        )}

        {legend && legend.length > 0 && (
          <footer className="bgh-tvtut-legend" aria-label="Quick reference legend">
            {legend.map((item) => (
              <div
                key={item.label}
                className="bgh-tvtut-legend-item"
                style={item.color ? ({ '--leg-color': item.color } as React.CSSProperties) : undefined}
              >
                {item.art && <span className="bgh-tvtut-legend-art">{item.art}</span>}
                <div>
                  <strong>{item.label}</strong>
                  <span>{item.detail}</span>
                </div>
              </div>
            ))}
          </footer>
        )}
      </div>
    </div>,
    document.body
  );
};
