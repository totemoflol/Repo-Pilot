import Link from "next/link";
import { SITE } from "@/lib/site";
import { Mark } from "./brand";

const navLink = "inline-flex min-h-11 items-center text-sm text-muted-foreground transition-colors hover:text-foreground";

export function SiteHeader() {
  return (
    <header className="border-b">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex min-h-11 items-center gap-2.5 font-bold">
          <Mark />
          {SITE.name}
        </Link>
        <nav aria-label="Main" className="flex gap-6">
          <Link href="/about" className={navLink}>About</Link>
          <a href={SITE.repository} className={navLink}>Source</a>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-2 px-4 py-8 text-sm text-muted-foreground sm:px-6">
        <p>RepoPilot reads files and public metadata. It never runs repository code.</p>
        <p>MIT licence. Not affiliated with GitHub.</p>
      </div>
    </footer>
  );
}
