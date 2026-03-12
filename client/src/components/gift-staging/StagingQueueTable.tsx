import { statusToneClass } from './queueStatusTone';
import type { QueueRow } from './stagingQueueUtils';
import { DataQueueTable } from '../ui/DataQueueTable';
import { EmptyState } from '../ui/EmptyState';
import { ErrorState } from '../ui/ErrorState';
import { operationsVisual } from '../ui/operationsVisual';
import { RowActionCell } from '../ui/RowActionCell';

interface QueueTableProps {
  rows: QueueRow[];
  loading: boolean;
  error: string | null;
  hasActiveFilters?: boolean;
  onOpenBatch(batchId: string): void;
  onReview(id: string): void;
  onMarkReady(id: string): void;
  onProcess(id: string): void;
  onRetry(id: string): void;
  processingIds: Record<string, 'mark-ready' | 'process'>;
  visibleColumns: string[];
}

export function StagingQueueTable({
  rows,
  loading,
  error,
  hasActiveFilters = false,
  onOpenBatch,
  onReview,
  onMarkReady,
  onProcess,
  onRetry,
  processingIds,
  visibleColumns,
}: QueueTableProps): JSX.Element {
  if (loading) {
    return <EmptyState message="Loading staging records…" />;
  }

  if (error) {
    return <ErrorState message={error} />;
  }

  if (rows.length === 0) {
    return (
      <EmptyState
        message={
          hasActiveFilters
            ? 'No staging records match current filters.'
            : 'No staging records found.'
        }
      />
    );
  }

  const headerCell = operationsVisual.table.headerCell;
  const dataCell = operationsVisual.table.dataCell;
  const showColumn = (key: string) => visibleColumns.includes(key);
  const columnWidths: Record<string, string> = {
    donor: 'f-w-[28%]',
    amount: 'f-w-[8rem]',
    giftDate: 'f-w-[7.5rem]',
    eligibility: 'f-w-[24%]',
    source: 'f-w-[14%]',
    actions: 'f-w-[10rem]',
  };
  const columnWidth = (key: string) => columnWidths[key] ?? '';

  return (
    <DataQueueTable>
      <thead>
        <tr>
          {showColumn('donor') ? (
            <th scope="col" className={`${headerCell} ${columnWidth('donor')}`}>
              Donor
            </th>
          ) : null}
          {showColumn('amount') ? (
            <th scope="col" className={`${headerCell} ${columnWidth('amount')}`}>
              Amount
            </th>
          ) : null}
          {showColumn('giftDate') ? (
            <th scope="col" className={`${headerCell} ${columnWidth('giftDate')} f-whitespace-nowrap`}>
              Gift date
            </th>
          ) : null}
          {showColumn('eligibility') ? (
            <th scope="col" className={`${headerCell} ${columnWidth('eligibility')}`}>
              State / next step
            </th>
          ) : null}
          {showColumn('source') ? (
            <th scope="col" className={`${headerCell} ${columnWidth('source')}`}>
              Context
            </th>
          ) : null}
          {showColumn('alerts') ? (
            <th scope="col" className={headerCell}>
              Flags
            </th>
          ) : null}
          {showColumn('actions') ? (
            <th scope="col" className={`${headerCell} ${columnWidth('actions')} f-text-right`}>
              Actions
            </th>
          ) : null}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr
            key={row.id}
            className={`${operationsVisual.table.row} ${row.isHighValue ? operationsVisual.table.highValueRow : 'f-bg-white'}`}
          >
            {showColumn('donor') ? (
              <td className={dataCell}>
                <div className="f-flex f-items-center f-gap-2 f-min-w-0">
                  <span className="f-truncate">{row.donorSummary}</span>
                  <span
                    className={
                      row.donorStateTone === 'success'
                        ? 'f-badge f-bg-emerald-100 f-text-emerald-800'
                        : row.donorStateTone === 'warning'
                          ? 'f-badge f-bg-amber-100 f-text-amber-800'
                          : 'f-badge f-bg-slate-100 f-text-slate-700'
                    }
                  >
                    {row.donorStateLabel}
                  </span>
                </div>
              </td>
            ) : null}
            {showColumn('amount') ? (
              <td className={dataCell}>
                <div className="f-flex f-items-center f-gap-2 f-whitespace-nowrap">
                  <span className="f-font-semibold">{row.formattedAmount}</span>
                  {row.intentLabel ? (
                    <span className="f-badge f-bg-slate-100 f-text-slate-600 f-text-xs f-font-semibold">
                      {row.intentLabel}
                    </span>
                  ) : null}
                </div>
              </td>
            ) : null}
            {showColumn('giftDate') ? (
              <td className={`${dataCell} f-whitespace-nowrap`}>{row.formattedGiftDate}</td>
            ) : null}
            {showColumn('eligibility') ? (
              <td className={dataCell}>
                <div className="f-flex f-items-center f-gap-2 f-min-w-0">
                  <span className={statusToneClass(row.statusMeta.tone)}>
                    {row.statusMeta.label}
                  </span>
                  <span className="f-truncate f-text-xs f-text-slate-600">{row.reviewSummary}</span>
                </div>
              </td>
            ) : null}
            {showColumn('source') ? (
              <td className={dataCell}>
                <div className="f-flex f-items-center f-gap-2 f-flex-wrap">
                  <span>{row.intakeSource ?? '—'}</span>
                  {row.giftBatchId ? (
                    <button
                      type="button"
                      className="f-badge f-bg-slate-200 f-text-ink hover:f-bg-slate-300"
                      onClick={() => onOpenBatch(row.giftBatchId!)}
                    >
                      {row.giftBatchLabel ?? row.giftBatchId}
                    </button>
                  ) : null}
                  {row.recurringAgreementId ? (
                    <span className="f-text-xs f-text-slate-500">Recurring</span>
                  ) : null}
                  {row.isHighValue ? (
                    <span className="f-text-xs f-text-slate-500">High value</span>
                  ) : null}
                </div>
              </td>
            ) : null}
            {showColumn('actions') ? (
              <RowActionCell>
                <button
                  type="button"
                  className="f-btn--secondary"
                  onClick={() => onReview(row.id)}
                >
                  Review
                </button>
                {row.processingStatus === 'process_failed' ? (
                  <button
                    type="button"
                    className="f-btn--secondary"
                    onClick={() => onRetry(row.id)}
                    disabled={processingIds[row.id] !== undefined}
                  >
                    Retry
                  </button>
                ) : row.processingStatus === 'ready_for_process' ? (
                  <button
                    type="button"
                    className="f-btn--primary"
                    onClick={() => onProcess(row.id)}
                    disabled={processingIds[row.id] === 'process'}
                  >
                    {processingIds[row.id] === 'process' ? 'Processing…' : 'Process now'}
                  </button>
                ) : row.processingStatus === 'processed' ? null : (
                  <button
                    type="button"
                    className="f-btn--ghost"
                    onClick={() => onMarkReady(row.id)}
                    disabled={processingIds[row.id] === 'mark-ready'}
                  >
                    {processingIds[row.id] === 'mark-ready' ? 'Marking…' : 'Mark ready'}
                  </button>
                )}
              </RowActionCell>
            ) : null}
          </tr>
        ))}
      </tbody>
    </DataQueueTable>
  );
}
