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
import { BETA_DEVICES } from "./betaOptions";
import { useRouter } from "next/navigation";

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

const SENSOR_GROUPS: Record<string, string> = {
  "tmp36": "Analog Sensors",
  "photoresistor": "Analog Sensors",
  "ldr-digital-module": "Digital Sensors",
  "pir-motion-sensor": "Digital Sensors",
  "ir-obstacle-sensor": "Digital Sensors",
  "joystick-module": "Analog Sensors",
  "sound-sensor-module": "Analog Sensors",
  "flex-sensor": "Analog Sensors",
};

// Keep legacy components available to saved circuits while hiding them from the picker.
const HIDDEN_COMPONENT_LIBRARY_DEVICE_IDS = new Set([
  "i2c-tmp102",
  "spi-max6675",
]);
const displayCategory = (device: DeviceDefinition) => SENSOR_GROUPS[device.id] ?? device.category;

export const RightSidebar = React.memo(({ betaOptions = [] }: { betaOptions: string[] }) => {
  const router = useRouter();
  React.useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel("cirkit:beta");
    channel.onmessage = () => router.refresh();
    return () => channel.close();
  }, [router]);
  const singleClick = betaOptions.includes("quickPlace");
  const compact = betaOptions.includes("compact");
  const showPins = betaOptions.includes("pins");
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
  const isGrid = viewMode === "grid";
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

  const library = useMemo(
    () => devices.filter(({ id }) =>
      !HIDDEN_COMPONENT_LIBRARY_DEVICE_IDS.has(id) &&
      (!BETA_DEVICES.has(id) || betaOptions.includes(id))
    ),
    [devices, betaOptions],
  );
  const categories = useMemo(() => Array.from(new Set(library.map(displayCategory))), [library]);

  const quickPlace = (deviceId: string) => {
    if (isSimulating) return;
    const { viewport, parts } = useCircuitStore.getState();
    const canvasRect = document
      .querySelector(".cb-canvas-svg")
      ?.getBoundingClientRect();
    const screenX = canvasRect ? Math.max(460, canvasRect.width * 0.48) : 520;
    const screenY = canvasRect ? Math.max(200, canvasRect.height * 0.42) : 280;
    const baseX = (screenX - viewport.panX) / viewport.zoom;
    const baseY = (screenY - viewport.panY) / viewport.zoom;
    const step = 40 / Math.max(viewport.zoom, 0.5);
    let offset = 0;
    while (
      offset < 50 &&
      parts.some(
        (p) =>
          Math.abs(p.x - (baseX + (offset % 5) * step)) < 20 &&
          Math.abs(p.y - (baseY + Math.floor(offset / 5) * step)) < 20
      )
    ) {
      offset++;
    }
    const cx = baseX + (offset % 5) * step;
    const cy = baseY + Math.floor(offset / 5) * step;
    addPart(deviceId, cx, cy);
  };

  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = library.filter((dev) => {
      const group = displayCategory(dev);
      if (category !== "ALL" && group !== category) return false;
      if (!q) return true;
      return (
        dev.name.toLowerCase().includes(q) ||
        group.toLowerCase().includes(q) ||
        dev.id.toLowerCase().includes(q) ||
        dev.refPrefix.toLowerCase().includes(q) ||
        dev.model.toLowerCase().includes(q)
      );
    });

    const map = new Map<string, DeviceDefinition[]>();
    for (const cat of categories) {
      const items = filtered.filter((d) => displayCategory(d) === cat);
      if (items.length > 0) {
        map.set(cat, items);
      }
    }
    return map;
  }, [library, categories, category, search]);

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
                id="cb-component-category"
                name="componentCategory"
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
                id="cb-component-search"
                name="componentSearch"
                type="text"
                aria-label="Search components"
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

                  <div className={isGrid ? "cb-comp-grid" : "cb-comp-list"} data-compact={compact}>
                    {items.map((dev) => {
                      const title = isGrid
                        ? `${dev.name} — Drag onto canvas or ${singleClick ? "click" : "double-click"} to place`
                        : `${dev.name} (${dev.pins.length} pins)`;
                      return (
                        <button
                          key={dev.id}
                          type="button"
                          disabled={isSimulating}
                          aria-label={`Add ${dev.name} to circuit`}
                          className={isGrid ? "cb-comp-card" : "cb-comp-list-item"}
                          data-device-id={dev.id}
                          draggable={!isSimulating}
                          onDragStart={(e) => handleDragStart(e, dev.id)}
                          onClick={(event) => {
                            // Keyboard and assistive activation have no pointer click count.
                            if (event.detail === 0 || (singleClick && event.detail === 1)) quickPlace(dev.id);
                          }}
                          onDoubleClick={singleClick ? undefined : () => quickPlace(dev.id)}
                          style={isSimulating ? { opacity: 0.65, cursor: "not-allowed" } : undefined}
                          title={isSimulating ? "Stop simulation to place components" : title}
                        >
                          <span className={isGrid ? "cb-comp-thumb" : "cb-comp-list-thumb"}>
                            <DeviceThumb device={dev} />
                          </span>
                          {isGrid ? (
                            <>
                              <span className="cb-comp-name">{dev.name}</span>
                              {showPins && <small className="cb-comp-pin-count">{dev.pins.length} pins</small>}
                            </>
                          ) : (
                            <span className="cb-comp-list-meta">
                              <span className="cb-comp-list-title">{dev.name}</span>
                              <span className="cb-comp-list-desc">
                                {dev.refPrefix} · {dev.pins.length} pins · {dev.model}
                              </span>
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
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
