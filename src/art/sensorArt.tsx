import type React from 'react';
import { getDeviceProp } from '../registry/deviceLoader';
import { playSfx } from '../utils/sfx';
import { clamp } from './RotaryDial';
import { makeSvgUid, type DeviceArtContext, type RenderedDeviceArt } from './deviceArt';

const joystickReturnFrames = new Map<string, number>();

export function renderSensorArt(ctx: DeviceArtContext): RenderedDeviceArt {
  if (ctx.device.id === 'ultrasonic-distance-sensor') {
    return {
      bounds: { minX: -23.75, minY: -8, maxX: 23.75, maxY: 18 },
      element: (
        <g transform="translate(0 3) scale(0.25)">
          <image href="/art/ultrasonic.svg" x="-95" y="-45" width="190" height="110" preserveAspectRatio="none" pointerEvents="none" />
        </g>
      ),
    };
  }

  if (ctx.device.id === 'tilt-sensor') return renderTilt(ctx);

  if (ctx.device.id === 'soil-moisture-sensor') {
    return {
      bounds: { minX: -92, minY: -30, maxX: 92, maxY: 454 },
      selectionOutline: <g />,
      element: (
        <g transform="scale(2)">
          <image href="/art/soil-moisture-probe.svg" x="-46" y="-15" width="92" height="242" preserveAspectRatio="none" pointerEvents="none" />
        </g>
      ),
    };
  }

  if (ctx.device.id === 'gas-sensor-module') {
    const gasActive = Boolean(getDeviceProp(ctx.device, ctx.part, 'active', false));
    return {
      // Scale the supplied SVG and lift its pin row so the four rendered tips
      // land exactly on the circuit's four wiring anchors at y=22.
      bounds: { minX: -52, minY: -115, maxX: 52, maxY: 24 },
      selectionOutline: <g />,
      element: (
        <g>
          {gasActive && <image href="/art/smoke-cloud.svg" x="-52" y="-115" width="104" height="94" preserveAspectRatio="none" pointerEvents="none" />}
          <g transform="translate(0 -15) scale(0.4)">
            <image href="/art/gas-module.svg" x="-45" y="-64" width="90" height="160" preserveAspectRatio="none" />
          </g>
          <circle
            cx="0"
            cy="-21.4"
            r="8.8"
            fill="transparent"
            style={{ cursor: 'pointer', outline: 'none' }}
            onMouseDown={(event) => event.stopPropagation()}
            onClick={(event) => { event.stopPropagation(); ctx.onInteractiveAction?.('toggleProp', 'active'); }}
          />
          {gasActive && <circle cx="0" cy="-21.4" r="8.8" fill="none" stroke="#dc2626" strokeWidth="0.3" pointerEvents="none" />}
        </g>
      ),
    };
  }

  if (ctx.device.id === 'mq2-gas-sensor') {
    return {
      bounds: { minX: -21, minY: -24, maxX: 21, maxY: 24 },
      element: (
        <g transform="scale(0.5)">
          <image
            href="/art/mq2-gas-sensor.svg"
            x="-42"
            y="-48"
            width="84"
            height="96"
            preserveAspectRatio="none"
            pointerEvents="none"
          />
        </g>
      ),
    };
  }

  if (ctx.device.id === 'flex-sensor') return renderFlex(ctx);

  if (ctx.device.id === 'joystick-module') return renderJoystick(ctx);

  if (ctx.device.id === 'sound-sensor-module') return renderSound(ctx);

  if (ctx.device.id === 'piezo-buzzer') {
    const interactive = Boolean(ctx.onInteractiveAction);
    const voltage = Math.abs((ctx.simOutput?.pinVoltages.plus ?? 0) - (ctx.simOutput?.pinVoltages.minus ?? 0));
    return {
      bounds: { minX: -19, minY: -39, maxX: 19, maxY: 2 },
      element: (
        <g transform="scale(0.4)">
          <line x1="-25" y1="-17" x2="-25" y2="0" stroke="#9a9a9a" strokeWidth="1.7" strokeLinecap="round" />
          <line x1="25" y1="-17" x2="25" y2="0" stroke="#9a9a9a" strokeWidth="1.7" strokeLinecap="round" />
          <circle cx="0" cy="-50" r="42.5" fill="#333333" />
          <circle cx="0" cy="-50" r="7.3" fill={voltage > 1 ? '#d2c17f' : '#b0a67a'} />
          <circle cx="-25" cy="-28" r="5" fill="none" stroke="#6e6e6e" strokeWidth="0.6" />
          <path d="M-28-28H-22M-25-31V-25" stroke="#f2f2f2" strokeWidth="0.9" fill="none" />
          <circle cx="25" cy="-28" r="5" fill="none" stroke="#6e6e6e" strokeWidth="0.6" />
          <path d="M22-28H28" stroke="#f2f2f2" strokeWidth="0.9" fill="none" />
          {voltage > 1 && <path d="M44-55q8 5 0 10M48-63q14 13 0 26" fill="none" stroke="#d9a33d" strokeWidth="2" strokeLinecap="round" />}
          <rect x="-45" y="-100" width="90" height="104" fill="transparent" role={interactive ? 'img' : undefined}
            aria-label={interactive ? `Piezo buzzer ${voltage > 1 ? 'powered' : 'off'}` : undefined} />
        </g>
      ),
    };
  }

  if (ctx.device.id === 'tmp36') {
    return renderTmp36Art(ctx);
  }

  if (ctx.device.id === 'photoresistor') return renderPhotoresistor(ctx);

  if (ctx.device.id === 'ldr-module') return renderLdr(ctx);

  if (ctx.device.id === 'ldr-digital-module') return renderDigitalLdr(ctx);

  if (ctx.device.id === 'pir-motion-sensor') {
    return renderPirSensorArt(ctx);
  }

  const detected = Boolean(getDeviceProp(ctx.device, ctx.part, 'obstacleDetected', false));
  const interactive = Boolean(ctx.onInteractiveAction);
  return {
    bounds: { minX: -15, minY: -21, maxX: 15, maxY: 22 },
    element: (
      <g transform="translate(0 20)">
        <g fill="none" stroke="#A9B1B9" strokeWidth="2" strokeLinecap="round">
          <path d="M9.99 0V-2.86C9.99-5 6.5-5.01 6.5-7V-10" />
          <path d="M-10.01 0V-2.86C-10.01-5-6.5-5.03-6.5-7.02V-10" />
          <path d="M0 0V-10" />
        </g>
        <polygon fill="#2B2F36" stroke="#000000" strokeWidth=".5" points="-11.73,-34.03 -11.73,-11.03 -10.9,-8.86 10.9,-8.86 11.73,-11.03 11.73,-34.03 9.9,-37.88 -9.9,-37.88" />
        <path d="M-10.5-35H10.5" stroke="#66666F" strokeWidth=".6" />
        <circle cy="-22" r="8.5" fill={detected ? '#717b88' : '#454B55'} stroke="#08080A" strokeWidth=".7" />
        <circle cy="-22" r="4.2" fill={detected ? '#c8d4df' : '#363b44'} opacity=".7" />
        <circle
          cy="-22" r="9" fill="transparent" role={interactive ? 'switch' : undefined}
          tabIndex={interactive ? 0 : undefined} aria-label={interactive ? 'IR obstacle detected' : undefined}
          aria-checked={interactive ? detected : undefined}
          style={{ cursor: interactive ? 'pointer' : 'default' }}
          onMouseDown={(event) => interactive && event.stopPropagation()}
          onClick={(event) => {
            if (!interactive || !ctx.onInteractiveAction) return;
            event.stopPropagation(); playSfx('pushButton');
            ctx.onInteractiveAction('toggleProp', 'obstacleDetected');
          }}
          onKeyDown={(event) => {
            if (!interactive || !ctx.onInteractiveAction || !['Enter', ' '].includes(event.key)) return;
            event.preventDefault(); event.stopPropagation(); playSfx('pushButton');
            ctx.onInteractiveAction('toggleProp', 'obstacleDetected');
          }}
        >
          {interactive && <title>Click to toggle obstacle detection</title>}
        </circle>
        <text y="-10.5" fill="#C9CDD3" fontFamily="sans-serif" fontSize="2.8" textAnchor="middle">IR RX</text>
      </g>
    ),
  };
}

