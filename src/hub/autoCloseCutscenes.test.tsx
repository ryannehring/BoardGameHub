import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CombatCutsceneModal } from './CombatCutsceneShell';

const render = (stay?: boolean) => renderToString(
  <CombatCutsceneModal kicker="BATTLE" title="Clash" peekBoard={false} stay={stay}
    onTogglePeek={() => {}} onDisableCutscenes={() => {}} onClose={() => {}} />
);

describe('cutscene auto-close', () => {
  it('is on by default, with a switch in the cutscene', () => {
    expect(render()).toMatch(/aria-pressed="true"[^]*Auto-close/);
  });

  it('leaves out the switch when a scene has to stay up', () => {
    expect(render(true)).not.toContain('Auto-close');
  });
});
