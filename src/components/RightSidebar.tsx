"use client";

import React, { useMemo } from "react";
import {
  ChevronLeft,
  ChevronRight,
  GripVertical,
  LayoutGrid,
  List,
  PanelLeft,
  PanelRight,
  Search,
  X,
} from "lucide-react";
import { renderDeviceArt } from "../art/artRegistry";
import { useCircuitStore } from "../store/useCircuitStore";
import { useWorkbenchLayoutStore } from "../store/useWorkbenchLayoutStore";
import { DeviceDefinition } from "../types/circuit";
import { PanelSkeleton } from "./ui/CircuitLoader";

const DeviceThumb: React.FC<{ device: DeviceDefinition }> = React.memo(({ device }) => {
  const art = renderDeviceArt(device.art, { device });
  const pad = 4;
  const vbX = art.bounds.minX - pad;
  const vbY = art.bounds.minY - pad;
  const vbW = Math.max(10, art.bounds.maxX - art.bounds.minX + pad * 2);
  const vbH = Math.max(10, art.bounds.maxY - art.bounds.minY + pad * 2);

  return (
    <svg
      width="100%"
      height="100%"
      viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
    >
      {art.element}
    </svg>
  );
});
DeviceThumb.displayName = "DeviceThumb";

export const RightSidebar: React.FC = React.memo(() => {
  const devices = useCircuitStore((s) => s.devices);
  const devicesLoading = useCircuitStore((s) => s.devicesLoading);
  const devicesError = useCircuitStore((s) => s.devicesError);
  const sidebarOpen = useCircuitStore((s) => s.sidebarOpen);
  const toggleSidebar = useCircuitStore((s) => s.toggleSidebar);
  const category = useCircuitStore((s) => s.sidebarCategory);
  const setCategory = useCircuitStore((s) => s.setSidebarCategory);
  const search = useCircuitStore((s) => s.sidebarSearch);
  const setSearch = useCircuitStore((s) => s.setSidebarSearch);
  const viewMode = useCircuitStore((s) => s.sidebarViewMode);
  const setViewMode = useCircuitStore((s) => s.setSidebarViewMode);
  const addPart = useCircuitStore((s) => s.addPart);
  const isSimulating = useCircuitStore((s) => s.isSimulating);
  const componentsDock = useWorkbenchLayoutStore((s) => s.componentsDock);
  const componentsWidth = useWorkbenchLayoutStore((s) => s.componentsWidth);
  const setComponentsDock = useWorkbenchLayoutStore((s) => s.setComponentsDock);
  const setComponentsWidth = useWorkbenchLayoutStore((s) => s.setComponentsWidth);
  const startPanelDrag = useWorkbenchLayoutStore((s) => s.startPanelDrag);

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = componentsWidth;
    const cleanup = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", cleanup);
    };
    const onMove = (mv: MouseEvent) => {
      const delta =
        componentsDock === "right" ? startX - mv.clientX : mv.clientX - startX;
      const nextW = startW + delta;
      if (nextW < 120) {
        setComponentsWidth(startW);
        if (useCircuitStore.getState().sidebarOpen) {
          toggleSidebar();
        }
        cleanup();
        return;
      }
      setComponentsWidth(nextW);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", cleanup);
  };

  const handleHeaderDragMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, select, input")) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const onMove = (mv: MouseEvent) => {
      if (Math.hypot(mv.clientX - startX, mv.clientY - startY) >= 6) {
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
        startPanelDrag("components");
      }
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const categories = useMemo(
    () => Array.from(new Set(devices.map((d) => d.category))),
    [devices],
  );

  const quickPlace = (deviceId: string) => {
    if (isSimulating) return;
    const viewport = useCircuitStore.getState().viewport;
    const cx = (400 - viewport.panX) / viewport.zoom;
    const cy = (300 - viewport.panY) / viewport.zoom;
    addPart(deviceId, cx, cy);
  };

  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = devices.filter((dev) => {
      if (category !== "ALL" && dev.category !== category) return false;
      if (!q) return true;
      return (
        dev.name.toLowerCase().includes(q) ||
        dev.category.toLowerCase().includes(q) ||
        dev.id.toLowerCase().includes(q) ||
        dev.refPrefix.toLowerCase().includes(q) ||
        dev.model.toLowerCase().includes(q)
      );
    });

    const map = new Map<string, DeviceDefinition[]>();
    for (const cat of categories) {
      const items = filtered.filter((d) => d.category === cat);
      if (items.length > 0) {
        map.set(cat, items);
      }
    }
    return map;
  }, [devices, categories, category, search]);

  const handleDragStart = (e: React.DragEvent, deviceId: string) => {
    if (isSimulating) {
      e.preventDefault();
      return;
    }
    e.dataTransfer.setData("application/x-circuitbench-component", deviceId);
    e.dataTransfer.setData("text/plain", deviceId);
    e.dataTransfer.effectAllowed = "copy";
  };

  return (
    <aside
      className={`cb-sidebar dock-${componentsDock} ${sidebarOpen ? "" : "collapsed"}`}
      style={sidebarOpen ? { width: componentsWidth } : undefined}
      aria-label="Component Library"
    >
      {sidebarOpen && (
        <div
          className={`cb-sidebar-resizer dock-${componentsDock}`}
          onMouseDown={startResize}
          title="Drag to resize Components sidebar"
        />
      )}

      <button
        type="button"
        className={`cb-sidebar-toggle dock-${componentsDock}`}
        onClick={toggleSidebar}
        title={
          sidebarOpen ? "Collapse Components Panel" : "Expand Components Panel"
        }
        aria-label="Toggle component sidebar"
      >
        {componentsDock === "right" ? (
          sidebarOpen ? <ChevronRight size={15} /> : <ChevronLeft size={15} />
        ) : sidebarOpen ? (
          <ChevronLeft size={15} />
        ) : (
          <ChevronRight size={15} />
        )}
      </button>

      {sidebarOpen && (
        <div className="cb-sidebar-inner">
          <div
            className="cb-sidebar-header"
            onMouseDown={handleHeaderDragMouseDown}
            title="Drag header to dock Components sidebar Left or Right"
          >
            <div className="cb-sidebar-dock-bar">
              <span className="cb-sidebar-drag-title">
                <GripVertical size={13} className="cb-grip-icon" />
                <span>Components</span>
              </span>
              <button
                type="button"
                className="cb-tool-btn"
                onClick={() =>
                  setComponentsDock(
                    componentsDock === "right" ? "left" : "right"
                  )
                }
                title={
                  componentsDock === "right"
                    ? "Dock Sidebar to Left"
                    : "Dock Sidebar to Right"
                }
                aria-label={
                  componentsDock === "right"
                    ? "Dock Sidebar to Left"
                    : "Dock Sidebar to Right"
                }
              >
                {componentsDock === "right" ? (
                  <PanelLeft size={13} />
                ) : (
                  <PanelRight size={13} />
                )}
              </button>
            </div>
            <div className="cb-sidebar-row">
              <select
                className="cb-sidebar-select"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                aria-label="Filter component category"
              >
                <option value="ALL">All Components</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <div
                className="cb-view-toggle"
                role="group"
                aria-label="Sidebar layout"
              >
                <button
                  type="button"
                  className={viewMode === "grid" ? "active" : ""}
                  onClick={() => setViewMode("grid")}
                  title="Grid view"
                >
                  <LayoutGrid size={14} />
                </button>
                <button
                  type="button"
                  className={viewMode === "list" ? "active" : ""}
                  onClick={() => setViewMode("list")}
                  title="List view"
                >
                  <List size={14} />
                </button>
              </div>
            </div>

            <div className="cb-search-wrap">
              <Search size={13} className="cb-search-icon" />
              <input
                type="text"
                className="cb-search-input"
                placeholder="Search components..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  style={{
                    position: "absolute",
                    right: 6,
                    border: "none",
                    background: "transparent",
                    color: "var(--text-muted)",
                    cursor: "pointer",
                    display: "flex",
                    padding: 2,
                  }}
                  aria-label="Clear search"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          <div className="cb-sidebar-scroll">
            {devicesLoading ? (
              <PanelSkeleton
                variant={viewMode === "grid" ? "sidebar-grid" : "sidebar-list"}
                count={viewMode === "grid" ? 9 : 6}
                label="Loading components…"
              />
            ) : devicesError ? (
              <div
                style={{
                  textAlign: "center",
                  padding: "24px 12px",
                  color: "var(--danger)",
                  fontSize: 12,
                }}
              >
                Failed to load devices registry.
              </div>
            ) : grouped.size === 0 ? (
              <div
                style={{
                  textAlign: "center",
                  padding: "24px 12px",
                  color: "var(--text-muted)",
                  fontSize: 12,
                }}
              >
                {search
                  ? `No components match "${search}".`
                  : "No devices available."}
              </div>
            ) : (
              Array.from(grouped.entries()).map(([catName, items]) => (
                <section key={catName} className="cb-cat-section">
                  <h4 className="cb-cat-title">
                    <span>{catName}</span>
                    <span className="cb-cat-count">{items.length}</span>
                  </h4>

                  {viewMode === "grid" ? (
                    <div className="cb-comp-grid">
                      {items.map((dev) => (
                        <div
                          key={dev.id}
                          className="cb-comp-card"
                          data-device-id={dev.id}
                          draggable={!isSimulating}
                          onDragStart={(e) => handleDragStart(e, dev.id)}
                          onDoubleClick={() => quickPlace(dev.id)}
                          style={
                            isSimulating
                              ? { opacity: 0.65, cursor: "not-allowed" }
                              : undefined
                          }
                          title={
                            isSimulating
                              ? "Stop simulation to place components"
                              : `${dev.name} — Drag onto canvas or double-click to place`
                          }
                        >
                          <div className="cb-comp-thumb">
                            <DeviceThumb device={dev} />
                          </div>
                          <div className="cb-comp-name">{dev.name}</div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="cb-comp-list">
                      {items.map((dev) => (
                        <div
                          key={dev.id}
                          className="cb-comp-list-item"
                          data-device-id={dev.id}
                          draggable={!isSimulating}
                          onDragStart={(e) => handleDragStart(e, dev.id)}
                          onDoubleClick={() => quickPlace(dev.id)}
                          style={
                            isSimulating
                              ? { opacity: 0.65, cursor: "not-allowed" }
                              : undefined
                          }
                          title={
                            isSimulating
                              ? "Stop simulation to place components"
                              : `${dev.name} (${dev.pins.length} pins)`
                          }
                        >
                          <div className="cb-comp-list-thumb">
                            <DeviceThumb device={dev} />
                          </div>
                          <div className="cb-comp-list-meta">
                            <div className="cb-comp-list-title">{dev.name}</div>
                            <div className="cb-comp-list-desc">
                              {dev.refPrefix} · {dev.pins.length} pins ·{" "}
                              {dev.model}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              ))
            )}
          </div>
        </div>
      )}
    </aside>
  );
});
RightSidebar.displayName = "RightSidebar";
