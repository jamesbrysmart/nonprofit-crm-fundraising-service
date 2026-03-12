import { ReactNode } from 'react';
import { SectionHeader } from '../common/SectionHeader';

interface OrganisationDetailsCardProps {
  children: ReactNode;
}

export function OrganisationDetailsCard({ children }: OrganisationDetailsCardProps): JSX.Element {
  return (
    <div className="f-card f-p-4 f-space-y-3">
      <SectionHeader
        eyebrow="Organisation"
        title="Organisation & opportunity"
        description="Link the company or grant record."
        compact
      />
      {children}
    </div>
  );
}
