import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Send, Smartphone, Tv, Wifi } from 'lucide-react';
import {
  buildJackboxJoinUrl,
  fetchLanAddresses,
  isLoopbackHostname,
  type JackboxViewMode,
} from './lanNetwork';
import { copyTextToClipboard } from './clipboard';
import { QrCode } from './QrCode';
import { getPublicUrl } from './publicUrl';
import './jackbox.css';

export interface JackboxJoinCardProps {
  gameType: string;
  roomId: string;
  /** null makes a link for any device (no shared board), so phones and computers each get their own layout. */
  view?: JackboxViewMode | null;
  qrSize?: number;
  compact?: boolean;
  title?: string;
  subtitle?: string;
  /** For the message that goes out with the link. */
  gameName?: string;
}

/** Phones and tablets can hand the link to a chat app. Computers copy it. */
const canSend = (): boolean => typeof navigator !== 'undefined' && 'share' in navigator && window.matchMedia('(pointer: coarse)').matches;

/**
 * Reusable Jackbox-style TV join card showing the Room Code, scannable LAN QR code,
 * automatic Wi-Fi IP detection (when hosted on localhost), and a copyable Phone URL.
 */
export const JackboxJoinCard: React.FC<JackboxJoinCardProps> = ({
  gameType,
  roomId,
  view = 'phone',
  qrSize = 192,
  compact = false,
  title = 'Join on Your Phone',
  subtitle = 'Scan the QR code or open the link below on your phone.',
  gameName,
}) => {
  const [lanAddresses, setLanAddresses] = useState<string[]>([]);
  const [selectedHost, setSelectedHost] = useState<string>('');
  const [linkCopyState, setLinkCopyState] = useState<'copied' | 'failed' | null>(null);

  const needsLanHost = !getPublicUrl() && typeof window !== 'undefined' &&
    isLoopbackHostname(window.location.hostname);

  useEffect(() => {
    if (!needsLanHost) return;
    let alive = true;
    fetchLanAddresses().then((addrs) => {
      if (!alive) return;
      setLanAddresses(addrs);
      if (addrs.length > 0) {
        setSelectedHost((prev) => prev || addrs[0]);
      }
    });
    return () => {
      alive = false;
    };
  }, [needsLanHost]);

  const joinUrl = useMemo(
    () =>
      buildJackboxJoinUrl({
        gameType,
        roomId,
        view,
        lanHostOverride: selectedHost || null,
      }),
    [gameType, roomId, view, selectedHost]
  );

  const displayOrigin = useMemo(() => {
    try {
      const u = new URL(joinUrl);
      return `${u.host}`;
    } catch {
      return joinUrl;
    }
  }, [joinUrl]);

  const copyLink = async () => {
    const ok = await copyTextToClipboard(joinUrl);
    setLinkCopyState(ok ? 'copied' : 'failed');
    window.setTimeout(() => setLinkCopyState(null), 2200);
  };

  const sendLink = () =>
    navigator.share({ text: `Come and play${gameName ? ` ${gameName}` : ''} with me!`, url: joinUrl })
      .catch((e: Error) => { if (e.name !== 'AbortError') void copyLink(); });

  return (
    <div className={`bgh-jb-card${compact ? ' is-compact' : ''}`}>
      <div className="bgh-jb-qr-wrap">
        <QrCode value={joinUrl} size={qrSize} label={`Scan to join room ${roomId} on phone`} />
        <div className="bgh-jb-qr-caption">
          <Smartphone size={13} /> Camera Scan
        </div>
      </div>

      <div className="bgh-jb-details">
        <div className="bgh-jb-kicker">
          {view ? <Tv size={13} /> : <Smartphone size={13} />} {view ? 'PLAY ON YOUR PHONE' : 'PLAY FROM ANY DEVICE'}
        </div>
        <h3 className="bgh-jb-title">{title}</h3>
        <p className="bgh-jb-sub">{subtitle}</p>

        <div className="bgh-jb-code-row">
          <span className="bgh-jb-code-label">ROOM CODE</span>
          <strong className="bgh-jb-code" aria-label={`Room code ${roomId}`}>
            {roomId}
          </strong>
        </div>

        <div className="bgh-jb-url-row">
          <span className="bgh-jb-url-host" title={joinUrl}>
            <Wifi size={13} /> {displayOrigin}
          </span>
          {canSend() && (
            <button type="button" className="bgh-jb-copy-btn is-send" onClick={sendLink}>
              <Send size={16} /> <span>Send the link</span>
            </button>
          )}
          <button type="button" className="bgh-jb-copy-btn" onClick={copyLink}>
            {linkCopyState === 'copied' ? <Check size={14} /> : <Copy size={14} />}
            <span aria-live="polite">{linkCopyState === 'copied' ? 'Copied!' : linkCopyState === 'failed' ? 'That did not work' : 'Copy the link'}</span>
          </button>
        </div>

        {needsLanHost && lanAddresses.length > 1 && (
          <label className="bgh-jb-iface-row">
            <span>Wi-Fi address:</span>
            <select
              value={selectedHost}
              onChange={(e) => setSelectedHost(e.target.value)}
              aria-label="Wi-Fi address for the phones"
            >
              {lanAddresses.map((addr) => (
                <option key={addr} value={addr}>
                  {addr}
                </option>
              ))}
            </select>
          </label>
        )}

        {needsLanHost && lanAddresses.length === 0 && (
          <div className="bgh-jb-warn">
            This page was opened as <code>localhost</code>, which only works on this computer. Other devices need its Wi-Fi address instead.
          </div>
        )}
      </div>
    </div>
  );
};
