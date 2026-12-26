import { CategoryScores } from "@/components/report/category-scores";
import { Findings } from "@/components/report/findings";
import { Gauge } from "@/components/report/gauge";
import { ScanForm } from "@/components/scan-form";
import { exampleReport } from "@/lib/report/example";
import { SEVERITIES } from "@/lib/report/schema";
import { SITE } from "@/lib/site";

const CHECKS = [
  ["Documentation", 20, "README with installation and usage, contribution guide, changelog, code of conduct"],
  ["Testing and CI", 20, "Test files, test framework, and whether CI really runs the tests"],
  ["Dependency maintenance", 20, "Lockfiles, versions compared with the registry, published security advisories"],
  ["Licence", 15, "Licence file, recognised identifier, agreement with the package manifest"],
  ["Maintenance activity", 15, "Last commit, recent activity, releases, branch protection, archive status"],
  ["GitHub configuration", 10, "Workflows, templates, security policy, update bot, code owners"],
] as const;

const preview = SEVERITIES.flatMap((severity) => exampleReport.findings.filter((f) => f.severity === severity).slice(0, 2));

export default function Home() {
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <section className="max-w-3xl py-20 sm:py-28">
        <h1 className="text-4xl leading-tight font-bold sm:text-6xl sm:leading-[1.1]">{SITE.tagline}</h1>
        <p className="mt-6 mb-10 max-w-xl text-lg text-muted-foreground">
          RepoPilot goes through a public GitHub repository like a pilot through a preflight checklist, and tells you what is in order, what is missing and what to fix first.
        </p>
        <ScanForm />
      </section>

      <section aria-labelledby="checks" className="border-t py-16">
        <h2 id="checks" className="text-2xl font-bold">What is on the checklist</h2>
        <dl className="mt-10 grid gap-x-16 gap-y-8 md:grid-cols-2">
          {CHECKS.map(([name, points, text]) => (
            <div key={name}>
              <dt className="flex items-baseline gap-3 font-bold">
                {name}
                <span className="leader" aria-hidden />
                <span className="font-mono text-sm font-normal text-muted-foreground">{points} points</span>
              </dt>
              <dd className="mt-1.5 max-w-prose text-muted-foreground">{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="honest" className="grid gap-x-16 gap-y-6 border-t py-16 md:grid-cols-2">
        <h2 id="honest" className="text-2xl font-bold">A score you can check</h2>
        <div className="max-w-prose space-y-4 text-muted-foreground">
          <p>Every point has a reason and, where there is one, a link to the file it comes from.</p>
          <p>What cannot be found out is shown as unavailable and left out of the total. It is never counted as a pass. The hatched part of a bar shows how much that is.</p>
          <p>Finding tests is not the same as passing them, and a licence file does not make a project open source. RepoPilot says what it saw, not more.</p>
        </div>
      </section>

      <section aria-labelledby="example" className="border-t py-16">
        <h2 id="example" className="text-2xl font-bold">What a report looks like</h2>
        <p className="mt-3 max-w-prose text-muted-foreground">
          An example. The real analyzers ran here, but the repository is invented for our tests: {exampleReport.repository.owner}/{exampleReport.repository.name} does not exist.
        </p>
        <div className="mt-10 border bg-surface p-5 sm:p-10">
          <div className="grid items-center gap-10 lg:grid-cols-[18rem_1fr] lg:gap-16">
            <Gauge score={exampleReport.score.overall} className="mx-auto" />
            <CategoryScores categories={exampleReport.categories} />
          </div>
          <div className="mt-14">
            <Findings findings={preview} openCritical />
          </div>
          <p className="mt-6 text-sm text-muted-foreground">{preview.length} of {exampleReport.findings.length} findings shown.</p>
        </div>
      </section>
    </div>
  );
}
