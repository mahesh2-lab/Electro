import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import devicesJson from '../../../devices.json';
import { validateDevicesRegistry } from '../../registry/deviceLoader';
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

  it('keeps all device pins on 5px grid under rotation', () => {
    const devices = useCircuitStore.getState().devices;
    expect(devices.length).toBeGreaterThan(0);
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
        for (const pin of def.pins) {
          const wp = getPinWorldPos(part, pin);
          expect(Math.abs(wp.x % 5)).toBe(0);
          expect(Math.abs(wp.y % 5)).toBe(0);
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

  it('upserts and deletes devices via Admin registry actions', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const initialCount = useCircuitStore.getState().devices.length;
    const res = await useCircuitStore.getState().upsertDeviceDefinition({
      id: 'power-resistor-10w',
      name: '10W Power Resistor',
      category: 'Basic',
      refPrefix: 'R',
      model: 'resistor',
      art: 'art/resistor.svg',
      pins: [
        { id: '1', name: 'Terminal 1', x: 0, y: 20 },
        { id: '2', name: 'Terminal 2', x: 0, y: -20 },
      ],
      properties: [
        { id: 'resistance', label: 'Resistance', type: 'number', unit: 'Ω', default: 10, min: 0.1, max: 100000 },
        { id: 'powerRating', label: 'Power rating', type: 'number', unit: 'W', default: 10, min: 1, max: 50 },
      ],
    });
    expect(res.persistedTo).toBe('server');
    expect(useCircuitStore.getState().devices.length).toBe(initialCount + 1);
    expect(useCircuitStore.getState().deviceMap['power-resistor-10w']).toBeDefined();

    await useCircuitStore.getState().deleteDeviceDefinition('power-resistor-10w');
    expect(useCircuitStore.getState().devices.length).toBe(initialCount);
    expect(useCircuitStore.getState().deviceMap['power-resistor-10w']).toBeUndefined();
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
});
