import { describe, expect, it } from "vitest";
import { attendance, cardsToTsv, cgpa, cite, clock, dueCards, EXAMPLE_SCALES, gpa, nextPhase, parseCards, review, sentenceCase, titleCase, weightedGrade, type Card, editionText } from "../src/engine";

const scale = EXAMPLE_SCALES["letter-4"].rows;

describe("GPA", () => {
  it("rejects negative or non-finite grade points", () => {
    const courses = [{ name: "Math", credits: 4, grade: "A" }];
    for (const points of [-1, Infinity, NaN]) expect(gpa(courses, [{ grade: "A", points }]).gpa).toBeNull();
  });
  it("rejects ambiguous labels and never awards credit for a blank grade", () => {
    const course = { name: "Math", credits: 4, grade: "A" };
    for (const grade of ["A", " a "]) {
      expect(gpa([course], [...scale, { grade, points: 1 }])).toMatchObject({ gpa: null, credits: 0, skipped: [0] });
    }
    const withBlanks = [...scale, { grade: " ", points: 4 }, { grade: "", points: 0 }];
    expect(gpa([course, { ...course, grade: "" }], withBlanks)).toMatchObject({ gpa: 4, credits: 4, skipped: [1] });
  });
  it("weights by credits and skips unknown grades", () => {
    const r = gpa([{ name: "Math", credits: 4, grade: "A" }, { name: "Art", credits: 2, grade: "b" }, { name: "PE", credits: 1, grade: "Pass" }], scale);
    expect(r.gpa).toBeCloseTo((16 + 6) / 6, 10);
    expect(r.skipped).toEqual([2]);
    expect(gpa([], scale).gpa).toBeNull();
  });
  it("CGPA weights terms by credits", () => {
    expect(cgpa([{ gpa: 8, credits: 20 }, { gpa: 9, credits: 25 }])).toBeCloseTo((160 + 225) / 45, 10);
    expect(cgpa([])).toBeNull();
  });
});

describe("grades", () => {
  it("current grade and the score needed on what is left", () => {
    const r = weightedGrade([{ name: "Midterm", weight: 30, score: 70 }, { name: "Labs", weight: 20, score: 90 }, { name: "Final", weight: 50, score: null }], 80);
    expect(r.current).toBeCloseTo(78, 10);
    expect(r.needed).toBeCloseTo(82, 10);
    expect(r.secured).toBeCloseTo(39, 10);
    expect(weightedGrade([{ name: "All", weight: 100, score: 50 }], 80).needed).toBeNull();
  });
});

describe("attendance", () => {
  it("classes to attend to reach the minimum", () => {
    const r = attendance(30, 50, 75);
    expect(r.pct).toBe(60);
    expect(r.mustAttend).toBe(30);
    expect((30 + 30) / (50 + 30)).toBe(0.75);
  });
  it("classes that can be missed", () => {
    const r = attendance(45, 50, 75);
    expect(r.canMiss).toBe(10);
    expect(45 / 60).toBe(0.75);
    expect(attendance(3, 4, 75)).toMatchObject({ pct: 75, canMiss: 0, mustAttend: 0 });
    expect(() => attendance(5, 4, 75)).toThrow();
    expect(() => attendance(0, 0, 75)).toThrow(/No classes/);
  });
});

describe("flashcards", () => {
  const card: Card = { id: "1", front: "a", back: "b", box: 2, due: 0 };
  it("backs up review timing and escaped text without relying on the original IDs", () => {
    const original = { ...card, front: " =1+1", back: "'Hi\tthere\n\\n", due: 1800000000000 };
    const tsv = cardsToTsv([original]);
    expect(tsv).toContain("' =1+1");
    expect(parseCards(tsv, () => "restored")).toEqual({ cards: [{ ...original, id: "restored" }], bad: [] });
    expect(cardsToTsv([card], false)).toBe("a\tb");
    expect(parseCards("a\tb", () => "q").cards[0]).toMatchObject({ box: 0, due: 0 });
  });
  it("rejects invalid review metadata instead of hiding a card from review", () => {
    const invalid = cardsToTsv([card]) + "\na\tb\t0\t30\nc\td\t2\tNaN\nx\ty\t7\t123";
    expect(parseCards(invalid, () => "new").bad).toEqual([3, 4, 5]);
  });
  it("Leitner boxes", () => {
    expect(review(card, true, 0)).toMatchObject({ box: 3, due: 7 * 86400000 });
    expect(review(card, false, 0)).toMatchObject({ box: 0, due: 0 });
    expect(review({ ...card, box: 5 }, true, 0).box).toBe(5);
    expect(dueCards([{ ...card, due: 10 }, { ...card, id: "2", box: 0, due: 5 }], 20).map((c) => c.id)).toEqual(["2", "1"]);
  });
  it("imports TSV and CSV with quotes and reports bad lines", () => {
    let n = 0;
    const r = parseCards('cell\tthe unit of life\n"Paris, France","capital, of France"\nonly-front\n\nH2O,water', () => String(++n));
    expect(r.cards.map((c) => [c.front, c.back])).toEqual([["cell", "the unit of life"], ["Paris, France", "capital, of France"], ["H2O", "water"]]);
    expect(r.bad).toEqual([3]);
  });
});