function renderPirSensorArt(ctx: DeviceArtContext): RenderedDeviceArt {
  const uid = makeSvgUid(ctx);
  const domeGradient = `pir-dome-${uid}`;
  const boardGradient = `pir-board-${uid}`;
  const pinGradient = `pir-pin-${uid}`;
  const motionDetected = Boolean(getDeviceProp(ctx.device, ctx.part, 'motionDetected', false));
  const interactive = Boolean(ctx.onInteractiveAction);

  return {
    bounds: { minX: -71, minY: -100, maxX: 71, maxY: 22 },
    element: (
      <g transform="translate(0 -50)">
        <defs>
          <radialGradient id={domeGradient} cx="0.38" cy="0.32" r="0.75">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#c5ced6" />
          </radialGradient>
          <linearGradient id={boardGradient} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#258f65" />
            <stop offset="1" stopColor="#135a40" />
          </linearGradient>
          <linearGradient id={pinGradient} x1="0" x2="1">
            <stop offset="0" stopColor="#777f86" />
            <stop offset="0.45" stopColor="#f4f6f8" />
            <stop offset="1" stopColor="#6b737a" />
          </linearGradient>
        </defs>

        {/* Green PIR board with open mounting holes and simple copper traces. */}
        <path
          fill={`url(#${boardGradient})`}
          stroke="#12503a"
          fillRule="evenodd"
          d="M-66 -49H66a4 4 0 0 1 4 4V45a4 4 0 0 1-4 4H-66a4 4 0 0 1-4-4V-45a4 4 0 0 1 4-4ZM63.4 0a4.4 4.4 0 0 0-8.8 0a4.4 4.4 0 0 0 8.8 0ZM-54.6 0a4.4 4.4 0 0 0-8.8 0a4.4 4.4 0 0 0 8.8 0Z"
        />
        <path d="M-10 47V44L-48 30V16M10 47V44L48 30V16M-48 -16V-34L-55 -41M48 -16V-34L55 -41" fill="none" stroke="#3fa97c" strokeWidth="1.2" />
        <g fill="#d9dee2" stroke="#8c949b" strokeWidth="0.8">
          <circle cx="-48" cy="16" r="2" /><circle cx="48" cy="16" r="2" />
          <circle cx="-55" cy="-41" r="2" /><circle cx="55" cy="-41" r="2" />
        </g>
        <g fill="none" stroke="#d9b45b" strokeWidth="1.5">
          <circle cx="-59" r="5.4" /><circle cx="59" r="5.4" />
        </g>

        {/* Fresnel lens housing and segmented white dome. */}
        <rect x="-40" y="-39" width="84" height="84" rx="6" fill="#000000" opacity="0.25" />
        <rect x="-42" y="-42" width="84" height="84" rx="6" fill="#e4e8ec" stroke="#8a94a0" />
        <circle cx="2" cy="3" r="38" fill="#000000" opacity="0.18" />
        <circle r="38" fill={`url(#${domeGradient})`} stroke="#8a94a0" />
        <g fill="none" stroke="#b5bfc9" strokeWidth="0.9">
          <path d="M0 -25L21.7 -12.5V12.5L0 25L-21.7 12.5V-12.5ZM0 -11L9.5 -5.5V5.5L0 11L-9.5 5.5V-5.5Z" />
          <path d="M0 -38V-25M32.9 -19L21.7 -12.5M32.9 19L21.7 12.5M0 38V25M-32.9 19L-21.7 12.5M-32.9 -19L-21.7 -12.5M0 -25V-11M21.7 12.5L9.5 5.5M-21.7 12.5L-9.5 5.5" />
        </g>
        <g fill="none" stroke="#b5bfc9" strokeWidth="0.5">
          <circle r="32" /><circle r="18" />
          <path d="M10.6 2.8L36.7 9.8M7.8 7.8L26.9 26.9M2.8 10.6L9.8 36.7M-2.8 10.6L-9.8 36.7M-7.8 7.8L-26.9 26.9M-10.6 2.8L-36.7 9.8M-10.6 -2.8L-36.7 -9.8M-7.8 -7.8L-26.9 -26.9M-2.8 -10.6L-9.8 -36.7M2.8 -10.6L9.8 -36.7M7.8 -7.8L26.9 -26.9M10.6 -2.8L36.7 -9.8" />
        </g>
        <ellipse cx="-13" cy="-18" rx="12" ry="6" transform="rotate(-38 -13 -18)" fill="#ffffff" opacity="0.8" />
        <circle
          r="38" fill="transparent" role={interactive ? 'switch' : undefined}
          tabIndex={interactive ? 0 : undefined} aria-label={interactive ? 'PIR motion detected' : undefined}
          aria-checked={interactive ? motionDetected : undefined}
          style={{ cursor: interactive ? 'pointer' : 'default' }}
          onMouseDown={(event) => interactive && event.stopPropagation()}
          onClick={(event) => {
            if (!interactive || !ctx.onInteractiveAction) return;
            event.stopPropagation(); playSfx('pushButton');
            ctx.onInteractiveAction('toggleProp', 'motionDetected');
          }}
          onKeyDown={(event) => {
            if (!interactive || !ctx.onInteractiveAction || !['Enter', ' '].includes(event.key)) return;
            event.preventDefault(); event.stopPropagation(); playSfx('pushButton');
            ctx.onInteractiveAction('toggleProp', 'motionDetected');
          }}
        >
          {interactive && <title>Click to toggle motion detection</title>}
        </circle>
        <text x="-52" y="-38" fill="#ffffff" fontFamily="sans-serif" fontSize="7" textAnchor="middle">PIR</text>

        {/* Board controls and small components. */}
        <g fontFamily="sans-serif" fontSize="4" fill="#ffffff" textAnchor="middle">
          <circle cx="-56" cy="-30" r="6" fill="#c7cdd3" stroke="#6b737a" />
          <path d="M-60 -34a6 6 0 0 1 8 0z" fill="#2f3a4a" />
          <circle cx="56" cy="-30" r="6" fill="#c7cdd3" stroke="#6b737a" />
          <path d="M52 -34a6 6 0 0 1 8 0z" fill="#2f3a4a" />
          <text x="-56" y="-19">C1</text>
          <circle cx="-56" cy="26" r="6" fill="#c7cdd3" stroke="#6b737a" />
          <path d="M-60 22a6 6 0 0 1 8 0z" fill="#2f3a4a" />
          <circle cx="56" cy="26" r="6" fill="#c7cdd3" stroke="#6b737a" />
          <path d="M52 22a6 6 0 0 1 8 0z" fill="#2f3a4a" />
          <text x="-56" y="37">C2</text>
          <rect x="52" y="-16.5" width="8" height="5" fill="#222831" />
          <path d="M50 -14h2M60 -14h2" stroke="#d9dee2" strokeWidth="3" />
          <text x="56" y="-18.5">R1</text>
          <rect x="-60" y="-16.5" width="8" height="5" fill="#b98a5a" />
          <path d="M-62 -14h2M-52 -14h2" stroke="#d9dee2" strokeWidth="3" />
          <rect x="52" y="10.5" width="8" height="5" fill="#222831" />
          <path d="M50 13h2M60 13h2" stroke="#d9dee2" strokeWidth="3" />
          <text x="56" y="8.5">R2</text>
          <rect x="-60" y="10.5" width="8" height="5" fill="#b98a5a" />
          <path d="M-62 13h2M-52 13h2" stroke="#d9dee2" strokeWidth="3" />
        </g>

        {/* Three-header pins align with this device's VCC, signal, and ground pins. */}
        <rect x="-11.6" y="49" width="3.2" height="22" rx="1.2" fill={`url(#${pinGradient})`} />
        <rect x="-1.6" y="49" width="3.2" height="22" rx="1.2" fill={`url(#${pinGradient})`} />
        <rect x="8.4" y="49" width="3.2" height="22" rx="1.2" fill={`url(#${pinGradient})`} />
        <rect x="-16" y="47" width="32" height="8" rx="1" fill="#222831" />
        <g fill="#ffffff" fontFamily="sans-serif" fontSize="5" textAnchor="middle">
          <text x="-10" y="46">+</text><text y="46">S</text><text x="10" y="46">−</text>
        </g>
      </g>
    ),
  };
}

