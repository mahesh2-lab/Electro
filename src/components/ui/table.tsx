import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Table({
  className,
  ...props
}: ComponentProps<"table">) {
  return (
    <table
      data-slot="table"
      className={cn("cb-ui-table", className)}
      {...props}
    />
  );
}
