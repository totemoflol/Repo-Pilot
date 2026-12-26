import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ScanProgress } from "@/components/scan-progress";
import { readPageTarget, type RepoPageProps } from "@/lib/server/page-target";

export const metadata: Metadata = { title: "Scanning", robots: { index: false } };

export default async function ScanPage(props: RepoPageProps) {
  const page = await readPageTarget(props);
  if (!page) notFound();
  const { owner, repo, ref } = page.target;
  return <ScanProgress owner={owner} repo={repo} branch={ref} fresh={page.fresh} />;
}
