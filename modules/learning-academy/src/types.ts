import type { Question } from "@platform/techvisual/quiz";

export type { Question };

/** Lesson content. Text supports `code` and **bold** only; no HTML. */
export type Block =
  | { t: "p"; text: string }
  | { t: "h"; text: string }
  | { t: "list"; items: string[]; ordered?: boolean }
  | { t: "code"; code: string; caption?: string }
  | { t: "example"; title: string; text: string }
  | { t: "note"; text: string }
  | { t: "check"; q: Question }
  | { t: "lab"; id: string; why: string }
  | { t: "exercise"; prompt: string; starter: string; expected: string; hint: string };

export interface Lesson { id: string; title: string; minutes: number; blocks: Block[] }
export interface Chapter { id: string; title: string; lessons: Lesson[]; quiz: Question[] }

export interface Course {
  id: string;
  title: string;
  category: string;
  level: "Beginner" | "Intermediate" | "Advanced";
  summary: string;
  objectives: string[];
  prerequisites: string[];
  chapters: Chapter[];
  final: Question[];
  project: { title: string; brief: string; steps: string[] };
  interview: { q: string; a: string }[];
  references: { title: string; url: string }[];
}
