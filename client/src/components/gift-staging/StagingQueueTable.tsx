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

  return (
    <DataQueueTable>
      <thead>
        <tr>
          {showColumn('stagingId') ? (
            <th scope="col" className={headerCell}>
              Staging ID
            </th>
          ) : null}
          {showColumn('donor') ? (
            <th scope="col" className={headerCell}>
              Donor
            </th>
          ) : null}
          {showColumn('amount') ? (
            <th scope="col" className={headerCell}>
              Amount
            </th>
          ) : null}
          {showColumn('updated') ? (
            <th scope="col" className={headerCell}>
              Updated
            </th>
          ) : null}
          {showColumn('eligibility') ? (
            <th scope="col" className={headerCell}>
              Eligibility / needs
            </th>
          ) : null}
          {showColumn('source') ? (
            <th scope="col" className={headerCell}>
              Source
            </th>
          ) : null}
          {showColumn('alerts') ? (
            <th scope="col" className={headerCell}>
              Alerts
            </th>
          ) : null}
          {showColumn('actions') ? (
            <th scope="col" className={`${headerCell} f-text-right`}>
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
            {showColumn('stagingId') ? (
              <td className={dataCell}>
                <code className="f-inline-flex f-font-mono f-text-xs f-bg-slate-100 f-text-slate-700 f-rounded f-px-2 f-py-0.5">
                  {row.id}
                </code>
              </td>
            ) : null}
            {showColumn('donor') ? <td className={dataCell}>{row.donorSummary}</td> : null}
            {showColumn('amount') ? (
              <td className={dataCell}>
                <div className="f-flex f-items-center f-gap-2 f-flex-wrap">
                  <span className="f-font-semibold">{row.formattedAmount}</span>
                  {row.intentLabel ? (
                    <span className="f-badge f-bg-slate-100 f-text-slate-600 f-text-xs f-font-semibold">
                      {row.intentLabel}
                    </span>
                  ) : null}
                </div>
              </td>
            ) : null}
            {showColumn('updated') ? <td className={dataCell}>{row.formattedDate}</td> : null}
            {showColumn('eligibility') ? (
              <td className={dataCell}>
                <div className="f-flex f-flex-col f-gap-1">
                  <span className={statusToneClass(row.eligibilityMeta.tone)}>
                    {row.eligibilityMeta.label}
                  </span>
                  {row.eligibilityMeta.label === 'Process failed' && row.errorDetail ? (
                    <span className={statusToneClass('danger')}>
                      {typeof row.errorDetail === 'string'
                        ? row.errorDetail
                        : JSON.stringify(row.errorDetail)}
                    </span>
                  ) : null}
                  {row.blockerLabels.length > 0 ? (
                    <span className="f-text-xs f-text-slate-600">
                      Blockers: {row.blockerLabels.slice(0, 2).join(', ')}
                      {row.blockerLabels.length > 2
                        ? ` +${row.blockerLabels.length - 2} more`
                        : ''}
                    </span>
                  ) : null}
                  {row.warningLabels.length > 0 ? (
                    <span className="f-text-xs f-text-slate-600">
                      Warnings: {row.warningLabels.length}
                    </span>
                  ) : null}
                  {row.identityConfidenceLabel ? (
                    <span className="f-text-xs f-text-slate-500">
                      {row.identityConfidenceLabel}
                    </span>
                  ) : null}
                  {row.receiptMeta ? (
                    <span
                      className={statusToneClass(
                        row.receiptMeta.tone === 'danger'
                          ? 'danger'
                          : row.receiptMeta.tone === 'warning'
                            ? 'warning'
                            : row.receiptMeta.tone === 'success'
                              ? 'success'
                              : 'info',
                      )}
                    >
                      {row.receiptMeta.label}
                      {row.receiptMeta.policy ? ` (${row.receiptMeta.policy})` : ''}
                    </span>
                  ) : null}
                </div>
              </td>
            ) : null}
            {showColumn('source') ? (
              <td className={dataCell}>
                <div className="f-flex f-items-center f-gap-2 f-flex-wrap">
                  <span>{row.intakeSource ?? '—'}</span>
                  {row.giftBatchId ? (
                    <span className="f-badge f-bg-slate-200 f-text-ink">
                      {row.giftBatchLabel ?? row.giftBatchId}
                    </span>
                  ) : null}
                </div>
              </td>
            ) : null}
            {showColumn('alerts') ? (
              <td className={dataCell}>
                {row.alertFlags.length === 0 ? (
                  '—'
                ) : (
                  <div className="f-flex f-flex-wrap f-gap-1.5">
                    {row.alertFlags.map((alert) => (
                      <span
                        key={alert}
                        className="f-inline-flex f-items-center f-rounded-full f-bg-amber-100 f-text-amber-800 f-text-xs f-font-medium f-px-2.5 f-py-0.5"
                      >
                        {alert}
                      </span>
                    ))}
                  </div>
                )}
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
                <button
                  type="button"
                  className="f-btn--ghost"
                  onClick={() => onMarkReady(row.id)}
                  disabled={processingIds[row.id] === 'mark-ready'}
                >
                  {processingIds[row.id] === 'mark-ready' ? 'Marking…' : 'Mark ready'}
                </button>
                {row.statusMeta.label === 'Ready to process' ? (
                  <button
                    type="button"
                    className="f-btn--primary"
                    onClick={() => onProcess(row.id)}
                    disabled={processingIds[row.id] === 'process'}
                  >
                    {processingIds[row.id] === 'process' ? 'Processing…' : 'Process now'}
                  </button>
                ) : null}
                {row.statusMeta.label === 'Process failed' ? (
                  <button
                    type="button"
                    className="f-btn--secondary"
                    onClick={() => onRetry(row.id)}
                    disabled={processingIds[row.id] !== undefined}
                  >
                    Retry
                  </button>
                ) : null}
              </RowActionCell>
            ) : null}
          </tr>
        ))}
      </tbody>
    </DataQueueTable>
  );
}
