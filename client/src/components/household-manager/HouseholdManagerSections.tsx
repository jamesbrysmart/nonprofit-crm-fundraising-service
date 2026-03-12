import type { FormEvent } from 'react';
import {
  HouseholdMemberRecord,
  HouseholdRecord,
  PersonDuplicate,
  PersonRecord,
} from '../../api';
import { ContactSearch } from '../ContactSearch';
import { EmptyState } from '../ui/EmptyState';
import {
  AddressFormState,
  HouseholdMode,
  formatAddressSummary,
  formatMemberName,
} from './householdManagerUtils';

interface ModeSelectorProps {
  mode: HouseholdMode;
  selectedHousehold: HouseholdRecord | null;
  pendingMemberCount: number;
  onSelectMode(mode: HouseholdMode): void;
  onReset(): void;
}

export function HouseholdModeSelector({
  mode,
  selectedHousehold,
  pendingMemberCount,
  onSelectMode,
  onReset,
}: ModeSelectorProps): JSX.Element {
  return (
    <section className="f-card f-p-4 f-space-y-4">
      <div className="f-space-y-1">
        <p className="f-m-0 f-text-xs f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
          Household resolution
        </p>
        <h2 className="f-m-0 f-text-lg f-font-semibold f-text-ink">
          Use this only when household context matters
        </h2>
        <p className="f-m-0 f-text-sm f-text-slate-600">
          Choose whether to link someone to an existing household or create a
          new one. Keep the decision focused and lightweight.
        </p>
      </div>

      <div className="f-flex f-flex-wrap f-gap-2">
        <button
          type="button"
          className={`f-btn--secondary ${
            mode === 'search'
              ? 'f-border-primary f-bg-primary/10 f-text-primary'
              : ''
          }`}
          onClick={() => onSelectMode('search')}
        >
          Find existing household
        </button>
        <button
          type="button"
          className={`f-btn--secondary ${
            mode === 'create'
              ? 'f-border-primary f-bg-primary/10 f-text-primary'
              : ''
          }`}
          onClick={() => onSelectMode('create')}
        >
          Create new household
        </button>
        {(mode !== 'choose' || selectedHousehold || pendingMemberCount > 0) ? (
          <button type="button" className="f-btn--ghost" onClick={onReset}>
            Reset
          </button>
        ) : null}
      </div>
    </section>
  );
}

export function HouseholdChooseSection(): JSX.Element {
  return (
    <section className="f-card f-p-4">
      <EmptyState message="Choose whether to find an existing household or create a new one. Household tools are intentionally hidden until you pick a path." />
    </section>
  );
}

interface SelectedHouseholdSectionProps {
  selectedHousehold: HouseholdRecord;
  householdLoading: boolean;
  householdError: string | null;
  memberActionError: string | null;
  members: HouseholdMemberRecord[];
  membersLoading: boolean;
  editEnvelopeName: string;
  editSalutationFormal: string;
  editSalutationInformal: string;
  editAddress: AddressFormState;
  updateStatus: 'idle' | 'saving' | 'error' | 'success';
  updateError: string | null;
  addMemberContact: PersonDuplicate | null;
  addMemberPerson: PersonRecord | null;
  addMakePrimary: boolean;
  addStatus: 'idle' | 'saving';
  addError: string | null;
  onEditEnvelopeName(value: string): void;
  onEditSalutationFormal(value: string): void;
  onEditSalutationInformal(value: string): void;
  onEditAddress(next: AddressFormState): void;
  onUpdateHousehold(event: FormEvent<HTMLFormElement>): void;
  onCopyAddress(contactId: string): Promise<void>;
  onRemoveMember(contactId: string): Promise<void>;
  onSelectAddMember(contact: PersonDuplicate | null): void;
  onAddMakePrimary(value: boolean): void;
  onAddMember(event: FormEvent<HTMLFormElement>): void;
}

