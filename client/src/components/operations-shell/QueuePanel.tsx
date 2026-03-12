import type { ReactNode } from 'react';
import { cn } from '../ui/cn';
import { operationsVisual } from '../ui/operationsVisual';

type QueuePanelProps = {
  children: ReactNode;
  className?: string;
};

export function QueuePanel({ children, className }: QueuePanelProps): JSX.Element {
  return <section className={cn(operationsVisual.shell.queuePanel, className)}>{children}</section>;
}
