import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AskFirst, AwayNote, Moment, TurnLine } from './tableCoach';
import { glideMs } from './useGlide';

describe('help at the table', () => {
  it('does not announce a round that was already on when the page opened', () => {
    expect(renderToStaticMarkup(<Moment id="round-3" title="Round 3" />)).toBe('');
  });

  it('says whose turn it is, and what somebody else has just done', () => {
    const html = renderToStaticMarkup(<TurnLine mine last="Hank took a bear">Pick a pair</TurnLine>);
    expect(html).toContain('data-mine="true"');
    expect(html).toContain('Pick a pair');
    expect(html).toContain('Hank took a bear');
  });

  it('shows the newest of several moves and offers the rest', () => {
    const news = ['Max passed', 'Hank took a bear'];
    const html = renderToStaticMarkup(<TurnLine mine last={news}>Pick a pair</TurnLine>);
    expect(html).toContain('Max passed');
    expect(html).not.toContain('Hank took a bear');
    expect(html).toContain('See all 2 moves since your last turn');
    expect(renderToStaticMarkup(<TurnLine mine last={['Max passed']}>Pick a pair</TurnLine>)).not.toContain('<button');
  });

  it('puts the way back first when something cannot be undone', () => {
    const html = renderToStaticMarkup(<AskFirst title="End your turn?" yes="End my turn" onYes={() => {}} onNo={() => {}}>2 workers are left.</AskFirst>);
    expect(html.indexOf('Go back')).toBeGreaterThan(0);
    expect(html.indexOf('Go back')).toBeLessThan(html.indexOf('End my turn'));
  });

  it('gives a stand-in seat back to its owner only', () => {
    const lan = { roomId: 'WXYZ', here: ['c1'], seatOwners: { a: 'c1', b: 'c2' }, controlledPlayerId: 'a', clientId: 'c1', lobby: null };
    const seats = [{ id: 'a', name: 'Rose', standIn: true }, { id: 'b', name: 'Max', standIn: true }];
    expect(renderToStaticMarkup(<AwayNote lan={lan} seats={seats} waitingFor="b" onStandIn={() => {}} />)).toContain('I play again');
    expect(renderToStaticMarkup(<AwayNote lan={{ ...lan, controlledPlayerId: 'b' }} seats={[{ id: 'a', name: 'Rose' }]} waitingFor="a" onStandIn={() => {}} />)).toBe('');
  });

  it('lets a piece take its time, and longer for a long way', () => {
    expect(glideMs(40)).toBeGreaterThanOrEqual(800);
    expect(glideMs(400)).toBeGreaterThan(glideMs(40));
    expect(glideMs(5000)).toBe(1600);
  });
});
