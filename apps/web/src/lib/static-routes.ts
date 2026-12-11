// Build-only allowlist for routes whose content is loaded by the client. Never imported by the entry bundle.
import { COURSES } from "@platform/learning-academy/courses";
import { LABS } from "@platform/techvisual/labs";

export const STATIC_APP_ROUTES = [
  ...COURSES.flatMap((course) => [`/learn/${course.id}`, `/learn/${course.id}/`, ...course.chapters.flatMap((chapter) => chapter.lessons.map((lesson) => `/learn/${course.id}/${lesson.id}`))]),
  ...LABS.map((lab) => `/techvisual/${lab.id}`),
];
