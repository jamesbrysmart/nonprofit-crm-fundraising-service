import type { Meta, StoryObj } from '@storybook/react';
import { useMemo, useState } from 'react';
import { ActionDrawer } from '../components/operations-shell/ActionDrawer';
import { ActionFooter } from '../components/ui/ActionFooter';
import { DrawerSection } from '../components/ui/DrawerSection';
import { InlineAlert } from '../components/ui/InlineAlert';
import { SearchBar } from '../components/ui/SearchBar';

type HouseholdMode = 'search-existing' | 'create-new' | 'add-member' | 'conflict-review';

type HouseholdDrawerArgs = {
  open: boolean;
  mode: HouseholdMode;
  hasSearchResults: boolean;
  hasPendingMembers: boolean;
  submitting: boolean;
  showSuccess: boolean;
  showError: boolean;
};

const meta: Meta<HouseholdDrawerArgs> = {
  title: 'Workflows/Household Drawer',
  parameters: {
    layout: 'padded',
  },
  args: {
    open: true,
    mode: 'search-existing',
    hasSearchResults: true,
    hasPendingMembers: true,
    submitting: false,
    showSuccess: false,
    showError: false,
  },
  argTypes: {
    open: { control: 'boolean' },
    mode: {
      control: 'inline-radio',
      options: ['search-existing', 'create-new', 'add-member', 'conflict-review'],
    },
    hasSearchResults: { control: 'boolean' },
    hasPendingMembers: { control: 'boolean' },
    submitting: { control: 'boolean' },
    showSuccess: { control: 'boolean' },
    showError: { control: 'boolean' },
  },
};

export default meta;

type Story = StoryObj<HouseholdDrawerArgs>;

function DrawerTitle(mode: HouseholdMode): string {
  switch (mode) {
    case 'create-new':
      return 'Create household';
    case 'add-member':
      return 'Add member to household';
    case 'conflict-review':
      return 'Resolve household conflict';
    default:
      return 'Find household';
  }
}

