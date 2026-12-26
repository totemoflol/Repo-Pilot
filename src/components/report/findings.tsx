"use client";

import { CircleAlert, Lightbulb, TriangleAlert, type LucideIcon } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { SEVERITY_LABEL } from "@/lib/report/presentation";
import { SEVERITIES, type Finding, type Severity } from "@/lib/report/schema";
import { EvidenceLinks } from "./evidence";

const LOOK: Record<Severity, { icon: LucideIcon; color: string }> = {
  critical: { icon: CircleAlert, color: "text-warning" },
  warning: { icon: TriangleAlert, color: "text-caution" },
  recommendation: { icon: Lightbulb, color: "text-primary" },
};

export function Findings({ findings, openCritical = true }: { findings: Finding[]; openCritical?: boolean }) {
  return (
    <div className="space-y-12">
      {SEVERITIES.map((severity) => {
        const group = findings.filter((finding) => finding.severity === severity);
        const { icon: Icon, color } = LOOK[severity];
        const { title, empty } = SEVERITY_LABEL[severity];
        return (
          <section key={severity} id={severity} aria-labelledby={`${severity}-title`}>
            <h2 id={`${severity}-title`} className="flex items-baseline justify-between border-b border-border-strong pb-3 text-xl font-bold">
              {title}
              <span className={`font-mono text-base tabular-nums ${group.length ? color : "text-muted-foreground"}`}>{group.length}</span>
            </h2>
            {group.length === 0 ? (
              <p className="py-4 text-muted-foreground">{empty}</p>
            ) : (
              <Accordion type="multiple" defaultValue={severity === "critical" && openCritical ? group.map((finding) => finding.id) : []}>
                {group.map((finding) => (
                  <AccordionItem key={finding.id} value={finding.id}>
                    <AccordionTrigger>
                      <Icon aria-hidden className={`mt-0.5 size-5 shrink-0 ${color}`} />
                      <span className="min-w-0 flex-1 font-bold break-words">{finding.title}</span>
                    </AccordionTrigger>
                    <AccordionContent className="space-y-4 pl-8">
                      <p className="max-w-prose break-words">{finding.description}</p>
                      <dl className="max-w-prose space-y-3">
                        <div>
                          <dt className="text-sm text-muted-foreground">Why it matters</dt>
                          <dd className="mt-0.5">{finding.why}</dd>
                        </div>
                        <div>
                          <dt className="text-sm text-muted-foreground">Suggested fix</dt>
                          <dd className="mt-0.5">{finding.fix}</dd>
                        </div>
                      </dl>
                      <EvidenceLinks items={[...finding.evidence, ...(finding.docs ? [finding.docs] : [])]} />
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            )}
          </section>
        );
      })}
    </div>
  );
}
