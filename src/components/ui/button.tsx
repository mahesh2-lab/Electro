import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import {
  PcbTraceLoader,
  ResistorTraceLoader,
  type LoaderVariant,
} from "./CircuitLoader";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground shadow-xs hover:bg-primary/90",
        destructive:
          "bg-destructive text-destructive-foreground shadow-xs hover:bg-destructive/90",
        outline:
          "border border-input bg-background shadow-xs hover:bg-accent hover:text-accent-foreground",
        secondary: "bg-secondary text-secondary-foreground shadow-xs hover:bg-secondary/80",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
        circuitbench: "",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-10 rounded-md px-6",
        icon: "size-9",
        auto: "",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    loading?: boolean;
    loadingLabel?: string;
    loaderVariant?: LoaderVariant;
    iconOnly?: boolean;
  };

function Button({
  className,
  variant,
  size,
  asChild = false,
  loading = false,
  loadingLabel = "Loading…",
  loaderVariant,
  iconOnly = false,
  disabled,
  children,
  ...props
}: ButtonProps) {
  if (asChild) {
    return (
      <Slot
        data-slot="button"
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      >
        {children}
      </Slot>
    );
  }

  const resolvedLoaderVariant: LoaderVariant =
    loaderVariant ??
    (variant === "default" || variant === "destructive"
      ? "inverse"
      : "interactive");
  const isIconButton = iconOnly || size === "icon";

  return (
    <button
      data-slot="button"
      disabled={Boolean(disabled || loading)}
      aria-busy={loading || undefined}
      className={cn(
        buttonVariants({ variant, size }),
        "cb-loading-btn",
        loading && "is-loading",
        className
      )}
      {...props}
    >
      <span
        className="cb-loading-btn-content"
        aria-hidden={loading || undefined}
      >
        {children}
      </span>
      {loading && (
        <span className="cb-loading-btn-overlay">
          {isIconButton ? (
            <PcbTraceLoader decorative variant={resolvedLoaderVariant} />
          ) : (
            <ResistorTraceLoader decorative variant={resolvedLoaderVariant} />
          )}
          <span className="sr-only">{loadingLabel}</span>
        </span>
      )}
    </button>
  );
}

export { Button, buttonVariants };
