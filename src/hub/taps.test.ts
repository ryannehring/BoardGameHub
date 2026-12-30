import { describe, expect, it } from 'vitest';
import { createTapGuard } from './taps';

const buy = {}, end = {}, plus = {};
const press = (on: unknown, name: string, at: number, x = 100) => ({ on, name, x, y: 500, at });

function tapped() {
  const guard = createTapGuard();
  guard.down(press(buy, 'Buy', 1000));
  expect(guard.tap()).toBe(true);
  return guard;
}

describe('the tap guard', () => {
  it('drops a second tap that hits another button in the same place before anybody can have read it', () => {
    const guard = tapped();
    guard.shown(1030);
    guard.down(press(end, 'End turn', 1250));
    expect(guard.tap()).toBe(false);
    guard.down(press(end, 'End turn', 1500));
    expect(guard.tap()).toBe(true);
  });

  it('drops it as well when a slow phone had not even shown the answer yet', () => {
    const guard = tapped();
    guard.down(press(end, 'End turn', 1700));
    expect(guard.tap()).toBe(false);
  });

  it('treats a button that says something else now as another button', () => {
    const guard = tapped();
    guard.shown(1030);
    guard.down(press(buy, 'Pay 3 coins', 1250));
    expect(guard.tap()).toBe(false);
  });

  it('lets the same button work twice, and another place at once', () => {
    const guard = createTapGuard();
    for (const at of [1000, 1100, 1200]) {
      guard.down(press(plus, 'More', at));
      expect(guard.tap()).toBe(true);
      guard.shown(at + 20);
    }
    guard.down(press(end, 'End turn', 1300, 220));
    expect(guard.tap()).toBe(true);
  });

  it('lets two neighbors that lie close together be tapped one after the other', () => {
    const guard = tapped();
    guard.shown(1030);
    guard.down(press(end, 'Second peg', 1200, 120), () => true);
    expect(guard.tap()).toBe(true);
  });

  it('drops a finger that was already down when a scene went away', () => {
    const guard = createTapGuard();
    guard.down(press(end, 'End turn', 1000));
    guard.hold(1320);
    expect(guard.tap()).toBe(false);
  });

  it('protects what lies under a scene that has closed by itself', () => {
    const guard = createTapGuard();
    guard.hold(1320);
    guard.down(press(end, 'End turn', 1200));
    expect(guard.tap()).toBe(false);
    expect(guard.held(1319)).toBe(true);
    expect(guard.held(1320)).toBe(false);
    guard.down(press(end, 'End turn', 1330));
    expect(guard.tap()).toBe(true);
  });
});
