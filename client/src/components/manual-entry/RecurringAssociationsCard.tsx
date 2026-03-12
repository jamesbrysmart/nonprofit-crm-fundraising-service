import { ReactNode, useEffect, useState } from 'react';
import { SectionHeader } from '../common/SectionHeader';

interface RecurringAssociationsCardProps {
  children: ReactNode;
  isActive?: boolean;
}

export function RecurringAssociationsCard({
  children,
  isActive = false,
}: RecurringAssociationsCardProps): JSX.Element {
  const [isOpen, setIsOpen] = useState(isActive);

  useEffect(() => {
    if (isActive) {
      setIsOpen(true);
    }
  }, [isActive]);

  return (
    <details
      className="f-card f-p-4"
      open={isOpen}
      onToggle={(event) => setIsOpen(event.currentTarget.open)}
    >
      <summary className="f-cursor-pointer f-list-none">
        <SectionHeader
          eyebrow="Optional"
          title="Recurring & associations"
          description="Link an existing recurring agreement when needed."
          compact
        />
      </summary>
      <div className="f-mt-3">{children}</div>
    </details>
  );
}
