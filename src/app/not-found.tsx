import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-24 sm:px-6">
      <h1 className="text-3xl font-bold">This page does not exist</h1>
      <p className="mt-3 max-w-prose text-muted-foreground">The address is wrong, or it does not name a GitHub repository.</p>
      <Button asChild className="mt-8"><Link href="/">Scan a repository</Link></Button>
    </div>
  );
}
