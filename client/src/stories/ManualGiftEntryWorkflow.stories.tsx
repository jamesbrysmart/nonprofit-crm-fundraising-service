import type { Meta, StoryObj } from '@storybook/react';
import { useMemo, useState } from 'react';
import { DonorContactCard } from '../components/manual-entry/DonorContactCard';
import {
  ClassifiedDuplicate,
  DonorSelectionPanel,
} from '../components/manual-entry/DonorSelectionPanel';
import { DuplicatePanel } from '../components/manual-entry/DuplicatePanel';
import { GiftBasicsCard } from '../components/manual-entry/GiftBasicsCard';
import { GiftTypeCard } from '../components/manual-entry/GiftTypeCard';
import { ManualGiftStatus } from '../components/manual-entry/ManualGiftStatus';
import { InlineAlert } from '../components/ui/InlineAlert';
import type { PersonDuplicate } from '../api/duplicates';
import type { DonorDisplay } from '../types/donor';

type DonorState = 'none' | 'selected';
type DuplicateState = 'none' | 'suggested' | 'blocking';
type SubmitState = 'idle' | 'submitting' | 'success' | 'error';

type ManualGiftEntryArgs = {
  donorState: DonorState;
  duplicateState: DuplicateState;
  submitState: SubmitState;
  recurringEnabled: boolean;
};

const meta: Meta<ManualGiftEntryArgs> = {
  title: 'Workflows/Manual Gift Entry',
  parameters: {
    layout: 'padded',
  },
  args: {
    donorState: 'none',
    duplicateState: 'none',
    submitState: 'idle',
    recurringEnabled: false,
  },
  argTypes: {
    donorState: {
      control: 'inline-radio',
      options: ['none', 'selected'],
    },
    duplicateState: {
      control: 'inline-radio',
      options: ['none', 'suggested', 'blocking'],
    },
    submitState: {
      control: 'inline-radio',
      options: ['idle', 'submitting', 'success', 'error'],
    },
    recurringEnabled: {
      control: 'boolean',
    },
  },
};

export default meta;

type Story = StoryObj<ManualGiftEntryArgs>;

const baseDonor: DonorDisplay = {
  id: 'person_011',
  displayName: 'Sam Example',
  email: 'sam@example.org',
  type: 'person',
  updatedAt: '2026-03-03T11:20:00.000Z',
};

const donorCandidates: ClassifiedDuplicate[] = [
  {
    match: baseDonor,
    tier: 'exact',
  },
  {
    match: {
      id: 'person_014',
      displayName: 'Samantha Example',
      email: 'sam.alt@example.org',
      type: 'person',
      updatedAt: '2026-02-21T15:42:00.000Z',
    },
    tier: 'review',
  },
  {
    match: {
      id: 'person_022',
      displayName: 'S. Exemplar',
      email: 's.exemplar@example.org',
      type: 'person',
      updatedAt: '2026-01-18T09:05:00.000Z',
    },
    tier: 'partial',
  },
];

const blockingDuplicates: Array<{ match: PersonDuplicate; tier: 'exact' | 'review' | 'partial' }> =
  donorCandidates.map(({ tier, match }) => ({
    tier,
    match: {
      id: match.id,
      name: {
        fullName: match.displayName,
      },
      emails: {
        primaryEmail: match.email ?? undefined,
      },
      updatedAt: match.updatedAt ?? undefined,
    },
  }));

function toSubmitStatus(submitState: SubmitState): Parameters<typeof ManualGiftStatus>[0]['status'] {
  switch (submitState) {
    case 'submitting':
      return { state: 'submitting' };
    case 'success':
      return {
        state: 'success',
        message: 'Gift created and sent to staging queue.',
        link: '#',
      };
    case 'error':
      return {
        state: 'error',
        message: 'Unable to create gift right now. Check donor details and try again.',
      };
    default:
      return { state: 'idle' };
  }
}

