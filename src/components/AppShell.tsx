"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { BRAND_NAME } from "../lib/brand";
import { siteAssets } from "../lib/siteAssets";
import {
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings2,
  X,
} from "lucide-react";
import {
  navigationConfig,
  resolveWorkspaceRoute,
  type AppNavigationItem,
} from "../config/navigation";
import { authClient } from "../lib/auth-client";
import { setSentryUser } from "../lib/sentry";
import { AppHeaderActionsContext } from "./AppHeaderActionsContext";
import { SignOutButton } from "./SignOutButton";
import { listenForCirkitSignOut } from "../utils/browserPrivacy";
import { UserAvatar } from "./UserAvatar";

function getInitials(name?: string | null, email?: string | null): string {
  const source = name?.trim() || email?.trim() || "";
  if (!source) return "E";
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

const TopBar = React.lazy(() =>
  import("./TopBar").then(module => ({ default: module.TopBar })),
);

export const AppShell: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const pathname = usePathname();
  const route = resolveWorkspaceRoute(pathname);
  const { data: sessionData } = authClient.useSession();
  const accountUser = sessionData?.user;
  const accountName = accountUser?.name?.trim() || accountUser?.email?.split("@")[0] || "Profile & settings";
  const accountSubtitle = accountUser?.email || "Account & preferences";
  const accountInitials = getInitials(accountUser?.name, accountUser?.email);
  const workspace = route.shell === "workspace";
  const editorWorkspace = route.header === "editor";
  const showSidebar = !editorWorkspace;
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [headerActionsTarget, setHeaderActionsTarget] =
    useState<HTMLDivElement | null>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const mobileTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setSentryUser(accountUser?.id ?? null);
  }, [accountUser?.id]);

  useEffect(() => listenForCirkitSignOut(() => window.location.replace("/")), []);

  useEffect(() => {
    const root = document.documentElement;
    const className = "cb-app-scroll";
    if (workspace) return;

    root.classList.add(className);
    return () => root.classList.remove(className);
  }, [pathname, workspace]);

  useEffect(() => {
    if (!mobileOpen) return;

    const sidebar = sidebarRef.current;
    if (!sidebar) return;

    const getFocusable = () =>
      Array.from(
        sidebar.querySelectorAll<HTMLElement>(
          'a[href], button:not(:disabled)',
        ),
      ).filter((element) => element.getClientRects().length > 0);

    getFocusable()[0]?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileOpen(false);
        mobileTriggerRef.current?.focus();
        return;
      }

      if (event.key !== "Tab") return;
      const focusable = getFocusable();
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen]);

  useEffect(() => {
    const closeOnHistoryNavigation = () => setMobileOpen(false);
    window.addEventListener("popstate", closeOnHistoryNavigation);
    return () =>
      window.removeEventListener("popstate", closeOnHistoryNavigation);
  }, []);

  const closeMobileNavigation = () => {
    setMobileOpen(false);
    mobileTriggerRef.current?.focus();
  };

  const renderLink = ({ href, label, icon: Icon, matchNested }: AppNavigationItem) => {
    const active =
      pathname === href ||
      (matchNested && pathname.startsWith(`${href}/`));
    return (
      <Link
        key={href}
        href={href}
        className={`cb-app-nav-link${active ? " active" : ""}`}
        aria-label={label}
        aria-current={active ? "page" : undefined}
        title={collapsed ? label : undefined}
        onClick={() => setMobileOpen(false)}
      >
        <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
        <span className="cb-app-nav-label">{label}</span>
      </Link>
    );
  };

  return (
    <div
      className={`cb-app-shell${collapsed ? " is-collapsed" : ""}${
        workspace ? " is-workspace" : ""
      }${editorWorkspace ? " is-editor-workspace" : ""}`}
    >
      <a className="cb-skip-workspace" href="#workspace-content">Skip to content</a>
      <header
        className={`cb-topbar cb-app-header${
          route.path === "/dashboard" ? " has-dashboard-actions" : ""
        }`}
      >
        {!editorWorkspace && (
          <button
            ref={mobileTriggerRef}
            type="button"
            className="cb-app-mobile-trigger"
            aria-label="Open navigation"
            aria-expanded={mobileOpen}
            aria-controls="cb-app-sidebar"
            onClick={() => setMobileOpen(true)}
          >
            <Menu size={20} aria-hidden="true" />
          </button>
        )}
        {route.header === "editor" ? (
          <>
            <Link
              href="/dashboard"
              className="cb-editor-brand"
              aria-label={`${BRAND_NAME} home`}
            >
              <Image src={siteAssets.brand.mark} width={22} height={22} alt="" className="cb-editor-brand-mark" />
              <span>{BRAND_NAME}</span>
            </Link>
            <span className="cb-editor-header-divider" aria-hidden="true" />
            <React.Suspense fallback={null}>
              <TopBar />
            </React.Suspense>
          </>
        ) : (
          <>
            <span className="cb-app-header-title">{route.title}</span>
            {route.path === "/dashboard" && (
              <div
                ref={setHeaderActionsTarget}
                className="cb-app-header-actions"
              />
            )}
          </>
        )}
      </header>

      {mobileOpen && (
        <button
          type="button"
          className="cb-app-backdrop"
          aria-label="Close navigation"
          onClick={closeMobileNavigation}
        />
      )}

      {showSidebar && (
        <aside
          ref={sidebarRef}
          id="cb-app-sidebar"
          className={`cb-app-sidebar${mobileOpen ? " is-mobile-open" : ""}`}
          aria-label="Main navigation"
          role={mobileOpen ? "dialog" : undefined}
          aria-modal={mobileOpen ? true : undefined}
        >
          <div className="cb-app-sidebar-head">
            <Link
              href="/dashboard"
              className="cb-app-brand"
              aria-label={`${BRAND_NAME} home`}
              title={collapsed ? BRAND_NAME : undefined}
              onClick={() => setMobileOpen(false)}
            >
              <Image src={siteAssets.brand.mark} width={32} height={32} alt="" className="cb-app-brand-mark" />
              <span className="cb-app-brand-label">{BRAND_NAME}</span>
            </Link>
            <button
              type="button"
              className="cb-app-collapse-button"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!collapsed}
              onClick={() => setCollapsed((value) => !value)}
            >
              {collapsed ? (
                <PanelLeftOpen size={18} aria-hidden="true" />
              ) : (
                <PanelLeftClose size={18} aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              className="cb-app-close-button"
              aria-label="Close navigation"
              onClick={closeMobileNavigation}
            >
              <X size={19} aria-hidden="true" />
            </button>
          </div>

          <nav className="cb-app-primary-nav" aria-label="Workspace">
            {navigationConfig.primary.map(renderLink)}
          </nav>

          <nav className="cb-app-account-nav" aria-label="Account">
            <div className="cb-app-account-card">
              <Link
                href="/profile"
                className={`cb-app-account-link${pathname === "/profile" ? " active" : ""}`}
                aria-label="Profile & settings"
                aria-current={pathname === "/profile" ? "page" : undefined}
                title={collapsed ? `${accountName} — Profile & settings` : undefined}
                onClick={() => setMobileOpen(false)}
              >
                <span className="cb-app-account-avatar" aria-hidden="true">
                  <UserAvatar image={accountUser?.image} initials={accountInitials} />
                  <span className="cb-app-account-status" />
                </span>
                <span className="cb-app-account-meta cb-app-nav-label">
                  <span className="cb-app-account-name">{accountName}</span>
                  <span className="cb-app-account-subtitle">{accountSubtitle}</span>
                </span>
                <Settings2
                  size={15}
                  strokeWidth={1.8}
                  className="cb-app-account-chevron cb-app-nav-label"
                  aria-hidden="true"
                />
              </Link>
              <div className="cb-app-account-divider" aria-hidden="true" />
              <div
                className="cb-app-signout-wrap"
                title={collapsed ? "Sign out" : undefined}
              >
                <SignOutButton />
              </div>
            </div>
          </nav>
        </aside>
      )}

      <AppHeaderActionsContext.Provider value={headerActionsTarget}>
        <div className="cb-app-main" id="workspace-content" tabIndex={-1}>{children}</div>
      </AppHeaderActionsContext.Provider>
    </div>
  );
};
