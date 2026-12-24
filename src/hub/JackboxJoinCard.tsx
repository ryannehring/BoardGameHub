import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Smartphone, Tv, Wifi } from 'lucide-react';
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
}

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
        {!compact && <p className="bgh-jb-sub">{subtitle}</p>}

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
          <button
            type="button"
            className="bgh-jb-copy-btn"
            onClick={copyLink}
            title={view ? 'Copy phone join link' : 'Copy invite link'}
          >
            {linkCopyState === 'copied' ? <Check size={14} /> : <Copy size={14} />}
            <span>{linkCopyState === 'copied' ? 'Copied!' : linkCopyState === 'failed' ? 'Copy failed' : view ? 'Copy Phone Link' : 'Copy Invite Link'}</span>
          </button>
        </div>

        {needsLanHost && lanAddresses.length > 1 && (
          <label className="bgh-jb-iface-row">
            <span>Wi-Fi IP:</span>
            <select
              value={selectedHost}
              onChange={(e) => setSelectedHost(e.target.value)}
              aria-label="Choose LAN IP address for phones"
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
            Opened via <code>localhost</code> — replace <code>localhost</code> with this computer’s
            Wi-Fi IP if scanning from another device.
          </div>
        )}
      </div>
    </div>
  );
};
