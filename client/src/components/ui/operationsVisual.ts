export const operationsVisual = {
  shell: {
    summaryBand:
      'f-card f-space-y-3 f-p-3.5 f-border-slate-200 f-bg-white/95',
    queuePanel: 'section-unstyled f-space-y-4',
    feedbackLane: 'f-space-y-2',
  },
  metric: {
    base: 'f-rounded-xl f-border f-bg-white f-px-3 f-py-2 f-shadow-sm',
    label: 'f-m-0 f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500',
    value: 'f-m-0 f-text-[1.1rem] f-leading-tight f-font-semibold f-text-ink',
    hint: 'f-m-0 f-mt-0.5 f-text-[11px] f-text-slate-500',
    tone: {
      default: 'f-border-slate-200',
      success: 'f-border-emerald-200 f-bg-emerald-50/40',
      warning: 'f-border-amber-200 f-bg-amber-50/50',
      danger: 'f-border-rose-200 f-bg-rose-50/40',
    },
  },
  table: {
    frame:
      'f-overflow-x-auto f-rounded-xl f-border f-border-slate-200 f-bg-white f-shadow-card',
    table: 'f-min-w-full f-text-sm f-text-slate-800',
    headerCell:
      'f-text-left f-text-[11px] f-font-semibold f-uppercase f-tracking-[0.08em] f-text-slate-500 f-border-b f-border-slate-200 f-bg-slate-50/80 f-py-2.5 f-px-3',
    dataCell:
      'f-border-b f-border-slate-100 f-px-3 f-py-2.5 f-align-middle f-text-sm f-text-slate-800',
    row: 'f-transition-colors hover:f-bg-slate-50/80',
    highValueRow: 'f-bg-amber-50/45',
    actionCell:
      'f-border-b f-border-slate-100 f-px-3 f-py-2.5 f-align-middle f-text-sm f-text-slate-800 f-text-right',
  },
  chips: {
    group: 'f-flex f-flex-wrap f-gap-1.5',
    button:
      'f-chip f-text-[11px] f-font-semibold f-bg-white f-border f-border-slate-200 f-text-slate-600 f-px-2.5 f-py-1.5 hover:f-border-slate-400',
    buttonActive: 'f-border-primary f-bg-primary/10 f-text-primary',
    count:
      'f-inline-flex f-items-center f-justify-center f-rounded-full f-bg-slate-200 f-text-ink f-text-[10px] f-font-semibold f-px-1.5 f-py-0.5',
  },
  alert: {
    base:
      'f-alert f-flex f-items-start f-gap-2 f-rounded-xl f-border f-px-3 f-py-2 f-text-sm',
  },
} as const;
