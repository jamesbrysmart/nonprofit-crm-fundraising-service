import type { Meta, StoryObj } from '@storybook/react';
import { DataQueueTable } from '../components/ui/DataQueueTable';
import { RowActionCell } from '../components/ui/RowActionCell';
import { statusToneClass } from '../components/gift-staging/queueStatusTone';

const meta: Meta = {
  title: 'Patterns/Record Browser Shell/Queue Table Example',
  parameters: {
    layout: 'padded',
  },
};

export default meta;

type Story = StoryObj;

export const Default: Story = {
  render: () => {
    const headerCell =
      'f-text-left f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500 f-border-b f-border-slate-200 f-bg-slate-50/80 f-py-3 f-px-3';
    const dataCell =
      'f-border-b f-border-slate-100 f-px-3 f-py-4 f-align-top f-text-sm f-text-slate-800';

    return (
      <DataQueueTable>
        <thead>
          <tr>
            <th className={headerCell}>Staging ID</th>
            <th className={headerCell}>Donor</th>
            <th className={headerCell}>Amount</th>
            <th className={headerCell}>Eligibility / needs</th>
            <th className={`${headerCell} f-text-right`}>Actions</th>
          </tr>
        </thead>
        <tbody>
          <tr className="f-transition-colors hover:f-bg-slate-50/80">
            <td className={dataCell}>
              <code className="f-inline-flex f-font-mono f-text-xs f-bg-slate-100 f-text-slate-700 f-rounded f-px-2 f-py-0.5">
                stg_01
              </code>
            </td>
            <td className={dataCell}>Sam Example · &lt;sam@example.org&gt; · ID person_01</td>
            <td className={dataCell}>
              <span className="f-font-semibold">£250.00</span>
            </td>
            <td className={dataCell}>
              <span className={statusToneClass('success')}>Eligible now</span>
            </td>
            <RowActionCell>
              <button type="button" className="f-btn--secondary">Review</button>
              <button type="button" className="f-btn--primary">Process now</button>
            </RowActionCell>
          </tr>
          <tr className="f-bg-amber-50/45 f-transition-colors hover:f-bg-slate-50/80">
            <td className={dataCell}>
              <code className="f-inline-flex f-font-mono f-text-xs f-bg-slate-100 f-text-slate-700 f-rounded f-px-2 f-py-0.5">
                stg_02
              </code>
            </td>
            <td className={dataCell}>Pending donor resolution</td>
            <td className={dataCell}>
              <span className="f-font-semibold">£10,000.00</span>
            </td>
            <td className={dataCell}>
              <div className="f-flex f-flex-col f-gap-1">
                <span className={statusToneClass('warning')}>Needs attention</span>
                <span className="f-text-xs f-text-slate-600">Blockers: donor unresolved</span>
              </div>
            </td>
            <RowActionCell>
              <button type="button" className="f-btn--secondary">Review</button>
              <button type="button" className="f-btn--ghost">Mark ready</button>
            </RowActionCell>
          </tr>
        </tbody>
      </DataQueueTable>
    );
  },
};
