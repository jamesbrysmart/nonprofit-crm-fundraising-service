import type { ReactNode } from 'react';
import { cn } from './cn';

type ActionFooterProps = {
  left?: ReactNode;
  right?: ReactNode;
  className?: string;
};

export function ActionFooter({ left, right, className }: ActionFooterProps): JSX.Element {
  return (
    <footer className={cn('drawer-footer', className)}>
      <div className="drawer-footer-group">{left}</div>
      <div className="drawer-footer-group">{right}</div>
    </footer>
  );
}
