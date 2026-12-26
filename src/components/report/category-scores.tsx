import type { Category } from "@/lib/report/schema";
import { scoreColor } from "./gauge";

/** One bar per category: earned, lost, and hatched for what nobody could judge. */
export function CategoryScores({ categories, linked = false }: { categories: Category[]; linked?: boolean }) {
  return (
    <ul className="space-y-5">
      {categories.map((category) => {
        const share = category.assessed ? (category.earned / category.assessed) * 100 : null;
        const percent = (points: number) => `${(points / category.weight) * 100}%`;
        return (
          <li key={category.id}>
            <div className="flex items-baseline gap-3">
              {linked ? <a href={`#checks-${category.id}`} className="font-bold hover:text-primary">{category.label}</a> : <span className="font-bold">{category.label}</span>}
              <span className="leader" aria-hidden />
              <span className="font-mono text-sm tabular-nums">
                {category.assessed ? category.earned : "–"}
                <span className="text-muted-foreground"> / {category.assessed || category.weight}</span>
              </span>
            </div>
            <div className="mt-2 flex h-1.5 bg-border" aria-hidden>
              <span style={{ width: percent(category.earned), background: scoreColor(share) }} />
              <span className="hatched ml-auto" style={{ width: percent(category.weight - category.assessed) }} />
            </div>
            {category.assessed < category.weight && <p className="mt-1.5 text-sm text-muted-foreground">{category.summary}</p>}
          </li>
        );
      })}
    </ul>
  );
}
