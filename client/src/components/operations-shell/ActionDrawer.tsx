import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { cn } from '../ui/cn';

type ActionDrawerProps = {
  open: boolean;
  onClose(): void;
  children: ReactNode;
  width?: 'default' | 'wide';
  ariaLabel?: string;
};

export function ActionDrawer({
  open,
  onClose,
  children,
  width = 'default',
  ariaLabel = 'Record actions',
}: ActionDrawerProps): JSX.Element | null {
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const previousActiveElementRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    previousActiveElementRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const focusHandle = window.requestAnimationFrame(() => {
      const drawer = drawerRef.current;
      if (!drawer) {
        return;
      }
      const focusable = getFocusableElements(drawer);
      (focusable[0] ?? drawer).focus();
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }

      if (event.key !== 'Tab') {
        return;
      }

      const drawer = drawerRef.current;
      if (!drawer) {
        return;
      }

      const focusable = getFocusableElements(drawer);
      if (focusable.length === 0) {
        event.preventDefault();
        drawer.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;

      if (!active || !drawer.contains(active)) {
        event.preventDefault();
        first.focus();
        return;
      }

      if (event.shiftKey && (active === first || active === drawer)) {
        event.preventDefault();
        last.focus();
        return;
      }

      if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.cancelAnimationFrame(focusHandle);
      window.removeEventListener('keydown', handleKeyDown);
      const previous = previousActiveElementRef.current;
      if (previous && previous.isConnected) {
        previous.focus();
      }
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="drawer-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={drawerRef}
        className={cn('drawer', width === 'wide' && 'drawer--wide')}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        tabIndex={-1}
      >
        {children}
      </div>
    </div>
  );
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((element) => {
    if (element.getAttribute('aria-hidden') === 'true') {
      return false;
    }
    return element.offsetParent !== null || element === document.activeElement;
  });
}
