/**
 * Free learning resources. Each was opened on its own site on `checked`; the access label says
 * what is free and what may cost money (D-058). Nothing here is paid placement.
 */
export type Access = "free" | "free-account" | "mixed";
export const ACCESS: Record<Access, string> = {
  free: "Completely free, no account needed",
  "free-account": "Free; an account is needed to track progress or get certificates",
  mixed: "Many free courses; some courses, exams or certificates cost money",
};

export interface LearnResource { id: string; name: string; provider: string; topics: string; summary: string; access: Access; url: string; checked: string }

const C = "2026-12-05";
export const LEARN_RESOURCES: LearnResource[] = [
  { id: "mit-ocw", name: "MIT OpenCourseWare", provider: "Massachusetts Institute of Technology", topics: "Computer science, mathematics, engineering, sciences, humanities", summary: "Materials from more than 2,500 MIT courses (notes, assignments, exams, many lecture videos) to browse, download and adapt, with no enrolment. Not a degree or certificate programme.", access: "free", url: "https://ocw.mit.edu/", checked: C },
  { id: "mdn-learn", name: "MDN: Learn web development", provider: "Mozilla (MDN Web Docs)", topics: "HTML, CSS, JavaScript, accessibility, front-end development", summary: "A structured curriculum from beginner to job-ready front-end skills, with tutorials, challenges and assessments. The page also links to paid partner courses, which are optional.", access: "free", url: "https://developer.mozilla.org/en-US/docs/Learn_web_development", checked: C },
  { id: "python-tutorial", name: "The Python Tutorial", provider: "Python Software Foundation", topics: "Python", summary: "The official introduction to Python for people who can already program a little: data structures, modules, errors, classes and the standard library.", access: "free", url: "https://docs.python.org/3/tutorial/", checked: C },
  { id: "pro-git", name: "Pro Git (book)", provider: "Scott Chacon and Ben Straub, on git-scm.com", topics: "Git and version control", summary: "The complete book online and as free PDF and EPUB downloads, under a Creative Commons licence: basics, branching, workflows, GitHub and Git internals.", access: "free", url: "https://git-scm.com/book/en/v2", checked: C },
  { id: "k8s-tutorials", name: "Kubernetes tutorials", provider: "The Kubernetes project", topics: "Kubernetes, containers", summary: "Official tutorials, including the interactive Kubernetes Basics, configuration, stateless and stateful applications, services and security.", access: "free", url: "https://kubernetes.io/docs/tutorials/", checked: C },
  { id: "freecodecamp", name: "freeCodeCamp", provider: "freeCodeCamp.org (non-profit)", topics: "Web design, JavaScript, Python, interview preparation, English for developers", summary: "A self-paced coding curriculum with projects and certifications, a daily coding challenge and interview preparation.", access: "free-account", url: "https://www.freecodecamp.org/learn", checked: C },
  { id: "ms-learn", name: "Microsoft Learn training", provider: "Microsoft", topics: "Azure, AI, Microsoft 365, Power Platform, developer tools", summary: "Self-paced modules and learning paths. Training is free; Microsoft certification exams are separate and paid.", access: "free-account", url: "https://learn.microsoft.com/en-us/training/", checked: C },
  { id: "aws-skill-builder", name: "AWS Skill Builder", provider: "Amazon Web Services", topics: "AWS cloud, certification preparation", summary: "More than 600 free courses on AWS, plus exam preparation. Some training needs a paid subscription, and AWS certification exams are paid.", access: "mixed", url: "https://skillbuilder.aws/", checked: C },
  { id: "netacad", name: "Cisco Networking Academy", provider: "Cisco", topics: "Networking, cybersecurity, Python, data science, AI", summary: "Free self-paced online courses for beginners and intermediates; some programmes are offered through partner institutions, and industry certification exams are paid.", access: "mixed", url: "https://www.netacad.com/", checked: C },
];
