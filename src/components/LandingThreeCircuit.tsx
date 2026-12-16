"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { useReducedMotion, type MotionValue } from "motion/react";
import styles from "../app/landing.module.css";

export type ThreeCircuitFocus =
  | "idle"
  | "live"
  | "wiring"
  | "alert"
  | "export"
  | "basic"
  | "output"
  | "power"
  | "input"
  | "instruments";

interface LandingThreeCircuitProps {
  focusMode: ThreeCircuitFocus;
  focusLabel: string;
  scrollProgress?: MotionValue<number>;
}

/**
 * Smooth damping helper (critically damped spring) from threejs-animation patterns.
 */
function smoothDamp(
  current: THREE.Vector3,
  target: THREE.Vector3,
  velocity: THREE.Vector3,
  smoothTime: number,
  deltaTime: number,
): THREE.Vector3 {
  const safeDt = Math.min(Math.max(deltaTime, 0.0001), 0.1);
  const omega = 2 / Math.max(smoothTime, 0.0001);
  const x = omega * safeDt;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = current.clone().sub(target);
  const temp = velocity
    .clone()
    .add(change.clone().multiplyScalar(omega))
    .multiplyScalar(safeDt);
  velocity.sub(temp.clone().multiplyScalar(omega)).multiplyScalar(exp);
  return target.clone().add(change.add(temp).multiplyScalar(exp));
}

function buildTracePathClip(
  name: string,
  nodeNames: string[],
  duration: number,
): THREE.AnimationClip {
  // Rectangular loop waypoints on top of the PCB (y = 0.14)
  const loopPoints: [number, number, number][] = [
    [-2.1, 0.14, 0.85],
    [-2.1, 0.14, -0.85],
    [0.0, 0.14, -0.85],
    [2.1, 0.14, -0.85],
    [2.1, 0.14, 0.85],
    [0.0, 0.14, 0.85],
    [-2.1, 0.14, 0.85],
  ];

  const tracks: THREE.KeyframeTrack[] = [];
  nodeNames.forEach((nodeName, idx) => {
    const offset = idx / nodeNames.length;
    const times: number[] = [];
    const values: number[] = [];
    const steps = 12;

    for (let s = 0; s <= steps; s++) {
      const tNorm = s / steps;
      const loopU = (tNorm + offset) % 1;
      const segFloat = loopU * (loopPoints.length - 1);
      const segIdx = Math.floor(segFloat);
      const frac = segFloat - segIdx;
      const pA = loopPoints[segIdx];
      const pB = loopPoints[Math.min(segIdx + 1, loopPoints.length - 1)];
      times.push(tNorm * duration);
      values.push(
        pA[0] + (pB[0] - pA[0]) * frac,
        pA[1],
        pA[2] + (pB[2] - pA[2]) * frac,
      );
    }

    const track = new THREE.VectorKeyframeTrack(`${nodeName}.position`, times, values);
    track.setInterpolation(THREE.InterpolateLinear);
    tracks.push(track);
  });

  const clip = new THREE.AnimationClip(name, duration, tracks);
  clip.optimize();
  return clip;
}

function buildMotorSpinClip(): THREE.AnimationClip {
  const q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0));
  const q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler((Math.PI * 2) / 3, 0, 0));
  const q2 = new THREE.Quaternion().setFromEuler(new THREE.Euler((Math.PI * 4) / 3, 0, 0));
  const q3 = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI * 2, 0, 0));

  const track = new THREE.QuaternionKeyframeTrack(
    "MotorRotor.quaternion",
    [0, 0.4, 0.8, 1.2],
    [
      q0.x, q0.y, q0.z, q0.w,
      q1.x, q1.y, q1.z, q1.w,
      q2.x, q2.y, q2.z, q2.w,
      q3.x, q3.y, q3.z, q3.w,
    ],
  );
  const clip = new THREE.AnimationClip("motorSpin", 1.2, [track]);
  clip.optimize();
  return clip;
}

