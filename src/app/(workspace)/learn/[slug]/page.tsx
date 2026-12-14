import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { getCircuitLesson } from "../../../../content/lessons";

interface LessonPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: LessonPageProps): Promise<Metadata> {
  const { slug } = await params;
  const lesson = getCircuitLesson(slug);
  return {
    title: lesson ? `${lesson.title} — CircuitBench` : "Lesson — CircuitBench",
  };
}

export default async function LessonPage({ params }: LessonPageProps) {
  const { slug } = await params;
  const lesson = getCircuitLesson(slug);
  if (!lesson) notFound();

  return (
    <main className="cb-app-page">
        <article className="cb-lesson-detail">
          <Link className="cb-lesson-back" href="/learn">
            <ArrowLeft size={15} aria-hidden="true" />
            All lessons
          </Link>
          <header>
            <h1>{lesson.title}</h1>
            <p>{lesson.summary}</p>
          </header>
          {lesson.sections.map((section) => (
            <section key={section.heading}>
              <h2>{section.heading}</h2>
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
              {section.steps && (
                <ol>
                  {section.steps.map((step) => <li key={step}>{step}</li>)}
                </ol>
              )}
            </section>
          ))}
          {lesson.templateId && (
            <Link className="cb-lesson-template-link" href="/templates">
              Browse circuit templates <ArrowRight size={15} aria-hidden="true" />
            </Link>
          )}
        </article>
    </main>
  );
}
