import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  CircuitBoard,
  Layers,
  Workflow,
} from "lucide-react";

function LandingCircuitIllustration() {
  return (
    <div className="cb-home-preview">
      <div className="cb-home-preview-head">
        <span className="cb-home-preview-dot" />
        <span>Series circuit</span>
        <span className="cb-home-preview-status">Circuit preview</span>
      </div>
      <svg
        className="cb-home-schematic"
        viewBox="0 0 640 390"
        role="img"
        aria-labelledby="circuit-preview-title circuit-preview-desc"
      >
        <title id="circuit-preview-title">A simple series circuit</title>
        <desc id="circuit-preview-desc">
          A nine volt source, resistor, and LED connected in a loop.
        </desc>
        <defs>
          <pattern
            id="home-grid"
            width="24"
            height="24"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="1" cy="1" r="1" fill="#d4d4d8" />
          </pattern>
        </defs>
        <rect width="640" height="390" fill="url(#home-grid)" />
        <path
          d="M170 112H266M374 112H494V278H170M170 112V174M170 216V278"
          fill="none"
          stroke="#18181b"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="170" cy="112" r="7" fill="#1e5a8a" />
        <circle cx="494" cy="112" r="7" fill="#166534" />
        <circle cx="494" cy="278" r="7" fill="#1e5a8a" />
        <circle cx="170" cy="278" r="7" fill="#166534" />
        <path
          d="M266 112l12-16 17 32 17-32 17 32 17-16"
          fill="none"
          stroke="#18181b"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path
          d="M494 157v31m0 16v31m-17-31h34"
          fill="none"
          stroke="#18181b"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d="M170 174v42m-14-31h28m-21 31h14"
          fill="none"
          stroke="#18181b"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d="M483 151l-16-16m16 0v16h-16"
          fill="none"
          stroke="#1e5a8a"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M482 194l-16 16m16 0v-16h-16"
          fill="none"
          stroke="#1e5a8a"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <text x="170" y="86" textAnchor="middle" className="cb-home-svg-label">
          V1 · 9 V
        </text>
        <text x="320" y="78" textAnchor="middle" className="cb-home-svg-label">
          R1 · 1 kΩ
        </text>
        <text x="535" y="190" className="cb-home-svg-label">
          D1 · LED
        </text>
        <text x="170" y="320" textAnchor="middle" className="cb-home-svg-muted">
          POWER
        </text>
        <text x="494" y="320" textAnchor="middle" className="cb-home-svg-muted">
          OUTPUT
        </text>
        <rect x="34" y="332" width="172" height="32" rx="4" fill="#fff" />
        <text x="48" y="353" className="cb-home-svg-mono">
          3 components · 1 loop
        </text>
      </svg>
      <div className="cb-home-preview-foot">
        <span>Explore a circuit before it reaches the bench.</span>
        <span className="cb-home-preview-gridmark">CB / 01</span>
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <main className="cb-home">
      <header className="cb-home-nav">
        <Link href="/" className="cb-home-brand" aria-label="CircuitBench home">
          <span className="cb-home-mark">
            <CircuitBoard size={19} strokeWidth={1.8} />
          </span>
          <span>CircuitBench</span>
        </Link>
        <nav className="cb-home-nav-links" aria-label="Main navigation">
          <a href="#workbench">The workbench</a>
          <Link href="/login">Sign in</Link>
          <Link href="/signup" className="cb-home-nav-cta">
            Create account
            <ArrowUpRight size={15} />
          </Link>
        </nav>
      </header>

      <section className="cb-home-hero">
        <div className="cb-home-copy">
          <p className="cb-home-eyebrow">
            <span />
            A workbench for curious minds
          </p>
          <h1>Make the connection. See what it does.</h1>
          <p className="cb-home-lede">
            Design a circuit, wire it on screen, and understand how it behaves
            before you pick up a soldering iron.
          </p>
          <div className="cb-home-actions">
            <Link href="/signup" className="cb-home-primary">
              Create your account
              <ArrowRight size={17} />
            </Link>
            <Link href="/login" className="cb-home-secondary">
              Sign in to your bench
            </Link>
          </div>
          <p className="cb-home-note">
            Your circuits stay with your account. No guest workspaces.
          </p>
        </div>
        <LandingCircuitIllustration />
      </section>

      <section className="cb-home-capabilities" id="workbench">
        <div className="cb-home-section-title">
          <p>One place to think it through</p>
          <h2>From first wire to clear schematic.</h2>
        </div>
        <div className="cb-home-capability-list">
          <article>
            <CircuitBoard size={21} strokeWidth={1.7} />
            <div>
              <h3>Build visually</h3>
              <p>Place parts, connect pins, and keep the layout readable.</p>
            </div>
          </article>
          <article>
            <Workflow size={21} strokeWidth={1.7} />
            <div>
              <h3>Follow the circuit</h3>
              <p>Switch to a schematic view when you want the whole picture.</p>
            </div>
          </article>
          <article>
            <Layers size={21} strokeWidth={1.7} />
            <div>
              <h3>Know your parts</h3>
              <p>Inspect component values and understand each connection.</p>
            </div>
          </article>
        </div>
      </section>

      <footer className="cb-home-footer">
        <Link href="/" className="cb-home-footer-brand">
          CircuitBench
        </Link>
        <span>Designed for learning by making.</span>
        <Link href="/signup">
          Start a circuit <ArrowRight size={14} />
        </Link>
      </footer>
    </main>
  );
}