export function SelectedHouseholdSection({
  selectedHousehold,
  householdLoading,
  householdError,
  memberActionError,
  members,
  membersLoading,
  editEnvelopeName,
  editSalutationFormal,
  editSalutationInformal,
  editAddress,
  updateStatus,
  updateError,
  addMemberContact,
  addMemberPerson,
  addMakePrimary,
  addStatus,
  addError,
  onEditEnvelopeName,
  onEditSalutationFormal,
  onEditSalutationInformal,
  onEditAddress,
  onUpdateHousehold,
  onCopyAddress,
  onRemoveMember,
  onSelectAddMember,
  onAddMakePrimary,
  onAddMember,
}: SelectedHouseholdSectionProps): JSX.Element {
  return (
    <section className="f-card f-p-4 f-space-y-4">
      <div className="f-flex f-items-start f-justify-between f-gap-3">
        <div className="f-space-y-1">
          <p className="f-m-0 f-text-xs f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
            Selected household
          </p>
          <h3 className="f-m-0 f-text-lg f-font-semibold f-text-ink">
            {selectedHousehold.name ?? 'Untitled household'}
          </h3>
          <p className="f-m-0 f-text-sm f-text-slate-600">
            {selectedHousehold.primaryContactId
              ? `Primary contact: ${selectedHousehold.primaryContactId}`
              : 'No primary contact set.'}
          </p>
        </div>
      </div>

      {householdLoading ? <div className="f-state-block">Loading household…</div> : null}
      {householdError ? <div className="f-alert f-alert--error">{householdError}</div> : null}
      {memberActionError ? <div className="f-alert f-alert--error">{memberActionError}</div> : null}

      <div className="f-grid f-grid-cols-1 sm:f-grid-cols-2 f-gap-3">
        <div className="f-rounded-xl f-border f-border-slate-200 f-bg-slate-50/60 f-p-3">
          <p className="f-m-0 f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
            Mailing details
          </p>
          <p className="f-m-0 f-mt-1 f-text-sm f-text-slate-700">
            {formatAddressSummary(selectedHousehold.mailingAddress)}
          </p>
        </div>
        <div className="f-rounded-xl f-border f-border-slate-200 f-bg-slate-50/60 f-p-3">
          <p className="f-m-0 f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500">
            Members
          </p>
          <p className="f-m-0 f-mt-1 f-text-sm f-text-slate-700">
            {members.length} member{members.length === 1 ? '' : 's'} in this
            household.
          </p>
        </div>
      </div>

      <details className="f-disclosure-card">
        <summary className="f-disclosure-summary">Manage household details</summary>
        <div className="f-mt-3 f-space-y-4">
          <form
            onSubmit={onUpdateHousehold}
            className="f-grid f-grid-cols-1 sm:f-grid-cols-2 f-gap-3"
          >
            <div className="f-field">
              <label className="f-field-label">Envelope name</label>
              <input
                type="text"
                value={editEnvelopeName}
                onChange={(event) => onEditEnvelopeName(event.target.value)}
                className="f-input"
              />
            </div>
            <div className="f-field">
              <label className="f-field-label">Salutation (formal)</label>
              <input
                type="text"
                value={editSalutationFormal}
                onChange={(event) => onEditSalutationFormal(event.target.value)}
                className="f-input"
              />
            </div>
            <div className="f-field">
              <label className="f-field-label">Salutation (informal)</label>
              <input
                type="text"
                value={editSalutationInformal}
                onChange={(event) => onEditSalutationInformal(event.target.value)}
                className="f-input"
              />
            </div>
            <div className="f-field">
              <label className="f-field-label">Address line 1</label>
              <input
                type="text"
                value={editAddress.line1}
                onChange={(event) =>
                  onEditAddress({ ...editAddress, line1: event.target.value })
                }
                className="f-input"
              />
            </div>
            <div className="f-field">
              <label className="f-field-label">City</label>
              <input
                type="text"
                value={editAddress.city}
                onChange={(event) =>
                  onEditAddress({ ...editAddress, city: event.target.value })
                }
                className="f-input"
              />
            </div>
            <div className="f-field">
              <label className="f-field-label">Postal code</label>
              <input
                type="text"
                value={editAddress.postalCode}
                onChange={(event) =>
                  onEditAddress({
                    ...editAddress,
                    postalCode: event.target.value,
                  })
                }
                className="f-input"
              />
            </div>
            <div className="sm:f-col-span-2 f-flex f-items-center f-gap-3 f-flex-wrap">
              <button
                type="submit"
                className="f-btn--primary"
                disabled={updateStatus === 'saving'}
              >
                {updateStatus === 'saving' ? 'Saving…' : 'Save details'}
              </button>
              {updateStatus === 'success' ? (
                <span className="f-text-sm f-text-emerald-700">
                  Household updated.
                </span>
              ) : null}
              {updateStatus === 'error' && updateError ? (
                <span className="f-text-sm f-text-rose-700">{updateError}</span>
              ) : null}
            </div>
          </form>
        </div>
      </details>

      <div className="f-space-y-3">
        <div className="f-flex f-items-center f-justify-between f-gap-3">
          <h4 className="f-m-0 f-text-base f-font-semibold f-text-ink">
            Members
          </h4>
        </div>
        {membersLoading ? <div className="f-state-block">Loading members…</div> : null}
        {members.length === 0 ? (
          <EmptyState message="No members are currently attached to this household." />
        ) : (
          <div className="f-space-y-2">
            {members.map((member) => (
              <div
                key={member.id}
                className="f-rounded-xl f-border f-border-slate-200 f-bg-white f-p-3 f-flex f-flex-col sm:f-flex-row sm:f-items-start sm:f-justify-between f-gap-3"
              >
                <div className="f-space-y-1">
                  <p className="f-m-0 f-text-sm f-font-semibold f-text-ink">
                    {formatMemberName(member)}
                    {selectedHousehold.primaryContactId === member.id
                      ? ' · Primary'
                      : ''}
                  </p>
                  <p className="f-m-0 f-text-xs f-text-slate-500">
                    {member.email ?? 'No email'} ·{' '}
                    {formatAddressSummary(member.mailingAddress)}
                  </p>
                </div>
                <div className="f-flex f-gap-2 f-flex-wrap">
                  <button
                    type="button"
                    className="f-btn--ghost"
                    onClick={() => void onCopyAddress(member.id)}
                    disabled={!selectedHousehold.mailingAddress}
                  >
                    Copy address
                  </button>
                  <button
                    type="button"
                    className="f-btn--ghost"
                    onClick={() => void onRemoveMember(member.id)}
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <details className="f-disclosure-card">
          <summary className="f-disclosure-summary">Add member</summary>
          <div className="f-mt-3 f-space-y-3">
            <form onSubmit={onAddMember} className="f-space-y-3">
              <ContactSearch
                label="Add existing contact"
                selectedContact={addMemberContact}
                onSelect={onSelectAddMember}
                helperText="Search by name and email for best results."
              />
              {addMemberPerson?.householdId ? (
                <div className="f-alert f-alert--warning">
                  This contact already belongs to household{' '}
                  <strong>{addMemberPerson.householdId}</strong>. Adding them
                  here will move them.
                </div>
              ) : null}
              <label className="f-flex f-items-center f-gap-2 f-text-sm f-text-slate-700">
                <input
                  type="checkbox"
                  checked={addMakePrimary}
                  onChange={(event) => onAddMakePrimary(event.target.checked)}
                />
                Make primary contact
              </label>
              <div className="f-flex f-items-center f-gap-3 f-flex-wrap">
                <button
                  type="submit"
                  className="f-btn--primary"
                  disabled={addStatus === 'saving'}
                >
                  {addStatus === 'saving' ? 'Adding…' : 'Add to household'}
                </button>
                {addError ? (
                  <span className="f-text-sm f-text-rose-700">{addError}</span>
                ) : null}
              </div>
            </form>
          </div>
        </details>
      </div>
    </section>
  );
}

interface SearchSectionProps {
  searchTerm: string;
  listLoading: boolean;
  listError: string | null;
  households: HouseholdRecord[];
  onSearchTermChange(value: string): void;
  onSearch(event: FormEvent<HTMLFormElement>): Promise<void>;
  onReset(): void;
  onOpenHousehold(householdId: string): Promise<void>;
}

export function HouseholdSearchSection({
  searchTerm,
  listLoading,
  listError,
  households,
  onSearchTermChange,
  onSearch,
  onReset,
  onOpenHousehold,
}: SearchSectionProps): JSX.Element {
  return (
    <section className="f-card f-p-4 f-space-y-4">
      <div className="f-space-y-1">
        <h3 className="f-m-0 f-text-base f-font-semibold f-text-ink">
          Find existing household
        </h3>
        <p className="f-m-0 f-text-sm f-text-slate-600">
          Search by household name, then open the matching household for review.
        </p>
      </div>

      <form
        onSubmit={onSearch}
        className="f-flex f-flex-col sm:f-flex-row f-gap-3 sm:f-items-end"
      >
        <div className="f-field f-flex-1">
          <label className="f-field-label">Search households</label>
          <input
            type="text"
            value={searchTerm}
            onChange={(event) => onSearchTermChange(event.target.value)}
            placeholder="Household name"
            className="f-input"
          />
        </div>
        <div className="f-flex f-gap-2">
          <button type="submit" className="f-btn--primary" disabled={listLoading}>
            {listLoading ? 'Searching…' : 'Search'}
          </button>
          <button
            type="button"
            className="f-btn--ghost"
            onClick={onReset}
            disabled={listLoading}
          >
            Reset
          </button>
        </div>
      </form>

      {listError ? <div className="f-alert f-alert--error">{listError}</div> : null}

      {households.length === 0 ? (
        <EmptyState message="No household results yet. Search by name to review an existing household." />
      ) : (
        <div className="f-space-y-2">
          {households.map((household) => (
            <button
              key={household.id}
              type="button"
              className="f-w-full f-text-left f-rounded-xl f-border f-border-slate-200 f-bg-white f-p-3 hover:f-border-slate-300 hover:f-bg-slate-50/70"
              onClick={() => void onOpenHousehold(household.id)}
            >
              <p className="f-m-0 f-text-sm f-font-semibold f-text-ink">
                {household.name ?? 'Untitled household'}
              </p>
              <p className="f-m-0 f-mt-1 f-text-xs f-text-slate-500">
                {formatAddressSummary(household.mailingAddress)}
              </p>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

interface CreateSectionProps {
  createName: string;
  createEnvelopeName: string;
  createSalutationFormal: string;
  createSalutationInformal: string;
  createAddress: AddressFormState;
  pendingMembers: PersonRecord[];
  primaryPendingId: string | null;
  createStatus: 'idle' | 'saving' | 'error' | 'success';
  createError: string | null;
  duplicateHouseholds: HouseholdRecord[];
  createMailingAddressPreview: string;
  onCreateNameChange(value: string): void;
  onCreateEnvelopeNameChange(value: string): void;
  onCreateSalutationFormalChange(value: string): void;
  onCreateSalutationInformalChange(value: string): void;
  onCreateAddressChange(next: AddressFormState): void;
  onQueueMember(contact: PersonDuplicate | null): Promise<void>;
  onSelectPrimaryPending(contactId: string): void;
  onRemovePendingMember(contactId: string): void;
  onOpenDuplicateHousehold(household: HouseholdRecord): Promise<void>;
  onCopyAddressFromPrimary(): Promise<void>;
  onCreateHousehold(event: FormEvent<HTMLFormElement>): Promise<void>;
}

export function HouseholdCreateSection({
  createName,
  createEnvelopeName,
  createSalutationFormal,
  createSalutationInformal,
  createAddress,
  pendingMembers,
  primaryPendingId,
  createStatus,
  createError,
  duplicateHouseholds,
  createMailingAddressPreview,
  onCreateNameChange,
  onCreateEnvelopeNameChange,
  onCreateSalutationFormalChange,
  onCreateSalutationInformalChange,
  onCreateAddressChange,
  onQueueMember,
  onSelectPrimaryPending,
  onRemovePendingMember,
  onOpenDuplicateHousehold,
  onCopyAddressFromPrimary,
  onCreateHousehold,
}: CreateSectionProps): JSX.Element {
  return (
    <section className="f-card f-p-4 f-space-y-4">
      <div className="f-space-y-1">
        <h3 className="f-m-0 f-text-base f-font-semibold f-text-ink">
          Create new household
        </h3>
        <p className="f-m-0 f-text-sm f-text-slate-600">
          Keep this flow minimal: name the household, choose members, and
          optionally copy the primary member address.
        </p>
      </div>

      <form onSubmit={onCreateHousehold} className="f-space-y-4">
        <div className="f-grid f-grid-cols-1 sm:f-grid-cols-2 f-gap-3">
          <div className="f-field">
            <label className="f-field-label">Household name</label>
            <input
              type="text"
              value={createName}
              onChange={(event) => onCreateNameChange(event.target.value)}
              placeholder="e.g. Smith Household"
              required
              className="f-input"
            />
          </div>
          <div className="f-field">
            <label className="f-field-label">Envelope name</label>
            <input
              type="text"
              value={createEnvelopeName}
              onChange={(event) => onCreateEnvelopeNameChange(event.target.value)}
              className="f-input"
            />
          </div>
        </div>

        <ContactSearch
          label="Add household member"
          selectedContact={null}
          onSelect={(contact) => {
            void onQueueMember(contact);
          }}
          helperText="Search for each existing contact you want to include."
        />

        {pendingMembers.length === 0 ? (
          <EmptyState message="No pending members yet. Add at least one contact before creating the household." />
        ) : (
          <div className="f-space-y-2">
            {pendingMembers.map((member) => (
              <div
                key={member.id}
                className="f-rounded-xl f-border f-border-slate-200 f-bg-white f-p-3 f-flex f-flex-col sm:f-flex-row sm:f-items-start sm:f-justify-between f-gap-3"
              >
                <div className="f-space-y-1">
                  <label className="f-flex f-items-center f-gap-2 f-text-sm f-font-semibold f-text-ink">
                    <input
                      type="radio"
                      name="pendingPrimary"
                      checked={primaryPendingId === member.id}
                      onChange={() => onSelectPrimaryPending(member.id)}
                    />
                    <span>{member.fullName ?? member.id}</span>
                    <span className="f-text-xs f-font-normal f-text-slate-500">
                      Primary
                    </span>
                  </label>
                  <p className="f-m-0 f-text-xs f-text-slate-500">
                    {member.email ?? 'No email'} ·{' '}
                    {formatAddressSummary(member.mailingAddress)}
                  </p>
                  {member.householdId ? (
                    <p className="f-m-0 f-text-xs f-text-amber-700">
                      Already in household {member.householdId}. Creating here
                      will move them.
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  className="f-btn--ghost"
                  onClick={() => onRemovePendingMember(member.id)}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}

        {duplicateHouseholds.length > 0 ? (
          <div className="f-alert f-alert--warning">
            <p className="f-m-0 f-font-semibold">
              Some selected contacts already belong to a household.
            </p>
            <div className="f-mt-2 f-space-y-2">
              {duplicateHouseholds.map((household) => (
                <div
                  key={household.id}
                  className="f-flex f-items-center f-justify-between f-gap-3"
                >
                  <span className="f-text-sm">
                    {household.name} ·{' '}
                    {formatAddressSummary(household.mailingAddress)}
                  </span>
                  <button
                    type="button"
                    className="f-btn--ghost"
                    onClick={() => void onOpenDuplicateHousehold(household)}
                  >
                    Open
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <details className="f-disclosure-card">
          <summary className="f-disclosure-summary">Optional mailing details</summary>
          <div className="f-mt-3 f-space-y-3">
            <div className="f-flex f-justify-start">
              <button
                type="button"
                className="f-btn--secondary"
                onClick={() => void onCopyAddressFromPrimary()}
                disabled={!primaryPendingId || createStatus === 'saving'}
              >
                Copy from primary member
              </button>
            </div>
            <div className="f-grid f-grid-cols-1 sm:f-grid-cols-2 f-gap-3">
              <div className="f-field">
                <label className="f-field-label">Salutation (formal)</label>
                <input
                  type="text"
                  value={createSalutationFormal}
                  onChange={(event) =>
                    onCreateSalutationFormalChange(event.target.value)
                  }
                  className="f-input"
                />
              </div>
              <div className="f-field">
                <label className="f-field-label">Salutation (informal)</label>
                <input
                  type="text"
                  value={createSalutationInformal}
                  onChange={(event) =>
                    onCreateSalutationInformalChange(event.target.value)
                  }
                  className="f-input"
                />
              </div>
              <div className="f-field">
                <label className="f-field-label">Address line 1</label>
                <input
                  type="text"
                  value={createAddress.line1}
                  onChange={(event) =>
                    onCreateAddressChange({
                      ...createAddress,
                      line1: event.target.value,
                    })
                  }
                  className="f-input"
                />
              </div>
              <div className="f-field">
                <label className="f-field-label">City</label>
                <input
                  type="text"
                  value={createAddress.city}
                  onChange={(event) =>
                    onCreateAddressChange({
                      ...createAddress,
                      city: event.target.value,
                    })
                  }
                  className="f-input"
                />
              </div>
              <div className="f-field">
                <label className="f-field-label">Postal code</label>
                <input
                  type="text"
                  value={createAddress.postalCode}
                  onChange={(event) =>
                    onCreateAddressChange({
                      ...createAddress,
                      postalCode: event.target.value,
                    })
                  }
                  className="f-input"
                />
              </div>
              <div className="f-field">
                <label className="f-field-label">Country</label>
                <input
                  type="text"
                  value={createAddress.country}
                  onChange={(event) =>
                    onCreateAddressChange({
                      ...createAddress,
                      country: event.target.value,
                    })
                  }
                  className="f-input"
                />
              </div>
            </div>
            {createMailingAddressPreview ? (
              <pre className="address-preview">{createMailingAddressPreview}</pre>
            ) : null}
          </div>
        </details>

        <div className="f-flex f-items-center f-gap-3 f-flex-wrap">
          <button
            type="submit"
            className="f-btn--primary"
            disabled={createStatus === 'saving'}
          >
            {createStatus === 'saving' ? 'Creating…' : 'Create household'}
          </button>
          {createStatus === 'success' ? (
            <span className="f-text-sm f-text-emerald-700">
              Household created.
            </span>
          ) : null}
          {createStatus === 'error' && createError ? (
            <span className="f-text-sm f-text-rose-700">{createError}</span>
          ) : null}
        </div>
      </form>
    </section>
  );
}
