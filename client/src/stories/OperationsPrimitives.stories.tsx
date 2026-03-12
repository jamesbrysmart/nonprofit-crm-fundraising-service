import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { FilterChipGroup } from '../components/ui/FilterChipGroup';
import { InlineAlert } from '../components/ui/InlineAlert';
import { MetricCard } from '../components/ui/MetricCard';

const meta: Meta = {
  title: 'Foundations/Primitives',
  parameters: {
    layout: 'padded',
  },
};

export default meta;

type Story = StoryObj;

export const Metrics: Story = {
  render: () => (
    <div className="f-grid f-grid-cols-1 md:f-grid-cols-2 xl:f-grid-cols-4 f-gap-3">
      <MetricCard label="Total" value={284} hint="Current queue size" />
      <MetricCard label="Needs attention" value={29} tone="warning" hint="Blockers present" />
      <MetricCard label="Processed" value={198} tone="success" hint="Last 7 days" />
      <MetricCard label="Failed" value={5} tone="danger" hint="Requires retry" />
    </div>
  ),
};

export const Chips: Story = {
  render: () => {
    const [active, setActive] = useState<string>('all');

    return (
      <FilterChipGroup
        items={[
          { id: 'all', label: 'All', count: 284, active: active === 'all', onClick: () => setActive('all') },
          { id: 'duplicates', label: 'Duplicates', count: 29, active: active === 'duplicates', onClick: () => setActive('duplicates') },
          { id: 'high-value', label: 'High value', count: 44, active: active === 'high-value', onClick: () => setActive('high-value') },
          { id: 'failed', label: 'Failed', count: 5, active: active === 'failed', onClick: () => setActive('failed') },
        ]}
      />
    );
  },
};

export const AlertsAndStates: Story = {
  render: () => (
    <div className="f-space-y-3 f-max-w-3xl">
      <InlineAlert tone="info" role="status" message="Queue refreshed 2 minutes ago." />
      <InlineAlert tone="success" role="status" message="Processed 8 gifts from selected batch." />
      <InlineAlert tone="warning" role="alert" message="2 records have low identity confidence." />
      <InlineAlert tone="error" role="alert" message="Batch processing run failed to start." />
      <EmptyState message="No staging records match current filters." />
      <ErrorState message="Unable to load staging records right now." />
    </div>
  ),
};
