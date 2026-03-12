import { ManualGiftEntry } from '../ManualGiftEntry';

interface ManualGiftEntryDrawerProps {
  open: boolean;
  onClose: () => void;
  onOpenHouseholds?: () => void;
}

export function ManualGiftEntryDrawer({
  open,
  onClose,
  onOpenHouseholds,
}: ManualGiftEntryDrawerProps): JSX.Element | null {
  if (!open) {
    return null;
  }

  return (
    <div className="drawer-backdrop" role="dialog" aria-modal="true">
      <div className="drawer drawer--wide">
        <header className="drawer-header">
          <div>
            <h3 className="f-text-xl f-font-semibold f-text-ink f-m-0">Log manual gift</h3>
          </div>
          <div className="f-flex f-items-center f-gap-2">
            {onOpenHouseholds ? (
              <button type="button" className="f-btn--secondary" onClick={onOpenHouseholds}>
                Households
              </button>
            ) : null}
            <button type="button" className="f-btn--ghost" onClick={onClose}>
              Close
            </button>
          </div>
        </header>

        <div className="f-overflow-y-auto f-pr-1">
          <ManualGiftEntry />
        </div>
      </div>
    </div>
  );
}
