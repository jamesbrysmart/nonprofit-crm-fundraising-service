import { cn } from './cn';
import { operationsVisual } from './operationsVisual';

type MetricTone = 'default' | 'success' | 'warning' | 'danger';

type MetricCardProps = {
  label: string;
  value: number | string;
  hint?: string;
  tone?: MetricTone;
  className?: string;
};

const toneClass: Record<MetricTone, string> = {
  default: operationsVisual.metric.tone.default,
  success: operationsVisual.metric.tone.success,
  warning: operationsVisual.metric.tone.warning,
  danger: operationsVisual.metric.tone.danger,
};

export function MetricCard({
  label,
  value,
  hint,
  tone = 'default',
  className,
}: MetricCardProps): JSX.Element {
  return (
    <div
      className={cn(
        operationsVisual.metric.base,
        toneClass[tone],
        className,
      )}
    >
      <p className={operationsVisual.metric.label}>{label}</p>
      <p className={operationsVisual.metric.value}>{value}</p>
      {hint ? <p className={operationsVisual.metric.hint}>{hint}</p> : null}
    </div>
  );
}
