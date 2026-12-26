import { verdict } from "@/lib/report/presentation";
import { cn } from "@/lib/utils";

const START = 150;
const SWEEP = 240;
const CENTER = 120;

function point(value: number, radius: number) {
  const angle = ((START + (value / 100) * SWEEP) * Math.PI) / 180;
  // Rounded, so that server and browser print the same digits.
  return [CENTER + radius * Math.cos(angle), CENTER + radius * Math.sin(angle)].map((n) => n.toFixed(2)) as [string, string];
}

function arc(from: number, to: number, radius: number) {
  const [x1, y1] = point(from, radius);
  const [x2, y2] = point(to, radius);
  return `M${x1} ${y1}A${radius} ${radius} 0 ${((to - from) / 100) * SWEEP > 180 ? 1 : 0} 1 ${x2} ${y2}`;
}

export const scoreColor = (score: number | null) =>
  score === null ? "var(--muted-foreground)" : score >= 75 ? "var(--normal)" : score >= 35 ? "var(--caution)" : "var(--warning)";

/** The score as an engine instrument: a scale with its limits marked, and a pointer. */
export function Gauge({ score, className }: { score: number | null; className?: string }) {
  const color = scoreColor(score);
  const label = score === null ? "Health score not available" : `Health score ${score} out of 100: ${verdict(score)}`;
  return (
    <figure className={cn("w-full max-w-80", className)}>
      <svg viewBox="0 0 240 196" role="img" aria-label={label} className="w-full">
        <path d={arc(0, 100, 92)} fill="none" stroke="var(--border)" strokeWidth="10" />
        {score !== null && score > 0 && <path d={arc(0, score, 92)} fill="none" stroke={color} strokeWidth="10" />}
        <path d={arc(0, 34.4, 102)} fill="none" stroke="var(--warning)" strokeWidth="2.5" />
        <path d={arc(35.4, 74.4, 102)} fill="none" stroke="var(--caution)" strokeWidth="2.5" />
        <path d={arc(75.4, 100, 102)} fill="none" stroke="var(--normal)" strokeWidth="2.5" />
        {Array.from({ length: 11 }, (_, i) => i * 10).map((value) => {
          const [x1, y1] = point(value, 84);
          const [x2, y2] = point(value, value % 50 === 0 ? 74 : 79);
          return <line key={value} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--muted-foreground)" strokeWidth="1.5" />;
        })}
        {score !== null && (
          <g transform={`rotate(${(START + (score / 100) * SWEEP).toFixed(2)} ${CENTER} ${CENTER})`}>
            <path d="M208 120l13-6.5v13z" fill="var(--foreground)" stroke="var(--background)" strokeWidth="1.5" />
          </g>
        )}
        <text x="120" y="136" textAnchor="middle" fill="var(--foreground)" className="font-mono text-[58px] font-bold">{score ?? "--"}</text>
        <text x="120" y="160" textAnchor="middle" fill="var(--muted-foreground)" className="text-[12px]">out of 100</text>
      </svg>
      <figcaption className="-mt-1 text-center text-lg font-bold" style={{ color }}>{verdict(score)}</figcaption>
    </figure>
  );
}
