import type { Course } from "../types";
import { testing } from "./testing";
import { web } from "./web";

export const COURSES: Course[] = [web, testing];
export const courseById = (id: string) => COURSES.find((c) => c.id === id);
