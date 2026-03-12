import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { ActionDrawer } from '../components/operations-shell/ActionDrawer';
import { FeedbackLane } from '../components/operations-shell/FeedbackLane';
import { QueuePanel } from '../components/operations-shell/QueuePanel';
import { SummaryBand } from '../components/operations-shell/SummaryBand';
import { ActionFooter } from '../components/ui/ActionFooter';
import { DrawerSection } from '../components/ui/DrawerSection';
import { InlineAlert } from '../components/ui/InlineAlert';
import { MetricCard } from '../components/ui/MetricCard';

const meta: Meta = {
  title: 'Patterns/Record Browser Shell/Queue + Drawer Variant',
  parameters: {
    layout: 'fullscreen',
  },
};

export default meta;

type Story = StoryObj;

export const QueueWithDrawer: Story = {
  render: () => {
    const [open, setOpen] = useState(true);

    return (
      <div className="f-min-h-screen f-bg-canvas f-p-6">
        <QueuePanel>
          <SummaryBand>
            <div className="f-grid f-grid-cols-2 xl:f-grid-cols-4 f-gap-3">
              <MetricCard label="Total" value={284} />
              <MetricCard label="Needs attention" value={29} tone="warning" />
              <MetricCard label="Eligible now" value={52} tone="success" />
              <MetricCard label="Failed" value={5} tone="danger" />
            </div>
            <div className="f-flex f-gap-2 f-flex-wrap">
              <button type="button" className="f-btn--secondary" onClick={() => setOpen(true)}>
                Open drawer
              </button>
              <button type="button" className="f-btn--ghost">
                Open in Twenty
              </button>
            </div>
          </SummaryBand>

          <FeedbackLane>
            <InlineAlert tone="info" role="status" message="Demo shell story for queue + drawer pattern." />
          </FeedbackLane>

          <section className="f-card f-p-4">
            <p className="f-m-0 f-text-sm f-text-slate-600">
              Queue content intentionally simplified in this shell story.
            </p>
          </section>
        </QueuePanel>

        <ActionDrawer open={open} onClose={() => setOpen(false)} width="wide" ariaLabel="Storybook demo drawer">
          <div className="drawer-header">
            <div>
              <p className="f-text-xs f-uppercase f-tracking-[0.08em] f-text-slate-500 f-m-0">Review</p>
              <h3 className="f-text-xl f-font-semibold f-text-ink f-m-0">Staging record</h3>
            </div>
            <button type="button" className="f-btn--ghost" onClick={() => setOpen(false)}>
              Close
            </button>
          </div>

          <DrawerSection title="Overview">
            <p className="f-m-0 f-text-sm f-text-slate-700">
              Demonstrates our reusable drawer composition for operational pages.
            </p>
          </DrawerSection>

          <DrawerSection title="Diagnostics">
            <InlineAlert tone="warning" role="alert" message="2 validation blockers still unresolved." />
          </DrawerSection>

          <ActionFooter
            left={<button type="button" className="f-btn--ghost">Reset</button>}
            right={
              <>
                <button type="button" className="f-btn--secondary">Ready to process</button>
                <button type="button" className="f-btn--primary">Process now</button>
              </>
            }
          />
        </ActionDrawer>
      </div>
    );
  },
};
