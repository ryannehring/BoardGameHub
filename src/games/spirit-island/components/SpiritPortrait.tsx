import type { SpiritId } from '../engine/types';

export function SpiritPortrait({ id }: { id: SpiritId }) {
  return <img className="si-portrait" src={import.meta.env.BASE_URL + 'assets/spirit-island/portraits/' + id + '.webp'} alt="" />;
}
