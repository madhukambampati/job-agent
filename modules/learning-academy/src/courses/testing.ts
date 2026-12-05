import type { Course } from "../types";

/** Original course content (D-056). */
export const testing: Course = {
  id: "software-testing-fundamentals",
  title: "Software Testing Fundamentals",
  category: "Software testing",
  level: "Beginner",
  summary: "Why software is tested, how to design test cases that find bugs with few tests, how to report a bug so it gets fixed, and where automation fits.",
  objectives: [
    "Explain what testing can and cannot show, and the cost of finding defects late.",
    "Tell apart test levels (unit, integration, system, acceptance) and test types.",
    "Design test cases with equivalence partitioning, boundary value analysis, decision tables and state transitions.",
    "Write clear, reproducible bug reports with sensible severity and priority.",
    "Decide what to automate using the test pyramid.",
  ],
  prerequisites: ["None for the reading. The coding exercises use basic JavaScript and explain what you need."],
  chapters: [
    {
      id: "why",
      title: "Why and what we test",
      lessons: [
        {
          id: "what-testing-is", title: "What testing is (and isn't)", minutes: 12,
          blocks: [
            { t: "p", text: "Testing is evaluating software to find problems and to gather evidence about its quality, so people can make decisions: release or not, fix this first, this risk is acceptable." },
            { t: "p", text: "Some vocabulary that interviews love: a person makes an **error** (mistake), which can put a **defect** (bug) into the code or a document; when defective code runs, it may cause a **failure**, a visible difference from what was expected." },
            { t: "h", text: "Ideas every tester relies on" },
            { t: "list", items: [
              "**Testing shows the presence of defects, not their absence.** Passing tests reduce risk; they never prove there are no bugs.",
              "**Exhaustive testing is impossible.** A form with three 10-character fields already has more combinations than you could ever run, so we choose tests by risk and technique.",
              "**Test early.** A misunderstanding caught while reviewing requirements costs a conversation; the same problem found in production can cost a rollback, data repair and customer trust.",
              "**Defects cluster.** A few modules usually hold most of the bugs; look where bugs have been found before.",
              "**Repeating the same tests finds fewer new bugs over time.** Keep reviewing and varying tests.",
              "**Context matters.** A banking app and a game need different testing.",
              "**Bug-free isn't the goal by itself.** Software that works perfectly but doesn't meet users' needs still fails.",
            ] },
            { t: "p", text: "**Verification** asks \"did we build it right?\" (does it meet the specification?). **Validation** asks \"did we build the right thing?\" (does it meet the user's real need?). You need both." },
            { t: "check", q: { id: "c-w-1", prompt: "All 300 tests pass. What can you honestly say?", options: ["The software has no bugs", "None of the 300 checks found a problem", "Testing is finished forever", "Users will be happy"], answer: 1, explain: "Tests show the presence of defects, not their absence." } },
          ],
        },
        {
          id: "levels-and-types", title: "Test levels and test types", minutes: 14,
          blocks: [
            { t: "p", text: "**Test levels** describe how much of the system is under test:" },
            { t: "list", items: [
              "**Unit (component) tests** check one function or class in isolation. Fast, numerous, usually written by developers.",
              "**Integration tests** check that parts work together: a service and its database, two services through an API.",
              "**System tests** check the whole application against its requirements, end to end.",
              "**Acceptance tests** check that it meets the users' or business's needs, often with them (user acceptance testing).",
            ] },
            { t: "p", text: "**Test types** describe what you are checking:" },
            { t: "list", items: [
              "**Functional**: does it do the right thing? (\"Applying a 10% coupon to ₹500 gives ₹450.\")",
              "**Non-functional**: how well? Performance, security, usability, accessibility, reliability, compatibility.",
              "**Regression**: did a change break something that used to work?",
              "**Confirmation (re-testing)**: is the reported bug actually fixed?",
              "**Exploratory**: learning, designing and executing tests at the same time, guided by a goal (a \"charter\") rather than a script.",
            ] },
            { t: "example", title: "Smoke vs sanity", text: "A **smoke test** is a quick, broad check that a new build basically works (it starts, you can log in, the main page loads) before deeper testing. A **sanity check** is a quick, narrow check of one area after a small change." },
            { t: "check", q: { id: "c-l-1", prompt: "A developer fixes a login bug. Testing other features to make sure nothing else broke is…", options: ["Confirmation testing", "Regression testing", "Acceptance testing", "Smoke testing"], answer: 1, explain: "Re-testing the fix itself is confirmation; checking the rest still works is regression." } },
          ],
        },
      ],
      quiz: [
        { id: "t1-1", prompt: "Code containing a mistake is called a…", options: ["Failure", "Defect", "Error", "Incident"], answer: 1, explain: "The person's mistake is the error; what it leaves in the code is the defect; the visible effect is the failure." },
        { id: "t1-2", prompt: "Which level checks two services talking through an API?", options: ["Unit", "Integration", "Acceptance", "Smoke"], answer: 1, explain: "Integration testing targets the connections between parts." },
        { id: "t1-3", prompt: "\"Did we build the right thing?\" is…", options: ["Verification", "Validation", "Regression", "Static analysis"], answer: 1, explain: "Validation checks the real need; verification checks the specification." },
        { id: "t1-4", prompt: "Page load time under 2 seconds with 500 users is a…", options: ["Functional requirement", "Non-functional requirement", "Regression test", "Unit test"], answer: 1, explain: "It describes how well, not what." },
      ],
    },
    {
      id: "design",
      title: "Designing test cases",
      lessons: [
        {
          id: "partitions-and-boundaries", title: "Equivalence partitions and boundary values", minutes: 16,
          blocks: [
            { t: "p", text: "You can't test every input, so group inputs that the software should treat the same way. These groups are **equivalence partitions**; one test per partition is usually enough to represent it." },
            { t: "example", title: "Age field: 18 to 60 accepted", text: "Partitions: below 18 (invalid), 18–60 (valid), above 60 (invalid), plus non-numbers (invalid). Four tests, for example 10, 35, 70 and \"abc\", cover all four." },
            { t: "p", text: "Bugs love edges: `>` written instead of `>=`, an off-by-one loop. **Boundary value analysis** tests the values at and next to each edge. For 18–60 with whole numbers: 17, 18, 60 and 61 (two-value boundaries). Some teams also test 19 and 59 (three-value boundaries)." },
            { t: "note", text: "Partitions and boundaries apply to more than numbers: string lengths (0, 1, max, max+1 characters), dates (the last day of February, year end), list sizes (empty, one item, the page size, one more than the page size) and amounts (0, the smallest unit, the limit)." },
            { t: "exercise", prompt: "A username must be 3 to 12 characters long. Write `boundaryLengths(min, max)` that returns the two-value boundary lengths [min-1, min, max, max+1], then print the result for 3 and 12, and for 1 and 1.", starter: "function boundaryLengths(min, max) {\n  // your code here\n}\n\nconsole.log(boundaryLengths(3, 12).join(\" \"));\nconsole.log(boundaryLengths(1, 1).join(\" \"));\n", expected: "2 3 12 13\n0 1 1 2", hint: "Return [min - 1, min, max, max + 1]. Duplicates are fine when min equals max." },
            { t: "check", q: { id: "c-b-1", prompt: "A discount applies to orders from ₹1000 to ₹4999. Which set is the two-value boundary set?", options: ["999, 1000, 4999, 5000", "1000, 2500, 4999", "0, 1000, 5000, 10000", "1001, 4998"], answer: 0, explain: "At and just outside each edge." } },
          ],
        },
        {
          id: "tables-and-states", title: "Decision tables and state transitions", minutes: 16,
          blocks: [
            { t: "p", text: "When the outcome depends on **combinations** of conditions, list them in a **decision table**: one column per combination, one row per condition and per action. Each column becomes a test case, and the table exposes combinations nobody specified." },
            { t: "code", caption: "Free delivery rule: members, or orders over ₹500", code: "Condition          | T1  | T2  | T3  | T4\nMember?            | Yes | Yes | No  | No\nOrder over ₹500?   | Yes | No  | Yes | No\n-------------------+-----+-----+-----+----\nFree delivery      | Yes | Yes | Yes | No" },
            { t: "p", text: "With N yes/no conditions there are 2^N columns. Columns with the same result can sometimes be merged, but write the full table first." },
            { t: "h", text: "State transitions" },
            { t: "p", text: "Many features behave like a **state machine**: an order is Placed, then Paid, Shipped, Delivered, or Cancelled. Draw the states and the events that move between them. Test every valid transition, and also **invalid** ones (can a Delivered order be Cancelled? can it be Paid twice?)." },
            { t: "example", title: "Login lockout", text: "States: Active → (3 wrong passwords) → Locked → (reset link used) → Active. Tests: lock after exactly 3 failures, not 2; a correct password while Locked is refused; the counter resets after a successful login." },
            { t: "exercise", prompt: "Write `transition(state, event)` for orders: placed + pay → paid; paid + ship → shipped; shipped + deliver → delivered; placed or paid + cancel → cancelled. Anything else returns \"invalid\". The test lines print each result.", starter: "function transition(state, event) {\n  // your code here\n}\n\nconsole.log(transition(\"placed\", \"pay\"));\nconsole.log(transition(\"paid\", \"ship\"));\nconsole.log(transition(\"shipped\", \"cancel\"));\nconsole.log(transition(\"paid\", \"cancel\"));\nconsole.log(transition(\"delivered\", \"pay\"));\n", expected: "paid\nshipped\ninvalid\ncancelled\ninvalid", hint: "A lookup object such as { placed: { pay: \"paid\", cancel: \"cancelled\" }, … } and `?? \"invalid\"` keeps it short." },
            { t: "check", q: { id: "c-s-1", prompt: "How many columns does a full decision table with 3 yes/no conditions have?", options: ["3", "6", "8", "9"], answer: 2, explain: "2 × 2 × 2 = 8." } },
          ],
        },
      ],
      quiz: [
        { id: "t2-1", prompt: "A field accepts 1–100. Which values are two-value boundaries?", options: ["1, 50, 100", "0, 1, 100, 101", "-1, 0, 101, 102", "2, 99"], answer: 1, explain: "At and just beyond each edge." },
        { id: "t2-2", prompt: "Why test one value per equivalence partition?", options: ["All values in it should behave the same way", "Partitions are always small", "It is required by law", "Boundaries don't matter"], answer: 0, explain: "Values in a partition are expected to be processed alike." },
        { id: "t2-3", prompt: "Which technique best finds an order that can be shipped before it's paid?", options: ["Boundary values", "State transition testing", "Smoke testing", "Performance testing"], answer: 1, explain: "It's an invalid transition between states." },
        { id: "t2-4", prompt: "Decision tables are most useful when…", options: ["Outcomes depend on combinations of conditions", "There is one numeric input", "Testing page speed", "Writing bug reports"], answer: 0, explain: "They make every combination visible." },
      ],
    },
    {
      id: "bugs-automation",
      title: "Bugs and automation",
      lessons: [
        {
          id: "bug-reports", title: "Writing bug reports that get fixed", minutes: 13,
          blocks: [
            { t: "p", text: "A bug report's job is to let someone else see the problem quickly and fix it with confidence. A good one has:" },
            { t: "list", items: [
              "**A specific title**: \"Checkout total ignores 10% coupon when cart has 2+ items\", not \"Checkout broken\".",
              "**Environment**: app version or build, browser or device, operating system, test account or data used.",
              "**Steps to reproduce**: numbered, minimal and starting from a known state.",
              "**Expected result** and **actual result**, stated separately.",
              "**Evidence**: screenshot or recording, the exact error text, log lines, request and response.",
              "**Severity** (how bad the impact is) and **priority** (how soon to fix it).",
            ] },
            { t: "example", title: "Severity is not priority", text: "A typo in the company name on the home page: low severity (nothing breaks) but high priority (everyone sees it). A crash in a report used once a year by one admin: high severity, possibly lower priority." },
            { t: "p", text: "Keep it factual and neutral: describe behaviour, not people. One bug per report. Before filing, check whether it already exists, and try to find the smallest set of steps that still shows it." },
            { t: "check", q: { id: "c-r-1", prompt: "Which is the best bug title?", options: ["Login doesn't work!!!", "Bug in app", "Login fails with 'Invalid token' after password reset on Android 15", "Please fix ASAP"], answer: 2, explain: "Specific: what, when and where." } },
          ],
        },
        {
          id: "automation", title: "Automation and the test pyramid", minutes: 15,
          blocks: [
            { t: "p", text: "Automated tests are programs that check other programs. They shine for checks that must run often and identically: regression suites, every commit in continuous integration, many data combinations. Humans shine at exploring, judging usability and noticing the unexpected. Good teams use both." },
            { t: "p", text: "The **test pyramid** is a guide to the mix: **many unit tests** at the bottom (fast, precise, cheap to maintain), **fewer integration or service tests** in the middle, and **a small number of end-to-end UI tests** at the top (slow and more fragile, but closest to what users do)." },
            { t: "p", text: "Good candidates for automation: stable features, critical paths (login, checkout), tests run every release, data-heavy checks. Poor candidates: features still changing every week, one-off checks, things that need human judgement." },
            { t: "h", text: "Flaky tests" },
            { t: "p", text: "A **flaky** test passes and fails without any code change, often because of timing (fixed sleeps instead of waiting for a condition), shared test data, test order, or unreliable external services. Flaky tests teach the team to ignore failures, so fix or quarantine them quickly and find the cause rather than simply re-running." },
            { t: "exercise", prompt: "Write `assertEqual(actual, expected, name)` that prints \"PASS name\" or \"FAIL name: expected X, got Y\". Then use it to test a `discount(total)` function that gives 10% off totals of 1000 or more (rounded to whole rupees). Run the four checks given.", starter: "function assertEqual(actual, expected, name) {\n  // your code here\n}\n\nfunction discount(total) {\n  return total >= 1000 ? Math.round(total * 0.9) : total;\n}\n\nassertEqual(discount(999), 999, \"just below\");\nassertEqual(discount(1000), 900, \"at the boundary\");\nassertEqual(discount(1500), 1350, \"above\");\nassertEqual(discount(0), 0, \"zero\");\n", expected: "PASS just below\nPASS at the boundary\nPASS above\nPASS zero", hint: "if (actual === expected) console.log(\"PASS \" + name); else console.log(…)." },
            { t: "check", q: { id: "c-a-1", prompt: "According to the pyramid, which tests should you have the most of?", options: ["End-to-end UI tests", "Manual tests", "Unit tests", "Load tests"], answer: 2, explain: "Fast, focused tests at the bottom; few slow broad tests at the top." } },
          ],
        },
      ],
      quiz: [
        { id: "t3-1", prompt: "What must every bug report separate?", options: ["Developer and tester names", "Expected result and actual result", "Severity and environment", "Title and evidence"], answer: 1, explain: "The difference between them is the bug." },
        { id: "t3-2", prompt: "A crash in a rarely used admin report is…", options: ["High severity, possibly lower priority", "Low severity, high priority", "Not a bug", "Always top priority"], answer: 0, explain: "Severity is impact; priority is urgency." },
        { id: "t3-3", prompt: "Which is the most common cause of flaky UI tests?", options: ["Too many unit tests", "Fixed sleeps and timing assumptions", "Writing tests in JavaScript", "Using version control"], answer: 1, explain: "Wait for conditions, not for a fixed time." },
        { id: "t3-4", prompt: "Which is the poorest candidate for automation?", options: ["Login on every build", "Checkout regression", "A feature whose design changes every week", "100 tax-rate combinations"], answer: 2, explain: "Automation for unstable features costs more to maintain than it saves." },
      ],
    },
  ],
  final: [
    { id: "g1", prompt: "Which statement is true?", options: ["Enough tests prove software is bug-free", "Testing can show defects are present, not that they are absent", "Exhaustive testing is practical for most apps", "Defects are spread evenly through the code"], answer: 1, explain: "That's the first principle of testing." },
    { id: "g2", prompt: "A password must be 8–64 characters. Which lengths are the two-value boundaries?", options: ["8, 64", "7, 8, 64, 65", "0, 8, 64, 100", "9, 63"], answer: 1, explain: "At and just outside each edge." },
    { id: "g3", prompt: "Checking that a bug is fixed is…; checking nothing else broke is…", options: ["regression; confirmation", "confirmation; regression", "smoke; sanity", "unit; system"], answer: 1, explain: "Confirmation re-tests the fix; regression covers the rest." },
    { id: "g4", prompt: "Which test level is usually done with business users?", options: ["Unit", "Integration", "System", "Acceptance"], answer: 3, explain: "User acceptance testing checks the real business need." },
    { id: "g5", prompt: "An order can go placed → paid → shipped. Testing whether 'shipped → paid' is refused uses…", options: ["Decision tables", "State transition testing", "Equivalence partitioning", "Usability testing"], answer: 1, explain: "It's an invalid transition." },
    { id: "g6", prompt: "Which belongs in a bug report?", options: ["Opinions about the developer", "Steps to reproduce from a known state", "Several unrelated bugs together", "Only a screenshot"], answer: 1, explain: "Reproducible steps are the core of a report." },
    { id: "g7", prompt: "A test fails 1 time in 10 with no code change. Best response?", options: ["Ignore it", "Re-run until it passes", "Investigate the cause (timing, data, order) and fix or quarantine it", "Delete all UI tests"], answer: 2, explain: "Flaky tests erode trust in the whole suite." },
    { id: "g8", prompt: "With 4 yes/no conditions, a full decision table has how many columns?", options: ["4", "8", "12", "16"], answer: 3, explain: "2⁴ = 16." },
  ],
  project: {
    title: "Test a sign-up form end to end (on paper and in code)",
    brief: "Imagine a sign-up form with name (1–50 characters), email, password (8–64 characters, at least one digit), age (16–120) and a 'send me offers' checkbox. Design, partly automate and report on its testing.",
    steps: [
      "List the equivalence partitions for every field, valid and invalid.",
      "Write the boundary values for name length, password length and age.",
      "Build a decision table for the rule: 'offers are emailed only to users aged 18+ who tick the checkbox'.",
      "Write 10 test cases in Given/When/Then form, covering your partitions, boundaries and table.",
      "In the playground, write a `validateSignup(form)` function and an `assertEqual` helper, then automate at least 8 of your cases.",
      "Write one bug report, with title, environment, steps, expected and actual results, severity and priority, for a defect you deliberately put in your own validator.",
    ],
  },
  interview: [
    { q: "What's the difference between severity and priority? Give an example of each combination.", a: "Severity is the impact on the system or user; priority is how soon it should be fixed. High/high: checkout crashes. High severity/low priority: crash in a rarely used admin export. Low severity/high priority: misspelled brand name on the home page. Low/low: slight misalignment in a settings page." },
    { q: "How do you decide what to test when time is short?", a: "Risk-based: what is most used, most valuable, most recently changed, and historically buggy. Cover critical paths first, use partitions and boundaries to reduce cases, run smoke and regression checks for what changed, and state clearly what wasn't tested." },
    { q: "What makes a good automated test?", a: "Independent (no order dependency), deterministic (no flakiness), fast, focused on one behaviour with a clear name, uses its own test data, waits for conditions instead of sleeping, and fails with a message that explains what went wrong." },
    { q: "Explain the test pyramid and when you'd deviate from it.", a: "Many fast unit tests, fewer integration tests, few end-to-end tests. You might deviate for a thin UI over a third-party backend (more contract or integration tests) or a legacy system with no unit seams (start with characterisation tests at higher levels, then add unit tests as you refactor)." },
    { q: "How do you test something with no written requirements?", a: "Learn from other sources: talk to the product owner and users, look at similar products, existing behaviour and support tickets, run exploratory sessions with charters, write down the assumptions and confirm them, and turn the findings into test cases." },
  ],
  references: [
    { title: "ISTQB Glossary", url: "https://glossary.istqb.org/" },
    { title: "Martin Fowler's site: The Practical Test Pyramid (Ham Vocke)", url: "https://martinfowler.com/articles/practical-test-pyramid.html" },
  ],
};
