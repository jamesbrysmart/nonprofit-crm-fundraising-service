import type { ReactNode } from 'react';
import { cn } from './cn';

type DrawerSectionProps = {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
};

export function DrawerSection({
  title,
  action,
  children,
  className,
}: DrawerSectionProps): JSX.Element {
  return (
    <section className={cn('drawer-section', className)}>
      {title || action ? (
        <div className="drawer-section-header">
          {typeof title === 'string' ? <h4>{title}</h4> : title}
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}
