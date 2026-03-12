import type { ReactNode } from 'react';
import { cn } from '../ui/cn';
import { operationsVisual } from '../ui/operationsVisual';

type SummaryBandProps = {
  children: ReactNode;
  className?: string;
};

export function SummaryBand({ children, className }: SummaryBandProps): JSX.Element {
  return <div className={cn(operationsVisual.shell.summaryBand, className)}>{children}</div>;
}
