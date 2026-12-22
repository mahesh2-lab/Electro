import Link from "next/link";
import { ErrorState } from "./ui/ErrorState";
import { Button } from "./ui/button";

export function PublicNotFound() {
  return <ErrorState heading="h1" title="Page not found" message="We could not find that Cirkit page. Return home or browse the electronics tutorials." backHref="/" backLabel="Return home" notFound fullPage><Button asChild variant="circuitbench" size="auto" className="cb-dash-button subtle"><Link href="/electronics-tutorials">Browse electronics tutorials</Link></Button></ErrorState>;
}
