import Link from "next/link";
import { CircuitBoard } from "lucide-react";

export default function NotFound() {
  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 32,
        textAlign: "center",
        gap: 12,
        background: "var(--bg-app)",
      }}
    >
      <div
        style={{
          fontSize: 13,
          fontWeight: 600,
          color: "var(--text-muted)",
          fontFamily: "var(--font-mono)",
        }}
      >
        404
      </div>
      <h1
        style={{
          margin: 0,
          fontSize: 20,
          fontWeight: 600,
          color: "var(--text-primary)",
        }}
      >
        Page not found
      </h1>
      <p
        style={{
          margin: 0,
          maxWidth: 360,
          fontSize: 13.5,
          color: "var(--text-secondary)",
        }}
      >
        The requested workspace route does not exist. Return to the Circuit
        canvas to continue designing.
      </p>
      <Link
        href="/"
        className="cb-file-btn"
        style={{
          marginTop: 6,
          textDecoration: "none",
          background: "var(--bg-surface)",
        }}
      >
        <CircuitBoard size={14} strokeWidth={1.75} />
        <span>Back to Circuit</span>
      </Link>
    </div>
  );
}
