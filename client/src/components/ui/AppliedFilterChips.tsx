import { cn } from './cn';

export type AppliedFilterChip = {
  id: string;
  label: string;
  onClear(): void;
};

type AppliedFilterChipsProps = {
  items: AppliedFilterChip[];
  onClearAll?(): void;
  className?: string;
};

export function AppliedFilterChips({
  items,
  onClearAll,
  className,
}: AppliedFilterChipsProps): JSX.Element | null {
  if (items.length === 0) {
    return null;
  }

  return (
    <div className={cn('f-flex f-flex-wrap f-items-center f-gap-2', className)}>
      {items.map((chip) => (
        <span
          key={chip.id}
          className="f-inline-flex f-items-center f-gap-1.5 f-rounded-full f-border f-border-slate-200 f-bg-white f-text-slate-700 f-text-[11px] f-font-semibold f-px-2.5 f-py-1"
        >
          <span>{chip.label}</span>
          <button
            type="button"
            className="f-inline-flex f-items-center f-justify-center f-rounded-full f-bg-slate-100 f-text-slate-500 f-text-[10px] f-font-bold f-w-4 f-h-4 hover:f-text-slate-700"
            onClick={chip.onClear}
            aria-label={`Clear ${chip.label}`}
          >
            ×
          </button>
        </span>
      ))}
      {onClearAll ? (
        <button type="button" className="f-text-[11px] f-font-semibold f-text-slate-500 hover:f-text-ink" onClick={onClearAll}>
          Clear all
        </button>
      ) : null}
    </div>
  );
}
