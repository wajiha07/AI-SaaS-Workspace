import { cn } from '@ai-workspace/ui';

/** Three board columns, the middle one in progress. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn('size-8 shrink-0', className)}>
      <rect width="32" height="32" rx="8" className="fill-primary" />
      <g className="fill-primary-foreground">
        <rect x="7" y="8" width="4.5" height="16" rx="1.5" />
        <rect x="13.75" y="8" width="4.5" height="10" rx="1.5" />
        <rect x="20.5" y="8" width="4.5" height="5" rx="1.5" />
      </g>
    </svg>
  );
}
