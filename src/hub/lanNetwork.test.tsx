import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { GameMenu } from './GameMenu';
import { HomeScreen } from './HomeScreen';
import { JackboxJoinCard } from './JackboxJoinCard';
import { QrCode } from './QrCode';
import {
  buildJackboxJoinUrl,
  buildRoomInviteUrl,
  generateNumericRoomCode,
  generateRoomCode,
  generateShortRoomCode,
} from './lanNetwork';

const publicUrl = 'https://one-two-three-four.trycloudflare.com';

function localBrowser(publicOrigin?: string) {
  vi.stubGlobal('window', {
    location: new URL('http://localhost:5173/?game=patchwork&room=LOOM&passcode=secret#private'),
  });
  vi.stubGlobal('document', {
    querySelector: (selector: string) =>
      selector === 'meta[name="bgh-public-url"]' && publicOrigin ? { content: publicOrigin } : null,
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

it('replaces local addresses and ports before the first render and only shares routing fields', () => {
  localBrowser(publicUrl);
  expect(buildRoomInviteUrl()).toBe(`${publicUrl}/?game=patchwork&room=LOOM`);
  const home = renderToStaticMarkup(<HomeScreen onSelectGame={() => {}} />);
  expect(home).toContain(`href="${publicUrl}"`);
  const menu = renderToStaticMarkup(
    <GameMenu
      onBackHome={() => {}}
      lan={{
        roomId: 'SAIL',
        connected: true,
        clientsCount: 2,
        url: 'http://100.80.4.9:5173/?game=feed-the-kraken&room=SAIL&view=phone',
      }}
    />
  );
  expect(menu).toContain(`value="${publicUrl}/?game=feed-the-kraken&amp;room=SAIL&amp;view=phone"`);
  expect(menu).not.toContain('100.80.4.9');
});

it('renders the public phone link in the QR and copy area even on a local TV', () => {
  localBrowser(publicUrl);
  const gameType = 'blood-on-the-clocktower';
  const roomId = 'CROW';
  const phone = `${publicUrl}/?game=${gameType}&room=CROW&view=phone`;
  expect(buildJackboxJoinUrl({ gameType, roomId, lanHostOverride: '192.168.1.123' })).toBe(phone);
  const card = renderToStaticMarkup(<JackboxJoinCard gameType={gameType} roomId={roomId} />);
  const qr = renderToStaticMarkup(
    <QrCode value={phone} size={192} label="Scan to join room CROW on phone" />
  );
  expect(card).toContain(qr);
  expect(card).toContain(`title="${phone.replaceAll('&', '&amp;')}"`);
  expect(card).not.toContain('localhost');
});

it('generates room codes in the documented shapes', () => {
  for (let i = 0; i < 50; i++) {
    expect(generateShortRoomCode()).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);
    expect(generateRoomCode('WW')).toMatch(/^WW[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/);
    expect(generateRoomCode('')).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/);
    const heg = Number(generateNumericRoomCode('HEG', 100, 900).slice(3));
    expect(heg).toBeGreaterThanOrEqual(100);
    expect(heg).toBeLessThan(1000);
    const dune = Number(generateNumericRoomCode('DUNE', 10, 89).slice(4));
    expect(dune).toBeGreaterThanOrEqual(10);
    expect(dune).toBeLessThanOrEqual(98);
  }
});

it('keeps the original port and selected Wi-Fi address in LAN mode', () => {
  localBrowser();
  expect(buildRoomInviteUrl()).toBe('http://localhost:5173/?game=patchwork&room=LOOM');
  expect(buildJackboxJoinUrl({
    gameType: 'feed-the-kraken',
    roomId: 'sail',
    lanHostOverride: '192.168.1.123',
  })).toBe('http://192.168.1.123:5173/?game=feed-the-kraken&room=SAIL&view=phone');
});

it('leaves the view out of an invite for any device', () => {
  localBrowser(publicUrl);
  const invite = `${publicUrl}/?game=magical-athlete&room=RACE`;
  expect(buildJackboxJoinUrl({ gameType: 'magical-athlete', roomId: 'RACE', view: null })).toBe(invite);
  const card = renderToStaticMarkup(<JackboxJoinCard gameType="magical-athlete" roomId="RACE" view={null} />);
  expect(card).toContain(`title="${invite.replaceAll('&', '&amp;')}"`);
  expect(card).toContain('Copy Invite Link');
});
