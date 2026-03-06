import { cn } from './cn';

type SearchBarProps = {
  value: string;
  onChange(value: string): void;
  placeholder?: string;
  label?: string;
  className?: string;
};

export function SearchBar({
  value,
  onChange,
  placeholder = 'Search',
  label = 'Search',
  className,
}: SearchBarProps): JSX.Element {
  return (
    <div className={cn('f-field', className)}>
      <label className="f-field-label">{label}</label>
      <input
        type="search"
        className="f-input"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
      />
    </div>
  );
}
