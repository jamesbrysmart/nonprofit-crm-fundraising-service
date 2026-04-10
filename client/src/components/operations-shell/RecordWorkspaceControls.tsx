import type { ReactNode } from 'react';
import { cn } from '../ui/cn';

type RecordWorkspaceControlsProps = {
  filters?: ReactNode;
  sort?: ReactNode;
  search?: ReactNode;
  className?: string;
  filtersClassName?: string;
  sortClassName?: string;
  searchClassName?: string;
};

export function RecordWorkspaceControls({
  filters,
  sort,
  search,
  className,
  filtersClassName,
  sortClassName,
  searchClassName,
}: RecordWorkspaceControlsProps): JSX.Element {
  return (
    <div
      className={cn(
        'f-grid f-grid-cols-1 lg:f-grid-cols-[minmax(0,1.4fr)_minmax(180px,0.7fr)_minmax(220px,0.9fr)] f-gap-2',
        className,
      )}
    >
      <div className={filtersClassName}>{filters}</div>
      <div className={sortClassName}>{sort}</div>
      <div className={searchClassName}>{search}</div>
    </div>
  );
}
