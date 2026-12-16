"use client";

export function HeroCircuitArtwork() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 800 600"
      role="img"
      aria-labelledby="hero-ill-t hero-ill-d"
      className="cb-hero-circuit-svg"
    >
      <title id="hero-ill-t">
        Glass isometric circuit board with a microcontroller
      </title>
      <desc id="hero-ill-d">
        A frosted glass circuit board with a glass microcontroller. Inside the
        chip, a silicon die shows its transistor grid and bond wires. Signal
        pulses travel along the traces, and callouts mark the supply at 5.00
        volts and ground at 0.00 volts.
      </desc>
      <defs>
        <pattern
          id="hero-ill-grid"
          width="30"
          height="30"
          patternUnits="userSpaceOnUse"
          patternTransform="matrix(0.866 0.5 -0.866 0.5 0 0)"
        >
          <path
            d="M0 0H30M0 0V30"
            fill="none"
            stroke="#C9D1DB"
            strokeWidth="0.4"
          />
        </pattern>
        <pattern
          id="hero-cells"
          width="12"
          height="12"
          patternUnits="userSpaceOnUse"
        >
          <rect
            x="2"
            y="2"
            width="8"
            height="8"
            fill="#1D2B24"
            stroke="#344B3F"
            strokeWidth=".3"
          />
        </pattern>
        <linearGradient id="hero-sheen" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity=".92" />
          <stop offset=".5" stopColor="#FFFFFF" stopOpacity="0" />
          <stop offset="1" stopColor="#9FB0C2" stopOpacity=".32" />
        </linearGradient>
        <g id="hero-hole">
          <circle r="4" fill="#D3D6DB" stroke="#0D1B14" strokeWidth=".5" />
          <circle r="2.3" fill="#FFFFFF" stroke="#0D1B14" strokeWidth=".5" />
        </g>
        <g id="hero-via">
          <circle r="2" fill="#EFEFEC" stroke="#0D1B14" strokeWidth=".5" />
          <circle r=".7" fill="#0D1B14" />
        </g>
      </defs>

      <style>{`
        .cb-svg-in { opacity: 0; animation: cb-svg-fade .7s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
        .cb-svg-drop { opacity: 0; animation: cb-svg-drop .9s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
        .cb-svg-tr { fill: none; stroke: #0D1B14; stroke-width: .9; stroke-linejoin: round; stroke-linecap: round; stroke-dasharray: 1 1; stroke-dashoffset: 1; animation: cb-svg-draw .8s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
        .cb-svg-pulse { fill: none; stroke: #16a34a; stroke-width: 1.9; stroke-linecap: round; stroke-dasharray: .1 1; opacity: 0; animation: cb-svg-flow 2.6s linear infinite backwards; }
        .cb-svg-led { fill: #16a34a; animation: cb-svg-blink 2.4s cubic-bezier(0.25, 1, 0.5, 1) infinite; }
        .cb-svg-ring { fill: none; stroke: #16a34a; stroke-width: 1; opacity: 0; transform-box: fill-box; transform-origin: center; animation: cb-svg-ping 2.4s cubic-bezier(0.16, 1, 0.3, 1) infinite backwards; }
        @keyframes cb-svg-fade { to { opacity: 1; } }
        @keyframes cb-svg-drop { from { opacity: 0; transform: translateY(-14px); } to { opacity: 1; transform: none; } }
        @keyframes cb-svg-draw { to { stroke-dashoffset: 0; } }
        @keyframes cb-svg-flow { 0% { stroke-dashoffset: 0; opacity: 0; } 8%, 92% { opacity: 1; } 100% { stroke-dashoffset: -1.1; opacity: 0; } }
        @keyframes cb-svg-blink { 0%, 100% { opacity: 1; } 50% { opacity: .25; } }
        @keyframes cb-svg-ping { 0% { opacity: 0; transform: scale(1); } 10% { opacity: .9; } 100% { opacity: 0; transform: scale(4.5); } }
        @media (prefers-reduced-motion: reduce) {
          .cb-svg-in, .cb-svg-drop, .cb-svg-tr, .cb-svg-pulse, .cb-svg-led, .cb-svg-ring { animation: none !important; }
          .cb-svg-in, .cb-svg-drop { opacity: 1; }
          .cb-svg-tr { stroke-dashoffset: 0; }
          .cb-svg-pulse, .cb-svg-ring { opacity: 0; }
        }
      `}</style>

      <g transform="translate(400 120) scale(1.5)">
        <g className="cb-svg-in">
          <polygon
            points="207.8,120 0,240 0,252 207.8,132"
            fill="#C3CED9"
            fillOpacity=".7"
          />
          <polygon
            points="0,240 -207.8,120 -207.8,132 0,252"
            fill="#9EACBB"
            fillOpacity=".75"
          />
          <polygon
            points="0,0 207.8,120 0,240 -207.8,120"
            fill="#FFFFFF"
            fillOpacity=".6"
          />
          <polygon
            points="0,0 207.8,120 0,240 -207.8,120"
            fill="url(#hero-ill-grid)"
          />
          <polygon
            points="0,0 207.8,120 0,240 -207.8,120"
            fill="url(#hero-sheen)"
          />
          <path
            d="M-207.8 120L0 0L207.8 120L0 240Z M207.8 120V132L0 252L-207.8 132V120M0 240V252"
            fill="none"
            stroke="#0D1B14"
            strokeOpacity=".7"
            strokeWidth=".6"
            strokeLinejoin="round"
          />
          <path
            d="M-207.8 120L0 240L207.8 120"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth=".9"
            strokeOpacity=".9"
          />
          <polygon
            points="0,62 100.5,120 0,178 -100.5,120"
            fill="none"
            stroke="#9AA0A8"
            strokeWidth=".5"
          />
          <text
            transform="matrix(0.866 0.5 -0.866 0.5 -112.6 125)"
            fontSize="5"
            letterSpacing=".4"
            fill="#4B5D53"
          >
            U1
          </text>
          <use href="#hero-hole" transform="translate(0 12)" />
          <use href="#hero-hole" transform="translate(187.1 120)" />
          <use href="#hero-hole" transform="translate(-187.1 120)" />
          <use href="#hero-hole" transform="translate(0 228)" />
          <use href="#hero-via" transform="translate(0 40)" />
          <use href="#hero-via" transform="translate(121.2 130)" />
          <use href="#hero-via" transform="translate(-69.3 70)" />
          <use href="#hero-via" transform="translate(0 200)" />
          <use href="#hero-via" transform="translate(-138.6 120)" />
        </g>

        <g className="cb-svg-in" style={{ animationDelay: "1.3s" }}>
          <polygon
            points="112.6,117 126.4,125 119.5,129 105.7,121"
            fill="#8F9AA7"
            fillOpacity=".8"
          />
          <polygon
            points="126.4,125 119.5,129 119.5,133 126.4,129"
            fill="#5F6A77"
            fillOpacity=".85"
          />
          <polygon
            points="119.5,129 105.7,121 105.7,125 119.5,133"
            fill="#7A8592"
            fillOpacity=".85"
          />
          <polygon
            points="112.6,117 116.0,119 109.1,123 105.7,121"
            fill="#E3E8EE"
          />
          <polygon
            points="123,123 126.4,125 119.5,129 116,127"
            fill="#E3E8EE"
          />
          <text
            transform="matrix(0.866 0.5 -0.866 0.5 123 117)"
            fontSize="5"
            letterSpacing=".4"
            fill="#4B5D53"
          >
            R1
          </text>
        </g>

        <path className="cb-svg-tr" pathLength={1} style={{ animationDelay: ".9s" }} d="M69.3 130L86.6 140V160" />
        <path className="cb-svg-tr" pathLength={1} style={{ animationDelay: ".97s" }} d="M52 140L69.3 150V170" />
        <path className="cb-svg-tr" pathLength={1} style={{ animationDelay: "1.04s" }} d="M34.6 150L52 160V180" />
        <path className="cb-svg-tr" pathLength={1} style={{ animationDelay: "1.11s" }} d="M17.3 160L34.6 170V190" />
        <path className="cb-svg-tr" pathLength={1} style={{ animationDelay: "1s" }} d="M-69.3 130L-86.6 140H-121.2" />
        <path className="cb-svg-tr" pathLength={1} style={{ animationDelay: "1.07s" }} d="M-52 140L-69.3 150H-103.9" />
        <path className="cb-svg-tr" pathLength={1} style={{ animationDelay: "1.14s" }} d="M-34.6 150L-52 160H-86.6" />
        <path className="cb-svg-tr" pathLength={1} style={{ animationDelay: "1.21s" }} d="M-17.3 160L-34.6 170H-69.3" />

        <g
          className="cb-svg-in"
          style={{ animationDelay: "1.5s" }}
          fill="#EFEFEC"
          stroke="#0D1B14"
          strokeWidth=".8"
        >
          <circle cx="86.6" cy="160" r="2.2" />
          <circle cx="69.3" cy="170" r="2.2" />
          <circle cx="52" cy="180" r="2.2" />
          <circle cx="34.6" cy="190" r="2.2" />
          <circle cx="-121.2" cy="140" r="2.2" />
          <circle cx="-103.9" cy="150" r="2.2" />
          <circle cx="-86.6" cy="160" r="2.2" />
          <circle cx="-69.3" cy="170" r="2.2" />
        </g>

        <path className="cb-svg-pulse" pathLength={1} style={{ animationDelay: "1.9s", animationDuration: "2.4s" }} d="M69.3 130L86.6 140V160" />
        <path className="cb-svg-pulse" pathLength={1} style={{ animationDelay: "2.05s", animationDuration: "2.8s" }} d="M52 140L69.3 150V170" />
        <path className="cb-svg-pulse" pathLength={1} style={{ animationDelay: "2.2s", animationDuration: "2.6s" }} d="M34.6 150L52 160V180" />
        <path className="cb-svg-pulse" pathLength={1} style={{ animationDelay: "2.35s", animationDuration: "3s" }} d="M17.3 160L34.6 170V190" />
        <path className="cb-svg-pulse" pathLength={1} style={{ animationDelay: "2s", animationDuration: "2.5s" }} d="M-69.3 130L-86.6 140H-121.2" />
        <path className="cb-svg-pulse" pathLength={1} style={{ animationDelay: "2.15s", animationDuration: "2.9s" }} d="M-52 140L-69.3 150H-103.9" />
        <path className="cb-svg-pulse" pathLength={1} style={{ animationDelay: "2.3s", animationDuration: "2.4s" }} d="M-34.6 150L-52 160H-86.6" />
        <path className="cb-svg-pulse" pathLength={1} style={{ animationDelay: "2.45s", animationDuration: "2.7s" }} d="M-17.3 160L-34.6 170H-69.3" />

        <g className="cb-svg-drop" style={{ animationDelay: ".3s" }}>
          <polygon
            points="86.6,120 0,170 0,148 86.6,98"
            fill="#6B7785"
            fillOpacity=".6"
          />
          <polygon
            points="0,170 -86.6,120 -86.6,98 0,148"
            fill="#505C6A"
            fillOpacity=".7"
          />
          <polygon points="0,48 86.6,98 0,148 -86.6,98" fill="#0B2E22" />

          <g transform="matrix(0.866 0.5 -0.866 0.5 0 -8)">
            <rect
              x="90"
              y="90"
              width="60"
              height="60"
              fill="#0E1A15"
              stroke="#4B5D53"
              strokeWidth=".3"
            />
            <rect x="90" y="90" width="60" height="60" fill="url(#hero-cells)" />
            <path
              d="M90 110H150M90 130H150M110 90V150M130 90V150"
              fill="none"
              stroke="#344B3F"
              strokeWidth=".35"
            />
            <rect className="cb-svg-led" x="118" y="118" width="8" height="8" />
            <path
              d="M146 96h4v4h-4zM146 116h4v4h-4zM146 136h4v4h-4zM96 146h4v4h-4zM116 146h4v4h-4zM136 146h4v4h-4z"
              fill="#C9CED6"
            />
            <path
              d="M150 98Q158 96 170 98M150 118Q158 116 170 118M150 138Q158 136 170 138M98 150Q96 158 98 170M118 150Q116 158 118 170M138 150Q136 158 138 170"
              fill="none"
              stroke="#D5DAE1"
              strokeWidth=".4"
            />
          </g>

          <polygon
            points="0,48 86.6,98 0,148 -86.6,98"
            fill="#FFFFFF"
            fillOpacity=".08"
          />
          <polygon
            points="0,48 86.6,98 0,148 -86.6,98"
            fill="url(#hero-sheen)"
          />
          <path
            d="M0 48L-86.6 98M0 48L86.6 98"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth=".8"
            strokeOpacity=".9"
          />
          <path
            d="M69.3 130V124M52 140V134M34.6 150V144M17.3 160V154M-69.3 130V124M-52 140V134M-34.6 150V144M-17.3 160V154"
            fill="none"
            stroke="#E5E9EE"
            strokeWidth="1.2"
          />
          <circle className="cb-svg-led" cx="-20" cy="80" r="2.2" />
        </g>
      </g>

      <circle
        className="cb-svg-ring"
        cx="529.9"
        cy="267"
        r="3"
        style={{ animationDelay: "2.4s" }}
      />
      <circle
        className="cb-svg-ring"
        cx="218.2"
        cy="330"
        r="3"
        style={{ animationDelay: "2.7s" }}
      />

      <g className="cb-svg-in" style={{ animationDelay: "2s" }}>
        <path
          d="M218.8 139L11 259M220.8 142.5L216.8 135.5M13 262.5L9 255.5"
          fill="none"
          stroke="#4B5D53"
          strokeWidth=".5"
        />
        <text
          transform="translate(118.9 205.9) rotate(-30)"
          textAnchor="middle"
          fontSize="5"
          fill="#4B5D53"
        >
          60 mm
        </text>
      </g>

      <g className="cb-svg-in" style={{ animationDelay: "2.3s" }}>
        <path
          d="M529.9 267L612 196H620"
          fill="none"
          stroke="#4B5D53"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        <circle cx="529.9" cy="267" r="3" fill="#0D1B14" />
        <rect
          x="620"
          y="182"
          width="110"
          height="32"
          rx="10"
          fill="#FFFFFF"
          fillOpacity=".78"
          stroke="#0D1B14"
          strokeOpacity=".15"
          strokeWidth=".8"
        />
        <text x="632" y="202" fontSize="14">
          <tspan fill="#4B5D53">VDD</tspan>
          <tspan dx="8" fontWeight="600" fill="#0D1B14">
            5.00 V
          </tspan>
        </text>
      </g>

      <g className="cb-svg-in" style={{ animationDelay: "2.6s" }}>
        <path
          d="M218.2 330L170 276H150"
          fill="none"
          stroke="#4B5D53"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        <circle cx="218.2" cy="330" r="3" fill="#0D1B14" />
        <rect
          x="36"
          y="262"
          width="114"
          height="30"
          rx="10"
          fill="#FFFFFF"
          fillOpacity=".78"
          stroke="#0D1B14"
          strokeOpacity=".15"
          strokeWidth=".8"
        />
        <text x="138" y="281" fontSize="14" textAnchor="end">
          <tspan fill="#4B5D53">GND</tspan>
          <tspan dx="8" fontWeight="600" fill="#0D1B14">
            0.00 V
          </tspan>
        </text>
      </g>
    </svg>
  );
}
