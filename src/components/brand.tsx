import { cn } from "@/lib/utils";

/** The mark: an attitude indicator, horizon tilted, with a branch point as the aircraft. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-7", className)}>
      <circle cx="16" cy="16" r="14" fill="var(--surface)" stroke="var(--foreground)" strokeWidth="2" />
      <path d="M3.6 19.5 28.4 12.5A13 13 0 0 1 3.6 19.5Z" fill="var(--primary)" />
      <path d="M8 16h5m6 0h5M16 13v-3" stroke="var(--foreground)" strokeWidth="2" strokeLinecap="round" />
      <circle cx="16" cy="16" r="2.2" fill="var(--background)" stroke="var(--foreground)" strokeWidth="1.8" />
    </svg>
  );
}