function buildFocusClips(): Record<ThreeCircuitFocus, THREE.AnimationClip> {
  const makeLiftClip = (
    name: string,
    targetNames: string[],
    liftY: number,
    ledColorHex?: [number, number, number],
    ledIntensity = 0.9,
    switchPress = false,
    needleAngle = 0.45,
  ) => {
    const tracks: THREE.KeyframeTrack[] = [];
    const allGroups = [
      "PowerModule",
      "BasicModule",
      "InputModule",
      "OutputModule",
      "InstrumentModule",
    ];

    for (const grp of allGroups) {
      const yVal = targetNames.includes(grp) ? liftY : 0;
      const track = new THREE.VectorKeyframeTrack(
        `${grp}.position`,
        [0, 0.6, 1.2],
        [0, yVal * 0.92, 0, 0, yVal, 0, 0, yVal * 0.92, 0],
      );
      track.setInterpolation(THREE.InterpolateSmooth);
      tracks.push(track);
    }

    if (ledColorHex) {
      const [r, g, b] = ledColorHex;
      tracks.push(
        new THREE.ColorKeyframeTrack(
          "LedDome.material.emissive",
          [0, 0.6, 1.2],
          [r, g, b, r, g, b, r, g, b],
        ),
      );
    }

    tracks.push(
      new THREE.NumberKeyframeTrack(
        "LedDome.material.emissiveIntensity",
        [0, 0.6, 1.2],
        [ledIntensity * 0.75, ledIntensity * 1.15, ledIntensity * 0.75],
      ),
    );

    const plungeY = switchPress ? [0.22, 0.13, 0.22] : [0.22, 0.22, 0.22];
    const switchTrack = new THREE.VectorKeyframeTrack(
      "SwitchCap.position",
      [0, 0.6, 1.2],
      [0, plungeY[0], 0, 0, plungeY[1], 0, 0, plungeY[2], 0],
    );
    switchTrack.setInterpolation(THREE.InterpolateSmooth);
    tracks.push(switchTrack);

    const n0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.45));
    const n1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, needleAngle));
    tracks.push(
      new THREE.QuaternionKeyframeTrack(
        "GaugeNeedle.quaternion",
        [0, 0.6, 1.2],
        [n0.x, n0.y, n0.z, n0.w, n1.x, n1.y, n1.z, n1.w, n0.x, n0.y, n0.z, n0.w],
      ),
    );

    const clip = new THREE.AnimationClip(name, 1.2, tracks);
    clip.optimize();
    return clip;
  };

  return {
    idle: makeLiftClip("idle", [], 0, [0.09, 0.64, 0.29], 0.65, false, 0.2),
    live: makeLiftClip("live", ["PowerModule", "OutputModule"], 0.22, [0.09, 0.75, 0.34], 1.2, false, -0.35),
    wiring: makeLiftClip("wiring", ["BasicModule", "InputModule"], 0.2, [0.09, 0.64, 0.29], 0.75, false, 0.15),
    alert: makeLiftClip("alert", ["OutputModule", "InstrumentModule"], 0.24, [0.86, 0.22, 0.18], 1.5, false, -0.85),
    export: makeLiftClip("export", ["PowerModule", "BasicModule", "InputModule", "OutputModule", "InstrumentModule"], 0.16, [0.09, 0.64, 0.29], 0.85, false, -0.1),
    basic: makeLiftClip("basic", ["BasicModule"], 0.32, [0.09, 0.64, 0.29], 0.6, false, 0.2),
    output: makeLiftClip("output", ["OutputModule"], 0.32, [0.09, 0.8, 0.35], 1.35, false, -0.4),
    power: makeLiftClip("power", ["PowerModule"], 0.32, [0.09, 0.68, 0.3], 0.95, false, -0.15),
    input: makeLiftClip("input", ["InputModule"], 0.28, [0.09, 0.72, 0.32], 1.0, true, 0.05),
    instruments: makeLiftClip("instruments", ["InstrumentModule"], 0.32, [0.09, 0.64, 0.29], 0.75, false, -0.7),
  };
}