describe("pomodoro", () => {
  it("long break every 4 focus sessions", () => {
    expect(nextPhase("focus", 1, 4)).toBe("short");
    expect(nextPhase("focus", 4, 4)).toBe("long");
    expect(nextPhase("short", 4, 4)).toBe("focus");
    expect(clock(25 * 60000)).toBe("25:00");
    expect(clock(59001)).toBe("01:00");
  });
});

describe("citations", () => {
  const authors = [{ given: "Jane Ann", family: "Smith" }, { given: "Wei", family: "Chen" }];
  it("APA 7 journal article", () => {
    const r = cite({ type: "article", authors, title: "Learning in the age of AI: A review", year: "2024", journal: "Journal of Study", volume: "12", issue: "3", pages: "45-67", doi: "10.1234/abcd" }, "apa");
    expect(r.text).toBe("Smith, J. A., & Chen, W. (2024). Learning in the age of AI: A review. Journal of Study, 12(3), 45–67. https://doi.org/10.1234/abcd");
    expect(r.html).toContain("<i>Journal of Study</i>, <i>12</i>(3)");
    expect(r.missing).toEqual([]);
  });
  it("APA 7 book with edition", () => {
    expect(cite({ type: "book", authors: [authors[0]], title: "Study Skills For Everyone", year: "2020", edition: "2nd", publisher: "Open Press" }, "apa").text)
      .toBe("Smith, J. A. (2020). Study skills for everyone (2nd ed.). Open Press.");
  });
  it("APA 7 web page with no date", () => {
    expect(cite({ type: "website", authors: [{ given: "", family: "World Health Organization" }], title: "Healthy diet", publisher: "World Health Organization", url: "https://www.who.int/x" }, "apa").text)
      .toBe("World Health Organization. (n.d.). Healthy diet. https://www.who.int/x");
  });
  it("MLA 9", () => {
    expect(cite({ type: "book", authors, title: "study skills for everyone", year: "2020", publisher: "Open Press" }, "mla").text)
      .toBe("Smith, Jane Ann, and Wei Chen. Study Skills for Everyone. Open Press, 2020.");
    expect(cite({ type: "article", authors: [...authors, { given: "A", family: "Rao" }], title: "Learning in the age of AI", year: "2024", journal: "Journal of Study", volume: "12", issue: "3", pages: "45-67" }, "mla").text)
      .toBe("Smith, Jane Ann, et al. “Learning in the Age of AI.” Journal of Study, vol. 12, no. 3, 2024, pp. 45–67.");
    expect(cite({ type: "website", authors: [], title: "Healthy diet", publisher: "World Health Organization", year: "2023", month: "4", day: "26", url: "https://www.who.int/x", accessed: "5 Dec. 2026" }, "mla").text)
      .toBe("“Healthy Diet.” World Health Organization, 26 Apr. 2023, www.who.int/x. Accessed 5 Dec. 2026.");
  });
  it("reports missing fields", () => {
    expect(cite({ type: "article", authors: [], title: "" }, "apa").missing).toEqual(["title", "author", "journal", "year"]);
  });
  it("case helpers keep acronyms", () => {
    expect(sentenceCase("DNA Repair In iPhone Users: A Study")).toBe("DNA repair in iPhone users: A study");
    expect(titleCase("the rise of the machines")).toBe("The Rise of the Machines");
  });
});

describe("citation editions (QA audit)", () => {
  it("leaves out the first edition and writes ordinals", () => {
    expect(editionText("1st")).toBeNull();
    expect(editionText("First edition")).toBeNull();
    expect(editionText("1")).toBeNull();
    expect(editionText("2")).toBe("2nd ed.");
    expect(editionText("3rd ed.")).toBe("3rd ed.");
    expect(editionText("11")).toBe("11th ed.");
    expect(editionText("22")).toBe("22nd ed.");
    expect(editionText("Revised")).toBe("Rev. ed.");
    expect(editionText("")).toBeNull();
  });
});