function ManualGiftEntryWorkflow(args: ManualGiftEntryArgs): JSX.Element {
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(
    args.donorState === 'selected' ? donorCandidates[0]?.match.id ?? null : null,
  );
  const [selectedBlockingId, setSelectedBlockingId] = useState<string | null>(null);

  const selectedDonor = useMemo(() => {
    if (args.donorState !== 'selected') {
      return undefined;
    }
    const fallback = donorCandidates[0]?.match;
    return donorCandidates.find((entry) => entry.match.id === selectedCandidateId)?.match ?? fallback;
  }, [args.donorState, selectedCandidateId]);

  const showSuggestions = args.duplicateState !== 'none';
  const showBlockingPanel = args.duplicateState === 'blocking';

  return (
    <div className="f-max-w-5xl f-space-y-4">
      <header className="f-space-y-1">
        <p className="f-m-0 f-text-xs f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
          Manual intake workflow
        </p>
        <h2 className="f-m-0 f-text-xl f-font-semibold f-text-ink">Manual gift entry</h2>
        <p className="f-m-0 f-text-sm f-text-slate-600">
          Capture the gift, resolve donor confidence, then submit to staging.
        </p>
      </header>

      {args.recurringEnabled ? (
        <InlineAlert
          tone="info"
          role="status"
          message="Recurring mode enabled: this entry can be linked to an existing agreement."
        />
      ) : null}

      <form
        className="f-space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
        }}
      >
        <GiftTypeCard>
          <div className="f-grid f-grid-cols-1 sm:f-grid-cols-2 f-gap-3">
            <div className="f-field">
              <label className="f-field-label">Gift intent</label>
              <select className="f-input" defaultValue="individual">
                <option value="individual">Individual donor gift</option>
                <option value="organisation">Organisation grant/gift</option>
              </select>
            </div>
            <div className="f-field">
              <label className="f-field-label">Entry source</label>
              <select className="f-input" defaultValue="manual_ui">
                <option value="manual_ui">Manual UI</option>
                <option value="phone">Phone</option>
                <option value="event">Event desk</option>
              </select>
            </div>
          </div>
        </GiftTypeCard>

        <DonorContactCard>
          <DonorSelectionPanel
            selectedDonor={selectedDonor}
            onChangeDonor={() => setSelectedCandidateId(null)}
            onClearSelectedDonor={() => setSelectedCandidateId(null)}
            duplicateLookupError={null}
            showDuplicates={false}
            classifiedDuplicates={showSuggestions ? donorCandidates : []}
            selectedDuplicateId={selectedCandidateId}
            onSelectDuplicate={(id) => {
              setSelectedCandidateId(id);
            }}
            onOpenSearch={() => undefined}
            potentialDuplicateMessage={
              args.duplicateState === 'suggested'
                ? 'Review suggested donors before creating a new contact.'
                : null
            }
            disableActions={args.submitState === 'submitting'}
          />
        </DonorContactCard>

        {showBlockingPanel ? (
          <DuplicatePanel
            classifiedDuplicates={blockingDuplicates}
            selectedDuplicateId={selectedBlockingId}
            onSelectDuplicate={setSelectedBlockingId}
            onCreateWithNewContact={() => undefined}
            onUseExistingContact={() => undefined}
            onOpenSearch={() => undefined}
            disableActions={args.submitState === 'submitting'}
          />
        ) : null}

        <GiftBasicsCard>
          <div className="f-grid f-grid-cols-1 sm:f-grid-cols-3 f-gap-3">
            <div className="f-field">
              <label className="f-field-label">Amount</label>
              <input className="f-input" defaultValue="250.00" />
            </div>
            <div className="f-field">
              <label className="f-field-label">Currency</label>
              <select className="f-input" defaultValue="GBP">
                <option>GBP</option>
                <option>USD</option>
              </select>
            </div>
            <div className="f-field">
              <label className="f-field-label">Gift date</label>
              <input type="date" className="f-input" defaultValue="2026-03-06" />
            </div>
          </div>
        </GiftBasicsCard>

        <ManualGiftStatus
          status={toSubmitStatus(args.submitState)}
          isSubmitDisabled={false}
          showDuplicates={showBlockingPanel}
        />
      </form>
    </div>
  );
}

export const ComposedWorkflow: Story = {
  render: (args) => <ManualGiftEntryWorkflow {...args} />,
};

export const StateCoverageDonorResolution: Story = {
  render: () => (
    <div className="f-grid f-grid-cols-1 xl:f-grid-cols-3 f-gap-4">
      <div className="f-space-y-2">
        <p className="f-text-xs f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500 f-m-0">
          No donor selected
        </p>
        <ManualGiftEntryWorkflow
          donorState="none"
          duplicateState="none"
          submitState="idle"
          recurringEnabled={false}
        />
      </div>
      <div className="f-space-y-2">
        <p className="f-text-xs f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500 f-m-0">
          Suggested donor matches
        </p>
        <ManualGiftEntryWorkflow
          donorState="none"
          duplicateState="suggested"
          submitState="idle"
          recurringEnabled={false}
        />
      </div>
      <div className="f-space-y-2">
        <p className="f-text-xs f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500 f-m-0">
          Donor confirmed
        </p>
        <ManualGiftEntryWorkflow
          donorState="selected"
          duplicateState="none"
          submitState="idle"
          recurringEnabled={false}
        />
      </div>
    </div>
  ),
};

export const StateCoverageDuplicates: Story = {
  render: () => (
    <div className="f-space-y-6 f-max-w-5xl">
      <ManualGiftEntryWorkflow
        donorState="none"
        duplicateState="none"
        submitState="idle"
        recurringEnabled={false}
      />
      <ManualGiftEntryWorkflow
        donorState="none"
        duplicateState="suggested"
        submitState="idle"
        recurringEnabled={false}
      />
      <ManualGiftEntryWorkflow
        donorState="none"
        duplicateState="blocking"
        submitState="idle"
        recurringEnabled={false}
      />
    </div>
  ),
};

export const StateCoverageSubmitOutcomes: Story = {
  render: () => (
    <div className="f-grid f-grid-cols-1 xl:f-grid-cols-2 f-gap-4">
      <ManualGiftEntryWorkflow
        donorState="selected"
        duplicateState="none"
        submitState="idle"
        recurringEnabled={false}
      />
      <ManualGiftEntryWorkflow
        donorState="selected"
        duplicateState="none"
        submitState="submitting"
        recurringEnabled={false}
      />
      <ManualGiftEntryWorkflow
        donorState="selected"
        duplicateState="none"
        submitState="success"
        recurringEnabled={true}
      />
      <ManualGiftEntryWorkflow
        donorState="selected"
        duplicateState="none"
        submitState="error"
        recurringEnabled={true}
      />
    </div>
  ),
};

export const Playground: Story = {
  args: {
    donorState: 'none',
    duplicateState: 'suggested',
    submitState: 'idle',
    recurringEnabled: false,
  },
  render: (args) => <ManualGiftEntryWorkflow {...args} />,
};
