import type { ReactNode } from 'react';
import { cn } from '../ui/cn';

type RecordWorkspaceHeaderProps = {
  title: ReactNode;
  description?: ReactNode;
  scopeLabel?: ReactNode;
  actions?: ReactNode;
  className?: string;
  contentClassName?: string;
  actionsClassName?: string;
};

export function RecordWorkspaceHeader({
  title,
  description,
  scopeLabel,
  actions,
  className,
  contentClassName,
  actionsClassName,
}: RecordWorkspaceHeaderProps): JSX.Element {
  return (
    <div className={cn('f-flex f-flex-col lg:f-flex-row lg:f-items-center lg:f-justify-between f-gap-3', className)}>
      <div className={cn('f-space-y-1', contentClassName)}>
        {scopeLabel ? (
          <p className="f-m-0 f-text-xs f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
            {scopeLabel}
          </p>
        ) : null}
        <h2 className="f-m-0 f-text-base f-font-semibold f-text-ink">{title}</h2>
        {description ? <p className="f-m-0 f-text-sm f-text-slate-600">{description}</p> : null}
      </div>

      {actions ? (
        <div className={cn('f-flex f-gap-2 f-flex-wrap', actionsClassName)}>
          {actions}
        </div>
      ) : null}
    </div>
  );
}
