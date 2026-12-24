import { useEffect, useMemo, useState } from 'react';

/** A phone that changes Wi-Fi or shows a message for a second is not worth mentioning. */
const GONE_AFTER_MS = 7000;

/**
 * Seats whose phone has been gone for a while: locked, out of reach, or closed. A game that waits
 * for one of them can say so, and offer to move on.
 */
export function useAwaySeats(here: readonly string[] | null, seatOwners: Readonly<Record<string, string>>): ReadonlySet<string> {
  const gone = useMemo(
    () => (here ? Object.keys(seatOwners).filter((id) => !here.includes(seatOwners[id])).sort().join(' ') : ''),
    [here, seatOwners]
  );
  const [away, setAway] = useState('');
  useEffect(() => {
    // Coming back shows at once. Dropping out has to last.
    const now = gone.split(' ');
    setAway((old) => old.split(' ').filter((id) => now.includes(id)).join(' '));
    if (!gone) return;
    const timer = window.setTimeout(() => setAway(gone), GONE_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [gone]);
  return useMemo(() => new Set(away.split(' ').filter(Boolean)), [away]);
}

/** True once the game has waited this long for the same thing. `step` is null while nobody has to act. */
export function useSlowStep(step: string | null, ms: number): boolean {
  const [slow, setSlow] = useState<string | null>(null);
  useEffect(() => {
    if (step === null) return;
    const timer = window.setTimeout(() => setSlow(step), ms);
    // The next wait starts from zero, also when it is for the same people again.
    return () => { window.clearTimeout(timer); setSlow(null); };
  }, [step, ms]);
  return step !== null && slow === step;
}
