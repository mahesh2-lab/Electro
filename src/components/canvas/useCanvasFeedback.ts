import { useEffect, useState } from "react";
import { useCircuitStore } from "../../store/useCircuitStore";
import type { Point, WireEndpoint } from "../../types/circuit";
import { findById } from "../../utils/findById";
import { getWirePinPosition } from "../../utils/geometry";

type Latch = Point & { key: number };

function changed(a: WireEndpoint, b: WireEndpoint) {
  return a.partId !== b.partId || a.pinId !== b.pinId;
}

export function useCanvasFeedback() {
  const [seatingPartIds, setSeatingPartIds] = useState(() => new Set<string>());
  const [wireLatches, setWireLatches] = useState<Latch[]>([]);

  useEffect(() => {
    const timers = new Set<number>();
    let sequence = 0;
    function expire(delay: number, callback: () => void) {
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        callback();
      }, delay);
      timers.add(timer);
    }

    const unsubscribe = useCircuitStore.subscribe((next, prev) => {
      if (next.parts !== prev.parts) {
        const added = next.parts.filter((part, i) =>
          prev.parts[i]?.id !== part.id && !findById(prev.parts, part.id)
        ).map(part => part.id);
        const bulkLoad = prev.parts.length ? added.length === next.parts.length : added.length > 2;
        if (added.length && !bulkLoad) {
          setSeatingPartIds(current => new Set([...current, ...added]));
          expire(170, () => setSeatingPartIds(current => {
            const remaining = new Set(current);
            for (const id of added) remaining.delete(id);
            return remaining;
          }));
        }
      }

      if (next.wires === prev.wires) return;
      const fresh: Latch[] = [];
      function latch(endpoint: WireEndpoint) {
        const pos = getWirePinPosition(next.parts, next.deviceMap, endpoint);
        if (pos) fresh.push({ ...pos, key: sequence++ });
      }
      for (const wire of next.wires) {
        const old = findById(prev.wires, wire.id);
        if (!old) {
          if (next.wires.length - prev.wires.length <= 2) latch(wire.to);
        } else {
          if (changed(old.from, wire.from)) latch(wire.from);
          if (changed(old.to, wire.to)) latch(wire.to);
        }
      }
      if (!fresh.length) return;
      setWireLatches(current => [...current, ...fresh]);
      expire(180, () => setWireLatches(current => current.filter(item => !fresh.includes(item))));
    });

    return () => {
      unsubscribe();
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, []);

  return { seatingPartIds, wireLatches };
}
