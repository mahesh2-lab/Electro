import {
  BookOpen,
  CircuitBoard,
  FolderOpen,
  Globe2,
  Home,
  Layers,
  UserRound,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import type { ViewMode } from "../types/circuit";

export interface AppNavigationItem {
  href: string;
  label: string;
  icon: LucideIcon;
  matchNested?: boolean;
}

interface WorkspaceRoute {
  path: string;
  title: string;
  shell: "app" | "workspace";
  header: "standard" | "editor";
  matchNested?: boolean;
  viewMode?: ViewMode;
}

export const navigationConfig = {
  primary: [
    { href: "/dashboard", label: "Home", icon: Home },
    { href: "/projects", label: "My Projects", icon: FolderOpen },
    { href: "/gallery", label: "Gallery", icon: Globe2, matchNested: true },
    { href: "/learn", label: "Learn", icon: BookOpen, matchNested: true },
  ] satisfies AppNavigationItem[],
  account: [
    { href: "/profile", label: "Profile & settings", icon: UserRound },
  ] satisfies AppNavigationItem[],
  workspaceViews: [
    { href: "/editor", label: "Circuit", icon: CircuitBoard, viewMode: "circuit" },
    { href: "/schematic", label: "Schematic", icon: Workflow, viewMode: "schematic" },
    { href: "/components", label: "Component List", icon: Layers, viewMode: "components" },
  ] satisfies Array<AppNavigationItem & { viewMode: ViewMode }>,
  routes: [
    { path: "/dashboard", title: "Home", shell: "app", header: "standard" },
    { path: "/projects", title: "My Projects", shell: "app", header: "standard" },
    { path: "/gallery", title: "Gallery", shell: "app", header: "standard", matchNested: true },
    { path: "/community", title: "Gallery", shell: "app", header: "standard", matchNested: true },
    { path: "/learn", title: "Learn", shell: "app", header: "standard", matchNested: true },
    { path: "/profile", title: "Profile & settings", shell: "app", header: "standard" },
    { path: "/templates", title: "Templates", shell: "app", header: "standard" },
    { path: "/editor", title: "Circuit editor", shell: "workspace", header: "editor", viewMode: "circuit" },
    { path: "/schematic", title: "Schematic", shell: "workspace", header: "editor", viewMode: "schematic" },
    { path: "/components", title: "Component List", shell: "workspace", header: "editor", viewMode: "components" },
    { path: "/admin", title: "Device registry", shell: "workspace", header: "standard", viewMode: "admin" },
  ] satisfies WorkspaceRoute[],
};

export function resolveWorkspaceRoute(pathname: string): WorkspaceRoute {
  return (
    navigationConfig.routes.find(
      (route) =>
        pathname === route.path ||
        (route.matchNested && pathname.startsWith(`${route.path}/`)),
    ) ?? {
      path: pathname,
      title: "Workspace",
      shell: "app",
      header: "standard",
    }
  );
}
