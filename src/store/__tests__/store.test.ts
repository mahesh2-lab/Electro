import { compileNetlist } from '../../simulation/netlist';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import devicesJson from '../../../devices.json';
import { getDevicePins, validateDevicesRegistry } from '../../registry/deviceLoader';
import { getPinWorldPos } from '../../utils/geometry';
import { serializeProject, validateProjectJson } from '../../utils/storage';
import { useCircuitStore } from '../useCircuitStore';

const EXPECTED_PART_KEYS = ['deviceId', 'id', 'properties', 'rotation', 'x', 'y'];

describe('CircuitStore, PlacedPart Schema & Geometry', () => {
  beforeEach(() => {
    const validated = validateDevicesRegistry(devicesJson);
    const store = useCircuitStore.getState();
    store.resetProject();
    store.setDevices(validated.devices);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('does not publish duplicate grid moves or capture undo for unchanged positions', () => {
    const store = useCircuitStore.getState();
    const part = store.addPart('resistor', 20, 40)!;
    const changed = vi.fn();
    const unsubscribe = useCircuitStore.subscribe(changed);
    try {
      store.moveParts([{ id: part.id, x: part.x, y: part.y }], true);
      store.moveParts([{ id: 'missing', x: 200, y: 300 }]);
      expect(changed).not.toHaveBeenCalled();
      store.moveParts([{ id: part.id, x: 100, y: 50 }], true);
      expect(changed).toHaveBeenCalledTimes(1);
      store.undo();
      expect(useCircuitStore.getState().parts[0]).toEqual(part);
    } finally {
      unsubscribe();
    }
  });

  it('publishes a simulation result and clears pending in one notification', () => {
    const store = useCircuitStore.getState();
    store.setSimulationPending(true);
    const changed = vi.fn();
    const unsubscribe = useCircuitStore.subscribe(changed);
    try {
      store.setSimulationPending(true);
      store.setSimulationResult({
        running: true, converged: true, iterations: 1, nodeVoltages: {},
        pinNetMap: {}, componentOutputs: {}, warnings: [], netlistText: '',
      });
      store.setSimulationPending(false);
      expect(changed).toHaveBeenCalledTimes(1);
      expect(useCircuitStore.getState().simulationPending).toBe(false);
      expect(useCircuitStore.getState().simulationResult?.running).toBe(true);
    } finally {
      unsubscribe();
      store.setSimulationResult(null);
    }
  });

  it('preserves fractional pin contacts through duplicate, paste and arrange', () => {
    const s = useCircuitStore.getState();
    const sensor = s.addPart('ultrasonic-distance-sensor', 0, 0)!;
    const resistor = s.addPart('resistor', 0, 40)!;
    s.moveParts([{ id: resistor.id, x: -3.75, y: 38 }]);
    s.setSelection([sensor.id, resistor.id]);
    s.copySelected();
    s.duplicateSelected();
    s.pasteClipboard();
    function check() {
      const { parts, wires, deviceMap } = useCircuitStore.getState();
      expect(parts).toHaveLength(6);
      expect(wires).toHaveLength(0);
      const nets = compileNetlist('test', parts, wires, deviceMap).pinNetMap;
      for (let i = 0; i < parts.length; i += 2) {
        expect(nets[parts[i].id + ':vcc']).toBeDefined();
        expect(nets[parts[i].id + ':vcc']).toBe(nets[parts[i+1].id + ':2']);
      }
    }
    check();
    s.reformatCircuit();
    check();
  });

  it('stores ONLY id, deviceId, x, y, rotation, properties on PlacedPart', () => {
    const store = useCircuitStore.getState();
    const added = store.addPart('resistor', 200, 200);
    expect(added).not.toBeNull();
    expect(Object.keys(added!).sort()).toEqual(EXPECTED_PART_KEYS);

    store.selectPart(added!.id);
    store.rotateSelected();
    store.copySelected();
    store.duplicateSelected();
    store.pasteClipboard();

    for (const part of useCircuitStore.getState().parts) {
      expect(Object.keys(part).sort()).toEqual(EXPECTED_PART_KEYS);
    }
  });

  it('adds, rotates, undoes, and redoes parts', () => {
    const store = useCircuitStore.getState();
    const added = store.addPart('resistor', 200, 200);
    expect(added).not.toBeNull();
    expect(useCircuitStore.getState().parts.length).toBe(1);

    useCircuitStore.getState().rotateSelected();
    expect(useCircuitStore.getState().parts[0].rotation).toBe(90);

    useCircuitStore.getState().rotateSelected();
    expect(useCircuitStore.getState().parts[0].rotation).toBe(180);

    useCircuitStore.getState().undo();
    expect(useCircuitStore.getState().parts[0].rotation).toBe(90);

    useCircuitStore.getState().redo();
    expect(useCircuitStore.getState().parts[0].rotation).toBe(180);
  });

  it('duplicates without clobbering clipboard and supports undo/redo of project rename', () => {
    const s = useCircuitStore.getState();
    s.setProjectName('RGB Driver');
    const r1 = s.addPart('resistor', 100, 100)!;
    s.copySelected();
    const d1 = s.addPart('led-rgb', 200, 200)!;
    s.selectPart(d1.id);
    s.duplicateSelected();

    const state = useCircuitStore.getState();
    expect(state.parts.length).toBe(3);
    // Clipboard still holds original copied resistor, not duplicated LED
    expect(state.clipboard?.parts[0].id).toBe(r1.id);

    state.undo();
    expect(useCircuitStore.getState().parts.length).toBe(2);
    state.undo();
    expect(useCircuitStore.getState().parts.length).toBe(1);
    state.undo();
    expect(useCircuitStore.getState().parts.length).toBe(0);
    state.undo();
    expect(useCircuitStore.getState().projectName).toBe('Untitled Circuit');
    state.redo();
    expect(useCircuitStore.getState().projectName).toBe('RGB Driver');
  });

  it('keeps wires attached when parts move or rotate and deletes connected wires on delete', () => {
    const s = useCircuitStore.getState();
    const ps = s.addPart('power-supply', 100, 100)!;
    const r = s.addPart('resistor', 300, 100)!;
    s.addWire(
      { partId: ps.id, pinId: 'pos' },
      { partId: r.id, pinId: '1' },
      []
    );
    expect(useCircuitStore.getState().wires.length).toBe(1);

    // Move resistor; wire endpoint IDs stay attached and pin world coordinate updates
    s.moveParts([{ id: r.id, x: 420, y: 180 }], true);
    let movedR = useCircuitStore.getState().parts.find((p) => p.id === r.id)!;
    const wire = useCircuitStore.getState().wires[0];
    expect(wire.to).toEqual({ partId: r.id, pinId: '1' });

    const rDef = useCircuitStore.getState().deviceMap.resistor;
    const pin1 = rDef.pins.find((p) => p.id === '1')!;
    // Resistor pin '1' is at local (0, 20)
    expect(getPinWorldPos(movedR, pin1)).toEqual({ x: 420, y: 200 });

    // Rotate resistor 90 degrees; wire stays attached and pin world pos rotates to (-20, 0)
    useCircuitStore.getState().selectPart(r.id);
    useCircuitStore.getState().rotateSelected();
    movedR = useCircuitStore.getState().parts.find((p) => p.id === r.id)!;
    expect(useCircuitStore.getState().wires[0].to).toEqual({ partId: r.id, pinId: '1' });
    expect(getPinWorldPos(movedR, pin1)).toEqual({ x: 400, y: 180 });

    // Deleting resistor removes connected wire
    useCircuitStore.getState().selectPart(r.id);
    useCircuitStore.getState().deleteSelected();
    expect(useCircuitStore.getState().wires.length).toBe(0);
  });

  it('serializes, validates, and loads JSON projects while stripping extra part fields', () => {
    const s = useCircuitStore.getState();
    s.setProjectName('Bench Test');
    const r = s.addPart('resistor', 200, 200)!;
    const ps = s.addPart('power-supply', 100, 100)!;
    s.addWire({ partId: ps.id, pinId: 'pos' }, { partId: r.id, pinId: '1' }, []);

    const saved = serializeProject({
      name: 'Bench Test',
      parts: useCircuitStore.getState().parts,
      wires: useCircuitStore.getState().wires,
      notes: [],
    });
    const parsed = validateProjectJson(JSON.parse(JSON.stringify(saved)));
    expect(parsed).not.toBeNull();
    expect(parsed?.name).toBe('Bench Test');
    expect(parsed?.parts[0].id).toBe(r.id);
    expect(Object.keys(parsed!.parts[0]).sort()).toEqual(EXPECTED_PART_KEYS);

    // Strips extraneous legacy metadata if encountered in valid project JSON
    const withExtra = JSON.parse(JSON.stringify(saved));
    withExtra.parts[0].label = 'R1';
    withExtra.parts[0].flipX = true;
    const sanitized = validateProjectJson(withExtra);
    expect(sanitized).not.toBeNull();
    expect(Object.keys(sanitized!.parts[0]).sort()).toEqual(EXPECTED_PART_KEYS);

    s.resetProject();
    s.loadProjectData(sanitized!);
    expect(useCircuitStore.getState().projectName).toBe('Bench Test');
    expect(useCircuitStore.getState().parts.length).toBe(2);
    expect(useCircuitStore.getState().wires.length).toBe(1);

    expect(validateProjectJson({ bad: true })).toBeNull();
  });

  it('preserves snapped fractional positions when moving parts', () => {
    const store = useCircuitStore.getState();
    const resistor = store.addPart('resistor', 100, 100)!;
    const move = { id: resistor.id, x: 94.06, y: 52.25 };
    store.moveParts([move]);
    expect(useCircuitStore.getState().parts[0]).toMatchObject(move);
  });

  it('rotates every terminal around the part without rounding physical pin offsets', () => {
    const devices = useCircuitStore.getState().devices;
    expect(devices.length).toBeGreaterThan(0);
    // These footprints follow their artwork rather than the wiring grid.
    const physicalPitch = new Set([
      'keypad-4x4', 'i2c-lcd-16x2', 'esp32-devkit-v1', 'ultrasonic-distance-sensor',
      'tilt-sensor', 'soil-moisture-sensor', 'gas-sensor-module', 'light-bulb',
      'positional-micro-servo', 'flex-sensor',
    ]);
    for (const def of devices) {
      const base = {
        id: 'test',
        deviceId: def.id,
        x: 100,
        y: 120,
        rotation: 0,
        properties: {},
      };
      for (const rot of [0, 90, 180, 270]) {
        const part = { ...base, rotation: rot };
        for (const pin of getDevicePins(def, part)) {
          const wp = getPinWorldPos(part, pin);
          const { x, y } = pin;
          const [dx, dy] = [[x, y], [-y, x], [-x, -y], [y, -x]][rot / 90];
          expect(wp.x).toBeCloseTo(part.x + dx, 6);
          expect(wp.y).toBeCloseTo(part.y + dy, 6);
          if (!physicalPitch.has(def.id)) {
            expect(Math.abs(wp.x % 5)).toBe(0);
            expect(Math.abs(wp.y % 5)).toBe(0);
          }
        }
      }
    }
  });

  it('loads devices via loadDevices() and records devicesError on failure', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(devicesJson), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    await useCircuitStore.getState().loadDevices('/devices.json');
    expect(useCircuitStore.getState().devicesError).toBeNull();
    expect(useCircuitStore.getState().devicesLoading).toBe(false);
    expect(useCircuitStore.getState().devices.map((d) => d.id)).toEqual(
      devicesJson.devices.map((d) => d.id)
    );

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('Not Found', { status: 404, statusText: 'Not Found' })
    );
    await useCircuitStore.getState().loadDevices('/devices.json');
    expect(useCircuitStore.getState().devicesError).toContain('404');
    expect(useCircuitStore.getState().devicesLoading).toBe(false);
  });

  it('selectAll selects all parts and wires and duplicate/paste preserves internal wires', () => {
    const s = useCircuitStore.getState();
    const ps = s.addPart('power-supply', 100, 100)!;
    const r = s.addPart('resistor', 260, 100)!;
    s.addWire({ partId: ps.id, pinId: 'pos' }, { partId: r.id, pinId: '1' }, [{ x: 180, y: 120 }]);
    s.clearSelection();

    s.selectAll();
    let state = useCircuitStore.getState();
    expect(state.selectedPartIds).toEqual([ps.id, r.id]);
    expect(state.selectedWireIds).toHaveLength(1);

    s.duplicateSelected();
    state = useCircuitStore.getState();
    expect(state.parts).toHaveLength(4);
    expect(state.wires).toHaveLength(2);
    expect(state.selectedPartIds).toHaveLength(2);
    expect(state.selectedWireIds).toHaveLength(1);

    s.copySelected();
    s.pasteClipboard();
    state = useCircuitStore.getState();
    expect(state.parts).toHaveLength(6);
    expect(state.wires).toHaveLength(3);
  });

  it('reconnectWireEnd moves an existing wire end to a new pin with undo/redo support', () => {
    const s = useCircuitStore.getState();
    const ps = s.addPart('power-supply', 100, 100)!;
    const r1 = s.addPart('resistor', 260, 100)!;
    const r2 = s.addPart('resistor', 260, 220)!;
    s.addWire({ partId: ps.id, pinId: 'pos' }, { partId: r1.id, pinId: '1' }, []);

    const wireId = useCircuitStore.getState().wires[0].id;
    useCircuitStore.getState().reconnectWireEnd(wireId, 'to', {
      partId: r2.id,
      pinId: '2',
    });

    expect(useCircuitStore.getState().wires[0].to).toEqual({
      partId: r2.id,
      pinId: '2',
    });

    // Reject self-loop reconnection back onto from endpoint
    useCircuitStore.getState().reconnectWireEnd(wireId, 'to', {
      partId: ps.id,
      pinId: 'pos',
    });
    expect(useCircuitStore.getState().wires[0].to).toEqual({
      partId: r2.id,
      pinId: '2',
    });

    useCircuitStore.getState().undo();
    expect(useCircuitStore.getState().wires[0].to).toEqual({
      partId: r1.id,
      pinId: '1',
    });

    useCircuitStore.getState().redo();
    expect(useCircuitStore.getState().wires[0].to).toEqual({
      partId: r2.id,
      pinId: '2',
    });
  });

  it('renamePart updates component name with undo/redo support and resets cleanly when blank', () => {
    const s = useCircuitStore.getState();
    const m = s.addPart('dc-motor', 200, 200)!;
    useCircuitStore.getState().renamePart(m.id, 'Main Drive');
    expect(useCircuitStore.getState().parts[0].name).toBe('Main Drive');

    useCircuitStore.getState().undo();
    expect(useCircuitStore.getState().parts[0].name).toBeUndefined();

    useCircuitStore.getState().redo();
    expect(useCircuitStore.getState().parts[0].name).toBe('Main Drive');

    useCircuitStore.getState().renamePart(m.id, '   ');
    expect(useCircuitStore.getState().parts[0].name).toBeUndefined();
  });

  it('locks structural canvas edits while simulation is running but keeps live controls and pan/zoom working', () => {
    const s = useCircuitStore.getState();
    const ps = s.addPart('power-supply', 100, 100)!;
    const sw = s.addPart('switch', 260, 100)!;
    s.addWire({ partId: ps.id, pinId: 'pos' }, { partId: sw.id, pinId: '1' }, []);
    s.selectPart(sw.id);
    s.copySelected();
    s.addNote(400, 200);
    const noteId = useCircuitStore.getState().notes[0].id;
    s.selectPart(sw.id);

    useCircuitStore.getState().toggleSimulation();
    expect(useCircuitStore.getState().isSimulating).toBe(true);

    // Structural edits are blocked
    expect(useCircuitStore.getState().addPart('resistor', 300, 300)).toBeNull();
    useCircuitStore.getState().moveParts([{ id: sw.id, x: 500, y: 500 }], true);
    useCircuitStore.getState().rotateSelected(90);
    useCircuitStore.getState().duplicateSelected();
    useCircuitStore.getState().pasteClipboard();
    useCircuitStore.getState().addWire({ partId: ps.id, pinId: 'neg' }, { partId: sw.id, pinId: '2' }, []);
    const wireId = useCircuitStore.getState().wires[0].id;
    useCircuitStore.getState().updateWirePoints(wireId, [{ x: 180, y: 180 }], true);
    useCircuitStore.getState().reconnectWireEnd(wireId, 'to', { partId: sw.id, pinId: '2' });
    useCircuitStore.getState().setWireStyle('curved');
    useCircuitStore.getState().setWireColor('#dc2626');
    useCircuitStore.getState().addNote(10, 10);
    useCircuitStore.getState().updateNote(noteId, { text: 'changed' }, true);
    useCircuitStore.getState().deleteSelected();
    useCircuitStore.getState().undo();
    useCircuitStore.getState().redo();

    const duringSim = useCircuitStore.getState();
    expect(duringSim.parts).toHaveLength(2);
    expect(duringSim.parts.find((p) => p.id === sw.id)?.x).toBe(260);
    expect(duringSim.parts.find((p) => p.id === sw.id)?.rotation).toBe(0);
    expect(duringSim.wires).toHaveLength(1);
    expect(duringSim.wires[0].points).toEqual([]);
    expect(duringSim.wires[0].to).toEqual({ partId: sw.id, pinId: '1' });
    expect(duringSim.wires[0].style).toBe('orthogonal');
    expect(duringSim.notes).toHaveLength(1);
    expect(duringSim.notes[0].text).toBe('');

    // Interactive controls & viewport pan/zoom still work
    useCircuitStore.getState().updatePartProperty(sw.id, 'closed', true);
    expect(useCircuitStore.getState().parts.find((p) => p.id === sw.id)?.properties.closed).toBe(true);
    useCircuitStore.getState().setViewport({ panX: 40, zoom: 1.5 });
    expect(useCircuitStore.getState().viewport).toEqual({ panX: 40, panY: 0, zoom: 1.5 });
  });

  it('records only one undo step across multiple moveParts updates in a single drag', () => {
    const s = useCircuitStore.getState();
    const r = s.addPart('resistor', 100, 100)!;
    const historyCountBeforeDrag = useCircuitStore.getState().past.length;

    // Simulate one drag: captureHistory once at drag start, then multiple moveParts(..., false)
    useCircuitStore.getState().captureHistory();
    useCircuitStore.getState().moveParts([{ id: r.id, x: 120, y: 100 }], false);
    useCircuitStore.getState().moveParts([{ id: r.id, x: 140, y: 120 }], false);
    useCircuitStore.getState().moveParts([{ id: r.id, x: 200, y: 160 }], false);

    expect(useCircuitStore.getState().past.length).toBe(historyCountBeforeDrag + 1);
    expect(useCircuitStore.getState().parts[0]).toMatchObject({ x: 200, y: 160 });

    // Single undo returns all the way back to the pre-drag coordinate
    useCircuitStore.getState().undo();
    expect(useCircuitStore.getState().parts[0]).toMatchObject({ x: 100, y: 100 });
  });

  it('creates a T-joint in the middle of a wire, undoes cleanly, and merges back on branch delete', () => {
    const s = useCircuitStore.getState();
    const r1 = s.addPart('resistor', 100, 100)!;
    const r2 = s.addPart('resistor', 300, 100)!;
    const r3 = s.addPart('resistor', 200, 220)!;
    s.addWire(
      { partId: r1.id, pinId: '2' },
      { partId: r2.id, pinId: '1' },
      []
    );
    const initialWire = useCircuitStore.getState().wires[0];
    expect(initialWire).toBeDefined();

    // Connect R3 pin 1 to the middle of the wire between R1 and R2
    useCircuitStore.getState().addWireToJunction(
      { partId: r3.id, pinId: '1' },
      {
        wireId: initialWire.id,
        pos: { x: 200, y: 100 },
        color: initialWire.color,
        beforePoints: [],
        afterPoints: [],
      },
      []
    );

    const afterSplit = useCircuitStore.getState();
    expect(afterSplit.parts.length).toBe(4);
    expect(afterSplit.wires.length).toBe(3);
    const junction = afterSplit.parts.find((p) => p.deviceId === 'wire-junction');
    expect(junction).toBeDefined();
    expect(afterSplit.deviceMap['wire-junction']).toBeDefined();

    // Single undo removes junction + branch wire and restores original wire
    useCircuitStore.getState().undo();
    expect(useCircuitStore.getState().parts.length).toBe(3);
    expect(useCircuitStore.getState().wires.length).toBe(1);
    expect(useCircuitStore.getState().wires[0].id).toBe(initialWire.id);

    // Redo restores T-joint; deleting the branch wire merges the main wire and drops the junction
    useCircuitStore.getState().redo();
    const branchId = useCircuitStore.getState().selectedWireIds[0];
    // Re-select branch wire (redo clears selection)
    const branchWire = useCircuitStore
      .getState()
      .wires.find((w) => w.from.partId === r3.id || w.to.partId === r3.id)!;
    expect(branchId).toBeUndefined();
    useCircuitStore.getState().selectWire(branchWire.id);
    useCircuitStore.getState().deleteSelected();

    expect(useCircuitStore.getState().parts.length).toBe(3);
    expect(useCircuitStore.getState().wires.length).toBe(1);
    expect(
      useCircuitStore.getState().parts.some((p) => p.deviceId === 'wire-junction')
    ).toBe(false);
  });
});
