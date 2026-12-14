import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpen } from "lucide-react";
import { circuitLessons } from "../../../content/lessons";

export const metadata: Metadata = {
  title: "Learn — CircuitBench",
};

export default function LearnPage() {
  return (
    <main className="cb-app-page">
        <section className="cb-content-card-grid cb-lesson-grid" aria-label="Circuit lessons">
          {circuitLessons.map((lesson) => (
            <Link
              className="cb-lesson-card"
              href={`/learn/${lesson.slug}`}
              key={lesson.slug}
            >
              <span className="cb-lesson-icon" aria-hidden="true">
                <BookOpen size={19} strokeWidth={1.8} />
              </span>
              <strong>{lesson.title}</strong>
              <span>{lesson.summary}</span>
              <span className="cb-lesson-open">
                Read lesson <ArrowRight size={15} aria-hidden="true" />
              </span>
            </Link>
          ))}
        </section>
    </main>
  );
}
