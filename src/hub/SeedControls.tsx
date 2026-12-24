import React, { useId, useState } from 'react';
import { Check, Dices, Shuffle } from 'lucide-react';
import { copyTextToClipboard } from './clipboard';
import { formatSeed, generateCryptoSeed } from './random';

/**
 * Compact, click-to-copy badge proving the active match's 32-bit RNG seed.
 */
export const SeedBadge: React.FC<{
  seed: number | undefined | null;
  style?: React.CSSProperties;
  className?: string;
}> = ({ seed, style, className }) => {
  const [copyState, setCopyState] = useState<'copied' | 'failed' | null>(null);
  if (seed == null || !Number.isFinite(seed)) return null;
  const text = formatSeed(seed);

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(text);
    setCopyState(ok ? 'copied' : 'failed');
    setTimeout(() => setCopyState(null), 2200);
  };

  return (
    <button
      type="button"
      className={className}
      onClick={handleCopy}
      title={`Verified RNG Seed: ${text} — click to copy and replay this exact shuffle/rolls`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        padding: '3px 8px',
        borderRadius: 7,
        border: '1px solid rgba(232, 193, 112, 0.35)',
        background: 'rgba(15, 23, 42, 0.65)',
        color: '#fde68a',
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: 11.5,
        fontWeight: 700,
        cursor: 'pointer',
        whiteSpace: 'nowrap',
        ...style,
      }}
    >
      {copyState === 'copied' ? <Check size={12} color="#4ade80" /> : <Dices size={12} />}
      <span>
        {copyState === 'copied'
          ? 'Seed Copied!'
          : copyState === 'failed'
            ? `Copy failed — Seed #${text}`
            : `Seed #${text}`}
      </span>
    </button>
  );
};

/**
 * Reusable setup input allowing players to leave blank for a fresh cryptographic
 * random seed, roll a visible random seed, or type/paste a specific seed to verify/replay.
 */
export const SeedInputRow: React.FC<{
  value: string;
  onChange: (next: string) => void;
  /** Picks the number for Roll Seed. Any random one by default. */
  roll?: () => number;
  lightTheme?: boolean;
  style?: React.CSSProperties;
}> = ({ value, onChange, roll = generateCryptoSeed, lightTheme = false, style }) => {
  const inputId = useId();
  const fg = lightTheme ? '#3b2614' : 'var(--text-primary, #eef4fa)';
  const sub = lightTheme ? '#6b4a2b' : 'var(--text-secondary, #a8bdd4)';
  const inputBg = lightTheme ? '#fffaf0' : 'rgba(9, 17, 26, 0.72)';
  const border = lightTheme ? 'rgba(91, 58, 26, 0.45)' : 'rgba(148, 179, 209, 0.28)';

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        marginTop: 10,
        ...style,
      }}
    >
      <label
        htmlFor={inputId}
        style={{
          fontSize: 11,
          fontWeight: 800,
          letterSpacing: '0.06em',
          textTransform: 'uppercase',
          color: fg,
          display: 'flex',
          alignItems: 'center',
          gap: 5,
        }}
      >
        <Dices size={13} /> Game Seed (Optional — Proof of Randomness)
      </label>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        <input
          id={inputId}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Auto-random, or enter seed #"
          style={{
            flex: '1 1 220px',
            maxWidth: 320,
            padding: '6px 10px',
            borderRadius: 7,
            border: `1px solid ${border}`,
            background: inputBg,
            color: fg,
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            fontSize: 12.5,
          }}
        />
        <button
          type="button"
          className="hub-seed-btn"
          onClick={() => onChange(String(roll()))}
          title="Roll a random cryptographic seed now"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            padding: '6px 10px',
            borderRadius: 7,
            border: `1px solid ${border}`,
            background: lightTheme ? 'rgba(232, 193, 112, 0.35)' : 'rgba(255, 255, 255, 0.08)',
            color: fg,
            fontSize: 12,
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <Shuffle size={12} /> Roll Seed
        </button>
        {value && (
          <button
            type="button"
            className="hub-seed-btn"
            onClick={() => onChange('')}
            style={{
              padding: '6px 9px',
              borderRadius: 7,
              border: `1px solid ${border}`,
              background: 'transparent',
              color: sub,
              fontSize: 11.5,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Auto
          </button>
        )}
      </div>
    </div>
  );
};
