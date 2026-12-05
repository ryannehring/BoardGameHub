import { lazy, Suspense, useState } from 'react';
import { BookOpen } from 'lucide-react';

const WorkshopCollection = lazy(() => import('./WorkshopCollection'));

export function WorkshopButton() {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="btn btn-ghost btn-sm si-workshop-button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <BookOpen size={15} /> Workshop collection
    </button>
    {open && <Suspense fallback={<span role="status" className="sr-only">Opening collection…</span>}>
      <WorkshopCollection onClose={() => setOpen(false)} />
    </Suspense>}
  </>;
}