function renderTmp36Art(ctx: DeviceArtContext): RenderedDeviceArt {
  const temperature = Number(getDeviceProp(ctx.device, ctx.part, 'temperatureC', 25));
  const interactive = Boolean(ctx.onInteractiveAction);
  const setTemperature = (next: number, record = true) => {
    if (!ctx.onInteractiveAction) return;
    playSfx('knob');
    ctx.onInteractiveAction('setProp', { key: 'temperatureC', value: next, record });
  };
  const clampedTemperature = clamp(temperature, -40, 125);
  const arcCenterY = -24;
  const arcRadius = 29;
  const temperaturePosition = (value: number) => {
    const angle = Math.PI + ((clamp(value, -40, 125) + 40) / 165) * Math.PI;
    return {
      x: Math.cos(angle) * arcRadius,
      y: arcCenterY + Math.sin(angle) * arcRadius,
    };
  };
  const marker = temperaturePosition(clampedTemperature);
  const changeFromPointer = (event: PointerEvent, svg: SVGSVGElement, screenToTrack: DOMMatrix) => {
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const local = point.matrixTransform(screenToTrack);
    const dx = local.x;
    const dy = local.y - arcCenterY;
    if (dy >= 0) {
      ctx.onInteractiveAction?.('setProp', {
        key: 'temperatureC',
        value: dx >= 0 ? 125 : -40,
        record: false,
      });
      return;
    }
    let angle = Math.atan2(dy, dx);
    if (angle < 0) angle += Math.PI * 2;
    const progress = clamp((angle - Math.PI) / Math.PI, 0, 1);
    const next = Math.round(-40 + progress * 165);
    ctx.onInteractiveAction?.('setProp', {
      key: 'temperatureC',
      value: next,
      record: false,
    });
  };
  const startSliderDrag = (event: React.PointerEvent<SVGGElement>) => {
    if (!interactive) return;
    event.preventDefault();
    event.stopPropagation();
    const track = event.currentTarget;
    const svg = track.ownerSVGElement;
    const screenMatrix = track.getScreenCTM();
    if (!svg || !screenMatrix) return;
    const screenToTrack = screenMatrix.inverse();
    const pointerId = event.pointerId;
    playSfx('knob');
    const onMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      changeFromPointer(moveEvent, svg, screenToTrack);
    };
    const onUp = (upEvent: PointerEvent) => {
      if (upEvent.pointerId !== pointerId) return;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    changeFromPointer(event.nativeEvent, svg, screenToTrack);
  };
  const changeBy = (delta: number) => setTemperature(clamp(clampedTemperature + delta, -40, 125));
  return {
    bounds: { minX: -48, minY: -57, maxX: 48, maxY: 22 },
    element: (
      <g>
        {interactive && (
          <g
            role="slider"
            aria-label="TMP36 temperature control"
            aria-valuemin={-40}
            aria-valuemax={125}
            aria-valuenow={clampedTemperature}
            aria-valuetext={`${clampedTemperature} degrees Celsius`}
            tabIndex={0}
            onPointerDown={startSliderDrag}
            onMouseDown={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
                event.preventDefault(); event.stopPropagation(); changeBy(-1);
              } else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
                event.preventDefault(); event.stopPropagation(); changeBy(1);
              }
            }}
            style={{ cursor: 'ew-resize', touchAction: 'none' }}
          >
            <path
              d={`M-${arcRadius} ${arcCenterY} A${arcRadius} ${arcRadius} 0 0 1 ${arcRadius} ${arcCenterY}`}
              fill="none"
              stroke="#35383c"
              strokeWidth={1.8}
              strokeLinecap="round"
            />
            {Array.from({ length: 9 }, (_, index) => {
              const angle = Math.PI + (index / 8) * Math.PI;
              const outerX = Math.cos(angle) * arcRadius;
              const outerY = arcCenterY + Math.sin(angle) * arcRadius;
              const innerX = Math.cos(angle) * (arcRadius - (index % 2 === 0 ? 3.5 : 2));
              const innerY = arcCenterY + Math.sin(angle) * (arcRadius - (index % 2 === 0 ? 3.5 : 2));
              return (
                <line
                  key={`tmp36-tick-${index}`}
                  x1={outerX}
                  y1={outerY}
                  x2={innerX}
                  y2={innerY}
                  stroke="#646a70"
                  strokeWidth={index % 2 === 0 ? 0.8 : 0.55}
                  strokeLinecap="round"
                />
              );
            })}
            <text x={-arcRadius} y={arcCenterY + 7} textAnchor="middle" fontSize={3.1} fill="#62686e" fontFamily="sans-serif">−40°</text>
            <text x={arcRadius} y={arcCenterY + 7} textAnchor="middle" fontSize={3.1} fill="#62686e" fontFamily="sans-serif">125°</text>
            <circle cx={marker.x} cy={marker.y} r={7.5} fill="transparent" />
            <rect x={marker.x - 7.5} y={marker.y - 3.7} width={15} height={7.4} rx={3.7} fill="#303236" stroke="#ffffff" strokeWidth={0.65} />
            <text x={marker.x} y={marker.y + 1.15} textAnchor="middle" fontSize={3.4} fontWeight={600} fill="#fff" fontFamily="sans-serif">{clampedTemperature}°C</text>
          </g>
        )}
        {/* Formed sensor leads use the same bent silver-wire style as the transistor. */}
        <path d="M -7 4.5 L -7 9.5 L -8 14.5 L -10 20" fill="none" stroke="#8f97a0" strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" />
        <line x1={0} y1={4.5} x2={0} y2={20} stroke="#8f97a0" strokeWidth={2.1} strokeLinecap="round" />
        <path d="M 7 4.5 L 7 9.5 L 8 14.5 L 10 20" fill="none" stroke="#8f97a0" strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" />

        {/* Same layered matte TO-92 epoxy body used by the NPN transistor artwork. */}
        <path d="M -15 -9 A 15 11 0 0 1 15 -9 L 15 5 L -15 5 Z" fill="#262a31" />
        <path d="M -14 -9.2 A 14 10.2 0 0 1 14 -9.2 L 14 -5.5 L -14 -5.5 Z" fill="#3a404a" />
        <rect x={-14.5} y={-5.5} width={29} height={10.5} fill="#2c3139" />
        <rect x={9} y={-5.5} width={5.5} height={10.5} fill="#1b1f25" />

        <text x={0} y={-5.8} textAnchor="middle" fontSize={5.2} fontWeight={600} fill="#c4cbd4" fontFamily="JetBrains Mono, monospace">TMP36</text>
        <text x={-7} y={3.4} textAnchor="middle" fontSize={4.2} fontWeight={600} fill="#8993a0" fontFamily="JetBrains Mono, monospace">+</text>
        <text x={0} y={3.4} textAnchor="middle" fontSize={4.2} fontWeight={600} fill="#8993a0" fontFamily="JetBrains Mono, monospace">V</text>
        <text x={7} y={3.4} textAnchor="middle" fontSize={4.2} fontWeight={600} fill="#8993a0" fontFamily="JetBrains Mono, monospace">−</text>
      </g>
    ),
  };
}

