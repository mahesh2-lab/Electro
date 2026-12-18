import { useShallow } from "zustand/react/shallow";
import { useCircuitStore } from "../../store/useCircuitStore";
import { findById } from "../../utils/findById";
import { getWirePinPosition } from "../../utils/geometry";

export function useCanvasWire(wireId: string) {
  const wire = useCircuitStore((s) => findById(s.wires, wireId));
  // Keep the point references stable for the wire path when only part properties change.
  const p1 = useCircuitStore(
    useShallow(s => wire ? getWirePinPosition(s.parts, s.deviceMap, wire.from) : null)
  );
  const p2 = useCircuitStore(
    useShallow(s => wire ? getWirePinPosition(s.parts, s.deviceMap, wire.to) : null)
  );
  const updateWirePoints = useCircuitStore((s) => s.updateWirePoints);

  return { wire, p1, p2, updateWirePoints };
}
