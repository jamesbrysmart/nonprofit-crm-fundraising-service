import type { ChangeEvent } from 'react';
import { useManualGiftEntryController } from '../hooks/useManualGiftEntryController';
import { GIFT_INTENT_OPTIONS } from '../types/giftIntent';
import { GiftBasicsCard } from './manual-entry/GiftBasicsCard';
import { DonorContactCard } from './manual-entry/DonorContactCard';
import { DonorSearchModal } from './manual-entry/DonorSearchModal';
import { DonorSelectionPanel } from './manual-entry/DonorSelectionPanel';
import { GiftTypeCard } from './manual-entry/GiftTypeCard';
import { OpportunityCompanyCard } from './manual-entry/OpportunityCompanyCard';
import { OrganisationDetailsCard } from './manual-entry/OrganisationDetailsCard';
import { RecurringAssociationsCard } from './manual-entry/RecurringAssociationsCard';
import { ManualGiftStatus } from './manual-entry/ManualGiftStatus';
import { RecurringAgreementSelector } from './manual-entry/RecurringAgreementSelector';
import { DuplicatePanel } from './manual-entry/DuplicatePanel';
import { GiftDetailsForm } from './common/GiftDetailsForm';

export function ManualGiftEntry(): JSX.Element {
  const {
    formState,
    status,
    appealOptions,
    appealsLoading,
    appealLoadError,
    fundOptions,
    fundsLoading,
    fundLoadError,
    showDuplicates,
    duplicateLookupError,
    classifiedDuplicates,
    selectedDuplicateId,
    selectedDonor,
    potentialDuplicateMessage,
    isSubmitDisabled,
    isOrganisationFlow,
    isRecurring,
    recurringSearch,
    selectedRecurringId,
    filteredRecurringOptions,
    hasAnyRecurringAgreements,
    opportunitySearchTerm,
    opportunityOptions,
    opportunityLoading,
    opportunityLookupError,
    selectedOpportunity,
    companySearchTerm,
    companyResults,
    companyLookupBusy,
    companyLookupError,
    isSearchModalOpen,
    searchTerm,
    searchResults,
    searchLoading,
    searchError,
    giftLink,
    batchOptions,
    batchLoading,
    batchError,
    batchSelection,
    batchName,
    batchExpectedCount,
    batchExpectedAmount,
    newBatchOption,
    handleChange,
    handleInKindToggle,
    handleSubmit,
    handleSelectDonor,
    handleClearSelectedDonor,
    handleUseExistingContact,
    handleCreateWithNewContact,
    openSearchModal,
    closeSearchModal,
    setSearchTerm,
    handleSearchSubmit,
    setOpportunitySearchTerm,
    handleSelectOpportunity,
    handleClearOpportunity,
    setCompanySearchTerm,
    handleCompanyLookup,
    handleSelectCompany,
    handleClearCompany,
    handleToggleRecurring,
    setRecurringSearch,
    handleSelectRecurring,
    handleBatchSelectionChange,
    setBatchName,
    setBatchExpectedCount,
    setBatchExpectedAmount,
  } = useManualGiftEntryController();

  const handleDetailsChange = (field: string, value: string | boolean) => {
    const mapping: Record<string, string> = {
      amount: 'amountValue',
      currency: 'currencyCode',
      date: 'giftDate',
      fundId: 'fundId',
      appealId: 'appealId',
    };
    const targetName = mapping[field as string];
    if (!targetName) {
      return;
    }
    const syntheticEvent = {
      target: {
        name: targetName,
        value: typeof value === 'string' ? value : value.toString(),
      },
    } as ChangeEvent<HTMLInputElement>;
    handleChange(syntheticEvent);
  };

  const donorSelection = (
    <DonorSelectionPanel
      selectedDonor={selectedDonor}
      onChangeDonor={() => {
        handleClearSelectedDonor();
        openSearchModal();
      }}
      onClearSelectedDonor={handleClearSelectedDonor}
      duplicateLookupError={duplicateLookupError}
      showDuplicates={showDuplicates}
      classifiedDuplicates={classifiedDuplicates}
      selectedDuplicateId={selectedDuplicateId}
      onSelectDuplicate={(id) => handleSelectDonor(id, { closeModal: false })}
      onOpenSearch={openSearchModal}
      potentialDuplicateMessage={potentialDuplicateMessage}
      disableActions={status.state === 'submitting'}
    />
  );

  const hasOrganisationLink = formState.companyId.trim().length > 0;
  const canSearchOpportunities = isOrganisationFlow
    ? hasOrganisationLink
    : Boolean(selectedDuplicateId);
  const opportunityBlockedMessage = isOrganisationFlow
    ? 'Link an organisation to surface related opportunities.'
    : 'Select a donor to surface related opportunities.';

  return (
    <div className="f-space-y-4">
      <form onSubmit={handleSubmit} className="f-space-y-4">
        <fieldset
          disabled={status.state === 'submitting'}
          className="f-space-y-4 f-border-0 f-p-0 f-m-0"
        >
          <GiftTypeCard>
            <div className="f-field">
              <label htmlFor="giftIntent" className="f-field-label">
                Gift intent
              </label>
              <select
                id="giftIntent"
                name="giftIntent"
                value={formState.giftIntent}
                onChange={handleChange}
                className="f-input"
              >
                {GIFT_INTENT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <p className="f-help-text">
                This choice keeps the workflow focused on either donors or organisations.
              </p>
            </div>
          </GiftTypeCard>

          {isOrganisationFlow ? (
            <OrganisationDetailsCard>
              <OpportunityCompanyCard
                giftIntent={formState.giftIntent}
                showCompanyLookup
                canSearchOpportunities={canSearchOpportunities}
                opportunityBlockedMessage={opportunityBlockedMessage}
                companyId={formState.companyId}
                companyName={formState.companyName}
                companySearchTerm={companySearchTerm}
                companyLookupBusy={companyLookupBusy}
                companyLookupError={companyLookupError}
                companyResults={companyResults}
                onCompanySearchTermChange={setCompanySearchTerm}
                onCompanyLookup={handleCompanyLookup}
                onSelectCompany={handleSelectCompany}
                onClearCompany={handleClearCompany}
                opportunitySearchTerm={opportunitySearchTerm}
                onOpportunitySearchTermChange={setOpportunitySearchTerm}
                opportunityLoading={opportunityLoading}
                opportunityLookupError={opportunityLookupError}
                opportunityOptions={opportunityOptions}
                onSelectOpportunity={handleSelectOpportunity}
                onClearOpportunity={handleClearOpportunity}
                selectedOpportunity={selectedOpportunity}
                disabled={status.state === 'submitting'}
                formState={{
                  isInKind: formState.isInKind,
                  inKindDescription: formState.inKindDescription,
                  estimatedValue: formState.estimatedValue,
                }}
                onToggleInKind={handleInKindToggle}
                onFieldChange={handleChange}
              />
            </OrganisationDetailsCard>
          ) : null}

          {!isOrganisationFlow ? (
            <DonorContactCard>
              <div className="f-field">
                <label htmlFor="contactFirstName" className="f-field-label">
                  First name
                </label>
                <input
                  id="contactFirstName"
                  name="contactFirstName"
                  type="text"
                  autoComplete="given-name"
                  autoFocus
                  required
                  value={formState.contactFirstName}
                  onChange={handleChange}
                  className="f-input"
                />
              </div>

              <div className="f-field">
                <label htmlFor="contactLastName" className="f-field-label">
                  Last name
                </label>
                <input
                  id="contactLastName"
                  name="contactLastName"
                  type="text"
                  autoComplete="family-name"
                  required
                  value={formState.contactLastName}
                  onChange={handleChange}
                  className="f-input"
                />
              </div>

              <div className="f-field">
                <label htmlFor="contactEmail" className="f-field-label">
                  Email (optional)
                </label>
                <input
                  id="contactEmail"
                  name="contactEmail"
                  type="email"
                  autoComplete="email"
                  value={formState.contactEmail}
                  onChange={handleChange}
                  className="f-input"
                />
              </div>

              {donorSelection}
            </DonorContactCard>
          ) : null}

          <GiftBasicsCard>
            <GiftDetailsForm
              values={{
                amount: formState.amountValue,
                currency: formState.currencyCode,
                date: formState.giftDate,
                fundId: formState.fundId,
                appealId: formState.appealId,
              }}
              onChange={handleDetailsChange}
              fundOptions={fundOptions}
              fundsLoading={fundsLoading}
              fundsError={fundLoadError}
              appealOptions={appealOptions}
              appealsLoading={appealsLoading}
              appealsError={appealLoadError}
              disabled={status.state === 'submitting'}
              showFund
              showOpportunity={false}
              showIntent={false}
              showNotes={false}
              showInKind={false}
            />

            <p className="f-text-sm f-font-semibold f-text-ink f-mt-4 f-mb-0">Gift context</p>

            {!isOrganisationFlow ? (
              <OpportunityCompanyCard
                giftIntent={formState.giftIntent}
                showCompanyLookup={false}
                canSearchOpportunities={canSearchOpportunities}
                opportunityBlockedMessage={opportunityBlockedMessage}
                companyId={formState.companyId}
                companyName={formState.companyName}
                companySearchTerm={companySearchTerm}
                companyLookupBusy={companyLookupBusy}
                companyLookupError={companyLookupError}
                companyResults={companyResults}
                onCompanySearchTermChange={setCompanySearchTerm}
                onCompanyLookup={handleCompanyLookup}
                onSelectCompany={handleSelectCompany}
                onClearCompany={handleClearCompany}
                opportunitySearchTerm={opportunitySearchTerm}
                onOpportunitySearchTermChange={setOpportunitySearchTerm}
                opportunityLoading={opportunityLoading}
                opportunityLookupError={opportunityLookupError}
                opportunityOptions={opportunityOptions}
                onSelectOpportunity={handleSelectOpportunity}
                onClearOpportunity={handleClearOpportunity}
                selectedOpportunity={selectedOpportunity}
                disabled={status.state === 'submitting'}
                formState={{
                  isInKind: formState.isInKind,
                  inKindDescription: formState.inKindDescription,
                  estimatedValue: formState.estimatedValue,
                }}
                onToggleInKind={handleInKindToggle}
                onFieldChange={handleChange}
              />
            ) : null}

            <div className="f-field">
              <label htmlFor="giftName" className="f-field-label">
                Gift name (optional)
              </label>
              <input
                id="giftName"
                name="giftName"
                type="text"
                placeholder="Spring Appeal Donation"
                value={formState.giftName}
                onChange={handleChange}
                className="f-input"
              />
            </div>

            <div className="f-field">
              <label htmlFor="giftBatch" className="f-field-label">
                Gift batch (optional)
              </label>
              <select
                id="giftBatch"
                name="giftBatch"
                value={batchSelection}
                onChange={(event) => handleBatchSelectionChange(event.target.value)}
                className="f-input"
                disabled={status.state === 'submitting' || batchLoading}
              >
                <option value="">No batch</option>
                {batchOptions.map((batch) => (
                  <option key={batch.id} value={batch.id}>
                    {batch.name || batch.id}
                  </option>
                ))}
                <option value={newBatchOption}>Create new batch…</option>
              </select>
              <p className="f-help-text">
                Use batches when you want to review or process a group of gifts together.
              </p>
              {batchError ? (
                <p className="f-text-xs f-text-danger f-mt-1">{batchError}</p>
              ) : null}
            </div>

            {batchSelection === newBatchOption ? (
              <div className="f-rounded-lg f-border f-border-slate-200 f-bg-white f-p-4 f-space-y-3">
                <div className="f-field">
                  <label htmlFor="batchName" className="f-field-label">
                    Batch name
                  </label>
                  <input
                    id="batchName"
                    name="batchName"
                    type="text"
                    placeholder="Event day gifts"
                    value={batchName}
                    onChange={(event) => setBatchName(event.target.value)}
                    className="f-input"
                    disabled={status.state === 'submitting'}
                  />
                </div>
                <div className="f-grid f-gap-3 md:f-grid-cols-2">
                  <div className="f-field">
                    <label htmlFor="batchExpectedCount" className="f-field-label">
                      Expected count (optional)
                    </label>
                    <input
                      id="batchExpectedCount"
                      name="batchExpectedCount"
                      type="number"
                      min="0"
                      step="1"
                      value={batchExpectedCount}
                      onChange={(event) => setBatchExpectedCount(event.target.value)}
                      className="f-input"
                      disabled={status.state === 'submitting'}
                    />
                  </div>
                  <div className="f-field">
                    <label htmlFor="batchExpectedAmount" className="f-field-label">
                      Expected amount (optional)
                    </label>
                    <input
                      id="batchExpectedAmount"
                      name="batchExpectedAmount"
                      type="number"
                      min="0"
                      step="0.01"
                      value={batchExpectedAmount}
                      onChange={(event) => setBatchExpectedAmount(event.target.value)}
                      className="f-input"
                      disabled={status.state === 'submitting'}
                    />
                  </div>
                </div>
              </div>
            ) : null}
          </GiftBasicsCard>
          <RecurringAssociationsCard isActive={isRecurring}>
            <RecurringAgreementSelector
              isRecurring={isRecurring}
              onToggleRecurring={handleToggleRecurring}
              recurringSearch={recurringSearch}
              onRecurringSearchChange={setRecurringSearch}
              filteredRecurringOptions={filteredRecurringOptions}
              hasAnyAgreements={hasAnyRecurringAgreements}
              selectedRecurringId={selectedRecurringId}
              onSelectRecurring={handleSelectRecurring}
            />
          </RecurringAssociationsCard>
        </fieldset>

        <ManualGiftStatus
          status={
            status.state === 'success'
              ? { state: 'success', message: `Gift processed in Twenty (gift id ${status.giftId}).`, link: giftLink }
              : status.state === 'error'
              ? { state: 'error', message: status.message }
              : { state: status.state }
          }
          isSubmitDisabled={isSubmitDisabled}
          showDuplicates={showDuplicates}
        />
      </form>

      {showDuplicates && classifiedDuplicates.length > 0 ? (
        <DuplicatePanel
          classifiedDuplicates={classifiedDuplicates}
          selectedDuplicateId={selectedDuplicateId}
          onSelectDuplicate={(id) => handleSelectDonor(id, { closeModal: false })}
          onCreateWithNewContact={handleCreateWithNewContact}
          onUseExistingContact={handleUseExistingContact}
          onOpenSearch={openSearchModal}
          disableActions={status.state === 'submitting'}
        />
      ) : null}

      <DonorSearchModal
        isOpen={isSearchModalOpen}
        onClose={closeSearchModal}
        searchTerm={searchTerm}
        onSearchTermChange={setSearchTerm}
        onSearchSubmit={handleSearchSubmit}
        searchLoading={searchLoading}
        searchError={searchError}
        searchResults={searchResults}
        onSelectDonor={handleSelectDonor}
        formState={{
          contactFirstName: formState.contactFirstName,
          contactLastName: formState.contactLastName,
          contactEmail: formState.contactEmail,
        }}
      />
    </div>
  );
}
