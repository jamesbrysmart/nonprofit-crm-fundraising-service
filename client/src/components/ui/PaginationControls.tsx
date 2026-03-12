import { cn } from './cn';

type PaginationControlsProps = {
  page: number;
  pageSize: number;
  totalItems: number;
  onPageChange(page: number): void;
  onPageSizeChange?(pageSize: number): void;
  pageSizeOptions?: number[];
  itemLabel?: string;
  className?: string;
};

export function PaginationControls({
  page,
  pageSize,
  totalItems,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 25, 50],
  itemLabel = 'records',
  className,
}: PaginationControlsProps): JSX.Element {
  const safePageSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const startIndex = totalItems === 0 ? 0 : (currentPage - 1) * safePageSize + 1;
  const endIndex = totalItems === 0 ? 0 : Math.min(totalItems, currentPage * safePageSize);

  return (
    <div
      className={cn(
        'f-flex f-flex-col sm:f-flex-row sm:f-items-center sm:f-justify-between f-gap-2.5 f-rounded-xl f-border f-border-slate-200 f-bg-white f-px-3 f-py-2',
        className,
      )}
    >
      <div className="f-flex f-flex-col sm:f-flex-row sm:f-items-center f-gap-2.5">
        <p className="f-m-0 f-text-xs f-text-slate-600">
          {totalItems === 0
            ? `No ${itemLabel}`
            : `Showing ${startIndex}-${endIndex} of ${totalItems} ${itemLabel}`}
        </p>
        {onPageSizeChange ? (
          <label className="f-flex f-items-center f-gap-2 f-text-xs f-text-slate-600">
            <span>Rows</span>
            <select
              className="f-input f-min-w-[88px] f-h-9"
              value={safePageSize}
              onChange={(event) => onPageSizeChange(Number.parseInt(event.target.value, 10))}
            >
              {pageSizeOptions.map((option) => (
                <option key={option} value={option}>
                  {option} / page
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      <div className="f-flex f-items-center f-gap-2">
        <button
          type="button"
          className="f-btn--ghost f-px-2.5 f-py-1.5"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage <= 1}
        >
          Previous
        </button>
        <span className="f-text-xs f-font-medium f-text-slate-700">
          Page {currentPage} of {totalPages}
        </span>
        <button
          type="button"
          className="f-btn--ghost f-px-2.5 f-py-1.5"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage >= totalPages}
        >
          Next
        </button>
      </div>
    </div>
  );
}
