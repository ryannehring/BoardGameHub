import React from 'react';
import { X } from 'lucide-react';
import { TableDialog } from '../../hub/TableDialog';

/** Every pop-up of this game that is not a scene. */
export const HothDialog: React.FC<{ title: string; onClose: () => void; maxWidth?: number; className?: string; children: React.ReactNode }> = ({
  title, onClose, maxWidth = 560, className = '', children,
}) => (
  <div className="tc-theme" data-theme="ice">
    <TableDialog label={title} onDismiss={onClose} maxWidth={maxWidth} className={`bgh-dialog tc-dialog hoth-dialog ${className}`.trim()}>
      <header>
        <h2>{title}</h2>
        <button type="button" className="tc-close" onClick={onClose} aria-label={`Close: ${title}`}><X size={22} /></button>
      </header>
      {children}
    </TableDialog>
  </div>
);
