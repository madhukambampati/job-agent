// Build-only metadata. Never imported by the entry bundle.
import { techVisualLive } from "./products";
import { COURSES } from "@platform/learning-academy/courses";
import { LABS } from "@platform/techvisual/labs";

export const STATIC_APP_PAGES = [
  ...COURSES.flatMap((course) => [
    { route: `/learn/${course.id}`, title: course.title, description: course.summary },
    ...course.chapters.flatMap((chapter) => chapter.lessons.map((lesson) => ({
      route: `/learn/${course.id}/${lesson.id}`, title: lesson.title, description: `${lesson.title}. A lesson in ${course.title}.`,
    }))),
  ]),
  ...(techVisualLive ? LABS : []).map((lab) => ({ route: `/techvisual/${lab.id}`, title: lab.title, description: lab.summary })),
];
