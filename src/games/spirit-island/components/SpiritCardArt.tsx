import type { SpiritId } from '../engine/types';

/** The Spirit's own emblem, for its cards that have no illustration. */
export function SpiritCardArt({ id, className }: { id: SpiritId; className?: string }) {
  return <svg className={className} viewBox="0 120 600 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <image href={import.meta.env.BASE_URL + 'assets/spirit-island/portraits/' + id + '.webp'} width="600" height="784" preserveAspectRatio="none" />
  </svg>;
}
