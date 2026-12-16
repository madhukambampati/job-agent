import { createFileRoute } from "@tanstack/react-router";
import LessonPage from "@platform/learning-academy/lesson";
import { courseById } from "@platform/learning-academy/courses";
import { techVisualLive } from "@/lib/products";
import { usePageTitle } from "@/lib/site";

function Page() {
  const { courseId, lessonId } = Route.useParams();
  const lesson = courseById(courseId)?.chapters.flatMap((c) => c.lessons).find((l) => l.id === lessonId);
  usePageTitle(lesson?.title ?? "Lesson not found");
  return <div className="px-4 py-6 sm:px-6"><LessonPage key={`${courseId}/${lessonId}`} courseId={courseId} lessonId={lessonId} showLabs={techVisualLive} /></div>;
}

export const Route = createFileRoute("/learn/$courseId/$lessonId")({ component: Page });
