import { TableDialog as HubTableDialog, DialogPeekContext, type TableDialogProps } from '../../../hub/TableDialog';

export { DialogPeekContext };

/** Spirit Island wrapper preserving its existing styling & Peek button classes. */
export function TableDialog({
  className = 'modal-card si-choice-dialog',
  peekButtonClassName = 'si-ph-peek',
  peekKbdClassName = 'si-kbd',
  ...props
}: TableDialogProps) {
  return (
    <HubTableDialog
      className={className}
      peekButtonClassName={peekButtonClassName}
      peekKbdClassName={peekKbdClassName}
      {...props}
    />
  );
}
