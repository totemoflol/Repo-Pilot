"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { scanPath } from "@/lib/client/paths";
import { ScanError } from "@/lib/errors";
import { parseRepoUrl } from "@/lib/github/url";

export function ScanForm() {
  const router = useRouter();
  const id = useId();
  const [error, setError] = useState<string | null>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      router.push(scanPath(parseRepoUrl(String(new FormData(event.currentTarget).get("url") ?? ""))));
    } catch (problem) {
      setError(problem instanceof ScanError ? problem.message : "This address could not be read.");
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <label htmlFor={id} className="mb-2 block text-sm font-bold">Public GitHub repository</label>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Input
          id={id}
          name="url"
          type="text"
          inputMode="url"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="github.com/owner/repository"
          aria-invalid={error !== null}
          aria-describedby={`${id}-hint`}
          onChange={() => setError(null)}
        />
        <Button type="submit" size="lg">Scan</Button>
      </div>
      <p id={`${id}-hint`} aria-live="polite" className={`mt-3 text-sm ${error ? "text-warning" : "text-muted-foreground"}`}>
        {error ?? "No account needed. Add /tree/branch to scan a branch."}
      </p>
    </form>
  );
}
