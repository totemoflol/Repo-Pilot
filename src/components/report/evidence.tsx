import type { Evidence } from "@/lib/report/schema";

export function EvidenceLinks({ items }: { items: Evidence[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 font-mono text-sm">
      {items.map((item) => (
        <li key={item.label} className="min-w-0 break-all">
          {item.url ? <a href={item.url} rel="noreferrer nofollow" target="_blank" className="text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary">{item.label}</a> : item.label}
        </li>
      ))}
    </ul>
  );
}
