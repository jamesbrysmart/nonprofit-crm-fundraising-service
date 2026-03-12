import { ReactNode } from 'react';
import { SectionHeader } from '../common/SectionHeader';

export function GiftBasicsCard({ children }: { children: ReactNode }): JSX.Element {
  return (
    <div className="f-card f-p-4 f-space-y-3">
      <SectionHeader
        eyebrow="Gift"
        title="Gift basics"
        description="Amount, date, and coding."
        compact
      />
      {children}
    </div>
  );
}
