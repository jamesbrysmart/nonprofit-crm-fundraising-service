interface DrawerHeaderProps {
  stagingId: string | null;
  title?: string;
  onClose(): void;
}

export function DrawerHeader({
  stagingId: _stagingId,
  title: _title = 'Staging record',
  onClose,
}: DrawerHeaderProps): JSX.Element {
  return (
    <div className="drawer-header">
      <div className="drawer-header-actions">
        <button type="button" className="f-btn--ghost" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}
