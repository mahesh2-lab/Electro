"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CircuitBoard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from "lucide-react";
import {
  navigationConfig,
  resolveWorkspaceRoute,
  type AppNavigationItem,
} from "../config/navigation";
import { AppHeaderActionsContext } from "./AppHeaderActionsContext";
import { SignOutButton } from "./SignOutButton";
import { TopBar } from "./TopBar";

export const AppShell: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const pathname = usePathname();
  const route = resolveWorkspaceRoute(pathname);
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
              aria-label="CircuitBench home"
            >
              <span className="cb-editor-brand-mark">
                <CircuitBoard size={14} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <span>CircuitBench</span>
            </Link>
            <span className="cb-editor-header-divider" aria-hidden="true" />
            <TopBar />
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
              aria-label="CircuitBench home"
              title={collapsed ? "CircuitBench" : undefined}
              onClick={() => setMobileOpen(false)}
            >
              <span className="cb-app-brand-mark">
                <CircuitBoard size={17} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <span className="cb-app-brand-label">CircuitBench</span>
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
            {navigationConfig.account.map(renderLink)}
            <div className="cb-app-signout-wrap">
              <SignOutButton />
            </div>
          </nav>
        </aside>
      )}

      <AppHeaderActionsContext.Provider value={headerActionsTarget}>
        <div className="cb-app-main">{children}</div>
      </AppHeaderActionsContext.Provider>
    </div>
  );
};
