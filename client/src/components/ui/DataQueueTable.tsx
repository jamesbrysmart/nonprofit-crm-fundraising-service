import type { ReactNode } from 'react';
import { cn } from './cn';
import { operationsVisual } from './operationsVisual';

type DataQueueTableProps = {
  children: ReactNode;
  className?: string;
};

export function DataQueueTable({ children, className }: DataQueueTableProps): JSX.Element {
  return (
    <div className={cn(operationsVisual.table.frame, className)}>
      <table className={operationsVisual.table.table}>{children}</table>
    </div>
  );
}
