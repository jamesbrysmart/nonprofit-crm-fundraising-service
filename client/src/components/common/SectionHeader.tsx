interface SectionHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  compact?: boolean;
}

export function SectionHeader({
  eyebrow,
  title,
  description,
  compact = false,
}: SectionHeaderProps): JSX.Element {
  return (
    <div>
      {eyebrow ? (
        <p className="f-text-xs f-uppercase f-tracking-[0.08em] f-text-slate-500 f-m-0">
          {eyebrow}
        </p>
      ) : null}
      <h3
        className={
          compact
            ? 'f-text-base f-font-semibold f-text-ink f-m-0'
            : 'f-text-xl f-font-semibold f-text-ink f-mt-1 f-mb-0'
        }
      >
        {title}
      </h3>
      {description ? (
        <p className={compact ? 'f-text-xs f-text-slate-500 f-mt-1 f-mb-0' : 'small-text f-mt-1'}>
          {description}
        </p>
      ) : null}
    </div>
  );
}
