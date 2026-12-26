import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      data-slot="input"
      className={cn(
        "h-13 w-full min-w-0 rounded border border-border-strong bg-surface px-4 font-mono text-base text-foreground transition-colors placeholder:text-muted-foreground hover:border-muted-foreground focus-visible:border-primary aria-invalid:border-warning",
        className,
      )}
      {...props}
    />
  );
}