function HouseholdDrawerWorkflow(args: HouseholdDrawerArgs): JSX.Element {
  const [search, setSearch] = useState('');
  const [selectedHouseholdId, setSelectedHouseholdId] = useState<string | null>(null);
  const [selectedContactId, setSelectedContactId] = useState<string | null>(null);

  const searchResults = useMemo(
    () =>
      args.hasSearchResults
        ? [
            { id: 'hh_001', name: 'Smith Household', line: '12 Church Street, Leeds' },
            { id: 'hh_002', name: 'Patel Household', line: '4 Grange Road, York' },
            { id: 'hh_003', name: 'Martin Family', line: '9 Station Lane, Bradford' },
          ]
        : [],
    [args.hasSearchResults],
  );

  const pendingMembers = args.hasPendingMembers
    ? [
        { id: 'person_011', name: 'Sam Example', household: 'hh_004' },
        { id: 'person_019', name: 'Alex Donor', household: null },
      ]
    : [];

  const primaryActionLabel = args.mode === 'create-new'
    ? 'Create household'
    : args.mode === 'add-member'
      ? 'Add selected member'
      : args.mode === 'conflict-review'
        ? 'Resolve and continue'
        : 'Open selected household';

  return (
    <div className="f-min-h-[720px] f-bg-canvas f-p-4">
      <ActionDrawer
        open={args.open}
        onClose={() => undefined}
        width="wide"
        ariaLabel="Household workflow drawer"
      >
        <div className="drawer-header">
          <div>
            <p className="f-text-xs f-uppercase f-tracking-[0.08em] f-text-slate-500 f-m-0">
              Household workflow
            </p>
            <h3 className="f-text-xl f-font-semibold f-text-ink f-m-0">{DrawerTitle(args.mode)}</h3>
          </div>
          <button type="button" className="f-btn--ghost">
            Close
          </button>
        </div>

        {args.showSuccess ? (
          <InlineAlert
            tone="success"
            role="status"
            message="Household update saved. Related membership records were updated."
          />
        ) : null}
        {args.showError ? (
          <InlineAlert
            tone="error"
            role="alert"
            message="Unable to complete this household action. Check required fields and try again."
          />
        ) : null}

        <DrawerSection title="Search and context">
          <SearchBar
            label="Search households"
            placeholder="Search by household name or postcode"
            value={search}
            onChange={setSearch}
          />
          <p className="f-m-0 f-text-sm f-text-slate-600">
            Keep this action in drawer context to avoid breaking the workflow.
          </p>
        </DrawerSection>

        {(args.mode === 'search-existing' || args.mode === 'add-member') ? (
          <DrawerSection title="Matching households">
            {searchResults.length === 0 ? (
              <p className="f-m-0 f-text-sm f-text-slate-600">
                No matching households. Create a new household or broaden your search.
              </p>
            ) : (
              <div className="f-space-y-2">
                {searchResults.map((household) => (
                  <button
                    key={household.id}
                    type="button"
                    className={`f-w-full f-text-left f-rounded-lg f-border f-p-3 ${
                      selectedHouseholdId === household.id
                        ? 'f-border-primary f-bg-primary/5'
                        : 'f-border-slate-200 f-bg-white'
                    }`}
                    onClick={() => setSelectedHouseholdId(household.id)}
                  >
                    <p className="f-m-0 f-text-sm f-font-semibold f-text-ink">{household.name}</p>
                    <p className="f-m-0 f-text-xs f-text-slate-600">{household.line}</p>
                  </button>
                ))}
              </div>
            )}
          </DrawerSection>
        ) : null}

        {(args.mode === 'create-new' || args.mode === 'conflict-review') ? (
          <DrawerSection title="Household details">
            <div className="f-grid f-grid-cols-1 sm:f-grid-cols-2 f-gap-3">
              <div className="f-field">
                <label className="f-field-label">Household name</label>
                <input className="f-input" defaultValue="Smith Household" />
              </div>
              <div className="f-field">
                <label className="f-field-label">Primary contact</label>
                <input className="f-input" defaultValue="Sam Example" />
              </div>
              <div className="f-field sm:f-col-span-2">
                <label className="f-field-label">Postal address</label>
                <input className="f-input" defaultValue="12 Church Street, Leeds LS1 1AA" />
              </div>
            </div>
          </DrawerSection>
        ) : null}

        {(args.mode === 'add-member' || args.mode === 'conflict-review') ? (
          <DrawerSection title="Member actions">
            {pendingMembers.length === 0 ? (
              <p className="f-m-0 f-text-sm f-text-slate-600">
                No pending member actions.
              </p>
            ) : (
              <div className="f-space-y-2">
                {pendingMembers.map((member) => (
                  <button
                    key={member.id}
                    type="button"
                    className={`f-w-full f-text-left f-rounded-lg f-border f-p-3 ${
                      selectedContactId === member.id
                        ? 'f-border-primary f-bg-primary/5'
                        : 'f-border-slate-200 f-bg-white'
                    }`}
                    onClick={() => setSelectedContactId(member.id)}
                  >
                    <p className="f-m-0 f-text-sm f-font-semibold f-text-ink">{member.name}</p>
                    <p className="f-m-0 f-text-xs f-text-slate-600">
                      Current household: {member.household ?? 'None'}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </DrawerSection>
        ) : null}

        {args.mode === 'conflict-review' ? (
          <DrawerSection title="Conflict review">
            <InlineAlert
              tone="warning"
              role="alert"
              message="Selected contact already belongs to another household. Confirm move to continue."
            />
          </DrawerSection>
        ) : null}

        <ActionFooter
          left={<button type="button" className="f-btn--ghost">Cancel</button>}
          right={
            <>
              <button type="button" className="f-btn--secondary">Save draft</button>
              <button type="button" className="f-btn--primary" disabled={args.submitting}>
                {args.submitting ? 'Saving…' : primaryActionLabel}
              </button>
            </>
          }
        />
      </ActionDrawer>
    </div>
  );
}

export const ComposedWorkflow: Story = {
  render: (args) => <HouseholdDrawerWorkflow {...args} />,
};

export const StateCoverageSearchAndSelect: Story = {
  args: {
    mode: 'search-existing',
    hasSearchResults: true,
    hasPendingMembers: false,
    submitting: false,
    showSuccess: false,
    showError: false,
  },
  render: (args) => <HouseholdDrawerWorkflow {...args} />,
};

export const StateCoverageCreateHousehold: Story = {
  args: {
    mode: 'create-new',
    hasSearchResults: false,
    hasPendingMembers: true,
    submitting: false,
    showSuccess: false,
    showError: false,
  },
  render: (args) => <HouseholdDrawerWorkflow {...args} />,
};

export const StateCoverageConflictReview: Story = {
  args: {
    mode: 'conflict-review',
    hasSearchResults: true,
    hasPendingMembers: true,
    submitting: false,
    showSuccess: false,
    showError: false,
  },
  render: (args) => <HouseholdDrawerWorkflow {...args} />,
};

export const Playground: Story = {
  render: (args) => <HouseholdDrawerWorkflow {...args} />,
};
