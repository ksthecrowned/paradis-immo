const TONE_STYLES = {
  success: 'bg-success/10 text-success',
  warning: 'bg-warning/10 text-warning',
  danger: 'bg-danger/10 text-danger',
  neutral: 'bg-muted/12 text-muted',
  accent: 'bg-accent/10 text-accent-ink',
} as const;

export function StatusBadge({
  label,
  tone,
}: {
  label: string;
  tone: 'success' | 'warning' | 'danger' | 'neutral' | 'accent';
}): React.JSX.Element {
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-md px-2.5 py-1 text-[13px] font-semibold ${TONE_STYLES[tone]}`}
    >
      {label}
    </span>
  );
}
