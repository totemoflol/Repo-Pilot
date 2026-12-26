"use client";

import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { markdownFileName, toMarkdown } from "@/lib/report/markdown";
import type { Report } from "@/lib/report/schema";

export function ExportButton({ report }: { report: Report }) {
  function download() {
    const url = URL.createObjectURL(new Blob([toMarkdown(report)], { type: "text/markdown;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = markdownFileName(report);
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }
  return <Button onClick={download}><Download aria-hidden />Export Markdown</Button>;
}
