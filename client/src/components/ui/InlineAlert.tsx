import { cn } from './cn';
import { operationsVisual } from './operationsVisual';

type AlertTone = 'error' | 'info' | 'success' | 'warning';

type InlineAlertProps = {
  tone?: AlertTone;
  message: string;
  className?: string;
  role?: 'alert' | 'status';
};

const toneClass: Record<AlertTone, string> = {
  error: 'f-alert--error',
  info: 'f-alert--info',
  success: 'f-alert--success',
  warning: 'f-alert--warning',
};

export function InlineAlert({
  tone = 'info',
  message,
  className,
  role,
}: InlineAlertProps): JSX.Element {
  return (
    <div className={cn(operationsVisual.alert.base, toneClass[tone], className)} role={role}>
      {message}
    </div>
  );
}