function renderTilt(ctx: DeviceArtContext): RenderedDeviceArt {
  const tiltAngle = ctx.part?.properties?.tiltAngle === undefined
    ? (Boolean(ctx.part?.properties?.tilted) ? 25 : 0)
    : clamp(Number(ctx.part.properties.tiltAngle), -90, 90);
  const interactive = Boolean(ctx.onInteractiveAction);
  const setTiltAngle = (value: number, record: boolean) =>
    ctx.onInteractiveAction?.('setProp', { key: 'tiltAngle', value, record });
  const beginTiltSliderDrag = (event: React.PointerEvent<SVGCircleElement>) => {
    if (!interactive || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startAngle = tiltAngle;
    let previousAngle = Math.round(tiltAngle);
    let recorded = false;
    let lastSoundAngle = previousAngle;
    const onMove = (moveEvent: PointerEvent) => {
      const nextAngle = clamp(Math.round(startAngle + (moveEvent.clientX - startX) * 9), -90, 90);
      if (nextAngle === previousAngle) return;
      setTiltAngle(nextAngle, !recorded);
      recorded = true;
      previousAngle = nextAngle;
      if (Math.abs(nextAngle - lastSoundAngle) >= 8) {
        playSfx('knob');
        lastSoundAngle = nextAngle;
      }
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };
  return {
    bounds: { minX: -24, minY: -10, maxX: 24, maxY: 23 },
    selectionOutline: <g />,
    element: (
      <g>
        {/* SW-200D style body with the two wire pins at their anchors. */}
        <path d="M-23 0H-16M16 0H23" fill="none" stroke="#92999c" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M-22.5-.35H-16.5M16.5-.35H22.5" fill="none" stroke="#d9dddc" strokeWidth=".4" strokeLinecap="round" />
        <rect x="-17" y="-5.5" width="34" height="11" rx="2" fill="#12b95b" stroke="#138e49" strokeWidth=".8" />
        <path d="M-17-3.8H-15.5V3.8H-17M17-3.8H15.5V3.8H17" fill="#087e3d" />
        <path d="M-15.2-4.4H15.2" stroke="#5de08c" strokeWidth=".45" strokeLinecap="round" opacity=".8" />
        <path d="M-9 3.6H9" fill="none" stroke="#078846" strokeWidth=".55" strokeLinecap="round" />
        <ellipse cx={(tiltAngle / 90) * 7} cy="3.6" rx="1.8" ry=".9" fill="#d3dadd" stroke="#829096" strokeWidth=".35" />
        <ellipse cx={(tiltAngle / 90) * 7 - .5} cy="3.25" rx=".45" ry=".2" fill="#fff" opacity=".85" />
        <text x="0" y="1.2" textAnchor="middle" fill="#f3fff7" fontSize="4.2" fontWeight="700" letterSpacing=".15" fontFamily="Arial, sans-serif">SW 200D</text>

        <text x="0" y="10.8" textAnchor="middle" fill="#56636a" fontSize="2" fontWeight="600" letterSpacing=".3" fontFamily="Arial, sans-serif">TILT</text>
        <rect x="-11" y="12.5" width="22" height="3" rx="1.5" fill="#d6dddf" stroke="#899499" strokeWidth=".55" />
        <path d="M-10 14H10" stroke="#879397" strokeWidth=".45" />
        <circle cx={tiltAngle / 9} cy="14" r="4" fill="transparent"
          style={{ cursor: interactive ? 'grab' : 'default', touchAction: 'none' }}
          role={interactive ? 'slider' : undefined} tabIndex={interactive ? 0 : undefined}
          aria-label={interactive ? 'Tilt angle' : undefined}
          aria-valuemin={interactive ? -90 : undefined} aria-valuemax={interactive ? 90 : undefined}
          aria-valuenow={interactive ? tiltAngle : undefined}
          onPointerDown={beginTiltSliderDrag}
          onKeyDown={(event) => {
            if (!interactive || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
            event.preventDefault();
            event.stopPropagation();
            const delta = event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -5 : 5;
            setTiltAngle(clamp(tiltAngle + delta, -90, 90), true);
            playSfx('knob');
          }} />
        <circle cx={tiltAngle / 9} cy="14" r="2.25" fill="#657176" stroke="#f1f3f2" strokeWidth=".65" pointerEvents="none" />
        <text x="0" y="21" textAnchor="middle" fill="#56636a" fontSize="2.2" fontFamily="Arial, sans-serif">{tiltAngle}°</text>
      </g>
    ),
  };
}

function renderFlex(ctx: DeviceArtContext): RenderedDeviceArt {
  const bend = clamp(Number(getDeviceProp(ctx.device, ctx.part, 'bend', 0)), 0, 100);
  const interactive = Boolean(ctx.onInteractiveAction);
  const length = 38;
  const angleRadians = (bend * Math.PI) / 180;
  // Bend the strip out of the canvas plane (Z), then project that depth
  // gently into X. The wired end stays fixed while the free end foreshortens.
  const centerAt = (t: number) => {
    const a = angleRadians * t;
    const yTravel = angleRadians < 0.0001
      ? length * t
      : (length / angleRadians) * Math.sin(a);
    const depth = angleRadians < 0.0001
      ? 0
      : (length / angleRadians) * (1 - Math.cos(a));
    return { x: depth * 0.22, y: 4 - yTravel, depth };
  };
  const normalAt = (t: number) => {
    const a = angleRadians * t;
    const tangentX = Math.sin(a) * 0.22;
    const tangentY = -Math.cos(a);
    const magnitude = Math.hypot(tangentX, tangentY) || 1;
    return { x: -tangentY / magnitude, y: tangentX / magnitude };
  };
  const sheetPath = (width: number, zOffset = 0) => {
    const edge = (t: number, side: number) => {
      const center = centerAt(t);
      const normal = normalAt(t);
      return [
        center.x + normal.x * side * width / 2 + center.depth * 0.06 + zOffset * 0.32,
        center.y + normal.y * side * width / 2 + center.depth * 0.025 + zOffset * 0.08,
      ] as const;
    };
    const points = [
      ...Array.from({ length: 17 }, (_, i) => edge(i / 16, -1)),
      ...Array.from({ length: 17 }, (_, i) => edge(1 - i / 16, 1)),
    ];
    return points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' ') + ' Z';
  };
  const tracePoints: Array<{ t: number; side: number }> = [];
  const traceRows = 18;
  for (let row = 0; row <= traceRows; row += 1) {
    const t = row / traceRows;
    const enteringSide = row % 2 === 0 ? -1 : 1;
    const leavingSide = -enteringSide;
    tracePoints.push({ t, side: enteringSide }, { t, side: leavingSide });
    if (row < traceRows) tracePoints.push({ t: (row + 1) / traceRows, side: leavingSide });
  }
  const resistiveTrace = tracePoints.map(({ t, side }, i) => {
    const center = centerAt(t);
    const normal = normalAt(t);
    return `${i ? 'L' : 'M'}${(center.x + normal.x * side * 2.35).toFixed(2)} ${(center.y + normal.y * side * 2.35).toFixed(2)}`;
  }).join(' ');

  const arc = { cx: 0, cy: -39, radius: 8 };
  const angle = (-180 + bend * 1.8) * Math.PI / 180;
  const knobX = arc.cx + Math.cos(angle) * arc.radius;
  const knobY = arc.cy + Math.sin(angle) * arc.radius;
  const startBendDrag = (event: React.PointerEvent<SVGPathElement>) => {
    if (!interactive || !ctx.onInteractiveAction) return;
    event.preventDefault();
    event.stopPropagation();
    const control = event.currentTarget;
    const svg = control.ownerSVGElement;
    const matrix = control.getScreenCTM();
    if (!svg || !matrix) return;
    const screenToControl = matrix.inverse();
    const pointerId = event.pointerId;
    let currentValue = bend;
    playSfx('knob');
    const updateFromPointer = (pointerEvent: PointerEvent) => {
      if (pointerEvent.pointerId !== pointerId) return;
      const point = svg.createSVGPoint();
      point.x = pointerEvent.clientX;
      point.y = pointerEvent.clientY;
      const local = point.matrixTransform(screenToControl);
      const degrees = clamp(Math.atan2(local.y - arc.cy, local.x - arc.cx) * 180 / Math.PI, -180, 0);
      currentValue = Math.round((degrees + 180) / 180 * 100);
      ctx.onInteractiveAction?.('setProp', { key: 'bend', value: currentValue, record: false });
    };
    const stopDrag = (pointerEvent: PointerEvent) => {
      if (pointerEvent.pointerId !== pointerId) return;
      window.removeEventListener('pointermove', updateFromPointer);
      window.removeEventListener('pointerup', stopDrag);
      window.removeEventListener('pointercancel', stopDrag);
      if (pointerEvent.type === 'pointerup') {
        ctx.onInteractiveAction?.('setProp', { key: 'bend', value: currentValue, record: true });
      }
    };
    window.addEventListener('pointermove', updateFromPointer);
    window.addEventListener('pointerup', stopDrag);
    window.addEventListener('pointercancel', stopDrag);
    updateFromPointer(event.nativeEvent);
  };

  return {
    bounds: { minX: -18, minY: -54, maxX: 25, maxY: 22 },
    element: (
      <g>
        <path d="M-8-39A8 8 0 0 1 8-39" fill="none" stroke="#7d858d" strokeWidth=".7" strokeLinecap="round" />
        <path d={`M-8-39A8 8 0 0 1 ${knobX} ${knobY}`} fill="none" stroke="#e1e5e8" strokeWidth=".7" strokeLinecap="round" />
        <text x="-12" y="-36.5" fill="#68727c" fontSize="2.2" textAnchor="middle">0°</text>
        <text x="12" y="-36.5" fill="#68727c" fontSize="2.2" textAnchor="middle">100°</text>
        <circle cx={knobX} cy={knobY} r="3.2" fill="#343a40" stroke="#f1f3f4" strokeWidth=".75" pointerEvents="none" />
        <text x={knobX} y={knobY + .7} fill="#fff" fontSize="1.7" fontWeight="700" textAnchor="middle" pointerEvents="none">{Math.round(bend)}°</text>
        <path d="M-8-39A8 8 0 0 1 8-39" fill="none" stroke="transparent" strokeWidth="5" role={interactive ? 'slider' : undefined}
          tabIndex={interactive ? 0 : undefined} aria-label={interactive ? 'Flex sensor bend' : undefined}
          aria-valuemin={interactive ? 0 : undefined} aria-valuemax={interactive ? 100 : undefined} aria-valuenow={interactive ? bend : undefined}
          style={{ cursor: interactive ? 'pointer' : 'default', touchAction: 'none' }} onPointerDown={startBendDrag}
          onMouseDown={(event) => interactive && event.stopPropagation()}
          onKeyDown={(event) => {
            if (!interactive || !['ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            event.stopPropagation();
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? 100 : clamp(bend + (event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : -1) * (event.shiftKey ? 10 : 5), 0, 100);
            ctx.onInteractiveAction?.('setProp', { key: 'bend', value: next, record: true });
            playSfx('knob');
          }} />

        <path d={sheetPath(8.9, 1.6)} fill="#5b4937" opacity={0.18 + bend / 500} />
        <path d={sheetPath(8.2)} fill="#c18c4c" stroke="#855e35" strokeWidth=".55" strokeLinejoin="round" />
        <path d={sheetPath(6.8, 0.12)} fill="#d7aa6c" stroke="#ae7d45" strokeWidth=".3" strokeLinejoin="round" />
        <path d={sheetPath(0.34, -3.05)} fill="#edca8f" opacity=".8" />
        <path d={sheetPath(0.34, 3.05)} fill="#8b6237" opacity=".72" />
        <path d={resistiveTrace} fill="none" stroke="#493a2b" strokeWidth=".46" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M-3.4 3.5H-1V7H-3.4ZM1 3.5H3.4V7H1Z" fill="#d0a355" stroke="#795a30" strokeWidth=".4" />
        <path d="M-3.15 3.8H-1.35V4.55H-3.15ZM1.35 3.8H3.15V4.55H1.35Z" fill="#e6c27c" opacity=".75" />
        <g fill="none" stroke="#9aa3ab" strokeWidth="1.45" strokeLinecap="round">
          <path d="M-4 7V20M4 7V20" />
        </g>
      </g>
    ),
  };
}

function renderJoystick(ctx: DeviceArtContext): RenderedDeviceArt {
  const xPosition = Number(getDeviceProp(ctx.device, ctx.part, 'xPosition', 50));
  const yPosition = Number(getDeviceProp(ctx.device, ctx.part, 'yPosition', 50));
  const pressed = Boolean(getDeviceProp(ctx.device, ctx.part, 'pressed', false));
  const interactive = Boolean(ctx.onInteractiveAction);
  const knobX = (clamp(xPosition, 0, 100) - 50) * 0.28;
  const knobY = (50 - clamp(yPosition, 0, 100)) * 0.28;
  const setJoystickPressed = (value: boolean) => {
    ctx.onInteractiveAction?.('setProp', { key: 'pressed', value, record: false });
  };
  const startJoystickDrag = (event: React.PointerEvent<SVGCircleElement>) => {
    if (!interactive || !ctx.onInteractiveAction) return;
    event.preventDefault();
    event.stopPropagation();
    const control = event.currentTarget;
    const svg = control.ownerSVGElement;
    const screenMatrix = control.getScreenCTM();
    if (!svg || !screenMatrix) return;
    const screenToControl = screenMatrix.inverse();
    const pointerId = event.pointerId;
    const springKey = ctx.part?.id ?? ctx.device.id;
    const pendingSpring = joystickReturnFrames.get(springKey);
    if (pendingSpring !== undefined) {
      window.cancelAnimationFrame(pendingSpring);
      joystickReturnFrames.delete(springKey);
    }
    let latestX = clamp(xPosition, 0, 100);
    let latestY = clamp(yPosition, 0, 100);
    control.setPointerCapture(pointerId);
    playSfx('knob');
    const updatePosition = (pointerEvent: PointerEvent) => {
      if (pointerEvent.pointerId !== pointerId) return;
      const point = svg.createSVGPoint();
      point.x = pointerEvent.clientX;
      point.y = pointerEvent.clientY;
      const local = point.matrixTransform(screenToControl);
      let dx = local.x;
      let dy = local.y + 60;
      const radius = Math.hypot(dx, dy);
      const maxTravel = 14;
      if (radius > maxTravel) {
        dx = (dx / radius) * maxTravel;
        dy = (dy / radius) * maxTravel;
      }
      latestX = clamp(50 + (dx / maxTravel) * 50, 0, 100);
      latestY = clamp(50 - (dy / maxTravel) * 50, 0, 100);
      ctx.onInteractiveAction?.('setProp', { key: 'xPosition', value: latestX, record: false });
      ctx.onInteractiveAction?.('setProp', { key: 'yPosition', value: latestY, record: false });
    };
    const springBack = (startedAt: number) => {
      const tick = (now: number) => {
        const seconds = Math.min((now - startedAt) / 1000, 0.55);
        const omega = 14;
        const damping = 8;
        const progress = 1 - Math.exp(-damping * seconds) * (
          Math.cos(omega * seconds) + (damping / omega) * Math.sin(omega * seconds)
        );
        if (seconds >= 0.55) {
          ctx.onInteractiveAction?.('setProp', { key: 'xPosition', value: 50, record: false });
          ctx.onInteractiveAction?.('setProp', { key: 'yPosition', value: 50, record: false });
          joystickReturnFrames.delete(springKey);
          return;
        }
        ctx.onInteractiveAction?.('setProp', { key: 'xPosition', value: latestX + (50 - latestX) * progress, record: false });
        ctx.onInteractiveAction?.('setProp', { key: 'yPosition', value: latestY + (50 - latestY) * progress, record: false });
        joystickReturnFrames.set(springKey, window.requestAnimationFrame(tick));
      };
      joystickReturnFrames.set(springKey, window.requestAnimationFrame(tick));
    };
    const finishDrag = (pointerEvent: PointerEvent) => {
      if (pointerEvent.pointerId !== pointerId) return;
      window.removeEventListener('pointermove', updatePosition);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);
      if (control.hasPointerCapture(pointerId)) control.releasePointerCapture(pointerId);
      springBack(performance.now());
    };
    window.addEventListener('pointermove', updatePosition);
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
    updatePosition(event.nativeEvent);
  };
  return {
    bounds: { minX: -32, minY: -56, maxX: 32, maxY: 21 },
    element: (
      <g transform="translate(0 17.333) scale(0.666667)" strokeLinecap="round" strokeLinejoin="round">
        <g stroke="#9a9a9a" strokeWidth="1.7">
          {[-30, -15, 0, 15, 30].map((x) => <line key={x} x1={x} y1={-8} x2={x} y2={4} />)}
        </g>
        <rect x="-46" y="-108" width="92" height="100" rx="8" fill="#333333" />
        <g fill="#f3f4f6" stroke="#6e6e6e" strokeWidth="0.6">
          <circle cx="-39" cy="-101" r="3" /><circle cx="39" cy="-101" r="3" />
          <circle cx="-39" cy="-15" r="3" /><circle cx="39" cy="-15" r="3" />
        </g>
        <g fill="#8a8a8a" stroke="none">
          <path d="M-3-93L0-98L3-93Z" /><path d="M-3-27L0-22L3-27Z" />
          <path d="M-38-63L-43-60L-38-57Z" /><path d="M38-63L43-60L38-57Z" />
        </g>
        <circle cx="0" cy="-60" r="28" fill="#262626" stroke="#5a5a5a" strokeWidth="0.8" />
        <circle cx="0" cy="-60" r="22" fill="none" stroke="#3f3f3f" strokeWidth="0.6" />
        <g transform={`translate(${knobX} ${knobY})`} style={{ transition: 'transform 70ms ease-out' }}>
          <circle cx="0" cy="-60" r="16" fill="#4a4a4a" stroke="#6a6a6a" strokeWidth="0.8" />
          <circle cx="0" cy="-60" r="11" fill="#3c3c3c" stroke="#5a5a5a" strokeWidth="0.6" />
          <circle cx="0" cy="-60" r={pressed ? 2.8 : 3.2} fill={pressed ? '#f5df8a' : '#b0a67a'}
            style={{ transition: 'r 90ms ease-out, fill 120ms ease-out' }} />
          <path d="M-12-66A13.5 13.5 0 0 1-4-72.5" fill="none" stroke="#7a7a7a" strokeWidth="0.9" />
        </g>
        <circle cx="0" cy="-60" r="18" fill="transparent" role={interactive ? 'slider' : undefined} tabIndex={interactive ? 0 : undefined}
          aria-label={interactive ? 'Joystick position. Drag to move the stick.' : undefined}
          aria-valuemin={interactive ? 0 : undefined} aria-valuemax={interactive ? 100 : undefined} aria-valuenow={interactive ? xPosition : undefined}
          style={{ cursor: interactive ? 'grab' : 'default', touchAction: 'none' }} onPointerDown={startJoystickDrag}
          onMouseDown={(event) => interactive && event.stopPropagation()}
        />
        <circle cx={knobX} cy={knobY - 60} r="8" fill="transparent" role={interactive ? 'switch' : undefined} tabIndex={interactive ? 0 : undefined}
          aria-label={interactive ? 'Joystick push switch' : undefined} aria-checked={interactive ? pressed : undefined}
          style={{ cursor: interactive ? 'pointer' : 'default', touchAction: 'none' }}
          onPointerDown={(event) => {
            if (!interactive) return;
            event.preventDefault();
            event.stopPropagation();
            event.currentTarget.setPointerCapture(event.pointerId);
            setJoystickPressed(true);
            playSfx('pushButton');
          }}
          onPointerUp={(event) => {
            if (!interactive) return;
            event.preventDefault();
            event.stopPropagation();
            setJoystickPressed(false);
          }}
          onPointerCancel={() => interactive && setJoystickPressed(false)}
          onLostPointerCapture={() => interactive && setJoystickPressed(false)}
          onKeyDown={(event) => {
            if (!interactive || (event.key !== ' ' && event.key !== 'Enter')) return;
            event.preventDefault();
            if (!pressed) { setJoystickPressed(true); playSfx('pushButton'); }
          }}
          onKeyUp={(event) => {
            if (!interactive || (event.key !== ' ' && event.key !== 'Enter')) return;
            event.preventDefault();
            setJoystickPressed(false);
          }}
          onBlur={() => interactive && setJoystickPressed(false)}
          onMouseDown={(event) => interactive && event.stopPropagation()}
        />
        <g fill="#c8c8c8" fontFamily="Arial, Helvetica, sans-serif" fontSize="4.6" textAnchor="middle" stroke="none">
          <text x="-30" y="-12">GND</text><text x="-15" y="-12">+5V</text><text y="-12">VRx</text><text x="15" y="-12">VRy</text><text x="30" y="-12">SW</text>
        </g>
      </g>
    ),
  };
}

function renderSound(ctx: DeviceArtContext): RenderedDeviceArt {
  const soundLevel = Number(getDeviceProp(ctx.device, ctx.part, 'soundLevel', 25));
  const threshold = Number(getDeviceProp(ctx.device, ctx.part, 'threshold', 50));
  const interactive = Boolean(ctx.onInteractiveAction);
  const soundDetected = soundLevel >= threshold;
  const mic = { cx: -11.25, cy: -30.625, radius: 9 };
  const thresholdDial = { cx: 11.25, cy: -16.25 };
  const soundAngle = (-135 + (clamp(soundLevel, 0, 100) / 100) * 270) * Math.PI / 180;
  const soundKnob = {
    x: mic.cx + Math.cos(soundAngle) * mic.radius,
    y: mic.cy + Math.sin(soundAngle) * mic.radius,
  };
  const thresholdMinAngle = -170;
  const thresholdMaxAngle = 100;
  const thresholdAngle = thresholdMinAngle + (clamp(threshold, 0, 100) / 100) * (thresholdMaxAngle - thresholdMinAngle);
  const startThresholdDrag = (event: React.PointerEvent<SVGCircleElement>) => {
    if (!interactive || !ctx.onInteractiveAction) return;
    event.preventDefault();
    event.stopPropagation();
    const control = event.currentTarget;
    const svg = control.ownerSVGElement;
    const screenMatrix = control.getScreenCTM();
    if (!svg || !screenMatrix) return;
    const screenToControl = screenMatrix.inverse();
    const pointerId = event.pointerId;
    let currentValue = threshold;
    playSfx('knob');
    const updateFromPointer = (pointerEvent: PointerEvent) => {
      if (pointerEvent.pointerId !== pointerId) return;
      const point = svg.createSVGPoint();
      point.x = pointerEvent.clientX;
      point.y = pointerEvent.clientY;
      const local = point.matrixTransform(screenToControl);
      const dx = local.x - thresholdDial.cx;
      const dy = local.y - thresholdDial.cy;
      const degrees = clamp(Math.atan2(dy, dx) * 180 / Math.PI, thresholdMinAngle, thresholdMaxAngle);
      currentValue = Math.round(((degrees - thresholdMinAngle) / (thresholdMaxAngle - thresholdMinAngle)) * 100);
      ctx.onInteractiveAction?.('setProp', { key: 'threshold', value: currentValue, record: false });
    };
    const stopDrag = (pointerEvent: PointerEvent) => {
      if (pointerEvent.pointerId !== pointerId) return;
      window.removeEventListener('pointermove', updateFromPointer);
      window.removeEventListener('pointerup', stopDrag);
      window.removeEventListener('pointercancel', stopDrag);
      if (pointerEvent.type === 'pointerup') {
        ctx.onInteractiveAction?.('setProp', { key: 'threshold', value: currentValue, record: true });
      }
    };
    window.addEventListener('pointermove', updateFromPointer);
    window.addEventListener('pointerup', stopDrag);
    window.addEventListener('pointercancel', stopDrag);
    updateFromPointer(event.nativeEvent);
  };
  const startSoundLevelDrag = (event: React.PointerEvent<SVGCircleElement>) => {
    if (!interactive || !ctx.onInteractiveAction) return;
    event.preventDefault();
    event.stopPropagation();
    const control = event.currentTarget;
    const svg = control.ownerSVGElement;
    const screenMatrix = control.getScreenCTM();
    if (!svg || !screenMatrix) return;
    const screenToControl = screenMatrix.inverse();
    const pointerId = event.pointerId;
    let currentValue = soundLevel;
    playSfx('knob');
    const updateFromPointer = (pointerEvent: PointerEvent) => {
      if (pointerEvent.pointerId !== pointerId) return;
      const point = svg.createSVGPoint();
      point.x = pointerEvent.clientX;
      point.y = pointerEvent.clientY;
      const local = point.matrixTransform(screenToControl);
      const dx = local.x - mic.cx;
      const dy = local.y - mic.cy;
      const degrees = Math.atan2(dy, dx) * 180 / Math.PI;
      const boundedDegrees = clamp(degrees, -135, 135);
      currentValue = Math.round(((boundedDegrees + 135) / 270) * 100);
      ctx.onInteractiveAction?.('setProp', { key: 'soundLevel', value: currentValue, record: false });
    };
    const stopDrag = (pointerEvent: PointerEvent) => {
      if (pointerEvent.pointerId !== pointerId) return;
      window.removeEventListener('pointermove', updateFromPointer);
      window.removeEventListener('pointerup', stopDrag);
      window.removeEventListener('pointercancel', stopDrag);
      if (pointerEvent.type === 'pointerup') {
        ctx.onInteractiveAction?.('setProp', { key: 'soundLevel', value: currentValue, record: true });
      }
    };
    window.addEventListener('pointermove', updateFromPointer);
    window.addEventListener('pointerup', stopDrag);
    window.addEventListener('pointercancel', stopDrag);
    updateFromPointer(event.nativeEvent);
  };
  return {
    bounds: { minX: -31, minY: -54, maxX: 31, maxY: 24 },
    element: (
      <g>
        <image href="/art/sound-sensor-module.svg" x={-30} y={-53.75} width={60.5} height={77.5} preserveAspectRatio="none" pointerEvents="none" />
        <circle cx={soundKnob.x} cy={soundKnob.y} r="1.45" fill="#f8f8f3" stroke="#27313a" strokeWidth=".65" pointerEvents="none" />
        <circle cx={mic.cx} cy={mic.cy} r="9" fill="none" stroke="transparent" strokeWidth="4.5"
          pointerEvents={interactive ? 'stroke' : 'none'} role={interactive ? 'slider' : undefined} tabIndex={interactive ? 0 : undefined}
          aria-label={interactive ? 'Microphone sound level' : undefined} aria-valuemin={interactive ? 0 : undefined}
          aria-valuemax={interactive ? 100 : undefined} aria-valuenow={interactive ? soundLevel : undefined}
          style={{ cursor: interactive ? 'grab' : 'default', touchAction: 'none' }} onPointerDown={startSoundLevelDrag}
          onMouseDown={(event) => interactive && event.stopPropagation()}
          onKeyDown={(event) => {
            if (!interactive || !['ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            event.stopPropagation();
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? 100 : clamp(soundLevel + (event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : -1) * (event.shiftKey ? 10 : 5), 0, 100);
            ctx.onInteractiveAction?.('setProp', { key: 'soundLevel', value: next, record: true });
            playSfx('knob');
          }} />
        <circle cx="-12.5" cy="-15" r="1.05" fill="#ff5c5c" stroke="#161b22" strokeWidth=".45" />
        <circle cx="-8.5" cy="-15" r="1.05" fill={soundDetected ? '#3ddc97' : '#41514f'} stroke="#161b22" strokeWidth=".45" />
        <circle cx={thresholdDial.cx} cy={thresholdDial.cy} r="2.05" fill="#dfe3e8" stroke="#9aa3ab" strokeWidth=".35" pointerEvents="none" />
        <rect x={thresholdDial.cx - 1.45} y={thresholdDial.cy - .34} width="2.9" height=".68" rx=".34" fill="#3a3f47"
          transform={`rotate(${thresholdAngle} ${thresholdDial.cx} ${thresholdDial.cy})`} pointerEvents="none" />
        <circle cx={thresholdDial.cx} cy={thresholdDial.cy} r="4" fill="transparent" role={interactive ? 'slider' : undefined}
          tabIndex={interactive ? 0 : undefined} aria-label={interactive ? 'Trigger threshold' : undefined}
          aria-valuemin={interactive ? 0 : undefined} aria-valuemax={interactive ? 100 : undefined} aria-valuenow={interactive ? threshold : undefined}
          style={{ cursor: interactive ? 'grab' : 'default', touchAction: 'none' }} onPointerDown={startThresholdDrag}
          onMouseDown={(event) => interactive && event.stopPropagation()}
          onKeyDown={(event) => {
            if (!interactive || !['ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            event.stopPropagation();
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? 100 : clamp(threshold + (event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : -1) * (event.shiftKey ? 10 : 5), 0, 100);
            ctx.onInteractiveAction?.('setProp', { key: 'threshold', value: next, record: true });
            playSfx('knob');
          }}
        />
        <rect x="14.1" y="-18.3" width="9.4" height="4.1" rx="1.4" fill="#0e131a" stroke="#2a3441" strokeWidth=".35" pointerEvents="none" />
        <text x="18.8" y="-15.55" fill="#e8edf2" fontFamily="Arial, Helvetica, sans-serif" fontSize="2.1" fontWeight="700" textAnchor="middle" pointerEvents="none">{Math.round(threshold)}%</text>
      </g>
    ),
  };
}

function renderPhotoresistor(ctx: DeviceArtContext): RenderedDeviceArt {
  const lightLevel = Number(getDeviceProp(ctx.device, ctx.part, 'lightLevel', 50));
  const interactive = Boolean(ctx.onInteractiveAction);
  const arcCenterY = -29;
  const arcRadius = 18;
  const lightPosition = (value: number) => {
    const angle = Math.PI + (clamp(value, 0, 100) / 100) * Math.PI;
    return { x: Math.cos(angle) * arcRadius, y: arcCenterY + Math.sin(angle) * arcRadius };
  };
  const setLightLevel = (next: number, record = true, sound = true) => {
    if (!ctx.onInteractiveAction) return;
    if (sound) playSfx('knob');
    ctx.onInteractiveAction('setProp', { key: 'lightLevel', value: clamp(next, 0, 100), record });
  };
  const startLightDrag = (event: React.PointerEvent<SVGGElement>) => {
    if (!interactive) return;
    event.preventDefault();
    event.stopPropagation();
    const control = event.currentTarget;
    const svg = control.ownerSVGElement;
    const screenMatrix = control.getScreenCTM();
    if (!svg || !screenMatrix) return;
    const screenToControl = screenMatrix.inverse();
    const pointerId = event.pointerId;
    playSfx('knob');
    const updateFromPointer = (pointerEvent: PointerEvent) => {
      if (pointerEvent.pointerId !== pointerId) return;
      const point = svg.createSVGPoint();
      point.x = pointerEvent.clientX;
      point.y = pointerEvent.clientY;
      const local = point.matrixTransform(screenToControl);
      const dx = local.x;
      const dy = local.y - arcCenterY;
      if (dy >= 0) {
        // Below the arc, keep the knob at the nearest endpoint. In
        // particular, atan2() returns 0 at the right endpoint, which
        // otherwise wraps 100% back to 0%.
        setLightLevel(dx >= 0 ? 100 : 0, false, false);
        return;
      }
      let angle = Math.atan2(dy, dx);
      if (angle < 0) angle += Math.PI * 2;
      const value = clamp((angle - Math.PI) / Math.PI, 0, 1) * 100;
      setLightLevel(Math.round(value), false, false);
    };
    const finishDrag = (pointerEvent: PointerEvent) => {
      if (pointerEvent.pointerId !== pointerId) return;
      window.removeEventListener('pointermove', updateFromPointer);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);
    };
    window.addEventListener('pointermove', updateFromPointer);
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
    updateFromPointer(event.nativeEvent);
  };
  const markerPosition = lightPosition(lightLevel);
  return {
    bounds: { minX: -30, minY: -33, maxX: 30, maxY: 21 },
    element: (
      <g transform="translate(0 20)" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M-3 -9 V-5 L-5 0 M3 -9 V-5 L5 0" stroke="#7D8794" strokeWidth="1.3" />
        <g
          role={interactive ? 'slider' : undefined}
          tabIndex={interactive ? 0 : undefined}
          aria-label={interactive ? 'Photoresistor light level' : undefined}
          aria-valuemin={interactive ? 0 : undefined}
          aria-valuemax={interactive ? 100 : undefined}
          aria-valuenow={interactive ? lightLevel : undefined}
          aria-valuetext={interactive ? `${lightLevel}% light` : undefined}
          style={{ cursor: interactive ? 'grab' : 'default', touchAction: 'none' }}
          onPointerDown={startLightDrag}
          onMouseDown={(event) => event.stopPropagation()}
          onKeyDown={(event) => {
            const delta = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 5 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -5 : 0;
            if (!interactive || !delta) return;
            event.preventDefault();
            event.stopPropagation();
            setLightLevel(lightLevel + delta);
          }}
        >
          <path d={`M-${arcRadius} ${arcCenterY} A${arcRadius} ${arcRadius} 0 0 1 ${arcRadius} ${arcCenterY}`} stroke="#35383c" strokeWidth={1.5} />
          {Array.from({ length: 7 }, (_, index) => {
            const angle = Math.PI + (index / 6) * Math.PI;
            const outerX = Math.cos(angle) * arcRadius;
            const outerY = arcCenterY + Math.sin(angle) * arcRadius;
            const innerX = Math.cos(angle) * (arcRadius - (index % 3 === 0 ? 3 : 1.8));
            const innerY = arcCenterY + Math.sin(angle) * (arcRadius - (index % 3 === 0 ? 3 : 1.8));
            return <line key={`ldr-tick-${index}`} x1={outerX} y1={outerY} x2={innerX} y2={innerY} stroke="#646a70" strokeWidth={0.6} />;
          })}
          <text x={-arcRadius} y={arcCenterY + 6} textAnchor="middle" fontSize={2.8} fill="#62686e" fontFamily="sans-serif">0%</text>
          <text x={arcRadius} y={arcCenterY + 6} textAnchor="middle" fontSize={2.8} fill="#62686e" fontFamily="sans-serif">100%</text>
          <circle cx={markerPosition.x} cy={markerPosition.y} r={6.5} fill="transparent" />
          <rect x={markerPosition.x - 6.8} y={markerPosition.y - 3.2} width={13.6} height={6.4} rx={3.2} fill="#303236" stroke="#fff" strokeWidth={0.55} />
          <text x={markerPosition.x} y={markerPosition.y + 1} textAnchor="middle" fontSize={3.2} fontWeight={600} fill="#fff" fontFamily="sans-serif">{lightLevel}%</text>
          {interactive && <title>{`Drag to adjust light: ${lightLevel}%`}</title>}
        </g>
        <g>
          <circle cx="0" cy="-18" r="10" stroke="#2F3A4A" strokeWidth="1.2" fill={lightLevel > 65 ? '#fff0c4' : '#f5e3bd'} />
          <path d="M-3 -11 V-13 H-6 V-15.5 H6 V-18 H-6 V-20.5 H6 V-23 H-3 V-25" stroke="#C8462B" strokeWidth="1.3" />
          {interactive && <title>{`Click to change light level: ${lightLevel}%`}</title>}
        </g>
        <path d="M-17 -34 L-10 -27 M-13 -27 H-10 V-30 M-11 -37 L-4 -30 M-7 -30 H-4 V-33" stroke="#E69500" strokeWidth="1.2" />
      </g>
    ),
  };
}

function renderLdr(ctx: DeviceArtContext): RenderedDeviceArt {
  const boardGrad = `ldr-board-${makeSvgUid(ctx)}`;
  const lightLevel = Number(getDeviceProp(ctx.device, ctx.part, 'lightLevel', 50));
  const interactive = Boolean(ctx.onInteractiveAction);
  return {
    bounds: { minX: -26, minY: -24, maxX: 26, maxY: 24 },
    selectionOutline: (
      <g fill="none" stroke="#3b8ed7" strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round">
        <rect x="-24" y="-18" width="48" height="29" rx="3" fill="rgba(59,142,215,0.07)" />
        <path d="M-10 11V20 M0 11V20 M10 11V20" />
      </g>
    ),
    element: (
      <g>
        <defs>
          <linearGradient id={boardGrad} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#167a61" />
            <stop offset="100%" stopColor="#075544" />
          </linearGradient>
        </defs>
        <path d="M-10 8 L-10 20 M0 8 L0 20 M10 8 L10 20" stroke="#c6cbd0" strokeWidth="2" />
        <rect x="-24" y="-18" width="48" height="29" rx="3" fill={`url(#${boardGrad})`} stroke="#123c33" strokeWidth="1.4" />
        <g
          role={interactive ? 'slider' : undefined}
          tabIndex={interactive ? 0 : undefined}
          aria-label={interactive ? 'LDR light level' : undefined}
          aria-valuemin={interactive ? 0 : undefined}
          aria-valuemax={interactive ? 100 : undefined}
          aria-valuenow={interactive ? lightLevel : undefined}
          style={{ cursor: interactive ? 'pointer' : 'default' }}
          onMouseDown={(event) => interactive && event.stopPropagation()}
          onClick={(event) => {
            if (!interactive || !ctx.onInteractiveAction) return;
            event.stopPropagation(); playSfx('knob');
            ctx.onInteractiveAction('setProp', { key: 'lightLevel', value: lightLevel >= 100 ? 0 : Math.min(100, lightLevel + 20), record: true });
          }}
          onKeyDown={(event) => {
            if (!interactive || !ctx.onInteractiveAction) return;
            const delta = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 20 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -20 : 0;
            if (!delta) return;
            event.preventDefault(); event.stopPropagation(); playSfx('knob');
            ctx.onInteractiveAction('setProp', { key: 'lightLevel', value: Math.max(0, Math.min(100, lightLevel + delta)), record: true });
          }}
        >
          <circle cx="-14" cy="-4" r="8" fill={lightLevel > 65 ? '#fff0c4' : '#e7c26c'} stroke="#674c26" strokeWidth="1.4" />
          <circle cx="-14" cy="-4" r="5.2" fill="#34342c" stroke="#f0d58c" strokeWidth="0.8" />
          <path d="M-17 -7 L-11 -1 M-19 -3 L-13 3 M-15 -9 L-9 -3" stroke="#e3c77d" strokeWidth="1" />
          {interactive && <title>{`Click to change light level: ${lightLevel}%`}</title>}
        </g>
        <rect x="-2" y="-11" width="9" height="10" rx="1" fill="#242c2a" stroke="#182722" strokeWidth="1" />
        <rect x="10" y="-13" width="9" height="12" rx="1.5" fill="#286cc2" stroke="#143c70" strokeWidth="1" />
        <circle cx="14.5" cy="-7" r="3" fill="#d9e3e9" stroke="#174c91" strokeWidth="0.8" />
        <path d="M14.5 -7 L16 -9" stroke="#26394c" strokeWidth="1.1" />
        <circle cx="19" cy="5" r="1.4" fill="#d6a94c" />
        <circle cx="-20" cy="6" r="1.4" fill="#d6a94c" />
        <text x="5" y="8" textAnchor="middle" fontSize="4" fontFamily="Arial, sans-serif" fontWeight="700" fill="#d5eee3">AO</text>
      </g>
    ),
  };
}

function renderDigitalLdr(ctx: DeviceArtContext): RenderedDeviceArt {
  const lightLevel = Number(getDeviceProp(ctx.device, ctx.part, 'lightLevel', 50));
  const threshold = Number(getDeviceProp(ctx.device, ctx.part, 'threshold', 50));
  const interactive = Boolean(ctx.onInteractiveAction);
  // Place the arc just above the light sensor so its endpoints frame the
  // sensor's top edge instead of floating far above the module.
  const lightArcCenterY = -119;
  const lightArcRadius = 17;
  const lightPosition = (value: number) => {
    const angle = Math.PI + (clamp(value, 0, 100) / 100) * Math.PI;
    return {
      x: Math.cos(angle) * lightArcRadius,
      y: lightArcCenterY + Math.sin(angle) * lightArcRadius,
    };
  };
  const lightMarker = lightPosition(lightLevel);
  const setLightLevel = (next: number, record = true, sound = true) => {
    if (!ctx.onInteractiveAction) return;
    if (sound) playSfx('knob');
    ctx.onInteractiveAction('setProp', {
      key: 'lightLevel',
      value: clamp(next, 0, 100),
      record,
    });
  };
  const beginLightDrag = (event: React.PointerEvent<SVGGElement>) => {
    if (!interactive || !ctx.onInteractiveAction || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const track = event.currentTarget;
    const svg = track.ownerSVGElement;
    const screenMatrix = track.getScreenCTM();
    if (!svg || !screenMatrix) return;
    const screenToTrack = screenMatrix.inverse();
    const pointerId = event.pointerId;
    const updateFromPointer = (pointerEvent: PointerEvent) => {
      if (pointerEvent.pointerId !== pointerId) return;
      const point = svg.createSVGPoint();
      point.x = pointerEvent.clientX;
      point.y = pointerEvent.clientY;
      const local = point.matrixTransform(screenToTrack);
      const dx = local.x;
      const dy = local.y - lightArcCenterY;
      if (dy >= 0) {
        setLightLevel(dx >= 0 ? 100 : 0, false, false);
        return;
      }
      let angle = Math.atan2(dy, dx);
      if (angle < 0) angle += Math.PI * 2;
      setLightLevel(Math.round(((angle - Math.PI) / Math.PI) * 100), false, false);
    };
    const finishDrag = (pointerEvent: PointerEvent) => {
      if (pointerEvent.pointerId !== pointerId) return;
      window.removeEventListener('pointermove', updateFromPointer);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);
    };
    playSfx('knob');
    updateFromPointer(event.nativeEvent);
    window.addEventListener('pointermove', updateFromPointer);
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
  };
  const setThreshold = (next: number) => {
    if (!ctx.onInteractiveAction) return;
    playSfx('knob');
    ctx.onInteractiveAction('setProp', { key: 'threshold', value: Math.max(0, Math.min(100, next)), record: true });
  };
  const beginThresholdTurn = (event: React.PointerEvent<SVGGElement>) => {
    if (!interactive || !ctx.onInteractiveAction || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const inverse = event.currentTarget.getScreenCTM()?.inverse();
    if (!inverse) return;

    const updateFromPointer = (pointerEvent: PointerEvent) => {
      const point = new DOMPoint(pointerEvent.clientX, pointerEvent.clientY).matrixTransform(inverse);
      const dx = point.x + 13;
      const dy = point.y + 53;
      const degrees = clamp((Math.atan2(dx, -dy) * 180) / Math.PI, -135, 135);
      const step = Math.round(((degrees + 135) / 270) * 20);
      setThreshold(step * 5);
    };
    const finishTurn = () => {
      window.removeEventListener('pointermove', updateFromPointer);
      window.removeEventListener('pointerup', finishTurn);
      window.removeEventListener('pointercancel', finishTurn);
    };

    updateFromPointer(event.nativeEvent);
    window.addEventListener('pointermove', updateFromPointer);
    window.addEventListener('pointerup', finishTurn, { once: true });
    window.addEventListener('pointercancel', finishTurn, { once: true });
  };
  return {
    bounds: { minX: -31, minY: -123, maxX: 31, maxY: 22 },
    selectionOutline: (
      <g fill="none" stroke="#3b8ed7" strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round">
        <rect x="-28" y="-84" width="56" height="86" rx="3" fill="rgba(59,142,215,0.07)" />
        <circle cy="-89" r="10" />
        <path d="M-17 -99 A17 17 0 0 1 17 -99" />
        <path d="M-15 2V20 M-5 2V20 M5 2V20 M15 2V20" />
      </g>
    ),
    element: (
      <g transform="translate(0 20)" fontFamily="sans-serif" textAnchor="middle">
        <g
          role={interactive ? 'slider' : undefined}
          tabIndex={interactive ? 0 : undefined}
          aria-label={interactive ? 'Digital LDR light level' : undefined}
          aria-valuemin={interactive ? 0 : undefined}
          aria-valuemax={interactive ? 100 : undefined}
          aria-valuenow={interactive ? lightLevel : undefined}
          aria-valuetext={interactive ? `${lightLevel}% light` : undefined}
          style={{ cursor: interactive ? 'grab' : 'default', touchAction: 'none' }}
          onPointerDown={beginLightDrag}
          onMouseDown={(event) => event.stopPropagation()}
          onKeyDown={(event) => {
            const delta = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 5 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -5 : 0;
            if (!interactive || delta === 0) return;
            event.preventDefault();
            event.stopPropagation();
            setLightLevel(lightLevel + delta);
          }}
        >
          <path
            d={`M-${lightArcRadius} ${lightArcCenterY} A${lightArcRadius} ${lightArcRadius} 0 0 1 ${lightArcRadius} ${lightArcCenterY}`}
            fill="none"
            stroke="#35383c"
            strokeWidth={1.8}
            strokeLinecap="round"
          />
          {Array.from({ length: 7 }, (_, index) => {
            const angle = Math.PI + (index / 6) * Math.PI;
            const outerX = Math.cos(angle) * lightArcRadius;
            const outerY = lightArcCenterY + Math.sin(angle) * lightArcRadius;
            const innerX = Math.cos(angle) * (lightArcRadius - (index % 3 === 0 ? 3 : 1.8));
            const innerY = lightArcCenterY + Math.sin(angle) * (lightArcRadius - (index % 3 === 0 ? 3 : 1.8));
            return <line key={`digital-ldr-tick-${index}`} x1={outerX} y1={outerY} x2={innerX} y2={innerY} stroke="#646a70" strokeWidth={0.65} />;
          })}
          <text x={-lightArcRadius} y={lightArcCenterY + 11} fontSize={3.1} fill="#62686e">0%</text>
          <text x={lightArcRadius} y={lightArcCenterY + 11} fontSize={3.1} fill="#62686e">100%</text>
          <circle cx={lightMarker.x} cy={lightMarker.y} r={5.2} fill="#303236" stroke="#ffffff" strokeWidth={0.9} />
          <text x={lightMarker.x} y={lightMarker.y + 1.1} fontSize={2.7} fontWeight={600} fill="#ffffff">{lightLevel}</text>
          {interactive && <title>{`Drag to adjust digital LDR light level: ${lightLevel}%`}</title>}
        </g>
        <path d="M-15 0V-18 M-5 0V-18 M5 0V-18 M15 0V-18" stroke="#B8C0C8" strokeWidth="2.5" />
        <rect x="-28" y="-104" width="56" height="86" rx="3" fill="#1F5FAF" />
        <circle cy="-70" r="3.5" fill="#FFFFFF" stroke="#D9B45B" strokeWidth="2" />
        <path d="M-4-104V-101M4-104V-101" stroke="#B8C0C8" strokeWidth="1.5" />
        <g
          role={interactive ? 'slider' : undefined}
          tabIndex={interactive ? 0 : undefined}
          aria-label={interactive ? 'LDR light level' : undefined}
          aria-valuemin={interactive ? 0 : undefined}
          aria-valuemax={interactive ? 100 : undefined}
          aria-valuenow={interactive ? lightLevel : undefined}
          style={{ cursor: interactive ? 'pointer' : 'default' }}
          onMouseDown={(event) => interactive && event.stopPropagation()}
          onClick={(event) => {
            if (!interactive) return;
            event.stopPropagation();
            setLightLevel(lightLevel >= 100 ? 0 : Math.min(100, lightLevel + 20));
          }}
          onKeyDown={(event) => {
            if (!interactive) return;
            const delta = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 20 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -20 : 0;
            if (delta === 0) return;
            event.preventDefault();
            event.stopPropagation();
            setLightLevel(Math.max(0, Math.min(100, lightLevel + delta)));
          }}
        >
          <circle cy="-109" r="10" fill={lightLevel > 65 ? '#fff1c4' : lightLevel < 25 ? '#d7d9dc' : '#F3E3C3'} stroke="#2F3A4A" />
          <path d="M-3-102V-104H-6V-106.5H6V-109H-6V-111.5H6V-114H-3V-116" fill="none" stroke="#C8462B" strokeWidth="1.3" />
          {interactive && <title>{`Click to change light level: ${lightLevel}%`}</title>}
        </g>
        <rect x="-22" y="-62" width="18" height="18" fill="#3D8BE0" />
        <g
          role={interactive ? 'slider' : undefined}
          tabIndex={interactive ? 0 : undefined}
          aria-label={interactive ? 'LDR dark threshold' : undefined}
          aria-valuemin={interactive ? 0 : undefined}
          aria-valuemax={interactive ? 100 : undefined}
          aria-valuenow={interactive ? threshold : undefined}
          aria-valuetext={interactive ? `${threshold}%` : undefined}
          style={{ cursor: interactive ? 'pointer' : 'default' }}
          onMouseDown={(event) => interactive && event.stopPropagation()}
          onPointerDown={beginThresholdTurn}
          onWheel={(event) => {
            if (!interactive) return;
            event.stopPropagation(); event.preventDefault();
            setThreshold(threshold + (event.deltaY < 0 ? 5 : -5));
          }}
          onKeyDown={(event) => {
            if (!interactive) return;
            const delta = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 5 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -5 : 0;
            if (!delta) return;
            event.preventDefault(); event.stopPropagation(); setThreshold(threshold + delta);
          }}
        >
          <circle cx="-13" cy="-53" r="6" fill="#E8EBEE" />
          <g transform={`rotate(${-135 + threshold * 2.7} -13 -53)`}>
            <path d="M-17-53H-9M-13-57V-49" stroke="#2F3A4A" strokeWidth="1.5" />
            <circle cx="-13" cy="-57.5" r=".85" fill="#E5484D" stroke="#FFFFFF" strokeWidth=".35" />
          </g>
          {interactive && <title>{`Click, scroll, or use arrow keys to adjust threshold: ${threshold}%`}</title>}
        </g>
        <path d="M2-59H22M2-55H22M2-51H22M2-47H22" stroke="#B8C0C8" strokeWidth="1.8" />
        <rect x="5" y="-62" width="14" height="18" fill="#222831" />
        <text transform="translate(12 -53) rotate(90)" y="1.5" fontSize="4" fill="#FFFFFF">LM393</text>
        <rect x="-21" y="-37" width="8" height="5" fill="#E5484D" />
        <rect x="13" y="-37" width="8" height="5" fill="#35C46A" />
        <g fontSize="4" fill="#FFFFFF">
          <text x="-17" y="-39">PWR</text><text x="17" y="-39">DO</text>
          <text y="-88" fontSize="5">LDR SENSOR</text>
          <text x="-15" y="-25">VCC</text><text x="-5" y="-25">AO</text><text x="5" y="-25">DO</text><text x="15" y="-25">GND</text>
        </g>
        <rect x="-18" y="-21" width="36" height="7" fill="#222831" />
      </g>
    ),
  };
}