export function LandingThreeCircuit({
  focusMode,
  focusLabel,
  scrollProgress,
}: LandingThreeCircuitProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const scrollProgressRef = useRef<MotionValue<number> | undefined>(scrollProgress);
  useEffect(() => {
    scrollProgressRef.current = scrollProgress;
  }, [scrollProgress]);

  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const focusActionsRef = useRef<Record<ThreeCircuitFocus, THREE.AnimationAction> | null>(null);
  const activeFocusActionRef = useRef<THREE.AnimationAction | null>(null);
  const motorActionRef = useRef<THREE.AnimationAction | null>(null);
  const pulseActionRef = useRef<THREE.AnimationAction | null>(null);
  const renderOnceRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      const fallback = document.createElement("div");
      fallback.className = styles.threeFallback;
      fallback.textContent = "3D preview unavailable in this browser environment.";
      container.appendChild(fallback);
      return () => {
        if (fallback.parentNode === container) {
          container.removeChild(fallback);
        }
      };
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 300;
    renderer.setSize(width, height);
    renderer.domElement.className = styles.threeCanvas;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 50);
    camera.position.set(0, 4.1, 6.2);
    camera.lookAt(0, 0.15, 0);

    // Lighting tailored to clean light-mode editorial surfaces
    const ambient = new THREE.AmbientLight(0xffffff, 1.35);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.6);
    keyLight.position.set(4.5, 7, 5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 20;
    keyLight.shadow.camera.left = -4;
    keyLight.shadow.camera.right = 4;
    keyLight.shadow.camera.top = 3;
    keyLight.shadow.camera.bottom = -3;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xeef4f8, 0.65);
    fillLight.position.set(-5, 3, -3);
    scene.add(fillLight);

    const disposables: { dispose: () => void }[] = [];
    const trackDisp = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    // Root board group for procedural damping tilt
    const boardRig = new THREE.Group();
    scene.add(boardRig);

    // PCB platform
    const boardGeo = trackDisp(new THREE.BoxGeometry(5.6, 0.18, 2.7));
    const boardMat = trackDisp(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.55,
        metalness: 0.04,
      }),
    );
    const boardMesh = new THREE.Mesh(boardGeo, boardMat);
    boardMesh.receiveShadow = true;
    boardMesh.castShadow = true;
    boardRig.add(boardMesh);

    const boardEdgeGeo = trackDisp(new THREE.EdgesGeometry(boardGeo));
    const boardEdgeMat = trackDisp(
      new THREE.LineBasicMaterial({ color: 0xd4d4d8 }),
    );
    boardMesh.add(new THREE.LineSegments(boardEdgeGeo, boardEdgeMat));

    // Recessed copper/ink circuit loop trace on top of board
    const traceMat = trackDisp(
      new THREE.MeshStandardMaterial({
        color: 0x18181b,
        roughness: 0.4,
        metalness: 0.25,
      }),
    );
    const topTrace = new THREE.Mesh(
      trackDisp(new THREE.BoxGeometry(4.24, 0.02, 0.06)),
      traceMat,
    );
    topTrace.position.set(0, 0.1, -0.85);
    boardRig.add(topTrace);

    const bottomTrace = new THREE.Mesh(
      trackDisp(new THREE.BoxGeometry(4.24, 0.02, 0.06)),
      traceMat,
    );
    bottomTrace.position.set(0, 0.1, 0.85);
    boardRig.add(bottomTrace);

    const leftTrace = new THREE.Mesh(
      trackDisp(new THREE.BoxGeometry(0.06, 0.02, 1.76)),
      traceMat,
    );
    leftTrace.position.set(-2.1, 0.1, 0);
    boardRig.add(leftTrace);

    const rightTrace = new THREE.Mesh(
      trackDisp(new THREE.BoxGeometry(0.06, 0.02, 1.76)),
      traceMat,
    );
    rightTrace.position.set(2.1, 0.1, 0);
    boardRig.add(rightTrace);

    // Signal pulse beads along trace
    const pulseGeo = trackDisp(new THREE.SphereGeometry(0.075, 16, 16));
    const pulseMat = trackDisp(
      new THREE.MeshStandardMaterial({
        color: 0x16a34a,
        emissive: 0x16a34a,
        emissiveIntensity: 0.9,
        roughness: 0.2,
      }),
    );
    const pulseNames: string[] = [];
    for (let i = 0; i < 4; i++) {
      const name = `Pulse${i}`;
      pulseNames.push(name);
      const pulse = new THREE.Mesh(pulseGeo, pulseMat);
      pulse.name = name;
      pulse.position.set(-2.1, 0.14, 0);
      boardRig.add(pulse);
    }

    // Shared materials
    const inkMat = trackDisp(
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.45, metalness: 0.1 }),
    );
    const slateMat = trackDisp(
      new THREE.MeshStandardMaterial({ color: 0x52525b, roughness: 0.4, metalness: 0.25 }),
    );
    const metalMat = trackDisp(
      new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.25, metalness: 0.85 }),
    );
    const ceramicMat = trackDisp(
      new THREE.MeshStandardMaterial({ color: 0xf4f4f5, roughness: 0.5, metalness: 0.05 }),
    );

    // 1. PowerModule (left)
    const powerWrap = new THREE.Group();
    powerWrap.position.set(-1.95, 0.09, 0.02);
    boardRig.add(powerWrap);
    const powerGroup = new THREE.Group();
    powerGroup.name = "PowerModule";
    powerWrap.add(powerGroup);

    const batteryBody = new THREE.Mesh(
      trackDisp(new THREE.BoxGeometry(0.68, 0.52, 0.96)),
      inkMat,
    );
    batteryBody.position.y = 0.26;
    batteryBody.castShadow = true;
    powerGroup.add(batteryBody);

    const capTop = new THREE.Mesh(
      trackDisp(new THREE.BoxGeometry(0.7, 0.08, 0.98)),
      metalMat,
    );
    capTop.position.y = 0.54;
    powerGroup.add(capTop);

    const postPos = new THREE.Mesh(
      trackDisp(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 16)),
      trackDisp(new THREE.MeshStandardMaterial({ color: 0xb42318, roughness: 0.35 })),
    );
    postPos.position.set(0.16, 0.62, -0.26);
    powerGroup.add(postPos);

    const postNeg = new THREE.Mesh(
      trackDisp(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 16)),
      inkMat,
    );
    postNeg.position.set(0.16, 0.62, 0.26);
    powerGroup.add(postNeg);

    // 2. BasicModule (Resistor + Capacitor at back-left/center)
    const basicWrap = new THREE.Group();
    basicWrap.position.set(-0.55, 0.09, -0.58);
    boardRig.add(basicWrap);
    const basicGroup = new THREE.Group();
    basicGroup.name = "BasicModule";
    basicWrap.add(basicGroup);

    const resBody = new THREE.Mesh(
      trackDisp(new THREE.CylinderGeometry(0.14, 0.14, 0.72, 20)),
      trackDisp(new THREE.MeshStandardMaterial({ color: 0xe7d6b9, roughness: 0.5 })),
    );
    resBody.rotation.z = Math.PI / 2;
    resBody.position.set(-0.15, 0.24, -0.24);
    resBody.castShadow = true;
    basicGroup.add(resBody);

    const bandColors = [0x92400e, 0x166534, 0xb45309];
    bandColors.forEach((col, i) => {
      const band = new THREE.Mesh(
        trackDisp(new THREE.CylinderGeometry(0.146, 0.146, 0.06, 20)),
        trackDisp(new THREE.MeshStandardMaterial({ color: col, roughness: 0.4 })),
      );
      band.rotation.z = Math.PI / 2;
      band.position.set(-0.32 + i * 0.16, 0.24, -0.24);
      basicGroup.add(band);
    });

    const capCan = new THREE.Mesh(
      trackDisp(new THREE.CylinderGeometry(0.22, 0.22, 0.56, 24)),
      slateMat,
    );
    capCan.position.set(0.45, 0.28, 0.16);
    capCan.castShadow = true;
    basicGroup.add(capCan);

    const capCrown = new THREE.Mesh(
      trackDisp(new THREE.CylinderGeometry(0.21, 0.21, 0.04, 24)),
      metalMat,
    );
    capCrown.position.set(0.45, 0.57, 0.16);
    basicGroup.add(capCrown);

    // 3. InputModule (Tactile Push Switch at front-center)
    const inputWrap = new THREE.Group();
    inputWrap.position.set(-0.2, 0.09, 0.72);
    boardRig.add(inputWrap);
    const inputGroup = new THREE.Group();
    inputGroup.name = "InputModule";
    inputWrap.add(inputGroup);

    const switchBase = new THREE.Mesh(
      trackDisp(new THREE.BoxGeometry(0.62, 0.18, 0.62)),
      ceramicMat,
    );
    switchBase.position.y = 0.09;
    switchBase.castShadow = true;
    inputGroup.add(switchBase);

    const switchCap = new THREE.Mesh(
      trackDisp(new THREE.CylinderGeometry(0.18, 0.18, 0.14, 24)),
      inkMat,
    );
    switchCap.name = "SwitchCap";
    switchCap.position.y = 0.22;
    switchCap.castShadow = true;
    inputGroup.add(switchCap);

    // 4. OutputModule (LED Dome + DC Motor with spinning rotor on right)
    const outputWrap = new THREE.Group();
    outputWrap.position.set(1.75, 0.09, -0.1);
    boardRig.add(outputWrap);
    const outputGroup = new THREE.Group();
    outputGroup.name = "OutputModule";
    outputWrap.add(outputGroup);

    const ledBase = new THREE.Mesh(
      trackDisp(new THREE.CylinderGeometry(0.2, 0.22, 0.14, 24)),
      ceramicMat,
    );
    ledBase.position.set(-0.15, 0.07, -0.52);
    outputGroup.add(ledBase);

    const ledDomeMat = trackDisp(
      new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        emissive: 0x16a34a,
        emissiveIntensity: 0.7,
        roughness: 0.2,
        transparent: true,
        opacity: 0.92,
      }),
    );
    const ledDome = new THREE.Mesh(
      trackDisp(new THREE.SphereGeometry(0.18, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.6)),
      ledDomeMat,
    );
    ledDome.name = "LedDome";
    ledDome.position.set(-0.15, 0.24, -0.52);
    outputGroup.add(ledDome);

    const motorBody = new THREE.Mesh(
      trackDisp(new THREE.CylinderGeometry(0.32, 0.32, 0.78, 24)),
      metalMat,
    );
    motorBody.rotation.z = Math.PI / 2;
    motorBody.position.set(0.05, 0.34, 0.32);
    motorBody.castShadow = true;
    outputGroup.add(motorBody);

    const motorEndCap = new THREE.Mesh(
      trackDisp(new THREE.CylinderGeometry(0.325, 0.325, 0.12, 24)),
      inkMat,
    );
    motorEndCap.rotation.z = Math.PI / 2;
    motorEndCap.position.set(-0.32, 0.34, 0.32);
    outputGroup.add(motorEndCap);

    const motorRotor = new THREE.Group();
    motorRotor.name = "MotorRotor";
    motorRotor.position.set(0.54, 0.34, 0.32);
    outputGroup.add(motorRotor);

    const shaft = new THREE.Mesh(
      trackDisp(new THREE.CylinderGeometry(0.045, 0.045, 0.28, 12)),
      slateMat,
    );
    shaft.rotation.z = Math.PI / 2;
    motorRotor.add(shaft);

    const bladeA = new THREE.Mesh(
      trackDisp(new THREE.BoxGeometry(0.04, 0.56, 0.11)),
      inkMat,
    );
    bladeA.position.x = 0.1;
    motorRotor.add(bladeA);

    const bladeB = new THREE.Mesh(
      trackDisp(new THREE.BoxGeometry(0.04, 0.11, 0.56)),
      inkMat,
    );
    bladeB.position.x = 0.1;
    motorRotor.add(bladeB);

    // 5. InstrumentModule (Compact Multimeter / Gauge at back-center-right)
    const instWrap = new THREE.Group();
    instWrap.position.set(0.85, 0.09, -0.78);
    boardRig.add(instWrap);
    const instGroup = new THREE.Group();
    instGroup.name = "InstrumentModule";
    instWrap.add(instGroup);

    const meterCase = new THREE.Mesh(
      trackDisp(new THREE.BoxGeometry(0.76, 0.56, 0.32)),
      inkMat,
    );
    meterCase.position.y = 0.28;
    meterCase.castShadow = true;
    instGroup.add(meterCase);

    const meterFace = new THREE.Mesh(
      trackDisp(new THREE.PlaneGeometry(0.6, 0.38)),
      ceramicMat,
    );
    meterFace.position.set(0, 0.3, 0.165);
    instGroup.add(meterFace);

    const gaugeNeedle = new THREE.Group();
    gaugeNeedle.name = "GaugeNeedle";
    gaugeNeedle.position.set(0, 0.18, 0.175);
    instGroup.add(gaugeNeedle);

    const needleBar = new THREE.Mesh(
      trackDisp(new THREE.BoxGeometry(0.025, 0.22, 0.01)),
      inkMat,
    );
    needleBar.position.y = 0.11;
    gaugeNeedle.add(needleBar);

    // AnimationMixer + Clips + Actions
    const mixer = new THREE.AnimationMixer(boardRig);
    mixerRef.current = mixer;

    const pulseClip = buildTracePathClip("tracePulse", pulseNames, 3.6);
    const pulseAction = mixer.clipAction(pulseClip);
    pulseAction.loop = THREE.LoopRepeat;
    pulseAction.play();
    pulseActionRef.current = pulseAction;

    const motorClip = buildMotorSpinClip();
    const motorAction = mixer.clipAction(motorClip);
    motorAction.loop = THREE.LoopRepeat;
    motorAction.play();
    motorActionRef.current = motorAction;

    const focusClips = buildFocusClips();
    const focusActions = {} as Record<ThreeCircuitFocus, THREE.AnimationAction>;
    (Object.keys(focusClips) as ThreeCircuitFocus[]).forEach((key) => {
      const act = mixer.clipAction(focusClips[key]);
      act.loop = key === "idle" ? THREE.LoopRepeat : THREE.LoopPingPong;
      act.setEffectiveWeight(key === "idle" ? 1 : 0);
      act.play();
      focusActions[key] = act;
    });
    focusActionsRef.current = focusActions;
    activeFocusActionRef.current = focusActions.idle;

    // Smooth pointer tilt + scroll orbit state
    const pointerOffset = new THREE.Vector2(0, 0);
    const targetRot = new THREE.Vector3(0.04, 0, 0);
    const currentRot = new THREE.Vector3(0.04, 0, 0);
    const rotVel = new THREE.Vector3(0, 0, 0);
    const canHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

    const handlePointerMove = (e: PointerEvent) => {
      if (!canHover || prefersReducedMotion) return;
      const rect = container.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
      pointerOffset.set(ny * 0.06, nx * 0.1);
    };

    const handlePointerLeave = () => {
      pointerOffset.set(0, 0);
    };

    container.addEventListener("pointermove", handlePointerMove);
    container.addEventListener("pointerleave", handlePointerLeave);

    const clock = new THREE.Clock();
    let rafId = 0;
    let isVisible = true;

    const renderFrame = () => {
      renderer.render(scene, camera);
    };
    renderOnceRef.current = renderFrame;

    const animate = () => {
      if (!isVisible) return;
      const delta = Math.min(clock.getDelta(), 0.05);
      mixer.update(delta);

      const sp = scrollProgressRef.current?.get() ?? 0.5;
      const scrollYaw = (sp - 0.5) * 0.42;
      const scrollPitch = Math.sin(sp * Math.PI) * -0.05;
      targetRot.set(
        0.04 + scrollPitch + pointerOffset.x,
        scrollYaw + pointerOffset.y,
        0,
      );

      currentRot.copy(smoothDamp(currentRot, targetRot, rotVel, 0.22, delta));
      boardRig.rotation.x = currentRot.x;
      boardRig.rotation.y = currentRot.y;

      renderFrame();
      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(animate);
      }
    };

    const io = new IntersectionObserver(
      ([entry]) => {
        const nextVisible = Boolean(entry?.isIntersecting);
        if (nextVisible === isVisible) return;
        isVisible = nextVisible;
        if (isVisible) {
          clock.getDelta();
          if (prefersReducedMotion) {
            mixer.update(0.016);
            renderFrame();
          } else {
            rafId = window.requestAnimationFrame(animate);
          }
        } else {
          window.cancelAnimationFrame(rafId);
        }
      },
      { threshold: 0.05 },
    );
    io.observe(container);

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(200, Math.floor(entry.contentRect.width));
      const h = Math.max(180, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderFrame();
    });
    ro.observe(container);

    if (prefersReducedMotion) {
      mixer.update(0.5);
      renderFrame();
    } else {
      rafId = window.requestAnimationFrame(animate);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      io.disconnect();
      ro.disconnect();
      container.removeEventListener("pointermove", handlePointerMove);
      container.removeEventListener("pointerleave", handlePointerLeave);
      mixer.stopAllAction();
      for (const item of disposables) {
        item.dispose();
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      mixerRef.current = null;
      focusActionsRef.current = null;
      activeFocusActionRef.current = null;
      renderOnceRef.current = null;
    };
  }, [prefersReducedMotion]);

  // Crossfade Three.js AnimationActions smoothly when focusMode changes
  useEffect(() => {
    const actions = focusActionsRef.current;
    const prevAction = activeFocusActionRef.current;
    const nextAction = actions?.[focusMode];
    if (!actions || !nextAction || prevAction === nextAction) return;

    nextAction.reset();
    nextAction.setEffectiveWeight(1);
    nextAction.play();
    if (prevAction) {
      prevAction.crossFadeTo(nextAction, prefersReducedMotion ? 0.01 : 0.35, true);
    }
    activeFocusActionRef.current = nextAction;

    if (motorActionRef.current && pulseActionRef.current) {
      const highSpeed = focusMode === "output" || focusMode === "live";
      motorActionRef.current.timeScale = highSpeed ? 2.1 : focusMode === "alert" ? 0.5 : 1;
      pulseActionRef.current.timeScale = highSpeed ? 1.6 : focusMode === "power" ? 1.4 : 1;
    }

    if (prefersReducedMotion && mixerRef.current && renderOnceRef.current) {
      mixerRef.current.update(0.6);
      renderOnceRef.current();
    }
  }, [focusMode, prefersReducedMotion]);

  return (
    <div className={styles.threeStageShell}>
      <div className={styles.threeStageHeader}>
        <span className={styles.eyebrowLabel}>Interactive 3D circuit</span>
        <span className={styles.threeStageStatus}>{focusLabel}</span>
      </div>

      <div
        ref={containerRef}
        className={styles.threeStageCanvasWrap}
        aria-label="Interactive 3D circuit board preview"
      />
    </div>
  );
}
