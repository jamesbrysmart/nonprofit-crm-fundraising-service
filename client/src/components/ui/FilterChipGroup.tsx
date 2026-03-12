import { cn } from './cn';
import { operationsVisual } from './operationsVisual';

export type FilterChipItem = {
  id: string;
  label: string;
  count?: number;
  active?: boolean;
  onClick(): void;
};

type FilterChipGroupProps = {
  items: FilterChipItem[];
  className?: string;
};

export function FilterChipGroup({ items, className }: FilterChipGroupProps): JSX.Element {
  return (
    <div className={cn(operationsVisual.chips.group, className)}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={item.onClick}
          className={cn(
            operationsVisual.chips.button,
            item.active && operationsVisual.chips.buttonActive,
          )}
        >
          <span>{item.label}</span>
          {typeof item.count === 'number' ? (
            <span className={operationsVisual.chips.count}>
              {item.count}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}
