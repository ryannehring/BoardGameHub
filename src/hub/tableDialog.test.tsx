import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { DialogPeekContext, TableDialog } from './TableDialog';
import {
  DialogPeekContext as SpiritDialogPeekContext,
  TableDialog as SpiritTableDialog,
} from '../games/spirit-island/components/TableDialog';
import { RollingCustomDie, RollingDie } from './RollingDie';

describe('TableDialog', () => {
  it('renders a native dialog with default hub classes, aria-label, maxWidth, and children', () => {
    const html = renderToStaticMarkup(
      <TableDialog label="Card Details" maxWidth={480}>
        <p>Inspect body</p>
      </TableDialog>,
    );

    expect(html).toContain('<dialog');
    expect(html).toContain('class="bgh-dialog"');
    expect(html).toContain('aria-label="Card Details"');
    expect(html).toContain('max-width:480px');
    expect(html).toContain('<p>Inspect body</p>');
    expect(html).not.toContain('Peek Board');
  });

  it('renders Peek Board button with P keycap when DialogPeekContext is provided', () => {
    const html = renderToStaticMarkup(
      <DialogPeekContext.Provider value={() => {}}>
        <TableDialog labelledBy="choice-title" peekLabel="Inspect Map">
          <h2 id="choice-title">Choose a card</h2>
        </TableDialog>
      </DialogPeekContext.Provider>,
    );

    expect(html).toContain('aria-labelledby="choice-title"');
    expect(html).toContain('class="bgh-dialog-peek"');
    expect(html).toContain('Inspect Map');
    expect(html).toContain('<kbd class="bgh-dialog-kbd">P</kbd>');
  });

  it('preserves Spirit Island default classes via the wrapper component', () => {
    expect(SpiritDialogPeekContext).toBe(DialogPeekContext);

    const html = renderToStaticMarkup(
      <SpiritDialogPeekContext.Provider value={() => {}}>
        <SpiritTableDialog label="Spirit Choice">
          <span>Choose power</span>
        </SpiritTableDialog>
      </SpiritDialogPeekContext.Provider>,
    );

    expect(html).toContain('class="modal-card si-choice-dialog"');
    expect(html).toContain('class="si-ph-peek"');
    expect(html).toContain('<kbd class="si-kbd">P</kbd>');
  });
});

describe('RollingDie & RollingCustomDie', () => {
  it('renders RollingDie with accessible role and label reflecting used/selected states', () => {
    const normal = renderToStaticMarkup(<RollingDie value={5} />);
    expect(normal).toContain('role="img"');
    expect(normal).toContain('aria-label="Die showing 5"');

    const selected = renderToStaticMarkup(<RollingDie value={3} selected />);
    expect(selected).toContain('aria-label="Die showing 3 (selected)"');

    const used = renderToStaticMarkup(<RollingDie value={6} used selected />);
    expect(used).toContain('aria-label="Die showing 6 (used)"');
  });

  it('renders RollingCustomDie with accessible role and label with or without outcomeLabel', () => {
    const faces = ['hit', 'retreat', 'miss'] as const;
    const images = {
      hit: '/assets/test/hit.webp',
      retreat: '/assets/test/retreat.webp',
      miss: '/assets/test/miss.webp',
    };

    const plain = renderToStaticMarkup(
      <RollingCustomDie value="retreat" allFaces={faces} faceImages={images} />,
    );
    expect(plain).toContain('role="img"');
    expect(plain).toContain('aria-label="retreat"');
    expect(plain).toContain('src="/assets/test/retreat.webp"');

    const withOutcome = renderToStaticMarkup(
      <RollingCustomDie
        value="hit"
        allFaces={faces}
        faceImages={images}
        outcome="hit"
        outcomeLabel="HIT!"
      />,
    );
    expect(withOutcome).toContain('aria-label="hit (HIT!)"');
    expect(withOutcome).toContain('>HIT!<');
  });
});
