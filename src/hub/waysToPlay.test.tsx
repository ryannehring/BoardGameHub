import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WaysToPlay, type Way } from './waysToPlay';

const page = (way: Way, ways: Way[] = ['device', 'computer', 'friends'], extra = {}) => renderToStaticMarkup(
  <WaysToPlay gameType="cascadia" ways={ways} way={way} onWay={() => {}} name="Rose" onName={() => {}} onOpen={() => {}} onJoin={() => {}} {...extra}><p>Three opponents</p></WaysToPlay>
);
const labels = (html: string) => [...html.matchAll(/<strong>(.*?)<\/strong>/g)].map((m) => m[1]);

describe('the first page of a board game', () => {
  it('has the same names in the same order in every game', () => {
    expect(labels(page('friends'))).toEqual(['With friends', 'Against the computer', 'One device for all']);
    expect(labels(page('friends', ['tv', 'friends']))).toEqual(['With friends', 'TV and phones']);
  });

  it('shows at once what the chosen way needs', () => {
    expect(page('friends')).toMatch(/value="Rose".*Open a room.*Room code/);
    expect(page('friends')).not.toContain('Three opponents');
    expect(page('computer')).toContain('Three opponents');
    expect(page('tv', ['friends', 'tv'])).toContain('This is the big screen');
  });

  it('promises computer players in a room only where there are some', () => {
    expect(page('friends')).not.toContain('empty seats');
    expect(page('friends', undefined, { computersInRooms: true })).toContain('The computer can take empty seats.');
  });
});
