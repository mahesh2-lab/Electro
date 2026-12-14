# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Hobbyists and makers building and understanding electronic circuits. They need a browser-based place to assemble a circuit, inspect its schematic and components, simulate behavior, and return to saved work.

## Product Purpose

CircuitBench is a browser-based circuit design and simulation app. Success means a hobbyist can create, understand, and revisit a circuit design before working with physical components.

## Positioning

The confirmed mechanism is a visual circuit workbench with circuit, schematic, and component views plus simulation. No distinct competitive position beyond these capabilities has been established; do not invent one.

## Operating Context

Users sign in to work on account-owned projects. The current app includes a dashboard, visual editor, schematic view, component view, and simulation code. Project data is persisted per user through Prisma.

## Capabilities and Constraints

- The existing project model and API support listing, creating, updating, and deleting user-owned projects.
- Community publishing/remixing, starter templates, and learning content are not present in the current product implementation.
- No guest workspace is intended.
- Keep project, community, and template content grounded in real data; do not fabricate users, circuits, or usage statistics.

## Brand Commitments

- Product name: CircuitBench.
- Keep the clean light style and green accent requested by the user.
- The current global `--accent` token is blue (`#1e5a8a`); reconcile this with the green-accent requirement rather than assuming the implementation already matches it.

## Evidence on Hand

- Current product copy and routes: `src/app/page.tsx` and `src/app/(workspace)/`.
- Circuit preview art and component definitions are present in the repository.
- No real community content, user testimonials, or community statistics are available in the codebase.
- The landing-page circuit preview is illustrative, not evidence of a user's project or product usage.

## Product Principles

- Make building and understanding circuits the core workflow.
- Let users resume, create, and find their own work without duplicating project information.
- Show only genuine project and community data; label unavailable functionality honestly.

## Accessibility & Inclusion

The interface must remain responsive, keyboard accessible, and readable at accessible contrast.
