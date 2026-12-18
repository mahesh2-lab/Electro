import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { LessonActions } from "../../../../../components/LearnClient";
import { getCircuitLesson } from "../../../../../content/lessons";
import { BRAND_NAME } from "../../../../../lib/brand";

interface LessonPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: LessonPageProps): Promise<Metadata> {
  const { slug } = await params;
  const lesson = getCircuitLesson(slug);
  return {
    title: lesson ? `${lesson.title} — ${BRAND_NAME}` : `Lesson — ${BRAND_NAME}`,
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
            <p className="cb-lesson-detail-meta">
              {lesson.level} · {lesson.readTime} read
            </p>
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
          <LessonActions slug={lesson.slug} templateId={lesson.templateId} />
        </article>
    </main>
  );
}
