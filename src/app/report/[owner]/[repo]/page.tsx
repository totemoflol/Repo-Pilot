import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReportPage } from "@/components/report/report-page";
import { readPageTarget, type RepoPageProps } from "@/lib/server/page-target";

export async function generateMetadata(props: RepoPageProps): Promise<Metadata> {
  const page = await readPageTarget(props);
  return { title: page ? `${page.target.owner}/${page.target.repo}` : "Report", robots: { index: false } };
}

export default async function Page(props: RepoPageProps) {
  const page = await readPageTarget(props);
  if (!page) notFound();
  const { owner, repo, ref } = page.target;
  return <ReportPage owner={owner} repo={repo} branch={ref} />;
}
