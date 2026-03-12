import type { ReactNode } from 'react';
import { cn } from './cn';
import { operationsVisual } from './operationsVisual';

type RowActionCellProps = {
  children: ReactNode;
  className?: string;
};

export function RowActionCell({ children, className }: RowActionCellProps): JSX.Element {
  return (
    <td
      className={cn(
        operationsVisual.table.actionCell,
        className,
      )}
    >
      <div className="f-flex f-flex-nowrap f-justify-end f-gap-2">{children}</div>
    </td>
  );
}
