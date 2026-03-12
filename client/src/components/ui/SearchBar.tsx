import { cn } from './cn';

type SearchBarProps = {
  value: string;
  onChange(value: string): void;
  placeholder?: string;
  label?: string;
  className?: string;
  compact?: boolean;
  hideLabel?: boolean;
};

export function SearchBar({
  value,
  onChange,
  placeholder = 'Search',
  label = 'Search',
  className,
  compact = false,
  hideLabel = false,
}: SearchBarProps): JSX.Element {
  return (
    <div className={cn('f-field', className)}>
      <label className={hideLabel ? 'f-sr-only' : 'f-field-label'}>{label}</label>
      <input
        type="search"
        className={cn('f-input', compact && 'f-h-10')}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={hideLabel ? label : undefined}
      />
    </div>
  );
}
