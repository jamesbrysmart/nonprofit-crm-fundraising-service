import type { ReactNode } from 'react';
import { ErrorState } from '../ui/ErrorState';
import { EmptyState } from '../ui/EmptyState';
import { cn } from '../ui/cn';

type RecordResultsSurfaceProps = {
  loading: boolean;
  error?: string | null;
  isEmpty: boolean;
  loadingMessage: string;
  emptyMessage: string;
  children: ReactNode;
  header?: ReactNode;
  pagination?: ReactNode;
  className?: string;
  surfaceClassName?: string;
};

export function RecordResultsSurface({
  loading,
  error,
  isEmpty,
  loadingMessage,
  emptyMessage,
  children,
  header,
  pagination,
  className,
  surfaceClassName,
}: RecordResultsSurfaceProps): JSX.Element {
  const content = loading ? (
    <EmptyState message={loadingMessage} />
  ) : error ? (
    <ErrorState message={error} />
  ) : isEmpty ? (
    <EmptyState message={emptyMessage} />
  ) : (
    children
  );

  const paginationContent =
    !loading && !error && !isEmpty ? pagination : null;

  return (
    <div className={cn('f-space-y-4', className)}>
      {header || surfaceClassName ? (
        <section className={cn(surfaceClassName)}>
          {header}
          {content}
        </section>
      ) : (
        content
      )}
      {paginationContent}
    </div>
  );
}
