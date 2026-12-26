import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "About", description: "What RepoPilot is for, how it works and how to take part." };

const STACK = [
  ["Next.js, React, TypeScript", "Pages and the scanning API"],
  ["Tailwind CSS, Radix, shadcn/ui conventions", "Interface"],
  ["Zod", "Checks everything that comes from outside"],
  ["GitHub REST API", "Repository data"],
  ["npm, PyPI, crates.io, Go module proxy", "Newest versions"],
  ["GitHub Advisory Database, OSV.dev", "Known vulnerabilities"],
  ["Vitest, Playwright", "Tests"],
] as const;

const linkStyle = "text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary";

export default function About() {
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <h1 className="py-16 text-4xl font-bold">About RepoPilot</h1>
      <Section title="Why it exists">
        <p>Good repositories have a lot in common: people can install the project, know what they may do with it, and see that somebody looks after it. Those things are easy to forget while writing code.</p>
        <p>RepoPilot looks for them in a public repository and explains each result, so that maintainers know what to fix and users know what they rely on.</p>
      </Section>
      <Section title="How it treats your code">
        <p>It reads a limited number of files at one commit and never runs them. File contents are dropped when the scan ends. Finished reports stay in the server&apos;s memory for a few minutes and in your browser tab. There is no database and no tracking.</p>
      </Section>
      <Section title="Built with">
        <dl className="space-y-3">
          {STACK.map(([name, use]) => (
            <div key={name}>
              <dt className="text-foreground">{name}</dt>
              <dd className="text-sm">{use}</dd>
            </div>
          ))}
        </dl>
      </Section>
      <Section title="Licence">
        <p>RepoPilot is published under the <a className={linkStyle} href={`${SITE.repository}/blob/main/LICENSE`}>MIT licence</a>. The B612 typeface, drawn for cockpit displays, is used under the SIL Open Font License.</p>
      </Section>
      <Section title="Take part">
        <p>Each category is one analyzer: a function without network access that turns collected data into checks and findings. That makes new checks small and easy to test.</p>
        <ol className="list-decimal space-y-2 pl-5">
          <li>Read the <a className={linkStyle} href={`${SITE.repository}/blob/main/CONTRIBUTING.md`}>contribution guide</a>.</li>
          <li>Open an issue first when you plan something large.</li>
          <li>Send a pull request with a test for what you changed.</li>
        </ol>
        <p><a className={linkStyle} href={SITE.repository}>RepoPilot on GitHub</a></p>
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-x-16 gap-y-4 border-t py-10 md:grid-cols-[16rem_1fr]">
      <h2 className="text-xl font-bold">{title}</h2>
      <div className="max-w-prose space-y-4 text-muted-foreground">{children}</div>
    </section>
  );
}
