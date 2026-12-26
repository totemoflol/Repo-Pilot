import type { Report } from "@/lib/report/schema";

type Row = Report["dependencies"][number];
const STATE: Record<Row["state"], [text: string, color: string]> = {
  current: ["Up to date", "text-normal"],
  update: ["Update available", "text-foreground"],
  behind: ["Breaking release behind", "text-caution"],
  unknown: ["Not verified", "text-muted-foreground"],
};

export function DependencyTable({ dependencies }: { dependencies: Row[] }) {
  const cell = "py-3 pr-6 align-top";
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Direct dependencies">
      <table className="w-full min-w-160 text-left text-sm">
        <thead>
          <tr className="border-b border-border-strong text-muted-foreground">
            {["Package", "In use", "Newest", "State", "Advisories"].map((title) => <th key={title} scope="col" className="py-3 pr-6 font-normal">{title}</th>)}
          </tr>
        </thead>
        <tbody>
          {dependencies.map((d) => (
            <tr key={`${d.ecosystem}:${d.manifest}:${d.name}`} className="border-b">
              <th scope="row" className={`${cell} font-mono font-normal`}>
                {d.name}
                {d.dev && <span className="text-muted-foreground"> dev</span>}
              </th>
              <td className={`${cell} font-mono`}>{d.resolved ?? d.declared}</td>
              <td className={`${cell} font-mono`}>{d.latest ?? "Unavailable"}</td>
              <td className={`${cell} ${STATE[d.state][1]}`}>{STATE[d.state][0]}</td>
              <td className={`${cell} font-mono ${d.advisories ? "text-warning" : "text-muted-foreground"}`}>{d.advisories ?? "Unavailable"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
