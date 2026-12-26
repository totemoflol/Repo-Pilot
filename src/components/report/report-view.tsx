import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { scanPath } from "@/lib/client/paths";
import type { RepoTarget } from "@/lib/github/url";
import { formatDate, SEVERITY_LABEL } from "@/lib/report/presentation";
import { SEVERITIES, type Report } from "@/lib/report/schema";
import { CategoryScores } from "./category-scores";
import { Checklist } from "./checklist";
import { DependencyTable } from "./dependency-table";
import { ExportButton } from "./export-button";
import { Findings } from "./findings";
import { Gauge } from "./gauge";

const number = (value: number | null) => (value === null ? "Unavailable" : value.toLocaleString("en-US"));

export function ReportView({ report, target }: { report: Report; target: RepoTarget }) {
  const { repository: repo, score } = report;
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-6 py-10">
        <div className="min-w-0 max-w-2xl">
          <h1 className="text-2xl font-bold break-words sm:text-3xl">
            <a href={repo.url} className="hover:text-primary">
              <span className="font-normal text-muted-foreground">{repo.owner}/</span>
              {repo.name}
            </a>
          </h1>
          {repo.description && <p className="mt-2 break-words text-muted-foreground">{repo.description}</p>}
          <p className="mt-3 font-mono text-sm break-all text-muted-foreground">
            {repo.ref} at <a className="text-primary hover:underline" href={`${repo.url}/commit/${repo.sha}`}>{repo.sha.slice(0, 7)}</a>, scanned {formatDate(report.generatedAt)}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <ExportButton report={report} />
          <Button asChild variant="outline"><Link href={scanPath(target, { fresh: true })} prefetch={false}>Scan again</Link></Button>
          <Button asChild variant="outline"><Link href="/">Scan another repository</Link></Button>
        </div>
      </header>

      <section aria-label="Score" className="grid items-center gap-10 border-y py-10 lg:grid-cols-[20rem_1fr] lg:gap-16">
        <div className="mx-auto w-full max-w-80">
          <Gauge score={score.overall} />
          <p className="mt-3 text-center text-sm text-muted-foreground">{score.explanation}</p>
        </div>
        <CategoryScores categories={report.categories} linked />
      </section>

      <nav aria-label="Report sections" className="flex flex-wrap gap-x-8 border-b">
        {SEVERITIES.map((severity) => (
          <SectionLink key={severity} href={`#${severity}`}>
            {SEVERITY_LABEL[severity].title} <span className="font-mono">{report.findings.filter((f) => f.severity === severity).length}</span>
          </SectionLink>
        ))}
        <SectionLink href="#checks">All checks</SectionLink>
        {report.dependencies.length > 0 && <SectionLink href="#dependencies">Dependencies</SectionLink>}
      </nav>

      <div className="grid gap-x-16 gap-y-14 pt-12 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="min-w-0 space-y-16">
          <Findings findings={report.findings} />

          <section id="checks" aria-labelledby="checks-title">
            <h2 id="checks-title" className="text-xl font-bold">All checks</h2>
            <p className="mt-2 max-w-prose text-muted-foreground">
              Where every point comes from. Checks marked unavailable or not applicable count neither for nor against the repository.
            </p>
            {report.categories.map((category) => (
              <section key={category.id} id={`checks-${category.id}`} aria-labelledby={`checks-${category.id}-title`} className="mt-10">
                <h3 id={`checks-${category.id}-title`} className="mb-5 flex flex-wrap items-baseline justify-between gap-x-4 border-b border-border-strong pb-2 font-bold">
                  {category.label}
                  <span className="text-sm font-normal text-muted-foreground">{category.summary}</span>
                </h3>
                <Checklist category={category} />
              </section>
            ))}
          </section>

          {report.dependencies.length > 0 && (
            <section id="dependencies" aria-labelledby="dependencies-title">
              <h2 id="dependencies-title" className="mb-4 text-xl font-bold">Direct dependencies</h2>
              <DependencyTable dependencies={report.dependencies} />
            </section>
          )}
        </div>

        <aside aria-label="About the repository" className="space-y-10 text-sm lg:border-l lg:pl-8">
          <Facts
            title="Repository"
            facts={[
              ["Licence", repo.licence ?? "None identified"],
              ["Last commit", repo.lastCommitAt ? formatDate(repo.lastCommitAt) : "Unavailable"],
              ["Created", formatDate(repo.createdAt)],
              ["Stars", number(repo.stars)],
              ["Forks", number(repo.forks)],
              ["Open issues", number(repo.openIssues)],
              ["Open pull requests", number(repo.openPulls)],
              ["Files", `${number(repo.fileCount)}${repo.fileListTruncated ? "+" : ""}`],
              ["Archived", repo.archived ? "Yes" : "No"],
              ...(repo.fork ? [["Fork", "Yes"] as [string, string]] : []),
            ]}
          />
          {report.languages.length > 0 && <Facts title="Languages" facts={report.languages.map((l) => [l.name, `${l.percent}%`])} />}
          {report.technologies.length > 0 && (
            <section>
              <h2 className="mb-3 text-base font-bold">Detected technologies</h2>
              <ul className="space-y-2">
                {report.technologies.map((technology) => (
                  <li key={technology.name}>
                    {technology.name}
                    <span className="block font-mono text-xs break-all text-muted-foreground">{technology.source}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {report.notes.length > 0 && (
            <section>
              <h2 className="mb-3 text-base font-bold">Gaps in this scan</h2>
              <ul className="space-y-3 text-muted-foreground">{report.notes.map((note) => <li key={note} className="break-words">{note}</li>)}</ul>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

function SectionLink({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} className="inline-flex min-h-12 items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground">{children}</a>;
}

function Facts({ title, facts }: { title: string; facts: [string, string][] }) {
  return (
    <section>
      <h2 className="mb-3 text-base font-bold">{title}</h2>
      <dl className="space-y-2">
        {facts.map(([name, value]) => (
          <div key={name} className="flex items-baseline gap-2">
            <dt className="text-muted-foreground">{name}</dt>
            <span className="leader" aria-hidden />
            <dd className="text-right font-mono">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
