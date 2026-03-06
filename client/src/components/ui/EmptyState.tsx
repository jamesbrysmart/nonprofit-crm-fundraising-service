import { cn } from './cn';

type EmptyStateProps = {
  message: string;
  className?: string;
};

export function EmptyState({ message, className }: EmptyStateProps): JSX.Element {
  return <div className={cn('f-state-block', className)}>{message}</div>;
}
