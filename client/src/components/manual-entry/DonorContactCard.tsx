import { ReactNode } from 'react';
import { SectionHeader } from '../common/SectionHeader';

interface DonorContactCardProps {
  children: ReactNode;
  eyebrow?: string;
  title?: string;
  description?: string;
}

export function DonorContactCard({
  children,
  eyebrow,
  title = 'Donor & contact',
  description = 'Capture contact details and confirm the donor.',
}: DonorContactCardProps): JSX.Element {
  return (
    <div className="f-card f-p-4 f-space-y-3">
      <SectionHeader eyebrow={eyebrow} title={title} description={description} compact />
      {children}
    </div>
  );
}
