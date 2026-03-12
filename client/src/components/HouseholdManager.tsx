import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  HouseholdMemberRecord,
  HouseholdRecord,
  PersonDuplicate,
  PersonRecord,
  addHouseholdMember,
  copyHouseholdAddressToMember,
  createHousehold,
  fetchHousehold,
  fetchHouseholdMembers,
  fetchHouseholds,
  fetchPerson,
  removeHouseholdMember,
  updateHousehold,
} from '../api';
import {
  HouseholdChooseSection,
  HouseholdCreateSection,
  HouseholdModeSelector,
  HouseholdSearchSection,
  SelectedHouseholdSection,
} from './household-manager/HouseholdManagerSections';
import {
  AddressFormState,
  HouseholdMode,
  addressFormFromRecord,
  buildEnvelopeName,
  emptyAddressForm,
  mailingAddressFromForm,
} from './household-manager/householdManagerUtils';

export function HouseholdManager(): JSX.Element {
  const [mode, setMode] = useState<HouseholdMode>('choose');
  const [searchTerm, setSearchTerm] = useState('');
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [households, setHouseholds] = useState<HouseholdRecord[]>([]);

  const [selectedHouseholdId, setSelectedHouseholdId] = useState<string | null>(null);
  const [selectedHousehold, setSelectedHousehold] = useState<HouseholdRecord | null>(null);
  const [householdLoading, setHouseholdLoading] = useState(false);
  const [householdError, setHouseholdError] = useState<string | null>(null);
  const [members, setMembers] = useState<HouseholdMemberRecord[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [memberActionError, setMemberActionError] = useState<string | null>(null);

  const [editEnvelopeName, setEditEnvelopeName] = useState('');
  const [editSalutationFormal, setEditSalutationFormal] = useState('');
  const [editSalutationInformal, setEditSalutationInformal] = useState('');
  const [editAddress, setEditAddress] = useState<AddressFormState>(emptyAddressForm);
  const [updateStatus, setUpdateStatus] = useState<'idle' | 'saving' | 'error' | 'success'>(
    'idle',
  );
  const [updateError, setUpdateError] = useState<string | null>(null);

  const [createName, setCreateName] = useState('');
  const [createEnvelopeName, setCreateEnvelopeName] = useState('');
  const [createSalutationFormal, setCreateSalutationFormal] = useState('');
  const [createSalutationInformal, setCreateSalutationInformal] = useState('');
  const [createAddress, setCreateAddress] = useState<AddressFormState>(emptyAddressForm);
  const [pendingMembers, setPendingMembers] = useState<PersonRecord[]>([]);
  const [primaryPendingId, setPrimaryPendingId] = useState<string | null>(null);
  const [createStatus, setCreateStatus] = useState<'idle' | 'saving' | 'error' | 'success'>('idle');
  const [createError, setCreateError] = useState<string | null>(null);
  const [duplicateHouseholds, setDuplicateHouseholds] = useState<HouseholdRecord[]>([]);

  const [addMemberContact, setAddMemberContact] = useState<PersonDuplicate | null>(null);
  const [addMemberPerson, setAddMemberPerson] = useState<PersonRecord | null>(null);
  const [addMakePrimary, setAddMakePrimary] = useState(false);
  const [addStatus, setAddStatus] = useState<'idle' | 'saving'>('idle');
  const [addError, setAddError] = useState<string | null>(null);

  const loadHouseholdList = useCallback(
    async (term: string) => {
      setListLoading(true);
      setListError(null);
      try {
        const response = await fetchHouseholds({
          search: term,
          limit: 25,
        });
        const normalizedTerm = term.toLowerCase();
        const filtered = response.households.filter((household) =>
          (household.name ?? '').toLowerCase().includes(normalizedTerm),
        );
        setHouseholds(filtered);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to load households.';
        setListError(message);
        setHouseholds([]);
      } finally {
        setListLoading(false);
      }
    },
    [],
  );

  const loadHouseholdDetails = useCallback(
    async (householdId: string) => {
      setSelectedHouseholdId(householdId);
      setHouseholdLoading(true);
      setMembersLoading(true);
      setHouseholdError(null);
      setUpdateStatus('idle');
      setUpdateError(null);
      setMemberActionError(null);
      try {
        const [record, memberList] = await Promise.all([
          fetchHousehold(householdId),
          fetchHouseholdMembers(householdId, { limit: 50 }),
        ]);

        if (!record) {
          throw new Error('Household not found.');
        }

        setSelectedHousehold(record);
        setMembers(memberList.members);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Failed to load household details.';
        setHouseholdError(message);
        setSelectedHousehold(null);
        setMembers([]);
      } finally {
        setHouseholdLoading(false);
        setMembersLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!selectedHousehold) {
      setEditEnvelopeName('');
      setEditSalutationFormal('');
      setEditSalutationInformal('');
      setEditAddress(emptyAddressForm);
      return;
    }

    setEditEnvelopeName(selectedHousehold.envelopeName ?? '');
    setEditSalutationFormal(selectedHousehold.salutationFormal ?? '');
    setEditSalutationInformal(selectedHousehold.salutationInformal ?? '');
    setEditAddress(addressFormFromRecord(selectedHousehold.mailingAddress));
  }, [selectedHousehold]);

  useEffect(() => {
    let cancelled = false;
    const householdIds = new Set<string>();

    for (const member of pendingMembers) {
      if (member.householdId) {
        householdIds.add(member.householdId);
      }
    }

    if (householdIds.size === 0) {
      setDuplicateHouseholds([]);
      return;
    }

    void (async () => {
      const matches: HouseholdRecord[] = [];

      for (const id of householdIds) {
        try {
          const record = await fetchHousehold(id);
          if (!cancelled && record) {
            matches.push(record);
          }
        } catch {
          // ignore missing households
        }
      }

      if (!cancelled) {
        setDuplicateHouseholds(matches);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pendingMembers]);

  useEffect(() => {
    if (!addMemberContact?.id) {
      setAddMemberPerson(null);
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const person = await fetchPerson(addMemberContact.id ?? '');
        if (!cancelled) {
          setAddMemberPerson(person);
        }
      } catch {
        if (!cancelled) {
          setAddMemberPerson(null);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [addMemberContact]);

  const handleHouseholdSearch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const term = searchTerm.trim();
    if (term.length < 2) {
      setHouseholds([]);
      setListError('Enter at least two characters to search for a household name.');
      return;
    }
    await loadHouseholdList(term);
  };

  const handleQueueMember = async (contact: PersonDuplicate | null) => {
    if (!contact?.id) {
      setCreateError('Select an existing contact to add.');
      return;
    }

    if (pendingMembers.some((member) => member.id === contact.id)) {
      setCreateError('That contact is already in the pending list.');
      return;
    }

    try {
      const person = await fetchPerson(contact.id);
      if (!person) {
        setCreateError('Unable to load contact details. Try again.');
        return;
      }

      setPendingMembers((current) => [...current, person]);
      if (!primaryPendingId) {
        setPrimaryPendingId(person.id);
      }
      if (person.lastName && createName.trim().length === 0) {
        setCreateName(`${person.lastName} Household`);
      }
      if (createEnvelopeName.trim().length === 0) {
        setCreateEnvelopeName(buildEnvelopeName(person));
      }
      setCreateError(null);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to load contact details.';
      setCreateError(message);
    }
  };

  const handleRemovePendingMember = (contactId: string) => {
    setPendingMembers((current) => {
      const next = current.filter((member) => member.id !== contactId);
      if (primaryPendingId === contactId) {
        setPrimaryPendingId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const handleCopyAddressFromPrimary = async () => {
    if (!primaryPendingId) {
      setCreateError('Select a primary member before copying their address.');
      return;
    }
    try {
      const person = await fetchPerson(primaryPendingId);
      if (person?.mailingAddress) {
        setCreateAddress(addressFormFromRecord(person.mailingAddress));
        setCreateError(null);
      } else {
        setCreateError('Primary member has no mailing address to copy.');
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to copy address.';
      setCreateError(message);
    }
  };

  const handleCreateHousehold = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreateStatus('saving');
    setCreateError(null);
    setMemberActionError(null);
    try {
      if (pendingMembers.length === 0) {
        throw new Error('Add at least one pending member before creating a household.');
      }

      const householdName = createName.trim();
      if (householdName.length === 0) {
        throw new Error('Household name is required.');
      }

      const payload: Record<string, unknown> = {
        name: householdName,
      };

      const primaryMember = pendingMembers.find((member) => member.id === primaryPendingId);
      if (primaryMember?.id) {
        payload.primaryContactId = primaryMember.id;
      }

      const envelope = createEnvelopeName.trim();
      if (envelope.length > 0) {
        payload.envelopeName = envelope;
      }

      const salutationFormal = createSalutationFormal.trim();
      if (salutationFormal.length > 0) {
        payload.salutationFormal = salutationFormal;
      }

      const salutationInformal = createSalutationInformal.trim();
      if (salutationInformal.length > 0) {
        payload.salutationInformal = salutationInformal;
      }

      const mailingAddress = mailingAddressFromForm(createAddress);
      if (mailingAddress) {
        payload.mailingAddress = mailingAddress;
      }

      const created = await createHousehold(payload);
      setCreateStatus('success');
      const activeSearch = searchTerm.trim().toLowerCase();
      setHouseholds((prev) => {
        if (
          activeSearch.length >= 2 &&
          !(created.name ?? '').toLowerCase().includes(activeSearch)
        ) {
          return prev;
        }

        return [created, ...prev.filter((entry) => entry.id !== created.id)];
      });
      setCreateName('');
      setCreateEnvelopeName('');
      setCreateSalutationFormal('');
      setCreateSalutationInformal('');
      setCreateAddress(emptyAddressForm);
      setPendingMembers([]);
      setPrimaryPendingId(null);
      setDuplicateHouseholds([]);

      for (const member of pendingMembers) {
        await addHouseholdMember(created.id, {
          contactId: member.id,
          makePrimary: member.id === primaryMember?.id,
        });
      }

      await loadHouseholdDetails(created.id);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to create household.';
      setCreateStatus('error');
      setCreateError(message);
    }
  };

  const handleUpdateHousehold = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedHouseholdId) {
      return;
    }
    setUpdateStatus('saving');
    setUpdateError(null);
    try {
      const payload = {
        envelopeName: editEnvelopeName.trim() || null,
        salutationFormal: editSalutationFormal.trim() || null,
        salutationInformal: editSalutationInformal.trim() || null,
        mailingAddress: mailingAddressFromForm(editAddress),
      };

      const updated = await updateHousehold(selectedHouseholdId, payload);
      setSelectedHousehold(updated);
      setHouseholds((prev) =>
        prev.map((entry) => (entry.id === updated.id ? updated : entry)),
      );
      setUpdateStatus('success');
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to update household.';
      setUpdateStatus('error');
      setUpdateError(message);
    }
  };

  const handleAddMember = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedHouseholdId) {
      return;
    }
    if (!addMemberContact?.id) {
      setAddError('Select an existing contact to add.');
      return;
    }

    setAddStatus('saving');
    setAddError(null);
    setMemberActionError(null);

    try {
      const member = await addHouseholdMember(selectedHouseholdId, {
        contactId: addMemberContact.id,
        makePrimary: addMakePrimary,
      });
      setMembers((prev) => {
        const existingIndex = prev.findIndex((entry) => entry.id === member.id);
        if (existingIndex >= 0) {
          const next = [...prev];
          next[existingIndex] = member;
          return next;
        }
        return [...prev, member];
      });

      if (addMakePrimary) {
        setSelectedHousehold((current) =>
          current ? { ...current, primaryContactId: member.id } : current,
        );
      }

      setAddMemberContact(null);
      setAddMemberPerson(null);
      setAddMakePrimary(false);
      setAddStatus('idle');
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to add member.';
      setAddStatus('idle');
      setAddError(message);
    }
  };

  const handleRemoveMember = async (contactId: string) => {
    if (!selectedHouseholdId) {
      return;
    }
    setMemberActionError(null);
    try {
      const record = await removeHouseholdMember(selectedHouseholdId, contactId);
      setMembers((prev) => prev.filter((entry) => entry.id !== record.id));
      if (selectedHousehold?.primaryContactId === record.id) {
        setSelectedHousehold((current) =>
          current ? { ...current, primaryContactId: undefined } : current,
        );
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to remove member.';
      setMemberActionError(message);
    }
  };

  const handleCopyAddress = async (contactId: string) => {
    if (!selectedHouseholdId) {
      return;
    }
    if (!selectedHousehold?.mailingAddress) {
      setMemberActionError('Add a household address before copying to members.');
      return;
    }
    setMemberActionError(null);
    try {
      const updated = await copyHouseholdAddressToMember(selectedHouseholdId, {
        contactId,
        mailingAddress: selectedHousehold.mailingAddress,
      });
      setMembers((prev) =>
        prev.map((entry) => (entry.id === updated.id ? updated : entry)),
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to copy address to contact.';
      setMemberActionError(message);
    }
  };

  const createMailingAddressPreview = useMemo(() => {
    const address = mailingAddressFromForm(createAddress);
    if (!address) {
      return '';
    }

    return [
      address.line1,
      address.line2,
      [address.city, address.region].filter(Boolean).join(', '),
      address.postalCode,
      address.country,
    ]
      .filter(Boolean)
      .join('\n');
  }, [createAddress]);

  const resetSearchFlow = () => {
    setSearchTerm('');
    setHouseholds([]);
    setListError(null);
    setSelectedHouseholdId(null);
    setSelectedHousehold(null);
    setHouseholdError(null);
    setHouseholdLoading(false);
    setMembers([]);
    setMembersLoading(false);
    setMemberActionError(null);
    setUpdateStatus('idle');
    setUpdateError(null);
    setAddMemberContact(null);
    setAddMemberPerson(null);
    setAddMakePrimary(false);
    setAddStatus('idle');
    setAddError(null);
    setMode('choose');
  };

  return (
    <div className="f-space-y-5">
      <HouseholdModeSelector
        mode={mode}
        selectedHousehold={selectedHousehold}
        pendingMemberCount={pendingMembers.length}
        onSelectMode={setMode}
        onReset={resetSearchFlow}
      />

      {selectedHousehold ? (
        <SelectedHouseholdSection
          selectedHousehold={selectedHousehold}
          householdLoading={householdLoading}
          householdError={householdError}
          memberActionError={memberActionError}
          members={members}
          membersLoading={membersLoading}
          editEnvelopeName={editEnvelopeName}
          editSalutationFormal={editSalutationFormal}
          editSalutationInformal={editSalutationInformal}
          editAddress={editAddress}
          updateStatus={updateStatus}
          updateError={updateError}
          addMemberContact={addMemberContact}
          addMemberPerson={addMemberPerson}
          addMakePrimary={addMakePrimary}
          addStatus={addStatus}
          addError={addError}
          onEditEnvelopeName={setEditEnvelopeName}
          onEditSalutationFormal={setEditSalutationFormal}
          onEditSalutationInformal={setEditSalutationInformal}
          onEditAddress={setEditAddress}
          onUpdateHousehold={handleUpdateHousehold}
          onCopyAddress={handleCopyAddress}
          onRemoveMember={handleRemoveMember}
          onSelectAddMember={setAddMemberContact}
          onAddMakePrimary={setAddMakePrimary}
          onAddMember={handleAddMember}
        />
      ) : null}

      {mode === 'choose' && !selectedHousehold ? <HouseholdChooseSection /> : null}

      {mode === 'search' ? (
        <HouseholdSearchSection
          searchTerm={searchTerm}
          listLoading={listLoading}
          listError={listError}
          households={households}
          onSearchTermChange={setSearchTerm}
          onSearch={handleHouseholdSearch}
          onReset={resetSearchFlow}
          onOpenHousehold={loadHouseholdDetails}
        />
      ) : null}

      {mode === 'create' ? (
        <HouseholdCreateSection
          createName={createName}
          createEnvelopeName={createEnvelopeName}
          createSalutationFormal={createSalutationFormal}
          createSalutationInformal={createSalutationInformal}
          createAddress={createAddress}
          pendingMembers={pendingMembers}
          primaryPendingId={primaryPendingId}
          createStatus={createStatus}
          createError={createError}
          duplicateHouseholds={duplicateHouseholds}
          createMailingAddressPreview={createMailingAddressPreview}
          onCreateNameChange={setCreateName}
          onCreateEnvelopeNameChange={setCreateEnvelopeName}
          onCreateSalutationFormalChange={setCreateSalutationFormal}
          onCreateSalutationInformalChange={setCreateSalutationInformal}
          onCreateAddressChange={setCreateAddress}
          onQueueMember={handleQueueMember}
          onSelectPrimaryPending={setPrimaryPendingId}
          onRemovePendingMember={handleRemovePendingMember}
          onOpenDuplicateHousehold={async (household) => {
            setMode('search');
            setSearchTerm(household.name ?? '');
            await loadHouseholdDetails(household.id);
          }}
          onCopyAddressFromPrimary={handleCopyAddressFromPrimary}
          onCreateHousehold={handleCreateHousehold}
        />
      ) : null}
    </div>
  );
}
