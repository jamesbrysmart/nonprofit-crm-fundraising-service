import { useStagingQueueController, STAGING_QUEUE_COLUMN_OPTIONS, STAGING_QUEUE_SORT_OPTIONS } from '../../hooks/useStagingQueueController';
import { GiftStagingDrawer } from './GiftStagingDrawer';
import { StagingQueueSummary } from './StagingQueueSummary';
import { StagingQueueTable } from './StagingQueueTable';
import { QueuePanel } from '../operations-shell/QueuePanel';
import { PaginationControls } from '../ui/PaginationControls';

export function StagingQueue(): JSX.Element {
  const controller = useStagingQueueController();

  return (
    <>
      <QueuePanel>
        <StagingQueueSummary
          statusSummary={controller.statusSummary}
          searchValue={controller.searchValue}
          onSearchChange={controller.setSearchValue}
          sortValue={controller.sortValue}
          sortOptions={STAGING_QUEUE_SORT_OPTIONS}
          onSortChange={(value) => controller.applyFilter({ sort: value })}
          columnOptions={STAGING_QUEUE_COLUMN_OPTIONS}
          visibleColumns={controller.visibleColumns}
          onToggleColumn={controller.toggleColumn}
          intakeSummary={controller.intakeSummary}
          batchSummary={controller.batchSummary}
          batchDiagnosticsSummary={controller.batchDiagnosticsSummary}
          activeIntakeSources={controller.activeIntakeSources}
          activeBatchId={controller.activeBatchId}
          batchInboxOpen={controller.batchInboxOpen}
          hasActiveFilters={controller.hasActiveFilters}
          actionError={controller.actionError}
          loading={controller.loading}
          isRefreshing={controller.isRefreshing}
          refresh={controller.refresh}
          onClearFilters={controller.handleClearFilters}
          onToggleIntakeSource={controller.handleSelectIntakeSource}
          onSelectBatch={controller.handleSelectBatch}
          showDuplicatesOnly={controller.showDuplicatesOnly}
          highValueOnly={controller.highValueOnly}
          includeProcessed={controller.includeProcessed}
          activeBatchLabel={controller.activeBatchLabel}
          activeBatchNeedsDonorMatchCount={controller.activeBatchNeedsDonorMatchCount}
          batchDonorMatchRun={controller.batchDonorMatchRun}
          batchDonorMatchBusy={controller.batchDonorMatchBusy}
          batchProcessRun={controller.batchProcessRun}
          batchProcessBusy={controller.batchProcessBusy}
          onToggleBatchInbox={() => controller.setBatchInboxOpen((prev) => !prev)}
          onToggleDuplicates={controller.toggleDuplicatesFilter}
          onToggleHighValue={controller.toggleHighValueFilter}
          onToggleIncludeProcessed={() => controller.setIncludeProcessed((prev) => !prev)}
          onExitBatchScope={controller.handleExitBatchScope}
          onRunDonorMatch={() => {
            void controller.runActiveBatchDonorMatch();
          }}
          onProcessBatch={() => {
            void controller.processActiveBatch();
          }}
        />

        <StagingQueueTable
          rows={controller.displayRows}
          loading={controller.loading}
          error={controller.error}
          hasActiveFilters={controller.hasActiveFilters}
          onOpenBatch={controller.handleSelectBatch}
          onReview={(id) => controller.openDrawer(id)}
          onMarkReady={(id) => {
            void controller.markReady(id);
          }}
          onProcess={(id) => {
            void controller.processNow(id);
          }}
          onRetry={(id) => {
            void controller.retryProcessing(id);
          }}
          processingIds={controller.processingIds}
          visibleColumns={controller.visibleColumns}
        />

        {!controller.loading && !controller.error ? (
          <PaginationControls
            page={controller.currentPage}
            pageSize={controller.pageSize}
            totalItems={controller.filteredRowsCount}
            onPageChange={controller.setPage}
            onPageSizeChange={controller.setPageSize}
            itemLabel="records"
          />
        ) : null}
      </QueuePanel>

      <GiftStagingDrawer
        stagingId={controller.selectedStagingId}
        focus={controller.drawerFocus}
        onClose={controller.closeDrawer}
        onRefreshList={() => {
          void controller.refresh();
        }}
      />
    </>
  );
}
