import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function PageHeader({
  className,
  ...props
}: ComponentProps<"header">) {
  return (
    <header
      data-slot="page-header"
      className={cn("cb-app-page-heading", className)}
      {...props}
    />
  );
}
