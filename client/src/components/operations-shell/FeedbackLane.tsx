import type { ReactNode } from 'react';
import { cn } from '../ui/cn';
import { operationsVisual } from '../ui/operationsVisual';

type FeedbackLaneProps = {
  children: ReactNode;
  className?: string;
};

export function FeedbackLane({ children, className }: FeedbackLaneProps): JSX.Element {
  return <div className={cn(operationsVisual.shell.feedbackLane, className)}>{children}</div>;
}
