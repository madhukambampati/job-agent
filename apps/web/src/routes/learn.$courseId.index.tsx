import { SafetyNotice } from "@/lib/SafetyNotice";
import { createFileRoute } from "@tanstack/react-router";
import CoursePage from "@platform/learning-academy/course";
import { courseById } from "@platform/learning-academy/courses";
import { usePageTitle } from "@/lib/site";

function Page() {
  const { courseId } = Route.useParams();
  usePageTitle(courseById(courseId)?.title ?? "Course not found");
  return <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
    <SafetyNotice id="learning-academy" />
    <CoursePage courseId={courseId} />
  </div>;
}

export const Route = createFileRoute("/learn/$courseId/")({ component: Page });
