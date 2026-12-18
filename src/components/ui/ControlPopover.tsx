"use client";

import { useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";

interface ControlPopoverProps {
  trigger: RefObject<HTMLButtonElement | null>;
  label: string;
  className: string;
  setOpen: (open: boolean) => void;
  children: ReactNode;
}

export function ControlPopover({ trigger, label, className, setOpen, children }: ControlPopoverProps) {
  const panel = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = panel.current;
    if (!element) return;
    const opener = trigger.current;
    const dismissOutside = (event: Event) => {
      const target = event.target;
      if (target instanceof Node && !element.contains(target) && !opener?.contains(target)) {
        setOpen(false);
      }
    };
    const closeFromTrigger = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setOpen(false);
    };
    opener?.addEventListener("keydown", closeFromTrigger);
    element.querySelector<HTMLElement>("button:enabled, select:enabled")?.focus();
    document.addEventListener("pointerdown", dismissOutside, true);
    document.addEventListener("focusin", dismissOutside, true);
    return () => {
      opener?.removeEventListener("keydown", closeFromTrigger);
      document.removeEventListener("pointerdown", dismissOutside, true);
      document.removeEventListener("focusin", dismissOutside, true);
      if (element.contains(document.activeElement)) opener?.focus();
    };
  }, [trigger, setOpen]);

  return (
    <div
      ref={panel}
      role="group"
      aria-label={label}
      className={className}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === "Escape") {
          event.preventDefault();
          setOpen(false);
        }
      }}
    >
      {children}
    </div>
  );
}
