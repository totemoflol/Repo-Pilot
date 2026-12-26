"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-24 sm:px-6">
      <h1 className="text-3xl font-bold">This page could not be shown</h1>
      <p className="mt-3 max-w-prose text-muted-foreground">Something went wrong inside RepoPilot. Your repository is not the cause.</p>
      <Button className="mt-8" onClick={reset}>Try again</Button>
    </div>
  );
}
